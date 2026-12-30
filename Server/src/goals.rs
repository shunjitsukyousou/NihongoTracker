use chrono::{DateTime, Datelike, Days, NaiveDate, Utc};
use serde_json::{json, Map, Value};

use crate::error::{ApiError, Result};
use crate::languages;
use crate::log::{date_text, new_id, positive, Log, LOG_TYPES};
use crate::stats::{has_episode_time, number};
use crate::status::{finished_titles, titles_in, LISTED};
use crate::store::{Change, Kind, Store};
use crate::user::{day_rule, owner, owner_id};
use crate::xp::EPISODE_MINUTES;

/// The amounts of a log that a goal can count.
const METRICS: [&str; 4] = ["time", "chars", "episodes", "pages"];
/// A goal of this type counts finished titles, not the amounts of logs.
pub const TITLES: &str = "titles";

/// The amounts of a log in the order of `METRICS`. An anime or TV show log without time uses the
/// episode length of its title.
fn amounts(store: &Store, log: &Log) -> [f64; 4] {
    let time = match positive(log.time) {
        Some(time) => time,
        None if has_episode_time(log) => {
            let media = log.media_id.as_deref().and_then(|id| store.media(id, &log.kind));
            let length = media.and_then(|media| positive(media["episodeDuration"].as_f64()));
            log.episodes.unwrap_or(0.0) * length.unwrap_or(EPISODE_MINUTES)
        }
        None => 0.0,
    };
    [time, log.chars.unwrap_or(0.0), log.episodes.unwrap_or(0.0), log.pages.unwrap_or(0.0)]
}

/// Whether a log counts for a goal. A goal without a media type or a language counts all.
fn counts(goal: &Value, log: &Log) -> bool {
    goal["mediaType"].as_str().is_none_or(|kind| kind == log.kind)
        && goal["language"].as_str().is_none_or(|language| language == languages::of_log(log))
}

/// The amounts of all logs of a period. A log without a known date is in no period.
fn totals(store: &Store, from: DateTime<Utc>, to: DateTime<Utc>) -> [f64; 4] {
    let mut sums = [0.0; 4];
    for log in store.logs().filter(|log| !log.unknown_date && log.date >= from && log.date < to) {
        for (sum, amount) in sums.iter_mut().zip(amounts(store, log)) {
            *sum += amount;
        }
    }
    sums
}

/// The place of the goal in `METRICS`. `None` means that it counts titles.
fn metric(goal: &Value) -> Option<usize> {
    METRICS.iter().position(|name| goal["type"] == *name)
}

/// The dates of the finished titles that a goal counts. A repeat counts again when the owner
/// finishes it, as in Wrapped. The logs of a title give its languages.
fn finishes<'a>(store: &'a Store, goal: &'a Value) -> impl Iterator<Item = DateTime<Utc>> + 'a {
    let titles = goal["language"].as_str().map(|language| titles_in(store, language));
    finished_titles(store)
        .filter(move |title| {
            goal["mediaType"].as_str().is_none_or(|kind| kind == title.kind)
                && titles.as_ref().is_none_or(|titles| titles.contains(&(title.kind, title.id)))
        })
        .flat_map(|title| title.dates)
}

/// Each amount that a goal counts, with its date. An amount without a known date counts for no goal.
pub fn entries<'a>(store: &'a Store, goal: &'a Value) -> Box<dyn Iterator<Item = (DateTime<Utc>, f64)> + 'a> {
    match metric(goal) {
        Some(metric) => {
            let logs = store.logs().filter(|log| !log.unknown_date && counts(goal, log));
            Box::new(logs.map(move |log| (log.date, amounts(store, log)[metric])))
        }
        None => Box::new(finishes(store, goal).map(|date| (date, 1.0))),
    }
}

/// The day that starts a week: 0 for Sunday, 1 for Monday.
pub fn week_starts_on(store: &Store) -> u32 {
    let day = owner(store)["settings"]["weekStartsOn"].as_u64().unwrap_or(1);
    u32::try_from(day).unwrap_or(1)
}

/// The first day of the week, with the start of the week from the settings.
pub fn week_start(store: &Store, today: NaiveDate) -> NaiveDate {
    let first = week_starts_on(store);
    let since = (i64::from(today.weekday().num_days_from_sunday()) - i64::from(first)).rem_euclid(7) as u64;
    today - Days::new(since)
}

/// Reads the language of a goal. Null means all languages.
pub fn read_language(value: &Value) -> Result<Value> {
    if value.is_null() {
        return Ok(Value::Null);
    }
    let code = value.as_str().and_then(languages::parse);
    code.map(Value::from).ok_or_else(|| ApiError::invalid("Validation Error: language"))
}

/// Checks what a goal counts and its media type. The owner cannot finish a podcast or a YouTube
/// channel, so a goal in titles cannot count them.
pub fn check_types(goal: &Value) -> Result<()> {
    let is_titles = goal["type"] == TITLES;
    if !is_titles && metric(goal).is_none() {
        return Err(ApiError::new("goal.invalidType", 400, "Invalid goal type"));
    }
    let is_counted = |kind: &str| match is_titles {
        true => kind != "video" && LISTED.contains(&kind),
        false => kind != "other" && LOG_TYPES.contains(&kind),
    };
    let media_type = &goal["mediaType"];
    if !media_type.is_null() && !media_type.as_str().is_some_and(is_counted) {
        return Err(ApiError::new("goal.invalidType", 400, "Invalid media type"));
    }
    Ok(())
}

pub fn list(store: &Store, now: DateTime<Utc>) -> Value {
    let rule = day_rule(store);
    let today = rule.day_of(now);
    let monday = week_start(store, today);
    let window = |from: NaiveDate, days| (rule.start_of(from), rule.start_of(from + Days::new(days)));
    let periods = [(today, window(today, 1)), (monday, window(monday, 7))];

    let mut goals: Vec<&Value> = store.documents(Kind::DailyGoal).collect();
    goals.sort_by(|a, b| b["createdAt"].as_str().cmp(&a["createdAt"].as_str()));
    let mut reports = periods.map(|(day, (from, to))| {
        let sums = totals(store, from, to);
        let mut report = json!({ "date": day.to_string() });
        for (name, sum) in METRICS.iter().zip(sums) {
            report[*name] = number(sum);
        }
        report["completed"] = json!({ "time": false, "chars": false, "episodes": false, "pages": false });
        report
    });
    let mut goal_progress = Map::new();
    for goal in goals.iter().filter(|goal| goal["isActive"] != false) {
        let period = usize::from(goal["cadence"] == "weekly");
        let (_, (from, to)) = periods[period];
        let inside = entries(store, goal).filter(|(date, _)| *date >= from && *date < to);
        let sum: f64 = inside.map(|(_, amount)| amount).sum();
        goal_progress.insert(goal["_id"].as_str().unwrap_or_default().into(), number(sum));
        // The totals of the day and the week count all logs, so only such a goal completes them.
        let counts_all = goal["mediaType"].is_null() && goal["language"].is_null();
        if let Some(metric) = metric(goal).filter(|_| counts_all) {
            reports[period]["completed"][METRICS[metric]] =
                json!(sum >= goal["target"].as_f64().unwrap_or(f64::MAX));
        }
    }
    let [today, week] = reports;
    json!({ "goals": goals, "todayProgress": today, "weeklyProgress": week, "goalProgress": goal_progress })
}

/// Applies the fields of a request to a goal and checks the result.
fn edit(store: &Store, mut goal: Value, body: &Value) -> Result<Value> {
    for field in ["type", "mediaType", "language", "cadence", "target", "isActive"] {
        if let Some(value) = body.get(field) {
            goal[field] = value.clone();
        }
    }
    goal["language"] = read_language(&goal["language"])?;
    let Some(kind) = goal["type"].as_str().filter(|kind| !kind.is_empty()) else {
        return Err(ApiError::new("goal.typeAndTargetRequired", 400, "Type and target are required"));
    };
    check_types(&goal)?;
    match goal["target"].as_f64() {
        None => return Err(ApiError::new("goal.typeAndTargetRequired", 400, "Type and target are required")),
        Some(target) if target < 1.0 => {
            return Err(ApiError::new("goal.targetPositive", 400, "Target must be greater than 0"))
        }
        _ => {}
    }
    if goal["cadence"] != "daily" && goal["cadence"] != "weekly" {
        return Err(ApiError::new("goal.invalidTimeframe", 400, "Invalid goal cadence"));
    }
    if !goal["isActive"].is_boolean() {
        return Err(ApiError::invalid("Validation Error: isActive"));
    }
    let same = |other: &&Value| {
        other["_id"] != goal["_id"]
            && other["isActive"] == true
            && ["type", "mediaType", "language", "cadence"].iter().all(|field| other[*field] == goal[*field])
    };
    if goal["isActive"] == true && store.documents(Kind::DailyGoal).any(|other| same(&other)) {
        return Err(ApiError::new(
            "goal.alreadyActive",
            400,
            format!("You already have an active {kind} goal. Please deactivate it first."),
        )
        .params(json!({ "type": kind })));
    }
    goal["updatedAt"] = json!(date_text(&Utc::now()));
    Ok(goal)
}

pub fn create(store: &mut Store, body: &Value) -> Result<Value> {
    let id = new_id();
    let goal = json!({
        "_id": id, "user": owner_id(store), "mediaType": null, "cadence": "daily", "isActive": true,
        "createdAt": date_text(&Utc::now()),
    });
    let goal = edit(store, goal, body)?;
    store.apply(vec![Change::Put(Kind::DailyGoal, id, goal.clone())])?;
    Ok(goal)
}

fn find(store: &Store, id: &str) -> Result<Value> {
    let goal = store.document(Kind::DailyGoal, id).cloned();
    goal.ok_or_else(|| ApiError::new("goal.notFound", 404, "Goal not found"))
}

pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<Value> {
    let goal = edit(store, find(store, id)?, body)?;
    store.apply(vec![Change::Put(Kind::DailyGoal, id.into(), goal.clone())])?;
    Ok(goal)
}

pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    find(store, id)?;
    store.apply(vec![Change::Delete(Kind::DailyGoal, id.into())])
}
