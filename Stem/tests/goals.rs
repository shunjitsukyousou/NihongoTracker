//! Goals and their progress.
mod common;

use chrono::{DateTime, Datelike, Days, Duration, Utc};
use common::{computer, id, Computer};
use nihongotracker_stem::{router, Stem, Store};
use serde_json::{json, Value};

/// The noon of today, or of some days before.
fn noon(days_ago: u64) -> DateTime<Utc> {
    (Utc::now().date_naive() - Days::new(days_ago)).and_hms_opt(12, 0, 0).unwrap().and_utc()
}

async fn add(app: &Computer, metric: &str, period: &str, topic: Option<&str>, target: i64) -> String {
    id(&app.call("POST", "/goals", json!({ "metric": metric, "period": period, "topic": topic, "target": target })).await)
}

async fn progress(app: &Computer) -> Vec<f64> {
    app.get("/goals").await.as_array().unwrap().iter().map(|goal| goal["progress"].as_f64().unwrap()).collect()
}

#[tokio::test]
async fn a_goal_counts_the_time_and_all_tries_of_its_topic() {
    let app = computer();
    let (math, algebra, physics) = (app.topic("Math").await, app.topic("Math/Algebra").await, app.topic("Physics").await);
    add(&app, "minutes", "daily", None, 60).await;
    add(&app, "minutes", "daily", Some(&math), 30).await;
    add(&app, "exercises", "daily", Some(&algebra), 5).await;
    add(&app, "exercises", "daily", Some(&physics), 5).await;
    assert_eq!(progress(&app).await, [0.0; 4]);

    let row = |result: &str| json!({ "where": { "text": "a" }, "topics": [algebra], "difficulty": 2, "result": result });
    let log = app.call("POST", "/logs", json!({ "minutes": 20, "date": noon(0), "exercises": [row("wrong"), row("right")] })).await;
    app.call("POST", "/logs", json!({ "minutes": 15, "date": noon(0), "topics": [physics] })).await;
    app.call("POST", "/logs", json!({ "minutes": 99, "date": noon(8), "topics": [math], "exercises": [row("right")] })).await;
    // A review counts as a try, with its own time.
    let exercise = log["exercises"][0]["exerciseId"].as_str().unwrap();
    app.call("POST", &format!("/exercises/{exercise}/attempts"), json!({ "result": "right", "seconds": 90, "date": noon(0) })).await;
    assert_eq!(progress(&app).await, [36.5, 21.5, 3.0, 0.0]);
}

#[tokio::test]
async fn a_week_starts_on_the_day_of_the_host() {
    let today = Utc::now().date_naive().weekday().num_days_from_sunday();
    // With today as the first day, yesterday is in the last week. With tomorrow, it is in this one.
    for (starts_on, wanted) in [(today, 10.0), ((today + 1) % 7, 30.0)] {
        let stem = Stem::new(Store::in_memory().unwrap()).with_week(move || starts_on);
        let app = Computer { app: router(stem.clone()), stem };
        let math = app.topic("Math").await;
        add(&app, "minutes", "weekly", None, 100).await;
        for (day, minutes) in [(0, 10), (1, 20)] {
            app.call("POST", "/logs", json!({ "minutes": minutes, "date": noon(day), "topics": [math] })).await;
        }
        assert_eq!(progress(&app).await, [wanted]);
    }
}

#[tokio::test]
async fn a_goal_can_change_and_only_one_of_a_kind_exists() {
    let app = computer();
    let math = app.topic("Math").await;
    let first = add(&app, "minutes", "daily", None, 30).await;
    let second = add(&app, "minutes", "daily", Some(&math), 30).await;
    let same = json!({ "metric": "minutes", "period": "daily", "target": 10 });
    assert_eq!(app.fails("POST", "/goals", same).await, (409, "stem.goalExists".into()));
    let path = format!("/goals/{second}");
    assert_eq!(app.fails("PATCH", &path, json!({ "topic": null })).await, (409, "stem.goalExists".into()));
    let after = app.call("PATCH", &path, json!({ "metric": "exercises", "period": "weekly", "target": 7000 })).await;
    assert_eq!((&after["topic"], &after["target"]), (&json!(math), &json!(7000)));
    for body in [json!({ "period": "daily" }), json!({ "target": 0 }), json!({ "target": 1.5 }), json!({ "target": null })] {
        assert_eq!(app.fails("PATCH", &path, body).await, (400, "stem.goalTarget".into()));
    }
    assert_eq!(app.fails("POST", "/goals", json!({ "metric": "xp", "period": "daily", "target": 5 })).await.0, 400);
    app.call("DELETE", &format!("/goals/{first}"), json!({})).await;
    assert_eq!(app.fails("DELETE", &format!("/goals/{first}"), json!({})).await, (404, "stem.goalNotFound".into()));
    assert_eq!(app.get("/goals").await.as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn a_goal_follows_its_topic() {
    let app = computer();
    let (math, algebra) = (app.topic("Math").await, app.topic("Math/Algebra").await);
    let (groups, rings) = (app.add_topic("Groups", &[&algebra]).await, app.add_topic("Rings", &[&algebra]).await);
    add(&app, "minutes", "daily", Some(&groups), 30).await;
    app.call("POST", "/logs", json!({ "minutes": 10, "date": Utc::now() - Duration::seconds(1), "topics": [rings] })).await;
    let goal = async || -> Value { app.get("/goals").await[0].clone() };
    app.call("POST", &format!("/topics/{groups}/merge"), json!({ "into": rings })).await;
    assert_eq!((&goal().await["topic"], &goal().await["progress"]), (&json!(rings), &json!(10)));
    app.call("DELETE", &format!("/topics/{rings}"), json!({})).await;
    app.call("DELETE", &format!("/topics/{algebra}"), json!({})).await;
    assert_eq!(goal().await["topic"], json!(math));
}
