//! The tracks of a title: one for each language in which the owner watches or reads it. Each track has its own
//! status, passes, and finish dates. The record of the status has the active track at its top level, so its
//! readers need not know the others, which are in `tracks` by their language.
//!
//! A title with one language has no `language` and no `tracks`, and its logs give the language.
use std::collections::BTreeSet;

use serde_json::{json, Map, Value};

use crate::languages;
use crate::log::Log;
use crate::status::pass_of;
use crate::store::{Kind, Store};

/// The fields that each track has for itself. The others, such as the score, belong to the title.
const FIELDS: [&str; 11] = [
    "status", "completed", "completedAt", "autoCompleteSuppressed", "pass", "startedAt", "finished", "untrackedRepeats",
    "plannedAt", "keptAt", SPLIT_FROM,
];
/// The language that the first log of a track had before an edit.
pub const SPLIT_FROM: &str = "splitFrom";

pub fn language(status: &Value) -> Option<&str> {
    status["language"].as_str()
}

/// A track in progress.
pub fn new_track(pass: i64) -> Value {
    json!({
        "status": "in_progress", "completed": false, "completedAt": null, "autoCompleteSuppressed": false, "pass": pass,
    })
}

/// The language of a record that names none: the one of the oldest log in its pass. A pass without a log
/// has the language of the pass before it.
fn language_of_logs<'a>(pass: i64, logs: &[&'a Log]) -> Option<&'a str> {
    let current = logs.iter().filter(|log| log.pass() >= pass).min_by_key(|log| log.place_in_time());
    current.or_else(|| logs.iter().max_by_key(|log| log.place_in_time())).map(|log| languages::of_log(log))
}

/// A record with its language and with a track for each language of its logs. Logs from before the tracks
/// have none yet. `logs` are all logs of the title.
pub fn open(status: &Value, logs: &[&Log]) -> Value {
    let mut status = status.clone();
    if status["type"] == "video" {
        return status;
    }
    if language(&status).is_none() {
        let pass = pass_of(Some(&status));
        let Some(main) = language_of_logs(pass, logs) else { return status };
        // The logs of an earlier pass belong to the finished passes of the record.
        let current = logs.iter().filter(|log| log.pass() >= pass).map(|log| languages::of_log(log));
        let others: BTreeSet<&str> = current.filter(|code| *code != main).collect();
        status["language"] = json!(main);
        for code in others {
            add(&mut status, code, new_track(pass));
        }
    }
    settle(&mut status, logs);
    status
}

/// The fields of the track at the top level.
pub fn active(status: &Value) -> Value {
    let known = FIELDS.iter().filter(|field| !status[**field].is_null());
    Value::Object(known.map(|field| (field.to_string(), status[*field].clone())).collect())
}

/// Adds a track that the title does not have.
pub fn add(status: &mut Value, code: &str, track: Value) {
    if !status["tracks"].is_object() {
        status["tracks"] = json!({});
    }
    status["tracks"][code] = track;
}

/// Makes a track the active one. False means that the title does not have it. A title without a language
/// takes the first one.
pub fn turn(status: &mut Value, code: &str) -> bool {
    let Some(before) = language(status).map(String::from) else {
        status["language"] = json!(code);
        return true;
    };
    if before == code {
        return true;
    }
    let Some(next) = status["tracks"].as_object_mut().and_then(|tracks| tracks.remove(code)) else { return false };
    let old = active(status);
    FIELDS.iter().for_each(|field| status[*field] = next[*field].clone());
    status["tracks"][&before] = old;
    status["language"] = json!(code);
    true
}

/// The languages of a record, in the order of their codes.
pub fn languages_of(status: &Value) -> BTreeSet<String> {
    let others = status["tracks"].as_object().into_iter().flat_map(|tracks| tracks.keys().cloned());
    others.chain(language(status).map(String::from)).collect()
}

/// The record with the track of a language at its top level.
pub fn of_language(status: &Value, code: &str) -> Option<Value> {
    let mut status = status.clone();
    turn(&mut status, code).then_some(status)
}

/// The record once for each track, with that track at the top level.
pub fn each(status: &Value) -> Vec<Value> {
    let codes = languages_of(status);
    if codes.is_empty() {
        return vec![status.clone()];
    }
    codes.iter().filter_map(|code| of_language(status, code)).collect()
}

/// Removes a track, unless it is the only one.
pub fn remove(status: &mut Value, code: &str) -> bool {
    if language(status) == Some(code) {
        let Some(other) = languages_of(status).into_iter().find(|other| other != code) else { return false };
        turn(status, &other);
    }
    status["tracks"].as_object_mut().is_some_and(|tracks| tracks.remove(code).is_some())
}

/// Gives the track of `from` to `to`, when an edit made `to` from it and nothing else happened there since.
/// The owner corrected the language of the logs one after another, so the status goes with the last one.
pub fn hand_over(status: &mut Value, from: &str, to: &str) {
    let (Some(old), Some(new)) = (of_language(status, from), of_language(status, to)) else { return };
    let is_new = new["status"] == "in_progress" && new["autoCompleteSuppressed"] != true && new["finished"].is_null();
    if new[SPLIT_FROM] != from || !is_new || !turn(status, to) {
        return;
    }
    FIELDS.iter().for_each(|field| status[*field] = old[*field].clone());
    remove(status, from);
}

/// Makes the track in progress with the newest log the active one, or the one with the newest log.
pub fn settle(status: &mut Value, logs: &[&Log]) {
    let codes = languages_of(status);
    if codes.len() < 2 {
        return;
    }
    let active = language(status).unwrap_or_default().to_string();
    let rank = |code: &String| {
        let track = if *code == active { &*status } else { &status["tracks"][code] };
        let of_track = logs.iter().filter(|log| languages::of_log(log) == code);
        (track["status"] == "in_progress", of_track.map(|log| log.place_in_time()).max(), *code == active)
    };
    if let Some(best) = codes.iter().max_by_key(|code| rank(code)).cloned() {
        turn(status, &best);
    }
}

/// The record as the store keeps it.
pub fn close(mut status: Value, logs: &[&Log]) -> Value {
    settle(&mut status, logs);
    if status["tracks"].as_object().is_none_or(Map::is_empty) {
        if let Some(record) = status.as_object_mut() {
            record.remove("tracks");
            record.remove("language");
            record.remove(SPLIT_FROM);
        }
    }
    status
}

pub fn logs_of<'a>(store: &'a Store, kind: &str, media_id: &str) -> Vec<&'a Log> {
    store.logs().filter(|log| log.kind == kind && log.media_id.as_deref() == Some(media_id)).collect()
}

/// The saved record of a title with its tracks. A store that shows one language gives the track of it.
pub fn read(store: &Store, kind: &str, media_id: &str) -> Option<Value> {
    let saved = store.document(Kind::MediaStatus, &crate::status::key(kind, media_id))?;
    let mut status = open(saved, &logs_of(store, kind, media_id));
    if let Some(code) = store.scope() {
        turn(&mut status, code);
    }
    Some(status)
}
