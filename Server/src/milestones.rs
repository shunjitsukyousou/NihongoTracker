//! Round totals: the characters of each language, the hours in one title, and the exercises and hours
//! of STEM. Study without a known date counts, but it never makes a milestone new.
use std::collections::BTreeMap;

use chrono::NaiveDate;
use serde_json::{json, Map, Value};

use crate::languages;
use crate::media::card;
use crate::stats::minutes;
use crate::stem::Study;
use crate::store::Store;
use crate::user::day_rule;

/// The first milestones of a total, and the distance between the ones after them.
pub struct Steps {
    pub first: &'static [f64],
    pub then: f64,
}

const CHARS: Steps = Steps { first: &[100e3, 250e3, 500e3, 1e6, 2e6, 3e6, 4e6, 5e6], then: 5e6 };
const TITLE_HOURS: Steps = Steps { first: &[50.0, 100.0, 200.0, 300.0, 500.0], then: 500.0 };
const EXERCISES: Steps = Steps { first: &[100.0, 500.0, 1000.0, 2500.0, 5000.0], then: 5000.0 };
const STEM_HOURS: Steps = Steps { first: &[10.0, 50.0, 100.0, 250.0, 500.0], then: 500.0 };

impl Steps {
    /// The highest milestone at or below a total.
    pub fn reached(&self, total: f64) -> Option<f64> {
        let last = *self.first.last()?;
        if total >= last {
            return Some(last + ((total - last) / self.then).floor() * self.then);
        }
        self.first.iter().rev().find(|step| **step <= total).copied()
    }
}

#[derive(Default)]
struct Total {
    all: f64,
    /// The part of the last days.
    recent: f64,
}

impl Total {
    fn add(&mut self, amount: f64, is_recent: bool) {
        self.all += amount;
        self.recent += if is_recent { amount } else { 0.0 };
    }
}

/// The milestones that each total has now, and the ones that the owner did not see. An import can
/// also pass a milestone, but only study since `since` makes it new.
pub fn check(store: &Store, stem: &Study, seen: &Value, since: NaiveDate) -> (Value, Vec<Value>) {
    let rule = day_rule(store);
    let mut chars: BTreeMap<&str, Total> = BTreeMap::new();
    let mut titles: BTreeMap<(&str, &str), Total> = BTreeMap::new();
    for log in store.logs() {
        let is_recent = !log.unknown_date && rule.day_of(log.date) >= since;
        chars.entry(languages::of_log(log)).or_default().add(log.chars.unwrap_or(0.0), is_recent);
        if let Some(id) = log.media_id.as_deref() {
            titles.entry((&log.kind, id)).or_default().add(minutes(log) / 60.0, is_recent);
        }
    }
    let (mut exercises, mut hours) = (Total::default(), Total::default());
    for (day, study) in stem {
        exercises.add(study.tries as f64, *day >= since);
        hours.add(study.minutes / 60.0, *day >= since);
    }

    let (mut now, mut found) = (Map::new(), Vec::new());
    let mut check = |id: String, steps: &Steps, total: &Total, view: &dyn Fn() -> Value| {
        let Some(step) = steps.reached(total.all) else { return };
        let is_new = seen.is_object()
            && seen[&id].as_f64().is_none_or(|seen| step > seen)
            && steps.reached(total.all - total.recent).is_none_or(|before| step > before);
        if is_new {
            let mut reward = view();
            (reward["kind"], reward["id"], reward["amount"]) = (json!("milestone"), json!(id), json!(step as i64));
            found.push(reward);
        }
        now.insert(id, json!(step as i64));
    };
    for (language, total) in &chars {
        check(format!("chars:{language}"), &CHARS, total, &|| json!({ "total": "chars", "language": language }));
    }
    for ((kind, id), total) in &titles {
        let media = || json!({ "total": "title", "media": store.known(id, kind).map(card) });
        check(format!("title:{kind}:{id}"), &TITLE_HOURS, total, &media);
    }
    check("exercises".into(), &EXERCISES, &exercises, &|| json!({ "total": "exercises" }));
    check("stem".into(), &STEM_HOURS, &hours, &|| json!({ "total": "stem" }));
    (Value::Object(now), found)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_highest_step() {
        let reached = |total| CHARS.reached(total);
        assert_eq!([reached(99_999.0), reached(100e3), reached(999_999.0)], [None, Some(100e3), Some(500e3)]);
        assert_eq!([reached(5e6), reached(9.9e6), reached(10e6), reached(26e6)], [Some(5e6), Some(5e6), Some(10e6), Some(25e6)]);
        assert_eq!(TITLE_HOURS.reached(1700.0), Some(1500.0));
    }
}
