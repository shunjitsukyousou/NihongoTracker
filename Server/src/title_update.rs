//! Updates the info of a title from its source, when the owner asks for it. The app reads a title once,
//! and later fills only its empty fields, so a new cover or a new length needs this.
use serde_json::{json, Value};

use crate::covers;
use crate::error::Result;
use crate::forecasts;
use crate::log::Log;
use crate::media::TITLES;
use crate::status;
use crate::store::{Change, Kind, Store};

/// The page of a title gets these from Jiten by itself.
const FROM_JITEN: [&str; 2] = ["jitenDeckId", "jitenDifficulty"];

fn is_empty(value: &Value) -> bool {
    match value {
        Value::Null => true,
        Value::String(text) => text.is_empty(),
        Value::Array(items) => items.is_empty(),
        _ => false,
    }
}

/// Puts the values of a source on a saved title. A value that the source does not have anymore stays.
fn merge(saved: &Value, newer: &Value) -> Value {
    let mut merged = saved.clone();
    let fields = newer.as_object().into_iter().flatten();
    for (field, value) in fields.filter(|(field, value)| !is_empty(value) && !["_id", "contentId", "type"].contains(&field.as_str())) {
        if field == "title" {
            for name in TITLES.iter().filter(|name| !is_empty(&value[**name])) {
                merged["title"][*name] = value[*name].clone();
            }
        } else {
            merged[field] = value.clone();
        }
    }
    merged
}

fn is_same(old: &Value, new: &Value) -> bool {
    // The browser extension and older versions can save 12 as 12.0.
    old == new || is_empty(old) && is_empty(new) || old.as_f64().is_some_and(|old| new.as_f64() == Some(old))
}

fn differences(saved: &Value, merged: &Value) -> Vec<Value> {
    let change = |field: &str, old: &Value, new: &Value| (!is_same(old, new)).then(|| json!({ "field": field, "old": old, "new": new }));
    let names = TITLES.iter().filter_map(|name| change(name, &saved["title"][*name], &merged["title"][*name]));
    let fields = merged.as_object().into_iter().flatten();
    let fields = fields.filter(|(field, _)| *field != "title" && !FROM_JITEN.contains(&field.as_str()));
    names.chain(fields.filter_map(|(field, new)| change(field, &saved[field], new))).collect()
}

/// The differences between a saved title and its source, and the status that a new length gives.
/// `None` means that the source does not have the title anymore.
pub fn preview(store: &Store, saved: &Value, newer: Option<&Value>) -> Value {
    let Some(newer) = newer else { return json!({ "found": false, "changes": [], "status": null }) };
    let merged = merge(saved, newer);
    let (kind, id) = (saved["type"].as_str().unwrap_or_default(), saved["contentId"].as_str().unwrap_or_default());
    let status = status::after_new_length(store, kind, id, &merged).and_then(|change| match change {
        Change::Put(_, _, status) => Some(status["status"].clone()),
        _ => None,
    });
    json!({ "found": true, "changes": differences(saved, &merged), "status": status })
}

/// Saves the values of a source. The own cover, the nicknames, and the logs of the owner stay.
pub fn save(store: &mut Store, kind: &str, id: &str, newer: &Value) -> Result<()> {
    // Nothing keeps a title without a log or a place in a list.
    let Some(saved) = store.known(id, kind).cloned().map(covers::without) else { return Ok(()) };
    let merged = merge(&saved, newer);
    let mut changes: Vec<Change> = status::after_new_length(store, kind, id, &merged).into_iter().collect();
    changes.extend(forecasts::after_new_length(store, id, kind, &merged));
    if store.title(id, kind).is_none() {
        store.keep(merged);
        return store.apply(changes);
    }
    // Each log keeps the mark of its title.
    let is_adult = merged["isAdult"] == true;
    let of_title = store.logs().filter(|log| log.kind == kind && log.media_id.as_deref() == Some(id) && log.is_adult != is_adult);
    changes.extend(of_title.map(|log| Change::PutLog(Box::new(Log { is_adult, ..log.clone() }))));
    changes.push(Change::PutMedia(merged));
    debug_assert!(store.document(Kind::OwnTitle, id).is_none(), "no source has an own title");
    store.apply(changes)
}
