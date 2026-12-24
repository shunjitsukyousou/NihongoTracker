//! The big moments of the languages.
use crate::common::{add, call, get, new_server};
use axum::Router;
use serde_json::{json, Value};

async fn moments(app: &Router, language: &str) -> Vec<Value> {
    get(app, &format!("/users/learner/story{language}")).await.as_array().unwrap().clone()
}

fn of_kind<'a>(moments: &'a [Value], kind: &str) -> Vec<&'a Value> {
    moments.iter().filter(|moment| moment["kind"] == kind).collect()
}

async fn finish(app: &Router, kind: &str, id: &str, date: &str) {
    let body = json!({ "type": kind, "mediaId": id, "status": "completed", "completedAt": format!("{date}T12:00:00.000Z") });
    assert_eq!(call(app, "POST", "/users/media/status", body).await.0, 200);
}

#[tokio::test]
async fn puts_the_moments_in_order() {
    let app = new_server();
    assert!(moments(&app, "").await.is_empty());
    let vn = |id: &str, date: &str| {
        json!({ "type": "vn", "time": 600, "chars": 90000, "mediaId": id, "mediaData": { "contentTitleNative": id }, "date": format!("{date}T12:00:00.000Z") })
    };
    add(&app, vn("v2", "2024-05-01")).await;
    add(&app, vn("v1", "2024-03-01")).await;
    let podcast = add(&app, json!({ "type": "audio", "time": 60, "description": "Podcast", "date": "2024-02-01T12:00:00.000Z" })).await;
    finish(&app, "vn", "v2", "2024-05-02").await;
    finish(&app, "vn", "v1", "2024-04-02").await;

    let found = moments(&app, "").await;
    let days: Vec<&str> = found.iter().map(|moment| moment["day"].as_str().unwrap()).collect();
    assert!(days.is_sorted(), "{days:?}");
    assert_eq!((&found[0]["kind"], &found[0]["day"], &found[0]["description"]), (&json!("firstLog"), &json!("2024-02-01"), &json!("Podcast")));
    let finished = of_kind(&found, "firstFinished");
    assert_eq!(finished.len(), 1, "only the first one of a type");
    assert_eq!((&finished[0]["media"]["mediaId"], &finished[0]["day"]), (&json!("v1"), &json!("2024-04-02")));
    let levels = of_kind(&found, "level");
    assert_eq!(levels.len(), 2, "the first hour stays on level 1, and the other days reach a new one");
    assert_eq!(levels[1]["level"], get(&app, "/levels").await["languages"]["level"]);

    // A changed log moves the moments.
    let path = format!("/logs/{}", podcast["_id"].as_str().unwrap());
    assert_eq!(call(&app, "PATCH", &path, json!({ "date": "2024-06-01T12:00:00.000Z" })).await.0, 200);
    let moved = moments(&app, "").await;
    assert_eq!((&moved[0]["kind"], &moved[0]["day"], &moved[0]["media"]["mediaId"]), (&json!("firstLog"), &json!("2024-03-01"), &json!("v1")));

    // The logs of another language have moments of their own.
    assert!(moments(&app, "?language=zh").await.is_empty());
    assert_eq!(moments(&app, "?language=ja").await, moved);
}

#[tokio::test]
async fn leaves_out_logs_without_a_date() {
    let app = new_server();
    let media = json!({ "contentTitleNative": "猫", "episodes": 12, "episodeDuration": 24 });
    add(&app, json!({ "type": "anime", "episodes": 12, "mediaId": "7", "mediaData": media, "unknownDate": true })).await;
    assert!(moments(&app, "").await.is_empty());

    // Their XP counts, so the last level is the one of now.
    add(&app, json!({ "type": "audio", "time": 600, "date": "2024-02-01T12:00:00.000Z" })).await;
    let found = moments(&app, "").await;
    assert!(of_kind(&found, "firstFinished").is_empty());
    assert_eq!(of_kind(&found, "level").last().unwrap()["level"], get(&app, "/levels").await["languages"]["level"]);
}
