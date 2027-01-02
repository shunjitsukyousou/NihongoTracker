//! Moves logs to another title, or gives a title to logs that have only a name.
use std::collections::BTreeMap;

use axum::extract::State;
use axum::Json;
use serde_json::{json, Value};

use super::logs::{read_ids, save_edits, Answers, LogTitle};
use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::log::{amounts_of, Log};
use crate::store::{Kind, Store};
use crate::{library_entries, log_check, log_view, media, status, user};

fn has_title(log: &Log, kind: &str, id: &str) -> bool {
    log.kind == kind && log.media_id.as_deref() == Some(id)
}

/// The logs of a request that do not have the new title yet: the ones of `ids`, or all of the title in `from`.
fn read_logs(store: &Store, body: &Value, kind: &str, id: &str) -> Result<Vec<Log>> {
    let mut logs: Vec<Log> = if body["from"].is_object() {
        let (kind, id) = status::read_title(&body["from"]["type"], &body["from"]["mediaId"])?;
        store.logs().filter(|log| has_title(log, &kind, &id)).cloned().collect()
    } else {
        let ids = read_ids(body)?;
        let logs: Vec<Log> = ids.iter().filter_map(|id| store.log(id).cloned()).collect();
        if logs.len() != ids.len() {
            return Err(ApiError::new("log.noneFoundOrForbidden", 404, "Some logs were not found"));
        }
        logs
    };
    logs.retain(|log| !has_title(log, kind, id));
    Ok(logs)
}

/// The logs that have no amount for another type.
fn misfits(logs: &[Log], kind: &str) -> usize {
    logs.iter().filter(|log| log.kind != kind && !log.fits(kind)).count()
}

/// The parts of the app that keep the old title after a move.
fn stays(store: &Store, kind: &str, id: &str) -> Vec<&'static str> {
    let has = |entries: &Value| {
        let mut entries = entries.as_array().into_iter().flatten();
        entries.any(|entry| entry["mediaType"] == kind && entry["mediaId"] == id)
    };
    let mut stays = Vec::new();
    if library_entries::active(store, &status::key(kind, id)).is_some() {
        stays.push("program");
    }
    if store.documents(Kind::MediaList).any(|list| has(&list["entries"])) {
        stays.push("lists");
    }
    if has(&user::owner(store)["favorites"]) {
        stays.push("favorites");
    }
    if has(&store.documents(Kind::Forecast).cloned().collect()) {
        stays.push("forecast");
    }
    stays
}

/// What a move would do: the old titles or names with their number of logs, and the logs that miss an amount.
pub async fn preview(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let (kind, id) = status::read_title(&body["type"], &body["mediaId"])?;
    let store = app.store();
    let logs = read_logs(&store, &body, &kind, &id)?;
    let mut groups: BTreeMap<(&str, Option<&str>, &str), usize> = BTreeMap::new();
    for log in &logs {
        let name = if log.media_id.is_some() { "" } else { log_view::typed_name(log) };
        *groups.entry((&log.kind, log.media_id.as_deref(), name)).or_default() += 1;
    }
    let mut from: Vec<Value> = groups
        .into_iter()
        .map(|((kind, id, name), count)| {
            let title = id.and_then(|id| store.known(id, kind)).map(|title| media::preview(&store, title));
            let stays = id.map_or_else(Vec::new, |id| stays(&store, kind, id));
            json!({ "type": kind, "mediaId": id, "name": name, "media": title, "logs": count, "stays": stays })
        })
        .collect();
    from.sort_by_key(|group| std::cmp::Reverse(group["logs"].as_u64()));
    Ok(Json(json!({ "logs": logs.len(), "misfits": misfits(&logs, &kind), "amounts": amounts_of(&kind), "from": from })))
}

/// Removes the texts that only repeat the old title or the typed name. A note of the owner stays.
fn forget_name(store: &Store, log: &mut Log) {
    let text = log.description.trim();
    let is_name = Some(text) == log.media_title.as_deref().map(str::trim)
        || log_view::media(store, log).is_some_and(|media| media::names(media).any(|name| name.trim() == text));
    if is_name {
        log.description.clear();
    }
    log.media_title = None;
}

/// Moves logs in one save. When one log does not fit, no log moves.
pub async fn save(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let (kind, id) = status::read_title(&body["type"], &body["mediaId"])?;
    let data = &body["mediaData"];
    let answers = Answers::ask(&app, &kind, &id, data).await;
    let mut store = app.store();
    let before = read_logs(&store, &body, &kind, &id)?;
    if before.is_empty() {
        return Ok(Json(json!({ "movedCount": 0 })));
    }
    let count = misfits(&before, &kind);
    if count > 0 {
        let error = ApiError::new("log.moveMissesAmount", 400, "Some logs have no amount for the type of the new title");
        return Err(error.params(json!({ "count": count, "total": before.len() })));
    }
    let title = LogTitle::new(&store, &kind, &id, answers, data);
    let mut after = before.clone();
    for (old, log) in before.iter().zip(&mut after) {
        forget_name(&store, log);
        log.kind = kind.clone();
        log.media_id = Some(id.clone());
        // A playlist can have videos of many channels, but no title of another type.
        if kind != "video" {
            (log.playlist_batch_id, log.playlist_batch_title) = (None, None);
        }
        log_check::forget_marks(old, log);
    }
    let saved = save_edits(&app, &mut store, before, after, Some(title))?;
    Ok(Json(json!({ "movedCount": saved.len() })))
}
