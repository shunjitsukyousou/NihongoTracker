//! The status of a title in the immersion list. Logs start a title and can complete it.
use std::collections::BTreeSet;

use chrono::Utc;
use serde_json::{json, Value};

use crate::log::{date_text, new_id, Log};
use crate::store::{Change, Kind, Store};

pub const LISTED: [&str; 9] = ["anime", "manga", "light-novel", "vn", "game", "video", "movie", "tv show", "book"];

fn key(kind: &str, media_id: &str) -> String {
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

pub fn after_new_log(store: &Store, log: &Log, media: Option<&Value>) -> Option<Change> {
    let id = log.media_id.as_deref()?;
    let kind = log.kind.as_str();
    if !LISTED.contains(&kind) {
        return None;
    }
    let key = key(kind, id);
    let saved = store.document(Kind::MediaStatus, &key).cloned();
    let mut status = saved.unwrap_or_else(|| {
        json!({
            "_id": new_id(), "user": log.user, "mediaId": id, "type": kind, "status": null,
            "completed": false, "completedAt": null, "autoCompleteSuppressed": false,
            "createdAt": date_text(&Utc::now()),
        })
    });
    status["hiddenFromList"] = json!(false);
    // A YouTube channel has no status. Its record only keeps it in the list.
    if kind != "video" && status["status"].is_null() && status["completed"] != true {
        status["status"] = json!("in_progress");
    }
    let logs = store.logs().filter(|other| other.kind == kind && other.media_id.as_deref() == Some(id));
    let status = evaluate(status, is_finished(kind, media, logs.chain([log])));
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
