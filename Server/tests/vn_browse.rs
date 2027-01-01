//! Browse for visual novels, which asks VNDB.

use std::fs;

use axum::Router;
use crate::common::sources::Sources;
use crate::common::{app_with, call, get};
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::new_id;
use nihongotracker::store::Store;
use serde_json::{json, Value};

async fn online() -> (Sources, App, Router) {
    let (sources, config) = Sources::start().await;
    let app = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    (sources, app.clone(), router(app, None))
}

async fn shown(page: &Router, query: &str) -> Value {
    get(page, &format!("/media/browse/vns?{query}")).await
}

fn ids(found: &Value) -> Vec<&str> {
    found["items"].as_array().unwrap().iter().map(|item| item["contentId"].as_str().unwrap()).collect()
}

/// The request for the VNs, without the one that asks which of them are adult.
fn asked(sources: &Sources) -> String {
    sources.all().into_iter().find(|request| request.contains("length_minutes")).expect("a request for VNs")
}

#[tokio::test]
async fn vndb_checks_the_filters() {
    let (sources, _, page) = online().await;
    let found = shown(&page, "tags=g5&not-tags=g6&developers=p1&writers=s5&not-traits=i3&length=1,3&voiced=full,partial&from=2010&to=2012&age=all").await;
    assert_eq!(ids(&found), ["v1", "v2"]);
    let requests = sources.all();
    assert_eq!(requests.len(), 1, "the age filter already tells which VNs are adult");
    for filter in [
        r#"["tag","=",["g5",0,0]]"#,
        r#"["tag","!=",["g6",2,0]]"#,
        r#"["developer","=",["id","=","p1"]]"#,
        r#"["staff","=",["and",["id","=","s5"],["role","=","scenario"]]]"#,
        r#"["character","!=",["trait","=",["i3",2]]]"#,
        r#"["or",["length","=",1],["length","=",3]]"#,
        r#"["and",["release","=",["voiced","=",3]],["release","!=",["voiced","=",4]]]"#,
        r#"["released",">=","2010-01-01"],["released","<=","2012"]"#,
        r#"["release","!=",["or",["has_ero","=",1],["minage",">=",18]]]"#,
    ] {
        assert!(requests[0].contains(filter), "{filter} is not in {}", requests[0]);
    }
    shown(&page, "tags=g5&not-tags=g6&developers=p1&writers=s5&not-traits=i3&length=1,3&voiced=full,partial&from=2010&to=2012&age=all").await;
    assert_eq!(sources.all().len(), 0, "the server keeps the answer");
    assert_eq!(call(&page, "GET", "/media/browse/vns?developers=x", json!({})).await.0, 400);
}

#[tokio::test]
async fn finds_a_tag_by_its_name() {
    let (sources, app, page) = online().await;
    shown(&page, "tags=cats").await;
    assert!(asked(&sources).contains(r#"["g7",0,0]"#), "the name must be equal");
    assert_eq!(shown(&page, "tags=No%20such%20tag").await["items"], json!([]));
    sources.all();
    shown(&page, "not-tags=No%20such%20tag").await;
    assert!(!asked(&sources).contains("\"tag\""));
    app.refresh_catalogue().await;
    sources.all();
    shown(&page, "tags=Drama").await;
    let requests = sources.all();
    assert!(requests.iter().all(|request| !request.starts_with("/vndb/tag")), "the catalogue knows it");
    assert!(requests.iter().any(|request| request.contains(r#"["g1",0,0]"#)));
}

#[tokio::test]
async fn the_difficulty_needs_no_request_to_jiten() {
    let (sources, app, page) = online().await;
    assert_eq!(shown(&page, "sort=easiest").await["items"], json!([]), "Jiten did not answer yet");
    assert_eq!(shown(&page, "").await["items"][0]["jitenDifficulty"], Value::Null);
    app.refresh_catalogue().await;
    sources.all();
    for (query, expected) in [
        ("sort=easiest", vec!["v2"]), ("sort=trending", vec!["v2"]), ("levels=beginner", vec!["v2"]), ("levels=expert", vec![]),
        ("levels=beginner&q=neko", vec!["v2"]), ("levels=beginner&sort=hardest&q=neko", vec!["v2"]), ("q=neko", vec!["v1", "v2"]),
    ] {
        assert_eq!(ids(&shown(&page, query).await), expected, "{query}");
    }
    assert_eq!(shown(&page, "levels=beginner").await["items"][0]["jitenDifficulty"], 1.5);
    assert!(sources.all().iter().all(|request| !request.starts_with("/jiten")));
}

#[tokio::test]
async fn an_older_catalogue_reads_the_difficulties_at_once() {
    let (sources, config) = Sources::start().await;
    let file = std::env::temp_dir().join(format!("nihongotracker-{}", new_id())).join("catalogue.db");
    let open = || app_with(Store::in_memory().unwrap(), config.clone(), Catalogue::open(&file));
    open().refresh_catalogue().await;
    assert_eq!(ids(&shown(&router(open(), None), "sort=easiest").await), ["v2"], "the file keeps the list");
    rusqlite::Connection::open(&file).unwrap().execute_batch("DROP TABLE difficulties; UPDATE refreshes SET source = 'jiten' WHERE source LIKE 'jiten%'").unwrap();
    let app = open();
    sources.all();
    app.refresh_catalogue().await;
    let requests = sources.all();
    assert!(!requests.is_empty() && requests.iter().all(|request| request.starts_with("/jiten")), "{requests:?}");
    assert_eq!(ids(&shown(&router(app, None), "sort=easiest").await), ["v2"]);
    let _ = fs::remove_dir_all(file.parent().unwrap());
}

#[tokio::test]
async fn offers_the_values_of_a_filter() {
    let (sources, app, page) = online().await;
    let options = async |query: &str| get(&page, &format!("/media/browse/vns/options?{query}")).await["items"].clone();
    let names = |found: &Value| found.as_array().unwrap().iter().map(|item| item["name"].as_str().unwrap().to_string()).collect::<Vec<_>>();
    assert_eq!(names(&options("kind=tags&q=cats").await), ["Cats at Sea", "Cats", "Cats in Bed"]);
    assert_eq!(options("kind=traits&q=tsun").await, json!([{ "id": "i3", "name": "Tsundere", "group": "Personality" }]));
    assert_eq!(names(&options("kind=writers&q=neko").await), ["猫太郎"], "one person can have several names");
    assert_eq!(options("kind=tags").await, json!([]));
    app.refresh_catalogue().await;
    assert_eq!(names(&options("kind=tags").await), ["Drama"]);

    let form = "--x\r\ncontent-disposition: form-data; name=\"hideAdultFromSearch\"\r\n\r\ntrue\r\n--x--\r\n";
    let request = axum::http::Request::put("/api/users").header("content-type", "multipart/form-data; boundary=x");
    crate::common::send(&page, request.body(form.to_string().into()).unwrap()).await;
    assert_eq!(names(&options("kind=tags&q=cats").await), ["Cats at Sea", "Cats"]);
    assert_eq!(names(&options("kind=tags&q=cats&age=adult").await), ["Cats at Sea", "Cats", "Cats in Bed"]);
    sources.all();
    shown(&page, "").await;
    assert!(asked(&sources).contains(r#"["release","!=",["or",["has_ero""#));
    assert_eq!(call(&page, "GET", "/media/browse/vns/options?kind=x", json!({})).await.0, 400);

    sources.set_down(true);
    let (status, error) = call(&page, "GET", "/media/browse/vns?tags=g5", json!({})).await;
    assert_eq!((status, &error["code"]), (502, &json!("media.sourceUnavailable")));
}
