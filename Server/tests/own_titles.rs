//! Titles that the owner adds by hand.
use std::fs;

use axum::Router;
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::{Catalogue, Entry, Source};
use nihongotracker::log::new_id;
use nihongotracker::sources::Config;
use nihongotracker::store::{Kind, Store};
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get, new_server, server_with};

async fn create(app: &Router, body: Value) -> String {
    let (status, title) = call(app, "POST", "/own-titles", body).await;
    assert_eq!(status, 200, "{title}");
    title["contentId"].as_str().unwrap().to_string()
}

fn book(characters: Value) -> Value {
    json!({ "type": "book", "name": " 手作りの本 ", "characters": characters, "pageCount": 90, "language": "zh" })
}

fn sent(app: &App) -> Vec<Value> {
    let entries = app.store().sync_pending(1000).unwrap();
    entries.iter().map(|(_, entry)| serde_json::from_str(entry).unwrap()).collect()
}

async fn status_of(app: &Router, id: &str) -> Value {
    get(app, &format!("/media/book/{id}?username=learner")).await["mediaStatus"].clone()
}

#[tokio::test]
async fn a_title_exists_without_logs_and_asks_no_source() {
    let (sources, config) = Sources::start().await;
    let app = server_with(Store::in_memory().unwrap(), config);
    let id = create(&app, book(json!(1000))).await;
    let page = get(&app, &format!("/media/book/{id}")).await;
    assert_eq!((&page["title"]["contentTitleNative"], &page["characters"], &page["pageCount"]), (&json!("手作りの本"), &json!(1000), &json!(90)));
    assert_eq!((&page["originalLanguage"], &page["jiten"], &page["jitenDifficulty"]), (&json!("zh"), &Value::Null, &Value::Null));
    assert_eq!(get(&app, &format!("/media/book/{id}/related")).await["relations"], json!([]));

    let log = add(&app, json!({ "type": "book", "chars": 100, "mediaId": id })).await;
    let log_path = format!("/logs/{}", log["_id"].as_str().unwrap());
    assert_eq!(get(&app, &log_path).await["media"]["title"]["contentTitleNative"], "手作りの本");
    assert_eq!(call(&app, "DELETE", &log_path, json!({})).await.0, 204);
    assert_eq!(get(&app, &format!("/media/book/{id}")).await["title"]["contentTitleNative"], "手作りの本");

    let vn = create(&app, json!({ "type": "vn", "name": "手作り", "characters": null, "pageCount": 5 })).await;
    assert_eq!(get(&app, &format!("/media/vn/{vn}")).await["pageCount"], Value::Null, "only a book has pages");
    let (status, routes) = call(&app, "POST", &format!("/vn-routes/media/{vn}"), json!({ "name": "A", "type": "main" })).await;
    assert_eq!(status, 200, "{routes}");
    assert_eq!(sources.all(), Vec::<String>::new());
}

#[tokio::test]
async fn the_search_shows_an_own_title_and_the_one_of_a_source() {
    let media = json!({ "contentId": "jiten-71", "type": "book", "title": { "contentTitleNative": "手作りの本" } });
    let entry = Entry { source: Source::Jiten, media, votes: None, rating: None, trending: None, features: None, languages: vec!["ja".into()], voiced: None };
    let catalogue = Catalogue::in_memory();
    catalogue.add(vec![entry]);
    let app = router(app_with(Store::in_memory().unwrap(), Config::default(), catalogue), None);
    let id = create(&app, book(Value::Null)).await;
    let found = get(&app, "/media/search?type=book&search=%E6%89%8B%E4%BD%9C%E3%82%8A%E3%81%AE%E6%9C%AC").await;
    let ids: Vec<&str> = found.as_array().unwrap().iter().filter_map(|media| media["contentId"].as_str()).collect();
    assert_eq!(ids, [id.as_str(), "jiten-71"], "the logs can move to the title of the source");
}

#[tokio::test]
async fn checks_what_the_owner_typed() {
    let app = new_server();
    let errors = [
        (json!({ "type": "anime", "name": "A" }), "ownTitle.invalidType"),
        (json!({ "type": "vn", "name": "  " }), "ownTitle.nameRequired"),
        (json!({ "type": "vn", "name": "A", "characters": 0 }), "ownTitle.invalidLength"),
        (json!({ "type": "book", "name": "A", "pageCount": 1.5 }), "ownTitle.invalidLength"),
    ];
    for (body, code) in errors {
        let (status, error) = call(&app, "POST", "/own-titles", body).await;
        assert_eq!((status, &error["code"]), (400, &json!(code)));
    }
    assert_eq!(call(&app, "PUT", "/own-titles/v1", json!({ "name": "A" })).await.0, 404);
    assert_eq!(call(&app, "DELETE", "/own-titles/v1", json!({})).await.0, 404);
}

#[tokio::test]
async fn a_new_length_finishes_a_title_or_opens_it_again() {
    let app = new_server();
    let id = create(&app, book(json!(1000))).await;
    add(&app, json!({ "type": "book", "chars": 500, "mediaId": id })).await;
    assert_eq!(status_of(&app, &id).await, "in_progress");
    let path = format!("/own-titles/{id}");
    for (length, status) in [(json!(500), "completed"), (json!(600), "in_progress"), (Value::Null, "in_progress")] {
        let (code, title) = call(&app, "PUT", &path, book(length.clone())).await;
        assert_eq!((code, &title["characters"]), (200, &length));
        assert_eq!(status_of(&app, &id).await, status, "{length}");
    }
}

#[tokio::test]
async fn a_deleted_title_takes_its_records_with_it() {
    let app = new_server();
    let id = create(&app, book(json!(1000))).await;
    let log = add(&app, json!({ "type": "book", "chars": 100, "mediaId": id })).await;
    let path = format!("/own-titles/{id}");
    let (status, error) = call(&app, "DELETE", &path, json!({})).await;
    assert_eq!((status, &error["code"]), (409, &json!("ownTitle.hasLogs")));

    let (_, list) = call(&app, "POST", "/lists", json!({ "title": "A" })).await;
    let list = list["list"]["_id"].as_str().or(list["_id"].as_str()).unwrap().to_string();
    let entry = json!({ "mediaId": id, "mediaType": "book" });
    assert!(call(&app, "POST", &format!("/lists/{list}/entries"), entry).await.0 < 300);
    call(&app, "PUT", &format!("/media/book/{id}/nicknames"), json!({ "nicknames": ["手"] })).await;
    let log_path = format!("/logs/{}", log["_id"].as_str().unwrap());
    assert_eq!(call(&app, "DELETE", &log_path, json!({})).await.0, 204);
    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 204);
    assert_eq!(call(&app, "GET", &format!("/media/book/{id}"), Value::Null).await.0, 404);
    assert_eq!(get(&app, &format!("/lists/{list}")).await.to_string().matches(&id).count(), 0);
    assert_eq!(get(&app, "/media/matches?search=%E6%89%8B").await, json!([]));

    // A log that comes back brings the title.
    let ids = json!({ "ids": [log["_id"]] });
    assert_eq!(call(&app, "POST", "/logs/deleted/restore", ids).await.0, 200);
    let page = get(&app, &format!("/media/book/{id}")).await;
    assert_eq!((&page["title"]["contentTitleNative"], &page["characters"]), (&json!("手作りの本"), &json!(1000)));
    assert_eq!(call(&app, "PUT", &path, book(json!(50))).await.0, 200, "the owner can still change it");
}

#[tokio::test]
async fn keeps_a_title_after_a_restart_and_on_the_other_computer() {
    let folder = std::env::temp_dir().join("nihongotracker-tests").join(new_id());
    fs::create_dir_all(&folder).unwrap();
    let path = folder.join("test.db");
    let start = || app_with(Store::open(&path).unwrap(), Config::default(), Catalogue::in_memory());
    let one = start();
    one.store().start_journal("one").unwrap();
    let app = router(one.clone(), None);
    let id = create(&app, book(json!(1000))).await;
    let two = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
    two.store().apply_remote(&sent(&one)).unwrap();
    let other = router(two.clone(), None);
    let name = async |app: &Router| get(app, &format!("/media/book/{id}")).await["title"]["contentTitleNative"].clone();
    assert_eq!(name(&other).await, "手作りの本");

    add(&app, json!({ "type": "book", "chars": 100, "mediaId": id })).await;
    one.store().journal_all(true).unwrap();
    assert!(sent(&one).iter().all(|entry| entry["t"] != "media"), "the record is the title");
    two.store().apply_remote(&sent(&one)).unwrap();
    assert_eq!(two.store().document(Kind::OwnTitle, &id), one.store().document(Kind::OwnTitle, &id));
    assert_eq!(two.store().all_media().count(), 1);

    drop((app, one));
    let one = start();
    let app = router(one.clone(), None);
    assert_eq!(name(&app).await, "手作りの本");
    drop((app, one));
    let _ = fs::remove_dir_all(&folder);
}
