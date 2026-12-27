//! The time of each genre, and the genres that VNs get from the tags of VNDB.
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::store::{Change, Store};
use serde_json::{json, Value};

use crate::common::sources::{Sources, CHINESE_VN};
use crate::common::{add, app_with, call, get, new_server};

fn genre<'a>(report: &'a Value, name: &str) -> &'a Value {
    let found = report["genres"].as_array().unwrap().iter().find(|genre| genre["name"] == name);
    found.unwrap_or_else(|| panic!("no {name}: {report}"))
}

#[tokio::test]
async fn gives_a_vn_its_genres_after_the_log() {
    let (sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config.clone(), Catalogue::in_memory());
    let app = router(state.clone(), None);
    add(&app, json!({ "type": "vn", "time": 60, "mediaId": "v1" })).await;
    let planned = json!({ "type": "vn", "mediaId": CHINESE_VN, "status": "planning" });
    assert_eq!(call(&app, "POST", "/users/media/status", planned).await.0, 200);
    let report = get(&app, "/users/learner/genres").await;
    assert_eq!((&report["waiting"], &report["minutesWithout"], &report["genres"]), (&json!(1), &json!(60), &json!([])));

    sources.set_down(true);
    state.repair().await;
    assert_eq!(get(&app, "/users/learner/genres").await["waiting"], 1, "the next repair asks again");
    sources.set_down(false);
    // The app waits a short time before it asks a source again that failed.
    let app = {
        let mut store = Store::in_memory().unwrap();
        let logs: Vec<_> = state.store().logs().cloned().map(|log| Change::PutLog(Box::new(log))).collect();
        let titles: Vec<_> = state.store().all_media().cloned().map(Change::PutMedia).collect();
        store.apply(logs.into_iter().chain(titles).collect()).unwrap();
        store.keep(state.store().known(CHINESE_VN, "vn").cloned().unwrap());
        let state = app_with(store, config, Catalogue::in_memory());
        state.repair().await;
        assert_eq!(state.store().known(CHINESE_VN, "vn").unwrap()["genres"], json!(["Drama"]), "a planned VN gets them too");
        router(state, None)
    };
    let report = get(&app, "/users/learner/genres").await;
    assert_eq!((&report["waiting"], &report["minutesWithout"], &report["minutes"]), (&json!(0), &json!(0), &json!(60)));
    let drama = genre(&report, "Drama");
    assert_eq!((&drama["minutes"], &drama["titleCount"], &drama["top"][0]["mediaId"]), (&json!(60), &json!(1), &json!("v1")));
    let wrapped = get(&app, "/users/learner/wrapped").await;
    assert_eq!(wrapped["genres"], json!([{ "genre": "Drama", "time": 60 }]), "Wrapped has the VNs now");
    sources.take("/");
    get(&app, "/users/learner/genres").await;
    assert_eq!(sources.take("/"), 0);
}

#[tokio::test]
async fn an_update_of_the_info_reads_the_genres_again() {
    let (_sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state.clone(), None);
    add(&app, json!({ "type": "vn", "time": 60, "mediaId": "v1" })).await;
    let mut title = state.store().title("v1", "vn").cloned().unwrap();
    title["genres"] = json!(["Comedy"]);
    state.store().apply(vec![Change::PutMedia(title)]).unwrap();
    let preview = get(&app, "/media/vn/v1/update").await;
    assert_eq!(preview["changes"], json!([{ "field": "genres", "old": ["Comedy"], "new": ["Drama"] }]));
    assert_eq!(call(&app, "POST", "/media/vn/v1/update", json!({})).await.0, 204);
    assert_eq!(state.store().title("v1", "vn").unwrap()["genres"], json!(["Drama"]));
}

#[tokio::test]
async fn counts_the_full_time_for_each_genre() {
    let mut store = Store::in_memory().unwrap();
    let title = |id: &str, kind: &str, genres: Value| {
        Change::PutMedia(json!({ "_id": id, "contentId": id, "type": kind, "title": { "contentTitleNative": id }, "genres": genres }))
    };
    store
        .apply(vec![
            title("1", "anime", json!(["Drama", "Sci-Fi"])),
            title("2", "tv show", json!(["Science-Fiction"])),
            title("3", "book", json!([])),
        ])
        .unwrap();
    let app = crate::common::server(store);
    let log = |kind: &str, id: &str, time: i64, date: &str| json!({ "type": kind, "mediaId": id, "time": time, "date": date });
    add(&app, log("anime", "1", 30, "2026-03-02T12:00:00.000Z")).await;
    add(&app, log("anime", "1", 20, "2026-04-02T12:00:00.000Z")).await;
    add(&app, log("tv show", "2", 40, "2026-04-02T13:00:00.000Z")).await;
    add(&app, log("book", "3", 15, "2026-04-02T13:00:00.000Z")).await;
    add(&app, json!({ "type": "audio", "time": 5, "description": "Podcast", "date": "2026-04-02T13:00:00.000Z" })).await;
    let mut chinese = log("anime", "1", 100, "2026-04-03T12:00:00.000Z");
    chinese["language"] = json!("zh");
    add(&app, chinese).await;

    let all = get(&app, "/users/learner/genres?timezone=UTC").await;
    let names: Vec<&str> = all["genres"].as_array().unwrap().iter().filter_map(|genre| genre["name"].as_str()).collect();
    assert_eq!(names, ["Sci-Fi", "Drama"], "one name for a genre of two sources, the longest first");
    let science = genre(&all, "Sci-Fi");
    assert_eq!((&science["minutes"], &science["titleCount"]), (&json!(190), &json!(2)));
    assert_eq!(science["days"][1], json!({ "day": "2026-04-02", "minutes": 60 }));
    assert_eq!((&all["minutes"], &all["minutesWithout"]), (&json!(190), &json!(20)), "the parts are larger than the total");

    let april = get(&app, "/users/learner/genres?timezone=UTC&language=ja&start=2026-04-01&end=2026-04-30&type=anime").await;
    assert_eq!((april["genres"].as_array().unwrap().len(), &genre(&april, "Drama")["minutes"]), (2, &json!(20)));
    assert_eq!(get(&new_server(), "/users/learner/genres").await["genres"], json!([]));
}
