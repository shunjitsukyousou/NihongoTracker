//! The views that join both sides: the days with study, the totals, and the streaks.
use std::collections::{BTreeMap, BTreeSet};

use chrono::{DateTime, NaiveDate, Utc};
use serde_json::{json, Map, Value};

use crate::day::{streaks, DayRule};
use crate::languages;
use crate::log::Log;
use crate::stats::{minutes, number};
use crate::shared_study::{whole_xp, Shared};
use crate::stem::{FromStem, Study};
use crate::store::Store;

/// The numbers of some language logs, such as the ones of one day.
#[derive(Default)]
struct Sum {
    minutes: f64,
    episodes: f64,
    pages: f64,
    chars: f64,
    xp: i64,
}

impl Sum {
    fn add(&mut self, log: &Log) {
        self.minutes += minutes(log);
        self.episodes += log.episodes.unwrap_or(0.0);
        self.pages += log.pages.unwrap_or(0.0);
        self.chars += log.chars.unwrap_or(0.0);
        self.xp += log.xp;
    }

    fn view(&self) -> Value {
        json!({
            "minutes": rounded(self.minutes), "episodes": number(self.episodes), "pages": number(self.pages),
            "chars": number(self.chars), "xp": self.xp,
        })
    }
}

/// The language logs of one day.
#[derive(Default)]
struct Day<'a> {
    all: Sum,
    by_language: BTreeMap<&'a str, Sum>,
}

fn rounded(minutes: f64) -> Value {
    number((minutes * 100.0).round() / 100.0)
}

fn shared_totals(shared: &Shared) -> BTreeMap<&str, f64> {
    let mut totals = BTreeMap::new();
    for entry in shared.of(None) {
        *totals.entry(entry.language.as_str()).or_default() += entry.minutes;
    }
    totals
}

fn shared_view(languages: &BTreeMap<&str, f64>) -> Value {
    languages.iter().map(|(language, minutes)| (language.to_string(), rounded(*minutes))).collect()
}

/// The study of the user on both sides. A day of the languages needs a log, and a day of STEM needs
/// a log or a review. A day counts for the streak of both only when both sides have study.
///
/// Shared study counts for the days and the XP of its language. Its time is only in `stem` and in
/// `shared`, so the sum of both sides has it once.
pub fn report(store: &Store, rule: DayRule, stem: &Study, FromStem { xp: stem_xp, shared }: &FromStem, now: DateTime<Utc>) -> Value {
    let today = rule.day_of(now);
    let mut days: BTreeMap<NaiveDate, Day> = BTreeMap::new();
    let mut by_language: BTreeMap<&str, BTreeSet<NaiveDate>> = BTreeMap::new();
    let mut totals: BTreeMap<&str, Sum> = BTreeMap::new();
    for log in store.logs() {
        let language = languages::of_log(log);
        totals.entry(language).or_default().add(log);
        if log.unknown_date {
            continue;
        }
        let date = rule.day_of(log.date);
        let day = days.entry(date).or_default();
        day.all.add(log);
        day.by_language.entry(language).or_default().add(log);
        by_language.entry(language).or_default().insert(date);
    }
    let shared_days = shared.minutes_by_day(rule);
    for (date, languages) in &shared_days {
        for (language, minutes) in languages {
            let xp = whole_xp(*minutes);
            let day = days.entry(*date).or_default();
            day.all.xp += xp;
            day.by_language.entry(language).or_default().xp += xp;
            by_language.entry(language).or_default().insert(*date);
        }
    }
    for entry in shared.of(None) {
        totals.entry(&entry.language).or_default();
    }
    for (language, sum) in &mut totals {
        sum.xp += shared.xp(Some(language));
    }
    let with_stem: BTreeMap<&str, BTreeSet<NaiveDate>> = by_language
        .iter()
        .map(|(language, days)| (*language, days.iter().filter(|day| stem.contains_key(day)).copied().collect()))
        .collect();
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
            entry["languages"] = day.all.view();
            entry["byLanguage"] = day.by_language.iter().map(|(id, sum)| (id.to_string(), sum.view())).collect();
        }
        if let Some(languages) = shared_days.get(date) {
            entry["shared"] = shared_view(languages);
        }
        if let Some(day) = stem.get(date) {
            entry["stem"] = json!({
                "minutes": rounded(day.minutes), "reviewMinutes": rounded(day.review_minutes),
                "reviews": day.reviews, "reviewsRight": day.reviews_right,
                "exercises": day.tries, "right": day.tries_right,
                "pages": day.pages, "videos": day.videos, "lectures": day.lectures,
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
                "xp": store.logs().map(|log| log.xp).sum::<i64>() + shared.xp(None),
            },
            "byLanguage": totals.iter().map(|(id, sum)| (id.to_string(), sum.view())).collect::<Map<_, _>>(),
            "shared": shared_view(&shared_totals(shared)),
            "stem": { "minutes": rounded(stem.values().map(|day| day.minutes).sum()), "xp": stem_xp },
        },
        "streaks": {
            "languages": streak(days.keys().copied().collect()),
            "byLanguage": each(by_language),
            "stem": streak(stem.keys().copied().collect()),
            "bySubject": each(by_subject),
            "both": streak(days.keys().filter(|day| stem.contains_key(day)).copied().collect()),
            "bothByLanguage": each(with_stem),
        },
    })
}
