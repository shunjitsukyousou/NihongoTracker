//! The immersion list and the numbers for its estimates.
use std::collections::BTreeMap;

use chrono::{DateTime, Duration, Utc};
use serde_json::{json, Value};

use crate::insights::has_speed;
use crate::languages;
use crate::log::{category, date_text, Category, Log};
use crate::media;
use crate::stats::{minutes, number};
use crate::status::{self, LISTED};
use crate::store::{Kind, Store};
use crate::tracks;
use crate::xp::round;

const WINDOW_DAYS: i64 = 90;
const MIN_SPEED_MINUTES: f64 = 60.0;
/// A new user divides by at least this many days, so one busy day does not raise the pace.
const MIN_PACE_DAYS: i64 = 14;
const WATCHED: [&str; 3] = ["anime", "movie", "tv show"];

fn matches(filter: &str, status: Option<&str>, completed: bool) -> bool {
    match filter {
        "all" => true,
        "completed" => completed,
        "incomplete" => !completed && status.is_none(),
        _ => status == Some(filter),
    }
}

/// The characters and the minutes of the logs that have both.
fn speed<'a>(logs: impl Iterator<Item = &'a Log>) -> Option<(f64, f64)> {
    let (chars, time) = logs
        .filter(|log| has_speed(log))
        .fold((0.0, 0.0), |(chars, time), log| (chars + log.chars.unwrap_or(0.0), time + log.time.unwrap_or(0.0)));
    (time > 0.0).then_some((chars, time))
}

fn entry(media: &Value, status: &Value, logs: &[&Log]) -> Value {
    // The amounts are the progress, so a repeat and another language start them again.
    let pass = status::pass_of(Some(status));
    let is_current = |log: &&&Log| {
        log.pass() >= pass && tracks::language(status).is_none_or(|code| languages::of_log(log) == code)
    };
    let sum = |value: fn(&Log) -> Option<f64>| {
        number(logs.iter().filter(is_current).filter_map(|log| value(log)).sum())
    };
    let mut entry = media.clone();
    let dates = || logs.iter().filter_map(|log| log.known_date());
    let last = dates().max();
    if let (Some(first), Some(last)) = (dates().min(), last) {
        entry["firstLogDate"] = json!(date_text(&first));
        entry["lastLogDate"] = json!(date_text(&last));
    }
    entry["logLanguage"] = json!(logs.iter().max_by_key(|log| log.place_in_time()).map(|log| languages::of_log(log)));
    entry["logCount"] = json!(logs.len());
    entry["totalXp"] = json!(logs.iter().map(|log| log.xp).sum::<i64>());
    entry["totalChars"] = sum(|log| log.chars);
    entry["totalEpisodes"] = sum(|log| log.episodes);
    entry["totalTime"] = sum(|log| log.time);
    // The table of all titles counts each pass, as the days and the XP do.
    entry["allChars"] = number(logs.iter().filter_map(|log| log.chars).sum());
    entry["allMinutes"] = number(round(logs.iter().map(|log| minutes(log)).sum(), 10.0));
    entry["charsPerHour"] = json!(speed(logs.iter().copied()).map(|(chars, time)| number(round(chars / time * 60.0, 1.0))));
    // A YouTube channel has no status.
    let status = if media["type"] == "video" { &Value::Null } else { status };
    entry["isCompleted"] = json!(status["completed"] == true);
    entry["completedAt"] = status["completedAt"].clone();
    entry["mediaStatus"] = status["status"].clone();
    entry["score"] = status["score"].clone();
    entry["quietSince"] = json!(status::quiet_since(status, last).as_ref().map(date_text));
    status::add_repeats(&mut entry, status);
    entry
}

/// The titles by type. `filter` is a status, `incomplete` for titles without one, or `all`.
pub fn list(store: &Store, filter: &str) -> Value {
    let mut logs: BTreeMap<(&str, &str), Vec<&Log>> = BTreeMap::new();
    for log in store.logs() {
        if let Some(id) = log.media_id.as_deref() {
            logs.entry((&log.kind, id)).or_default().push(log);
        }
    }
    // A title can have a status without logs.
    for status in store.documents(Kind::MediaStatus).filter(|status| status["status"].is_string()) {
        if let (Some(kind), Some(id)) = (status["type"].as_str(), status["mediaId"].as_str()) {
            logs.entry((kind, id)).or_default();
        }
    }
    let mut result = json!({});
    for kind in LISTED {
        let mut entries: Vec<Value> = logs
            .iter()
            .filter(|((found, _), _)| *found == kind)
            .filter_map(|((_, id), logs)| {
                let saved = store.document(Kind::MediaStatus, &status::key(kind, id));
                let status = saved.map_or(Value::Null, |status| tracks::open(status, logs));
                let mut entry = entry(store.known(id, kind)?, &status, logs);
                entry["originalLanguage"] = json!(languages::to_show(store, kind, id));
                let shown = status["hiddenFromList"] != true
                    && matches(filter, entry["mediaStatus"].as_str(), entry["isCompleted"] == true);
                shown.then_some(entry)
            })
            .collect();
        entries.sort_by(|a, b| media::name(Some(a)).cmp(&media::name(Some(b))));
        result[kind] = json!(entries);
    }
    result
}

/// Planned, started, and dropped titles of a type with characters, when no source gave their length.
pub fn without_length(store: &Store) -> Vec<Value> {
    let statuses = store.documents(Kind::MediaStatus).filter(|status| {
        status["hiddenFromList"] != true && matches!(status["status"].as_str(), Some("planning" | "in_progress" | "dropped"))
    });
    let media = statuses.filter_map(|status| {
        let kind = status["type"].as_str().filter(|kind| category(kind) == Some(Category::Reading))?;
        store.known(status["mediaId"].as_str()?, kind)
    });
    media.filter(|media| media["characters"].as_f64().unwrap_or(0.0) <= 0.0).cloned().collect()
}

/// `lengths` has the characters of titles by `type:id`.
pub fn stats(store: &Store, lengths: Value, now: DateTime<Utc>) -> Value {
    let since = now - Duration::days(WINDOW_DAYS);
    let speed = |since: Option<DateTime<Utc>>| {
        speed(store.logs().filter(|log| since.is_none() || log.known_date() >= since)).unwrap_or_default()
    };
    let mut window = Some(WINDOW_DAYS);
    let (mut chars, mut time) = speed(Some(since));
    if time < MIN_SPEED_MINUTES {
        window = None;
        (chars, time) = speed(None);
    }
    let known = time >= MIN_SPEED_MINUTES;

    let (mut read, mut watched, mut first) = (0.0, 0.0, None);
    for log in store.logs().filter(|log| log.known_date() >= Some(since)) {
        if category(&log.kind) == Some(Category::Reading) {
            read += log.chars.unwrap_or(0.0);
        } else if WATCHED.contains(&log.kind.as_str()) {
            watched += minutes(log);
        } else {
            continue;
        }
        first = Some(first.map_or(log.date, |first: DateTime<Utc>| first.min(log.date)));
    }
    let days = first.map_or(WINDOW_DAYS, |first| {
        // A started day counts as a full one.
        let days = ((now - first).num_seconds() as f64 / 86400.0).ceil() as i64;
        days.clamp(MIN_PACE_DAYS, WINDOW_DAYS)
    });
    json!({
        "readingSpeed": {
            "charsPerHour": known.then(|| number(round(chars / time * 60.0, 1.0))),
            "hours": number(if known { round(time / 60.0, 10.0) } else { 0.0 }),
            "windowDays": window,
        },
        "pace": {
            "charsPerDay": number(round(read / days as f64, 1.0)),
            "watchMinutesPerDay": number(round(watched / days as f64, 10.0)),
            "days": days,
        },
        "characterCounts": lengths,
    })
}
