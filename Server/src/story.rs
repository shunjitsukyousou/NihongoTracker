//! The big moments of the languages in order: the first log, the first finished title of each type,
//! and each new level. Nothing is saved, because a changed log can move a moment.
use std::collections::BTreeMap;

use chrono::{DateTime, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::level::level_for_xp;
use crate::log::Log;
use crate::shared_study::Shared;
use crate::status::finishes;
use crate::store::{Kind, Store};
use crate::user::day_rule;
use crate::wrapped::title_report;

/// The first log with a date.
fn first_log(store: &Store, log: &Log) -> Value {
    let title = log.media_id.as_deref().and_then(|id| store.title(id, &log.kind));
    json!({
        "kind": "firstLog", "type": log.kind, "description": log.description,
        "media": title.map(|media| title_report(store, &log.kind, media)),
    })
}

/// The first finished title of each type, with its date.
fn first_finishes(store: &Store) -> Vec<(DateTime<Utc>, Value)> {
    let mut first: BTreeMap<&str, (DateTime<Utc>, &Value)> = BTreeMap::new();
    for status in store.documents(Kind::MediaStatus) {
        let (Some(kind), Some(id)) = (status["type"].as_str(), status["mediaId"].as_str()) else { continue };
        let mut logs = store.logs().filter(|log| log.kind == kind && log.media_id.as_deref() == Some(id)).peekable();
        // Without a language, a title counts also without logs, because the user can mark it as finished.
        // The finish of a title with only undated logs has the day of the save, which says nothing.
        let has_logs = logs.peek().is_some();
        if (has_logs && logs.all(|log| log.unknown_date)) || (!has_logs && store.scope().is_some()) {
            continue;
        }
        let (Some(date), Some(media)) = (finishes(status, store.scope()).0.into_iter().min(), store.known(id, kind)) else { continue };
        if first.get(kind).is_none_or(|(best, _)| date < *best) {
            first.insert(kind, (date, media));
        }
    }
    let moment = |(kind, (date, media)): (&str, (DateTime<Utc>, &Value))| {
        (date, json!({ "kind": "firstFinished", "type": kind, "media": title_report(store, kind, media) }))
    };
    first.into_iter().map(moment).collect()
}

/// The days with a new level, with the highest level of the day. The XP of logs without a date
/// counts before the first day, so the last level is the one of now.
fn levels(by_day: &BTreeMap<NaiveDate, f64>, undated: i64) -> BTreeMap<NaiveDate, i64> {
    let mut xp = undated as f64;
    let mut level = level_for_xp(undated).max(1);
    let mut days = BTreeMap::new();
    for (day, more) in by_day {
        xp += more;
        let reached = level_for_xp(xp.round() as i64);
        if reached > level {
            level = reached;
            days.insert(*day, level);
        }
    }
    days
}

pub fn report(store: &Store, shared: &Shared) -> Value {
    let rule = day_rule(store);
    let mut logs: Vec<&Log> = store.logs().filter(|log| !log.unknown_date).collect();
    logs.sort_by(|a, b| a.date.cmp(&b.date).then_with(|| a.id.cmp(&b.id)));
    let undated = store.logs().filter(|log| log.unknown_date).map(|log| log.xp).sum();

    let mut moments: Vec<(NaiveDate, Value)> = Vec::new();
    moments.extend(logs.first().map(|log| (rule.day_of(log.date), first_log(store, log))));
    let mut finished = first_finishes(store);
    finished.sort_by_key(|(date, _)| *date);
    moments.extend(finished.into_iter().map(|(date, moment)| (rule.day_of(date), moment)));
    let mut xp = shared.xp_by_day(store.scope(), rule);
    for log in &logs {
        *xp.entry(rule.day_of(log.date)).or_default() += log.xp as f64;
    }
    let levels = levels(&xp, undated);
    moments.extend(levels.into_iter().map(|(day, level)| (day, json!({ "kind": "level", "level": level }))));
    // The sort keeps the order of the kinds on one day.
    moments.sort_by_key(|(day, _)| *day);

    let with_day = |(day, mut moment): (NaiveDate, Value)| {
        moment["day"] = json!(day.to_string());
        moment
    };
    json!(moments.into_iter().map(with_day).collect::<Vec<_>>())
}
