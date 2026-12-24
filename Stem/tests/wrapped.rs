//! The summary of a year through its route.
mod common;

use chrono::{Datelike, Utc};
use common::{computer, id, Computer};
use nihongotracker_stem::{router, Store};
use serde_json::{json, Value};

fn this_year() -> i32 {
    Utc::now().year()
}

/// A moment of an earlier year, so the day of the test changes nothing.
fn at(years_ago: i32, day: &str) -> String {
    format!("{}-{day}T12:00:00.000Z", this_year() - years_ago)
}

async fn year(app: &Computer, years_ago: i32) -> Value {
    app.get(&format!("/wrapped?year={}", this_year() - years_ago)).await
}

#[tokio::test]
async fn sums_up_one_year() {
    let app = computer();
    let (algebra, physics) = (app.topic("Math/Algebra").await, app.topic("Physics").await);
    let (math, dynamics) = (app.topic("Math").await, app.topic("Physics/Dynamics").await);
    let book = app.add_book(&[&algebra]).await;
    let first = app.add_section(&book, "1").await;
    app.add_section(&book, "2").await;
    let row = |number: i64, result: &str| json!({
        "where": { "sectionId": first, "number": number }, "topics": [algebra], "difficulty": 3, "result": result,
    });
    let log = async |minutes: i64, date: String, topic: &str| {
        app.call("POST", "/logs", json!({ "topics": [topic], "minutes": minutes, "date": date })).await
    };
    log(50, at(3, "12-31"), &algebra).await;
    let exercises = json!([row(1, "right"), row(2, "wrong")]);
    let done = json!({
        "resourceId": book, "sections": [first], "doneSections": [first], "minutes": 60, "date": at(2, "01-01"), "exercises": exercises,
    });
    app.call("POST", "/logs", done).await;
    log(30, at(2, "01-02"), &dynamics).await;
    log(90, at(2, "03-10"), &dynamics).await;
    let list = app.get(&format!("/exercises?section={first}")).await;
    let again = json!({ "result": "wrong", "seconds": 600, "date": at(2, "03-11") });
    app.call("POST", &format!("/exercises/{}/attempts", id(&list[1])), again).await;

    let found = year(&app, 2).await;
    assert_eq!((&found["totals"]["minutes"], &found["totals"]["exercises"], &found["totals"]["reviews"]), (&json!(190), &json!(2), &json!(1)));
    assert_eq!((&found["daysActive"], &found["monthsActive"], &found["longestStreak"]), (&json!(4), &json!(2), &json!(2)));
    assert_eq!(found["mostActiveDay"], json!({ "day": at(2, "03-10")[..10], "minutes": 90 }));
    assert_eq!((&found["previousMinutes"], &found["sectionsDone"]), (&json!(50), &json!(1)));
    let months = found["monthly"].as_array().unwrap();
    assert_eq!((months.len(), &months[1]["minutes"]), (12, &json!(0)));
    let share = |month: usize, subject: &str| months[month]["subjects"][subject].as_f64();
    assert_eq!((share(0, &math), share(0, &physics), share(2, &math)), (Some(60.0), Some(30.0), Some(10.0)));
    let topics: Vec<&str> = found["topics"].as_array().unwrap().iter().map(|topic| topic["_id"].as_str().unwrap()).collect();
    assert_eq!(topics, [&dynamics, &algebra], "a subject is not in the list");
    assert_eq!((&found["resources"][0]["_id"], &found["resources"][0]["minutes"]), (&json!(book), &json!(70)));
    assert_eq!((&found["hardest"]["wrong"], &found["hardest"]["exercise"]["where"]["number"]), (&json!(2), &json!(2)));
    let years: Vec<i32> = (0..=3).map(|ago| this_year() - ago).collect();
    assert_eq!(found["availableYears"], json!(years));

    // One month of the same year.
    let month = async |month: u32| app.get(&format!("/wrapped?year={}&month={month}", this_year() - 2)).await;
    let january = month(1).await;
    assert_eq!((&january["month"], &january["daysInPeriod"], &january["totals"]["minutes"]), (&json!(1), &json!(31), &json!(90)));
    assert_eq!((&january["previousMinutes"], &january["daysActive"], &january["sectionsDone"]), (&json!(50), &json!(2), &json!(1)));
    let days = january["daily"].as_array().unwrap();
    assert_eq!((days.len(), days[1]["subjects"][&physics].as_f64(), &days[2]["minutes"]), (31, Some(30.0), &json!(0)));
    assert_eq!((&month(2).await["previousMinutes"], &month(2).await["daysActive"]), (&json!(90), &json!(0)));
    assert_eq!((&found["month"], &found["daily"]), (&Value::Null, &json!([])));
    for wrong in ["0", "13", "x"] {
        assert_eq!(app.fails("GET", &format!("/wrapped?year={}&month={wrong}", this_year() - 2), json!({})).await.0, 400);
    }

    // The first year has nothing before it, and a year without study is empty.
    assert_eq!(year(&app, 3).await["previousMinutes"], Value::Null);
    let empty = year(&app, 1).await;
    assert_eq!((&empty["daysActive"], &empty["mostActiveDay"], &empty["hardest"]), (&json!(0), &Value::Null, &Value::Null));
    assert_eq!(app.get("/wrapped").await["year"], this_year());
    for wrong in ["1999", "x", &(this_year() + 1).to_string()] {
        assert_eq!(app.fails("GET", &format!("/wrapped?year={wrong}"), json!({})).await.0, 400);
    }
}

#[tokio::test]
async fn has_the_levels_before_and_after_the_year() {
    let stem = nihongotracker_stem::Stem::new(Store::in_memory().unwrap()).with_levels(|xp| xp as i64);
    let app = Computer { app: router(stem.clone()), stem };
    let algebra = app.topic("Math/Algebra").await;
    for years_ago in [3, 2] {
        let row = json!({ "where": { "text": "A" }, "topics": [algebra], "difficulty": 4, "result": "right" });
        app.call("POST", "/logs", json!({ "minutes": 5, "date": at(years_ago, "06-01"), "topics": [algebra], "exercises": [row] })).await;
    }
    assert_eq!(year(&app, 2).await["level"], json!({ "start": 8, "end": 16 }));
}

#[tokio::test]
async fn finds_the_year_of_a_finished_book() {
    let app = computer();
    let finished = async |years_ago: i32| -> Vec<String> {
        let found = year(&app, years_ago).await;
        found["finished"].as_array().unwrap().iter().map(id).collect()
    };
    let algebra = app.topic("Math/Algebra").await;
    let book = app.add_book(&[&algebra]).await;
    app.call("POST", "/logs", json!({ "resourceId": book, "minutes": 5, "date": at(1, "05-05") })).await;
    app.call("PATCH", &format!("/resources/{book}"), json!({ "status": "finished" })).await;
    app.call("PATCH", &format!("/resources/{book}"), json!({ "status": "finished", "title": "Same" })).await;
    assert_eq!((finished(0).await, finished(1).await), (vec![book.clone()], vec![]), "the day of the change counts");
    app.call("PATCH", &format!("/resources/{book}"), json!({ "status": "active" })).await;
    assert!(finished(0).await.is_empty());

    // A book that is new and finished has only its logs.
    let old = json!({ "kind": "textbook", "title": "Old", "level": 3, "topics": [algebra], "status": "finished" });
    let old = id(&app.call("POST", "/resources", old).await);
    assert!(finished(0).await.is_empty());
    app.call("POST", "/logs", json!({ "resourceId": old, "minutes": 5, "date": at(1, "02-02") })).await;
    assert_eq!((finished(0).await, finished(1).await), (vec![], vec![old]));
}
