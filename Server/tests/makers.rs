//! The studios, writers, directors, and voice actors with the most hours.
use axum::Router;
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::store::{Kind, Store};
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get};

async fn start() -> (Sources, App, Router) {
    let (sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state.clone(), None);
    (sources, state, app)
}

/// The names, minutes, and numbers of titles of a group.
fn rows<'a>(report: &'a Value, group: &str) -> Vec<(&'a str, i64, i64)> {
    let makers = report[group].as_array().unwrap().iter();
    let text = |maker: &'a Value| maker["original"].as_str().or(maker["name"].as_str()).unwrap();
    makers.map(|maker| (text(maker), maker["minutes"].as_i64().unwrap(), maker["titleCount"].as_i64().unwrap())).collect()
}

const PATH: &str = "/users/learner/makers";

#[tokio::test]
async fn joins_the_makers_of_all_sources() {
    let (sources, state, app) = start().await;
    add(&app, json!({ "type": "vn", "time": 60, "mediaId": "v1", "date": "2026-03-01T12:00:00.000Z" })).await;
    add(&app, json!({ "type": "vn", "time": 30, "mediaId": "v2", "date": "2026-04-01T12:00:00.000Z" })).await;
    add(&app, json!({ "type": "anime", "time": 20, "mediaId": "1", "date": "2026-04-02T12:00:00.000Z" })).await;
    let data = json!({ "contentTitleNative": "本", "authors": ["猫太郎", "鳥"] });
    add(&app, json!({ "type": "book", "time": 5, "mediaId": "b1", "mediaData": data })).await;
    // The owner planned this one, so its makers stay out.
    call(&app, "POST", "/users/media/status", json!({ "type": "anime", "mediaId": "2", "status": "planning" })).await;
    assert_eq!(get(&app, PATH).await["waiting"], 3);
    state.repair().await;

    let report = get(&app, PATH).await;
    assert_eq!(report["waiting"], 0);
    assert_eq!(rows(&report, "studios"), [("猫ソフト", 90, 2), ("Neko Studio", 20, 1)]);
    // The name with the most time shows, and the authors of books are writers.
    assert_eq!(rows(&report, "writers"), [("猫太郎", 115, 4), ("鳥", 5, 1)], "{}", report["writers"]);
    assert_eq!(rows(&report, "directors"), [("猫太郎", 90, 2), ("犬次郎", 20, 1)]);
    assert_eq!(rows(&report, "voices"), [("声", 110, 3)], "an anime and a VN have the same actor");
    let titles = report["writers"][0]["titles"].as_array().unwrap();
    let ids: Vec<_> = titles.iter().map(|title| (title["mediaId"].as_str().unwrap(), title["time"].as_i64().unwrap())).collect();
    assert_eq!(ids, [("v1", 60), ("v2", 30), ("1", 20), ("b1", 5)]);

    let april = get(&app, &format!("{PATH}?timezone=UTC&start=2026-04-01&end=2026-04-30&type=vn")).await;
    assert_eq!(rows(&april, "studios"), [("猫ソフト", 30, 1)]);

    let kinds: Vec<Value> = state.store().documents(Kind::TitleMakers).map(|record| record["mediaId"].clone()).collect();
    assert_eq!(kinds, [json!("1"), json!("v1"), json!("v2")], "only titles with a log have a record");
    sources.take("/");
    state.repair().await;
    assert_eq!(sources.take("developers.original"), 0, "the app asks one time");
}

#[tokio::test]
async fn forgets_the_makers_with_the_last_log() {
    let (sources, state, app) = start().await;
    let log = add(&app, json!({ "type": "vn", "time": 60, "mediaId": "v1" })).await;
    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "404", "mediaData": { "contentTitleNative": "消えた" } })).await;
    sources.set_down(true);
    state.repair().await;
    assert_eq!(get(&app, PATH).await["waiting"], 2, "the next repair asks again");
    sources.set_down(false);
    state.repair().await;
    let report = get(&app, PATH).await;
    assert_eq!((&report["waiting"], rows(&report, "studios").len()), (&json!(0), 1), "an unknown title waits no longer");

    // "Update info" reads them again.
    get(&app, "/media/vn/v1/update").await;
    assert_eq!(call(&app, "POST", "/media/vn/v1/update", json!({})).await.0, 204);
    assert_eq!(get(&app, PATH).await["waiting"], 1);
    state.repair().await;
    assert_eq!(get(&app, PATH).await["waiting"], 0);

    call(&app, "DELETE", &format!("/logs/{}", log["_id"].as_str().unwrap()), json!({})).await;
    assert_eq!(rows(&get(&app, PATH).await, "studios"), []);
    state.repair().await;
    assert_eq!(state.store().documents(Kind::TitleMakers).count(), 1);
}

#[tokio::test]
async fn finds_the_other_characters_of_a_voice() {
    let (sources, state, app) = start().await;
    const VOICES: &str = "/media/vn/v1/voices";
    let others = |heard: &Value, character: &str| -> Vec<(String, Vec<(String, i64)>)> {
        let title = |title: &Value| (title["mediaId"].as_str().unwrap().to_string(), title["spoiler"].as_i64().unwrap());
        let roles = heard[character][0]["others"].as_array().unwrap().iter();
        roles.map(|role| (role["name"].as_str().unwrap().into(), role["titles"].as_array().unwrap().iter().map(title).collect())).collect()
    };
    let heard = get(&app, VOICES).await;
    assert_eq!((&heard["c1"][0]["original"], others(&heard, "c1")), (&json!("声"), vec![]), "a VN without a log shows its actors");
    assert_eq!(state.store().documents(Kind::TitleMakers).count(), 0, "but the app saves nothing");

    add(&app, json!({ "type": "vn", "time": 30, "mediaId": "v2" })).await;
    state.repair().await;
    sources.take("/");
    let heard = get(&app, VOICES).await;
    assert_eq!(sources.take("/"), 0, "the answer stays in memory");
    let of_v2 = |spoiler| vec![("v2".to_string(), spoiler)];
    let (c1, c3, c4) = (("c1".to_string(), of_v2(0)), ("c3".to_string(), of_v2(0)), ("c4".to_string(), of_v2(2)));
    assert_eq!(others(&heard, "c1"), [c3.clone(), c4.clone()], "not the same character, and a spoiler has its mark");
    assert_eq!(others(&heard, "c2"), [c1, c3, c4]);

    add(&app, json!({ "type": "vn", "time": 60, "mediaId": "v1" })).await;
    state.repair().await;
    let heard = get(&app, "/media/vn/v2/voices").await;
    assert_eq!(others(&heard, "c3"), [("c1".into(), vec![("v1".into(), 0)]), ("c2".into(), vec![("v1".into(), 0)])]);
    assert_eq!(get(&app, "/media/vn/own-1/voices").await, json!({}));
    sources.set_down(true);
    assert_eq!(call(&app, "GET", "/media/vn/v7/voices", Value::Null).await.0, 502);
}

#[tokio::test]
async fn hears_a_voice_in_a_vn_and_in_an_anime() {
    let (sources, state, app) = start().await;
    let names = |heard: &Value, character: &str| -> Vec<String> {
        let roles = heard[character][0]["others"].as_array().unwrap().iter();
        roles.map(|role| format!("{} {}", role["name"].as_str().unwrap(), role["titles"][0]["type"].as_str().unwrap())).collect()
    };
    add(&app, json!({ "type": "vn", "time": 60, "mediaId": "v1" })).await;
    state.repair().await;
    let heard = get(&app, "/media/anime/1/voices").await;
    assert_eq!(names(&heard, "ac11"), ["c1 vn", "c2 vn"], "an anime without a log shows its actors");
    assert_eq!(heard["ac11"].as_array().unwrap().len(), 1, "without the actor of the dub");
    assert_eq!(names(&heard, "ac12"), ["c1 vn"], "c2 is the same character in the VN");
    assert_eq!(heard["ac13"], Value::Null);
    sources.take("/");
    assert_eq!(get(&app, "/media/anime/1/characters").await.as_array().unwrap().len(), 3);
    assert_eq!(sources.take("/"), 0, "one request gives the characters and the voices");

    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "1" })).await;
    assert_eq!(names(&get(&app, "/media/vn/v1/voices").await, "c1"), Vec::<String>::new());
    sources.refuse("CharacterConnection", 500);
    state.repair().await;
    assert_eq!(get(&app, PATH).await["waiting"], 1, "the next repair asks for the voices again");
    state.repair().await;
    assert_eq!(get(&app, PATH).await["waiting"], 0);
    let heard = get(&app, "/media/vn/v1/voices").await;
    assert_eq!((names(&heard, "c1"), names(&heard, "c2")), (vec!["Neko 11 anime".into(), "Neko 12 anime".into()], vec!["Neko 11 anime".into()]));

    assert_eq!(get(&app, "/media/manga/20/voices").await, json!({}));
    sources.refuse("CharacterConnection", 404);
    assert_eq!(get(&app, "/media/anime/9/voices").await, json!({}), "AniList does not know this title");
}
