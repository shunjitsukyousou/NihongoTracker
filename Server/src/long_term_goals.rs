//! Goals with a target date. Both dates are whole days of the user.
use chrono::{DateTime, Datelike, Duration, Months, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::goals::{check_types, entries, read_language, week_start, TITLES};
use crate::log::{date_text, new_id, parse_date};
use crate::stats::number;
use crate::shared_study::Shared;
use crate::store::{Change, Kind, Store};
use crate::user::{day_rule, owner_id};

const FIELDS: [&str; 8] =
    ["type", "mediaType", "language", "totalTarget", "targetDate", "displayTimeframe", "startDate", "isActive"];

fn date(goal: &Value, field: &str) -> DateTime<Utc> {
    goal[field].as_str().and_then(parse_date).unwrap_or_default()
}

fn progress(store: &Store, shared: &Shared, goal: &Value, now: DateTime<Utc>) -> Value {
    let rule = day_rule(store);
    let today = rule.day_of(now);
    let week = week_start(store, today);
    let (start, target) = (date(goal, "startDate").date_naive(), date(goal, "targetDate").date_naive());
    let is_titles = goal["type"] == TITLES;

    let (mut total, mut in_day, mut in_week, mut in_month) = (0.0, 0.0, 0.0, 0.0);
    for (date, amount) in entries(store, shared, goal).filter(|(date, _)| *date <= now) {
        let day = rule.day_of(date);
        if day < start || day > target {
            continue;
        }
        total += amount;
        let add = |sum: &mut f64, inside: bool| *sum += if inside { amount } else { 0.0 };
        add(&mut in_day, day == today);
        add(&mut in_week, day >= week);
        add(&mut in_month, (day.year(), day.month()) >= (today.year(), today.month()));
    }

    let wanted = goal["totalTarget"].as_f64().unwrap_or(0.0);
    let remaining = (wanted - total).max(0.0);
    let days = (target - today).num_days().max(0);
    // The amount of a period comes from what was left at its start, so it does not get smaller while
    // the user studies. The target day also counts, and a started week or month is a full one.
    let left_before = |done: f64| (wanted - (total - done)).max(0.0);
    let first_day = |period: NaiveDate| period.max(start.min(today));
    let required = match goal["displayTimeframe"].as_str() {
        _ if target < today => 0.0,
        Some("weekly") => {
            let weeks = ((target - first_day(week)).num_days() + 7) / 7;
            left_before(in_week) / weeks as f64
        }
        Some("monthly") => {
            let first = first_day(today.with_day(1).unwrap_or(today));
            let months = (1..).find(|months| first + Months::new(*months) > target).unwrap_or(1);
            left_before(in_month) / f64::from(months)
        }
        _ => left_before(in_day) / (days + 1) as f64,
    };
    // Less than one title stays a part of one. A rounded one would ask for a title each day.
    let required = if is_titles && required < 1.0 { required } else { required.ceil() };

    // The pace is linear, from the start of the first day to the end of the target day.
    let clock = (now - Duration::hours(rule.start_hour)).with_timezone(&rule.tz).naive_local();
    let begin = start.and_time(chrono::NaiveTime::MIN);
    let length = ((target - start).num_days() + 1) as f64 * 86400.0;
    let expected = wanted * ((clock - begin).num_seconds() as f64 / length).clamp(0.0, 1.0);
    // Titles come one by one, so the pace waits until the next one is due.
    let expected = if is_titles { expected.floor() } else { expected };

    json!({
        "goalId": goal["_id"],
        "totalProgress": number(total),
        "requiredPerTimeframe": number(required),
        "remainingDays": days,
        "remainingTarget": number(remaining),
        "isOnTrack": remaining <= 0.0 || total >= expected,
        "progressToday": number(in_day),
        "progressThisWeek": number(in_week),
        "progressThisMonth": number(in_month),
    })
}

fn with_progress(store: &Store, shared: &Shared, goal: &Value, now: DateTime<Utc>) -> Value {
    let mut goal = goal.clone();
    goal["progress"] = progress(store, shared, &goal, now);
    goal
}

pub fn list(store: &Store, shared: &Shared, now: DateTime<Utc>) -> Value {
    let mut goals: Vec<&Value> = store.documents(Kind::LongTermGoal).collect();
    goals.sort_by(|a, b| b["createdAt"].as_str().cmp(&a["createdAt"].as_str()));
    let goals: Vec<Value> = goals.into_iter().map(|goal| with_progress(store, shared, goal, now)).collect();
    json!({ "goals": goals })
}

/// Applies the fields of a request to a goal and checks the result.
fn edit(mut goal: Value, body: &Value, today: NaiveDate, now: DateTime<Utc>) -> Result<Value> {
    for field in FIELDS {
        let can_be_null = field == "mediaType" || field == "language";
        if let Some(value) = body.get(field).filter(|value| can_be_null || !value.is_null()) {
            goal[field] = value.clone();
        }
    }
    let empty = |field: &str| goal[field].is_null() || goal[field] == "";
    if ["type", "totalTarget", "targetDate", "startDate"].into_iter().any(empty) {
        let message = "Type, totalTarget, targetDate, and startDate are required";
        return Err(ApiError::new("goal.longTermFieldsRequired", 400, message));
    }
    if goal["totalTarget"].as_f64().is_none_or(|target| target < 1.0) {
        return Err(ApiError::new("goal.totalTargetPositive", 400, "Total target must be greater than 0"));
    }
    check_types(&goal)?;
    goal["language"] = read_language(&goal["language"])?;
    if !goal["displayTimeframe"].as_str().is_some_and(|name| ["daily", "weekly", "monthly"].contains(&name)) {
        return Err(ApiError::new("goal.invalidTimeframe", 400, "Invalid display timeframe"));
    }
    if !goal["isActive"].is_boolean() {
        return Err(ApiError::invalid("Validation Error: isActive"));
    }
    let read = |field: &str| {
        let date = goal[field].as_str().and_then(parse_date);
        date.ok_or_else(|| ApiError::invalid(format!("Validation Error: {field}")))
    };
    let (start, target) = (read("startDate")?, read("targetDate")?);
    // The user can still edit the other fields of a goal after its target date.
    if body.get("targetDate").is_some() && target.date_naive() < today {
        return Err(ApiError::new("goal.targetInFuture", 400, "Target date must be today or later"));
    }
    if start.date_naive() > target.date_naive() {
        return Err(ApiError::new("goal.startBeforeTarget", 400, "Start date must be on or before target date"));
    }
    goal["startDate"] = json!(date_text(&start));
    goal["targetDate"] = json!(date_text(&target));
    goal["updatedAt"] = json!(date_text(&now));
    Ok(goal)
}

fn save(store: &mut Store, shared: &Shared, id: &str, goal: Value, body: &Value) -> Result<Value> {
    let now = Utc::now();
    let goal = edit(goal, body, day_rule(store).day_of(now), now)?;
    store.apply(vec![Change::Put(Kind::LongTermGoal, id.into(), goal.clone())])?;
    Ok(with_progress(store, shared, &goal, now))
}

pub fn create(store: &mut Store, shared: &Shared, body: &Value) -> Result<Value> {
    let id = new_id();
    let goal = json!({
        "_id": id, "user": owner_id(store), "mediaType": null, "displayTimeframe": "daily", "isActive": true,
        "createdAt": date_text(&Utc::now()),
    });
    save(store, shared, &id, goal, body)
}

fn find(store: &Store, id: &str) -> Result<Value> {
    let goal = store.document(Kind::LongTermGoal, id).cloned();
    goal.ok_or_else(|| ApiError::new("goal.notFound", 404, "Goal not found"))
}

pub fn update(store: &mut Store, shared: &Shared, id: &str, body: &Value) -> Result<Value> {
    let goal = find(store, id)?;
    save(store, shared, id, goal, body)
}

pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    find(store, id)?;
    store.apply(vec![Change::Delete(Kind::LongTermGoal, id.into())])
}
