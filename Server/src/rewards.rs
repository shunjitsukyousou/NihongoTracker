//! What deserves a celebration: a new personal record, a round total, and an achievement.
//!
//! `settings.rewards` keeps what the owner saw, so a second computer does not celebrate it again.
//! A part that is missing there starts with the values of now and celebrates nothing. In this way,
//! an update or an import does not celebrate the past.
use chrono::{DateTime, Days, NaiveDate, Utc};
use serde_json::{json, Map, Value};

use crate::achievements::Unlocks;
use crate::error::Result;
use crate::milestones;
use crate::records::{best_of, Best, Records};
use crate::settings;
use crate::stem::Study;
use crate::store::Store;
use crate::user::{day_rule, owner};

/// A record on an older day comes from an import or from a late log.
const RECENT_DAYS: u64 = 7;
/// With fewer sessions, days, or weeks, almost each new one is a record.
const MIN_SESSIONS: usize = 10;
const MIN_DAYS: usize = 14;
const MIN_WEEKS: usize = 5;

/// Compares a record with the one that the owner saw, and keeps the new one.
struct Check<'a> {
    seen: &'a Value,
    now: &'a mut Map<String, Value>,
    /// The first day that counts as recent.
    since: NaiveDate,
}

impl Check<'_> {
    /// Tells whether the record is new. More time on the same day makes no second record of it.
    fn is_new(&mut self, name: &str, id: &str, value: f64, day: NaiveDate, has_enough: bool) -> bool {
        self.now.insert(name.into(), json!({ "id": id, "value": value }));
        let seen = &self.seen[name];
        seen["value"].as_f64().is_some_and(|seen| value > seen) && seen["id"] != id && day >= self.since && has_enough
    }
}

fn new_records(store: &Store, stem: &Study, seen: &Value, since: NaiveDate) -> (Value, Vec<Value>) {
    let records = Records::read(store, stem);
    let (mut now, mut found) = (Map::new(), Vec::new());
    let mut check = Check { seen, now: &mut now, since };
    for (language, Best { key: log, value, before, count }) in &records.speeds {
        let day = day_rule(store).day_of(log.date);
        if check.is_new(&format!("speed:{language}"), &log.id, *value, day, *count >= MIN_SESSIONS) {
            let session = |(log, speed): &(&crate::log::Log, f64)| Records::session(store, log, *speed);
            let before = before.as_ref().map(session);
            found.push(json!({ "record": "speed", "language": language, "now": session(&(*log, *value)), "before": before }));
        }
    }
    for (name, sums, days, min) in [("day", &records.both.days, 1, MIN_DAYS), ("week", &records.both.weeks, 7, MIN_WEEKS)] {
        let Some(best) = best_of(sums) else { continue };
        let last = best.key + Days::new(days - 1);
        if check.is_new(name, &best.key.to_string(), (best.value * 10.0).round() / 10.0, last, best.count >= min) {
            let place = |(day, minutes): (NaiveDate, f64)| {
                json!({ "from": day.to_string(), "to": (day + Days::new(days - 1)).to_string(), "minutes": minutes.round() })
            };
            found.push(json!({ "record": name, "now": place((best.key, best.value)), "before": best.before.map(place) }));
        }
    }
    let found = found.into_iter().map(|mut reward| {
        reward["kind"] = json!("record");
        reward
    });
    (Value::Object(now), found.collect())
}

/// Gives what is new since the last call, and marks it as seen.
pub fn check(store: &mut Store, stem: &Study, unlocks: &Unlocks, now: DateTime<Utc>) -> Result<Vec<Value>> {
    let since = day_rule(store).day_of(now) - Days::new(RECENT_DAYS);
    let seen = owner(store)["settings"]["rewards"].clone();
    let (records, mut found) = new_records(store, stem, &seen["records"], since);
    let (milestones, reached) = milestones::check(store, stem, &seen["milestones"], since);
    let (achievements, unlocked) = unlocks.check(&seen["achievements"], since);
    found.extend(reached.into_iter().chain(unlocked));
    let next = json!({ "records": records, "milestones": milestones, "achievements": achievements });
    // An equal value makes no change for the sync.
    if next != seen {
        settings::set(store, "rewards", next)?;
    }
    Ok(found)
}
