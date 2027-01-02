use std::collections::BTreeSet;
use std::sync::Arc;

use axum::body::Bytes;
use axum::extract::rejection::BytesRejection;
use axum::extract::{Path, RawQuery, State};
use axum::http::{header, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use chrono::Utc;
use futures_util::future::join_all;
use serde_json::{json, Value};

use super::params::Params;
use super::{logs, App, Body};
use crate::error::{ApiError, Result};
use crate::filled_lists::Lengths;
use crate::languages;
use crate::library::{BookSource, Results, SEARCHABLE};
use crate::log::Log;
use crate::media::{names, parse_type, pick};
use crate::reading_titles::{self, READING};
use crate::sources::{jiten, youtube, Related, Works};
use crate::store::{media_type, Change, Kind, Store};
use crate::title_match::Wanted;
use crate::{covers, favorite_characters, favorite_makers, kept_covers, makers, nicknames, own_titles, series, status, title_update, tracks, up_next, uploads, user};
use crate::user::hides_adult;

/// The fields of a search result. A stored title has more, such as its description.
const FOUND: [&str; 20] = [
    "_id", "contentId", "type", "title", "authors", "contentImage", "coverImage", "episodes", "episodeDuration", "chapters",
    "volumes", "runtime", "pageCount", "isAdult", "isAdultImage", "synonyms", "releaseYear", "jitenDeckId",
    "jitenDifficulty", "originalLanguage",
];
const MAX_LENGTH_LOOKUPS: usize = 40;
const LENGTH_LOOKUPS_AT_ONCE: usize = 4;
const MAX_WORK_PAGE: usize = 200;

fn not_found() -> ApiError {
    ApiError::new("media.notFound", 404, "Media not found")
}

/// The titles that match a text, with their score. The best match comes first.
/// Searches the titles of the user and the sources. A search without a language looks for
/// titles in all languages of the user.
pub(super) async fn find(app: &App, kinds: &[&str], query: &str, language: Option<String>, books: Option<BookSource>) -> Results {
    let text = Wanted::new(query);
    let lost = nicknames::lost(&app.store(), kinds, &text);
    app.keep(lost).await;
    let (own, wanted) = {
        let store = app.store();
        let own = store.all_known().filter(|media| {
            kinds.contains(&media_type(media)) && text.score(nicknames::all_names(&store, media)) > 0.0
        });
        let wanted = language.map_or_else(|| languages::of_user(&store), |code| vec![code]);
        let found = |media: &Value| {
            let id = media["contentId"].as_str().unwrap_or_default();
            let mut found = pick(media, &FOUND);
            // The search can hide works for adults, and an own cover does not change the work.
            found["isAdult"] = json!(covers::is_adult_work(media));
            found["nicknames"] = nicknames::of(&store, media_type(media), id).collect();
            found
        };
        (own.map(found).collect(), wanted)
    };
    let mut results = app.library.search(own, kinds, query, &wanted, books).await;
    let store = app.store();
    results.titles.iter_mut().for_each(|(_, media)| covers::apply_to_card(&store, media));
    results
}

/// The titles of the user with a text in one of their names, as `type:contentId`. The filters of lists
/// use it.
pub async fn matches(State(app): State<App>, RawQuery(query): RawQuery) -> Json<BTreeSet<String>> {
    let params = Params::new(query);
    let wanted = Wanted::new(params.one("search").unwrap_or_default());
    let store = app.store();
    let found = store.all_known().filter(|media| names(media).any(|name| wanted.is_in(name)));
    let found = found.filter_map(|media| Some((media_type(media).to_string(), media["contentId"].as_str()?.to_string())));
    let nicknamed = nicknames::find(&store, |name| wanted.is_in(name));
    Json(found.chain(nicknamed).map(|(kind, id)| format!("{kind}:{id}")).collect())
}

fn no_answer() -> ApiError {
    ApiError::new("media.sourceUnavailable", 502, "A media source did not answer")
}

/// Asks each source for one title, for the check-up page.
pub async fn check_sources(State(app): State<App>) -> Json<Value> {
    Json(Value::Array(app.library.sources.check().await))
}

/// The header with the sources that did not answer, separated by commas. The search still has the
/// titles of the others.
const FAILED_SOURCES: &str = "x-failed-sources";

/// The answer of a search.
#[derive(Default)]
pub struct Found {
    media: Vec<Value>,
    failed: Vec<&'static str>,
}

impl IntoResponse for Found {
    fn into_response(self) -> Response {
        let mut response = Json(self.media).into_response();
        if let Ok(names) = HeaderValue::from_str(&self.failed.join(",")) {
            if !names.is_empty() {
                response.headers_mut().insert(FAILED_SOURCES, names);
            }
        }
        response
    }
}

fn read_language(params: &Params) -> Result<Option<String>> {
    match params.one("language") {
        None => Ok(None),
        Some(text) => languages::parse(text).map(Some).ok_or_else(|| ApiError::invalid("Invalid language")),
    }
}

/// Adds the status of each title that has one, in the language of its active track.
fn add_statuses(store: &Store, found: &mut [Value]) {
    for media in found {
        let (kind, id) = (media_type(media), media["contentId"].as_str().unwrap_or_default());
        // A YouTube channel has no status.
        let status = tracks::read(store, kind, id).filter(|_| kind != "video");
        let Some(status) = status.filter(|status| status["status"].is_string()) else { continue };
        media["mediaStatus"] = status["status"].clone();
        media["pass"] = json!(status::pass_of(Some(&status)));
    }
}

/// Searches one type. No source searches channels, so a search of videos finds only the logged ones.
pub async fn search(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Found> {
    let params = Params::new(query);
    let (Some(text), Some(kind)) = (params.one("search"), params.one("type")) else {
        return Err(ApiError::invalid("Invalid query parameters"));
    };
    let kind = parse_type(kind)?;
    if text.trim().is_empty() {
        return Ok(Found::default());
    }
    let limit = params.count("perPage", 10);
    let skip = params.count("page", 1).saturating_sub(1).saturating_mul(limit);
    let source = match params.one("source") {
        None | Some("auto") => None,
        Some(text) => Some(BookSource::parse(text).ok_or_else(|| ApiError::invalid("Invalid source"))?),
    };
    let found = find(&app, &[kind], text, read_language(&params)?, source).await;
    if found.incomplete && source == Some(BookSource::GoogleBooks) && !app.library.sources.has_google_books_key() {
        return Err(ApiError::new("media.googleBooksKey", 502, "Google Books needs a key"));
    }
    // Without this error, a source that does not answer looks like a title that does not exist.
    // Titles of the user do not answer a search in a chosen source.
    if found.incomplete && (found.titles.is_empty() || source.is_some()) {
        return Err(no_answer());
    }
    let mut media: Vec<_> = found.titles.into_iter().skip(skip).take(limit).map(|(_, media)| media).collect();
    add_statuses(&app.store(), &mut media);
    Ok(Found { media, failed: found.failed })
}

/// Searches all types. The limit applies to each type.
pub async fn search_all(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Found> {
    let params = Params::new(query);
    let text = params.one("search").map(str::trim).filter(|text| text.chars().count() >= 2);
    let text = text.ok_or_else(|| ApiError::invalid("Search query too short"))?;
    let limit = params.count("perPage", 3);
    let kinds = [&SEARCHABLE[..], &[READING]].concat();
    let mut counts = vec![0; kinds.len()];
    let mut found = find(&app, &kinds, text, read_language(&params)?, None).await;
    if found.incomplete && found.titles.is_empty() {
        return Err(no_answer());
    }
    found.titles.retain(|(_, media)| {
        let Some(index) = kinds.iter().position(|kind| *kind == media_type(media)) else { return false };
        counts[index] += 1;
        counts[index] <= limit
    });
    let mut media: Vec<_> = found.titles.into_iter().map(|(_, media)| media).collect();
    add_statuses(&app.store(), &mut media);
    Ok(Found { media, failed: found.failed })
}

/// Details that a source can add later, such as the number of volumes of a series that ended.
fn is_incomplete(media: &Value) -> bool {
    let fields: &[&str] = match media_type(media) {
        "anime" => &["episodes", "episodeDuration", "airingStartDate"],
        "manga" | "light-novel" => &["chapters", "volumes"],
        "game" if media["contentId"].as_str().is_some_and(|id| id.starts_with("igdb-")) => &["igdbUrl"],
        _ => &[],
    };
    fields.iter().any(|field| media[*field].is_null())
}

fn fill(media: &mut Value, newer: &Value) {
    for (field, value) in newer.as_object().into_iter().flatten() {
        if media[field].is_null() {
            media[field] = value.clone();
        }
    }
}

impl App {
    /// Adds the details that the source of a stored title has now. The page does not wait for them.
    fn fill_soon(&self, kind: &'static str, id: &str) {
        let (app, id) = (self.clone(), id.to_string());
        tokio::spawn(async move {
            let Ok(Some(newer)) = app.library.title(kind, &id).await else { return };
            let mut store = app.store();
            let Some(mut media) = store.title(&id, kind).cloned() else { return };
            fill(&mut media, &newer);
            if store.title(&id, kind) == Some(&media) {
                return;
            }
            if let Err(error) = store.apply(vec![Change::PutMedia(media)]) {
                crate::problems::report(format!("Could not save the new details of a title: {error}"));
            }
        });
    }
}

pub async fn read(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    RawQuery(query): RawQuery,
) -> Result<Json<Value>> {
    let kind = parse_type(&kind).map_err(|_| not_found())?;
    let mut media = app.title(kind, &id).await?.ok_or_else(not_found)?;
    let is_stored = app.store().title(&id, kind).is_some();
    let before = media.clone();
    if is_stored && is_incomplete(&media) {
        app.fill_soon(kind, &id);
    }
    let detail = app.jiten_of_page(kind, &id, &media).await;
    if let Some(difficulty) = detail.as_ref().and_then(|detail| jiten::difficulty(&detail["mainDeck"])) {
        media["jitenDifficulty"] = json!(difficulty);
    }

    let mut store = app.store();
    // The last log of the title can be gone by now, or an edit can have changed the title.
    if media != before && store.title(&id, kind) == Some(&before) {
        store.apply(vec![Change::PutMedia(media.clone())])?;
    }
    let username = Params::new(query).one("username").map(str::to_lowercase);
    let owner = user::owner(&store)["username"].as_str().map(str::to_lowercase);
    // A YouTube channel has no status.
    let is_shown = username.is_some() && username == owner && kind != "video";
    let status = &tracks::read(&store, kind, &id).filter(|_| is_shown).unwrap_or(Value::Null);
    media["isCompleted"] = json!(status["completed"] == true);
    media["completedAt"] = status["completedAt"].clone();
    media["autoCompleteSuppressed"] = json!(status["autoCompleteSuppressed"] == true);
    media["mediaStatus"] = status["status"].clone();
    media["score"] = status["score"].clone();
    status::add_repeats(&mut media, status);
    media["jiten"] = json!(detail.as_deref());
    media["originalLanguage"] = json!(languages::to_show(&store, kind, &id));
    media["nicknames"] = nicknames::of(&store, kind, &id).collect();
    Ok(Json(media))
}

pub async fn set_nicknames(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    Body(body): Body,
) -> Result<Json<Value>> {
    let kind = parse_type(&kind)?;
    let names = nicknames::read(&body)?;
    if !names.is_empty() {
        app.title(kind, &id).await?.ok_or_else(not_found)?;
        app.keep(vec![(kind.into(), id.clone())]).await;
    }
    nicknames::set(&mut app.store(), kind, &id, &names)?;
    Ok(Json(json!({ "nicknames": names })))
}

/// What the source of a title says now, beside the saved values. This changes nothing.
pub async fn preview_update(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    let kind = parse_type(&kind).map_err(|_| not_found())?;
    let saved = covers::without(app.title(kind, &id).await?.ok_or_else(not_found)?);
    let newer = app.library.read_again(kind, &id).await?;
    let characters = app.library.characters_again(kind, &id, &saved).await;
    let mut answer = title_update::preview(&app.store(), &saved, newer.as_ref());
    answer["characters"] = json!(characters.map(|(old, new)| json!({ "old": old, "new": new })));
    Ok(Json(answer))
}

/// Saves the answer that the page showed.
pub async fn save_update(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<StatusCode> {
    let kind = parse_type(&kind).map_err(|_| not_found())?;
    let expired = || ApiError::new("media.updateExpired", 409, "Read the info of this title again");
    let newer = app.library.update_of(kind, &id).ok_or_else(expired)?;
    {
        let mut store = app.store();
        title_update::save(&mut store, kind, &id, &newer)?;
        // Without its record, the app reads the makers of the title again.
        store.apply(vec![Change::Delete(Kind::TitleMakers, status::key(kind, &id))])?;
    }
    app.repair_soon();
    Ok(StatusCode::NO_CONTENT)
}

pub async fn add_own_title(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(own_titles::create(&mut app.store(), &body)?))
}

pub async fn change_own_title(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(own_titles::update(&mut app.store(), &id, &body)?))
}

pub async fn delete_own_title(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    own_titles::delete(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

/// The cover of a title for the page, after a change.
fn cover(store: &crate::store::Store, kind: &str, id: &str) -> Json<Value> {
    let media = store.known(id, kind).unwrap_or(&Value::Null);
    Json(json!({
        "contentImage": media["contentImage"], "isAdult": media["isAdult"] == true,
        "isAdultImage": media["isAdultImage"] == true, "sourceCover": media.get("sourceCover"),
    }))
}

/// Replaces the cover of a title with a picture of the owner. The body is the picture.
pub async fn set_cover(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    RawQuery(query): RawQuery,
    file: std::result::Result<Bytes, BytesRejection>,
) -> Result<Json<Value>> {
    let kind = parse_type(&kind)?;
    let file = file.map_err(|_| uploads::too_large())?;
    app.title(kind, &id).await?.ok_or_else(not_found)?;
    app.keep(vec![(kind.into(), id.clone())]).await;
    let url = uploads::save_photo(&app.uploads, "cover", &file)?;
    let mut store = app.store();
    covers::set(&mut store, kind, &id, &url, Params::new(query).one("adult") == Some("true"))?;
    Ok(cover(&store, kind, &id))
}

/// Marks an own cover as adult or as safe.
pub async fn mark_cover(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    Body(body): Body,
) -> Result<Json<Value>> {
    let kind = parse_type(&kind)?;
    let is_adult = body["isAdult"].as_bool().ok_or_else(|| ApiError::invalid("Invalid mark"))?;
    let mut store = app.store();
    let record = covers::of(&store, kind, &id);
    let url = record.and_then(|record| record["url"].as_str()).map(String::from);
    let url = url.ok_or_else(|| ApiError::new("media.noOwnCover", 404, "This title has no cover of your own"))?;
    covers::set(&mut store, kind, &id, &url, is_adult)?;
    Ok(cover(&store, kind, &id))
}

pub async fn reset_cover(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    let kind = parse_type(&kind)?;
    let mut store = app.store();
    covers::reset(&mut store, kind, &id)?;
    Ok(cover(&store, kind, &id))
}

/// The name and the picture of a link, as a search result for the log form. A link that the owner logged
/// before gives its title.
pub async fn link(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let failed = || ApiError::new("media.linkNotRead", 404, "Could not read this page");
    let link = reading_titles::read_link(&address(query, "url")?).ok_or_else(failed)?;
    let known = {
        let store = app.store();
        let title = reading_titles::of_link(&store, link.as_str());
        let id = title.and_then(|title| title["contentId"].as_str());
        id.and_then(|id| store.known(id, READING)).map(|title| {
            let mut found = pick(title, &FOUND);
            found["link"] = json!(link.as_str());
            found
        })
    };
    if let Some(known) = known {
        return Ok(Json(known));
    }
    let page = app.pages.read(&link).await.ok_or_else(failed)?;
    Ok(Json(json!({
        "contentId": "", "type": READING, "title": { "contentTitleNative": page.name },
        "authors": reading_titles::site(link.as_str()).into_iter().collect::<Vec<_>>(),
        "contentImage": page.picture, "isAdult": false, "link": link.as_str(),
    })))
}

/// The titles that the users of AniList and VNDB connected to a title.
pub async fn related(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Related>> {
    let kind = parse_type(&kind).map_err(|_| not_found())?;
    let mut related = app.related_of_page(kind, &id).await?;
    let store = app.store();
    for item in related.relations.iter_mut().chain(&mut related.recommendations) {
        series::own_type(&store, item);
        covers::apply_to_card(&store, item);
    }
    Ok(Json(related))
}

async fn works_of(app: &App, id: &str, page: usize) -> Result<Arc<Works>> {
    let languages = languages::of_user(&app.store());
    let works = app.library.works(id, page, &languages).await?;
    works.ok_or_else(|| ApiError::new("media.makerNotFound", 404, "AniList and VNDB do not know this name"))
}

/// The titles of a person or a studio, for the names on the page of a title.
pub async fn works(State(app): State<App>, Path(id): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let page = Params::new(query).count("page", 1).clamp(1, MAX_WORK_PAGE);
    let works = works_of(&app, &id, page).await?;
    let store = app.store();
    let hides_adult = hides_adult(&store);
    let mut answer = json!(*works);
    answer["roles"] = json!(favorite_makers::main_roles(&id, &works.titles));
    if let Some(titles) = answer["titles"].as_array_mut() {
        titles.retain(|title| !(hides_adult && title["isAdult"] == true));
        for title in titles {
            series::own_type(&store, title);
            covers::apply_to_card(&store, title);
        }
    }
    Ok(Json(answer))
}

/// The name, the roles, and a few titles of a person or a studio.
pub async fn maker_preview(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let works = works_of(&app, &id, 1).await?;
    Ok(Json(favorite_makers::preview(&app.store(), &id, &works)))
}

pub async fn favorite_makers(State(app): State<App>) -> Json<Value> {
    Json(json!(favorite_makers::list(&app.store())))
}

pub async fn arrange_favorite_makers(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let mut store = app.store();
    favorite_makers::arrange(&mut store, &body)?;
    Ok(Json(json!(favorite_makers::list(&store))))
}

pub async fn add_favorite_maker(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let works = works_of(&app, &id, 1).await?;
    let mut store = app.store();
    favorite_makers::add(&mut store, &id, &works)?;
    Ok(Json(json!(favorite_makers::list(&store))))
}

pub async fn remove_favorite_maker(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let mut store = app.store();
    favorite_makers::remove(&mut store, &id)?;
    Ok(Json(json!(favorite_makers::list(&store))))
}

pub async fn characters(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    let kind = parse_type(&kind).map_err(|_| not_found())?;
    Ok(Json(json!(*app.library.characters_of(kind, &id).await?)))
}

pub async fn favorite_characters(State(app): State<App>) -> Json<Value> {
    Json(json!(favorite_characters::list(&app.store())))
}

pub async fn arrange_favorite_characters(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let mut store = app.store();
    favorite_characters::arrange(&mut store, &body)?;
    Ok(Json(json!(favorite_characters::list(&store))))
}

pub async fn pin_character(
    State(app): State<App>,
    Path((kind, id, character)): Path<(String, String, String)>,
) -> Result<Json<Value>> {
    let kind = parse_type(&kind).map_err(|_| not_found())?;
    let characters = app.library.characters_of(kind, &id).await?;
    let found = characters.iter().find(|item| item["characterId"] == character);
    let found = found.ok_or_else(|| ApiError::new("favorites.unknownCharacter", 404, "This title has no such character"))?;
    favorite_characters::pin(&mut app.store(), kind, &id, found)?;
    // The profile shows the title of a pin, also when it has no log.
    app.restore().await;
    Ok(Json(json!(favorite_characters::list(&app.store()))))
}

pub async fn unpin_character(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let mut store = app.store();
    favorite_characters::unpin(&mut store, &id)?;
    Ok(Json(json!(favorite_characters::list(&store))))
}

async fn voiced_by(app: &App, kind: &str, id: &str) -> Result<Arc<Vec<Value>>> {
    let saved = makers::with_voices(&app.store(), kind, id);
    match saved {
        Some(makers) => Ok(Arc::new(makers)),
        None => app.library.with_voices(kind, id).await,
    }
}

/// The voice actors of a title. The ones of the main characters of an anime come first.
pub async fn actors(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    let kind = parse_type(&kind).map_err(|_| not_found())?;
    Ok(Json(json!(makers::actors(&voiced_by(&app, kind, &id).await?))))
}

/// The voice actors of the characters of a title, and where the owner heard them before.
pub async fn voices(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    let kind = parse_type(&kind).map_err(|_| not_found())?;
    let makers = voiced_by(&app, kind, &id).await?;
    Ok(Json(makers::heard(&app.store(), kind, &id, &makers)))
}

fn address(query: Option<String>, name: &str) -> Result<String> {
    let params = Params::new(query);
    params.one(name).map(String::from).ok_or_else(|| ApiError::invalid(format!("{name} is required")))
}

pub async fn youtube_video(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let found = app.library.sources.youtube_video(&address(query, "url")?).await?;
    found.map(Json).ok_or_else(|| ApiError::new("media.videoNotFound", 404, "Video not found"))
}

pub async fn youtube_playlist(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let missing = || ApiError::new("media.playlistNotFound", 404, "Playlist not found or is empty");
    let id = youtube::playlist_id(&address(query, "url")?).ok_or_else(missing)?;
    app.library.sources.youtube_playlist(&id).await?.map(Json).ok_or_else(missing)
}

pub async fn average_color(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let address = address(query, "imageUrl")?;
    Ok(Json(app.images.average_color(&app.uploads, &address).await?))
}

/// The copy of a cover on this computer, for a page that could not load it.
pub async fn kept_cover(State(app): State<App>, RawQuery(query): RawQuery) -> Result<impl IntoResponse> {
    let missing = || ApiError::new("media.coverNotKept", 404, "This cover is not on the computer");
    let bytes = kept_covers::read(&kept_covers::folder(&app.uploads), &address(query, "url")?).ok_or_else(missing)?;
    let format = image::guess_format(&bytes).map_err(|_| missing())?;
    let headers = [
        (header::CONTENT_TYPE, format.to_mime_type()),
        (header::CACHE_CONTROL, "private, max-age=86400"),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
    ];
    Ok((headers, bytes))
}

pub async fn kept_covers(State(app): State<App>) -> Json<Value> {
    let wanted = kept_covers::wanted(&app.store());
    Json(kept_covers::status(&kept_covers::folder(&app.uploads), &wanted))
}

pub async fn card_image(State(app): State<App>, RawQuery(query): RawQuery) -> Result<impl IntoResponse> {
    let (mime, bytes) = app.images.card(&app.uploads, &address(query, "url")?).await?;
    let headers = [
        (header::CONTENT_TYPE, mime),
        (header::CACHE_CONTROL, "private, max-age=86400"),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
    ];
    Ok((headers, bytes))
}

pub async fn set_status(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let (kind, id) = status::read_title(&body["type"], &body["mediaId"])?;
    app.keep(vec![(kind, id)]).await;
    Ok(Json(status::set(&mut app.store(), &body)?))
}

pub async fn keep_title(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    RawQuery(query): RawQuery,
) -> Result<Json<Value>> {
    let (kind, id) = status::read_title(&json!(kind), &json!(id))?;
    let params = Params::new(query);
    Ok(Json(status::keep(&mut app.store(), &kind, &id, params.one("language"))?))
}

pub async fn up_next(State(app): State<App>) -> Json<Value> {
    Json(up_next::report(&app.store(), Utc::now()))
}

pub async fn save_up_next(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(json!({ "titles": up_next::save(&mut app.store(), &body)? })))
}

pub async fn skip_up_next(State(app): State<App>) -> Result<StatusCode> {
    up_next::skip(&mut app.store(), Utc::now())?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn set_score(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    Body(body): Body,
) -> Result<Json<Value>> {
    let (kind, id) = status::read_title(&json!(kind), &json!(id))?;
    Ok(Json(status::set_score(&mut app.store(), &kind, &id, &body["score"])?))
}

pub async fn start_again(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    RawQuery(query): RawQuery,
) -> Result<Json<Value>> {
    let (kind, id) = status::read_title(&json!(kind), &json!(id))?;
    let params = Params::new(query);
    Ok(Json(status::start_again(&mut app.store(), &kind, &id, params.one("language"))?))
}

pub async fn cancel_repeat(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    RawQuery(query): RawQuery,
) -> Result<Json<Value>> {
    let (kind, id) = status::read_title(&json!(kind), &json!(id))?;
    let params = Params::new(query);
    Ok(Json(status::cancel_repeat(&mut app.store(), &kind, &id, params.one("language"))?))
}

pub async fn set_repeats(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    RawQuery(query): RawQuery,
    Body(body): Body,
) -> Result<Json<Value>> {
    let (kind, id) = status::read_title(&json!(kind), &json!(id))?;
    let params = Params::new(query);
    Ok(Json(status::set_repeats(&mut app.store(), &kind, &id, params.one("language"), &body["count"])?))
}

/// Takes a title off the immersion list. `deleteLogs=true` also deletes its logs.
pub async fn unlist(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    RawQuery(query): RawQuery,
) -> Result<Json<Value>> {
    let (kind, id) = status::read_title(&json!(kind), &json!(id))?;
    let delete = Params::new(query).one("deleteLogs") == Some("true");
    let mut store = app.store();
    let logs: Vec<Log> =
        store.logs().filter(|log| log.kind == kind && log.media_id.as_deref() == Some(&id)).cloned().collect();
    let (count, has_status) = (logs.len(), store.document(Kind::MediaStatus, &format!("{kind}:{id}")).is_some());
    let hidden = count > 0 && !delete;
    let change = status::unlist(&store, &kind, &id, hidden);
    if count == 0 && change.is_none() {
        let message = "Media not found in your immersion list";
        return Err(ApiError::new("immersionList.mediaNotFound", 404, message));
    }
    let changes = change.into_iter().collect();
    if hidden {
        store.apply(changes)?;
    } else {
        logs::remove(&app, &mut store, logs, changes)?;
    }
    Ok(Json(json!({
        "mediaId": id, "type": kind, "deletedLogs": if hidden { 0 } else { count }, "hidden": hidden,
        "removedStatus": !hidden && has_status,
    })))
}

/// Characters of listed titles by `type:id`, from Jiten.
pub async fn lengths(app: &App) -> Value {
    let titles = crate::immersion_list::without_length(&app.store());
    json!(lengths_of(app, &titles, true).await.0)
}

/// Characters of titles by `type:id`, and the number of titles that the app did not ask for yet. The answers
/// from before cost no request. `may_ask` allows some more requests.
pub async fn lengths_of(app: &App, titles: &[Value], may_ask: bool) -> (Lengths, usize) {
    let mut lengths = Lengths::new();
    let mut add = |media: &Value, detail: Option<Arc<Value>>| {
        let count = detail.and_then(|detail| detail["mainDeck"]["characterCount"].as_i64());
        if let Some(count) = count.filter(|count| *count > 0) {
            lengths.insert(status::key(media_type(media), media["contentId"].as_str().unwrap_or_default()), count);
        }
    };
    let id = |media: &Value| media["contentId"].as_str().unwrap_or_default().to_string();
    let mut unasked = Vec::new();
    for media in titles {
        match app.library.known_jiten(media_type(media), &id(media), media) {
            Some(detail) => add(media, detail),
            None => unasked.push(media),
        }
    }
    let asked = if may_ask { unasked.len().min(MAX_LENGTH_LOOKUPS) } else { 0 };
    for part in unasked[..asked].chunks(LENGTH_LOOKUPS_AT_ONCE) {
        let details = part.iter().map(|media| async move { app.library.jiten(media_type(media), &id(media), media).await });
        for (media, detail) in part.iter().zip(join_all(details).await) {
            add(media, detail);
        }
    }
    (lengths, unasked.len() - asked)
}
