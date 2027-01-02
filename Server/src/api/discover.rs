//! Browse and the recommendations.
use axum::extract::{Path, RawQuery, State};
use axum::http::StatusCode;
use axum::Json;
use chrono::{Datelike, Utc};
use serde_json::{json, Value};

use super::params::Params;
use super::{media, App, Body};
use crate::browse::{self, MAX_PAGE};
use crate::error::{ApiError, Result};
use crate::level_picks::{self, LISTENING, MAX_BONUS_PERCENT, READING};
use crate::library::{Limits, SEARCHABLE};
use crate::log::Category;
use crate::sources::vndb::BrowseFilter;
use crate::store::{Change, Kind, Store};
use crate::taste::MAX_TAGS;
use crate::{covers, languages, taste};
use crate::xp::{round, JITEN_MAX};

const MAX_GENRES: usize = 5;
const MAX_GENRE: usize = 80;
pub const MAX_QUERY: usize = 100;
const MAX_HIDDEN: usize = 1000;

/// The different values of a list with commas.
pub fn list<'a>(params: &'a Params, name: &'a str) -> Vec<&'a str> {
    let mut values: Vec<&str> = Vec::new();
    for value in params.all(name).flat_map(|list| list.split(',')).map(str::trim).filter(|value| !value.is_empty()) {
        if !values.contains(&value) {
            values.push(value);
        }
    }
    values
}

/// The languages of the titles: the one of the request, or else all languages of the user.
pub fn languages_of(app: &App, params: &Params) -> Result<Vec<String>> {
    match params.one("language").filter(|value| *value != "all") {
        None => Ok(languages::of_user(&app.store())),
        Some(text) => languages::parse(text).map(|code| vec![code]).ok_or_else(|| ApiError::invalid("Invalid language")),
    }
}

/// Whether the page asks for adult titles only.
fn only_adult(params: &Params) -> bool {
    params.one("adult") == Some("true")
}

fn genres_of(params: &Params) -> Vec<String> {
    let genres = list(params, "genres").into_iter().filter(|genre| genre.chars().count() <= MAX_GENRE);
    genres.map(String::from).collect()
}

/// The types of the request that a page allows, or all of them.
fn types_of(params: &Params, allowed: &[&'static str]) -> Vec<&'static str> {
    let wanted = list(params, "types");
    let types: Vec<&str> = allowed.iter().copied().filter(|kind| wanted.contains(kind)).collect();
    if types.is_empty() { allowed.to_vec() } else { types }
}

/// Shows the own covers in an answer with cards in `items`.
pub fn with_covers(store: &Store, mut answer: Value) -> Json<Value> {
    answer["items"].as_array_mut().into_iter().flatten().for_each(|media| covers::apply_to_card(store, media));
    Json(answer)
}

pub async fn browse(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let wanted = languages_of(&app, &params)?;
    let text: String = params.one("q").map(str::trim).unwrap_or_default().chars().take(MAX_QUERY).collect();
    let difficulty = |name| params.number(name).map(|value| round(value.clamp(0.0, JITEN_MAX), 100.0));
    let (mut low, mut high) = (difficulty("minJiten"), difficulty("maxJiten"));
    if low.zip(high).is_some_and(|(low, high)| low > high) {
        (low, high) = (high, low);
    }
    let years = 1900..=i64::from(Utc::now().year()) + 2;
    let mut genres = genres_of(&params);
    genres.truncate(MAX_GENRES);
    let filters = browse::Filters {
        types: types_of(&params, &SEARCHABLE),
        genres,
        // A name of a tag can have a comma.
        tags: params.one("tags").unwrap_or_default().split('|').filter(|tag| !tag.is_empty()).take(MAX_TAGS).map(String::from).collect(),
        year: params.one("year").and_then(|year| year.parse().ok()).filter(|year| years.contains(year)),
        min_difficulty: low,
        max_difficulty: high,
        sort: match params.one("sort") {
            Some("trending") => browse::Sort::Trending,
            Some("popular") => browse::Sort::Popular,
            Some("rated") => browse::Sort::Rated,
            Some("easiest") => browse::Sort::Easiest,
            Some("hardest") => browse::Sort::Hardest,
            _ if text.is_empty() => browse::Sort::Popular,
            _ => browse::Sort::Relevance,
        },
        page: params.count("page", 1).clamp(1, MAX_PAGE),
        limit: params.count("limit", 24).clamp(1, 48),
        languages: wanted,
        voiced: match params.one("voiced") {
            None | Some("any") => None,
            Some("full") => Some(4),
            Some("partial") => Some(3),
            Some("ero") => Some(2),
            Some("none") => Some(1),
            Some(_) => return Err(ApiError::invalid("Invalid voiced")),
        },
        only_adult: only_adult(&params),
    };
    let found = if text.is_empty() {
        None
    } else {
        let language = (filters.languages.len() == 1).then(|| filters.languages[0].clone());
        let limits = Limits {
            vns: Some(BrowseFilter { voiced: filters.voiced }),
            only_adult: filters.only_adult,
            ..Limits::default()
        };
        Some(media::find(&app, &filters.types, &text, language, limits).await)
    };
    let catalogue = app.library.catalogue.snapshot();
    let store = app.store();
    Ok(with_covers(&store, browse::browse(&store, &catalogue, &filters, found.as_ref(), Utc::now())))
}

pub async fn genres(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let wanted = languages_of(&app, &params)?;
    let types = types_of(&params, &SEARCHABLE);
    let catalogue = app.library.catalogue.snapshot();
    Ok(Json(json!({ "genres": browse::all_genres(&app.store(), &catalogue, &types, &wanted, only_adult(&params)) })))
}

/// Titles near the level of the user. The level uses Jiten difficulty, which only Japanese titles
/// have, so another language gets no titles.
pub async fn level(State(app): State<App>, RawQuery(query): RawQuery) -> Json<Value> {
    let params = Params::new(query);
    let language = params.one("language").filter(|value| *value != "all").and_then(languages::parse);
    if language.as_deref().is_some_and(|code| code != languages::JAPANESE) {
        return Json(json!({ "items": [], "hasHistory": false, "languageWithoutDifficulty": true }));
    }
    let category = if params.one("category") == Some("listening") { Category::Listening } else { Category::Reading };
    // The bonus filter has steps of 5 percent.
    let percent = |name, or| params.number(name).map_or(or, |value: f64| round(value.clamp(0.0, MAX_BONUS_PERCENT) / 5.0, 1.0) * 5.0);
    let (a, b) = (percent("bonusMin", 0.0), percent("bonusMax", MAX_BONUS_PERCENT));
    let bonus = Some((a.min(b), a.max(b))).filter(|(low, high)| *low > 0.0 || *high < MAX_BONUS_PERCENT);
    let mut genres = genres_of(&params);
    genres.truncate(MAX_GENRES);
    let filters = level_picks::Filters {
        types: types_of(&params, level_picks::types(category)),
        genres,
        shift: round(params.number("shift").unwrap_or(0.0).clamp(-1.0, 1.0), 4.0),
        bonus,
        sort: match params.one("sort") {
            Some("popular") => level_picks::Sort::Popular,
            Some("easiest") => level_picks::Sort::Easiest,
            Some("hardest") => level_picks::Sort::Hardest,
            _ => level_picks::Sort::Recommended,
        },
        limit: params.count("limit", 12).clamp(1, 30),
    };
    let catalogue = app.library.catalogue.snapshot();
    let store = app.store();
    with_covers(&store, level_picks::recommend(&store, &catalogue, category, &filters, Utc::now()))
}

/// Titles that share features with the logged ones.
pub async fn taste(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let kind = params.one("type").unwrap_or("vn");
    if kind != "vn" && !taste::ANILIST_TYPES.contains(&kind) {
        return Err(ApiError::invalid("Invalid recommendation type"));
    }
    let genres = genres_of(&params);
    if genres.len() > MAX_GENRES {
        return Err(ApiError::invalid(format!("Choose at most {MAX_GENRES} genres")));
    }
    let score = match params.one("minScore") {
        None => 0.0,
        Some(_) => params.number("minScore").filter(|score| (0.0..=10.0).contains(score))
            .ok_or_else(|| ApiError::invalid("The minimum score must be from 0 to 10"))?,
    };
    let filters = taste::Filters {
        genres,
        min_rating: round(score * 10.0, 1.0),
        sort: match params.one("sort") {
            None | Some("match") => taste::Sort::Match,
            Some("rating") => taste::Sort::Rating,
            Some("popularity") => taste::Sort::Popularity,
            Some(_) => return Err(ApiError::invalid("Invalid sort")),
        },
        hide_listed: matches!(params.one("hideListed"), Some("true" | "1")),
        limit: params.count("limit", 12).clamp(1, 30),
        languages: languages_of(&app, &params)?,
    };
    let history = taste::history(&app.store(), kind);
    let ids: Vec<&str> = history.iter().map(|(id, _)| id.as_str()).collect();
    let liked = app.library.features(kind, &ids).await;
    let catalogue = app.library.catalogue.snapshot();
    let store = app.store();
    Ok(with_covers(&store, taste::recommend(&store, &catalogue, kind, &history, &liked, &filters)))
}

fn invalid_title() -> ApiError {
    ApiError::new("levelRecommendations.invalidMedia", 400, "Choose a valid title to hide")
}

fn hidden_key(kind: &str, id: &str) -> Result<String> {
    let is_valid = (READING.contains(&kind) || LISTENING.contains(&kind)) && !id.is_empty() && id.len() <= 100;
    if is_valid { Ok(format!("{kind}:{id}")) } else { Err(invalid_title()) }
}

/// Hides a title from all recommendations.
pub async fn hide(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    let text = |field: &str| body[field].as_str().map(str::trim).unwrap_or_default();
    let (kind, id) = (text("mediaType"), text("mediaId"));
    let key = hidden_key(kind, id)?;
    if app.library.catalogue.snapshot().get(kind, id).is_none() {
        app.title(kind, id).await?.ok_or_else(invalid_title)?;
    }
    let mut store = app.store();
    if store.documents(Kind::HiddenRecommendation).count() >= MAX_HIDDEN {
        let message = "You reached the limit of hidden titles";
        return Err(ApiError::new("levelRecommendations.dismissalLimit", 400, message));
    }
    store.apply(vec![Change::Put(Kind::HiddenRecommendation, key, json!({ "mediaType": kind, "mediaId": id }))])?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn show_again(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<StatusCode> {
    app.store().apply(vec![Change::Delete(Kind::HiddenRecommendation, hidden_key(&kind, &id)?)])?;
    Ok(StatusCode::NO_CONTENT)
}

