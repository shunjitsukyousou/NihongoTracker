//! The catalogue of popular titles.

use std::fs;

use axum::Router;
use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get, server_with};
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

fn ids(list: &Value) -> Vec<&str> {
    list.as_array().unwrap().iter().map(|item| item["contentId"].as_str().unwrap()).collect()
}

#[tokio::test]
async fn fills_the_catalogue_once_a_week() {
    let (sources, config) = Sources::start().await;
    let file = std::env::temp_dir().join(format!("nihongotracker-{}", new_id())).join("catalogue.db");
    let open = || app_with(Store::in_memory().unwrap(), config.clone(), Catalogue::open(&file));
    let app = open();
    // AniList is busy at first, and VNDB refuses a request for two VNs as too large.
    sources.refuse("TRENDING_DESC", 429);
    sources.refuse("va.staff", 400);
    app.refresh_catalogue().await;
    let page = router(app.clone(), None);
    let found = get(&page, "/media/browse").await;
    assert_eq!(ids(&found["items"]), ["3", "jiten-70", "v1", "1", "v2"]);
    assert_eq!(ids(&get(&page, "/media/browse?sort=trending").await["items"]), ["1", "3", "v2"]);
    let easiest = get(&page, "/media/browse?sort=easiest").await;
    assert_eq!(ids(&easiest["items"]), ["v2", "3"], "the complete lists of Jiten give the difficulty");
    assert_eq!((&easiest["items"][0]["genres"], &easiest["items"][0]["rating"]), (&json!(["Drama"]), &json!(3.8)));

    // Chinese titles stay out until the user learns Chinese, and one language shows only its titles.
    let mut chinese = ids(&get(&page, "/media/browse?language=zh").await["items"]).into_iter().map(String::from).collect::<Vec<_>>();
    chinese.sort();
    assert_eq!(chinese, ["50", "51", "v2"]);
    assert!(!ids(&get(&page, "/media/browse?language=ja").await["items"]).contains(&"50"));
    call(&page, "PUT", "/users/me/immersion-languages", json!({ "languages": ["ja", "zh"] })).await;
    let both = get(&page, "/media/browse").await;
    assert!(ids(&both["items"]).contains(&"50") && ids(&both["items"]).contains(&"3"));
    let level = get(&page, "/media-recommendations/level?language=zh").await;
    assert_eq!((&level["items"], &level["languageWithoutDifficulty"]), (&json!([]), &json!(true)));
    call(&page, "PUT", "/users/me/immersion-languages", json!({ "languages": ["ja"] })).await;

    sources.take("");
    app.refresh_catalogue().await;
    assert_eq!(sources.take(""), 0, "the catalogue is new");
    let again = open();
    again.refresh_catalogue().await;
    assert_eq!(sources.take(""), 0, "the file keeps the titles and the time");
    assert_eq!(get(&router(again, None), "/media/browse").await, found);

    // The server still has the first file open, and Windows does not let the test delete its log.
    let damaged = file.with_file_name("damaged.db");
    fs::write(&damaged, "damaged").unwrap();
    let empty = app_with(Store::in_memory().unwrap(), config.clone(), Catalogue::open(&damaged));
    assert_eq!(get(&router(empty, None), "/media/browse").await["items"], json!([]));
    let _ = fs::remove_dir_all(file.parent().unwrap());
}

#[tokio::test]
async fn browses_adult_titles_only_when_asked() {
    let (sources, app, page) = online().await;
    app.refresh_catalogue().await;
    let shown = |query: &'static str| {
        let page = page.clone();
        async move { get(&page, &format!("/media/browse{query}")).await }
    };
    assert_eq!(ids(&shown("?types=anime").await["items"]), ["3", "1"]);
    assert_eq!(ids(&shown("?types=anime&adult=true").await["items"]), ["60"]);
    assert_eq!(ids(&shown("?types=anime&adult=true&sort=trending").await["items"]), ["60"]);
    assert_eq!(shown("/genres?types=anime&adult=true").await["genres"], json!(["Hentai"]));
    assert!(!shown("/genres?types=anime").await["genres"].as_array().unwrap().contains(&json!("Hentai")));

    // A search asks AniList for adult titles only with the toggle.
    sources.all();
    assert_eq!(ids(&shown("?types=anime&adult=true&q=neko").await["items"]), ["60"]);
    assert!(sources.all().iter().any(|request| request.contains(r#""isAdult":true"#)));
    assert!(!ids(&shown("?types=anime&q=neko").await["items"]).contains(&"60"));
    assert!(!sources.all().iter().any(|request| request.contains(r#""isAdult":true"#)));

    // A logged adult title stays in Browse, as before.
    call(&page, "POST", "/logs", json!({ "type": "anime", "episodes": 1, "mediaId": "60" })).await;
    assert_eq!(ids(&shown("?types=anime").await["items"]), ["3", "1", "60"]);
}

#[tokio::test]
async fn an_older_catalogue_gets_the_adult_titles_at_once() {
    let (sources, config) = Sources::start().await;
    let file = std::env::temp_dir().join(format!("nihongotracker-{}", new_id())).join("catalogue.db");
    let open = || app_with(Store::in_memory().unwrap(), config.clone(), Catalogue::open(&file));
    open().refresh_catalogue().await;
    rusqlite::Connection::open(&file).unwrap().pragma_update(None, "user_version", 2).unwrap();
    sources.take("");
    let app = open();
    assert_eq!(ids(&get(&router(app.clone(), None), "/media/browse?types=anime").await["items"]), ["3", "1"], "the titles stay");
    app.refresh_catalogue().await;
    let requests = sources.all();
    assert!(requests.iter().any(|request| request.contains(r#""isAdult":true"#)));
    assert!(!requests.iter().any(|request| request.contains("votecount")), "VNDB is not due");
    let _ = fs::remove_dir_all(file.parent().unwrap());
}

#[tokio::test]
async fn browses_vns_by_original_language_and_voicing() {
    let (sources, app, page) = online().await;
    app.refresh_catalogue().await;
    let requests = sources.all();
    let lists: Vec<&String> = requests.iter().filter(|request| request.contains("\"sort\":\"votecount\"")).collect();
    assert!(lists[0].contains(r#"["release","=",["lang","=","ja"]]"#), "{}", lists[0]);
    assert!(lists[1].contains(r#"["olang","=","zh-Hans"]"#) && !lists[1].contains("release"), "{}", lists[1]);

    let shown = |query: &'static str| {
        let page = page.clone();
        async move { get(&page, &format!("/media/browse?{query}")).await }
    };
    assert_eq!(ids(&shown("types=vn&voiced=full").await["items"]), ["v1"]);
    assert_eq!(ids(&shown("types=vn&voiced=partial").await["items"]), ["v2"]);
    assert_eq!(ids(&shown("types=vn&voiced=none").await["items"]), [] as [&str; 0]);
    assert_eq!(ids(&shown("types=vn&voiced=any").await["items"]), ["v1", "v2"]);
    assert_eq!(ids(&shown("types=anime&voiced=full").await["items"]), ["3", "1"], "only VNs have this filter");
    assert_eq!(call(&page, "GET", "/media/browse?voiced=x", json!({})).await.0, 400);

    // VNDB checks the voicing of a live search. The log form still finds translations.
    sources.all();
    shown("types=vn&q=x&language=zh&voiced=partial").await;
    let request = sources.all().into_iter().find(|request| request.contains("searchrank")).unwrap();
    assert!(request.contains(r#"["olang","=","zh-Hans"]"#) && !request.contains("\"lang\""), "{request}");
    assert!(request.contains(r#"["release","=",["voiced","=",3]],["release","!=",["voiced","=",4]]"#), "{request}");
    get(&page, "/media/search?type=vn&search=x&language=zh").await;
    let request = sources.all().into_iter().find(|request| request.contains("searchrank")).unwrap();
    assert!(request.contains(r#"["lang","=","zh-Hans"]"#) && !request.contains("olang\",\"="), "{request}");
}

#[tokio::test]
async fn a_source_that_fails_does_not_stop_the_others() {
    let (sources, app, page) = online().await;
    (0..5).for_each(|_| sources.refuse("/vndb/vn", 503));
    app.refresh_catalogue().await;
    assert_eq!(ids(&get(&page, "/media/browse?types=anime,vn").await["items"]), ["3", "1"]);
    sources.take("");
    app.refresh_catalogue().await;
    assert_eq!(sources.take("/anilist"), 0);
    assert_eq!(ids(&get(&page, "/media/browse?types=vn&sort=easiest").await["items"]), ["v2"], "Jiten runs again for new titles");
}

#[tokio::test]
async fn reads_the_taste_of_titles_outside_the_catalogue() {
    let (sources, config) = Sources::start().await;
    let page = server_with(Store::in_memory().unwrap(), config);
    add(&page, json!({ "type": "vn", "time": 60, "mediaId": "v1" })).await;
    sources.take("");
    assert_eq!(get(&page, "/media-recommendations/taste").await, json!({ "basedOn": 1, "items": [], "availableGenres": [] }));
    get(&page, "/media-recommendations/taste").await;
    assert_eq!(sources.take("va.staff"), 1, "the app keeps the features");
}
