//! Lists that keep a filter and fill themselves.
use axum::Router;
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::store::{Change, Store};
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get};

async fn start() -> (Sources, Router) {
    let (sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state.clone(), None);
    let anime = json!({ "contentTitleNative": "猫物語", "episodes": 12, "episodeDuration": 25, "originalLanguage": "ja" });
    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "800", "mediaData": anime })).await;
    let film = json!({ "contentTitleNative": "猫的电影", "runtime": 90 });
    add(&app, json!({ "type": "movie", "time": 90, "language": "zh", "mediaId": "801", "mediaData": film })).await;
    // Only a source gives genres.
    for (id, kind, genres) in [("800", "anime", json!(["Drama"])), ("801", "movie", json!(["Comedy", "Drama"]))] {
        let mut store = state.store();
        let mut media = store.title(id, kind).unwrap().clone();
        media["genres"] = genres;
        store.apply(vec![Change::PutMedia(media)]).unwrap();
    }
    for id in ["v1", "v2"] {
        call(&app, "POST", "/users/media/status", json!({ "type": "vn", "mediaId": id, "status": "planning" })).await;
    }
    (sources, app)
}

async fn create(app: &Router, filter: Value) -> String {
    let (status, created) = call(app, "POST", "/lists", json!({ "title": "Cats", "filter": filter })).await;
    assert_eq!(status, 201, "{created}");
    format!("/lists/{}", created["list"]["_id"].as_str().unwrap())
}

fn ids<'a>(list: &'a Value, field: &str) -> Vec<&'a str> {
    list["list"][field].as_array().unwrap_or_else(|| panic!("{list}")).iter().map(|entry| entry["mediaId"].as_str().unwrap()).collect()
}

#[tokio::test]
async fn fills_a_list_by_its_filter() {
    let (_, app) = start().await;
    for (filter, wanted) in [
        (json!({}), vec!["800", "v1", "v2", "801"]),
        (json!({ "types": ["anime", "movie"] }), vec!["800", "801"]),
        (json!({ "statuses": ["planning"] }), vec!["v1", "v2"]),
        (json!({ "languages": ["zh"] }), vec!["801"]),
        (json!({ "genres": ["Comedy"] }), vec!["801"]),
        (json!({ "genres": ["Comedy", "Drama"], "types": ["anime"] }), vec!["800"]),
        (json!({ "search": "ネコ" }), vec![]),
        (json!({ "search": " 猫 " }), vec!["800", "801"]),
    ] {
        let list = get(&app, &create(&app, filter.clone()).await).await;
        assert_eq!(ids(&list, "entries"), wanted, "{filter}");
        assert_eq!((ids(&list, "unknown"), &list["list"]["entryCount"]), (vec![], &json!(wanted.len())));
    }
    assert_eq!(get(&app, "/lists/genres").await, json!(["Drama", "Comedy"]));
}

#[tokio::test]
async fn compares_the_length_of_the_titles() {
    let (sources, app) = start().await;
    // Jiten knows 9,000 characters of v1, and no length of v2.
    let path = create(&app, json!({ "maxHours": 2 })).await;
    let cards = || async { get(&app, "/lists").await["lists"][0]["entryCount"].clone() };
    sources.take("/");
    cards().await;
    assert_eq!(sources.take("jiten"), 0, "the cards ask no source");
    let list = get(&app, &path).await;
    assert_eq!((ids(&list, "entries"), ids(&list, "unknown")), (vec!["v1", "801"], vec!["v2"]), "the shortest comes first");
    assert_eq!((&list["list"]["entries"][0]["hours"], &list["list"]["entries"][1]["hours"]), (&json!(1.0), &json!(1.5)));
    assert_eq!((&list["list"]["waiting"], cards().await), (&json!(0), json!(2)));

    let (_, updated) = call(&app, "PUT", &path, json!({ "title": "Long", "filter": { "minHours": 2 } })).await;
    assert_eq!((&updated["list"]["title"], &updated["list"]["filter"]["minHours"]), (&json!("Long"), &json!(2.0)));
    let list = get(&app, &path).await;
    assert_eq!((ids(&list, "entries"), &list["list"]["entries"][0]["hours"]), (vec!["800"], &json!(5.0)));
}

#[tokio::test]
async fn a_filled_list_takes_no_titles() {
    let (_, app) = start().await;
    let path = create(&app, json!({ "types": ["vn"] })).await;
    let title = json!({ "mediaType": "vn", "mediaId": "v1" });
    let code = |answer: (u16, Value)| (answer.0, answer.1["code"].as_str().unwrap_or_default().to_string());
    assert_eq!(code(call(&app, "POST", &format!("{path}/entries"), title.clone()).await), (400, "mediaList.fillsItself".into()));
    assert_eq!(code(call(&app, "DELETE", &format!("{path}/entries/vn/v1"), Value::Null).await), (400, "mediaList.fillsItself".into()));
    assert_eq!(get(&app, "/lists/mine").await["lists"], json!([]), "the menu that adds a title does not show it");

    let (_, by_hand) = call(&app, "POST", "/lists", json!({ "title": "Mine", "entries": [title] })).await;
    let by_hand = format!("/lists/{}", by_hand["list"]["_id"].as_str().unwrap());
    assert_eq!(code(call(&app, "PUT", &by_hand, json!({ "filter": {} })).await), (400, "mediaList.hasTitles".into()));
    for wrong in [json!({ "types": ["cat"] }), json!({ "minHours": 5, "maxHours": 2 }), json!({ "statuses": "planning" }), json!({ "maxHours": -1 })] {
        let body = json!({ "title": "Wrong", "filter": wrong });
        assert_eq!(code(call(&app, "POST", "/lists", body).await), (400, "mediaList.invalidFilter".into()));
    }
}
