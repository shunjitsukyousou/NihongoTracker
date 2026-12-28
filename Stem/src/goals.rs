//! Goals: the minutes or the exercises that the user wants to reach each day, each week, or until a date.
//!
//! An exercise counts with each try, also a repeated one and a review, as in the numbers of today.
use std::cmp::Ordering;
use std::collections::HashSet;

use chrono::{Datelike, Days, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::error::{Error, Result};
use crate::exercises;
use crate::input;
use crate::logs;
use crate::model::{new_id, Goal};
use crate::resources;
use crate::reviews::Schedule;
use crate::store::{Change, Kind, Store};
use crate::topics::{self, Tree};
use crate::views::{GoalDates, GoalView, GOAL_METRICS, GOAL_PERIODS};

const MINUTES: &str = GOAL_METRICS[0];
const WEEKLY: &str = GOAL_PERIODS[1];
const DATED: &str = GOAL_PERIODS[2];
/// The highest target of one day: all its minutes, or this number of exercises.
const MAX_MINUTES: i64 = 24 * 60;
const MAX_EXERCISES: i64 = 1000;
/// Ten years.
const MAX_DAYS: i64 = 3660;

fn not_found() -> Error {
    Error::new("stem.goalNotFound", 404, "Goal not found")
}

/// One day of study, as a goal counts it.
struct Study<'a> {
    day: NaiveDate,
    topics: HashSet<&'a str>,
    resource: Option<&'a str>,
    minutes: f64,
    exercises: usize,
}

/// The logs and the tries since a day.
fn study_since<'a>(store: &'a Store, tree: &Tree<'a>, schedule: &Schedule, first: NaiveDate) -> Vec<Study<'a>> {
    let tried = exercises::tried(store);
    let logs = logs::with_topics(store, tree, &tried).into_iter();
    let mut found: Vec<Study> = logs
        .map(|(log, topics)| (schedule.day_of(log.date), log, topics))
        .filter(|(day, ..)| *day >= first)
        .map(|(day, log, topics)| Study {
            day,
            topics: topics.into_iter().collect(),
            resource: log.resource_id.as_deref(),
            minutes: log.minutes.unwrap_or(0.0),
            exercises: 0,
        })
        .collect();
    for tried in &tried {
        let resource = tried.exercise.place.resource_id.as_deref();
        let topics: HashSet<&str> = tree.with_above(&tried.exercise.topics).into_iter().collect();
        for attempt in &tried.attempts {
            let day = schedule.day_of(attempt.date);
            if day < first {
                continue;
            }
            // The time of a log is on the log. A review has only its own time.
            let seconds = attempt.seconds.filter(|_| attempt.log_id.is_none()).unwrap_or(0);
            found.push(Study { day, topics: topics.clone(), resource, minutes: seconds as f64 / 60.0, exercises: 1 });
        }
    }
    found
}

/// The done part of each goal that asks for something today: the daily ones, and the daily amounts of
/// the ones with a date.
pub fn today(store: &Store, schedule: &Schedule) -> Vec<f64> {
    // The day of the week changes only the weekly goals.
    let part = |goal: GoalView| match goal.dates {
        Some(dates) => (dates.has_started && dates.per_day > 0).then_some(dates.today / dates.per_day as f64),
        None => (goal.period != WEEKLY).then_some(goal.progress / goal.target as f64),
    };
    list(store, schedule, 1).into_iter().filter_map(part).collect()
}

/// The time of a log or of a review, for the timetable of the host.
pub struct TimedStudy {
    pub day: NaiveDate,
    pub minutes: f64,
    /// The topics with all topics above them.
    pub topics: HashSet<String>,
    pub resource: Option<String>,
}

/// The study with a time from the first to the last day.
pub fn timed(store: &Store, schedule: &Schedule, first: NaiveDate, last: NaiveDate) -> Vec<TimedStudy> {
    let tree = Tree::new(store.topics());
    let study = study_since(store, &tree, schedule, first).into_iter();
    let own = study.filter(|study| study.day <= last && study.minutes > 0.0).map(|study| TimedStudy {
        day: study.day,
        minutes: study.minutes,
        topics: study.topics.into_iter().map(String::from).collect(),
        resource: study.resource.map(String::from),
    });
    own.collect()
}

/// The ID and the name of a topic, as the tree shows it now.
pub fn topic_now(store: &Store, id: &str) -> Option<(String, String)> {
    let id = Tree::new(store.topics()).resolve(&[id.to_string()]).first()?.to_string();
    let name = store.topics().get(&id)?.name.clone();
    Some((id, name))
}

/// The first day of the week. `starts_on` is 0 for Sunday and 1 for Monday.
fn week_start(today: NaiveDate, starts_on: u32) -> NaiveDate {
    let since = (today.weekday().num_days_from_sunday() + 7 - starts_on % 7) % 7;
    today.checked_sub_days(Days::new(since.into())).unwrap_or(today)
}

/// The topic of a goal, as the tree shows it now. A merged topic becomes its target, and a deleted one
/// its parent. `Err` means that nothing is left of it.
fn topic_of(tree: &Tree, goal: &Goal) -> std::result::Result<Option<String>, ()> {
    let Some(id) = &goal.topic else { return Ok(None) };
    tree.resolve(std::slice::from_ref(id)).first().map(|id| Some(id.to_string())).ok_or(())
}

/// The pace of a goal with a date. `before` is the progress of the days before today.
fn dates(goal: &Goal, today: NaiveDate, before: f64, in_day: f64) -> Option<GoalDates> {
    let (start, end) = (goal.start?, goal.end?);
    let days = |from: NaiveDate, to: NaiveDate| ((to - from).num_days() + 1).max(0);
    let days_left = days(today.max(start), end);
    let missing = (goal.target as f64 - before).max(0.0);
    let past = days(start, today.min(end.checked_add_days(Days::new(1)).unwrap_or(end))) - 1;
    let expected = goal.target as f64 * past.max(0) as f64 / days(start, end).max(1) as f64;
    Some(GoalDates {
        start: start.to_string(),
        end: end.to_string(),
        has_started: start <= today,
        days_left,
        per_day: if days_left == 0 { 0 } else { (missing / days_left as f64).ceil() as i64 },
        today: (in_day * 100.0).round() / 100.0,
        is_on_track: before + in_day >= expected,
    })
}

/// All goals with their progress, oldest first. A goal of a deleted subject is not in the list.
pub fn list(store: &Store, schedule: &Schedule, starts_on: u32) -> Vec<GoalView> {
    let tree = Tree::new(store.topics());
    let today = schedule.day_of(Utc::now());
    let week = week_start(today, starts_on);
    let mut goals: Vec<&Goal> = store.goals().values().collect();
    goals.sort_by_key(|goal| (goal.created_at, &goal.id));
    let first = goals.iter().filter_map(|goal| goal.start).min().map_or(week, |start| start.min(week));
    let study = study_since(store, &tree, schedule, first);
    let view = |goal: &Goal| -> Option<GoalView> {
        let topic = topic_of(&tree, goal).ok()?;
        let resource = goal.resource.as_deref();
        let (from, to) = match goal.period.as_str() {
            DATED => (goal.start?, goal.end?),
            WEEKLY => (week, NaiveDate::MAX),
            _ => (today, today),
        };
        let is_own = |study: &&Study| {
            (from..=to).contains(&study.day)
                && topic.as_deref().is_none_or(|id| study.topics.contains(id))
                && resource.is_none_or(|id| study.resource == Some(id))
        };
        let (mut before, mut in_day, mut after) = (0.0, 0.0, 0.0);
        for study in study.iter().filter(is_own) {
            let sum = match study.day.cmp(&today) {
                Ordering::Less => &mut before,
                Ordering::Equal => &mut in_day,
                Ordering::Greater => &mut after,
            };
            *sum += if goal.metric == MINUTES { study.minutes } else { study.exercises as f64 };
        }
        Some(GoalView {
            id: goal.id.clone(),
            metric: goal.metric.clone(),
            topic,
            resource: goal.resource.clone(),
            resource_title: resource.and_then(|id| store.resources().get(id)).map(|resource| resource.title.clone()),
            period: goal.period.clone(),
            target: goal.target,
            progress: ((before + in_day + after) * 100.0).round() / 100.0,
            dates: if goal.period == DATED { dates(goal, today, before, in_day) } else { None },
        })
    };
    goals.into_iter().filter_map(view).collect()
}

fn read_day(value: &Value) -> Result<Option<NaiveDate>> {
    if value.is_null() {
        return Ok(None);
    }
    let day = value.as_str().and_then(|text| text.parse().ok());
    day.map(Some).ok_or_else(|| Error::invalid("date"))
}

/// The number of days of a goal with a date. The user can still edit the other fields after the last day.
fn check_dates(goal: &Goal, today: NaiveDate, is_new_end: bool) -> Result<i64> {
    let days = goal.start.zip(goal.end).map(|(start, end)| (end - start).num_days() + 1);
    let is_over = is_new_end && goal.end.is_some_and(|end| end < today);
    days.filter(|days| (1..=MAX_DAYS).contains(days) && !is_over).ok_or_else(|| {
        let message = "The last day must be today or later, and not before the first day";
        Error::new("stem.goalDates", 400, message)
    })
}

/// Sets the fields of a request, and checks the whole goal.
fn save(store: &mut Store, mut goal: Goal, body: &Value, today: NaiveDate) -> Result<()> {
    let last_end = goal.end;
    if let Some(value) = body.get("metric") {
        goal.metric = input::choice(value, "metric", &GOAL_METRICS)?;
    }
    if let Some(value) = body.get("period") {
        goal.period = input::choice(value, "period", &GOAL_PERIODS)?;
    }
    if let Some(value) = body.get("topic") {
        goal.topic = if value.is_null() { None } else { topics::read(store, &json!([value]))?.into_iter().next() };
    }
    if let Some(value) = body.get("resource") {
        goal.resource = resources::read_for_goal(store, value)?;
    }
    if let Some(value) = body.get("start") {
        goal.start = read_day(value)?;
    }
    if let Some(value) = body.get("end") {
        goal.end = read_day(value)?;
    }
    let days = match goal.period.as_str() {
        DATED => check_dates(&goal, today, goal.end != last_end)?,
        period => {
            (goal.resource, goal.start, goal.end) = (None, None, None);
            if period == WEEKLY { 7 } else { 1 }
        }
    };
    if goal.resource.is_some() {
        goal.topic = None;
    }
    if let Some(value) = body.get("target") {
        goal.target = value.as_i64().unwrap_or(0);
    }
    let max = days * if goal.metric == MINUTES { MAX_MINUTES } else { MAX_EXERCISES };
    if !(1..=max).contains(&goal.target) {
        let message = format!("The target must be a whole number from 1 to {max}");
        return Err(Error::new("stem.goalTarget", 400, message).params(json!({ "max": max })));
    }
    let tree = Tree::new(store.topics());
    let place = |goal: &Goal| (goal.metric.clone(), goal.period.clone(), topic_of(&tree, goal));
    let is_twin = |other: &Goal| other.id != goal.id && place(other) == place(&goal);
    if goal.period != DATED && store.goals().values().any(is_twin) {
        return Err(Error::new("stem.goalExists", 409, "You already have a goal of this kind. Change that one."));
    }
    store.apply(vec![Change::put(goal)])
}

pub fn create(store: &mut Store, body: &Value, today: NaiveDate) -> Result<String> {
    let goal = Goal {
        id: new_id(),
        metric: input::choice(&body["metric"], "metric", &GOAL_METRICS)?,
        topic: None,
        resource: None,
        start: None,
        end: None,
        period: input::choice(&body["period"], "period", &GOAL_PERIODS)?,
        target: 0,
        created_at: Utc::now(),
        other: Default::default(),
    };
    let id = goal.id.clone();
    save(store, goal, body, today)?;
    Ok(id)
}

pub fn update(store: &mut Store, id: &str, body: &Value, today: NaiveDate) -> Result<()> {
    let goal = store.goals().get(id).cloned().ok_or_else(not_found)?;
    save(store, goal, body, today)
}

pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    store.goals().get(id).ok_or_else(not_found)?;
    store.apply(vec![Change::Delete(Kind::Goal, id.into())])
}
