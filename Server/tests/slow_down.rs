//! The speed over the time of long reading sessions.
use crate::common::{add, call, get, new_server};
use axum::Router;
use serde_json::{json, Value};

/// A VN log of 90 full minutes, with two speeds and some characters of the part that did not end.
fn session(first: u64, first_parts: usize, later: u64) -> Value {
    let parts = (0..18).map(|part| if part < first_parts { first } else { later });
    json!({ "type": "vn", "time": 92, "chars": 9000, "pace": parts.chain([1]).collect::<Vec<_>>() })
}

async fn add_all(app: &Router, count: usize, log: &Value) {
    for _ in 0..count {
        add(app, log.clone()).await;
    }
}

#[tokio::test]
async fn long_sessions_show_when_the_reading_slows_down() {
    let app = new_server();
    // Each session has a speed of its own, and all get slower after an hour.
    for speed in 1..=5 {
        add_all(&app, 2, &session(speed * 100, 12, speed * 80)).await;
    }
    let report = get(&app, "/insights/slow-down").await;
    assert_eq!(report["sessions"], 10);
    assert_eq!((&report["slowsAfter"], &report["percentAfter"]), (&json!(60), &json!(80)));
    let points = report["points"].as_array().unwrap();
    assert_eq!(points.len(), 6);
    assert_eq!((&points[0], &points[5]), (&json!({ "minutes": 15, "percent": 100 }), &json!({ "minutes": 90, "percent": 80 })));
    assert_eq!(get(&app, "/insights/slow-down?language=zh").await, json!(null));
}

#[tokio::test]
async fn few_or_short_sessions_show_nothing() {
    let app = new_server();
    add_all(&app, 9, &session(100, 12, 50)).await;
    add_all(&app, 5, &json!({ "type": "vn", "time": 45, "pace": vec![100; 9] })).await;
    add_all(&app, 5, &json!({ "type": "vn", "time": 90, "chars": 9000 })).await;
    assert_eq!(get(&app, "/insights/slow-down").await, json!(null));
}

#[tokio::test]
async fn one_slow_session_is_a_hard_scene() {
    let app = new_server();
    add_all(&app, 12, &session(100, 18, 100)).await;
    add_all(&app, 3, &session(100, 12, 20)).await;
    let report = get(&app, "/insights/slow-down").await;
    assert_eq!((&report["sessions"], &report["slowsAfter"]), (&json!(15), &json!(null)));
}

#[tokio::test]
async fn a_changed_log_keeps_its_pace() {
    let app = new_server();
    let log = add(&app, session(100, 18, 100)).await;
    let path = format!("/logs/{}", log["_id"].as_str().unwrap());
    let (_, changed) = call(&app, "PATCH", &path, json!({ "time": 80, "date": "2026-02-20T12:00:00.000Z" })).await;
    assert_eq!((&changed["time"], &changed["pace"]), (&json!(80), &log["pace"]));
    let wrong = add(&app, json!({ "type": "vn", "time": 5, "pace": "fast" })).await;
    assert_eq!(wrong.get("pace"), None);
}

#[tokio::test]
async fn the_texthooker_page_counts_too() {
    let app = new_server();
    let (_, book) = call(&app, "POST", "/texthooker/blank", json!({ "name": "My book" })).await;
    let path = format!("/texthooker/{}", book["blankId"].as_str().unwrap());
    let line = |minute: i64| json!({
        "id": format!("line-{minute}"),
        "text": "猫",
        "charsCount": if minute < 45 { 100 } else { 60 },
        "createdAt": "2026-03-01T10:00:00.000Z",
        "elapsedSeconds": minute * 60,
    });
    call(&app, "POST", &format!("{path}/lines"), json!({ "lines": (0..75).map(line).collect::<Vec<_>>() })).await;
    let entry = json!({
        "isShared": false, "connectedUsersCount": 1, "charactersLogged": 6300, "readingSpeed": 5040,
        "sessionSeconds": 4500, "loggedAt": "2026-03-01T12:00:00.000Z",
    });
    for _ in 0..10 {
        assert_eq!(call(&app, "POST", &format!("{path}/history"), entry.clone()).await.0, 200);
    }
    let report = get(&app, "/insights/slow-down?language=ja").await;
    assert_eq!((&report["slowsAfter"], &report["percentAfter"]), (&json!(45), &json!(60)));
    assert_eq!(get(&app, "/insights/slow-down?language=zh").await, json!(null));
}
