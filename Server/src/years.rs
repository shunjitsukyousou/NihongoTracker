//! One row for each year of the languages, for the table of the statistics.
use std::collections::{BTreeMap, BTreeSet};

use chrono::{DateTime, Datelike, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::day::{streaks, DayRule};
use crate::log::{category, positive, Category, Log};
use crate::shared_study::Shared;
use crate::stats::{minutes, number};
use crate::status::finished_titles;
use crate::store::Store;
use crate::user::day_rule;

#[derive(Default)]
struct Year {
    logs: i64,
    minutes: f64,
    chars: f64,
    /// The characters and the minutes of the reading logs that have both.
    read: (f64, f64),
    /// The days with a log that counts, as in Wrapped.
    days: BTreeSet<NaiveDate>,
    finished: usize,
}

impl Year {
    fn add(&mut self, log: &Log, rule: DayRule) {
        let time = minutes(log);
        self.logs += 1;
        self.minutes += time;
        self.chars += log.chars.unwrap_or(0.0);
        if let (Some(Category::Reading), Some(chars), Some(time)) = (category(&log.kind), positive(log.chars), positive(log.time)) {
            self.read = (self.read.0 + chars, self.read.1 + time);
        }
        if !log.unknown_date && (time > 0.0 || log.xp > 0) {
            self.days.insert(rule.day_of(log.date));
        }
    }

    fn view(&self) -> Value {
        let (chars, minutes) = self.read;
        json!({
            "minutes": number(self.minutes),
            "chars": number(self.chars),
            "speed": (minutes > 0.0).then(|| (chars * 60.0 / minutes).round() as i64),
            "finished": self.finished,
        })
    }
}

/// The years with a log or a finished title, the newest first. The logs and the finished titles
/// without a known date are in `undated`. A streak ends with its year, as in Wrapped. Shared study counts
/// only for the streaks.
pub fn report(store: &Store, shared: &Shared, now: DateTime<Utc>) -> Value {
    let rule = day_rule(store);
    let today = rule.day_of(now);
    let mut years: BTreeMap<i32, Year> = BTreeMap::new();
    let mut undated = Year::default();
    let mut first: Option<NaiveDate> = None;
    for log in store.logs() {
        if log.unknown_date {
            undated.add(log, rule);
            continue;
        }
        let day = rule.day_of(log.date);
        first = Some(first.map_or(day, |first| first.min(day)));
        years.entry(day.year()).or_default().add(log, rule);
    }
    for title in finished_titles(store) {
        undated.finished += title.undated;
        for date in &title.dates {
            years.entry(rule.day_of(*date).year()).or_default().finished += 1;
        }
    }
    let shared: BTreeSet<NaiveDate> = shared.days(store.scope(), rule).collect();
    let rows = years.iter().rev().map(|(year, sums)| {
        let more = shared.iter().filter(|day| day.year() == *year);
        let days: BTreeSet<NaiveDate> = sums.days.iter().chain(more).copied().collect();
        let days: Vec<NaiveDate> = days.into_iter().collect();
        let mut row = sums.view();
        row["year"] = json!(year);
        row["longestStreak"] = json!(streaks(&days, today).1);
        row
    });
    json!({
        "today": today.to_string(),
        "firstDay": first.map(|day| day.to_string()),
        "years": rows.collect::<Vec<_>>(),
        "undated": (undated.logs > 0 || undated.finished > 0).then(|| undated.view()),
    })
}
