//! Single logs that come back from a backup.
mod common;

use std::collections::BTreeSet;

use common::{computer, id, Computer};
use nihongotracker_stem::Store;
use serde_json::{json, Value};

/// A copy of the data, as a backup has it.
fn copy(app: &Computer) -> Store {
    let file = std::env::temp_dir().join(format!("stem-bring-back-{}.db", app.stem.store().device()));
    let _ = std::fs::remove_file(&file);
    app.stem.store().copy_to(&file).unwrap();
    Store::open(&file).unwrap()
}

fn bring(app: &Computer, backup: &Store, log: &str) -> bool {
    app.stem.bring_back(backup, &BTreeSet::from([log.to_string()])).is_ok()
}

async fn shown(app: &Computer, book: &str) -> [Value; 3] {
    let sections = app.get(&format!("/resources/{book}")).await["sections"].clone();
    [app.get("/logs").await["logs"][0].clone(), app.get("/exercises").await, sections]
}

/// A log with one try that finishes a section.
async fn with_log(app: &Computer) -> (String, String, String) {
    let book = app.add_book(&[&app.topic("Math").await]).await;
    let section = app.add_section(&book, "1 Recurrent problems").await;
    let row = json!({ "where": { "sectionId": section, "number": 1 }, "topics": [app.topic("Math/Algebra").await], "difficulty": 2, "result": "wrong" });
    let log = json!({ "resourceId": book, "sections": [section], "doneSections": [section], "minutes": 20, "exercises": [row] });
    let log = id(&app.call("POST", "/logs", log).await);
    (book, section, log)
}

#[tokio::test]
async fn a_deleted_log_comes_back_with_its_tries() {
    let app = computer();
    let (book, _, log) = with_log(&app).await;
    let (backup, before) = (copy(&app), shown(&app, &book).await);
    assert_eq!(app.stem.backup_logs(&backup).unwrap(), json!([]));
    app.call("DELETE", &format!("/logs/{log}"), json!({})).await;
    let found = app.stem.backup_logs(&backup).unwrap();
    assert_eq!((&found[0]["now"], &found[0]["backup"]["tries"][0]["result"]), (&Value::Null, &json!("wrong")));
    assert!(bring(&app, &backup, &log));
    assert_eq!(shown(&app, &book).await, before);
    assert_eq!(app.get("/logs/deleted").await, json!([]));
    assert!(!bring(&app, &backup, &log), "the app has it again");
}

#[tokio::test]
async fn a_changed_log_goes_back() {
    let app = computer();
    let (book, section, log) = with_log(&app).await;
    let (backup, before) = (copy(&app), shown(&app, &book).await);
    let topics = [app.topic("Math/Algebra").await];
    let row = |number: i64| json!({ "where": { "sectionId": section, "number": number }, "topics": topics, "difficulty": 2, "result": "right" });
    let change = json!({ "minutes": 5, "note": "wrong", "doneSections": [], "exercises": [row(2), row(3)] });
    app.call("PATCH", &format!("/logs/{log}"), change).await;
    assert_eq!(app.get(&format!("/resources/{book}")).await["sections"][0]["status"], "in-progress");
    let found = app.stem.backup_logs(&backup).unwrap();
    assert_eq!((&found[0]["now"]["minutes"], &found[0]["backup"]["minutes"]), (&json!(5), &json!(20)));
    assert_eq!(found[0]["now"]["tries"].as_array().unwrap().len(), 2);
    assert!(bring(&app, &backup, &log));
    let after = shown(&app, &book).await;
    assert_eq!((&after[0], &after[1]), (&before[0], &before[1]));
    assert_eq!(after[2][0]["status"], "done");
    assert_eq!(app.stem.backup_logs(&backup).unwrap(), json!([]));
}

#[tokio::test]
async fn a_log_brings_the_records_that_the_app_does_not_have() {
    let (old, app) = (computer(), computer());
    let (book, _, log) = with_log(&old).await;
    let before = shown(&old, &book).await;
    assert!(bring(&app, &copy(&old), &log));
    assert_eq!(shown(&app, &book).await, before);
}
