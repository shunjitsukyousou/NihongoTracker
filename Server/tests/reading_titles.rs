//! The titles of free reading, from the name or the link of a log.
use axum::Router;
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::{new_id, Log};
use nihongotracker::reading_titles::add_missing;
use nihongotracker::store::{Change, Kind, Store};
use nihongotracker::user::ensure_owner;
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, encode, get, new_server, server, server_with};

async fn list(app: &Router) -> Vec<Value> {
    get(app, "/users/learner/immersionlist").await["reading"].as_array().unwrap().clone()
}

fn named(name: &str) -> Value {
    json!({ "type": "reading", "time": 10, "chars": 1000, "mediaTitle": name, "description": name })
}

fn old(name: &str, language: Option<&str>) -> Change {
    let language = language.map(String::from);
    Change::PutLog(Box::new(Log { id: new_id(), kind: "reading".into(), description: name.into(), time: Some(5.0), language, ..Log::default() }))
}

#[tokio::test]
async fn logs_with_the_same_name_share_a_title() {
    let app = new_server();
    let first = add(&app, named("青空の記事")).await;
    let second = add(&app, named(" 青空の記事 ")).await;
    assert_eq!(first["mediaId"], second["mediaId"]);
    add(&app, json!({ "type": "reading", "time": 5 })).await;
    let titles = list(&app).await;
    assert_eq!(titles.len(), 1, "a log without a name has no title");
    assert_eq!((&titles[0]["title"]["contentTitleNative"], &titles[0]["logCount"], &titles[0]["mediaStatus"]), (&json!("青空の記事"), &json!(2), &json!("in_progress")));

    let id = first["mediaId"].as_str().unwrap();
    assert_eq!(get(&app, &format!("/media/reading/{id}")).await["title"]["contentTitleNative"], "青空の記事");
    let shown = get(&app, &format!("/logs/{}", first["_id"].as_str().unwrap())).await;
    assert_eq!(shown["description"], "青空の記事");
    let found = get(&app, &format!("/media/search?type=reading&search={}", encode("青空"))).await;
    assert_eq!(found[0]["contentId"], id);
    let found = get(&app, &format!("/media/multi-search?search={}", encode("青空"))).await;
    assert_eq!(found[0]["contentId"], id);

    // A new name of the title stays, also when the owner types the old one.
    let body = json!({ "name": "新しい名前", "author": "猫" });
    let (status, title) = call(&app, "PUT", &format!("/own-titles/{id}"), body).await;
    assert_eq!((status, &title["authors"]), (200, &json!(["猫"])));
    assert_eq!(add(&app, named("青空の記事")).await["mediaId"], id);
    assert_eq!(list(&app).await.len(), 1);
}

#[tokio::test]
async fn old_logs_get_the_same_title_on_all_computers() {
    let ids = [(); 2].map(|_| {
        let mut store = Store::in_memory().unwrap();
        ensure_owner(&mut store, None).unwrap();
        store.apply(vec![old("記事", Some("zh")), old("記事", None), old("本", None), old("", None)]).unwrap();
        add_missing(&mut store).unwrap();
        add_missing(&mut store).unwrap();
        assert_eq!(store.logs().filter(|log| log.media_id.is_some()).count(), 3);
        store.documents(Kind::OwnTitle).map(|title| title["contentId"].as_str().unwrap().to_string()).collect::<Vec<_>>()
    });
    assert_eq!(ids[0].len(), 2);
    assert_eq!(ids[0], ids[1]);
}

#[tokio::test]
async fn a_changed_type_gives_a_title() {
    let app = server(Store::in_memory().unwrap());
    let log = add(&app, json!({ "type": "audio", "time": 5, "mediaTitle": "記事" })).await;
    let path = format!("/logs/{}", log["_id"].as_str().unwrap());
    let (status, log) = call(&app, "PATCH", &path, json!({ "type": "reading" })).await;
    assert_eq!(status, 200, "{log}");
    assert!(log["mediaId"].is_string());
    assert_eq!(list(&app).await.len(), 1);
}

#[tokio::test]
async fn a_link_gives_the_name_the_cover_and_the_site() {
    let (sources, config) = Sources::start().await;
    let base = config.anilist.replace("/anilist", "");
    let app = server_with(Store::in_memory().unwrap(), config);
    let link = format!("{base}/page?utm_source=x#top");
    let preview = get(&app, &format!("/media/utils/link?url={}", encode(&link))).await;
    assert_eq!((&preview["title"]["contentTitleNative"], &preview["contentImage"]), (&json!("猫の記事"), &json!(format!("{base}/cover.png"))));
    assert_eq!((&preview["authors"], &preview["contentId"]), (&json!(["127.0.0.1"]), &json!("")));

    let first = add(&app, named(&link)).await;
    assert_eq!(sources.take("/page"), 1, "the save uses the answer of the form");
    let title = list(&app).await.remove(0);
    assert_eq!((&title["title"]["contentTitleNative"], &title["authors"]), (&json!("猫の記事"), &json!(["127.0.0.1"])));
    assert!(title["contentImage"].as_str().unwrap().starts_with("/api/uploads/covers/"));
    assert_eq!(title["link"], format!("{base}/page"));

    // The form sends the name, the link, and the author that the owner typed.
    let mut again = named("猫の記事");
    (again["mediaLink"], again["mediaAuthor"]) = (json!(link), json!(" 夏目 "));
    assert_eq!(add(&app, again).await["mediaId"], first["mediaId"]);
    let title = list(&app).await.remove(0);
    assert_eq!((&title["authors"], &title["logCount"]), (&json!(["夏目"]), &json!(2)));
    let known = get(&app, &format!("/media/utils/link?url={}", encode(&link))).await;
    assert_eq!((&known["contentId"], &known["authors"]), (&first["mediaId"], &json!(["夏目"])));

    let mut moved = named("別の名前");
    (moved["mediaLink"], moved["mediaAuthor"]) = (json!(format!("{base}/moved")), json!("犬"));
    let moved = add(&app, moved).await;
    let page = get(&app, &format!("/media/reading/{}", moved["mediaId"].as_str().unwrap())).await;
    assert_eq!((&page["title"]["contentTitleNative"], &page["authors"]), (&json!("別の名前"), &json!(["犬"])), "typed values win");
    assert!(page["contentImage"].is_string());
}

#[tokio::test]
async fn a_page_that_does_not_answer_gets_its_name_later() {
    let (sources, config) = Sources::start().await;
    let link = config.anilist.replace("/anilist", "/page");
    let inner = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(inner.clone(), None);
    sources.set_down(true);
    add(&app, named(&link)).await;
    let path = format!("/media/utils/link?url={}", encode(&link));
    assert_eq!(call(&app, "GET", &path, Value::Null).await.1["contentId"].as_str().map(|id| id.starts_with("own-")), Some(true));
    assert_eq!(list(&app).await[0]["title"]["contentTitleNative"], link);
    sources.set_down(false);
    inner.repair().await;
    let title = list(&app).await.remove(0);
    assert_eq!(title["title"]["contentTitleNative"], "猫の記事");
    assert!(title["contentImage"].is_string());
    let (status, error) = call(&app, "GET", &format!("/media/utils/link?url={}", encode("https://")), Value::Null).await;
    assert_eq!((status, &error["code"]), (404, &json!("media.linkNotRead")));
}
