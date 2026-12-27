//! The right answers in each hour of the day. Only tries with a real time count.
use std::collections::HashMap;

use chrono::{DateTime, NaiveDateTime, Timelike, Utc};

use crate::exercises;
use crate::model::Log;
use crate::reviews::{ClockOf, Schedule};
use crate::stats::{is_right, Query};
use crate::store::Store;
use crate::topics::Tree;
use crate::views::HourStats;

/// Older logs of a chosen day have exactly 12:00, so this time says nothing.
fn is_noon(local: NaiveDateTime) -> bool {
    local.hour() == 12 && local.minute() == 0 && local.second() == 0 && local.nanosecond() == 0
}

/// When the user did a try of a log. The tries of a timed log follow each other from its start to
/// its end. The other ones have the moment of the save. A log of a chosen day has no time.
fn moment(log: &Log, clock: &ClockOf, index: usize, count: usize) -> Option<DateTime<Utc>> {
    // An older version can move a log to an earlier day and keep its moments, and then they are wrong.
    if let Some((started, ended)) = log.started_at.zip(log.ended_at).filter(|(started, _)| *started <= log.date) {
        return Some(started + (ended - started) * (2 * index as i32 + 1) / (2 * count.max(1) as i32));
    }
    (!log.day_only && !is_noon(clock(log.date))).then_some(log.date)
}

/// The 24 hours, also the ones without a try.
pub fn report(store: &Store, schedule: &Schedule, clock: &ClockOf, query: &Query) -> Vec<HourStats> {
    let tree = Tree::new(store.topics());
    let tried = exercises::tried(store);
    // The place of each try in its log.
    let mut rows: HashMap<&str, Vec<(i64, &str)>> = HashMap::new();
    for attempt in tried.iter().flat_map(|tried| &tried.attempts) {
        if let Some(log) = &attempt.log_id {
            rows.entry(log).or_default().push((attempt.order, &attempt.id));
        }
    }
    rows.values_mut().for_each(|rows| rows.sort_unstable());

    let mut hours: Vec<HourStats> = (0..24).map(|hour| HourStats { hour, ..HourStats::default() }).collect();
    for tried in &tried {
        let topics = tree.with_above(&tried.exercise.topics);
        if !query.has_resource(store, tried.exercise.place.resource_id.as_deref()) || !query.has_topic(&topics) {
            continue;
        }
        for (index, attempt) in tried.attempts.iter().enumerate() {
            if !query.has_day(schedule.day_of(attempt.date)) {
                continue;
            }
            let time = match &attempt.log_id {
                // An answer on the review screen has the moment of its save.
                None => Some(attempt.date),
                Some(id) => store.logs().get(id).and_then(|log| {
                    let rows = &rows[id.as_str()];
                    let place = rows.iter().position(|(_, other)| *other == attempt.id).unwrap_or(0);
                    moment(log, clock, place, rows.len())
                }),
            };
            let Some(time) = time else { continue };
            let sums = &mut hours[clock(time).hour() as usize];
            let right = usize::from(is_right(attempt));
            if index == 0 {
                sums.exercises += 1;
                sums.right += right;
            } else {
                sums.reviews += 1;
                sums.reviews_right += right;
            }
        }
    }
    hours
}
