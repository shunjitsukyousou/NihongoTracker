//! The nicknames of titles.
use std::fs;

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, encode, get, server_with};
use axum::Router;
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::new_id;
use nihongotracker::store::{Kind, Store};
use serde_json::{json, Value};

async fn name(app: &Router, title: &str, nicknames: Value) -> (u16, Value) {
    call(app, "PUT", &format!("/media/{title}/nicknames"), json!({ "nicknames": nicknames })).await
}

fn titles(list: &Value) -> Vec<String> {
    let title = |item: &Value| format!("{}/{}", item["type"].as_str().unwrap(), item["contentId"].as_str().unwrap());
    list.as_array().unwrap().iter().map(title).collect()
}

async fn find(app: &Router, text: &str) -> Vec<String> {
    titles(&get(app, &format!("/media/multi-search?search={}", encode(text))).await)
}

#[tokio::test]
async fn finds_titles_by_their_nicknames() {
    let (_sources, config) = Sources::start().await;
    let app = server_with(Store::in_memory().unwrap(), config);
    let book = json!({ "contentTitleNative": "吾輩は猫である" });
    let log = add(&app, json!({ "type": "book", "pages": 10, "mediaId": "b1", "mediaData": book, "description": "x" })).await;
    add(&app, json!({ "type": "audio", "time": 10, "description": "other" })).await;

    assert_eq!(get(&app, "/media/book/b1").await["nicknames"], json!([]));
    let saved = name(&app, "book/b1", json!(["  Wagaya  Cat ", "wagaya cat", "", "ニャン"])).await;
    assert_eq!(saved, (200, json!({ "nicknames": ["Wagaya Cat", "ニャン"] })));
    let page = get(&app, "/media/book/b1").await;
    assert_eq!((&page["nicknames"], &page["title"]["contentTitleNative"]), (&saved.1["nicknames"], &json!("吾輩は猫である")));

    // Two titles can have the same nickname. This one has no log.
    assert_eq!(name(&app, "vn/v2", json!(["wagaya cat"])).await.0, 200);
    let mut found = find(&app, "wagaya cat").await;
    found.truncate(2);
    found.sort();
    assert_eq!(found, ["book/b1", "vn/v2"], "the nicknames come before the results of the sources");
    let form = get(&app, "/media/search?type=book&search=%E3%81%AB%E3%82%83%E3%82%93").await;
    assert_eq!((&form[0]["contentId"], &form[0]["title"]["contentTitleNative"]), (&json!("b1"), &json!("吾輩は猫である")));

    assert_eq!(get(&app, "/media/matches?search=WAGAYA").await, json!(["book:b1", "vn:v2"]));
    for field in ["search", "mediaTitle"] {
        let logs = get(&app, &format!("/users/learner/logs?{field}=wagaya")).await;
        assert_eq!((logs.as_array().unwrap().len(), &logs[0]["_id"]), (1, &log["_id"]));
    }

    assert_eq!(name(&app, "book/b1", json!([])).await, (200, json!({ "nicknames": [] })));
    assert_eq!(get(&app, "/media/matches?search=wagaya").await, json!(["vn:v2"]));
}

#[tokio::test]
async fn refuses_wrong_nicknames() {
    let (_sources, config) = Sources::start().await;
    let app = server_with(Store::in_memory().unwrap(), config);
    for wrong in [json!("a"), json!([5]), Value::Null] {
        assert_eq!(name(&app, "vn/v1", wrong).await.0, 400);
    }
    let many: Vec<String> = (0..11).map(|number| format!("name {number}")).collect();
    for wrong in [json!(many), json!(["x".repeat(61)])] {
        let (status, error) = name(&app, "vn/v1", wrong).await;
        assert_eq!((status, &error["code"]), (400, &json!("media.nicknameLimit")));
    }
    assert_eq!(name(&app, "audio/1", json!(["a"])).await.0, 400);
    assert_eq!(name(&app, "vn/v99", json!(["a"])).await.0, 404);
}

#[tokio::test]
async fn a_nickname_outlives_the_logs_and_the_cache() {
    let (sources, config) = Sources::start().await;
    let folder = std::env::temp_dir().join("nihongotracker-tests").join(new_id());
    fs::create_dir_all(&folder).unwrap();
    let start = || server_with(Store::open(&folder.join("test.db")).unwrap(), config.clone());
    let app = start();
    let log = add(&app, json!({ "type": "vn", "chars": 10, "mediaId": "v1" })).await;
    assert_eq!(name(&app, "vn/v1", json!(["nukige"])).await.0, 200);
    call(&app, "DELETE", &format!("/logs/{}", log["_id"].as_str().unwrap()), json!({})).await;
    assert_eq!(find(&app, "nukige").await[0], "vn/v1", "a title without a log");

    sources.set_down(true);
    assert_eq!(find(&start(), "nukige").await, ["vn/v1"], "the cache has the title");
    fs::write(folder.join("cache/titles.db"), "This is not a database. ".repeat(200)).unwrap();
    sources.set_down(false);
    let app = start();
    sources.all();
    for (kind, text) in [("anime", "nukige"), ("anime", "other")] {
        get(&app, &format!("/media/search?type={kind}&search={text}")).await;
    }
    assert_eq!(sources.take("/vndb"), 0, "only a search for the nickname reads the title");
    assert_eq!(find(&app, "nukige").await[0], "vn/v1", "a lost cache fills again");
    let _ = fs::remove_dir_all(&folder);
}

#[tokio::test]
async fn nicknames_sync() {
    let (_sources, config) = Sources::start().await;
    let computer = || app_with(Store::in_memory().unwrap(), config.clone(), Catalogue::in_memory());
    let (one, two) = (computer(), computer());
    let (app, other) = (router(one.clone(), None), router(two.clone(), None));
    one.store().start_journal("one").unwrap();
    let send = || {
        let entries = one.store().sync_pending(1000).unwrap();
        let entries: Vec<Value> = entries.iter().map(|(_, entry)| serde_json::from_str(entry).unwrap()).collect();
        two.store().apply_remote(&entries).unwrap();
        entries.len()
    };
    name(&app, "vn/v1", json!(["nukige"])).await;
    name(&app, "vn/v1", json!(["nukige"])).await;
    assert_eq!(send(), 1, "the same nicknames are no change");
    assert_eq!(find(&other, "nukige").await[0], "vn/v1", "the other computer did not know the title");
    assert_eq!(get(&other, "/media/vn/v1").await["nicknames"], json!(["nukige"]));
    name(&app, "vn/v1", json!([])).await;
    send();
    assert!(two.store().documents(Kind::Nicknames).next().is_none());
}
