//! The covers that the owner chose for titles.
use std::fs;

use axum::body::Body;
use axum::http::Request;
use axum::Router;
use chrono::NaiveDate;
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::new_id;
use nihongotracker::store::{Kind, Store};
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get, send, server_with};

fn picture() -> Vec<u8> {
    let mut bytes = std::io::Cursor::new(Vec::new());
    image::DynamicImage::new_rgb8(2, 3).write_to(&mut bytes, image::ImageFormat::Png).unwrap();
    bytes.into_inner()
}

async fn put(app: &Router, title: &str, picture: Vec<u8>) -> (u16, Value) {
    send(app, Request::put(format!("/api/media/{title}")).body(Body::from(picture)).unwrap()).await
}

/// The titles of the entries that wait for the sync.
fn sent(app: &App) -> Vec<Value> {
    let entries = app.store().sync_pending(1000).unwrap();
    entries.iter().map(|(_, entry)| serde_json::from_str(entry).unwrap()).collect()
}

#[tokio::test]
async fn shows_the_own_cover_everywhere_and_goes_back() {
    let (_sources, config) = Sources::start().await;
    let app = server_with(Store::in_memory().unwrap(), config);
    let data = json!({ "contentTitleNative": "月の話", "isAdult": true, "contentImage": "https://t.vndb.org/cv/1.jpg" });
    add(&app, json!({ "type": "vn", "chars": 10, "mediaId": "v77", "mediaData": data })).await;
    let before = get(&app, "/media/vn/v77").await;
    let source = before["contentImage"].as_str().unwrap().to_string();

    let (status, saved) = put(&app, "vn/v77/cover?adult=true", picture()).await;
    assert_eq!(status, 200, "{saved}");
    let own = saved["contentImage"].as_str().unwrap().to_string();
    assert!(own.starts_with("/api/uploads/covers/cover-") && own.ends_with(".png"), "{own}");
    assert_eq!((&saved["isAdultImage"], &saved["sourceCover"]["contentImage"]), (&json!(true), &json!(source)));

    let shows = async |cover: &str| {
        let page = get(&app, "/media/vn/v77").await;
        assert_eq!(page["contentImage"], cover, "the page");
        assert_eq!(get(&app, "/users/learner/logs").await[0]["media"]["contentImage"], cover, "a log");
        assert_eq!(get(&app, "/users/learner/recentlogs").await[0]["media"]["contentImage"], cover, "Home");
        for path in ["/users/learner/immersionlist", "/users/learner/wrapped", "/users/learner/stats?topMedia=1", "/activities"] {
            assert!(get(&app, path).await.to_string().contains(cover), "{path}");
        }
        let found = get(&app, "/media/search?type=vn&search=%E6%9C%88%E3%81%AE%E8%A9%B1").await;
        let found = found.as_array().unwrap().iter().find(|media| media["contentId"] == "v77").unwrap();
        assert_eq!(found["contentImage"], cover, "a search");
        page
    };
    shows(&own).await;

    let (status, marked) = call(&app, "PATCH", "/media/vn/v77/cover", json!({ "isAdult": false })).await;
    assert_eq!((status, &marked["isAdultImage"], &marked["contentImage"]), (200, &json!(false), &json!(own)));
    assert_eq!(get(&app, "/media/vn/v77").await["isAdult"], before["isAdult"], "a VN keeps the mark of the work");
    let program = if cfg!(windows) { "C:\\Windows\\System32\\whoami.exe" } else { "/bin/true" };
    let link = json!({ "path": program, "media": { "isAdult": true, "isAdultImage": true } });
    assert_eq!(call(&app, "PUT", "/programs/vn/v77", link).await.0, 200);
    let program = &get(&app, "/programs").await[0]["media"];
    assert_eq!((&program["isAdult"], &program["isAdultImage"]), (&json!(true), &json!(false)), "a program has the same marks");

    assert_eq!(call(&app, "DELETE", "/media/vn/v77/cover", json!({})).await.0, 200);
    let mut after = shows(&source).await;
    let mut before = before;
    // The first page of a title can still wait for Jiten.
    [&mut after, &mut before].into_iter().for_each(|page| page["jiten"] = Value::Null);
    assert_eq!(after, before, "all values of the source are back");
}

#[tokio::test]
async fn refuses_what_is_no_cover() {
    let (_sources, config) = Sources::start().await;
    let app = server_with(Store::in_memory().unwrap(), config);
    assert_eq!(put(&app, "vn/v1/cover", b"text".to_vec()).await.1["code"], "upload.invalidPhotoType");
    assert_eq!(put(&app, "vn/v1/cover", vec![0; 9 * 1024 * 1024]).await.1["code"], "upload.fileTooLarge");
    assert_eq!(put(&app, "vn/v99/cover", picture()).await.0, 404);
    assert_eq!(put(&app, "audio/v1/cover", picture()).await.0, 400);
    let (status, error) = call(&app, "PATCH", "/media/vn/v1/cover", json!({ "isAdult": true })).await;
    assert_eq!((status, &error["code"]), (404, &json!("media.noOwnCover")));
}

#[tokio::test]
async fn the_mark_of_the_owner_counts_for_the_blur() {
    let (_sources, config) = Sources::start().await;
    let app = server_with(Store::in_memory().unwrap(), config);
    let data = json!({ "contentTitleNative": "大人の漫画", "isAdult": true, "contentImage": "https://s4.anilist.co/a.jpg" });
    add(&app, json!({ "type": "manga", "pages": 10, "mediaId": "m9", "mediaData": data })).await;
    put(&app, "manga/m9/cover", picture()).await;
    assert_eq!(get(&app, "/media/manga/m9").await["isAdult"], false, "the own cover is safe");
    let found = get(&app, "/media/search?type=manga&search=%E5%A4%A7%E4%BA%BA%E3%81%AE%E6%BC%AB%E7%94%BB").await;
    assert_eq!((&found[0]["contentId"], &found[0]["isAdult"]), (&json!("m9"), &json!(true)), "the search can still hide the work");
}

#[tokio::test]
async fn a_cover_stays_apart_from_the_title() {
    let (_sources, config) = Sources::start().await;
    let folder = std::env::temp_dir().join("nihongotracker-tests").join(new_id());
    fs::create_dir_all(&folder).unwrap();
    let path = folder.join("test.db");
    let start = || app_with(Store::open(&path).unwrap(), config.clone(), Catalogue::in_memory());
    let one = start();
    let app = router(one.clone(), None);
    one.store().start_journal("one").unwrap();
    let log = add(&app, json!({ "type": "vn", "chars": 10, "mediaId": "v1" })).await;
    let own = put(&app, "vn/v1/cover", picture()).await.1["contentImage"].clone();
    // An edit sends the log with its title again.
    let address = format!("/logs/{}", log["_id"].as_str().unwrap());
    assert_eq!(call(&app, "PATCH", &address, json!({ "chars": 20 })).await.0, 200);
    one.store().journal_all(true).unwrap();
    for entry in sent(&one).iter().filter(|entry| entry["kind"] != "cover") {
        assert!(!entry.to_string().contains("/api/uploads/covers/"), "{entry}");
    }

    let two = app_with(Store::in_memory().unwrap(), config.clone(), Catalogue::in_memory());
    two.store().apply_remote(&sent(&one)).unwrap();
    let other = router(two.clone(), None);
    assert_eq!(get(&other, "/media/vn/v1").await["contentImage"], own, "the other computer gets the cover");

    // The title leaves the database with its last log.
    assert!(call(&app, "DELETE", &address, json!({})).await.0 < 300);
    assert!(one.store().title("v1", "vn").is_none());
    assert_eq!(get(&app, "/media/vn/v1").await["contentImage"], own);
    drop((app, one));
    let app = router(start(), None);
    assert_eq!(get(&app, "/media/vn/v1").await["contentImage"], own, "after a restart");
    call(&app, "DELETE", "/media/vn/v1/cover", json!({})).await;
    assert_ne!(get(&app, "/media/vn/v1").await["contentImage"], own, "the cache has the cover of the source");
    drop(app);
    let _ = fs::remove_dir_all(&folder);
}

#[tokio::test]
async fn the_picture_of_a_removed_cover_goes_later() {
    let (_sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state.clone(), None);
    let saved = put(&app, "vn/v1/cover", picture()).await.1;
    let address = saved["contentImage"].as_str().unwrap().trim_start_matches("/api").to_string();
    let exists = async || {
        let request = Request::get(format!("/api{address}")).body(Body::empty()).unwrap();
        tower::ServiceExt::oneshot(app.clone(), request).await.unwrap().status() == 200
    };
    let day = |day| NaiveDate::from_ymd_opt(2026, 3, day).unwrap();
    state.forget_unused_pictures(day(1)).unwrap();
    state.forget_unused_pictures(NaiveDate::from_ymd_opt(2026, 9, 1).unwrap()).unwrap();
    assert!(exists().await, "a used picture stays");
    call(&app, "DELETE", "/media/vn/v1/cover", json!({})).await;
    assert!(state.store().documents(Kind::Cover).next().is_none());
    state.forget_unused_pictures(day(1)).unwrap();
    state.forget_unused_pictures(day(31)).unwrap();
    assert!(exists().await);
    state.forget_unused_pictures(NaiveDate::from_ymd_opt(2026, 4, 1).unwrap()).unwrap();
    assert!(!exists().await);
}
