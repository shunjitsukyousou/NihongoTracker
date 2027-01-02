//! The parts of a log and of a status that the sync joins. Two computers can change the same record before a sync,
//! such as the note of a log and its time. Then the newest change of each part stays, not one whole record.
//!
//! `sync_stamps` keeps the stamp of a part as `part/<key of the record>/<part>`. A part without one has the stamp
//! of the record. An entry has the stamps of its parts in `f` when the record was there before the change.
use serde_json::{Map, Value};

use crate::log::parse_date;

pub const PREFIX: &str = "part/";
/// The fields that belong together. All other fields are the last part.
const LOG: [(&str, &[&str]); 3] = [
    ("note", &["description"]),
    ("tags", &["tags"]),
    ("date", &["date", "startedAt", "endedAt", "dayOnly", "unknownDate"]),
];
/// The tracks of a title depend on each other, so they are one part.
const STATUS: [(&str, &[&str]); 2] = [("score", &["score"]), ("hidden", &["hiddenFromList"])];
/// One computer can give an entry of the library its link, or a program, while another one changes its name.
const LIBRARY: [(&str, &[&str]); 2] = [("link", &["link"]), ("kept", &["linkedAt", "deletedAt"])];
/// The part with all other fields.
const REST: &str = "rest";
/// This field changes with each edit, so it is in no part. The later one stays.
const UPDATED: &str = "updatedAt";

/// The parts of the record with this key. A record without parts syncs as a whole.
fn named(key: &str) -> Option<&'static [(&'static str, &'static [&'static str])]> {
    if key.starts_with("log/") {
        Some(&LOG)
    } else if key.starts_with("doc/mediaStatus/") {
        Some(&STATUS)
    } else if key.starts_with("doc/libraryEntry/") {
        Some(&LIBRARY)
    } else {
        None
    }
}

pub fn has_parts(key: &str) -> bool {
    named(key).is_some()
}

pub fn names(key: &str) -> Vec<&'static str> {
    named(key).into_iter().flatten().map(|(name, _)| *name).chain([REST]).collect()
}

/// The key of the stamp of a part. `0` comes after `/`, so the keys of one record are one range.
pub fn stamp_key(key: &str, part: &str) -> String {
    format!("{PREFIX}{key}/{part}")
}

/// A missing field, a null, and a false switch say the same.
fn is_empty(value: &Value) -> bool {
    value.is_null() || *value == false
}

fn is_in(key: &str, part: &str, field: &str) -> bool {
    let parts = named(key).unwrap_or_default();
    let owner = parts.iter().find(|(_, fields)| fields.contains(&field)).map_or(REST, |(name, _)| *name);
    field != UPDATED && owner == part
}

fn fields<'a>(key: &'a str, part: &'a str, record: &'a Value) -> impl Iterator<Item = (&'a String, &'a Value)> + 'a {
    record.as_object().into_iter().flatten().filter(move |(field, _)| is_in(key, part, field))
}

pub fn is_same(key: &str, part: &str, one: &Value, two: &Value) -> bool {
    let has = |from: &Value, other: &Value| {
        fields(key, part, from).all(|(field, value)| other[field] == *value || (is_empty(value) && is_empty(&other[field])))
    };
    has(one, two) && has(two, one)
}

/// The record with some parts of `theirs` and the others of `own`.
pub fn join(key: &str, own: &Value, theirs: &Value, is_theirs: impl Fn(&str) -> bool) -> Value {
    let (base, other, is_base_theirs) = if is_theirs(REST) { (theirs, own, true) } else { (own, theirs, false) };
    let mut joined: Map<String, Value> = base.as_object().cloned().unwrap_or_default();
    for part in names(key) {
        if is_theirs(part) != is_base_theirs {
            joined.retain(|field, _| !is_in(key, part, field));
            joined.extend(fields(key, part, other).map(|(field, value)| (field.clone(), value.clone())));
        }
    }
    let moment = |record: &Value| record[UPDATED].as_str().and_then(parse_date);
    if moment(other) > moment(base) {
        joined.insert(UPDATED.into(), other[UPDATED].clone());
    }
    Value::Object(joined)
}
