//! The pictures of games on the page of a title.
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::http::Request;
use chrono::{DateTime, Utc};
use http_body_util::BodyExt;
use nihongotracker::game_pictures;
use nihongotracker::notices::Notice;
use serde_json::json;
use tower::ServiceExt;

use crate::common::{app_with, call, get};

#[tokio::test]
async fn shows_and_deletes_the_pictures_of_a_title() {
    let app = app_with(nihongotracker::store::Store::in_memory().unwrap(), Default::default(), nihongotracker::catalogue::Catalogue::in_memory());
    let page = nihongotracker::api::router(app, None);
    // The tests share a data folder, so the title is new each time.
    let id = nihongotracker::log::new_id();
    let data = std::env::temp_dir().join("nihongotracker-tests");
    let place = format!("/game-pictures/vn/{id}");
    assert_eq!(get(&page, &place).await, json!([]));
    let at = |second: i64| -> DateTime<Utc> { DateTime::from_timestamp(1_800_000_000 + second, 0).unwrap() };
    game_pictures::save(&data, "vn", &id, b"first", at(0)).unwrap();
    let newest = game_pictures::save(&data, "vn", &id, b"second", at(1)).unwrap();
    let list = get(&page, &place).await;
    assert_eq!((list.as_array().unwrap().len(), &list[0]["name"]), (2, &json!(newest)));

    let request = Request::get(format!("/api{place}/{newest}")).body(Body::empty()).unwrap();
    let answer = page.clone().oneshot(request).await.unwrap();
    assert_eq!(answer.headers()["content-type"], "image/jpeg");
    assert_eq!(answer.into_body().collect().await.unwrap().to_bytes().as_ref(), b"second");

    for other in ["..%2F..%2Fnihongotracker.db", "picture.jpg"] {
        assert_eq!(call(&page, "DELETE", &format!("{place}/{other}"), json!({})).await.0, 404, "{other}");
    }
    assert_eq!(call(&page, "DELETE", &format!("{place}/{newest}"), json!({})).await.0, 204);
    assert_eq!(get(&page, &place).await.as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn keeps_the_key_for_pictures() {
    let page = crate::common::new_server();
    let place = "/programs/screenshot-key";
    assert_eq!(get(&page, place).await["key"], "Ctrl+F10");
    assert_eq!(call(&page, "PUT", place, json!({ "key": "F12" })).await.1["code"], "pictures.invalidKey");
    assert_eq!(call(&page, "PUT", place, json!({ "key": "F9" })).await.0, 204);
    assert_eq!(get(&page, place).await["key"], "F9");
    call(&page, "PUT", place, json!({ "key": null })).await;
    assert_eq!(get(&page, place).await["key"], json!(null));
}

#[tokio::test]
async fn says_when_the_game_of_a_click_has_no_window() {
    let told = Arc::new(Mutex::new(Vec::new()));
    let own = told.clone();
    let store = nihongotracker::store::Store::in_memory().unwrap();
    let app = app_with(store, Default::default(), nihongotracker::catalogue::Catalogue::in_memory())
        .with_notifier(Some(Arc::new(move |notice: Notice| own.lock().unwrap().push(notice.text))));
    let page = nihongotracker::api::router(app, None);
    let place = "/programs/screenshot";
    assert_eq!(call(&page, "POST", place, json!({ "program": "vn:v1" })).await.0, 404);
    assert!(told.lock().unwrap().is_empty());

    let path = if cfg!(windows) { "C:/games/game.exe" } else { "/games/game.exe" };
    let (_, program) = call(&page, "PUT", "/programs/vn/v1", json!({ "path": path })).await;
    assert_eq!(call(&page, "POST", place, json!({ "program": program["_id"] })).await.0, 204);
    assert_eq!(*told.lock().unwrap(), ["The window of the game is closed or minimized."]);
}
