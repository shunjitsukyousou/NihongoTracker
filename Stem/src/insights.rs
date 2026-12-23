//! The right answers and the speed of the last months.
use std::collections::{BTreeMap, HashMap};

use chrono::{Datelike, Months, Utc};

use crate::exercises;
use crate::reviews::Schedule;
use crate::stats::{is_right, per_hour};
use crate::store::Store;
use crate::views::InsightMonth;

const MONTHS: u32 = 12;

#[derive(Default)]
struct Month {
    exercises: usize,
    right: usize,
    reviews: usize,
    reviews_right: usize,
    timed_tries: usize,
    timed_minutes: f64,
}

/// The last twelve months, oldest first. The numbers are the same as in `stats.rs`.
pub fn months(store: &Store, schedule: &Schedule) -> Vec<InsightMonth> {
    let first = schedule.day_of(Utc::now()).with_day(1).expect("each month has a first day");
    let key = |day: chrono::NaiveDate| day.format("%Y-%m").to_string();
    let mut months: BTreeMap<String, Month> = (0..MONTHS).map(|back| (key(first - Months::new(back)), Month::default())).collect();
    let mut log_tries: HashMap<&str, usize> = HashMap::new();
    for tried in exercises::tried(store) {
        for (index, attempt) in tried.attempts.iter().enumerate() {
            if let Some(log) = &attempt.log_id {
                *log_tries.entry(log).or_default() += 1;
            }
            let Some(month) = months.get_mut(&key(schedule.day_of(attempt.date))) else { continue };
            let right = usize::from(is_right(attempt));
            if index == 0 {
                month.exercises += 1;
                month.right += right;
            } else {
                month.reviews += 1;
                month.reviews_right += right;
            }
        }
    }
    for log in store.logs().values() {
        let minutes = log.minutes.unwrap_or(0.0);
        let tries = log_tries.get(log.id.as_str()).copied().unwrap_or(0);
        if let Some(month) = months.get_mut(&key(schedule.day_of(log.date))).filter(|_| minutes > 0.0 && tries > 0) {
            month.timed_tries += tries;
            month.timed_minutes += minutes;
        }
    }
    let view = |(key, month): (String, Month)| InsightMonth {
        month: key,
        exercises: month.exercises,
        right: month.right,
        reviews: month.reviews,
        reviews_right: month.reviews_right,
        exercises_per_hour: per_hour(month.timed_tries as f64, month.timed_minutes),
    };
    months.into_iter().map(view).collect()
}
