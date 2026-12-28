//! The progress of all goals of today together.
use crate::common::{add, app_with, call};
use chrono::{Days, Utc};
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use serde_json::json;

fn close_to(progress: Option<f64>, want: f64) -> bool {
    progress.is_some_and(|progress| (progress - want).abs() < 0.001)
}

#[tokio::test]
async fn joins_the_goals_of_both_sides() {
    let state = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
    let app = router(state.clone(), None);
    assert_eq!(state.progress_today(), None, "there is no goal");
    for goal in [
        json!({ "type": "time", "target": 60, "cadence": "daily" }),
        json!({ "type": "chars", "target": 1000, "cadence": "weekly" }),
        json!({ "type": "chars", "target": 1000, "cadence": "daily", "isActive": false }),
    ] {
        assert_eq!(call(&app, "POST", "/goals/daily", goal).await.0, 201);
    }
    assert!(close_to(state.progress_today(), 0.0), "the weekly goal and the stopped goal do not count");
    add(&app, json!({ "type": "audio", "time": 90, "description": "radio" })).await;
    assert!(close_to(state.progress_today(), 1.0), "a goal counts at most once");

    call(&app, "POST", "/study/goals", json!({ "period": "daily", "target": 180 })).await;
    assert!(close_to(state.progress_today(), 0.75));
    let (start, end) = (Utc::now().to_rfc3339(), (Utc::now() + Days::new(9)).to_rfc3339());
    let long = json!({ "type": "chars", "totalTarget": 10000, "startDate": start, "targetDate": end, "displayTimeframe": "daily" });
    let (status, answer) = call(&app, "POST", "/goals/long-term", long).await;
    assert_eq!(status, 201, "{answer}");
    assert!(close_to(state.progress_today(), 0.5));
}

#[cfg(feature = "stem")]
#[tokio::test]
async fn counts_the_stem_goals() {
    let state = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
    let app = router(state.clone(), None);
    let topics = crate::common::get(&app, "/stem/topics").await;
    let math = topics.as_array().unwrap().iter().find(|topic| topic["name"] == "Math").unwrap()["_id"].clone();
    let (start, end) = (Utc::now().date_naive(), Utc::now().date_naive() + Days::new(9));
    for goal in [
        json!({ "metric": "minutes", "period": "daily", "target": 60 }),
        json!({ "metric": "exercises", "period": "weekly", "target": 10 }),
        json!({ "metric": "minutes", "period": "dated", "target": 300, "start": start.to_string(), "end": end.to_string() }),
    ] {
        assert_eq!(call(&app, "POST", "/stem/goals", goal).await.0, 201);
    }
    call(&app, "POST", "/stem/logs", json!({ "topics": [math], "minutes": 30 })).await;
    assert!(close_to(state.progress_today(), 0.75), "30 of 60 minutes, and 30 of 30 minutes");
}
