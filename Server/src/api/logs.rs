use std::collections::{BTreeSet, HashMap};

use axum::extract::{Path, RawQuery, State};
use axum::http::{HeaderMap, StatusCode};
use axum::Json;
use chrono::{DateTime, Utc};
use serde_json::{json, Map, Value};

use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::log::{is_id, new_id, parse_date, Log, LOG_TYPES};
use crate::status;
use crate::store::{media_type, Change, Kind, Store};
use crate::xp::{self, Amounts};
use crate::{stats, user};

struct Params(Vec<(String, String)>);

impl Params {
    fn new(query: Option<String>) -> Self {
        let query = query.unwrap_or_default();
        Self(
            form_urlencoded::parse(query.as_bytes())
                // The frontend writes a list as `type[]=a&type[]=b`.
                .map(|(key, value)| (key.split('[').next().unwrap_or_default().to_string(), value.into_owned()))
                .filter(|(_, value)| !value.is_empty())
                .collect(),
        )
    }

    fn all<'a>(&'a self, name: &'a str) -> impl Iterator<Item = &'a str> {
        self.0.iter().filter(move |(key, _)| key == name).map(|(_, value)| value.as_str())
    }

    fn one(&self, name: &str) -> Option<&str> {
        self.0.iter().find(|(key, _)| key == name).map(|(_, value)| value.as_str())
    }

    fn number(&self, name: &str) -> Option<f64> {
        self.one(name)?.trim().parse().ok().filter(|value: &f64| value.is_finite())
    }

    fn count(&self, name: &str, default: usize) -> usize {
        self.one(name).and_then(|value| value.parse().ok()).unwrap_or(default)
    }
}

const TITLES: [&str; 3] = ["contentTitleNative", "contentTitleRomaji", "contentTitleEnglish"];

fn media_name(media: Option<&Value>) -> Option<&str> {
    let title = &media?["title"];
    TITLES.iter().find_map(|name| title[*name].as_str().filter(|text| !text.is_empty()))
}

fn pick(value: &Value, fields: &[&str]) -> Value {
    let found = fields.iter().filter_map(|field| Some((field.to_string(), value.get(*field)?.clone())));
    Value::Object(found.collect::<Map<_, _>>())
}

fn log_media<'a>(store: &'a Store, log: &Log) -> Option<&'a Value> {
    store.media(log.media_id.as_deref()?, &log.kind)
}

/// A log as the lists show it: with its title, the names of its tags, and a description.
fn present(store: &Store, log: &Log, media_fields: Option<&[&str]>) -> Result<Value> {
    let media = log_media(store, log);
    let mut body = serde_json::to_value(log)?;
    if log.description.trim().is_empty() {
        let text = media_name(media).or(log.media_title.as_deref()).unwrap_or_default();
        body["description"] = json!(text);
    }
    if let Some(media) = media {
        body["media"] = media_fields.map_or_else(|| media.clone(), |fields| pick(media, fields));
    }
    let tags = log.tags.iter().filter_map(|id| store.document(Kind::Tag, id));
    body["tags"] = tags.map(|tag| pick(tag, &["_id", "name", "color"])).collect();
    Ok(body)
}

const LIST_MEDIA: [&str; 6] = ["contentId", "title", "contentImage", "type", "isAdult", "isAdultImage"];

fn amount(log: &Log, field: &str) -> Option<f64> {
    match field {
        "xp" => Some(log.xp as f64),
        "episodes" => log.episodes,
        "volume" => log.volume,
        "pages" => log.pages,
        "chars" => log.chars,
        "time" => log.time,
        "readingSpeed" => match (log.chars, log.time) {
            (Some(chars), Some(time)) if chars > 0.0 && time > 0.0 => Some(chars / time * 60.0),
            _ => None,
        },
        _ => Some(log.date.timestamp_millis() as f64),
    }
}

/// The limits for one amount. An exact value replaces the range.
fn range(params: &Params, field: &'static str) -> Result<Option<(&'static str, f64, f64)>> {
    if let Some(exact) = params.number(field) {
        return Ok(Some((field, exact, exact)));
    }
    let low = params.number(&format!("{field}Min"));
    let high = params.number(&format!("{field}Max"));
    if low.is_none() && high.is_none() {
        return Ok(None);
    }
    let (low, high) = (low.unwrap_or(f64::MIN), high.unwrap_or(f64::MAX));
    if low > high {
        let message = format!("{field}Min cannot be greater than {field}Max");
        return Err(ApiError::new("log.rangeMinAboveMax", 400, message).params(json!({ "field": field })));
    }
    Ok(Some((field, low, high)))
}

fn search(store: &Store, params: &Params) -> Result<Vec<Value>> {
    let types: Vec<&str> = params.all("type").collect();
    let date = |name| params.one(name).and_then(parse_date);
    let (start, end) = (date("start"), date("end"));
    let text = params.one("search").map(str::to_lowercase);
    let title = params.one("mediaTitle").map(|text| text.trim().to_lowercase()).filter(|text| !text.is_empty());
    let media_id = params.one("mediaId");
    let tags: Vec<&str> = params.all("tags").flat_map(|list| list.split(',')).map(str::trim).filter(|id| is_id(id)).collect();
    let all_tags = params.one("tagsMode").is_some_and(|mode| mode.eq_ignore_ascii_case("all"));
    let mut ranges = Vec::new();
    for field in ["volume", "episodes", "pages", "chars", "time"] {
        ranges.extend(range(params, field)?);
    }
    let sort = params.one("sortBy").unwrap_or("date");

    let title_matches = |log: &Log, wanted: &str| {
        let has = |text: &str| text.to_lowercase().contains(wanted);
        log.media_title.as_deref().is_some_and(has)
            || log_media(store, log).is_some_and(|media| {
                let synonyms = media["synonyms"].as_array().into_iter().flatten();
                TITLES.iter().map(|name| &media["title"][*name]).chain(synonyms).filter_map(Value::as_str).any(has)
            })
    };
    let mut logs: Vec<&Log> = store
        .logs()
        .filter(|log| types.is_empty() || types.contains(&log.kind.as_str()))
        .filter(|log| start.is_none_or(|start| log.date >= start) && end.is_none_or(|end| log.date <= end))
        .filter(|log| text.as_deref().is_none_or(|text| log.description.to_lowercase().contains(text)))
        .filter(|log| title.as_deref().is_none_or(|title| title_matches(log, title)))
        .filter(|log| media_id.is_none_or(|id| log.media_id.as_deref() == Some(id)))
        .filter(|log| {
            let has = |id: &&str| log.tags.iter().any(|tag| tag == id);
            tags.is_empty() || if all_tags { tags.iter().all(has) } else { tags.iter().any(has) }
        })
        .filter(|log| {
            ranges.iter().all(|(field, low, high)| amount(log, field).is_some_and(|value| value >= *low && value <= *high))
        })
        .filter(|log| sort != "readingSpeed" || amount(log, sort).is_some())
        .collect();

    let ascending = params.one("sortDirection") == Some("asc");
    logs.sort_by(|a, b| {
        let order = match (amount(a, sort), amount(b, sort)) {
            (Some(a), Some(b)) => a.total_cmp(&b),
            (a, b) => a.is_some().cmp(&b.is_some()),
        };
        let order = if ascending { order } else { order.reverse() };
        order.then_with(|| b.date.cmp(&a.date)).then_with(|| b.id.cmp(&a.id))
    });

    // The videos of one playlist count as one entry of a page.
    let mut groups: Vec<Vec<&Log>> = Vec::new();
    let mut batches: HashMap<&str, usize> = HashMap::new();
    for log in logs {
        match log.playlist_batch_id.as_deref().filter(|id| !id.is_empty()) {
            Some(batch) => match batches.get(batch) {
                Some(&index) => groups[index].push(log),
                None => {
                    batches.insert(batch, groups.len());
                    groups.push(vec![log]);
                }
            },
            None => groups.push(vec![log]),
        }
    }
    let limit = params.count("limit", 10);
    let skip = params.count("page", 1).saturating_sub(1) * limit;
    let limit = if limit == 0 { usize::MAX } else { limit };
    groups
        .into_iter()
        .skip(skip)
        .take(limit)
        .flatten()
        .map(|log| {
            let mut body = present(store, log, Some(&LIST_MEDIA))?;
            body["social"] = Value::Null;
            Ok(body)
        })
        .collect()
}

pub async fn list(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    Ok(Json(json!(search(&*app.owner(&name)?, &Params::new(query))?)))
}

/// The newest log of each unfinished title.
pub async fn recent(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let store = app.owner(&name)?;
    let limit = Params::new(query).count("limit", 4);
    let hidden = user::owner(&store)["settings"]["hiddenRecentMedia"].as_array().cloned().unwrap_or_default();
    let mut newest: HashMap<&str, &Log> = HashMap::new();
    for log in store.logs() {
        let Some(id) = log.media_id.as_deref().filter(|id| !id.is_empty()) else { continue };
        let best = newest.entry(id).or_insert(log);
        if (log.date, &log.id) > (best.date, &best.id) {
            *best = log;
        }
    }
    let mut logs: Vec<&Log> = newest
        .into_values()
        .filter(|log| !hidden.iter().any(|id| id.as_str() == log.media_id.as_deref()))
        .filter(|log| !status::is_completed(&store, log))
        .collect();
    logs.sort_by(|a, b| b.date.cmp(&a.date).then_with(|| b.id.cmp(&a.id)));
    let logs = logs.into_iter().take(limit).map(|log| {
        let mut body = present(&store, log, None)?;
        body["isAdult"] = json!(body["media"]["isAdult"].as_bool().unwrap_or(false));
        Ok(body)
    });
    Ok(Json(Value::Array(logs.collect::<Result<_>>()?)))
}

pub async fn log_screen(State(app): State<App>, RawQuery(query): RawQuery) -> Json<Value> {
    let store = app.store();
    Json(stats::log_screen(&store, user::day_rule(&store), Params::new(query).one("type"), Utc::now()))
}

fn find<'a>(store: &'a Store, id: &str) -> Result<&'a Log> {
    store.log(id).ok_or_else(|| ApiError::new("log.notFound", 404, "Log not found"))
}

pub async fn read(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let store = app.store();
    let mut body = present(&store, find(&store, &id)?, Some(&["contentId", "title", "contentImage", "type", "isAdult"]))?;
    body["isAdult"] = json!(body["media"]["isAdult"].as_bool().unwrap_or(false));
    Ok(Json(body))
}

fn text(body: &Value, field: &str) -> Option<String> {
    body[field].as_str().map(str::trim).filter(|text| !text.is_empty()).map(String::from)
}

/// Reads an amount. `None` means that the request does not change it.
fn read_amount(body: &Value, field: &str) -> Result<Option<Option<f64>>> {
    match body.get(field) {
        None => Ok(None),
        Some(Value::Null) => Ok(Some(None)),
        Some(Value::String(text)) if text.trim().is_empty() => Ok(Some(None)),
        Some(value) => {
            let number = value.as_f64().or_else(|| value.as_str()?.trim().parse().ok());
            number.map(|number| Some(Some(number))).ok_or_else(|| ApiError::invalid(format!("Validation Error: {field}")))
        }
    }
}

fn read_tags(store: &Store, body: &Value) -> Result<Option<Vec<String>>> {
    let Some(tags) = body.get("tags").filter(|tags| !tags.is_null()) else { return Ok(None) };
    let tags = tags.as_array().ok_or_else(|| ApiError::invalid("Invalid tags"))?;
    let ids = tags.iter().map(|tag| tag.as_str().or_else(|| tag["_id"].as_str()));
    let ids: Option<Vec<String>> = ids.map(|id| id.filter(|id| is_id(id)).map(String::from)).collect();
    let mut ids = ids.ok_or_else(|| ApiError::invalid("Invalid tags"))?;
    // A tag that no longer exists must not block the save.
    ids.retain(|id| store.document(Kind::Tag, id).is_some());
    Ok(Some(ids))
}

fn read_date(body: &Value) -> Result<Option<DateTime<Utc>>> {
    match &body["date"] {
        Value::Null => Ok(None),
        Value::String(text) => parse_date(text).map(Some).ok_or_else(|| ApiError::invalid("Validation Error: date")),
        _ => Err(ApiError::invalid("Validation Error: date")),
    }
}

fn set_amounts(log: &mut Log, body: &Value) -> Result<()> {
    for (field, target) in [
        ("episodes", &mut log.episodes),
        ("volume", &mut log.volume),
        ("pages", &mut log.pages),
        ("time", &mut log.time),
        ("chars", &mut log.chars),
    ] {
        if let Some(value) = read_amount(body, field)? {
            *target = value;
        }
    }
    Ok(())
}

/// The title of a new log, from the data that the form sends.
fn new_media(log: &Log, data: &Value) -> Option<Value> {
    let id = log.media_id.as_deref()?;
    if !data.is_object() || matches!(log.kind.as_str(), "audio" | "other") {
        return None;
    }
    let mut media = pick(
        data,
        &[
            "contentImage", "coverImage", "episodes", "episodeDuration", "synonyms", "chapters", "volumes",
            "pageCount", "authors", "publishedDate", "isAdult", "description", "jitenDifficulty", "characters",
        ],
    );
    media["_id"] = json!(new_id());
    media["contentId"] = json!(id);
    media["type"] = json!(log.kind);
    media["title"] = pick(data, &TITLES);
    Some(media)
}

pub async fn preview(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let store = app.store();
    let kind = body["type"].as_str().ok_or_else(|| ApiError::new("log.typeNotFound", 400, "Log type not found"))?;
    let value = |field| read_amount(&body, field).map(Option::flatten);
    let amounts = Amounts {
        kind, time: value("time")?, chars: value("chars")?, pages: value("pages")?, episodes: value("episodes")?,
    };
    let difficulty = body["mediaId"].as_str().and_then(|id| store.difficulty(id));
    let (xp, breakdown) = xp::for_new_log(&store, &amounts, difficulty);
    Ok(Json(json!({ "xp": xp, "xpBreakdown": breakdown })))
}

fn celebration(store: &Store, log: &Log, level_before: i64) -> Value {
    let stats = stats::user_stats(store, user::day_rule(store), Utc::now());
    let level = stats["userLevel"].as_i64().unwrap_or(0);
    let mut result = json!({
        "xpGained": log.xp,
        "streak": stats["currentStreak"],
        "xp": {
            "current": stats["userXp"], "toCurrentLevel": stats["userXpToCurrentLevel"],
            "toNextLevel": stats["userXpToNextLevel"], "level": level,
        },
    });
    if level > level_before {
        result["levelUp"] = json!({ "from": level_before, "to": level });
    }
    result
}

pub async fn create(State(app): State<App>, headers: HeaderMap, Body(body): Body) -> Result<Json<Value>> {
    let key = headers.get("idempotency-key").map(|key| key.to_str().unwrap_or_default().to_string());
    if key.as_deref().is_some_and(|key| {
        key.is_empty() || key.len() > 128 || !key.bytes().all(|c| c.is_ascii_alphanumeric() || b"._:-".contains(&c))
    }) {
        return Err(ApiError::invalid("Invalid idempotency key"));
    }
    let Some(kind) = text(&body, "type") else {
        return Err(ApiError::new("log.typeRequired", 400, "Log type is required"));
    };
    let mut store = app.store();
    if let Some(saved) = key.as_deref().and_then(|key| store.log_of_operation(key)) {
        return Ok(Json(serde_json::to_value(saved)?));
    }

    let now = Utc::now();
    let unknown_date = body["unknownDate"].as_bool().unwrap_or(false);
    let date = if unknown_date { None } else { read_date(&body)? };
    let mut log = Log {
        id: new_id(),
        user: user::owner_id(&store),
        media_id: text(&body, "mediaId"),
        media_title: text(&body, "mediaTitle"),
        match_dismissed: false,
        client_operation_id: key,
        xp: 0,
        xp_breakdown: None,
        private: body["private"].as_bool().unwrap_or(false),
        is_adult: false,
        description: text(&body, "description").unwrap_or_default(),
        playlist_batch_id: text(&body, "playlistBatchId"),
        playlist_batch_title: text(&body, "playlistBatchTitle"),
        episodes: None,
        volume: None,
        pages: None,
        time: None,
        chars: None,
        unknown_date,
        date: date.unwrap_or(now),
        tags: read_tags(&store, &body)?.unwrap_or_default(),
        created_at: now,
        updated_at: now,
        kind,
    };
    set_amounts(&mut log, &body)?;
    log.validate()?;

    let known = log_media(&store, &log).filter(|media| media_type(media) == log.kind).cloned();
    let added = if known.is_none() { new_media(&log, &body["mediaData"]) } else { None };
    let media = known.as_ref().or(added.as_ref());
    log.is_adult = media.is_some_and(|media| media["isAdult"] == true);
    let difficulty = xp::normalize_jiten(media.and_then(|media| media["jitenDifficulty"].as_f64()));
    let (xp, breakdown) = xp::for_new_log(&store, &Amounts::from(&log), difficulty);
    log.xp = xp;
    log.xp_breakdown = Some(breakdown);

    let level_before = stats::user_stats(&store, user::day_rule(&store), now)["userLevel"].as_i64().unwrap_or(1);
    let mut changes = vec![Change::PutLog(Box::new(log.clone()))];
    changes.extend(status::after_new_log(&store, &log, media));
    changes.extend(show_again(&store, &log));
    changes.extend(added.map(Change::PutMedia));
    store.apply(changes)?;

    let mut result = serde_json::to_value(&log)?;
    result["newAchievements"] = json!([]);
    result["celebration"] = celebration(&store, &log, level_before);
    Ok(Json(result))
}

/// A new log puts a hidden title back in the recent titles.
fn show_again(store: &Store, log: &Log) -> Option<Change> {
    let id = log.media_id.as_deref()?;
    let hidden = user::owner(store)["settings"]["hiddenRecentMedia"].as_array()?;
    hidden.iter().any(|item| item == id).then(|| {
        user::change(store, |user| {
            if let Some(list) = user["settings"]["hiddenRecentMedia"].as_array_mut() {
                list.retain(|item| item != id);
            }
        })
    })
}

/// Removes the titles that have no log after the change, because the database keeps only logged
/// titles.
fn unlogged_media(store: &Store, before: &[Log], after: &[Log]) -> Vec<Change> {
    let changed: BTreeSet<&str> = before.iter().map(|log| log.id.as_str()).collect();
    let ids: BTreeSet<&str> = before.iter().filter_map(|log| log.media_id.as_deref()).collect();
    let in_use = |id: &str| {
        let has = |log: &Log| log.media_id.as_deref() == Some(id);
        after.iter().any(has) || store.logs().any(|log| has(log) && !changed.contains(log.id.as_str()))
    };
    ids.into_iter().filter(|id| !in_use(id)).map(|id| Change::DeleteMedia(id.to_string())).collect()
}

/// Saves edited logs with new XP, statuses, and titles.
fn save_edits(store: &mut Store, before: Vec<Log>, mut after: Vec<Log>) -> Result<Vec<Log>> {
    let now = Utc::now();
    for (old, new) in before.iter().zip(after.iter_mut()) {
        new.validate()?;
        let (xp, breakdown) = xp::for_edited_log(store, old, new);
        new.xp = xp;
        new.xp_breakdown = Some(breakdown);
        new.updated_at = now;
    }
    let mut changes: Vec<Change> = after.iter().map(|log| Change::PutLog(Box::new(log.clone()))).collect();
    changes.extend(status::after_change(store, &before, &after));
    changes.extend(unlogged_media(store, &before, &after));
    store.apply(changes)?;
    Ok(after)
}

pub async fn update(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let mut store = app.store();
    let before = find(&store, &id)?.clone();
    let mut log = before.clone();
    if let Some(description) = body["description"].as_str() {
        log.description = description.trim().into();
    }
    if body["mediaTitle"].is_string() {
        log.media_title = text(&body, "mediaTitle");
    }
    if body.get("mediaId").is_some() {
        log.media_id = text(&body, "mediaId");
    }
    if let Some(kind) = text(&body, "type") {
        log.kind = kind;
    }
    if let Some(private) = body["private"].as_bool() {
        log.private = private;
    }
    if let Some(date) = read_date(&body)? {
        log.date = date;
    }
    if let Some(tags) = read_tags(&store, &body)? {
        log.tags = tags;
    }
    set_amounts(&mut log, &body)?;
    let saved = save_edits(&mut store, vec![before], vec![log])?;
    Ok(Json(serde_json::to_value(&saved[0])?))
}

fn read_ids(body: &Value) -> Result<BTreeSet<String>> {
    let ids = body["ids"].as_array().filter(|ids| !ids.is_empty());
    let ids = ids.and_then(|ids| ids.iter().map(|id| id.as_str().filter(|id| is_id(id)).map(String::from)).collect());
    ids.ok_or_else(|| ApiError::new("log.idsRequired", 400, "ids must be a non-empty array of log IDs"))
}

type Edit = Box<dyn Fn(&mut Log)>;

/// Changes many logs. It checks all of them before it saves the first one.
pub async fn update_many(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let ids = read_ids(&body)?;
    let updates = &body["updates"];
    let fields = updates.as_object().filter(|fields| !fields.is_empty());
    let fields = fields.ok_or_else(|| ApiError::invalid("updates must be an object"))?;
    let mut store = app.store();
    let mut patch: Vec<Edit> = Vec::new();
    for (field, value) in fields {
        let invalid = || ApiError::invalid(format!("Invalid {field}"));
        let limit = match field.as_str() {
            "description" => {
                let text = text(updates, "description").ok_or_else(invalid)?;
                patch.push(Box::new(move |log| log.description = text.clone()));
                continue;
            }
            "type" => {
                let kind = value.as_str().filter(|kind| *kind != "other" && LOG_TYPES.contains(kind)).ok_or_else(invalid)?;
                let kind = kind.to_string();
                patch.push(Box::new(move |log| log.kind = kind.clone()));
                continue;
            }
            "date" => {
                let date = read_date(updates)?.ok_or_else(invalid)?;
                patch.push(Box::new(move |log| log.date = date));
                continue;
            }
            "tags" => {
                let tags = read_tags(&store, updates)?.ok_or_else(invalid)?;
                patch.push(Box::new(move |log| log.tags = tags.clone()));
                continue;
            }
            "time" => 1440,
            "episodes" => 1000,
            "volume" | "pages" => 10_000,
            "chars" => 1_000_000,
            _ => return Err(ApiError::invalid("Invalid bulk edit fields")),
        };
        let lowest = i64::from(field == "volume");
        let number = value.as_i64().filter(|number| (lowest..=limit).contains(number)).ok_or_else(invalid)?;
        let number = Some(number as f64);
        let field = field.clone();
        patch.push(Box::new(move |log| match field.as_str() {
            "time" => log.time = number,
            "episodes" => log.episodes = number,
            "volume" => log.volume = number,
            "pages" => log.pages = number,
            _ => log.chars = number,
        }));
    }
    let before: Vec<Log> = ids.iter().filter_map(|id| store.log(id).cloned()).collect();
    if before.len() != ids.len() {
        return Err(ApiError::new("log.noneFoundOrForbidden", 404, "Some logs were not found"));
    }
    let mut after = before.clone();
    for log in &mut after {
        patch.iter().for_each(|change| change(log));
    }
    let saved = save_edits(&mut store, before, after)?;
    Ok(Json(json!({ "updatedCount": saved.len() })))
}

fn remove(store: &mut Store, logs: Vec<Log>) -> Result<()> {
    let mut changes: Vec<Change> = logs.iter().map(|log| Change::DeleteLog(log.id.clone())).collect();
    changes.extend(status::after_change(store, &logs, &[]));
    changes.extend(unlogged_media(store, &logs, &[]));
    store.apply(changes)
}

pub async fn delete(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    let mut store = app.store();
    let missing = || ApiError::new("log.notFoundOrForbidden", 404, "Log not found or not authorized");
    let log = store.log(&id).cloned().ok_or_else(missing)?;
    remove(&mut store, vec![log])?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete_many(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let ids = read_ids(&body)?;
    let mut store = app.store();
    let logs: Vec<Log> = ids.iter().filter_map(|id| store.log(id).cloned()).collect();
    if logs.is_empty() {
        return Err(ApiError::new("log.noneFoundOrForbidden", 404, "No logs found or not authorized"));
    }
    let count = logs.len();
    remove(&mut store, logs)?;
    Ok(Json(json!({ "deletedCount": count })))
}
