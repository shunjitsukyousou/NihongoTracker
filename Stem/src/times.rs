//! The moments when the fields of a record changed. A phone sends a change late, so a field keeps the
//! value of the change that the user made last, and not of the one that arrived last.
use std::collections::BTreeMap;

use chrono::{DateTime, TimeDelta, Utc};
use serde::Serialize;
use serde_json::Value;

/// The moment when the user made a change that waited. `None` is a change of now, which always counts.
pub type MadeAt = Option<DateTime<Utc>>;

/// The moment of the newest change of each field that changed after the record was new.
pub type Times = BTreeMap<String, DateTime<Utc>>;

/// The way of a request takes time, so two changes of one device can seem to be in the wrong order.
const MARGIN: TimeDelta = TimeDelta::seconds(2);

/// Whether a later change set the value already.
pub fn is_older(made: MadeAt, known: Option<&DateTime<Utc>>) -> bool {
    made.is_some_and(|made| known.is_some_and(|known| *known - made > MARGIN))
}

/// The moment to store. The clock of another computer can be ahead, and time must not go back.
pub fn moment(made: MadeAt, known: Option<&DateTime<Utc>>) -> DateTime<Utc> {
    let made = made.unwrap_or_else(Utc::now);
    known.map_or(made, |known| made.max(*known))
}

/// The request without the fields that a later change set. Fields of one group change together.
pub fn newer(times: &Times, body: &Value, made: MadeAt, group: impl Fn(&str) -> &str) -> Value {
    let mut body = body.clone();
    if let Some(fields) = body.as_object_mut() {
        fields.retain(|field, _| !is_older(made, times.get(group(field))));
    }
    body
}

/// Stores the moment of each field of the request that got another value.
pub fn mark<T: Serialize>(times: &mut Times, before: &T, after: &T, body: &Value, made: MadeAt, group: impl Fn(&str) -> &str) {
    let read = |record: &T| serde_json::to_value(record).unwrap_or_default();
    let (before, after) = (read(before), read(after));
    for field in body.as_object().into_iter().flat_map(|fields| fields.keys()) {
        if before.get(field) != after.get(field) {
            set(times, group(field), made);
        }
    }
}

pub fn set(times: &mut Times, name: &str, made: MadeAt) {
    let at = moment(made, times.get(name));
    times.insert(name.into(), at);
}
