//! Reviews. An exercise with a wrong try, or one that the user marked as unsure, comes back until
//! the user retires it.
use std::collections::HashMap;

use chrono::{DateTime, Days, NaiveDate, Utc};
use serde_json::Value;

use crate::error::{Error, Result};
use crate::exercises::{self, Tried};
use crate::model::{Outcome, Settings, SETTINGS_ID};
use crate::resources;
use crate::scheduler::{due_on, Fsrs, Try};
use crate::store::{Change, Store};
use crate::topics::Tree;
use crate::views::{DueDay, ReviewList, SettingsView};
use crate::xp;

/// Tells the local day of a moment. The host knows the time zone and the hour when a day starts.
pub type DayOf = Box<dyn Fn(DateTime<Utc>) -> NaiveDate>;

const RETENTION: f64 = 0.9;
/// Below 80%, most reviews fail. Above 95%, the number of reviews grows very fast.
const RETENTION_RANGE: std::ops::RangeInclusive<f64> = 0.8..=0.95;
/// The phone keeps the reviews of the coming days for a time without the computer.
const MAX_DAYS: usize = 30;

/// Finds the due day of an exercise.
pub struct Schedule {
    scheduler: Fsrs,
    retention: f64,
    day_of: DayOf,
}

impl Schedule {
    pub fn new(store: &Store, day_of: DayOf) -> Self {
        Self { scheduler: Fsrs::default(), retention: read_settings(store).desired_retention, day_of }
    }

    pub fn day_of(&self, date: DateTime<Utc>) -> NaiveDate {
        (self.day_of)(date)
    }

    /// The XP of a right try now.
    pub fn next_xp(&self, store: &Store, tried: &Tried) -> f64 {
        xp::of_next_try(store, &self.scheduler, tried)
    }

    /// The day when an exercise comes back. `None` means that it is not in the reviews.
    pub fn due_on(&self, tried: &Tried) -> Option<NaiveDate> {
        let has_wrong = tried.attempts.iter().any(|attempt| attempt.result == Outcome::Wrong);
        if tried.exercise.retired || !(has_wrong || tried.exercise.unsure) {
            return None;
        }
        let tries = tried.attempts.iter();
        let tries: Vec<Try> =
            tries.map(|attempt| Try { day: (self.day_of)(attempt.date), is_right: attempt.result == Outcome::Right }).collect();
        due_on(&self.scheduler, &tries, self.retention)
    }
}

/// The user is done with a deleted resource, so its exercises do not come back.
pub fn is_visible(store: &Store, tried: &Tried) -> bool {
    let resource = tried.exercise.place.resource_id.as_ref().and_then(|id| store.resources().get(id));
    resource.is_none_or(|resource| !resource.deleted)
}

/// The exercises that are due today or in the next `days`. The resource with the most overdue
/// exercise comes first, and its exercises are in the order of the book.
pub fn list(store: &Store, schedule: &Schedule, days: usize) -> ReviewList {
    let tree = Tree::new(store.topics());
    let today = (schedule.day_of)(Utc::now());
    let last = today.checked_add_days(Days::new(days.min(MAX_DAYS) as u64)).unwrap_or(today);
    let tried = exercises::tried(store);
    let all: Vec<(NaiveDate, &Tried)> =
        tried.iter().filter(|tried| is_visible(store, tried)).filter_map(|tried| Some((schedule.due_on(tried)?, tried))).collect();

    let next = all.iter().map(|(day, _)| *day).filter(|day| *day > today).min();
    let next = next.map(|day| DueDay { day: day.to_string(), count: all.iter().filter(|(due, _)| *due == day).count() });
    let in_reviews = all.len();

    let mut due: Vec<(NaiveDate, &Tried)> = all.into_iter().filter(|(day, _)| *day <= last).collect();
    let mut oldest: HashMap<Option<&str>, NaiveDate> = HashMap::new();
    for (day, tried) in &due {
        let first = oldest.entry(tried.exercise.place.resource_id.as_deref()).or_insert(*day);
        *first = (*day).min(*first);
    }
    let sections = resources::section_places(store);
    due.sort_by_key(|(day, tried)| {
        let place = &tried.exercise.place;
        let resource = place.resource_id.as_deref();
        let section = place.section_id.as_deref().and_then(|id| sections.get(id));
        (oldest[&resource], resource, section, place.number, *day, &tried.exercise.id)
    });
    ReviewList {
        today: today.to_string(),
        exercises: due.iter().map(|(_, tried)| exercises::view(store, &tree, schedule, tried)).collect(),
        next,
        in_reviews,
    }
}

pub fn read_settings(store: &Store) -> SettingsView {
    let saved = store.settings().get(SETTINGS_ID);
    // Another version can save a value that this one does not allow.
    let retention = saved.map(|settings| settings.desired_retention).filter(|value| RETENTION_RANGE.contains(value));
    SettingsView { desired_retention: retention.unwrap_or(RETENTION) }
}

pub fn update_settings(store: &mut Store, body: &Value) -> Result<()> {
    let mut settings = store.settings().get(SETTINGS_ID).cloned().unwrap_or(Settings {
        id: SETTINGS_ID.into(),
        desired_retention: RETENTION,
        other: Default::default(),
    });
    if let Some(value) = body.get("desiredRetention") {
        let value = value.as_f64().filter(|value| RETENTION_RANGE.contains(value));
        settings.desired_retention = value.ok_or_else(|| Error::invalid("desiredRetention"))?;
    }
    store.apply(vec![Change::put(settings)])
}
