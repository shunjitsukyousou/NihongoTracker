//! The feed. Its entries come from the logs and the reviews on each request, so they always match
//! them. The database stores only the pin, in the owner. An entry has the ID of its log or review.
use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::{date_text, is_id, parse_date, Log};
use crate::log_view::{present, LIST_MEDIA};
use crate::media::{author, latin_name};
use crate::store::{Change, Kind, Store};
use crate::user::{self, owner};

const MAX_PAGE: usize = 50;
const DEFAULT_PAGE: usize = 20;
const LOG: &str = "immersion_log";
const NOTABLE_LOG: &str = "notable_immersion_session";
const REVIEW: &str = "media_review";
/// The types that the frontend can ask for. Only the first three have entries.
const TYPES: [&str; 13] = [
    LOG, NOTABLE_LOG, REVIEW, "media_started", "media_completed", "journal_entry", "level_milestone",
    "streak_milestone", "achievement_unlocked", "personal_record", "goal_completed", "post", "duel_won",
];

fn fail<T>(code: &'static str, status: u16, message: &str) -> Result<T> {
    Err(ApiError::new(code, status, message))
}

#[derive(Clone, Copy)]
enum Source<'a> {
    Log(&'a Log),
    Review(&'a Value),
}

impl<'a> Source<'a> {
    fn id(&self) -> &'a str {
        match self {
            Source::Log(log) => &log.id,
            Source::Review(review) => review["_id"].as_str().unwrap_or_default(),
        }
    }

    fn date(&self) -> DateTime<Utc> {
        match self {
            Source::Log(log) => log.date,
            Source::Review(review) => review["createdAt"].as_str().and_then(parse_date).unwrap_or_default(),
        }
    }

    fn kind(&self) -> &'static str {
        match self {
            Source::Log(log) if is_notable(log) => NOTABLE_LOG,
            Source::Log(_) => LOG,
            Source::Review(_) => REVIEW,
        }
    }

    /// The type and the ID of the title.
    fn title(&self) -> (&'a str, &'a str) {
        match self {
            Source::Log(log) => (&log.kind, log.media_id.as_deref().unwrap_or_default()),
            Source::Review(review) => {
                let text = |field: &str| review[field].as_str().unwrap_or_default();
                (text("mediaType"), text("mediaContentId"))
            }
        }
    }
}

fn is_notable(log: &Log) -> bool {
    let reaches = |value: Option<f64>, least: f64| value.unwrap_or(0.0) >= least;
    let is_long = reaches(log.time, 30.0)
        || reaches(log.episodes, 2.0)
        || reaches(log.pages, 25.0)
        || reaches(log.chars, 3000.0);
    log.xp >= 250 && is_long
}

/// All entries in no order. A log with an unknown date has no place in the feed.
fn sources(store: &Store) -> impl Iterator<Item = Source<'_>> {
    let logs = store.logs().filter(|log| !log.unknown_date).map(Source::Log);
    logs.chain(store.documents(Kind::Review).map(Source::Review))
}

fn find<'a>(store: &'a Store, id: &str) -> Result<Source<'a>> {
    if !is_id(id) {
        return fail("activity.invalidId", 400, "Invalid activity ID");
    }
    let log = store.log(id).filter(|log| !log.unknown_date).map(Source::Log);
    let source = log.or_else(|| store.document(Kind::Review, id).map(Source::Review));
    source.ok_or_else(|| ApiError::new("activity.notFound", 404, "Activity not found"))
}

fn metadata(store: &Store, source: Source) -> Value {
    let (kind, media_id) = source.title();
    let mut data = match source {
        Source::Log(log) => json!({
            "logType": kind, "mediaType": kind, "mediaId": log.media_id, "mediaTitle": log.media_title,
            "xp": log.xp, "description": log.description,
        }),
        Source::Review(review) => json!({
            "mediaType": kind, "mediaId": media_id, "summary": review["summary"], "rating": review["rating"],
        }),
    };
    if let Source::Log(log) = source {
        for (field, value) in [("time", log.time), ("chars", log.chars), ("pages", log.pages), ("episodes", log.episodes)] {
            data[field] = json!(value);
        }
    }
    if let Some(media) = store.known(media_id, kind) {
        let image = [&media["contentImage"], &media["coverImage"]].into_iter().find(|image| image.is_string());
        data["mediaImage"] = json!(image);
        data["isAdult"] = media["isAdult"].clone();
        data["isAdultImage"] = media["isAdultImage"].clone();
        if let Some(name) = latin_name(media) {
            data["mediaTitle"] = json!(name);
        }
    }
    if let Some(fields) = data.as_object_mut() {
        fields.retain(|_, value| !value.is_null());
    }
    data
}

fn present_entry(store: &Store, source: Source) -> Result<Value> {
    let (id, kind, date) = (source.id(), source.kind(), date_text(&source.date()));
    let (target, log, updated) = match source {
        Source::Log(log) => ("log", Some(present(store, log, Some(&LIST_MEDIA))?), json!(date_text(&log.updated_at))),
        Source::Review(review) => ("mediaReview", None, review["updatedAt"].clone()),
    };
    Ok(json!({
        "_id": id,
        "actor": author(store),
        "type": kind,
        "targetType": target,
        "targetId": id,
        "metadata": metadata(store, source),
        "importance": if kind == NOTABLE_LOG { "important" } else { "normal" },
        "log": log,
        "occurredAt": date,
        "createdAt": date,
        "updatedAt": updated,
    }))
}

/// The feed entry of a log card, which the pin uses. Null means that the log has no place in the feed.
pub fn summary(log: &Log) -> Value {
    if log.unknown_date {
        return Value::Null;
    }
    json!({ "activityId": log.id })
}

/// The part of the feed that a request asks for.
#[derive(Default)]
pub struct Query<'a> {
    pub scope: Option<&'a str>,
    pub types: Option<&'a str>,
    pub exclude_types: Option<&'a str>,
    /// The date and the ID of the last entry on the page before.
    pub before: Option<&'a str>,
    pub limit: usize,
}

fn read_types(list: Option<&str>) -> Result<Option<Vec<&str>>> {
    let Some(list) = list else { return Ok(None) };
    let types: Vec<&str> = list.split(',').map(str::trim).collect();
    if types.iter().all(|kind| TYPES.contains(kind)) {
        Ok(Some(types))
    } else {
        fail("activity.invalidType", 400, "Invalid activity type")
    }
}

fn read_cursor(text: &str) -> Result<(DateTime<Utc>, &str)> {
    let (date, id) = text.rsplit_once('|').unwrap_or((text, ""));
    match parse_date(date) {
        Some(date) if id.is_empty() || is_id(id) => Ok((date, id)),
        _ => fail("activity.invalidCursor", 400, "Invalid activity cursor"),
    }
}

fn page_size(limit: usize) -> usize {
    if limit == 0 { DEFAULT_PAGE } else { limit.min(MAX_PAGE) }
}

/// The feed has three scopes. `global` and `following` show all entries, and `user` puts the
/// pinned entry first.
pub fn feed(store: &Store, query: &Query) -> Result<Value> {
    let scope = query.scope.unwrap_or("following");
    if !["global", "following", "user"].contains(&scope) {
        return fail("activity.invalidScope", 400, "Invalid feed scope");
    }
    let (types, excluded) = (read_types(query.types)?, read_types(query.exclude_types)?.unwrap_or_default());
    let before = query.before.map(read_cursor).transpose()?;
    let limit = page_size(query.limit);
    let pinned = owner(store)["pinnedActivity"].as_str().filter(|_| scope == "user");
    let pinned = pinned.and_then(|id| find(store, id).ok());

    let mut entries: Vec<(DateTime<Utc>, &str, Source)> = sources(store)
        .filter(|source| types.as_ref().is_none_or(|types| types.contains(&source.kind())))
        .filter(|source| !excluded.contains(&source.kind()))
        .filter(|source| pinned.is_none_or(|pinned| pinned.id() != source.id()))
        .map(|source| (source.date(), source.id(), source))
        .filter(|(date, id, _)| before.is_none_or(|before| (*date, *id) < before))
        .collect();
    entries.sort_by(|a, b| (b.0, b.1).cmp(&(a.0, a.1)));
    let next = (entries.len() > limit).then(|| {
        let (date, id, _) = &entries[limit - 1];
        format!("{}|{id}", date_text(date))
    });
    let page = entries.iter().take(limit).map(|(_, _, source)| present_entry(store, *source));
    // Only the first page has the pinned entry.
    let pinned = pinned.filter(|_| before.is_none()).map(|source| present_entry(store, source)).transpose()?;
    Ok(json!({ "pinned": pinned, "activities": page.collect::<Result<Vec<_>>>()?, "nextCursor": next }))
}

/// The newest entries of one title.
pub fn of_title(store: &Store, kind: &str, id: &str, limit: usize) -> Result<Vec<Value>> {
    let mut entries: Vec<Source> = sources(store).filter(|source| source.title() == (kind, id)).collect();
    entries.sort_by_key(|source| std::cmp::Reverse((source.date(), source.id())));
    entries.into_iter().take(limit).map(|source| present_entry(store, source)).collect()
}

/// Checks that a log has a feed entry, so the owner can pin it.
pub fn check_log(store: &Store, id: &str) -> Result<()> {
    if !is_id(id) {
        return fail("activity.invalidId", 400, "Invalid activity ID");
    }
    match store.log(id) {
        None => fail("log.notFound", 404, "Log not found"),
        Some(log) if log.unknown_date => fail("activity.unavailable", 400, "This log cannot appear in the feed"),
        Some(_) => Ok(()),
    }
}

pub fn pin(store: &mut Store, id: Option<&str>) -> Result<()> {
    if let Some(id) = id {
        find(store, id)?;
    }
    store.apply(vec![user::change(store, |user| user["pinnedActivity"] = json!(id))])
}

/// Removes the pin of a deleted log or review.
pub fn forget(store: &Store, ids: &[&str]) -> Option<Change> {
    let pinned = owner(store)["pinnedActivity"].as_str();
    pinned.is_some_and(|id| ids.contains(&id)).then(|| user::change(store, |user| user["pinnedActivity"] = Value::Null))
}
