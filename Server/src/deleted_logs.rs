//! The deleted logs of the languages. This computer keeps them for 30 days, so the owner can bring
//! them back. A restored log is a new change, so the other computers get it again.
use std::collections::{BTreeMap, BTreeSet, HashSet};

use chrono::{DateTime, Duration, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::{date_text, parse_date, Log};
use crate::log_view::{present, LIST_MEDIA};
use crate::media::pick;
use crate::store::{Change, Kind, Store};
use crate::user::owner_id;
use crate::{status, vn_routes};

const KEEP_DAYS: i64 = 30;

/// Keeps logs before a delete. The first log of each title also keeps the title and its status,
/// because the delete can remove or change both. One copy is enough for a delete of many logs.
pub fn keep(store: &Store, logs: &[Log], now: DateTime<Utc>) -> Result<Vec<Change>> {
    let mut titles = HashSet::new();
    let keep = |log: &Log| {
        let mut item = json!({ "_id": log.id, "deletedAt": date_text(&now), "log": serde_json::to_value(log)? });
        if let Some(id) = log.media_id.as_deref().filter(|id| titles.insert((log.kind.clone(), id.to_string()))) {
            item["title"] = json!(store.media(id, &log.kind));
            item["status"] = json!(store.document(Kind::MediaStatus, &status::key(&log.kind, id)));
        }
        Ok(Change::Put(Kind::DeletedLog, log.id.clone(), item))
    };
    logs.iter().map(keep).collect()
}

fn deleted_at(item: &Value) -> Option<DateTime<Utc>> {
    item["deletedAt"].as_str().and_then(parse_date)
}

fn is_old(item: &Value, now: DateTime<Utc>) -> bool {
    deleted_at(item).is_none_or(|date| now - date > Duration::days(KEEP_DAYS))
}

fn read(item: &Value) -> Option<Log> {
    serde_json::from_value(item["log"].clone()).ok()
}

/// The copies of a title or its status, the newest delete first.
fn copies<'a>(store: &'a Store, field: &'a str, kind: &str, id: &str) -> Vec<&'a Value> {
    let is_same = |item: &&Value| item["log"]["type"] == kind && item["log"]["mediaId"] == id && item[field].is_object();
    let mut found: Vec<&Value> = store.documents(Kind::DeletedLog).filter(is_same).collect();
    found.sort_by(|a, b| b["deletedAt"].as_str().cmp(&a["deletedAt"].as_str()));
    found.into_iter().map(|item| &item[field]).collect()
}

/// The deleted logs, the newest delete first. A log that came back in another way is not there.
pub fn list(store: &Store, now: DateTime<Utc>) -> Result<Value> {
    let items = store.documents(Kind::DeletedLog).filter(|item| !is_old(item, now));
    let logs = items.filter_map(|item| Some((item, read(item)?))).filter(|(_, log)| store.log(&log.id).is_none());
    let mut logs: Vec<(&Value, Log)> = logs.collect();
    logs.sort_by(|(a, x), (b, y)| b["deletedAt"].as_str().cmp(&a["deletedAt"].as_str()).then_with(|| y.date.cmp(&x.date)));
    let mut titles: BTreeMap<(String, String), Value> = BTreeMap::new();
    let logs = logs.into_iter().map(|(item, log)| {
        let mut body = present(store, &log, Some(&LIST_MEDIA))?;
        if let Some(id) = log.media_id.clone().filter(|_| body["media"].is_null()) {
            let title = titles.entry((log.kind.clone(), id.clone())).or_insert_with(|| {
                copies(store, "title", &log.kind, &id).first().map_or(Value::Null, |title| pick(title, &LIST_MEDIA))
            });
            body["media"] = title.clone();
        }
        body["deletedAt"] = item["deletedAt"].clone();
        Ok(body)
    });
    logs.collect::<Result<Vec<Value>>>().map(Value::Array)
}

/// The changes that bring logs back, with the number of them.
pub fn restore(store: &Store, ids: &BTreeSet<String>, now: DateTime<Utc>) -> Result<(Vec<Change>, usize)> {
    let items: Vec<&Value> =
        ids.iter().filter_map(|id| store.document(Kind::DeletedLog, id)).filter(|item| !is_old(item, now)).collect();
    let mut logs: Vec<Log> = items.into_iter().filter_map(read).filter(|log| store.log(&log.id).is_none()).collect();
    if logs.is_empty() {
        return Err(ApiError::new("log.deletedNotFound", 404, "These logs are not in the list anymore"));
    }
    // An import of the same file adds a deleted log again, with another ID.
    let mut operations: HashSet<String> = store.logs().filter_map(|log| log.client_operation_id.clone()).collect();
    logs.retain(|log| log.client_operation_id.as_ref().is_none_or(|operation| operations.insert(operation.clone())));
    if logs.is_empty() {
        return Err(ApiError::new("log.alreadyBack", 409, "The app has this log again, for example from an import"));
    }
    let owner = owner_id(store);
    let mut titles: BTreeMap<(String, String), Vec<Log>> = BTreeMap::new();
    let mut changes = Vec::new();
    for log in &mut logs {
        // The sync can give the owner another ID, and the tags and routes can be gone.
        log.user = owner.clone();
        log.tags.retain(|tag| store.document(Kind::Tag, tag).is_some());
        if log.vn_route.as_deref().is_some_and(|route| !vn_routes::belongs(store, route, log)) {
            log.vn_route = None;
        }
        if let Some(id) = log.media_id.clone() {
            titles.entry((log.kind.clone(), id)).or_default().push(log.clone());
        }
        changes.push(Change::PutLog(Box::new(log.clone())));
        changes.push(Change::Delete(Kind::DeletedLog, log.id.clone()));
    }
    for ((kind, id), logs) in &titles {
        let kept = copies(store, "title", kind, id).first().copied();
        let title = store.title(id, kind).or(kept);
        if store.title(id, kind).is_none() {
            changes.extend(title.cloned().map(Change::PutMedia));
        }
        changes.extend(status::after_restore(store, logs, title, &copies(store, "status", kind, id)));
    }
    Ok((changes, logs.len()))
}

/// Forgets the logs that are too old to come back.
pub fn forget_old(store: &mut Store, now: DateTime<Utc>) -> Result<()> {
    let old = store.documents(Kind::DeletedLog).filter(|item| is_old(item, now)).filter_map(|item| item["_id"].as_str());
    let changes: Vec<Change> = old.map(|id| Change::Delete(Kind::DeletedLog, id.into())).collect();
    if changes.is_empty() { Ok(()) } else { store.apply(changes) }
}
