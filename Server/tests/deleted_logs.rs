//! Deleted logs that come back.
use std::collections::BTreeSet;

use crate::common::{add, app_with, call, get, new_server};
use axum::Router;
use chrono::{Duration, Utc};
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::deleted_logs;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use serde_json::{json, Value};

const RESTORE: &str = "/logs/deleted/restore";

async fn logs(app: &Router) -> Vec<Value> {
    get(app, "/users/learner/logs?limit=0").await.as_array().unwrap().clone()
}

async fn deleted(app: &Router) -> Vec<Value> {
    get(app, "/logs/deleted").await.as_array().unwrap().clone()
}

fn ids(logs: &[Value]) -> Vec<Value> {
    logs.iter().map(|log| log["_id"].clone()).collect()
}

async fn watch(app: &Router, episodes: i64) -> Value {
    let media = json!({ "contentTitleNative": "猫", "episodes": 12, "episodeDuration": 24 });
    add(app, json!({ "type": "anime", "episodes": episodes, "mediaId": "7", "mediaData": media })).await
}

/// Logs that differ only in digits that the database does not keep change their order after a restart.
#[tokio::test]
async fn new_logs_keep_their_order_in_the_database() {
    let app = new_server();
    let mut saved = Vec::new();
    for _ in 0..30 {
        saved.push(add(&app, json!({ "type": "audio", "time": 1 })).await["date"].as_str().unwrap().to_string());
    }
    assert!(saved.is_sorted_by(|earlier, later| earlier < later), "{saved:?}");
}

#[tokio::test]
async fn a_finished_title_comes_back_with_its_logs() {
    let app = new_server();
    watch(&app, 5).await;
    watch(&app, 7).await;
    let before = logs(&app).await;
    let entry = || async { get(&app, "/users/learner/immersionlist").await["anime"][0].clone() };
    let finished = entry().await;
    assert_eq!(finished["isCompleted"], true);

    assert_eq!(call(&app, "DELETE", "/logs/bulk", json!({ "ids": ids(&before) })).await.0, 200);
    assert!(logs(&app).await.is_empty());
    let gone = deleted(&app).await;
    assert_eq!((gone.len(), &gone[0]["deletedAt"]), (2, &gone[1]["deletedAt"]));
    assert!(gone.iter().all(|log| log["media"]["title"]["contentTitleNative"] == "猫"), "{gone:?}");

    let answer = call(&app, "POST", RESTORE, json!({ "ids": ids(&before) })).await;
    assert_eq!(answer, (200, json!({ "restoredCount": 2 })));
    assert_eq!(logs(&app).await, before);
    let back = entry().await;
    assert_eq!((&back["isCompleted"], &back["completedAt"]), (&json!(true), &finished["completedAt"]));
    assert!(deleted(&app).await.is_empty());
    let (status, error) = call(&app, "POST", RESTORE, json!({ "ids": ids(&before) })).await;
    assert_eq!((status, &error["code"]), (404, &json!("log.deletedNotFound")));
}

#[tokio::test]
async fn one_log_of_a_deleted_title_comes_back() {
    let app = new_server();
    let first = watch(&app, 5).await;
    let last = watch(&app, 7).await;
    for log in [&first, &last] {
        call(&app, "DELETE", &format!("/logs/{}", log["_id"].as_str().unwrap()), json!({})).await;
    }
    assert_eq!(call(&app, "POST", RESTORE, json!({ "ids": [first["_id"]] })).await.0, 200);
    let entry = get(&app, "/users/learner/immersionlist").await["anime"][0].clone();
    assert_eq!((&entry["totalEpisodes"], &entry["isCompleted"]), (&json!(5), &json!(false)));
    assert_eq!(ids(&deleted(&app).await), [last["_id"].clone()]);
}

#[tokio::test]
async fn a_restored_log_loses_a_deleted_tag() {
    let app = new_server();
    let (_, tag) = call(&app, "POST", "/tags", json!({ "name": "class", "color": "#ff0000" })).await;
    let tag = tag["_id"].as_str().unwrap_or_else(|| panic!("{tag}")).to_string();
    let log = add(&app, json!({ "type": "audio", "time": 30, "description": "Radio", "tags": [tag] })).await;
    call(&app, "DELETE", &format!("/logs/{}", log["_id"].as_str().unwrap()), json!({})).await;
    assert_eq!(call(&app, "DELETE", &format!("/tags/{tag}"), json!({})).await.0, 200);
    assert_eq!(call(&app, "POST", RESTORE, json!({ "ids": [log["_id"]] })).await.0, 200);
    let back = logs(&app).await;
    assert_eq!((&back[0]["description"], back[0]["tags"].as_array().map_or(0, Vec::len)), (&json!("Radio"), 0));
}

#[tokio::test]
async fn forgets_a_deleted_log_after_30_days() {
    let state = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
    let app = router(state.clone(), None);
    let log = add(&app, json!({ "type": "audio", "time": 30, "description": "Radio" })).await;
    let id = log["_id"].as_str().unwrap().to_string();
    call(&app, "DELETE", &format!("/logs/{id}"), json!({})).await;
    state.forget_deleted_logs(Utc::now() + Duration::days(29)).unwrap();
    assert_eq!(deleted(&app).await.len(), 1);
    let late = Utc::now() + Duration::days(31);
    assert_eq!(deleted_logs::list(&state.store(), late).unwrap(), json!([]));
    assert!(deleted_logs::restore(&state.store(), &BTreeSet::from([id]), late).is_err());
    state.forget_deleted_logs(late).unwrap();
    assert!(deleted(&app).await.is_empty());
}
