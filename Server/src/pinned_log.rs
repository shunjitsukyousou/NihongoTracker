//! The log at the top of the profile. The database stores only its ID, in the owner.
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::Log;
use crate::log_view::{present, LIST_MEDIA};
use crate::store::{Change, Store};
use crate::user::{self, owner};

const FIELD: &str = "pinnedActivity";

/// A log with an unknown date has no place in the feed of the profile, so it cannot be at its top.
pub fn can_pin(log: &Log) -> bool {
    !log.unknown_date
}

/// The pinned log as the lists show it, or null.
pub fn read(store: &Store) -> Result<Value> {
    let log = owner(store)[FIELD].as_str().and_then(|id| store.log(id));
    let Some(log) = log.filter(|log| can_pin(log)) else { return Ok(Value::Null) };
    let mut body = present(store, log, Some(&LIST_MEDIA))?;
    body["canPin"] = json!(true);
    Ok(body)
}

/// Pins a log in place of the one before, or removes the pin.
pub fn pin(store: &mut Store, id: Option<&str>) -> Result<()> {
    if id.is_some_and(|id| !store.log(id).is_some_and(can_pin)) {
        return Err(ApiError::new("log.notFound", 404, "Log not found"));
    }
    store.apply(vec![user::change(store, |user| user[FIELD] = json!(id))])
}

/// Removes the pin of a deleted log.
pub fn forget(store: &Store, ids: &[&str]) -> Option<Change> {
    let pinned = owner(store)[FIELD].as_str();
    pinned.is_some_and(|id| ids.contains(&id)).then(|| user::change(store, |user| user[FIELD] = Value::Null))
}
