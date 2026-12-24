//! The saved sessions of the texthooker. A session belongs to a title or has only a name.
use std::collections::HashSet;

use chrono::{DateTime, Duration, Utc};
use serde_json::{json, Value};

use crate::attention;
use crate::error::{ApiError, Result};
use crate::languages;
use crate::log::{date_text, new_id, parse_date, Log};
use crate::media::pick;
use crate::store::{media_type, Change, Kind, Store};
use crate::user;

/// The start of the ID of a session without a title.
const BLANK: &str = "session-";
const MAX_NAME: usize = 100;
const RECENT: usize = 20;
/// The most time between the save of a log and of its session.
const LOG_BEFORE_SESSION_MINUTES: i64 = 5;

pub fn is_blank(id: &str) -> bool {
    id.starts_with(BLANK)
}

pub fn not_found() -> ApiError {
    ApiError::new("textSession.notFound", 404, "Session not found")
}

pub fn find<'a>(store: &'a Store, id: &str) -> Result<&'a Value> {
    store.document(Kind::TextSession, id).ok_or_else(not_found)
}

fn new_session(store: &Store) -> Value {
    let now = date_text(&Utc::now());
    json!({
        "_id": new_id(),
        "userId": user::owner_id(store),
        "timerSeconds": 0,
        "sessionHistory": [],
        "createdAt": now,
        "updatedAt": now,
    })
}

pub fn create_for(store: &mut Store, media: &Value) -> Result<()> {
    let id = media["contentId"].as_str().unwrap_or_default();
    if store.document(Kind::TextSession, id).is_some() {
        return Ok(());
    }
    let mut session = new_session(store);
    session["mediaId"] = json!(id);
    session["mediaType"] = json!(media_type(media));
    store.apply(vec![Change::Put(Kind::TextSession, id.into(), session)])?;
    // The session does not log the title, so only the cache keeps it.
    store.keep(media.clone());
    Ok(())
}

pub fn create_blank(store: &mut Store, body: &Value) -> Result<Value> {
    let Some(name) = body["name"].as_str().map(str::trim).filter(|name| !name.is_empty()) else {
        return Err(ApiError::new("textSession.nameRequired", 400, "Session name is required"));
    };
    if name.chars().count() > MAX_NAME {
        return Err(ApiError::new("textSession.nameTooLong", 400, "Session name must be 100 characters or fewer"));
    }
    let mut session = new_session(store);
    let id = format!("{BLANK}{}", new_id());
    session["blankId"] = json!(id);
    session["name"] = json!(name);
    put_language(&mut session, languages::read(body)?);
    store.apply(vec![Change::Put(Kind::TextSession, id.clone(), session)])?;
    present(store, &id)
}

/// A session as the frontend reads it, with its lines and its title.
pub fn present(store: &Store, id: &str) -> Result<Value> {
    let mut session = find(store, id)?.clone();
    session["lines"] = json!(store.lines(id));
    let kind = session["mediaType"].take();
    if let Some(fields) = session.as_object_mut() {
        fields.shift_remove("mediaType");
    }
    if let Some(kind) = kind.as_str() {
        let title = store.known(id, kind);
        let fields = ["_id", "contentId", "type", "title", "coverImage", "contentImage"];
        session["mediaId"] = title.map(|title| pick(title, &fields)).unwrap_or_else(|| {
            // No source gave the title back after the cache was lost.
            json!({ "contentId": id, "type": kind, "title": { "contentTitleNative": id } })
        });
    }
    Ok(session)
}

pub fn recent(store: &Store) -> Result<Value> {
    let total = |field: &str| {
        let entries = store.documents(Kind::TextSession).filter_map(|session| session["sessionHistory"].as_array());
        entries.flatten().filter_map(|entry| entry[field].as_i64()).sum::<i64>()
    };
    let count = |session: &Value| session["sessionHistory"].as_array().map_or(0, Vec::len);
    let mut ids: Vec<&str> = store.document_ids(Kind::TextSession).collect();
    ids.sort_by_key(|id| std::cmp::Reverse(find(store, id).ok().and_then(|session| session["updatedAt"].as_str())));
    let sessions = ids.into_iter().take(RECENT).map(|id| {
        let mut session = present(store, id)?;
        for entry in session["sessionHistory"].as_array_mut().into_iter().flatten() {
            if let Some(fields) = entry.as_object_mut() {
                fields.shift_remove("intelligence");
            }
        }
        Ok(session)
    });
    Ok(json!({
        "sessions": sessions.collect::<Result<Vec<_>>>()?,
        "stats": {
            "totalSessions": store.documents(Kind::TextSession).map(count).sum::<usize>(),
            "totalLines": total("linesLogged"),
            "totalChars": total("charactersLogged"),
            "totalTimerSeconds": total("sessionSeconds"),
        },
    }))
}

/// Saves a changed copy of a session.
fn change(store: &Store, id: &str, edit: impl FnOnce(&mut Value)) -> Result<Change> {
    let mut session = find(store, id)?.clone();
    edit(&mut session);
    session["updatedAt"] = json!(date_text(&Utc::now()));
    Ok(Change::Put(Kind::TextSession, id.into(), session))
}

fn put_language(session: &mut Value, language: Option<String>) {
    if let Some(language) = language {
        session["language"] = json!(language);
    } else if let Some(fields) = session.as_object_mut() {
        fields.shift_remove("language");
    }
}

/// Sets the language that the logs of a session get. Null means the default of the log form.
pub fn set_language(store: &mut Store, id: &str, body: &Value) -> Result<()> {
    let language = languages::read(body)?;
    let saved = change(store, id, |session| put_language(session, language))?;
    store.apply(vec![saved])
}

pub fn set_timer(store: &mut Store, id: &str, seconds: &Value) -> Result<Value> {
    if !seconds.as_f64().is_some_and(|seconds| seconds >= 0.0) {
        return Err(ApiError::new("textSession.invalidTimerSeconds", 400, "Invalid timerSeconds value"));
    }
    let saved = change(store, id, |session| session["timerSeconds"] = seconds.clone())?;
    store.apply(vec![saved])?;
    Ok(json!({ "timerSeconds": seconds }))
}

/// Adds the lines that the session does not have. The frontend sends a line again when it got no
/// answer.
pub fn add_lines(store: &mut Store, id: &str, lines: &Value) -> Result<()> {
    let invalid = || ApiError::new("textSession.invalidLines", 400, "Invalid lines data");
    let lines = lines.as_array().ok_or_else(invalid)?;
    let mut known: HashSet<&str> = store.lines(id).iter().filter_map(|line| line["id"].as_str()).collect();
    let mut changes = Vec::new();
    for line in lines {
        let Some(line_id) = line["id"].as_str().filter(|id| !id.trim().is_empty()) else { continue };
        if !known.insert(line_id) {
            continue;
        }
        let date: DateTime<Utc> = line["createdAt"].as_str().and_then(parse_date).unwrap_or_else(Utc::now);
        let mut saved = json!({
            "id": line_id,
            "text": line["text"].as_str().unwrap_or_default(),
            "charsCount": line["charsCount"].as_f64().unwrap_or(0.0).max(0.0) as i64,
            "createdAt": date_text(&date),
        });
        if let Some(seconds) = line["elapsedSeconds"].as_f64().filter(|seconds| *seconds >= 0.0) {
            saved["elapsedSeconds"] = json!(seconds as i64);
        }
        changes.push(Change::AddLine(id.into(), saved));
    }
    if changes.is_empty() {
        return Ok(());
    }
    changes.push(change(store, id, |_| {})?);
    store.apply(changes)
}

fn texts(value: &Value) -> Option<Vec<&str>> {
    value.as_array()?.iter().map(Value::as_str).collect()
}

pub fn delete_lines(store: &mut Store, id: &str, lines: &Value) -> Result<()> {
    let invalid = || ApiError::new("textSession.invalidLineIds", 400, "Invalid lineIds data");
    let lines = texts(lines).filter(|lines| !lines.is_empty()).ok_or_else(invalid)?;
    let mut changes = vec![change(store, id, |_| {})?];
    changes.extend(lines.into_iter().map(|line| Change::DeleteLine(id.into(), line.into())));
    store.apply(changes)
}

pub fn clear(store: &mut Store, id: &str) -> Result<()> {
    let saved = change(store, id, |_| {})?;
    store.apply(vec![saved, Change::DeleteLines(id.into())])
}

pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    find(store, id)?;
    store.apply(vec![Change::Delete(Kind::TextSession, id.into()), Change::DeleteLines(id.into())])
}

/// Saves the numbers of a finished session with the analysis of its lines.
pub fn add_history(store: &mut Store, id: &str, body: &Value) -> Result<()> {
    let invalid = |message: &str| ApiError::new("textSession.invalidHistoryMetrics", 400, message);
    let Some(is_shared) = body["isShared"].as_bool() else {
        return Err(ApiError::new("textSession.invalidIsShared", 400, "Invalid isShared value"));
    };
    let number = |field: &str| {
        let number = body[field].as_f64().filter(|number| *number >= 0.0);
        number.ok_or_else(|| invalid("Invalid session history metrics"))
    };
    let logged_at = match &body["loggedAt"] {
        Value::Null => Utc::now(),
        date => date.as_str().and_then(parse_date).ok_or_else(|| invalid("Invalid session history date"))?,
    };
    let wanted: Option<HashSet<&str>> = match &body["lineIds"] {
        Value::Null => None,
        ids => Some(texts(ids).ok_or_else(|| invalid("Invalid session line identifiers"))?.into_iter().collect()),
    };
    let is_wanted = |line: &&Value| {
        wanted.as_ref().is_none_or(|wanted| line["id"].as_str().is_some_and(|id| wanted.contains(id)))
    };
    let seconds = number("sessionSeconds")?;
    let characters = number("charactersLogged")?;
    let lines = store.lines(id).iter().filter(is_wanted);
    let entry = json!({
        "loggedAt": date_text(&logged_at),
        "isShared": is_shared,
        "connectedUsersCount": number("connectedUsersCount")? as i64,
        "linesLogged": body["linesLogged"].as_f64().unwrap_or(0.0).max(0.0) as i64,
        "charactersLogged": characters as i64,
        "readingSpeed": number("readingSpeed")?.round() as i64,
        "sessionSeconds": seconds as i64,
        "intelligence": attention::analyze(lines, seconds, logged_at, &body["intelligenceSettings"]),
    });
    let read = store.lines(id).iter().filter(is_wanted).filter_map(|line| line["createdAt"].as_str().and_then(parse_date));
    let log = log_with_moments(store, id, logged_at, seconds, characters, &read.collect::<Vec<_>>());
    let saved = change(store, id, |session| {
        if let Some(history) = session["sessionHistory"].as_array_mut() {
            history.push(entry);
        }
    })?;
    let mut changes = vec![saved];
    changes.extend(log.map(|log| Change::PutLog(Box::new(log))));
    store.apply(changes)
}

/// The log of a finished session with the moments of its first and its last line. The texthooker saves
/// the log just before the session, and it sends no moments. Only a log with the same title, time, and
/// characters is the one of the session.
fn log_with_moments(
    store: &Store, id: &str, logged_at: DateTime<Utc>, seconds: f64, characters: f64, read: &[DateTime<Utc>],
) -> Option<Log> {
    let (first, last) = (read.iter().min()?, read.iter().max()?);
    let minutes = (seconds / 60.0).floor();
    let is_same = |log: &&Log| {
        log.media_id.as_deref() == Some(id)
            && (log.created_at - logged_at).abs() <= Duration::minutes(LOG_BEFORE_SESSION_MINUTES)
            && log.started_at.is_none()
            && log.time.unwrap_or(0.0) == minutes
            && log.chars.unwrap_or(0.0) == characters
    };
    let mut log = store.logs().filter(is_same).max_by_key(|log| log.created_at)?.clone();
    if log.unknown_date || log.day_only || *last > log.date {
        return None;
    }
    log.set_moments(Some(*first), Some(*last));
    log.updated_at = Utc::now();
    Some(log)
}
