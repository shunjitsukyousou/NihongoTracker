//! Browse for anime, manga, and light novels, which asks AniList.

use axum::Router;
use crate::common::sources::Sources;
use crate::common::{app_with, call, get};
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::store::Store;
use serde_json::{json, Value};

async fn online() -> (Sources, App, Router) {
    let (sources, config) = Sources::start().await;
    let app = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    (sources, app.clone(), router(app, None))
}

async fn shown(page: &Router, query: &str) -> Value {
    get(page, &format!("/media/browse/anilist/anime?{query}")).await
}

fn ids(found: &Value) -> Vec<&str> {
    found["items"].as_array().unwrap().iter().map(|item| item["contentId"].as_str().unwrap()).collect()
}

/// The only request since the last call, as its JSON.
fn asked(sources: &Sources) -> Value {
    let requests = sources.all();
    assert_eq!(requests.len(), 1, "{requests:?}");
    serde_json::from_str(requests[0].split_once(' ').unwrap().1).unwrap()
}

#[tokio::test]
async fn anilist_gets_the_filters() {
    let (sources, _, page) = online().await;
    shown(&page, "tags=Drama|Cats&not-tags=Horror|Dogs&format=tv,ova&episodes=middle,long&source=light-novel&season=fall&from=2010&to=2012&sort=rated&language=ja").await;
    let body = asked(&sources);
    assert_eq!(body["variables"], json!({
        "type": "ANIME", "format_in": ["TV", "TV_SHORT", "OVA"], "isAdult": false, "countryOfOrigin": "JP", "genre_in": ["Drama"],
        "genre_not_in": ["Horror"], "tag_in": ["Cats"], "tag_not_in": ["Dogs"], "minimumTagRank": 18, "source_in": ["LIGHT_NOVEL"],
        "season": "FALL", "startDate_greater": 20099999, "startDate_lesser": 20130000, "episodes_greater": 13,
        "popularity_greater": 500, "page": 1,
    }));
    assert!(body["query"].as_str().unwrap().contains("sort: [SCORE_DESC, ID_DESC]"));
    shown(&page, "episodes=short&age=adult&sort=trending").await;
    let body = asked(&sources);
    assert_eq!((&body["variables"]["episodes_lesser"], &body["variables"]["isAdult"]), (&json!(14), &json!(true)));
    assert!(body["query"].as_str().unwrap().contains("TRENDING_DESC"));
    assert_eq!(call(&page, "GET", "/media/browse/anilist/anime?studios=x", json!({})).await.0, 400);
}

#[tokio::test]
async fn the_server_checks_each_title_again() {
    let (sources, _, page) = online().await;
    for (query, expected) in [
        ("", vec!["1", "3"]),
        ("tags=Cats", vec!["1"]), // The tag is a spoiler in 3.
        ("not-tags=Cats", vec![]),
        ("tags=Dogs", vec!["3"]), // The rank is too low in 1.
        ("tags=Drama|Dogs", vec!["3"]),
        ("not-tags=Drama", vec![]),
        ("episodes=short", vec!["1"]),
        ("episodes=short,long", vec!["1"]),
        ("source=light-novel", vec!["1", "3"]),
        ("source=manga", vec![]),
        ("season=summer", vec![]),
        ("from=2020&to=2020", vec!["1", "3"]),
        ("to=2019", vec![]),
        ("studios=ast5", vec!["1", "3"]),
        ("not-studios=ast5", vec![]),
        ("studios=ast5&q=犬", vec!["3"]),
        ("format=ova", vec![]),
    ] {
        assert_eq!(ids(&shown(&page, query).await), expected, "{query}");
    }
    let first = &shown(&page, "").await["items"][0];
    assert_eq!((&first["year"], &first["episodes"], &first["rating"]), (&json!(2020), &json!(4), &json!(4.0)));
    sources.all();
    shown(&page, "studios=ast5").await;
    assert_eq!(sources.all().len(), 0, "the server keeps the answer");
}

#[tokio::test]
async fn the_difficulty_needs_no_request_to_jiten() {
    let (sources, app, page) = online().await;
    app.refresh_catalogue().await;
    sources.all();
    for (query, expected) in [
        ("sort=easiest", vec!["3"]), ("levels=intermediate", vec!["3"]), ("levels=expert", vec![]), ("sort=hardest&studios=ast5", vec!["3"]),
        ("levels=intermediate&sort=trending", vec!["3"]), ("levels=intermediate&q=猫", vec!["3"]),
    ] {
        assert_eq!(ids(&shown(&page, query).await), expected, "{query}");
    }
    assert_eq!(shown(&page, "levels=intermediate").await["items"][0]["jitenDifficulty"], 2.5);
    assert!(sources.all().iter().all(|request| request.starts_with("/anilist")));
}

#[tokio::test]
async fn offers_genres_tags_and_studios() {
    let (sources, app, page) = online().await;
    let options = async |query: &str| get(&page, &format!("/media/browse/anilist/anime/options?{query}")).await["items"].clone();
    let names = |found: &Value| found.as_array().unwrap().iter().map(|item| item["name"].as_str().unwrap().to_string()).collect::<Vec<_>>();
    assert_eq!(names(&options("kind=tags").await).len(), 18);
    assert!(sources.all().is_empty(), "the server knows the genres");
    assert_eq!(names(&options("kind=tags&q=cat").await), ["Cats", "Big Cats"]);
    assert_eq!(names(&options("kind=tags&q=cat&age=adult").await), ["Cats", "Cat Costume", "Big Cats"]);
    assert_eq!(names(&options("kind=tags&q=com").await), ["Comedy"]);
    assert_eq!(sources.all().len(), 1, "one request gives all tags");
    assert_eq!(options("kind=makers&q=neko").await, json!([{ "id": "ast5", "name": "Neko Studio", "group": null }]));
    app.refresh_catalogue().await;
    sources.all();
    assert_eq!(options("kind=makers&q=neko&known=true").await, json!([]));
    assert!(sources.all().is_empty());
    assert_eq!(call(&page, "GET", "/media/browse/anilist/anime/options?kind=x", json!({})).await.0, 400);
}

#[tokio::test]
async fn searches_manga_and_light_novels() {
    let (sources, app, page) = online().await;
    let books = async |query: &str| get(&page, &format!("/media/browse/anilist/{query}")).await;
    assert_eq!(ids(&books("manga?status=ongoing,finished&volumes=middle&season=fall&episodes=short&language=ja").await), ["20"]);
    let variables = asked(&sources)["variables"].clone();
    assert_eq!(variables, json!({
        "type": "MANGA", "format_in": ["MANGA", "ONE_SHOT"], "isAdult": false, "countryOfOrigin": "JP",
        "status_in": ["FINISHED", "RELEASING"], "volumes_greater": 10, "volumes_lesser": 31, "page": 1,
    }), "the filters of anime do not count");
    for (query, expected) in [
        ("manga", vec!["20", "22"]),
        ("light-novel", vec!["21"]),
        ("manga?status=ongoing", vec!["22"]),
        ("manga?volumes=short", vec![]),
        ("manga?authors=as7", vec!["20"]), // The other one has the person only as an assistant.
        ("manga?not-authors=as7", vec!["22"]),
        ("light-novel?authors=as7", vec!["21"]),
    ] {
        assert_eq!(ids(&books(query).await), expected, "{query}");
    }
    let first = &books("manga").await["items"][1];
    assert_eq!((&first["type"], &first["volumes"], &first["isOngoing"]), (&json!("manga"), &Value::Null, &json!(true)));
    assert_eq!(call(&page, "GET", "/media/browse/anilist/manga?authors=ast7", json!({})).await.0, 400);
    assert_eq!(call(&page, "GET", "/media/browse/anilist/book", json!({})).await.0, 400);

    let options = books("manga/options?kind=makers&q=neko").await;
    assert_eq!(options["items"], json!([{ "id": "as7", "name": "猫太郎", "group": null }]));
    app.refresh_catalogue().await;
    sources.all();
    assert_eq!(ids(&books("manga?sort=easiest").await), ["20"]);
    assert_eq!(ids(&books("light-novel?levels=expert").await), ["21"]);
    assert_eq!(books("light-novel?levels=expert").await["items"][0]["jitenDifficulty"], 4.5);
    assert!(sources.all().iter().all(|request| request.starts_with("/anilist")));
}
