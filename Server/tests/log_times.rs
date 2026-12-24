//! The real moments of a log, in all places that write or copy logs.
use crate::common::{add, call, get, new_server, server};
use nihongotracker::log::Log;
use nihongotracker::store::{Change, Store};
use serde_json::{json, Value};

const DATE: &str = "2026-03-01T23:10:00.000Z";
const STARTED: &str = "2026-03-01T21:00:00.000Z";
const ENDED: &str = "2026-03-01T23:05:00.000Z";
const PICKED: &str = "2026-02-20T12:00:00.000Z";

fn timed() -> Value {
    json!({ "type": "vn", "time": 90, "date": DATE, "startedAt": STARTED, "endedAt": ENDED })
}

/// The start, the end, and the mark for a day without a time.
fn moments(log: &Value) -> [Value; 3] {
    ["startedAt", "endedAt", "dayOnly"].map(|field| log[field].clone())
}

fn path(log: &Value) -> String {
    format!("/logs/{}", log["_id"].as_str().unwrap())
}

#[tokio::test]
async fn a_log_keeps_its_moments_until_it_moves() {
    let app = new_server();
    let log = add(&app, timed()).await;
    assert_eq!((moments(&log), &log["date"]), ([json!(STARTED), json!(ENDED), json!(null)], &json!(DATE)));
    let (_, changed) = call(&app, "PATCH", &path(&log), json!({ "time": 80, "date": DATE })).await;
    assert_eq!(moments(&changed), moments(&log), "the same date keeps the moments");
    let (_, moved) = call(&app, "PATCH", &path(&log), json!({ "date": PICKED, "dayOnly": true })).await;
    assert_eq!(moments(&moved), [json!(null), json!(null), json!(true)]);
    let (_, exact) = call(&app, "PATCH", &path(&log), json!({ "date": "2026-02-20T15:30:00.000Z", "dayOnly": false })).await;
    assert_eq!(exact.get("dayOnly"), None);

    let unknown = add(&app, json!({ "type": "vn", "time": 5, "unknownDate": true, "startedAt": STARTED, "dayOnly": true })).await;
    assert_eq!(moments(&unknown), [json!(null), json!(null), json!(null)], "an unknown date has no time");
}

#[tokio::test]
async fn wrong_moments_do_not_stop_a_save() {
    let app = new_server();
    let log = add(&app, json!({ "type": "vn", "time": 5, "startedAt": ENDED, "endedAt": STARTED })).await;
    assert_eq!(moments(&log), [json!(null), json!(null), json!(null)], "the clock went back");
    let log = add(&app, json!({ "type": "vn", "time": 5, "startedAt": STARTED })).await;
    assert_eq!(moments(&log), [json!(STARTED), json!(null), json!(null)], "the end can be unknown");
    let (status, _) = call(&app, "POST", "/logs", json!({ "type": "vn", "time": 5, "startedAt": "soon" })).await;
    assert_eq!(status, 400);
}

#[tokio::test]
async fn a_change_of_many_logs_moves_them() {
    let app = new_server();
    let log = add(&app, timed()).await;
    let updates = json!({ "ids": [log["_id"]], "updates": { "date": PICKED, "dayOnly": true } });
    assert_eq!(call(&app, "PATCH", "/logs/bulk", updates).await.0, 200);
    assert_eq!(moments(&get(&app, &path(&log)).await), [json!(null), json!(null), json!(true)]);
    let updates = json!({ "ids": [log["_id"]], "updates": { "dayOnly": "yes" } });
    assert_eq!(call(&app, "PATCH", "/logs/bulk", updates).await.0, 400);
}

/// The texthooker saves the log and then the session, and only the session has the lines.
#[tokio::test]
async fn a_texthooker_session_gives_its_log_the_moments() {
    let app = new_server();
    let title = json!({ "contentTitleNative": "素晴らしき日々" });
    let now = chrono::Utc::now();
    let at = |minutes: i64| nihongotracker::log::date_text(&(now - chrono::Duration::minutes(minutes)));
    let line = |id: &str, minutes: i64| json!({ "id": id, "text": "猫", "charsCount": 50, "createdAt": at(minutes) });
    let vn = |time: i64| json!({ "type": "vn", "mediaId": "v3144", "mediaData": title, "time": time, "chars": 100 });
    let other = add(&app, vn(44)).await;
    let log = add(&app, vn(45)).await;
    let lines = json!({ "lines": [line("old", 90), line("a", 50), line("b", 3)] });
    call(&app, "POST", "/texthooker/v3144/lines", lines).await;
    let history = |seconds: i64| json!({
        "isShared": false, "connectedUsersCount": 0, "charactersLogged": 100, "readingSpeed": 1,
        "sessionSeconds": seconds, "lineIds": ["a", "b"], "loggedAt": at(0),
    });
    assert_eq!(call(&app, "POST", "/texthooker/v3144/history", history(45 * 60 + 20)).await.0, 200);
    assert_eq!(moments(&get(&app, &path(&log)).await), [json!(at(50)), json!(at(3)), json!(null)]);
    assert_eq!(get(&app, &path(&other)).await["startedAt"], json!(null), "another log of the title");
    assert_eq!(call(&app, "POST", "/texthooker/v3144/history", history(10)).await.0, 200, "a session without a log");
}

#[tokio::test]
async fn logs_from_before_have_no_moments_and_newer_ones_survive_a_restart() {
    let file = std::env::temp_dir().join(format!("nihongotracker-{}", nihongotracker::log::new_id())).join("data.db");
    std::fs::create_dir_all(file.parent().unwrap()).unwrap();
    let mut store = Store::open(&file).unwrap();
    let old = json!({ "_id": "a", "user": "u", "type": "vn", "mediaId": null, "xp": 0, "time": 5.0, "date": PICKED,
        "createdAt": DATE, "updatedAt": DATE });
    let old: Log = serde_json::from_value(old).unwrap();
    store.apply(vec![Change::PutLog(Box::new(old))]).unwrap();
    let app = server(store);
    let log = add(&app, timed()).await;
    drop(app);
    let store = Store::open(&file).unwrap();
    let text = serde_json::to_value(store.log("a").unwrap()).unwrap();
    assert!(["startedAt", "endedAt", "dayOnly"].iter().all(|field| text.get(field).is_none()), "nothing is guessed: {text}");
    let saved = serde_json::to_value(store.log(log["_id"].as_str().unwrap()).unwrap()).unwrap();
    assert_eq!((&saved["startedAt"], &saved["endedAt"]), (&json!(STARTED), &json!(ENDED)));
    let _ = std::fs::remove_dir_all(file.parent().unwrap());
}
