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

/// A day some days from today, as the requests name it.
fn day(from_today: i64) -> String {
    (Utc::now().date_naive() + Duration::days(from_today)).to_string()
}

#[tokio::test]
async fn a_goal_with_a_date_has_the_pace_of_each_day() {
    let app = computer();
    let math = app.topic("Math").await;
    let book = app.add_book(&[&math]).await;
    let goal = json!({ "metric": "minutes", "period": "dated", "resource": book, "topic": math, "start": day(-4), "end": day(5), "target": 100 });
    let goal = app.call("POST", "/goals", goal).await;
    assert_eq!((&goal["resourceTitle"], &goal["topic"]), (&json!("Concrete Mathematics"), &Value::Null));
    let dates = async || -> Value { app.get("/goals").await[0].clone() };
    let of = |goal: &Value| ["daysLeft", "perDay", "today", "isOnTrack"].map(|field| goal["dates"][field].clone());
    // Four of ten days are over.
    assert_eq!(of(&dates().await), [json!(6), json!(17), json!(0), json!(false)]);
    let log = |minutes: i64, days: u64, book: Value| json!({ "minutes": minutes, "date": noon(days), "topics": [math], "resourceId": book });
    for (minutes, days, of_book) in [(28, 2, json!(book)), (99, 9, json!(book)), (99, 1, Value::Null)] {
        app.call("POST", "/logs", log(minutes, days, of_book)).await;
    }
    assert_eq!(of(&dates().await), [json!(6), json!(12), json!(0), json!(false)]);
    // The study of today does not change what today needs.
    app.call("POST", "/logs", log(12, 0, json!(book))).await;
    let after = dates().await;
    assert_eq!((of(&after), &after["progress"]), ([json!(6), json!(12), json!(12), json!(true)], &json!(40)));
    app.call("POST", "/logs", log(80, 3, json!(book))).await;
    assert_eq!(of(&dates().await)[1], json!(0), "the goal is reached");
    // The goal keeps the study of a deleted resource.
    app.call("DELETE", &format!("/resources/{book}"), json!({})).await;
    assert_eq!(dates().await["progress"], json!(120));
}

#[tokio::test]
async fn a_goal_with_a_date_checks_its_dates() {
    let app = computer();
    let with = |start: i64, end: i64| json!({ "metric": "exercises", "period": "dated", "start": day(start), "end": day(end), "target": 300 });
    for body in [with(2, 1), with(-9, -1), with(0, 9000), json!({ "metric": "minutes", "period": "dated", "target": 5 })] {
        assert_eq!(app.fails("POST", "/goals", body).await, (400, "stem.goalDates".into()));
    }
    // A goal can start later, and two goals can have the same place.
    let planned = app.call("POST", "/goals", with(3, 12)).await;
    assert_eq!((&planned["dates"]["daysLeft"], &planned["dates"]["perDay"], &planned["dates"]["isOnTrack"]), (&json!(10), &json!(30), &json!(true)));
    assert_eq!(planned["dates"]["hasStarted"], json!(false));
    app.call("POST", "/goals", with(0, 12)).await;
    let short = json!({ "metric": "minutes", "period": "dated", "start": day(0), "end": day(1), "target": 2881 });
    assert_eq!(app.fails("POST", "/goals", short).await, (400, "stem.goalTarget".into()));
    let weekly = app.call("PATCH", &format!("/goals/{}", id(&planned)), json!({ "period": "weekly" })).await;
    assert_eq!(weekly["dates"], Value::Null);
}
