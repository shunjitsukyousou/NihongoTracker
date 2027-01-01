//! The plan until the exam of the quizzes, in three parts: new quizzes, then reviews, then mock exams. The
//! part follows from the day, so nothing stores it. Only the page knows the quizzes of the app, so it
//! counts what is left.
use chrono::{DateTime, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::goals::week_start;
use crate::quizzes::{read_moment, MOCK};
use crate::settings;
use crate::store::{Kind, Store};
use crate::user::{day_rule, owner};

const SETTING: &str = "quizPlan";
/// The last day of each part. The last part ends with the exam.
const DAYS: [&str; 3] = ["newUntil", "reviewUntil", "examOn"];
/// The mock exams of each week in the last two parts.
const MOCKS: [&str; 2] = ["reviewMocks", "examMocks"];
const MAX_MOCKS: u64 = 14;

/// The plan or null, the first day of this week, and the day of each mock exam, the newest first.
pub fn view(store: &Store, now: DateTime<Utc>) -> Value {
    let rule = day_rule(store);
    let mocks = store.documents(Kind::QuizReport).filter(|report| report["kind"] == MOCK);
    let mut mocks: Vec<(DateTime<Utc>, &Value)> = mocks.filter_map(|report| Some((read_moment(&report["endedAt"])?, report))).collect();
    mocks.sort_by_key(|(ended, report)| (std::cmp::Reverse(*ended), report["_id"].as_str()));
    let mocks: Vec<Value> =
        mocks.into_iter().map(|(ended, report)| json!({ "channel": report["channel"], "day": rule.day_of(ended).to_string() })).collect();
    json!({
        "plan": owner(store)["settings"][SETTING], "weekStart": week_start(store, rule.day_of(now)).to_string(), "mocks": mocks,
    })
}

/// The day before the last part of the plan and the day of the exam, or none without a plan.
pub fn last_part(store: &Store) -> Option<(NaiveDate, NaiveDate)> {
    let plan = &owner(store)["settings"][SETTING];
    let day = |field: &str| plan[field].as_str()?.parse().ok();
    Some((day("reviewUntil")?, day("examOn")?))
}

/// Saves the plan. A null plan removes it.
pub fn save(store: &mut Store, body: &Value) -> Result<()> {
    let plan = &body["plan"];
    if plan.is_null() {
        return settings::set(store, SETTING, Value::Null);
    }
    let invalid = |field: &str| ApiError::invalid(format!("Validation Error: {field}"));
    let mut saved = json!({});
    let mut before: Option<NaiveDate> = None;
    for field in DAYS {
        let day = plan[field].as_str().and_then(|day| day.parse::<NaiveDate>().ok()).ok_or_else(|| invalid(field))?;
        if before.is_some_and(|before| day <= before) {
            return Err(invalid(field));
        }
        before = Some(day);
        saved[field] = json!(day.to_string());
    }
    for field in MOCKS {
        saved[field] = json!(plan[field].as_u64().filter(|mocks| *mocks <= MAX_MOCKS).ok_or_else(|| invalid(field))?);
    }
    settings::set(store, SETTING, saved)
}
