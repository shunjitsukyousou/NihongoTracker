//! Compares Browse, the recommendations, and the rules of the imports with the results of the
//! TypeScript server.

use axum::Router;
use chrono::{Duration, Utc};
use crate::common::{app_with, call, get};
use nihongotracker::api::router;
use nihongotracker::catalogue::{Catalogue, Entry};
use nihongotracker::log::{new_id, Log};
use nihongotracker::sources::{anilist, vndb, Config};
use nihongotracker::store::{Change, Store};
use serde_json::{json, Value};
use std::sync::LazyLock;

/// Each test server needs the titles, so read the large file only once.
static DATA: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("fixtures/discovery.json")).unwrap());
static ENTRIES: LazyLock<Vec<Entry>> = LazyLock::new(|| {
    let entry = |mut row: Value| {
        row["source"] = row["catalogue"].take();
        serde_json::from_value::<Entry>(row).unwrap()
    };
    rows("entries").into_iter().map(entry).collect()
});

fn rows(name: &str) -> Vec<Value> {
    DATA[name].as_array().unwrap().clone()
}

fn catalogue() -> Catalogue {
    let catalogue = Catalogue::in_memory();
    catalogue.add(ENTRIES.clone());
    catalogue
}

fn server(logs: Vec<Log>) -> Router {
    let mut store = Store::in_memory().unwrap();
    store.apply(logs.into_iter().map(|log| Change::PutLog(Box::new(log))).collect()).unwrap();
    router(app_with(store, Config::default(), catalogue()), None)
}

/// The TypeScript server leaves out fields without a value, and whole numbers have no type in JSON.
fn plain(value: &Value) -> Value {
    match value {
        Value::Object(fields) => {
            fields.iter().filter(|(_, value)| !value.is_null()).map(|(name, value)| (name.clone(), plain(value))).collect()
        }
        Value::Array(items) => items.iter().map(plain).collect(),
        Value::Number(number) => json!((number.as_f64().unwrap() * 1e9).round() / 1e9),
        value => value.clone(),
    }
}

async fn check(app: &Router, row: &Value) {
    let path = row[0].as_str().unwrap();
    let found = get(app, &path.replace(' ', "%20")).await;
    assert_eq!(plain(&found), plain(&row[2]), "{path} {}", row[1]);
}

#[test]
fn popularity_is_the_same() {
    let catalogue = catalogue().snapshot();
    for row in rows("popularity") {
        let found = catalogue.popularity(row[0].as_str().unwrap(), row[1].as_str().unwrap());
        assert!((found - row[2].as_f64().unwrap()).abs() < 1e-9, "{row}: {found}");
    }
}

#[test]
fn features_are_the_same() {
    for row in rows("anilist") {
        assert_eq!(plain(&json!(anilist::features(&row[0]))), plain(&row[2]), "{}", row[0]["id"]);
    }
    for row in rows("vndb") {
        assert_eq!(plain(&json!(vndb::features(&row[0], vndb::cast(&row[0])))), plain(&row[1]), "{}", row[0]["id"]);
    }
}

#[tokio::test]
async fn browse_is_the_same() {
    let all = server(Vec::new());
    let safe = server(Vec::new());
    let mut form = String::new();
    form.push_str("--x\r\ncontent-disposition: form-data; name=\"hideAdultFromSearch\"\r\n\r\ntrue\r\n--x--\r\n");
    let request = axum::http::Request::put("/api/users").header("content-type", "multipart/form-data; boundary=x");
    let (status, user) = crate::common::send(&safe, request.body(form.into()).unwrap()).await;
    assert_eq!((status, &user["settings"]["hideAdultFromSearch"]), (200, &json!(true)));
    for row in rows("browse") {
        check(if row[1] == true { &safe } else { &all }, &row).await;
    }
}

#[tokio::test]
async fn level_recommendations_are_the_same() {
    for row in rows("level") {
        let xp = row[1].as_i64().unwrap();
        let log = Log { id: new_id(), kind: "reading".into(), xp, date: Utc::now() - Duration::days(400), ..Log::default() };
        check(&server(if xp > 0 { vec![log] } else { Vec::new() }), &row).await;
    }
}

#[tokio::test]
async fn taste_recommendations_are_the_same() {
    for row in rows("taste") {
        let log = |log: &Value| Log {
            id: new_id(),
            kind: log["type"].as_str().unwrap().into(),
            media_id: log["mediaId"].as_str().map(String::from),
            time: log["time"].as_f64(),
            date: Utc::now(),
            ..Log::default()
        };
        check(&server(row[1].as_array().unwrap().iter().map(log).collect()), &row).await;
    }
}

#[tokio::test]
async fn hides_a_title_from_the_recommendations() {
    let app = server(vec![Log {
        id: new_id(), kind: "vn".into(), media_id: Some("v3".into()), time: Some(60.0), date: Utc::now(), ..Log::default()
    }]);
    let first = |found: Value| found["items"][0]["contentId"].as_str().unwrap().to_string();
    let (level, taste) = ("/media-recommendations/level?types=vn", "/media-recommendations/taste?type=vn");
    for path in [level, taste] {
        let id = first(get(&app, path).await);
        let body = json!({ "mediaType": "vn", "mediaId": id });
        assert_eq!(call(&app, "POST", "/media-recommendations/level/dismissals", body).await.0, 204);
        assert_ne!(first(get(&app, path).await), id);
        assert_eq!(call(&app, "DELETE", &format!("/media-recommendations/level/dismissals/vn/{id}"), json!({})).await.0, 204);
        assert_eq!(first(get(&app, path).await), id);
    }
    let invalid = json!({ "mediaType": "video", "mediaId": "1" });
    let (status, error) = call(&app, "POST", "/media-recommendations/level/dismissals", invalid).await;
    assert_eq!((status, &error["code"]), (400, &json!("levelRecommendations.invalidMedia")));
    assert_eq!(call(&app, "GET", "/media-recommendations/taste?minScore=11", json!({})).await.0, 400);
    assert_eq!(call(&app, "GET", "/media-recommendations/taste?type=book", json!({})).await.0, 400);
    assert_eq!(call(&app, "GET", "/media-recommendations/taste?genres=a,b,c,d,e,f", json!({})).await.0, 400);

    let listed = json!(first(get(&app, taste).await));
    let body = json!({ "type": "vn", "mediaId": listed, "status": "planning" });
    call(&app, "POST", "/users/media/status", body).await;
    let ids = |found: Value| found["items"].as_array().unwrap().iter().map(|item| item["contentId"].clone()).collect::<Vec<_>>();
    assert!(ids(get(&app, &format!("{taste}&limit=30")).await).contains(&listed));
    assert!(!ids(get(&app, &format!("{taste}&limit=30&hideListed=true")).await).contains(&listed));
}

#[tokio::test]
async fn finds_the_titles_with_all_chosen_tags() {
    let app = server(Vec::new());
    let expected = |names: &[&str]| {
        let has = |entry: &Value, name: &&str| entry["features"]["tags"].as_array().is_some_and(|tags| tags.iter().any(|tag| tag["name"] == *name));
        let mut ids: Vec<String> = rows("entries").iter()
            .filter(|entry| entry["media"]["type"] == "vn" && names.iter().all(|name| has(entry, name)))
            .map(|entry| entry["media"]["contentId"].as_str().unwrap().to_string()).collect();
        ids.sort();
        ids
    };
    for (query, names) in [("Twins", vec!["Twins"]), ("Twins%7CTime%20Travel", vec!["Twins", "Time Travel"])] {
        let found = get(&app, &format!("/media/browse?types=vn&limit=48&tags={query}")).await;
        let mut ids: Vec<String> = found["items"].as_array().unwrap().iter().map(|item| item["contentId"].as_str().unwrap().to_string()).collect();
        ids.sort();
        assert!(!ids.is_empty(), "{query}");
        assert_eq!(ids, expected(&names), "{query}");
    }
    let unknown = get(&app, "/media/browse?types=vn&tags=Twins%7CNo%20such%20tag").await;
    assert_eq!(unknown["items"], json!([]));
}

#[tokio::test]
async fn searches_the_catalogue_without_a_connection() {
    let app = server(Vec::new());
    let found = get(&app, "/media/browse?q=Monogatari%2012&types=vn").await;
    assert_eq!(found["items"][0]["contentId"], "v12");
    assert!(found["items"][0]["genres"].is_array() && found["items"][0]["year"].is_i64());
    assert_eq!(get(&app, "/media/search?type=vn&search=Monogatari%2012").await[0]["contentId"], "v12");
    assert_eq!(get(&app, "/media/vn/v12").await["contentId"], "v12", "the page also works");
    let log = crate::common::add(&app, json!({ "type": "vn", "time": 60, "mediaId": "v12" })).await;
    assert_eq!(log["mediaId"], "v12");
    let item = get(&app, "/media/browse?q=Monogatari%2012&types=vn").await["items"][0].clone();
    assert_eq!(item["readers"], 1);
    assert!(item.get("reviewCount").is_none(), "{item}");
}
