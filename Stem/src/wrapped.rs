//! The STEM study of one year or one month.
use std::collections::BTreeMap;

use chrono::{DateTime, Datelike, Months, NaiveDate, Utc};

use crate::error::{Error, Result};
use crate::model::{Resource, Section};
use crate::resources;
use crate::reviews::Schedule;
use crate::stats::{self, Query};
use crate::store::Store;
use crate::topics::Tree;
use crate::views::{ResourceStats, StatsDay, TopicStats, WrappedDay, WrappedFinished, WrappedLevel, WrappedMonth, StemWrapped};
use crate::xp;

const FIRST_YEAR: i32 = 2000;
const TOP: usize = 5;

/// The level of an amount of XP. The host has the curve, because the languages use it too.
pub type LevelOf = fn(f64) -> i64;

fn january(year: i32) -> NaiveDate {
    NaiveDate::from_ymd_opt(year, 1, 1).expect("the year is in the range of the calendar")
}

/// The longest row of days in a list of sorted days.
fn longest_streak(days: &[NaiveDate]) -> usize {
    let (mut longest, mut current) = (0, 0);
    for (index, day) in days.iter().enumerate() {
        let follows = index > 0 && days[index - 1].succ_opt() == Some(*day);
        current = if follows { current + 1 } else { 1 };
        longest = longest.max(current);
    }
    longest
}

/// The moment when a section became done: its last log that finished it, or the change by the user.
fn section_done_at(store: &Store, section: &Section) -> Option<DateTime<Utc>> {
    let logs = store.logs().values().filter(|log| log.done_sections.contains(&section.id));
    logs.map(|log| log.date).max().or(section.status_at)
}

/// The moment when the user finished a resource. An older version saved none, and neither did a
/// resource that was new and finished at once. Then the last log gives it.
fn finished_at(store: &Store, resource: &Resource) -> Option<DateTime<Utc>> {
    let logs = store.logs().values().filter(|log| log.resource_id.as_ref() == Some(&resource.id));
    resource.finished_at.or_else(|| logs.map(|log| log.date).max())
}

fn months(days: &[StatsDay]) -> Vec<WrappedMonth> {
    let mut months: Vec<WrappedMonth> = (0..12).map(|_| WrappedMonth { minutes: 0.0, subjects: BTreeMap::new() }).collect();
    for day in days {
        let Ok(date) = day.day.parse::<NaiveDate>() else { continue };
        let month = &mut months[date.month0() as usize];
        month.minutes += day.minutes;
        for (subject, minutes) in &day.subjects {
            *month.subjects.entry(subject.clone()).or_default() += minutes;
        }
    }
    months
}

/// The fields of the subjects with the most study. A subject is in the months already, and the time
/// of a lower topic is in its field.
fn top_topics(tree: &Tree, topics: Vec<TopicStats>) -> Vec<TopicStats> {
    let is_field = |topic: &TopicStats| {
        let parents = tree.parents(&topic.id);
        !parents.is_empty() && parents.iter().any(|parent| tree.parents(parent).is_empty())
    };
    let mut found: Vec<TopicStats> = topics.into_iter().filter(is_field).collect();
    found.sort_by(|a, b| b.minutes.total_cmp(&a.minutes).then(b.exercises.cmp(&a.exercises)).then_with(|| a.id.cmp(&b.id)));
    found.truncate(TOP);
    found
}

/// The days of a month. A year has none.
fn daily(days: &[StatsDay], first: NaiveDate, count: i64) -> Vec<WrappedMonth> {
    let found: BTreeMap<&str, &StatsDay> = days.iter().map(|day| (day.day.as_str(), day)).collect();
    let days = first.iter_days().take(count as usize);
    days.map(|day| match found.get(day.to_string().as_str()) {
        Some(day) => WrappedMonth { minutes: day.minutes, subjects: day.subjects.clone() },
        None => WrappedMonth { minutes: 0.0, subjects: BTreeMap::new() },
    })
    .collect()
}

/// The summary of a year, or of one month of it. Without a year, it is the one of now. A month that
/// did not start yet is not valid.
pub fn report(store: &Store, schedule: &Schedule, level_of: LevelOf, year: Option<i32>, month: Option<u32>) -> Result<StemWrapped> {
    let today = schedule.day_of(Utc::now());
    let this_year = today.year();
    let year = year.unwrap_or(this_year);
    if !(FIRST_YEAR..=this_year).contains(&year) {
        return Err(Error::invalid("year"));
    }
    let (first, next, previous) = match month {
        None => (january(year), january(year + 1), january(year - 1)),
        Some(month) => {
            let first = NaiveDate::from_ymd_opt(year, month, 1).filter(|first| *first <= today);
            let first = first.ok_or_else(|| Error::invalid("month"))?;
            (first, first + Months::new(1), first - Months::new(1))
        }
    };
    let last = next.pred_opt().unwrap_or(next);
    let is_in_period = |date: DateTime<Utc>| (first..=last).contains(&schedule.day_of(date));

    let all_days = stats::days(store, |date| schedule.day_of(date));
    let first_year = all_days.keys().next().map_or(year, |day| day.year()).min(this_year).max(FIRST_YEAR);
    let before: Vec<f64> = all_days.range(previous..first).map(|(_, day)| day.minutes).collect();

    let stats = stats::report(store, schedule, &Query { from: Some(first), to: Some(last), ..Query::default() });
    let days: Vec<NaiveDate> = stats.days.iter().filter_map(|day| day.day.parse().ok()).collect();
    let mut busiest: Option<&StatsDay> = None;
    for day in &stats.days {
        if day.minutes > busiest.map_or(0.0, |busiest| busiest.minutes) {
            busiest = Some(day);
        }
    }

    let xp_days = xp::by_day(store, |date| schedule.day_of(date));
    let xp_before = |day: NaiveDate| -> f64 { xp_days.range(..day).map(|(_, xp)| xp).sum() };

    let visible = store.resources().values().filter(|resource| !resource.deleted);
    let done = visible.clone().flat_map(|resource| resources::done_sections(store, &resource.id));
    let sections_done = done.filter(|section| section_done_at(store, section).is_some_and(is_in_period)).count();
    let finished = visible.filter(|resource| resource.status == resources::FINISHED);
    let mut finished: Vec<(DateTime<Utc>, &Resource)> =
        finished.filter_map(|resource| Some((finished_at(store, resource)?, resource))).filter(|(date, _)| is_in_period(*date)).collect();
    finished.sort_by_key(|(date, resource)| (*date, &resource.id));

    let monthly = months(&stats.days);
    let top_resources: Vec<ResourceStats> = stats.resources.into_iter().take(TOP).collect();
    Ok(StemWrapped {
        year,
        available_years: (first_year..=this_year).rev().collect(),
        month,
        days_in_period: (next - first).num_days(),
        daily: daily(&stats.days, first, if month.is_some() { (next - first).num_days() } else { 0 }),
        previous_minutes: (!before.is_empty()).then(|| before.iter().sum()),
        days_active: days.len(),
        months_active: days.iter().map(|day| day.month()).collect::<std::collections::BTreeSet<_>>().len(),
        longest_streak: longest_streak(&days),
        most_active_day: busiest.map(|day| WrappedDay { day: day.day.clone(), minutes: day.minutes }),
        level: WrappedLevel { start: level_of(xp_before(first)), end: level_of(xp_before(next)) },
        monthly,
        topics: top_topics(&Tree::new(store.topics()), stats.topics),
        resources: top_resources,
        hardest: stats.hardest.into_iter().next(),
        sections_done,
        finished: finished.into_iter().map(|(_, resource)| WrappedFinished { id: resource.id.clone(), title: resource.title.clone() }).collect(),
        totals: stats.totals,
    })
}
