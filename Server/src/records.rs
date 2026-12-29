//! The personal records: the fastest reading session of each language, and the longest day and the
//! best week of each side. They come from the logs on each request, so they always match them.
use std::collections::BTreeMap;

use chrono::{Days, NaiveDate};
use serde_json::{json, Map, Value};

use crate::goals::week_start;
use crate::insights::{chars_per_hour, has_speed};
use crate::languages;
use crate::log::Log;
use crate::media::card;
use crate::stats::{minutes, number};
use crate::stem::Study;
use crate::store::Store;
use crate::user::day_rule;

/// The speed of a shorter session says little.
const MIN_SESSION_MINUTES: f64 = 15.0;

/// The minutes of some days or weeks, by their first day.
pub type Sums = BTreeMap<NaiveDate, f64>;

/// The highest value of a list, and the record before it.
#[derive(Clone, Debug, PartialEq)]
pub struct Best<K> {
    pub key: K,
    pub value: f64,
    pub before: Option<(K, f64)>,
    /// The number of values.
    pub count: usize,
}

/// Reads values in the order of their dates. The first one wins when two are equal, because the second
/// one beat nothing.
fn best<K>(values: impl Iterator<Item = (K, f64)>) -> Option<Best<K>> {
    let mut found: Option<Best<K>> = None;
    for (key, value) in values.filter(|(_, value)| *value > 0.0) {
        found = Some(match found {
            Some(old) if value <= old.value => Best { count: old.count + 1, ..old },
            Some(old) => Best { key, value, before: Some((old.key, old.value)), count: old.count + 1 },
            None => Best { key, value, before: None, count: 1 },
        });
    }
    found
}

pub fn best_of(sums: &Sums) -> Option<Best<NaiveDate>> {
    best(sums.iter().map(|(day, minutes)| (*day, *minutes)))
}

/// The minutes of each day and of each week.
#[derive(Default)]
pub struct Side {
    pub days: Sums,
    pub weeks: Sums,
}

impl Side {
    fn add(&mut self, store: &Store, day: NaiveDate, minutes: f64) {
        *self.days.entry(day).or_default() += minutes;
        *self.weeks.entry(week_start(store, day)).or_default() += minutes;
    }

    fn view(&self) -> Map<String, Value> {
        let view = |sums: &Sums, last: u64| {
            best_of(sums).map(|best| {
                let place = |day: NaiveDate, value: f64| {
                    json!({ "from": day.to_string(), "to": (day + Days::new(last)).to_string(), "minutes": number((value * 10.0).round() / 10.0) })
                };
                let mut record = place(best.key, best.value);
                record["before"] = json!(best.before.map(|(day, value)| place(day, value)));
                record
            })
        };
        Map::from_iter([("day".into(), json!(view(&self.days, 0))), ("week".into(), json!(view(&self.weeks, 6)))])
    }
}

/// What the records count.
#[derive(Default)]
pub struct Records<'a> {
    pub languages: Side,
    pub stem: Side,
    pub both: Side,
    pub by_language: BTreeMap<&'a str, Side>,
    /// The fastest session of each language.
    pub speeds: BTreeMap<&'a str, Best<&'a Log>>,
}

impl<'a> Records<'a> {
    pub fn read(store: &'a Store, stem: &Study) -> Self {
        let rule = day_rule(store);
        let mut found = Self::default();
        let mut sessions: BTreeMap<&str, Vec<&Log>> = BTreeMap::new();
        for log in store.logs().filter(|log| !log.unknown_date) {
            let (day, minutes, language) = (rule.day_of(log.date), minutes(log), languages::of_log(log));
            for side in [&mut found.languages, &mut found.both, found.by_language.entry(language).or_default()] {
                side.add(store, day, minutes);
            }
            if has_speed(log) && log.time.unwrap_or(0.0) >= MIN_SESSION_MINUTES {
                sessions.entry(language).or_default().push(log);
            }
        }
        for (day, study) in stem {
            found.stem.add(store, *day, study.minutes);
            found.both.add(store, *day, study.minutes);
        }
        for (language, mut logs) in sessions {
            logs.sort_by(|a, b| (a.date, &a.id).cmp(&(b.date, &b.id)));
            let speeds = logs.into_iter().filter_map(|log| Some((log, chars_per_hour(log)?.round())));
            found.speeds.extend(best(speeds).map(|best| (language, best)));
        }
        found
    }

    /// A session with its title, for an answer.
    pub fn session(store: &Store, log: &Log, speed: f64) -> Value {
        let media = log.media_id.as_deref().and_then(|id| store.known(id, &log.kind)).map(card);
        json!({
            "logId": log.id, "day": day_rule(store).day_of(log.date).to_string(), "charsPerHour": number(speed),
            "minutes": number(log.time.unwrap_or(0.0)), "media": media, "description": log.description,
        })
    }
}

/// The records of all sides, for the statistics.
pub fn report(store: &Store, stem: &Study) -> Value {
    let records = Records::read(store, stem);
    let by_language = records.by_language.iter().map(|(language, side)| {
        let mut view = side.view();
        let speed = records.speeds.get(language).map(|best| {
            let mut session = Records::session(store, best.key, best.value);
            session["before"] = json!(best.before.map(|(log, speed)| Records::session(store, log, speed)));
            session
        });
        view.insert("speed".into(), json!(speed));
        (language.to_string(), Value::Object(view))
    });
    json!({
        "languages": records.languages.view(), "stem": records.stem.view(), "both": records.both.view(),
        "byLanguage": by_language.collect::<Map<_, _>>(),
    })
}
