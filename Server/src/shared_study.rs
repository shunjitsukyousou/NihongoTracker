//! STEM study in a language that the owner learns, such as a Chinese textbook. `stem.db` keeps it, and
//! no language log exists for it. Its time counts for the streak, the goals, and the XP of the language.
//!
//! The time of the languages in the answers does not have it, because the totals of both sides add the
//! time of STEM. `study.rs` gives it apart, for the views that show only the languages.
use std::collections::BTreeMap;

use chrono::{DateTime, NaiveDate, Utc};

use crate::day::DayRule;
use crate::xp::XP_PER_MINUTE;

/// The time of a STEM log, or of an exercise in a review.
#[derive(Clone, Debug)]
pub struct Entry {
    pub language: String,
    pub date: DateTime<Utc>,
    pub minutes: f64,
}

/// All shared study, oldest first.
#[derive(Clone, Debug, Default)]
pub struct Shared(Vec<Entry>);

fn xp_of(minutes: f64) -> f64 {
    minutes * XP_PER_MINUTE
}

impl Shared {
    pub fn new(mut entries: Vec<Entry>) -> Self {
        entries.sort_by_key(|entry| entry.date);
        Self(entries)
    }

    /// The study of one language, or of all languages.
    pub fn of<'a>(&'a self, language: Option<&'a str>) -> impl Iterator<Item = &'a Entry> {
        self.0.iter().filter(move |entry| language.is_none_or(|language| entry.language == language))
    }

    /// The XP that the time gives to the language and to the main level. It counts toward neither reading
    /// nor listening. STEM gives no XP for time, so nothing counts twice.
    pub fn xp(&self, language: Option<&str>) -> i64 {
        self.xp_where(language, |_| true)
    }

    pub fn xp_where(&self, language: Option<&str>, is_wanted: impl Fn(DateTime<Utc>) -> bool) -> i64 {
        xp_of(self.of(language).filter(|entry| is_wanted(entry.date)).map(|entry| entry.minutes).sum()).round() as i64
    }

    pub fn xp_by_day(&self, language: Option<&str>, rule: DayRule) -> BTreeMap<NaiveDate, f64> {
        let mut days = BTreeMap::new();
        for entry in self.of(language) {
            *days.entry(rule.day_of(entry.date)).or_default() += xp_of(entry.minutes);
        }
        days
    }

    /// The minutes of each language on each day.
    pub fn minutes_by_day(&self, rule: DayRule) -> BTreeMap<NaiveDate, BTreeMap<&str, f64>> {
        let mut days: BTreeMap<NaiveDate, BTreeMap<&str, f64>> = BTreeMap::new();
        for entry in &self.0 {
            *days.entry(rule.day_of(entry.date)).or_default().entry(&entry.language).or_default() += entry.minutes;
        }
        days
    }

    pub fn days<'a>(&'a self, language: Option<&'a str>, rule: DayRule) -> impl Iterator<Item = NaiveDate> + 'a {
        self.of(language).map(move |entry| rule.day_of(entry.date))
    }
}

/// The XP of some minutes of one day.
pub fn whole_xp(minutes: f64) -> i64 {
    xp_of(minutes).round() as i64
}
