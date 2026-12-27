//! The covers that the server keeps for the time without internet.
use std::fs;

use axum::body::to_bytes;
use axum::http::Request;
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::kept_covers;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use serde_json::json;
use sha2::{Digest, Sha256};
use tower::ServiceExt;

use crate::common::{add, app_with, call, get};

const COVER: &str = "https://s4.anilist.co/kept-by-a-test.png";

#[tokio::test]
async fn gives_a_kept_cover() {
    let state = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
    let app = router(state, None);
    let folder = kept_covers::folder(&std::env::temp_dir().join("nihongotracker-tests").join("any"));
    fs::create_dir_all(&folder).unwrap();
    fs::write(folder.join(format!("{:x}", Sha256::digest(COVER))), b"\x89PNG\r\n\x1a\n").unwrap();
    let address = |url: &str| format!("/api/media/utils/kept-cover?url={}", form_urlencoded::byte_serialize(url.as_bytes()).collect::<String>());

    let request = Request::get(address(COVER)).header("host", "localhost").body(axum::body::Body::empty()).unwrap();
    let answer = app.clone().oneshot(request).await.unwrap();
    assert_eq!((answer.status().as_u16(), &answer.headers()["content-type"]), (200, &"image/png".parse().unwrap()));
    assert!(to_bytes(answer.into_body(), 100).await.unwrap().starts_with(b"\x89PNG"));
    let (status, error) = call(&app, "GET", address("https://s4.anilist.co/none.png").trim_start_matches("/api"), json!(null)).await;
    assert_eq!((status, &error["code"]), (404, &json!("media.coverNotKept")));
}

#[tokio::test]
async fn wants_the_covers_of_titles_with_a_log_or_a_status() {
    let state = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
    let app = router(state.clone(), None);
    let title = |cover: &str| json!({ "contentTitleNative": "猫", "contentImage": cover });
    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "1", "mediaData": title("https://s4.anilist.co/1.jpg") })).await;
    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "2", "mediaData": title("https://example.com/2.jpg") })).await;
    let mut only_seen = title("https://s4.anilist.co/3.jpg");
    (only_seen["contentId"], only_seen["type"]) = (json!("3"), json!("anime"));
    state.store().keep(only_seen.clone());
    let wanted = || kept_covers::wanted(&state.store()).into_iter().collect::<Vec<_>>();
    assert_eq!(wanted(), ["https://s4.anilist.co/1.jpg"], "no other hosts, and no title that is only in the cache");
    let body = json!({ "mediaId": "3", "type": "anime", "status": "dropped" });
    let record = nihongotracker::store::Change::Put(nihongotracker::store::Kind::MediaStatus, "anime:3".into(), body);
    state.store().apply(vec![record]).unwrap();
    assert_eq!(wanted(), ["https://s4.anilist.co/1.jpg", "https://s4.anilist.co/3.jpg"]);
    assert_eq!(get(&app, "/media/covers/kept").await, json!({ "wanted": 2, "kept": 0 }));
}
