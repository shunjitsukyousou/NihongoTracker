//! The views that join both sides: the days with study, the totals, and the streaks.
use std::collections::{BTreeMap, BTreeSet};

use chrono::{DateTime, NaiveDate, Utc};
use serde_json::{json, Map, Value};

use crate::day::{streaks, DayRule};
use crate::languages;
use crate::stats::{minutes, number};
use crate::stem::Study;
use crate::store::Store;

/// The language logs of one day.
#[derive(Default)]
struct Day {
    minutes: f64,
    chars: f64,
    xp: i64,
}

fn rounded(minutes: f64) -> Value {
    number((minutes * 100.0).round() / 100.0)
}

/// The study of the user on both sides. A day of the languages needs a log, and a day of STEM needs
/// a log or a review. A day counts for the streak of both only when both sides have study.
pub fn report(store: &Store, rule: DayRule, stem: &Study, stem_xp: i64, now: DateTime<Utc>) -> Value {
    let today = rule.day_of(now);
    let mut days: BTreeMap<NaiveDate, Day> = BTreeMap::new();
    let mut by_language: BTreeMap<&str, BTreeSet<NaiveDate>> = BTreeMap::new();
    for log in store.logs().filter(|log| !log.unknown_date) {
        let date = rule.day_of(log.date);
        let day = days.entry(date).or_default();
        day.minutes += minutes(log);
        day.chars += log.chars.unwrap_or(0.0);
        day.xp += log.xp;
        by_language.entry(languages::of_log(log)).or_default().insert(date);
    }
    let mut by_subject: BTreeMap<&str, BTreeSet<NaiveDate>> = BTreeMap::new();
    for (date, day) in stem {
        for subject in &day.subjects {
            by_subject.entry(subject).or_default().insert(*date);
        }
    }

    let streak = |days: Vec<NaiveDate>| {
        let (current, longest) = streaks(&days, today);
        json!({ "current": current, "longest": longest })
    };
    let each = |parts: BTreeMap<&str, BTreeSet<NaiveDate>>| -> Map<String, Value> {
        parts.into_iter().map(|(id, days)| (id.into(), streak(days.into_iter().collect()))).collect()
    };
    let all: BTreeSet<NaiveDate> = days.keys().chain(stem.keys()).copied().collect();
    let list = all.iter().map(|date| {
        let mut entry = json!({ "day": date.to_string() });
        if let Some(day) = days.get(date) {
            entry["languages"] = json!({ "minutes": rounded(day.minutes), "chars": number(day.chars), "xp": day.xp });
        }
        if let Some(day) = stem.get(date) {
            entry["stem"] = json!({
                "minutes": rounded(day.minutes), "reviewMinutes": rounded(day.review_minutes),
                "reviews": day.reviews, "reviewsRight": day.reviews_right,
            });
        }
        entry
    });
    json!({
        "today": today.to_string(),
        "days": list.collect::<Vec<_>>(),
        // The totals also have the logs without a known date.
        "totals": {
            "languages": {
                "minutes": rounded(store.logs().map(minutes).sum()),
                "xp": store.logs().map(|log| log.xp).sum::<i64>(),
            },
            "stem": { "minutes": rounded(stem.values().map(|day| day.minutes).sum()), "xp": stem_xp },
        },
        "streaks": {
            "languages": streak(days.keys().copied().collect()),
            "byLanguage": each(by_language),
            "stem": streak(stem.keys().copied().collect()),
            "bySubject": each(by_subject),
            "both": streak(days.keys().filter(|day| stem.contains_key(day)).copied().collect()),
        },
    })
}
