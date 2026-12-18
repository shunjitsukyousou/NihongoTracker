//! The current media widget of the profile.
mod common;

use chrono::{Duration, Utc};
use common::sources::Sources;
use common::{add, call, get, new_server, server_with};
use nihongotracker::log::date_text;
use nihongotracker::store::Store;
use serde_json::{json, Value};

fn ids(list: &Value) -> Vec<&str> {
    list.as_array().unwrap().iter().map(|item| item["mediaId"].as_str().unwrap()).collect()
}

fn days_ago(days: i64) -> String {
    date_text(&(Utc::now() - Duration::days(days)))
}

#[tokio::test]
async fn shows_unfinished_titles_of_the_last_month() {
    let app = new_server();
    let log = |kind: &str, id: &str, amounts: Value, media: Value, days: i64| {
        let mut body = json!({ "type": kind, "mediaId": id, "mediaData": media, "date": days_ago(days) });
        body.as_object_mut().unwrap().extend(amounts.as_object().unwrap().clone());
        body
    };
    let named = |extra: Value| {
        let mut media = json!({ "contentTitleNative": "題" });
        media.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
        media
    };
    add(&app, log("anime", "1", json!({ "episodes": 3 }), named(json!({ "episodes": 12 })), 1)).await;
    add(&app, log("movie", "2", json!({ "time": 30 }), named(json!({ "runtime": 120 })), 2)).await;
    add(&app, log("book", "3", json!({ "pages": 50 }), named(json!({ "pageCount": 300 })), 3)).await;
    add(&app, log("game", "4", json!({ "time": 60 }), named(json!({})), 4)).await;
    // Finished, paused, private, and old titles do not show.
    add(&app, log("vn", "v9", json!({ "chars": 5000 }), named(json!({ "characters": 5000 })), 0)).await;
    add(&app, log("manga", "5", json!({ "pages": 10 }), named(json!({})), 0)).await;
    call(&app, "POST", "/users/media/status", json!({ "type": "manga", "mediaId": "5", "status": "paused" })).await;
    let mut hidden = log("anime", "6", json!({ "episodes": 1 }), named(json!({})), 0);
    hidden["private"] = json!(true);
    add(&app, hidden).await;
    add(&app, log("anime", "7", json!({ "episodes": 1 }), named(json!({})), 40)).await;

    let items = get(&app, "/users/learner/current-media").await;
    assert_eq!(ids(&items), ["1", "2", "3"], "the newest three, without the others");
    assert_eq!(items[0]["progress"], json!({ "unit": "episodes", "current": 3, "total": 12 }));
    assert_eq!(items[1]["progress"], json!({ "unit": "minutes", "current": 30, "total": 120 }));
    assert_eq!(items[2]["progress"], json!({ "unit": "pages", "current": 50, "total": 300 }));
    assert_eq!(items[0]["title"]["contentTitleNative"], "題");

    call(&app, "POST", "/users/media/status", json!({ "type": "anime", "mediaId": "1", "status": "completed" })).await;
    let items = get(&app, "/users/learner/current-media").await;
    assert_eq!(ids(&items), ["2", "3", "4"]);
    assert_eq!(items[2]["progress"], Value::Null, "a game without a length has no progress");
    assert_eq!(call(&app, "GET", "/users/someone/current-media", json!({})).await.0, 404);
}

#[tokio::test]
async fn reads_the_length_from_jiten() {
    let (_sources, config) = Sources::start().await;
    let app = server_with(Store::in_memory().unwrap(), config);
    add(&app, json!({ "type": "vn", "mediaId": "v1", "chars": 3000, "mediaData": { "contentTitleNative": "猫" } })).await;
    let items = get(&app, "/users/learner/current-media").await;
    assert_eq!(items[0]["progress"], json!({ "unit": "chars", "current": 3000, "total": 9000 }));
}
