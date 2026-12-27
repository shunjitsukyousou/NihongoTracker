//! Finds the logs that look like typing errors, the reading logs without the amounts for a speed, and
//! the logs that have a name but no title.
use std::collections::HashMap;

use chrono::DateTime;
use serde::Serialize;
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::insights::{chars_per_hour, MAX_PLAUSIBLE_SPEED};
use crate::log::{category, positive, Category, Log};
use crate::log_view::{present, typed_name, LIST_MEDIA};
use crate::media::pick;
use crate::reading_titles::READING;
use crate::stats::minutes;
use crate::status::LISTED;
use crate::store::Store;
use crate::xp::{chars_per_page, round, MIN_PLAUSIBLE_SPEED};

/// Marks of the owner in `Log::checked`. The log then stays out of that list.
pub const ODD: &str = "odd";
pub const GAPS: &str = "gaps";
const MARKS: [&str; 2] = [ODD, GAPS];

const MAX_MINUTES: f64 = 24.0 * 60.0;
/// The types that are only text. A game, a VN, or a manga can have few characters in a long time.
const TEXT_TYPES: [&str; 3] = ["light-novel", "reading", "book"];
const MAX_LIMIT: usize = 100;
/// What the page shows of a log without a title, to choose a part of a group.
const UNTITLED_FIELDS: [&str; 9] =
    ["_id", "date", "dayOnly", "unknownDate", "time", "chars", "pages", "episodes", "volume"];

/// Why a log is odd. `value` has characters per hour for `fast` and `slow`, and minutes for `long`.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Reason {
    pub rule: &'static str,
    #[serde(serialize_with = "crate::log::number")]
    pub value: f64,
}

/// The browser copy is `oddReasons` in `Frontend/src/utils/oddLog.ts`. `tests/fixtures/log-check.json` has the cases of both.
pub fn odd(log: &Log) -> Vec<Reason> {
    let mut reasons = Vec::new();
    match chars_per_hour(log) {
        Some(speed) if speed > MAX_PLAUSIBLE_SPEED => reasons.push(Reason { rule: "fast", value: round(speed, 1.0) }),
        Some(speed) if speed < MIN_PLAUSIBLE_SPEED && TEXT_TYPES.contains(&log.kind.as_str()) => {
            reasons.push(Reason { rule: "slow", value: round(speed, 1.0) });
        }
        _ => {}
    }
    let minutes = minutes(log);
    if minutes > MAX_MINUTES {
        reasons.push(Reason { rule: "long", value: round(minutes, 1.0) });
    }
    reasons
}

/// The amounts that a reading log misses for a speed. With `chars` and `pages`, one of them is enough.
pub fn missing(log: &Log) -> Vec<&'static str> {
    if category(&log.kind) != Some(Category::Reading) {
        return Vec::new();
    }
    let has_pages = chars_per_page(&log.kind).is_some();
    let mut fields = Vec::new();
    if positive(log.time).is_none() {
        fields.push("time");
    }
    let has_amount = positive(log.chars).is_some() || (has_pages && positive(log.pages).is_some());
    // Much of the time in a game has no text, so a game without characters is normal.
    if !has_amount && log.kind != "game" {
        fields.push("chars");
        if has_pages {
            fields.push("pages");
        }
    }
    fields
}

fn is_marked(log: &Log, mark: &str) -> bool {
    log.checked.iter().any(|saved| saved == mark)
}

/// Reads the marks of a request, which replace all marks of the log. `None` means that it has none.
pub fn read_marks(body: &Value) -> Result<Option<Vec<String>>> {
    let Some(value) = body.get("checked") else { return Ok(None) };
    let invalid = || ApiError::invalid("Validation Error: checked");
    let marks = if value.is_null() { &[][..] } else { value.as_array().ok_or_else(invalid)? };
    if !marks.iter().all(|mark| MARKS.iter().any(|known| mark == known)) {
        return Err(invalid());
    }
    Ok(Some(MARKS.iter().filter(|known| marks.iter().any(|mark| mark == *known)).map(|mark| mark.to_string()).collect()))
}

/// Removes the marks that an edit makes wrong. "Odd" was about the old numbers. "Gaps" says that
/// the owner does not know an amount, so it stays until the type changes.
pub fn forget_marks(before: &Log, after: &mut Log) {
    let amounts = |log: &Log| [log.time, log.chars, log.pages, log.episodes].map(positive);
    let has_new_type = before.kind != after.kind;
    let has_new_amounts = amounts(before) != amounts(after);
    after.checked.retain(|mark| match mark.as_str() {
        ODD => !has_new_type && !has_new_amounts,
        GAPS => !has_new_type,
        _ => true,
    });
}

/// The place of a log in a list, which has the newest log first.
fn place(log: &Log) -> (i64, &str) {
    (log.date.timestamp_millis(), &log.id)
}

/// A cursor names a date and an ID and not a page, because each change of the owner makes the list shorter.
fn cursor(log: &Log) -> String {
    let (date, id) = place(log);
    format!("{date}_{id}")
}

fn read_cursor(text: Option<&str>) -> Result<Option<(i64, &str)>> {
    let Some(text) = text else { return Ok(None) };
    let cursor = text.split_once('_').and_then(|(date, id)| Some((date.parse::<i64>().ok()?, id)));
    let cursor = cursor.filter(|(date, _)| DateTime::from_timestamp_millis(*date).is_some());
    cursor.map(Some).ok_or_else(|| ApiError::invalid("Validation Error: cursor"))
}

/// The logs of a list after the cursor `after`.
fn list(
    store: &Store,
    after: Option<&str>,
    limit: usize,
    mark: &str,
    field: &str,
    check: impl Fn(&Log) -> Option<Value>,
) -> Result<Value> {
    let after = read_cursor(after)?;
    let mut found: Vec<(&Log, Value)> =
        store.logs().filter(|log| !is_marked(log, mark)).filter_map(|log| Some((log, check(log)?))).collect();
    let total = found.len();
    found.retain(|(log, _)| after.is_none_or(|after| place(log) < after));
    found.sort_by(|(a, _), (b, _)| place(b).cmp(&place(a)));
    let has_more = found.len() > limit;
    found.truncate(limit);
    let next = found.last().filter(|_| has_more).map(|(log, _)| cursor(log));
    let logs = found.into_iter().map(|(log, result)| {
        let mut body = present(store, log, Some(&LIST_MEDIA))?;
        body[field] = result;
        Ok(body)
    });
    Ok(json!({ "total": total, "logs": logs.collect::<Result<Vec<_>>>()?, "next": next }))
}

/// Both lists, without the logs that the owner marked.
pub fn report(store: &Store, odd_after: Option<&str>, gaps_after: Option<&str>, limit: usize) -> Result<Value> {
    let limit = limit.clamp(1, MAX_LIMIT);
    Ok(json!({
        "odd": list(store, odd_after, limit, ODD, "reasons", |log| {
            let reasons = odd(log);
            (!reasons.is_empty()).then(|| json!(reasons))
        })?,
        "gaps": list(store, gaps_after, limit, GAPS, "missing", |log| {
            let fields = missing(log);
            (!fields.is_empty()).then(|| json!(fields))
        })?,
    }))
}

/// The logs without a title, in groups with the same type and name. The group with the newest log comes first.
/// `total` counts all groups. Audio and other activities have no title on purpose, and free reading makes its own.
pub fn untitled(store: &Store, after: Option<&str>, limit: usize) -> Result<Value> {
    let (after, limit) = (read_cursor(after)?, limit.clamp(1, MAX_LIMIT));
    let has_none = |log: &&Log| log.media_id.as_deref().unwrap_or_default().is_empty();
    let mut groups: HashMap<(&str, &str, &str), Vec<&Log>> = HashMap::new();
    for log in store.logs().filter(has_none).filter(|log| log.kind != READING && LISTED.contains(&log.kind.as_str())) {
        let name = typed_name(log);
        // Two logs without a name have nothing in common.
        let id = if name.is_empty() { log.id.as_str() } else { "" };
        groups.entry((&log.kind, name, id)).or_default().push(log);
    }
    let total = groups.len();
    let mut groups: Vec<_> = groups.into_iter().collect();
    groups.iter_mut().for_each(|(_, logs)| logs.sort_by(|a, b| place(b).cmp(&place(a))));
    groups.retain(|(_, logs)| after.is_none_or(|after| place(logs[0]) < after));
    groups.sort_by(|(_, a), (_, b)| place(b[0]).cmp(&place(a[0])));
    let has_more = groups.len() > limit;
    groups.truncate(limit);
    let next = groups.last().filter(|_| has_more).map(|(_, logs)| cursor(logs[0]));
    let groups = groups.into_iter().map(|((kind, name, _), logs)| {
        let logs = logs.into_iter().map(|log| Ok(pick(&serde_json::to_value(log)?, &UNTITLED_FIELDS)));
        Ok(json!({ "type": kind, "name": name, "logs": logs.collect::<Result<Vec<_>>>()? }))
    });
    Ok(json!({ "total": total, "groups": groups.collect::<Result<Vec<_>>>()?, "next": next }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn follows_the_shared_cases() {
        let cases: Vec<Value> = serde_json::from_str(include_str!("../tests/fixtures/log-check.json")).unwrap();
        assert!(cases.len() > 20);
        for case in cases {
            let amount = |field: &str| case["log"][field].as_f64();
            let log = Log {
                kind: case["log"]["type"].as_str().unwrap().into(),
                time: amount("time"),
                chars: amount("chars"),
                pages: amount("pages"),
                episodes: amount("episodes"),
                ..Log::default()
            };
            assert_eq!(json!(odd(&log)), case["odd"], "{}", case["name"]);
            assert_eq!(json!(missing(&log)), case["missing"], "{}", case["name"]);
        }
    }

    #[test]
    fn forgets_a_mark_when_its_reason_changes() {
        let before = Log {
            kind: "vn".into(),
            time: Some(60.0),
            chars: Some(90_000.0),
            checked: vec![ODD.into(), GAPS.into(), "later".into()],
            ..Log::default()
        };
        let marks = |change: fn(&mut Log)| {
            let mut after = before.clone();
            change(&mut after);
            forget_marks(&before, &mut after);
            after.checked.join(" ")
        };
        assert_eq!(marks(|log| log.description = "New".into()), "odd gaps later");
        assert_eq!(marks(|log| log.pages = Some(0.0)), "odd gaps later", "zero is the same as no amount");
        assert_eq!(marks(|log| log.time = Some(61.0)), "gaps later");
        assert_eq!(marks(|log| log.chars = None), "gaps later");
        assert_eq!(marks(|log| log.pages = Some(3.0)), "gaps later");
        assert_eq!(marks(|log| log.episodes = Some(3.0)), "gaps later");
        assert_eq!(marks(|log| log.kind = "game".into()), "later");
    }

    #[test]
    fn reads_only_known_marks() {
        assert_eq!(read_marks(&json!({})).unwrap(), None);
        assert_eq!(read_marks(&json!({ "checked": null })).unwrap(), Some(vec![]));
        assert_eq!(read_marks(&json!({ "checked": ["gaps", "odd", "odd"] })).unwrap(), Some(vec!["odd".into(), "gaps".into()]));
        for value in [json!("odd"), json!(["other"]), json!([1])] {
            assert!(read_marks(&json!({ "checked": value })).is_err());
        }
    }
}
