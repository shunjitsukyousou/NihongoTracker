//! The page of a series, with the titles of both sources and the ones of the owner.
use axum::Router;
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::store::Store;
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get};

async fn start() -> (Sources, Router) {
    let (sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    (sources, router(state, None))
}

fn ids<'a>(series: &'a Value, field: &str) -> Vec<&'a str> {
    series[field].as_array().unwrap_or_else(|| panic!("{series}")).iter().map(|title| title["contentId"].as_str().unwrap()).collect()
}

#[tokio::test]
async fn counts_the_whole_series() {
    let (sources, app) = start().await;
    add(&app, json!({ "type": "anime", "episodes": 4, "time": 96, "mediaId": "1", "date": "2026-03-01T12:00:00.000Z" })).await;
    add(&app, json!({ "type": "light-novel", "chars": 9000, "time": 60, "mediaId": "21", "date": "2026-04-01T12:00:00.000Z" })).await;
    add(&app, json!({ "type": "anime", "episodes": 1, "time": 24, "mediaId": "3" })).await;
    call(&app, "POST", "/users/media/status", json!({ "type": "anime", "mediaId": "1", "status": "completed" })).await;

    let series = get(&app, "/series/anime/2").await;
    assert_eq!(ids(&series, "titles"), ["21", "1", "30", "2"], "the order of the release");
    let types: Vec<_> = series["titles"].as_array().unwrap().iter().map(|title| title["type"].as_str().unwrap()).collect();
    assert_eq!(types, ["light-novel", "anime", "movie", "anime"]);
    let total = &series["total"];
    let numbers = ["minutes", "chars", "episodes", "logs", "titles", "finished"].map(|name| total[name].as_i64().unwrap());
    assert_eq!(numbers, [156, 9000, 4, 2, 4, 1]);
    assert_eq!((&total["firstLogDate"], &total["lastLogDate"]), (&json!("2026-03-01T12:00:00.000Z"), &json!("2026-04-01T12:00:00.000Z")));
    assert_eq!((&series["isIncomplete"], &series["hasMore"]), (&json!(false), &json!(false)));
    assert_eq!(series["titles"][1]["released"], "2020-04");
    assert_eq!((&series["titles"][0]["firstReadSpeed"], &series["titles"][1]["firstReadSpeed"]), (&json!(9000), &Value::Null));

    // The next page of the series asks no source.
    sources.set_down(true);
    assert_eq!(ids(&get(&app, "/series/anime/1").await, "titles"), ["21", "1", "30", "2"]);
}

#[tokio::test]
async fn follows_vndb_and_works_without_a_source() {
    let (sources, app) = start().await;
    assert_eq!(ids(&get(&app, "/series/vn/v1").await, "titles"), ["v1", "v2"], "the relations of fans do not count");

    add(&app, json!({ "type": "anime", "time": 24, "mediaId": "1" })).await;
    sources.set_down(true);
    let series = get(&app, "/series/anime/1").await;
    assert_eq!((ids(&series, "titles"), &series["isIncomplete"]), (vec!["1"], &json!(true)));
    assert_eq!(series["total"]["minutes"], 24);
}

#[tokio::test]
async fn the_owner_changes_a_series() {
    let (_, app) = start().await;
    add(&app, json!({ "type": "book", "time": 30, "mediaId": "abc", "mediaData": { "contentTitleNative": "猫の本" } })).await;
    let titles = "/series/anime/1/titles";
    let (status, series) = call(&app, "POST", titles, json!({ "type": "book", "mediaId": "abc" })).await;
    assert_eq!((status, ids(&series, "titles")), (200, vec!["21", "1", "30", "2", "abc"]));
    // A visual novel brings its own series.
    let (_, series) = call(&app, "POST", titles, json!({ "type": "vn", "mediaId": "v2" })).await;
    assert_eq!(ids(&series, "titles"), ["v1", "21", "1", "30", "2", "v2", "abc"]);
    assert_eq!(ids(&get(&app, "/series/book/abc").await, "titles").len(), 7);

    let (_, series) = call(&app, "DELETE", &format!("{titles}/vn/v2"), Value::Null).await;
    assert_eq!((ids(&series, "titles"), ids(&series, "removed")), (vec!["21", "1", "30", "2", "abc"], vec![]));
    let (_, series) = call(&app, "DELETE", &format!("{titles}/movie/30"), Value::Null).await;
    assert_eq!((ids(&series, "titles"), ids(&series, "removed")), (vec!["21", "1", "2", "abc"], vec!["30"]));
    let alone = get(&app, "/series/movie/30").await;
    assert_eq!((ids(&alone, "titles"), &alone["isRemoved"]), (vec!["30"], &json!(true)));
    let (_, series) = call(&app, "POST", titles, json!({ "type": "movie", "mediaId": "30" })).await;
    assert_eq!((ids(&series, "titles").len(), ids(&series, "removed")), (5, vec![]));

    let (status, _) = call(&app, "GET", "/series/other/1", Value::Null).await;
    assert_eq!(status, 404);
}

#[tokio::test]
async fn the_speed_has_only_the_first_read() {
    let (_, app) = start().await;
    let read = |chars: Value, time: Value| json!({ "type": "book", "chars": chars, "time": time, "mediaId": "abc", "mediaData": { "contentTitleNative": "猫の本" } });
    add(&app, read(json!(6000), json!(60))).await;
    add(&app, read(json!(3000), json!(30))).await;
    // A log without a time has no speed.
    add(&app, read(json!(50000), Value::Null)).await;
    call(&app, "POST", "/users/media/status", json!({ "type": "book", "mediaId": "abc", "status": "completed" })).await;
    call(&app, "POST", "/users/media/book/abc/repeat", json!({})).await;
    add(&app, read(json!(20000), json!(60))).await;
    let title = &get(&app, "/series/book/abc").await["titles"][0];
    assert_eq!((&title["firstReadSpeed"], &title["total"]["chars"]), (&json!(6000), &json!(79000)));
}

#[tokio::test]
async fn offers_the_sequel_of_a_title() {
    let (sources, app) = start().await;
    let next = |kind: &'static str, id: &'static str| {
        let app = app.clone();
        async move { get(&app, &format!("/series/{kind}/{id}/next")).await }
    };
    let set = |id: &'static str, status: &'static str| {
        let app = app.clone();
        async move { call(&app, "POST", "/users/media/status", json!({ "type": "anime", "mediaId": id, "status": status })).await }
    };
    let found = next("anime", "1").await;
    assert_eq!((found.as_array().unwrap().len(), &found[0]["contentId"]), (1, &json!("2")), "a movie and a song are no sequels");
    assert_eq!((&found[0]["isOut"], &found[0]["released"], &found[0]["mediaStatus"]), (&json!(true), &json!("2022-04"), &Value::Null));
    assert_eq!(next("anime", "2").await, json!([]));

    set("2", "planning").await;
    assert_eq!(next("anime", "1").await[0]["mediaStatus"], "planning");
    set("2", "completed").await;
    assert_eq!(next("anime", "1").await, json!([]));

    // A book has only the series of the owner.
    for (id, year) in [("b1", 2001), ("b2", 2003), ("b3", 2002)] {
        let media = json!({ "contentTitleNative": id, "publishedDate": year.to_string() });
        add(&app, json!({ "type": "book", "time": 30, "mediaId": id, "mediaData": media })).await;
        call(&app, "POST", "/users/media/status", json!({ "type": "book", "mediaId": id, "status": "planning" })).await;
        call(&app, "POST", "/series/book/b1/titles", json!({ "type": "book", "mediaId": id })).await;
    }
    let found = next("book", "b1").await;
    assert_eq!(found.as_array().unwrap().iter().map(|title| title["contentId"].as_str().unwrap()).collect::<Vec<_>>(), ["b3"]);

    sources.set_down(true);
    assert_eq!(next("vn", "v9").await, json!([]), "a source that does not answer gives no offer");
}
