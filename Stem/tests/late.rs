//! Changes that waited on a phone: their own IDs, and the change that the user made last.
mod common;

use common::{computer, id, Computer};
use serde_json::{json, Value};

const ID: &str = "0123456789abcdef01234567";
const OTHER: &str = "89abcdef0123456789abcdef";

async fn late(app: &Computer, method: &str, path: &str, minutes: i64, body: Value) -> Value {
    let (status, answer) = app.send_late(method, path, None, Some(minutes), body).await;
    assert!(status < 300, "{method} {path}: {status} {answer}");
    answer
}

#[tokio::test]
async fn new_records_keep_the_ids_of_the_phone() {
    let app = computer();
    let algebra = app.topic("Math/Algebra").await;
    let topic = json!({ "_id": OTHER, "name": "Groups", "parents": [algebra] });
    let book = json!({ "_id": ID, "kind": "textbook", "title": "Algebra", "level": 3, "topics": [OTHER] });
    let (first, second) = ("a".repeat(24), "b".repeat(24));
    let outline = json!({ "text": "One\n  Two", "ids": [first, second] });
    // A lost answer makes the phone send each change again.
    for _ in 0..2 {
        assert_eq!(id(&late(&app, "POST", "/topics", 5, topic.clone()).await), OTHER);
        assert_eq!(id(&late(&app, "POST", "/resources", 5, book.clone()).await), ID);
        late(&app, "POST", &format!("/resources/{ID}/sections/bulk"), 5, outline.clone()).await;
    }
    let saved = app.get(&format!("/resources/{ID}")).await;
    let ids: Vec<String> = saved["sections"].as_array().unwrap().iter().map(id).collect();
    assert_eq!(ids, [first.clone(), second]);
    assert_eq!(saved["sections"][1]["parent"], json!(first));
    assert_eq!(app.get("/resources").await.as_array().unwrap().len(), 1);

    let short = json!({ "text": "One\nTwo", "ids": ["c".repeat(24)] });
    assert_eq!(app.fails("POST", &format!("/resources/{ID}/sections/bulk"), short).await.0, 400);
    let wrong = json!({ "_id": "../x", "name": "Rings", "parents": [algebra] });
    assert_eq!(app.fails("POST", "/topics", wrong).await.0, 400);
}

#[tokio::test]
async fn a_new_topic_joins_the_same_topic_of_the_computer() {
    let app = computer();
    let algebra = app.topic("Math/Algebra").await;
    let groups = app.add_topic("Groups", &[&algebra]).await;
    let answer = late(&app, "POST", "/topics", 5, json!({ "_id": ID, "name": "groups ", "parents": [algebra] })).await;
    assert_eq!(id(&answer), groups);
    let log = app.call("POST", "/logs", json!({ "topics": [ID], "minutes": 10 })).await;
    assert_eq!(log["topics"], json!([groups]));
    late(&app, "PATCH", &format!("/topics/{ID}"), 4, json!({ "color": "#112233" })).await;
    assert_eq!(app.get(&format!("/topics/{groups}")).await["color"], "#112233");
    // Without an ID of its own, the user sees the error.
    let twin = json!({ "name": "Groups", "parents": [algebra] });
    assert_eq!(app.fails("POST", "/topics", twin).await, (409, "stem.topicExists".into()));
}

#[tokio::test]
async fn each_field_keeps_the_change_that_the_user_made_last() {
    let app = computer();
    let book = app.add_book(&[]).await;
    let path = format!("/resources/{book}");
    app.call("PATCH", &path, json!({ "title": "Computer", "level": 3 })).await;
    let after = late(&app, "PATCH", &path, 30, json!({ "title": "Phone", "level": 5 })).await;
    assert_eq!((&after["title"], &after["level"]), (&json!("Computer"), &json!(5)), "the level did not change on the computer");
    // Two late changes arrive in the wrong order.
    late(&app, "PATCH", &path, 10, json!({ "status": "paused" })).await;
    assert_eq!(late(&app, "PATCH", &path, 20, json!({ "status": "done" })).await["status"], "paused");
    assert_eq!(app.call("PATCH", &path, json!({ "status": "active" })).await["status"], "active");

    let math = app.topic("Math").await;
    let topic = format!("/topics/{}", app.add_topic("Groups", &[&math]).await);
    app.call("PATCH", &topic, json!({ "name": "Rings" })).await;
    let after = late(&app, "PATCH", &topic, 30, json!({ "name": "Fields", "archived": true })).await;
    assert_eq!((&after["name"], &after["archived"]), (&json!("Rings"), &json!(true)));
}

#[tokio::test]
async fn the_status_of_a_section_follows_the_last_change_of_the_user() {
    let app = computer();
    let math = app.topic("Math").await;
    let book = app.add_book(&[&math]).await;
    late(&app, "POST", &format!("/resources/{book}/sections"), 60, json!({ "_id": ID, "name": "One" })).await;
    let status = async || app.get(&format!("/resources/{book}")).await["sections"][0]["status"].clone();
    let log = json!({ "resourceId": book, "sections": [ID], "doneSections": [ID], "minutes": 5 });
    late(&app, "POST", "/logs", 30, log.clone()).await;
    assert_eq!(status().await, "done");
    app.call("PATCH", &format!("/sections/{ID}"), json!({ "status": "not-started" })).await;
    late(&app, "PATCH", &format!("/sections/{ID}"), 20, json!({ "status": "done", "name": "First" })).await;
    late(&app, "POST", "/logs", 10, log).await;
    assert_eq!(status().await, "not-started");
    assert_eq!(app.get(&format!("/resources/{book}")).await["sections"][0]["name"], "First");
}

#[tokio::test]
async fn a_deleted_record_stays_deleted() {
    let app = computer();
    let book = app.add_book(&[]).await;
    let chapter = app.add_section(&book, "Chapter").await;
    app.call("DELETE", &format!("/sections/{chapter}"), json!({})).await;
    // The chapter went, so its new section has none.
    late(&app, "POST", &format!("/resources/{book}/sections"), 5, json!({ "_id": ID, "name": "One", "parent": chapter })).await;
    assert_eq!(app.get(&format!("/resources/{book}")).await["sections"][0]["parent"], Value::Null);
    app.call("DELETE", &format!("/resources/{book}"), json!({})).await;
    let (status, answer) = app.send_late("PATCH", &format!("/resources/{book}"), None, Some(0), json!({ "title": "Back" })).await;
    assert_eq!((status, &answer["code"]), (404, &json!("stem.resourceNotFound")));

    // The new section of the phone is hidden too, but its log arrives.
    let sections = format!("/resources/{book}/sections");
    let (status, _) = app.send_late("POST", &sections, None, Some(0), json!({ "_id": OTHER, "name": "Two" })).await;
    assert_eq!(status, 404);
    let math = app.topic("Math").await;
    late(&app, "POST", "/logs", 0, json!({ "resourceId": book, "sections": [OTHER], "topics": [math], "minutes": 5 })).await;
}

#[tokio::test]
async fn a_late_change_of_a_log_keeps_the_newer_parts() {
    let app = computer();
    let math = app.topic("Math").await;
    let row = |text: &str| json!({ "where": { "text": text }, "topics": [math], "difficulty": 2, "result": "right" });
    let log = app.call("POST", "/logs", json!({ "minutes": 10, "topics": [math], "exercises": [row("a"), row("b")] })).await;
    let path = format!("/logs/{}", id(&log));
    let keep = |index: usize| json!({ "attemptId": log["exercises"][index]["attemptId"], "result": "wrong" });
    app.call("PATCH", &path, json!({ "minutes": 20 })).await;
    let after = late(&app, "PATCH", &path, 30, json!({ "minutes": 15, "note": "Phone", "exercises": [keep(0), keep(1)] })).await;
    assert_eq!((&after["minutes"], &after["note"]), (&json!(20), &json!("Phone")));
    assert_eq!(after["exercises"][1]["result"], "wrong");
    // The computer changes the exercises later, so the older list of the phone does not count.
    app.call("PATCH", &path, json!({ "exercises": [keep(0)] })).await;
    let after = late(&app, "PATCH", &path, 20, json!({ "note": "Later", "exercises": [keep(0), row("c")] })).await;
    assert_eq!((after["exercises"].as_array().unwrap().len(), &after["note"]), (1, &json!("Later")));

    let exercise = format!("/exercises/{}", after["exercises"][0]["exerciseId"].as_str().unwrap());
    app.call("PATCH", &exercise, json!({ "note": "Computer" })).await;
    let after = late(&app, "PATCH", &exercise, 10, json!({ "note": "Phone", "retired": true })).await;
    assert_eq!((&after["note"], &after["retired"]), (&json!("Computer"), &json!(true)));
}
