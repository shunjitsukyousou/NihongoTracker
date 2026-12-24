//! The list of odd logs and of logs that miss an amount, and the marks that take a log out of it.
use crate::common::{add, call, get, new_server, server};
use axum::Router;
use nihongotracker::log::Log;
use nihongotracker::store::{Change, Store};
use serde_json::{json, Value};

async fn patch(app: &Router, log: &Value, body: Value) -> Value {
    let (status, saved) = call(app, "PATCH", &format!("/logs/{}", log["_id"].as_str().unwrap()), body).await;
    assert_eq!(status, 200, "{saved}");
    saved
}

async fn names(app: &Router, list: &str) -> Vec<String> {
    let report = get(app, "/logs/check").await;
    let logs = report[list]["logs"].as_array().unwrap();
    assert_eq!(report[list]["total"], logs.len());
    logs.iter().map(|log| log["description"].as_str().unwrap().to_string()).collect()
}

fn vn(name: &str, time: i64, chars: i64) -> Value {
    json!({ "type": "vn", "description": name, "time": time, "chars": chars, "date": "2026-01-05T12:00:00Z" })
}

#[tokio::test]
async fn lists_odd_logs_until_the_owner_decides() {
    let app = new_server();
    add(&app, vn("Normal", 60, 12_000)).await;
    let odd = add(&app, vn("Typing error", 60, 90_000)).await;
    let right = add(&app, vn("Right", 60, 70_000)).await;
    assert!(odd.get("checked").is_none(), "a log without a mark stays as it was before the marks");
    let report = get(&app, "/logs/check").await;
    assert_eq!(report["odd"]["total"], 2);
    let shown = report["odd"]["logs"].as_array().unwrap().iter().find(|log| log["_id"] == odd["_id"]).unwrap();
    assert_eq!(shown["reasons"], json!([{ "rule": "fast", "value": 90_000 }]));

    let marked = patch(&app, &right, json!({ "checked": ["odd"] })).await;
    assert_eq!((&marked["checked"], &marked["xp"]), (&json!(["odd"]), &right["xp"]));
    assert_eq!(names(&app, "odd").await, ["Typing error"]);

    patch(&app, &odd, json!({ "chars": 9_000 })).await;
    assert!(names(&app, "odd").await.is_empty());

    patch(&app, &right, json!({ "description": "Still right" })).await;
    assert!(names(&app, "odd").await.is_empty(), "another edit keeps the mark");
    patch(&app, &right, json!({ "chars": 80_000 })).await;
    assert_eq!(names(&app, "odd").await, ["Still right"], "the mark was for the old number");
    patch(&app, &right, json!({ "chars": 85_000, "checked": ["odd"] })).await;
    assert!(names(&app, "odd").await.is_empty(), "the owner said yes to the new number");
    let (status, _) = call(&app, "PATCH", "/logs/bulk", json!({ "ids": [right["_id"]], "updates": { "time": 30 } })).await;
    assert_eq!((status, names(&app, "odd").await.len()), (200, 1), "a bulk edit also changes the number");
}

#[tokio::test]
async fn saves_a_new_log_with_a_mark() {
    let app = new_server();
    let mut log = vn("Confirmed", 60, 90_000);
    log["checked"] = json!(["odd"]);
    assert_eq!(add(&app, log.clone()).await["checked"], json!(["odd"]));
    assert!(names(&app, "odd").await.is_empty());
    log["checked"] = json!(["wrong"]);
    assert_eq!(call(&app, "POST", "/logs", log).await.0, 400);
}

#[tokio::test]
async fn lists_gaps_until_they_are_full_or_marked() {
    let app = new_server();
    let no_time = add(&app, json!({ "type": "vn", "description": "No time", "chars": 9_000 })).await;
    let no_chars = add(&app, json!({ "type": "vn", "description": "No characters", "time": 60 })).await;
    add(&app, json!({ "type": "game", "description": "Play", "time": 60 })).await;
    add(&app, json!({ "type": "audio", "description": "Podcast", "time": 60 })).await;
    assert_eq!(names(&app, "gaps").await.len(), 2);
    patch(&app, &no_time, json!({ "time": 45 })).await;
    assert_eq!(names(&app, "gaps").await, ["No characters"]);

    patch(&app, &no_chars, json!({ "checked": ["gaps"] })).await;
    assert!(names(&app, "gaps").await.is_empty());
    patch(&app, &no_chars, json!({ "time": 50 })).await;
    assert!(names(&app, "gaps").await.is_empty(), "the characters are still not known");
    patch(&app, &no_chars, json!({ "type": "book" })).await;
    assert_eq!(names(&app, "gaps").await.len(), 1, "a book needs other amounts");
}

/// A mark must not compute the XP again, because the speed of the owner changed since the save.
#[tokio::test]
async fn keeps_the_xp_when_the_owner_marks_a_log() {
    let app = new_server();
    let log = add(&app, json!({ "type": "vn", "description": "No time", "chars": 9_000 })).await;
    for _ in 0..6 {
        add(&app, vn("Fast", 60, 25_000)).await;
    }
    let marked = patch(&app, &log, json!({ "checked": ["gaps"] })).await;
    assert_eq!((&marked["xp"], &marked["xpBreakdown"]), (&log["xp"], &log["xpBreakdown"]));
    assert_ne!(patch(&app, &log, json!({ "description": "Edited" })).await["xp"], log["xp"]);
}

#[tokio::test]
async fn gives_long_lists_in_parts() {
    let mut store = Store::in_memory().unwrap();
    let logs = (0..45).map(|index| {
        let log = json!({
            "_id": format!("{index:024x}"), "user": "u", "type": "vn", "mediaId": null, "xp": 0,
            "description": format!("Log {index}"), "time": 60, "chars": 90_000,
            // Three logs share each date.
            "date": format!("2026-02-{:02}T12:00:00Z", index / 3 + 1),
            "createdAt": "2026-02-01T12:00:00Z", "updatedAt": "2026-02-01T12:00:00Z",
        });
        Change::PutLog(Box::new(serde_json::from_value::<Log>(log).unwrap()))
    });
    store.apply(logs.collect()).unwrap();
    let app = server(store);
    let mut found = Vec::new();
    let mut path = "/logs/check".to_string();
    loop {
        let report = get(&app, &path).await;
        let logs = report["odd"]["logs"].as_array().unwrap().clone();
        assert!(logs.len() <= 20);
        for log in &logs {
            found.push(log["description"].as_str().unwrap().to_string());
        }
        // The next part does not depend on the length of the list.
        patch(&app, logs.last().unwrap(), json!({ "checked": ["odd"] })).await;
        let Some(next) = report["odd"]["next"].as_str() else { break };
        path = format!("/logs/check?oddAfter={next}");
    }
    assert_eq!(found, (0..45).rev().map(|index| format!("Log {index}")).collect::<Vec<_>>());
    assert_eq!(call(&app, "GET", "/logs/check?gapsAfter=wrong", json!({})).await.0, 400);
}
