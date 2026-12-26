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

fn named(kind: &str, name: &str, day: u32) -> Value {
    json!({ "type": kind, "time": 60, "mediaTitle": name, "description": name, "date": format!("2026-03-{day:02}T12:00:00Z") })
}

#[tokio::test]
async fn groups_the_logs_without_a_title() {
    let app = new_server();
    add(&app, named("vn", "物語", 1)).await;
    add(&app, named("vn", " 物語 ", 9)).await;
    // An imported log has its name only in the description, and this log has a note.
    add(&app, json!({ "type": "vn", "time": 5, "description": "物語", "date": "2026-03-02T12:00:00Z" })).await;
    let mut noted = named("vn", "物語", 3);
    noted["description"] = json!("Chapter 1");
    add(&app, noted).await;
    add(&app, named("movie", "物語", 5)).await;
    for day in [6, 7] {
        add(&app, named("movie", "", day)).await;
    }
    for kind in ["audio", "other", "reading"] {
        add(&app, named(kind, "No title on purpose", 10)).await;
    }
    let titled = json!({ "type": "vn", "time": 60, "mediaId": "v1", "mediaData": { "contentTitleNative": "A" } });
    add(&app, titled).await;

    let list = get(&app, "/logs/untitled").await;
    let groups = list["groups"].as_array().unwrap();
    let shown = |group: &Value| (group["type"].clone(), group["name"].clone(), group["logs"].as_array().unwrap().len());
    let expected = [("vn", "物語", 4), ("movie", "", 1), ("movie", "", 1), ("movie", "物語", 1)];
    assert_eq!(groups.iter().map(shown).collect::<Vec<_>>(), expected.map(|(kind, name, logs)| (json!(kind), json!(name), logs)));
    assert_eq!((&list["total"], &list["next"]), (&json!(4), &Value::Null));
    assert_eq!(groups[0]["logs"][0]["date"], "2026-03-09T12:00:00.000Z");

    // One request links the group. A description stays, unless it repeats the typed name.
    let ids: Vec<&Value> = groups[0]["logs"].as_array().unwrap().iter().map(|log| &log["_id"]).collect();
    let body = json!({ "ids": ids, "type": "vn", "mediaId": "v2", "mediaData": { "contentTitleNative": "物語の本" } });
    assert_eq!(call(&app, "POST", "/logs/move", body).await.1["movedCount"], 4);
    assert_eq!(get(&app, "/logs/untitled").await["total"], 3);
    let logs = get(&app, "/users/learner/logs?mediaId=v2").await;
    let texts: Vec<&str> = logs.as_array().unwrap().iter().map(|log| log["description"].as_str().unwrap()).collect();
    assert_eq!(texts, ["物語の本", "Chapter 1", "物語", "物語の本"]);
    assert!(logs.as_array().unwrap().iter().all(|log| log.get("mediaTitle").is_none()));
    let status = &get(&app, "/users/learner/immersionlist").await["vn"];
    assert_eq!(status.as_array().unwrap().iter().find(|title| title["contentId"] == "v2").unwrap()["mediaStatus"], "in_progress");
}

#[tokio::test]
async fn gives_the_logs_without_a_title_in_parts() {
    let app = new_server();
    for day in 1..=25 {
        add(&app, named("vn", &format!("Name {day}"), day)).await;
    }
    let first = get(&app, "/logs/untitled").await;
    assert_eq!((&first["total"], first["groups"].as_array().unwrap().len()), (&json!(25), 20));
    let rest = get(&app, &format!("/logs/untitled?after={}", first["next"].as_str().unwrap())).await;
    let names: Vec<&str> = rest["groups"].as_array().unwrap().iter().map(|group| group["name"].as_str().unwrap()).collect();
    assert_eq!(names, ["Name 5", "Name 4", "Name 3", "Name 2", "Name 1"]);
    assert!(rest["next"].is_null());
    assert_eq!(call(&app, "GET", "/logs/untitled?after=x", json!({})).await.0, 400);
}
