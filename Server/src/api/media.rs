use axum::extract::{Path, RawQuery, State};
use axum::http::{header, StatusCode};
use axum::response::IntoResponse;
use axum::Json;
use futures_util::future::join_all;
use serde_json::{json, Value};

use super::params::Params;
use super::{logs, App, Body};
use crate::error::{ApiError, Result};
use crate::languages;
use crate::library::{match_score, SEARCHABLE};
use crate::log::Log;
use crate::media::{parse_type, pick};
use crate::sources::{jiten, vndb, youtube};
use crate::store::{media_type, Change, Kind};
use crate::{activity, reviews, status, user, vndb_import};

/// The fields of a search result. A stored title has more, such as its description.
const FOUND: [&str; 18] = [
    "_id", "contentId", "type", "title", "contentImage", "coverImage", "episodes", "episodeDuration", "chapters",
    "volumes", "runtime", "pageCount", "isAdult", "isAdultImage", "synonyms", "releaseYear", "jitenDeckId",
    "jitenDifficulty",
];
const MAX_LENGTH_LOOKUPS: usize = 40;
const LENGTH_LOOKUPS_AT_ONCE: usize = 4;

fn not_found() -> ApiError {
    ApiError::new("media.notFound", 404, "Media not found")
}

/// The titles that match a text, with their score. The best match comes first.
/// Searches the titles of the user and the sources. A search without a language looks for
/// titles in all languages of the user.
pub(super) async fn find(app: &App, kinds: &[&str], query: &str, language: Option<String>) -> Vec<(f64, Value)> {
    let (own, wanted) = {
        let store = app.store();
        let own = store.all_known().filter(|media| kinds.contains(&media_type(media)) && match_score(query, media) > 0.0);
        let wanted = language.map_or_else(|| languages::of_user(&store), |code| vec![code]);
        (own.map(|media| pick(media, &FOUND)).collect(), wanted)
    };
    app.library.search(own, kinds, query, &wanted).await
}

fn read_language(params: &Params) -> Result<Option<String>> {
    match params.one("language") {
        None => Ok(None),
        Some(text) => languages::parse(text).map(Some).ok_or_else(|| ApiError::invalid("Invalid language")),
    }
}

pub async fn search(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let (Some(text), Some(kind)) = (params.one("search"), params.one("type")) else {
        return Err(ApiError::invalid("Invalid query parameters"));
    };
    let kind = parse_type(kind)?;
    if !SEARCHABLE.contains(&kind) {
        return Err(ApiError::new("immersionList.invalidMediaType", 400, "Unsupported media type"));
    }
    if text.trim().is_empty() {
        return Ok(Json(json!([])));
    }
    let limit = params.count("perPage", 10);
    let skip = params.count("page", 1).saturating_sub(1).saturating_mul(limit);
    let found = find(&app, &[kind], text, read_language(&params)?).await;
    Ok(Json(found.into_iter().skip(skip).take(limit).map(|(_, media)| media).collect()))
}

/// Searches all types. The limit applies to each type.
pub async fn search_all(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let text = params.one("search").map(str::trim).filter(|text| text.chars().count() >= 2);
    let text = text.ok_or_else(|| ApiError::invalid("Search query too short"))?;
    let limit = params.count("perPage", 3);
    let mut counts = [0; SEARCHABLE.len()];
    let mut found = find(&app, &SEARCHABLE, text, read_language(&params)?).await;
    found.retain(|(_, media)| {
        let Some(index) = SEARCHABLE.iter().position(|kind| *kind == media_type(media)) else { return false };
        counts[index] += 1;
        counts[index] <= limit
    });
    Ok(Json(found.into_iter().map(|(_, media)| media).collect()))
}

/// Details that AniList can add later, such as the number of volumes of a series that ended.
fn is_incomplete(media: &Value) -> bool {
    let fields: &[&str] = match media_type(media) {
        "anime" => &["episodes", "episodeDuration", "airingStartDate"],
        "manga" | "light-novel" => &["chapters", "volumes"],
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
        // The page works without the new details.
        if let Ok(Some(newer)) = app.library.title(kind, &id).await {
            fill(&mut media, &newer);
        }
    }
    let detail = app.library.jiten(kind, &id, &media).await;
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
    let status = store.document(Kind::MediaStatus, &format!("{kind}:{id}")).filter(|_| is_shown).unwrap_or(&Value::Null);
    media["isCompleted"] = json!(status["completed"] == true);
    media["completedAt"] = status["completedAt"].clone();
    media["autoCompleteSuppressed"] = json!(status["autoCompleteSuppressed"] == true);
    media["mediaStatus"] = status["status"].clone();
    media["jiten"] = json!(detail.as_deref());
    Ok(Json(media))
}

/// Changes a title of the database. The page offers this only for logged titles.
pub async fn update(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let missing = || ApiError::new("admin.mediaNotFound", 404, "Media not found");
    let deck = match &body["jitenDeckId"] {
        Value::Null => None,
        number => {
            let field = || json!({ "field": "jitenDeckId" });
            let number = number.as_u64().or_else(|| number.as_str()?.trim().parse().ok()).filter(|number| *number > 0);
            let invalid = || ApiError::new("admin.fieldMustBeNumber", 400, "jitenDeckId must be a number").params(field());
            let number = number.ok_or_else(invalid)?;
            Some((number, app.library.sources.jiten_deck(number).await?.ok_or_else(missing)?))
        }
    };
    let mut store = app.store();
    let mut media = store.all_media().find(|media| media["_id"] == id).cloned().ok_or_else(missing)?;
    if let Some((number, detail)) = deck {
        media["jitenDeckId"] = json!(number);
        media["jitenDifficulty"] = json!(jiten::difficulty(&detail["mainDeck"]));
    } else if body.get("jitenDeckId").is_some() {
        (media["jitenDeckId"], media["jitenDifficulty"]) = (Value::Null, Value::Null);
    }
    for field in ["contentTitleNative", "contentTitleRomaji", "contentTitleEnglish"] {
        let Some(name) = body["title"][field].as_str().map(str::trim) else { continue };
        if name.is_empty() && field == "contentTitleNative" {
            return Err(ApiError::new("admin.nativeTitleRequired", 400, "Native title cannot be empty"));
        }
        media["title"][field] = json!(Some(name).filter(|name| !name.is_empty()));
    }
    for field in ["coverImage", "contentImage"] {
        if let Some(address) = body[field].as_str().map(str::trim) {
            media[field] = json!(Some(address).filter(|address| !address.is_empty()));
        }
    }
    if body["isAdult"].is_boolean() {
        media["isAdult"] = body["isAdult"].clone();
    }
    for field in ["genres", "synonyms", "platforms"] {
        if let Some(names) = body[field].as_array() {
            let names = names.iter().filter_map(Value::as_str).map(str::trim).filter(|name| !name.is_empty());
            media[field] = names.collect();
        }
    }
    if body["description"].is_array() {
        media["description"] = body["description"].clone();
    }
    for field in ["episodes", "episodeDuration", "chapters", "volumes", "characters", "seasons", "runtime", "pageCount"] {
        let Some(value) = body.get(field) else { continue };
        let number = value.as_f64().or_else(|| value.as_str()?.trim().parse().ok()).filter(|number| number.is_finite());
        if number.is_none() && !value.is_null() {
            let error = ApiError::new("admin.fieldMustBeNumber", 400, format!("{field} must be a number"));
            return Err(error.params(json!({ "field": field })));
        }
        media[field] = json!(number.map(crate::stats::number));
    }
    store.apply(vec![Change::PutMedia(media.clone())])?;
    Ok(Json(json!({ "message": "Media updated", "media": media })))
}

/// The numbers of the Community tab. This app has one user, so it has no other people.
pub async fn community(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    let kind = parse_type(&kind)?;
    app.restore().await;
    let store = app.store();
    let status = store.document(Kind::MediaStatus, &format!("{kind}:{id}"));
    let status = status.filter(|status| status["hiddenFromList"] != true);
    let completed = status.is_some_and(|status| status["completed"] == true);
    let ratings: Vec<&Value> = reviews::of_title(&store, kind, &id).map(|review| &review["rating"]).collect();
    Ok(Json(json!({
        "stats": {
            "trackingUsers": i64::from(status.is_some()),
            "completedUsers": i64::from(completed),
            "inProgressUsers": i64::from(status.is_some_and(|status| status["status"] == "in_progress")),
            "completionRate": status.map(|_| if completed { 100 } else { 0 }),
            "completionDaysAverage": null,
            "completionDaysMedian": null,
            "completionTimeSampleSize": i64::from(completed),
            "reviewCount": ratings.len(),
            "averageRating": ratings.iter().find(|rating| rating.is_number()),
        },
        "friends": { "consuming": [], "completed": [] },
        "people": [],
        "activities": activity::of_title(&store, kind, &id, 10)?,
    })))
}

/// The characters of a visual novel. Routes and endings are not part of this server yet.
pub async fn vn_characters(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    if !vndb::is_vn_id(&id) {
        return Err(ApiError::new("vnRoute.mediaNotFound", 404, "Visual novel not found"));
    }
    let characters = app.library.characters(&id).await?;
    Ok(Json(json!({ "characters": *characters, "routes": [], "myLastRouteId": null })))
}

pub async fn vn_endings() -> Json<Value> {
    Json(json!({ "groups": [], "total": 0, "pending": [], "canModerate": false }))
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
        logs::remove(&mut store, logs, changes)?;
    }
    Ok(Json(json!({
        "mediaId": id, "type": kind, "deletedLogs": if hidden { 0 } else { count }, "hidden": hidden,
        "removedStatus": !hidden && has_status,
    })))
}

/// Characters of listed titles by `type:id`, from Jiten.
pub async fn lengths(app: &App) -> Value {
    let titles = crate::immersion_list::without_length(&app.store());
    let mut lengths = json!({});
    for part in titles[..titles.len().min(MAX_LENGTH_LOOKUPS)].chunks(LENGTH_LOOKUPS_AT_ONCE) {
        let details = part.iter().map(|media| async move {
            let id = media["contentId"].as_str().unwrap_or_default();
            app.library.jiten(media_type(media), id, media).await
        });
        for (media, detail) in part.iter().zip(join_all(details).await) {
            let count = detail.and_then(|detail| detail["mainDeck"]["characterCount"].as_i64());
            if let Some(count) = count.filter(|count| *count > 0) {
                lengths[format!("{}:{}", media_type(media), media["contentId"].as_str().unwrap_or_default())] = json!(count);
            }
        }
    }
    lengths
}

pub async fn reviews(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    Ok(Json(reviews::list_of_title(&app.store(), parse_type(&kind)?, &id)))
}

pub async fn user_reviews(
    State(app): State<App>,
    Path(name): Path<String>,
    RawQuery(query): RawQuery,
) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(reviews::list(&*app.owner(&name)?, params.count("page", 1), params.count("limit", 20))))
}

pub async fn review(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    app.restore().await;
    Ok(Json(reviews::read(&app.store(), &id)?))
}

pub async fn add_review(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    Body(body): Body,
) -> Result<(StatusCode, Json<Value>)> {
    let kind = parse_type(&kind)?;
    let created = reviews::create(&mut app.store(), kind, &id, &body)?;
    app.keep(vec![(kind.into(), id)]).await;
    Ok((StatusCode::CREATED, Json(created)))
}

type ReviewPath = Path<(String, String, String)>;

pub async fn edit_review(
    State(app): State<App>,
    Path((kind, media_id, id)): ReviewPath,
    Body(body): Body,
) -> Result<Json<Value>> {
    Ok(Json(reviews::update(&mut app.store(), parse_type(&kind)?, &media_id, &id, &body)?))
}

pub async fn delete_review(State(app): State<App>, Path((kind, media_id, id)): ReviewPath) -> Result<Json<Value>> {
    Ok(Json(reviews::delete(&mut app.store(), parse_type(&kind)?, &media_id, &id)?))
}

pub async fn like_review(State(app): State<App>, Path((kind, media_id, id)): ReviewPath) -> Result<Json<Value>> {
    Ok(Json(reviews::toggle_like(&mut app.store(), parse_type(&kind)?, &media_id, &id)?))
}

const VNDB_LIST_PAGES: usize = 20;

pub async fn preview_vndb_import(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let query = body["user"].as_str().and_then(vndb_import::read_user);
    let query = query.ok_or_else(|| ApiError::new("vndbImport.invalidUser", 400, "Invalid VNDB user"))?;
    let sources = &app.library.sources;
    let user = sources.vndb_user(&query).await.map_err(vndb_import::failed)?;
    let user = user.ok_or_else(|| ApiError::new("vndbImport.userNotFound", 404, "VNDB user not found"))?;
    let (mut rows, mut has_more) = (Vec::new(), true);
    for page in 1..=VNDB_LIST_PAGES {
        let found = sources.vndb_list(user["id"].as_str().unwrap_or_default(), page).await.map_err(vndb_import::failed)?;
        rows.extend(found.0);
        has_more = found.1;
        if !has_more {
            break;
        }
    }
    let items = vndb_import::preview(&app.store(), &rows);
    Ok(Json(json!({ "vndbUser": pick(&user, &["id", "username"]), "items": items, "unmatched": 0, "truncated": has_more })))
}

pub async fn import_vndb(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let items = vndb_import::read_items(&body)?;
    let missing: Vec<&str> = {
        let store = app.store();
        items.keys().map(String::as_str).filter(|id| store.known(id, "vn").is_none()).collect()
    };
    // Each part is saved at once, so a second try continues after an error.
    for ids in missing.chunks(vndb::PAGE_SIZE) {
        let found = app.library.sources.vndb_titles(ids).await.map_err(vndb_import::failed)?;
        let mut store = app.store();
        found.into_iter().for_each(|media| store.keep(media));
    }
    Ok(Json(vndb_import::import(&mut app.store(), &items, body["overwrite"] == true)?))
}
