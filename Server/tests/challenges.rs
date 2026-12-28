//! The small goals of this week, from the four weeks before it.
use crate::common::{add, call, get, new_server};
use axum::Router;
use chrono::{Datelike, Days, NaiveDate, Utc};
use serde_json::{json, Value};

/// Noon of a day in a week before this one. Weeks start on Monday.
fn day(weeks_ago: u64, weekday: u64) -> String {
    let today = Utc::now().date_naive();
    let monday = today - Days::new(u64::from(today.weekday().num_days_from_monday()));
    let day: NaiveDate = monday - Days::new(7 * weeks_ago) + Days::new(weekday);
    format!("{day}T12:00:00.000Z")
}

async fn listen(app: &Router, date: String, time: i64, language: &str) {
    add(app, json!({ "type": "audio", "time": time, "description": "radio", "date": date, "language": language })).await;
}

async fn challenges(app: &Router) -> Vec<Value> {
    get(app, "/study/challenges").await["challenges"].as_array().unwrap().clone()
}

fn find<'a>(all: &'a [Value], id: &str) -> &'a Value {
    all.iter().find(|challenge| challenge["id"] == id).unwrap_or_else(|| panic!("{id} is missing: {all:?}"))
}

#[tokio::test]
async fn makes_small_steps_from_the_usual_week() {
    let app = new_server();
    assert!(challenges(&app).await.is_empty(), "nothing is usual yet");
    listen(&app, day(1, 0), 120, "ja").await;
    assert!(challenges(&app).await.is_empty(), "one week is no habit");

    for weeks_ago in 2..=4 {
        listen(&app, day(weeks_ago, 0), 120, "ja").await;
        listen(&app, day(weeks_ago, 1), 40, "zh").await;
    }
    // The week before these four does not count.
    listen(&app, day(5, 0), 6000, "ja").await;
    listen(&app, Utc::now().to_rfc3339(), 25, "zh").await;
    let all = challenges(&app).await;
    assert_eq!(all.len(), 3, "listening, the days, and the smaller language");
    let listening = find(&all, "listening");
    assert_eq!((&listening["usual"], &listening["target"], &listening["progress"]), (&json!(150), &json!(180), &json!(25)));
    let days = find(&all, "days");
    assert_eq!((&days["usual"], &days["target"], &days["progress"]), (&json!(1.8), &json!(2), &json!(1)));
    let chinese = find(&all, "language:zh");
    assert_eq!((&chinese["usual"], &chinese["target"], &chinese["progress"]), (&json!(30), &json!(45), &json!(25)));
    assert_eq!(all, challenges(&app).await, "the same logs give the same challenges");
}

#[tokio::test]
async fn has_no_challenge_above_all_days_of_the_week() {
    let app = new_server();
    for weeks_ago in 1..=4 {
        for weekday in 0..7 {
            listen(&app, day(weeks_ago, weekday), 10, "ja").await;
        }
    }
    let ids: Vec<Value> = challenges(&app).await.iter().map(|challenge| challenge["id"].clone()).collect();
    assert_eq!(ids, ["listening"]);
}

#[tokio::test]
async fn refuses_a_challenge_for_this_week() {
    let app = new_server();
    for weeks_ago in 1..=2 {
        listen(&app, day(weeks_ago, 0), 60, "ja").await;
    }
    for (is_refused, want) in [(true, true), (true, true), (false, false)] {
        let (status, answer) = call(&app, "PUT", "/study/challenges", json!({ "id": "listening", "isRefused": is_refused })).await;
        assert_eq!(status, 200);
        assert_eq!(find(answer["challenges"].as_array().unwrap(), "listening")["isRefused"], want);
    }
    assert_eq!(call(&app, "PUT", "/study/challenges", json!({ "id": "listening" })).await.0, 400);
}
