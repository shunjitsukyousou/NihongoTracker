//! Reading speed and comfort over the last months, and the comparison of two periods.
use std::collections::{BTreeMap, BTreeSet};

use chrono::{DateTime, Datelike, Days, Duration, Months, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::achievements::Unlocks;
use crate::day::DayRule;
use crate::level::continuous_level;
use crate::log::{category, date_text, positive, Category, Log};
use crate::stats::{minutes, number};
use crate::store::Store;
use crate::user::{day_rule, owner};
use crate::xp::{
    category_xp, effective_comfort, rough_minutes, round, weighted_median, HISTORY_DAYS, HISTORY_MIN_HOURS, JITEN_MAX,
    MIN_PLAUSIBLE_SPEED,
};

const MONTHS: u32 = 12;
const WINDOW_DAYS: i64 = 30;
const COMPARE_MONTHS: [u32; 3] = [3, 6, 12];
const DEFAULT_COMPARE_MONTHS: u32 = 6;
/// A speed needs this many logs and minutes.
const MIN_LOGS: i64 = 2;
const MIN_MINUTES: f64 = 30.0;
/// A higher speed is a typing error.
pub const MAX_PLAUSIBLE_SPEED: f64 = 60000.0;
const MAX_PERIOD_DAYS: i64 = 731;

struct Month {
    key: String,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
}

fn recent_months(rule: DayRule, now: DateTime<Utc>) -> Vec<Month> {
    let first = rule.day_of(now).with_day(1).expect("each month has a first day");
    let month = |back: u32| {
        let first = first - Months::new(back);
        Month {
            key: first.format("%Y-%m").to_string(),
            start: rule.start_of(first),
            end: rule.start_of(first + Months::new(1)),
        }
    };
    (0..MONTHS).rev().map(month).collect()
}

#[derive(Default)]
struct Speed {
    chars: f64,
    minutes: f64,
    logs: i64,
}

impl Speed {
    fn of<'a>(logs: impl Iterator<Item = &'a Log>) -> Self {
        logs.fold(Self::default(), |sum, log| Self {
            chars: sum.chars + log.chars.unwrap_or(0.0),
            minutes: sum.minutes + log.time.unwrap_or(0.0),
            logs: sum.logs + 1,
        })
    }

    /// The speed of all characters together, so a long log counts more than a short one.
    fn chars_per_hour(&self) -> Option<i64> {
        let known = self.logs >= MIN_LOGS && self.minutes >= MIN_MINUTES;
        known.then(|| round(self.chars / self.minutes * 60.0, 1.0) as i64)
    }

    fn hours(&self) -> Value {
        number(round(self.minutes / 60.0, 10.0))
    }
}

/// The speed of a reading log with characters and a time.
pub fn chars_per_hour(log: &Log) -> Option<f64> {
    let (chars, time) = (positive(log.chars)?, positive(log.time)?);
    (category(&log.kind) == Some(Category::Reading)).then_some(chars / time * 60.0)
}

/// Checks that a reading log has a speed that a person can reach.
pub fn has_speed(log: &Log) -> bool {
    chars_per_hour(log).is_some_and(|speed| (MIN_PLAUSIBLE_SPEED..=MAX_PLAUSIBLE_SPEED).contains(&speed))
}

fn between<'a>(
    logs: &'a [&'a Log],
    start: DateTime<Utc>,
    end: DateTime<Utc>,
) -> impl Iterator<Item = &'a Log> + 'a {
    logs.iter().copied().filter(move |log| log.date >= start && log.date < end)
}

fn speed_by_month(logs: &[&Log], months: &[Month]) -> (Vec<Value>, Speed) {
    let points = months.iter().map(|month| {
        let speed = Speed::of(between(logs, month.start, month.end));
        json!({
            "month": month.key, "charsPerHour": speed.chars_per_hour(), "hours": speed.hours(), "logs": speed.logs,
        })
    });
    let total = Speed::of(between(logs, months[0].start, months[months.len() - 1].end));
    (points.collect(), total)
}

pub fn percent_change(current: f64, previous: f64) -> Option<Value> {
    (previous > 0.0).then(|| number(round((current - previous) / previous * 100.0, 10.0)))
}

/// Compares the last 30 days with 30 days around the same date some months ago.
fn compare_speed(logs: &[&Log], now: DateTime<Utc>, months_ago: u32) -> Value {
    let window = |start: DateTime<Utc>, end: DateTime<Utc>| {
        let speed = Speed::of(between(logs, start, end));
        let chars_per_hour = speed.chars_per_hour()?;
        let report = json!({
            "start": date_text(&start), "end": date_text(&end), "charsPerHour": chars_per_hour,
            "hours": speed.hours(), "logs": speed.logs,
        });
        Some((chars_per_hour as f64, report))
    };
    let middle = now - Months::new(months_ago);
    let half = Duration::days(WINDOW_DAYS) / 2;
    let current = window(now - Duration::days(WINDOW_DAYS), now);
    let previous = window(middle - half, middle + half);
    let change = current.as_ref().zip(previous.as_ref()).and_then(|(new, old)| percent_change(new.0, old.0));
    json!({
        "monthsAgo": months_ago,
        "current": current.map(|(_, report)| report),
        "previous": previous.map(|(_, report)| report),
        "changePct": change,
    })
}

fn reading_speed(store: &Store, months: &[Month], now: DateTime<Utc>, months_ago: u32) -> Value {
    let logs: Vec<&Log> = store.logs().filter(|log| !log.unknown_date && has_speed(log)).collect();
    let mut types: BTreeMap<&str, Vec<&Log>> = BTreeMap::new();
    // Band 0 holds the Jiten difficulties from 0 to 1. Band 4 also holds 5.
    let mut bands: BTreeMap<i64, Vec<&Log>> = BTreeMap::new();
    for &log in &logs {
        types.entry(&log.kind).or_default().push(log);
        if let Some(difficulty) = log.media_id.as_deref().and_then(|id| store.difficulty(id)) {
            let band = (difficulty / 100.0 * JITEN_MAX).floor().clamp(0.0, JITEN_MAX - 1.0);
            bands.entry(band as i64).or_default().push(log);
        }
    }
    let mut by_type: Vec<(f64, Value)> = Vec::new();
    for (kind, logs) in types {
        let (points, total) = speed_by_month(&logs, months);
        if total.minutes > 0.0 {
            let report = json!({
                "type": kind, "points": points, "charsPerHour": total.chars_per_hour(),
                "comparison": compare_speed(&logs, now, months_ago),
            });
            by_type.push((total.minutes, report));
        }
    }
    by_type.sort_by(|a, b| b.0.total_cmp(&a.0));
    let by_difficulty = bands.into_iter().filter_map(|(band, logs)| {
        let (points, total) = speed_by_month(&logs, months);
        let report = json!({
            "band": band, "points": points, "charsPerHour": total.chars_per_hour(), "hours": total.hours(),
        });
        (report["hours"] != 0).then_some(report)
    });
    json!({
        "overall": speed_by_month(&logs, months).0,
        "byType": by_type.into_iter().map(|(_, report)| report).collect::<Vec<_>>(),
        "byDifficulty": by_difficulty.collect::<Vec<_>>(),
        "comparison": compare_speed(&logs, now, months_ago),
    })
}

/// Rebuilds the comfort at the end of each month with the rules of the XP formula.
fn comfort(store: &Store, wanted: Category, months: &[Month], now: DateTime<Utc>) -> Value {
    // The XP of a log without a known date counts before the first month.
    let logs: Vec<&Log> =
        store.logs().filter(|log| !log.unknown_date && category(&log.kind) == Some(wanted)).collect();
    let samples: Vec<(DateTime<Utc>, f64, f64)> = logs
        .iter()
        .filter_map(|log| {
            let difficulty = store.difficulty(log.media_id.as_deref()?)?;
            Some((log.date, difficulty, rough_minutes(&(*log).into()) / 60.0))
        })
        .collect();
    let median = |start: DateTime<Utc>, end: DateTime<Utc>, least_hours: f64| {
        let found = samples.iter().filter(|(date, ..)| *date >= start && *date < end);
        let found: Vec<(f64, f64)> = found.map(|(_, difficulty, hours)| (*difficulty, *hours)).collect();
        let hours: f64 = found.iter().map(|(_, hours)| hours).sum();
        ((hours >= least_hours).then(|| weighted_median(found)).flatten(), hours)
    };
    let jiten = |value: f64| round(value / 100.0 * JITEN_MAX, 100.0);
    let xp_now = category_xp(store, wanted);

    let mut first = None;
    let mut last = 0.0;
    let mut points = Vec::new();
    for month in months {
        let end = month.end.min(now);
        // The XP at that time is the XP of now without the later logs.
        let later: i64 = logs.iter().filter(|log| log.date >= end).map(|log| log.xp).sum();
        let level = continuous_level((xp_now - later) as f64);
        let (recent, _) = median(end - Duration::days(HISTORY_DAYS), end, HISTORY_MIN_HOURS);
        let (in_month, hours) = median(month.start, end, 1.0);
        let level_comfort = jiten(effective_comfort(level, None));
        last = jiten(effective_comfort(level, recent));
        if level_comfort > 0.0 {
            first.get_or_insert(last);
        }
        points.push(json!({
            "month": month.key,
            "comfort": number(last),
            "levelComfort": number(level_comfort),
            "recentDifficulty": recent.map(|value| number(jiten(value))),
            "monthDifficulty": in_month.map(|value| number(jiten(value))),
            "taggedHours": number(round(hours, 10.0)),
        }));
    }
    json!({
        "category": if wanted == Category::Reading { "reading" } else { "listening" },
        "current": points.last(),
        "points": points,
        "change": first.map(|first| number(round(last - first, 100.0))),
    })
}

pub fn digest(store: &Store) -> Value {
    let digest = &owner(store)["settings"]["insightsDigest"];
    json!({ "weekly": digest["weekly"] == true, "monthly": digest["monthly"] == true })
}

pub fn report(store: &Store, months_ago: Option<f64>, now: DateTime<Utc>) -> Value {
    let months = recent_months(day_rule(store), now);
    let months_ago = COMPARE_MONTHS
        .into_iter()
        .find(|months| Some(f64::from(*months)) == months_ago)
        .unwrap_or(DEFAULT_COMPARE_MONTHS);
    let comfort = [Category::Reading, Category::Listening].map(|kind| comfort(store, kind, &months, now));
    json!({
        "generatedAt": date_text(&now),
        "months": months.iter().map(|month| month.key.as_str()).collect::<Vec<_>>(),
        "readingSpeed": reading_speed(store, &months, now, months_ago),
        "comfort": comfort,
        "digest": digest(store),
    })
}

/// The summary of a period. The first and the last day are included. A log without a known date is in
/// no period.
pub fn summary(store: &Store, first: NaiveDate, last: NaiveDate) -> Value {
    let rule = day_rule(store);
    let (start, end) = (rule.start_of(first), rule.start_of(last + Days::new(1)));
    let logs: Vec<&Log> =
        store.logs().filter(|log| !log.unknown_date && log.date >= start && log.date < end).collect();
    let sum = |logs: &[&Log], value: fn(&Log) -> f64| number(logs.iter().map(|log| value(log)).sum());
    let time = |logs: &[&Log], wanted: Option<Category>| {
        let logs = logs.iter().filter(|log| wanted.is_none() || category(&log.kind) == wanted);
        round(logs.map(|log| minutes(log)).sum(), 1.0) as i64
    };
    let mut types: BTreeMap<&str, Vec<&Log>> = BTreeMap::new();
    for log in &logs {
        types.entry(&log.kind).or_default().push(log);
    }
    let amounts = |logs: &[&Log]| {
        json!({
            "time": time(logs, None),
            "xp": logs.iter().map(|log| log.xp).sum::<i64>(),
            "logs": logs.len(),
            "chars": sum(logs, |log| log.chars.unwrap_or(0.0)),
            "pages": sum(logs, |log| log.pages.unwrap_or(0.0)),
            "episodes": sum(logs, |log| log.episodes.unwrap_or(0.0)),
        })
    };
    let mut by_type: Vec<Value> = types
        .into_iter()
        .map(|(kind, logs)| {
            let mut report = amounts(&logs);
            report["type"] = json!(kind);
            report
        })
        .collect();
    by_type.sort_by_key(|report| std::cmp::Reverse(report["time"].as_i64()));
    let reading = logs.iter().copied().filter(|log| {
        category(&log.kind) == Some(Category::Reading) && positive(log.chars).is_some() && positive(log.time).is_some()
    });
    let days: BTreeSet<NaiveDate> = logs.iter().map(|log| rule.day_of(log.date)).collect();

    let mut report = amounts(&logs);
    report["start"] = json!(date_text(&start));
    report["end"] = json!(date_text(&end));
    report["readingTime"] = json!(time(&logs, Some(Category::Reading)));
    report["listeningTime"] = json!(time(&logs, Some(Category::Listening)));
    report["activeDays"] = json!(days.len());
    report["charsPerHour"] = json!(Speed::of(reading).chars_per_hour());
    report["byType"] = json!(by_type);
    report["startKey"] = json!(first.to_string());
    report["endKey"] = json!(last.to_string());
    report["days"] = json!((last - first).num_days() + 1);
    report
}

/// Compares two periods. `None` means that a period is too long or ends before it starts.
pub fn compare(
    store: &Store,
    a: (NaiveDate, NaiveDate),
    b: (NaiveDate, NaiveDate),
    unlocks: Option<&Unlocks>,
) -> Option<Value> {
    if [a, b].iter().any(|(first, last)| !(0..MAX_PERIOD_DAYS).contains(&(*last - *first).num_days())) {
        return None;
    }
    let [a, b] = [a, b].map(|(first, last)| {
        let mut report = summary(store, first, last);
        report["achievements"] = json!(unlocks.map(|unlocks| unlocks.count(first, last)));
        report
    });
    let mut change = json!({});
    for field in ["xp", "time", "chars", "activeDays", "charsPerHour"] {
        let values = a[field].as_f64().zip(b[field].as_f64());
        change[field] = json!(values.and_then(|(new, old)| percent_change(new, old)));
    }
    Some(json!({ "a": a, "b": b, "change": change }))
}
