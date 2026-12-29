//! The personal records, and what the app celebrates.
use crate::common::{add, call, get, new_server};
use axum::Router;
use chrono::{DateTime, Days, Utc};
use serde_json::{json, Value};

/// Noon of a day before today.
fn noon(days_ago: u64) -> DateTime<Utc> {
    (Utc::now().date_naive() - Days::new(days_ago)).and_hms_opt(12, 0, 0).unwrap().and_utc()
}

async fn read(app: &Router, days_ago: u64, minutes: i64, chars: i64) -> Value {
    let log = json!({ "type": "reading", "time": minutes, "chars": chars, "description": "text", "date": noon(days_ago) });
    add(app, log).await
}

async fn check(app: &Router) -> Vec<Value> {
    let (status, found) = call(app, "POST", "/study/rewards", json!({})).await;
    assert_eq!(status, 200, "{found}");
    found.as_array().unwrap().clone()
}

/// The names of the records in an answer.
fn names(found: &[Value]) -> Vec<&str> {
    found.iter().filter(|reward| reward["kind"] == "record").map(|reward| reward["record"].as_str().unwrap()).collect()
}

/// 40 days with 30 minutes each, from 10 days ago.
async fn some_weeks(app: &Router) {
    for days_ago in 10..50 {
        read(app, days_ago, 30, 5000).await;
    }
}

#[tokio::test]
async fn celebrates_a_record_once() {
    let app = new_server();
    some_weeks(&app).await;
    assert!(check(&app).await.is_empty(), "the values of before the first check are no news");

    read(&app, 1, 20, 4000).await;
    let found = check(&app).await;
    assert_eq!(names(&found), ["speed"]);
    assert_eq!((&found[0]["now"]["charsPerHour"], &found[0]["before"]["charsPerHour"]), (&json!(12000), &json!(10000)));
    assert_eq!(found[0]["language"], "ja");
    assert!(check(&app).await.is_empty());

    let long = read(&app, 1, 200, 20000).await;
    let found = check(&app).await;
    assert!(names(&found).contains(&"day"), "{found:?}");
    let day = found.iter().find(|reward| reward["record"] == "day").unwrap();
    assert_eq!((&day["now"]["minutes"], &day["before"]["minutes"]), (&json!(220.0), &json!(30.0)));
    read(&app, 1, 60, 6000).await;
    assert!(!names(&check(&app).await).contains(&"day"), "more time on the same day is the same record");

    // After a delete, an equal day is a record again.
    let id = long["_id"].as_str().unwrap();
    assert_eq!(call(&app, "DELETE", &format!("/logs/{id}"), json!({})).await.0, 204);
    assert!(check(&app).await.is_empty());
    read(&app, 0, 100, 10000).await;
    assert!(names(&check(&app).await).contains(&"day"));
}

#[tokio::test]
async fn ignores_old_days_and_first_logs() {
    let app = new_server();
    check(&app).await;
    for days_ago in (0..5).rev() {
        read(&app, days_ago, 100 - 10 * days_ago as i64, 9000).await;
        assert!(names(&check(&app).await).is_empty(), "the first days are no records");
    }
    let app = new_server();
    some_weeks(&app).await;
    check(&app).await;
    read(&app, 60, 300, 90000).await;
    assert!(check(&app).await.is_empty(), "a late log of an old day");
    let records = get(&app, "/study/records").await;
    assert_eq!(records["languages"]["day"]["minutes"], 300, "the record itself counts it");
}

#[tokio::test]
async fn shows_the_records_of_each_side() {
    let app = new_server();
    let empty = get(&app, "/study/records").await;
    assert_eq!(empty["both"], json!({ "day": null, "week": null }));
    read(&app, 3, 30, 5000).await;
    read(&app, 2, 5, 5000).await;
    read(&app, 2, 30, 6000).await;
    read(&app, 1, 1, 60000).await;
    let records = get(&app, "/study/records").await;
    let speed = &records["byLanguage"]["ja"]["speed"];
    assert_eq!((&speed["charsPerHour"], &speed["before"]["charsPerHour"]), (&json!(12000), &json!(10000)), "short and odd sessions do not count");
    assert_eq!(records["languages"]["day"]["minutes"], 35);
    assert_eq!(records["stem"], json!({ "day": null, "week": null }));
}

#[tokio::test]
async fn a_record_names_the_one_that_it_beat() {
    let app = new_server();
    for (days_ago, minutes) in [(50, 120), (30, 300), (10, 280)] {
        read(&app, days_ago, minutes, minutes * 100).await;
    }
    let records = get(&app, "/study/records").await;
    let day = &records["languages"]["day"];
    assert_eq!((&day["minutes"], &day["before"]["minutes"]), (&json!(300), &json!(120)), "not the later day with 280");
}

/// The IDs and the amounts of the milestones in an answer.
fn milestones(found: &[Value]) -> Vec<(&str, i64)> {
    let milestones = found.iter().filter(|reward| reward["kind"] == "milestone");
    milestones.map(|reward| (reward["id"].as_str().unwrap(), reward["amount"].as_i64().unwrap())).collect()
}

fn play(id: &str, days_ago: u64, minutes: i64) -> Value {
    json!({ "type": "vn", "mediaId": id, "mediaData": { "contentTitleNative": id }, "time": minutes, "date": noon(days_ago) })
}

#[tokio::test]
async fn celebrates_only_the_highest_new_total() {
    let app = new_server();
    add(&app, play("v1", 30, 60 * 60)).await;
    read(&app, 30, 600, 90_000).await;
    assert!(check(&app).await.is_empty(), "the totals of before the first check are no news");

    read(&app, 0, 1000, 500_000).await;
    assert_eq!(milestones(&check(&app).await), [("chars:ja", 500_000)], "not the two below it");
    read(&app, 0, 100, 50_000).await;
    assert!(milestones(&check(&app).await).is_empty());

    add(&app, play("v1", 0, 41 * 60)).await;
    let found = check(&app).await;
    assert_eq!(milestones(&found), [("title:vn:v1", 100)]);
    let title = found.iter().find(|reward| reward["kind"] == "milestone").unwrap();
    assert_eq!(title["media"]["title"]["contentTitleNative"], "v1");

    // An import has old days.
    add(&app, play("v2", 40, 70 * 60)).await;
    add(&app, play("v2", 0, 60)).await;
    assert!(milestones(&check(&app).await).is_empty());
    let mut unknown = play("v3", 0, 70 * 60);
    unknown["unknownDate"] = json!(true);
    add(&app, unknown).await;
    assert!(milestones(&check(&app).await).is_empty());
}

#[cfg(feature = "stem")]
#[tokio::test]
async fn celebrates_the_hours_of_stem() {
    let app = new_server();
    check(&app).await;
    let topics = get(&app, "/stem/topics").await;
    let math = topics.as_array().unwrap().iter().find(|topic| topic["name"] == "Math").unwrap()["_id"].clone();
    call(&app, "POST", "/stem/logs", json!({ "topics": [math], "minutes": 11 * 60 })).await;
    assert_eq!(milestones(&check(&app).await), [("stem", 10)]);
}
