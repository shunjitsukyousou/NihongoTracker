//! Goals for the time of both sides together, each day or each week.
use chrono::{DateTime, Days, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::goals::week_start;
use crate::log::{date_text, new_id};
use crate::stats::{minutes, number};
use crate::stem::Study;
use crate::store::{Change, Kind, Store};
use crate::user::day_rule;

const DAY_MINUTES: i64 = 24 * 60;

/// All goals with the time of each side, the daily one first. The time is the same as in `study.rs`.
pub fn list(store: &Store, stem: &Study, now: DateTime<Utc>) -> Value {
    let rule = day_rule(store);
    let today = rule.day_of(now);
    let week = week_start(store, today);
    let periods = [(today, today), (week, week + Days::new(6))].map(|(first, last)| {
        let (from, to) = (rule.start_of(first), rule.start_of(last + Days::new(1)));
        let logs = store.logs().filter(|log| !log.unknown_date && log.date >= from && log.date < to);
        let languages: f64 = logs.map(minutes).sum();
        let stem: f64 = stem.range(first..=last).map(|(_, day)| day.minutes).sum();
        (languages, stem)
    });
    let rounded = |minutes: f64| number((minutes * 100.0).round() / 100.0);
    let mut goals: Vec<&Value> = store.documents(Kind::StudyGoal).collect();
    goals.sort_by_key(|goal| (goal["period"].as_str(), goal["createdAt"].as_str()));
    let view = |goal: &Value| {
        let (languages, stem) = periods[usize::from(goal["period"] == "weekly")];
        json!({
            "_id": goal["_id"], "period": goal["period"], "target": goal["target"],
            "languages": rounded(languages), "stem": rounded(stem), "progress": rounded(languages + stem),
        })
    };
    goals.into_iter().map(view).collect()
}

/// Applies the fields of a request to a goal, checks the result, and saves it.
fn save(store: &mut Store, mut goal: Value, body: &Value) -> Result<()> {
    for field in ["period", "target"] {
        if let Some(value) = body.get(field) {
            goal[field] = value.clone();
        }
    }
    let max = match goal["period"].as_str() {
        Some("daily") => DAY_MINUTES,
        Some("weekly") => 7 * DAY_MINUTES,
        _ => return Err(ApiError::new("goal.invalidTimeframe", 400, "Invalid goal period")),
    };
    if !goal["target"].as_i64().is_some_and(|target| (1..=max).contains(&target)) {
        let message = format!("The target must be a whole number from 1 to {max}");
        return Err(ApiError::new("goal.studyTarget", 400, message).params(json!({ "max": max })));
    }
    let is_twin = |other: &Value| other["_id"] != goal["_id"] && other["period"] == goal["period"];
    if store.documents(Kind::StudyGoal).any(is_twin) {
        return Err(ApiError::new("goal.studyExists", 409, "You already have a combined goal for this period"));
    }
    goal["updatedAt"] = json!(date_text(&Utc::now()));
    let id = goal["_id"].as_str().unwrap_or_default().to_string();
    store.apply(vec![Change::Put(Kind::StudyGoal, id, goal)])
}

fn find(store: &Store, id: &str) -> Result<Value> {
    let goal = store.document(Kind::StudyGoal, id).cloned();
    goal.ok_or_else(|| ApiError::new("goal.notFound", 404, "Goal not found"))
}

pub fn create(store: &mut Store, body: &Value) -> Result<()> {
    save(store, json!({ "_id": new_id(), "createdAt": date_text(&Utc::now()) }), body)
}

pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<()> {
    let goal = find(store, id)?;
    save(store, goal, body)
}

pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    find(store, id)?;
    store.apply(vec![Change::Delete(Kind::StudyGoal, id.into())])
}
