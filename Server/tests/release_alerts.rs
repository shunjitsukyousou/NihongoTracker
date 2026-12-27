//! The notifications about sequels and seasons that come out after a finished title.
use std::collections::BTreeSet;
use std::sync::{Arc, Mutex};

use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::parse_date;
use nihongotracker::notices::Notice;
use nihongotracker::store::{Kind, Store};
use serde_json::json;

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get};

#[tokio::test]
async fn tells_when_a_sequel_or_a_season_comes_out() {
    let (sources, config) = Sources::start().await;
    let notices: Arc<Mutex<Vec<String>>> = Arc::default();
    let shown = notices.clone();
    let state: App = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory())
        .with_notifier(Some(Arc::new(move |notice: Notice| shown.lock().unwrap().push(notice.title))));
    let app = router(state.clone(), None);
    for (kind, id) in [("anime", "1"), ("tv show", "tvmaze-2"), ("anime", "3")] {
        add(&app, json!({ "type": kind, "episodes": 1, "time": 24, "mediaId": id })).await;
        // The anime 3 is not finished, so nobody asks about it.
        if id != "3" {
            call(&app, "POST", "/users/media/status", json!({ "type": kind, "mediaId": id, "status": "completed" })).await;
        }
    }
    let check = async |day: &str| {
        state.check_releases(parse_date(&format!("{day}T12:00:00.000Z")).unwrap()).await.unwrap();
        std::mem::take(&mut *notices.lock().unwrap())
    };
    sources.set_down(true);
    assert!(check("2022-01-20").await.is_empty());
    assert_eq!(get(&app, "/releases/watch").await["checkedAt"], json!(null), "the titles wait for their sources");
    sources.set_down(false);
    // The sequel comes out in April 2022, and the season 2 on 2022-03-10. The season 3 has no date.
    assert!(check("2022-02-01").await.is_empty());
    let watch = get(&app, "/releases/watch").await;
    assert_eq!(watch, json!({ "watched": 2, "waiting": 3, "checkedAt": "2022-02-01T12:00:00.000Z" }));
    assert_eq!(check("2022-03-10").await, ["Season 2 of 猫の国 is out"]);
    assert_eq!(check("2022-05-02").await, ["猫2 is out"]);
    assert!(check("2022-06-02").await.is_empty());

    // The list hides them, because they expired long ago.
    let store = state.store();
    let links = store.documents(Kind::Notification).map(|item| (item["title"].as_str().unwrap(), item["link"].as_str().unwrap()));
    let links: BTreeSet<_> = links.collect();
    assert_eq!(links, BTreeSet::from([("猫2 is out", "/anime/2"), ("Season 2 of 猫の国 is out", "/tv%20show/tvmaze-2")]));
}

#[tokio::test]
async fn tells_when_a_volume_comes_out() {
    let (sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state.clone(), None);
    add(&app, json!({ "type": "light-novel", "chars": 100, "time": 10, "mediaId": "21" })).await;
    call(&app, "POST", "/users/media/status", json!({ "type": "light-novel", "mediaId": "21", "status": "completed" })).await;
    let check = async |day: &str| {
        state.check_releases(parse_date(&format!("{day}T12:00:00.000Z")).unwrap()).await.unwrap();
        let store = state.store();
        store.documents(Kind::Notification).filter_map(|item| Some(item["title"].as_str()?.to_string())).collect::<Vec<_>>()
    };
    sources.set_volumes(14);
    sources.take("");
    assert!(check("2026-05-01").await.is_empty());
    assert_eq!(sources.take("/mangaupdates/series/9"), 1, "it finds the novel, not the manga");
    sources.set_volumes(15);
    assert!(check("2026-05-02").await.is_empty(), "one check a week");
    let news = check("2026-05-09").await;
    assert!(news.len() == 1 && news[0].starts_with("Volume 15 of 猫"), "{news:?}");
    assert_eq!(sources.take("/mangaupdates/series/search"), 0, "the app keeps the series");
    assert_eq!(check("2026-05-17").await.len(), 1);
}
