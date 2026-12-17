//! The status of a title in the immersion list. Logs start a title and can complete it.
use std::collections::BTreeSet;

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::{date_text, new_id, parse_date, Log};
use crate::store::{Change, Kind, Store};
use crate::user::owner_id;

pub const LISTED: [&str; 9] = ["anime", "manga", "light-novel", "vn", "game", "video", "movie", "tv show", "book"];

pub const STATUSES: [&str; 5] = ["completed", "dropped", "paused", "planning", "in_progress"];

pub fn key(kind: &str, media_id: &str) -> String {
    format!("{kind}:{media_id}")
}

pub fn is_completed(store: &Store, log: &Log) -> bool {
    let id = log.media_id.as_deref().unwrap_or_default();
    store.document(Kind::MediaStatus, &key(&log.kind, id)).is_some_and(|status| status["completed"] == true)
}

/// Compares the logs with the length of the title. `None` means that the length is unknown.
fn is_finished<'a>(kind: &str, media: Option<&Value>, logs: impl Iterator<Item = &'a Log>) -> Option<bool> {
    let (length, sum): (&str, fn(&Log) -> Option<f64>) = match kind {
        "anime" | "tv show" => ("episodes", |log| log.episodes),
        "vn" | "game" | "light-novel" | "manga" | "book" => ("characters", |log| log.chars),
        _ => return None,
    };
    let length = media?[length].as_f64().filter(|length| *length > 0.0)?;
    Some(logs.map(|log| sum(log).unwrap_or(0.0)).sum::<f64>() >= length)
}

fn evaluate(mut status: Value, finished: Option<bool>) -> Value {
    let manual = status["autoCompleteSuppressed"] == true;
    let kept = manual && status["status"].as_str().is_some_and(|status| status != "in_progress");
    match finished {
        Some(true) if !kept && status["completed"] != true => {
            status["status"] = json!("completed");
            status["completed"] = json!(true);
            status["completedAt"] = json!(date_text(&Utc::now()));
            status["autoCompleteSuppressed"] = json!(false);
        }
        Some(false) if !manual && status["completed"] == true => {
            status["status"] = json!("in_progress");
            status["completed"] = json!(false);
            status["completedAt"] = Value::Null;
        }
        _ => {}
    }
    status
}

fn new_status(user: &str, kind: &str, media_id: &str) -> Value {
    json!({
        "_id": new_id(), "user": user, "mediaId": media_id, "type": kind, "status": null,
        "completed": false, "completedAt": null, "autoCompleteSuppressed": false,
        "createdAt": date_text(&Utc::now()),
    })
}

/// Starts or completes a title. All logs must be of this title.
pub fn after_new_logs(store: &Store, new: &[Log], media: Option<&Value>) -> Option<Change> {
    let log = new.first()?;
    let id = log.media_id.as_deref()?;
    let kind = log.kind.as_str();
    if !LISTED.contains(&kind) {
        return None;
    }
    let key = key(kind, id);
    let saved = store.document(Kind::MediaStatus, &key).cloned();
    let mut status = saved.unwrap_or_else(|| new_status(&log.user, kind, id));
    status["hiddenFromList"] = json!(false);
    // A YouTube channel has no status. Its record only keeps it in the list.
    if kind != "video" && status["status"].is_null() && status["completed"] != true {
        status["status"] = json!("in_progress");
    }
    let logs = store.logs().filter(|other| other.kind == kind && other.media_id.as_deref() == Some(id));
    let status = evaluate(status, is_finished(kind, media, logs.chain(new)));
    Some(Change::Put(Kind::MediaStatus, key, status))
}

/// Checks the statuses again after an edit or a deletion.
pub fn after_change(store: &Store, before: &[Log], after: &[Log]) -> Vec<Change> {
    let changed: BTreeSet<&str> = before.iter().map(|log| log.id.as_str()).collect();
    let titles: BTreeSet<(&str, &str)> = before
        .iter()
        .chain(after)
        .filter_map(|log| Some((log.kind.as_str(), log.media_id.as_deref()?)))
        .collect();
    let check = |(kind, id): (&str, &str)| {
        let key = key(kind, id);
        let status = store.document(Kind::MediaStatus, &key)?;
        let logs = store.logs().filter(|log| !changed.contains(log.id.as_str())).chain(after);
        let logs = logs.filter(|log| log.kind == kind && log.media_id.as_deref() == Some(id));
        let result = evaluate(status.clone(), is_finished(kind, store.media(id, kind), logs));
        (result != *status).then(|| Change::Put(Kind::MediaStatus, key, result))
    };
    titles.into_iter().filter_map(check).collect()
}

/// The title of a request that changes the immersion list.
pub fn read_title(kind: &Value, media_id: &Value) -> Result<(String, String)> {
    let id = media_id.as_str().map(String::from).or_else(|| media_id.as_i64().map(|id| id.to_string()));
    let (Some(kind), Some(id)) = (kind.as_str(), id.filter(|id| !id.is_empty())) else {
        return Err(ApiError::new("immersionList.mediaIdAndTypeRequired", 400, "Media ID and type are required"));
    };
    let kind = kind.to_lowercase();
    if !LISTED.contains(&kind.as_str()) {
        return Err(ApiError::new("immersionList.invalidMediaType", 400, "Invalid media type"));
    }
    Ok((kind, id))
}

/// The status of a title in the list. An old record can have only `completed`.
pub fn current<'a>(store: &'a Store, kind: &str, media_id: &str) -> Option<&'a str> {
    let status = store.document(Kind::MediaStatus, &key(kind, media_id))?;
    status["status"].as_str().or_else(|| (status["completed"] == true).then_some("completed"))
}

/// The record of a title after the user chose its status. `date` is for a completed title.
pub fn chosen(store: &Store, kind: &str, media_id: &str, wanted: Option<&str>, date: DateTime<Utc>) -> Value {
    let completed = wanted == Some("completed");
    let saved = store.document(Kind::MediaStatus, &key(kind, media_id)).cloned();
    let mut status = saved.unwrap_or_else(|| new_status(&owner_id(store), kind, media_id));
    status["status"] = json!(wanted);
    status["completed"] = json!(completed);
    status["completedAt"] = json!(completed.then(|| date_text(&date)));
    status["autoCompleteSuppressed"] = json!(!completed);
    status["hiddenFromList"] = json!(false);
    status
}

/// Sets the status that the user chose. The source `auto` means that the page saw the last log of
/// a title, so later logs can change the status again.
pub fn set(store: &mut Store, body: &Value) -> Result<Value> {
    let (kind, id) = read_title(&body["type"], &body["mediaId"])?;
    let invalid = |code, message: &str| Err(ApiError::new(code, 400, message));
    if kind == "video" {
        return invalid("immersionList.invalidMediaType", "A channel has no status");
    }
    let is_auto = match body["source"].as_str().unwrap_or("manual") {
        "auto" => true,
        "manual" => false,
        _ => return invalid("immersionList.invalidSource", "Invalid source"),
    };
    let wanted = match &body["status"] {
        _ if is_auto => Some("completed"),
        // Older clients send only `completed`.
        Value::Null => (body["completed"] != false).then_some("completed"),
        status => match status.as_str().filter(|status| STATUSES.contains(status)) {
            Some(status) => Some(status),
            None => return invalid("immersionList.invalidStatus", "Invalid status value"),
        },
    };
    let completed = wanted == Some("completed");
    let date = body["completedAt"].as_str().and_then(parse_date).unwrap_or_else(Utc::now);
    let key = key(&kind, &id);
    let status = chosen(store, &kind, &id, wanted, date);
    store.apply(vec![Change::Put(Kind::MediaStatus, key, status.clone())])?;
    Ok(json!({
        "mediaId": id, "type": kind, "status": status["status"], "isCompleted": completed,
        "completedAt": status["completedAt"], "autoCompleteSuppressed": status["autoCompleteSuppressed"],
        "newAchievements": [],
    }))
}

/// Takes a title off the immersion list. `None` means that the list does not have it.
/// A title with logs stays hidden until the next log, because its logs and their XP stay.
pub fn unlist(store: &Store, kind: &str, media_id: &str, has_logs: bool) -> Option<Change> {
    let key = key(kind, media_id);
    let saved = store.document(Kind::MediaStatus, &key).cloned();
    if !has_logs {
        return saved.map(|_| Change::Delete(Kind::MediaStatus, key));
    }
    let mut status = saved.unwrap_or_else(|| new_status(&owner_id(store), kind, media_id));
    status["hiddenFromList"] = json!(true);
    status["status"] = Value::Null;
    status["completed"] = json!(false);
    status["completedAt"] = Value::Null;
    Some(Change::Put(Kind::MediaStatus, key, status))
}
