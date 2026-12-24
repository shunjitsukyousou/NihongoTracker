//! One day with its moments, for the languages and for STEM.
use crate::common::{add, call, get, new_server, server};
use axum::Router;
use nihongotracker::store::Store;
use nihongotracker::user::{change, ensure_owner};
use serde_json::{json, Value};

async fn day(app: &Router, day: &str) -> Value {
    get(app, &format!("/study/day?day={day}")).await
}

/// The names of the items in their order.
fn names(day: &Value) -> Vec<&str> {
    day["items"].as_array().unwrap().iter().map(|item| {
        item["log"]["description"].as_str().or(item["log"]["note"].as_str()).unwrap_or("reviews")
    }).collect()
}

fn log(name: &str, date: &str, moments: Option<(&str, &str)>) -> Value {
    let mut log = json!({ "type": "audio", "time": 30, "description": name, "date": date });
    if let Some((started, ended)) = moments {
        (log["startedAt"], log["endedAt"]) = (json!(started), json!(ended));
    }
    log
}

#[tokio::test]
async fn shows_the_logs_of_a_day_with_their_moments() {
    let app = new_server();
    let evening = ("2026-03-01T20:00:00.000Z", "2026-03-01T21:00:00.000Z");
    // The save on the next day does not move the session.
    add(&app, log("saved later", "2026-03-02T09:00:00.000Z", Some(evening))).await;
    add(&app, log("over midnight", "2026-03-02T00:45:00.000Z", Some(("2026-03-01T23:30:00.000Z", "2026-03-02T00:40:00.000Z")))).await;
    add(&app, log("typed", "2026-03-01T08:20:00.000Z", None)).await;
    add(&app, log("old day", "2026-03-01T12:00:00.000Z", None)).await;
    let mut chosen = log("chosen day", "2026-03-01T12:30:00.000Z", None);
    chosen["dayOnly"] = json!(true);
    add(&app, chosen).await;
    let mut unknown = log("unknown", "2026-03-01T10:00:00.000Z", None);
    unknown["unknownDate"] = json!(true);
    add(&app, unknown).await;

    let first = day(&app, "2026-03-01").await;
    assert_eq!((&first["from"], &first["to"]), (&json!("2026-03-01T00:00:00.000Z"), &json!("2026-03-02T00:00:00.000Z")));
    assert_eq!(names(&first), ["saved later", "over midnight", "typed", "old day", "chosen day"], "the ones without a start are last");
    assert_eq!((&first["items"][0]["startedAt"], &first["items"][0]["endedAt"]), (&json!(evening.0), &json!(evening.1)));
    let saved: Vec<&Value> = first["items"].as_array().unwrap().iter().map(|item| &item["savedAt"]).collect();
    assert_eq!(saved, [&json!(null), &json!(null), &json!("2026-03-01T08:20:00.000Z"), &json!(null), &json!(null)]);
    assert_eq!(names(&day(&app, "2026-03-02").await), ["over midnight"]);

    assert!(names(&get(&app, "/study/day").await).is_empty(), "today has no logs");
    assert_eq!(call(&app, "GET", "/study/day?day=soon", Value::Null).await.0, 400);
}

/// An older version of the app does not know the moments, so a move there keeps the old ones.
#[tokio::test]
async fn ignores_moments_after_the_day_of_the_log() {
    let app = new_server();
    add(&app, log("moved", "2026-02-20T15:00:00.000Z", Some(("2026-03-01T20:00:00.000Z", "2026-03-01T21:00:00.000Z")))).await;
    let old = day(&app, "2026-02-20").await;
    assert_eq!((names(&old), &old["items"][0]["startedAt"]), (vec!["moved"], &json!(null)));
    assert!(names(&day(&app, "2026-03-01").await).is_empty());
}

#[tokio::test]
async fn follows_the_time_zone_and_the_start_of_the_day() {
    let mut store = Store::in_memory().unwrap();
    ensure_owner(&mut store, None).unwrap();
    let change = change(&store, |user| {
        (user["settings"]["timezone"], user["settings"]["dayStartHour"]) = (json!("America/Sao_Paulo"), json!(4));
    });
    store.apply(vec![change]).unwrap();
    let app = server(store);
    add(&app, log("late", "2026-03-02T05:00:00.000Z", None)).await;
    add(&app, log("noon", "2026-03-01T15:00:00.000Z", None)).await;
    let day = day(&app, "2026-03-01").await;
    assert_eq!((&day["from"], &day["to"]), (&json!("2026-03-01T07:00:00.000Z"), &json!("2026-03-02T07:00:00.000Z")));
    assert_eq!(names(&day), ["noon", "late"]);
    assert_eq!(day["items"][0]["savedAt"], json!(null), "12:00 of the owner");
}

#[cfg(feature = "stem")]
#[tokio::test]
async fn joins_stem_logs_and_review_sessions() {
    let app = new_server();
    add(&app, log("podcast", "2026-03-01T08:20:00.000Z", None)).await;
    let topics = get(&app, "/stem/topics").await;
    let study = json!({
        "topics": [topics[0]["_id"]],
        "note": "algebra", "minutes": 50, "date": "2026-03-01T17:00:00.000Z",
        "startedAt": "2026-03-01T16:00:00.000Z", "endedAt": "2026-03-01T17:00:00.000Z", "exercises": [{ "topics": [topics[0]["_id"]], "where": { "text": "Page 3" }, "difficulty": 3, "result": "right" }],
    });
    let (status, saved) = call(&app, "POST", "/stem/logs", study).await;
    assert_eq!(status, 201, "{saved}");
    let exercise = saved["exercises"][0]["exerciseId"].as_str().unwrap();
    for (date, result) in [("18:01", "right"), ("18:05", "wrong"), ("18:15", "right"), ("19:00", "right")] {
        let answer = json!({ "result": result, "seconds": 60, "date": format!("2026-03-01T{date}:00.000Z") });
        let (status, answer) = call(&app, "POST", &format!("/stem/exercises/{exercise}/attempts"), answer).await;
        assert_eq!(status, 201, "{answer}");
    }
    let day = day(&app, "2026-03-01").await;
    assert_eq!(names(&day), ["algebra", "reviews", "reviews", "podcast"]);
    let session = &day["items"][1];
    assert_eq!((&session["startedAt"], &session["endedAt"]), (&json!("2026-03-01T18:00:00.000Z"), &json!("2026-03-01T18:15:00.000Z")));
    assert_eq!([&session["reviews"], &session["right"], &session["minutes"]], [&json!(3), &json!(2), &json!(3.0)]);
    assert_eq!((&day["items"][0]["side"], &day["items"][0]["minutes"]), (&json!("stem"), &json!(50.0)));
}
