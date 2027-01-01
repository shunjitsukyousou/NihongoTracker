//! How far the owner is with all goals of today together, for the icon of the app in the taskbar.
use chrono::{DateTime, Utc};
use serde_json::Value;

use crate::stem::Stem;
use crate::store::Store;
use crate::user::day_rule;
use crate::{goals, long_term_goals, study_goals};

/// The done part of each goal of today, from 0 to 1. To leave out a kind of goal, take its line away.
fn parts(store: &Store, stem: &Stem, now: DateTime<Utc>) -> Vec<f64> {
    let rule = day_rule(store);
    let amount = |value: &Value| value.as_f64().unwrap_or(0.0);
    let mut parts = Vec::new();

    let shared = stem.shared();
    let daily = goals::list(store, &shared, now);
    let is_daily = |goal: &&Value| goal["isActive"] != false && goal["cadence"] != "weekly";
    let own = daily["goals"].as_array().into_iter().flatten().filter(is_daily);
    parts.extend(own.map(|goal| amount(&daily["goalProgress"][goal["_id"].as_str().unwrap_or_default()]) / amount(&goal["target"])));

    let long = long_term_goals::list(store, &shared, now);
    let is_daily = |goal: &&Value| goal["isActive"] != false && goal["displayTimeframe"] == "daily";
    // A goal in titles can need less than one title a day, so it asks for nothing today.
    parts.extend(long["goals"].as_array().into_iter().flatten().filter(is_daily).filter_map(|goal| {
        let (done, left) = (amount(&goal["progress"]["progressToday"]), amount(&goal["progress"]["requiredPerTimeframe"]));
        (left >= 1.0).then_some(done / left)
    }));

    let both = study_goals::list(store, &stem.study(rule), now);
    let own = both.as_array().into_iter().flatten().filter(|goal| goal["period"] == "daily");
    parts.extend(own.map(|goal| amount(&goal["progress"]) / amount(&goal["target"])));

    parts.extend(stem.goals_today(rule));
    parts.into_iter().map(|part| part.clamp(0.0, 1.0)).collect()
}

/// The average of all goals of today, from 0 to 1. `None` without one.
pub fn progress(store: &Store, stem: &Stem, now: DateTime<Utc>) -> Option<f64> {
    let parts = parts(store, stem, now);
    (!parts.is_empty()).then(|| parts.iter().sum::<f64>() / parts.len() as f64)
}
