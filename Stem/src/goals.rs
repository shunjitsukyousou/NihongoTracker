//! Goals: the minutes or the exercises that the user wants to reach each day or each week.
//!
//! An exercise counts with each try, also a repeated one and a review, as in the numbers of today.
use std::collections::HashSet;

use chrono::{Datelike, Days, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::error::{Error, Result};
use crate::exercises;
use crate::input;
use crate::logs;
use crate::model::{new_id, Goal};
use crate::reviews::Schedule;
use crate::store::{Change, Kind, Store};
use crate::topics::{self, Tree};
use crate::views::{GoalView, GOAL_METRICS, GOAL_PERIODS};

const MINUTES: &str = GOAL_METRICS[0];
const WEEKLY: &str = GOAL_PERIODS[1];
/// The highest target of one day: all its minutes, or this number of exercises.
const MAX_MINUTES: i64 = 24 * 60;
const MAX_EXERCISES: i64 = 1000;

fn not_found() -> Error {
    Error::new("stem.goalNotFound", 404, "Goal not found")
}

/// One day of study, as a goal counts it.
struct Study<'a> {
    day: NaiveDate,
    topics: HashSet<&'a str>,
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
            minutes: log.minutes.unwrap_or(0.0),
            exercises: 0,
        })
        .collect();
    for tried in &tried {
        let topics: HashSet<&str> = tree.with_above(&tried.exercise.topics).into_iter().collect();
        for attempt in &tried.attempts {
            let day = schedule.day_of(attempt.date);
            if day < first {
                continue;
            }
            // The time of a log is on the log. A review has only its own time.
            let seconds = attempt.seconds.filter(|_| attempt.log_id.is_none()).unwrap_or(0);
            found.push(Study { day, topics: topics.clone(), minutes: seconds as f64 / 60.0, exercises: 1 });
        }
    }
    found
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

/// All goals with their progress, oldest first. A goal of a deleted subject is not in the list.
pub fn list(store: &Store, schedule: &Schedule, starts_on: u32) -> Vec<GoalView> {
    let tree = Tree::new(store.topics());
    let today = schedule.day_of(Utc::now());
    let week = week_start(today, starts_on);
    let study = study_since(store, &tree, schedule, week);
    let mut goals: Vec<&Goal> = store.goals().values().collect();
    goals.sort_by_key(|goal| (goal.created_at, &goal.id));
    let view = |goal: &Goal| -> Option<GoalView> {
        let topic = topic_of(&tree, goal).ok()?;
        let first = if goal.period == WEEKLY { week } else { today };
        let own = study.iter().filter(|study| study.day >= first && (goal.period == WEEKLY || study.day == today));
        let own = own.filter(|study| topic.as_deref().is_none_or(|id| study.topics.contains(id)));
        let sum: f64 = own.map(|study| if goal.metric == MINUTES { study.minutes } else { study.exercises as f64 }).sum();
        Some(GoalView {
            id: goal.id.clone(),
            metric: goal.metric.clone(),
            topic,
            period: goal.period.clone(),
            target: goal.target,
            progress: (sum * 100.0).round() / 100.0,
        })
    };
    goals.into_iter().filter_map(view).collect()
}

/// Sets the fields of a request, and checks the whole goal.
fn save(store: &mut Store, mut goal: Goal, body: &Value) -> Result<()> {
    if let Some(value) = body.get("metric") {
        goal.metric = input::choice(value, "metric", &GOAL_METRICS)?;
    }
    if let Some(value) = body.get("period") {
        goal.period = input::choice(value, "period", &GOAL_PERIODS)?;
    }
    if let Some(value) = body.get("topic") {
        goal.topic = if value.is_null() { None } else { topics::read(store, &json!([value]))?.into_iter().next() };
    }
    if let Some(value) = body.get("target") {
        goal.target = value.as_i64().unwrap_or(0);
    }
    let days = if goal.period == WEEKLY { 7 } else { 1 };
    let max = days * if goal.metric == MINUTES { MAX_MINUTES } else { MAX_EXERCISES };
    if !(1..=max).contains(&goal.target) {
        let message = format!("The target must be a whole number from 1 to {max}");
        return Err(Error::new("stem.goalTarget", 400, message).params(json!({ "max": max })));
    }
    let tree = Tree::new(store.topics());
    let place = |goal: &Goal| (goal.metric.clone(), goal.period.clone(), topic_of(&tree, goal));
    if store.goals().values().any(|other| other.id != goal.id && place(other) == place(&goal)) {
        return Err(Error::new("stem.goalExists", 409, "You already have a goal of this kind. Change that one."));
    }
    store.apply(vec![Change::put(goal)])
}

pub fn create(store: &mut Store, body: &Value) -> Result<String> {
    let goal = Goal {
        id: new_id(),
        metric: input::choice(&body["metric"], "metric", &GOAL_METRICS)?,
        topic: None,
        period: input::choice(&body["period"], "period", &GOAL_PERIODS)?,
        target: 0,
        created_at: Utc::now(),
        other: Default::default(),
    };
    let id = goal.id.clone();
    save(store, goal, body)?;
    Ok(id)
}

pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<()> {
    let goal = store.goals().get(id).cloned().ok_or_else(not_found)?;
    save(store, goal, body)
}

pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    store.goals().get(id).ok_or_else(not_found)?;
    store.apply(vec![Change::Delete(Kind::Goal, id.into())])
}
