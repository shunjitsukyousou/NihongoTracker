//! Fields of titles, and the places that keep a title without a log.
use std::collections::BTreeSet;

use serde_json::{json, Map, Value};

use crate::covers;
use crate::error::{ApiError, Result};
use crate::languages;
use crate::library::Ref;
use crate::nicknames;
use crate::series;
use crate::sources::year;
use crate::store::{media_type, Kind, Store};
use crate::user::owner;

pub const TITLES: [&str; 3] = ["contentTitleNative", "contentTitleRomaji", "contentTitleEnglish"];
/// The types of titles that can have a page, a review, or a place in a list.
pub const TYPES: [&str; 9] = ["anime", "manga", "light-novel", "vn", "video", "movie", "tv show", "game", "book"];
/// The fields that lists and favorites show.
const PREVIEW: [&str; 8] =
    ["contentId", "type", "title", "contentImage", "coverImage", "genres", "isAdult", "isAdultImage"];

pub fn name(media: Option<&Value>) -> Option<&str> {
    let title = &media?["title"];
    TITLES.iter().find_map(|name| title[*name].as_str().filter(|text| !text.is_empty()))
}

/// The year in which a title came out.
pub fn release_year(media: &Value) -> Option<i64> {
    let start = year(media["airingStartDate"].as_str()).or_else(|| media["releaseYear"].as_i64());
    start.or_else(|| year(media["publishedDate"].as_str()))
}

/// The name for the feed, which prefers Latin letters.
pub fn latin_name(media: &Value) -> Option<&str> {
    TITLES.iter().rev().find_map(|name| media["title"][*name].as_str().filter(|text| !text.is_empty()))
}

/// All titles and synonyms, and the nicknames that a search result has.
pub fn names(media: &Value) -> impl Iterator<Item = &str> {
    let synonyms = ["synonyms", "nicknames"].into_iter().flat_map(|field| media[field].as_array().into_iter().flatten());
    TITLES.iter().map(|name| &media["title"][*name]).chain(synonyms).filter_map(Value::as_str)
}

pub fn pick(value: &Value, fields: &[&str]) -> Value {
    let found = fields.iter().filter_map(|field| Some((field.to_string(), value.get(*field)?.clone())));
    Value::Object(found.collect::<Map<_, _>>())
}

/// A title as lists and favorites show it.
pub fn preview(store: &Store, media: &Value) -> Value {
    let mut view = pick(media, &PREVIEW);
    let id = media["contentId"].as_str().unwrap_or_default();
    view["originalLanguage"] = json!(languages::to_show(store, media_type(media), id));
    view
}

/// The fields of a title on a card of Browse and the recommendations.
pub fn card(media: &Value) -> Value {
    json!({
        "contentId": media["contentId"],
        "type": media["type"],
        "title": media["title"],
        "contentImage": media["contentImage"],
        "coverImage": media["coverImage"],
        "isAdult": media["isAdult"] == true,
        "isAdultImage": media["isAdultImage"] == true,
        "originalLanguage": media["originalLanguage"],
    })
}

/// Reads a type from an address or a request. Light novels had the name `reading` before.
pub fn parse_type(kind: &str) -> Result<&'static str> {
    let kind = kind.trim().to_lowercase();
    let kind = match kind.as_str() {
        "reading" | "ln" => "light-novel",
        "video game" | "videogame" => "game",
        "tv_show" => "tv show",
        kind => kind,
    };
    let known = TYPES.iter().find(|name| **name == kind).copied();
    known.ok_or_else(|| ApiError::new("immersionList.invalidMediaType", 400, "Invalid media type"))
}

/// The titles of the list statuses, media lists, favorites, pinned characters, texthooker sessions, forecasts,
/// nicknames, own covers, and groups of a series.
pub fn saved(store: &Store) -> BTreeSet<Ref> {
    let reference = |item: &Value, kind: &str, id: &str| Some((item[kind].as_str()?.into(), item[id].as_str()?.into()));
    let statuses = store.documents(Kind::MediaStatus).filter(|status| status["status"].is_string());
    let statuses = statuses.filter_map(|status| reference(status, "type", "mediaId"));
    let lists = store.documents(Kind::MediaList).filter_map(|list| list["entries"].as_array()).flatten();
    let users = store.documents(Kind::User).flat_map(|user| [&user["favorites"], &user["favoriteCharacters"]]);
    let favorites = users.filter_map(Value::as_array).flatten();
    let entries = lists.chain(favorites).filter_map(|entry| reference(entry, "mediaType", "mediaId"));
    let sessions = store.documents(Kind::TextSession).filter_map(|session| reference(session, "mediaType", "mediaId"));
    let forecasts = store.documents(Kind::Forecast).filter_map(|plan| reference(plan, "mediaType", "mediaId"));
    let nicknames = store.documents(Kind::Nicknames).filter_map(nicknames::title_of);
    let covers = store.documents(Kind::Cover).filter_map(covers::title_of);
    let series = store.documents(Kind::SeriesTitle).filter_map(series::title_of);
    statuses.chain(entries).chain(sessions).chain(forecasts).chain(nicknames).chain(covers).chain(series).collect()
}

/// The person who wrote a review or a comment.
pub fn author(store: &Store) -> Value {
    let mut author = pick(owner(store), &["_id", "username", "displayName", "avatar"]);
    author["avatar"] = json!(author["avatar"].as_str().unwrap_or_default());
    author
}
