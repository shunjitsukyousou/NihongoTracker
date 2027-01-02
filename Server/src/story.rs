//! The big moments of the languages in order: the first log and the first finished title of each type,
//! of all and of each year, round totals, streaks, some levels, and the moments that the owner wrote. The app saves only the
//! last ones (`story_moments.rs`), because a changed log can move the others.
use std::collections::{BTreeMap, BTreeSet, HashSet};

use chrono::{DateTime, Datelike, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::day::DayRule;
use crate::languages;
use crate::level::level_for_xp;
use crate::log::Log;
use crate::milestones::Steps;
use crate::shared_study::Shared;
use crate::stats::{minutes, number};
use crate::status::finished_titles;
use crate::store::Store;
use crate::story_moments;
use crate::user::day_rule;
use crate::wrapped::title_report;

// These steps are wider than the ones of the rewards, so the story stays short over the years.
const LEVELS: Steps = Steps { first: &[5.0, 10.0], then: 10.0 };
const FINISHED: Steps = Steps { first: &[10.0, 25.0, 50.0, 100.0], then: 50.0 };
const HOURS: Steps = Steps { first: &[100.0, 250.0, 500.0, 1000.0], then: 500.0 };
const CHARS: Steps = Steps { first: &[1e6, 2e6, 5e6, 10e6], then: 10e6 };
const TITLE_HOURS: Steps = Steps { first: &[100.0, 500.0], then: 500.0 };
const STREAK: Steps = Steps { first: &[30.0, 100.0, 365.0], then: 365.0 };

/// The first log of the story, or of a later year.
fn first_log(store: &Store, log: &Log, year: Option<i32>) -> Value {
    let title = log.media_id.as_deref().and_then(|id| store.title(id, &log.kind));
    json!({
        "kind": "firstLog", "year": year, "type": log.kind, "description": log.description,
        "media": title.map(|media| title_report(store, &log.kind, media)),
    })
}

/// The date of the first finish of a title, with the type and the ID of the title.
type Finish<'a> = (DateTime<Utc>, &'a str, &'a str);

/// The finished titles, oldest first, and the number of the ones without a date.
fn finished(store: &Store) -> (Vec<Finish<'_>>, usize) {
    // The finish of a title with only undated logs has the day of the save, which says nothing.
    let (mut dated, mut undated) = (HashSet::new(), HashSet::new());
    for log in store.logs() {
        let Some(id) = log.media_id.as_deref() else { continue };
        if log.unknown_date { &mut undated } else { &mut dated }.insert((log.kind.as_str(), id));
    }
    let (mut titles, mut without_date) = (Vec::new(), 0);
    for title in finished_titles(store) {
        let key = (title.kind, title.id);
        match title.dates.iter().min().filter(|_| dated.contains(&key) || !undated.contains(&key)) {
            Some(date) => titles.push((*date, title.kind, title.id)),
            None => without_date += 1,
        }
    }
    titles.sort();
    (titles, without_date)
}

/// The days on which a growing value passes a step, with the highest step of the day. A step at or below
/// `start` has no day, because study without a date reached it.
fn passed(steps: &Steps, start: f64, values: impl IntoIterator<Item = (NaiveDate, f64)>) -> BTreeMap<NaiveDate, f64> {
    let mut last = steps.reached(start).unwrap_or(0.0);
    let mut days = BTreeMap::new();
    for (day, value) in values {
        if let Some(step) = steps.reached(value).filter(|step| *step > last) {
            last = step;
            days.insert(day, step);
        }
    }
    days
}

/// The amount of a total on each day, and the amount without a date.
#[derive(Default)]
struct Total {
    undated: f64,
    by_day: BTreeMap<NaiveDate, f64>,
}

impl Total {
    fn add(&mut self, day: Option<NaiveDate>, amount: f64) {
        *day.map_or(&mut self.undated, |day| self.by_day.entry(day).or_default()) += amount;
    }

    /// The days on which the running total passes a step.
    fn passed(&self, steps: &Steps) -> BTreeMap<NaiveDate, f64> {
        let mut sum = self.undated;
        let running = self.by_day.iter().map(|(day, more)| {
            sum += more;
            (*day, sum)
        });
        passed(steps, self.undated, running)
    }
}

/// The length of the streak on each day with study.
fn streak(days: &BTreeSet<NaiveDate>) -> Vec<(NaiveDate, f64)> {
    let (mut length, mut previous) = (0.0, None);
    let mut lengths = Vec::new();
    for day in days {
        length = if previous.is_some() && previous == day.pred_opt() { length + 1.0 } else { 1.0 };
        previous = Some(*day);
        lengths.push((*day, length));
    }
    lengths
}

/// The numbers of one year for the head of its chapter.
#[derive(Default)]
struct Year {
    /// The minutes of each month, from January.
    months: [f64; 12],
    chars: f64,
    finished: usize,
    xp: f64,
}

/// The years of the story, from the oldest. A year with only moments of the owner has empty numbers.
fn years(store: &Store, rule: DayRule, xp: &Total, moments: &[(NaiveDate, Value)]) -> Value {
    let mut years: BTreeMap<i32, Year> = BTreeMap::new();
    for (day, _) in moments {
        years.entry(day.year()).or_default();
    }
    for log in store.logs().filter(|log| !log.unknown_date) {
        let day = rule.day_of(log.date);
        let year = years.entry(day.year()).or_default();
        year.months[day.month0() as usize] += minutes(log);
        year.chars += log.chars.unwrap_or(0.0);
    }
    // A finished repeat counts again, as in the table of the years.
    for date in finished_titles(store).flat_map(|title| title.dates) {
        years.entry(rule.day_of(date).year()).or_default().finished += 1;
    }
    for (day, more) in &xp.by_day {
        years.entry(day.year()).or_default().xp += more;
    }
    let level = |xp: f64| level_for_xp(xp.round() as i64).max(1);
    let mut sum = xp.undated;
    let view = |(year, numbers): (i32, Year)| {
        let first = level(sum);
        sum += numbers.xp;
        json!({
            "year": year, "months": numbers.months.map(number), "chars": number(numbers.chars),
            "finished": numbers.finished, "level": { "start": first, "end": level(sum) },
        })
    };
    json!(years.into_iter().map(view).collect::<Vec<_>>())
}

/// The moments and the years, from the oldest.
pub fn report(store: &Store, shared: &Shared) -> Value {
    let rule = day_rule(store);
    let mut moments: Vec<(NaiveDate, Value)> = Vec::new();
    let title = |kind: &str, id: &str| store.known(id, kind).map(|media| title_report(store, kind, media));

    let mut firsts: BTreeMap<i32, &Log> = BTreeMap::new();
    for log in store.logs().filter(|log| !log.unknown_date) {
        let first = firsts.entry(rule.day_of(log.date).year()).or_insert(log);
        if (log.date, &log.id) < (first.date, &first.id) {
            *first = log;
        }
    }
    for (index, (year, log)) in firsts.into_iter().enumerate() {
        moments.push((rule.day_of(log.date), first_log(store, log, (index > 0).then_some(year))));
    }

    let (finished, without_date) = finished(store);
    let (mut types, mut types_of_years) = (HashSet::new(), HashSet::new());
    for (date, kind, id) in &finished {
        let day = rule.day_of(*date);
        let Some(media) = title(kind, id).filter(|_| types_of_years.insert((day.year(), *kind))) else { continue };
        // The first one of all is also the first one of its year, and shows once.
        let year = (!types.insert(*kind)).then_some(day.year());
        moments.push((day, json!({ "kind": "firstFinished", "year": year, "type": kind, "media": media })));
    }

    let (mut xp, mut hours) = (Total::default(), Total::default());
    let mut chars: BTreeMap<&str, Total> = BTreeMap::new();
    let mut titles: BTreeMap<(&str, &str), Total> = BTreeMap::new();
    let mut days: BTreeSet<NaiveDate> = shared.days(store.scope(), rule).collect();
    xp.by_day = shared.xp_by_day(store.scope(), rule);
    for log in store.logs() {
        let day = (!log.unknown_date).then(|| rule.day_of(log.date));
        days.extend(day);
        xp.add(day, log.xp as f64);
        hours.add(day, minutes(log) / 60.0);
        chars.entry(languages::of_log(log)).or_default().add(day, log.chars.unwrap_or(0.0));
        if let Some(id) = log.media_id.as_deref() {
            titles.entry((&log.kind, id)).or_default().add(day, minutes(log) / 60.0);
        }
    }

    let mut add = |total: &str, steps: BTreeMap<NaiveDate, f64>, more: &dyn Fn(NaiveDate) -> Value| {
        for (day, step) in steps {
            let mut moment = more(day);
            (moment["kind"], moment["total"], moment["amount"]) = (json!("total"), json!(total), json!(step as i64));
            moments.push((day, moment));
        }
    };
    let counted = finished.iter().enumerate().map(|(index, (date, ..))| (rule.day_of(*date), (without_date + index + 1) as f64));
    // The last title of the day stands for the total.
    add("finished", passed(&FINISHED, without_date as f64, counted), &|day| {
        let last = finished.iter().rev().find(|(date, ..)| rule.day_of(*date) == day);
        json!({ "media": last.and_then(|(_, kind, id)| title(kind, id)) })
    });
    add("hours", hours.passed(&HOURS), &|_| json!({}));
    for (language, total) in &chars {
        add("chars", total.passed(&CHARS), &|_| json!({ "language": language }));
    }
    for ((kind, id), total) in &titles {
        add("title", total.passed(&TITLE_HOURS), &|_| json!({ "media": title(kind, id) }));
    }
    add("streak", passed(&STREAK, 0.0, streak(&days)), &|_| json!({}));

    let level = |xp: f64| level_for_xp(xp.round() as i64) as f64;
    let mut sum = xp.undated;
    let levels = xp.by_day.iter().map(|(day, more)| {
        sum += more;
        (*day, level(sum))
    });
    let levels = passed(&LEVELS, level(xp.undated), levels);
    moments.extend(levels.into_iter().map(|(day, level)| (day, json!({ "kind": "level", "level": level as i64 }))));
    moments.extend(story_moments::all(store));
    // The sort keeps the order of the kinds on one day.
    moments.sort_by_key(|(day, _)| *day);

    let with_day = |(day, mut moment): (NaiveDate, Value)| {
        moment["day"] = json!(day.to_string());
        moment
    };
    let years = years(store, rule, &xp, &moments);
    json!({ "moments": moments.into_iter().map(with_day).collect::<Vec<_>>(), "years": years })
}
