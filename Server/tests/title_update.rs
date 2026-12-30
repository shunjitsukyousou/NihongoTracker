//! Updates of the info of a title from its source.
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::store::{Change, Store};
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get};

fn change<'a>(preview: &'a Value, field: &str) -> Option<(&'a Value, &'a Value)> {
    let found = preview["changes"].as_array().unwrap().iter().find(|change| change["field"] == field)?;
    Some((&found["old"], &found["new"]))
}

/// AniList has the anime 1 with 4 episodes. The app has it from a time with other values.
const OLD_COVER: &str = "https://s4.anilist.co/old.jpg";

#[tokio::test]
async fn shows_the_differences_and_saves_them() {
    let (sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state.clone(), None);
    add(&app, json!({ "type": "anime", "episodes": 4, "mediaId": "1" })).await;
    let set_old = |episodes: i64| {
        let mut store = state.store();
        let mut title = store.title("1", "anime").unwrap().clone();
        (title["episodes"], title["contentImage"], title["airingEndDate"]) = (json!(episodes), json!(OLD_COVER), json!("2020-06-01"));
        store.apply(vec![Change::PutMedia(title)]).unwrap();
    };
    set_old(12);
    call(&app, "PUT", "/media/anime/1/nicknames", json!({ "nicknames": ["neko"] })).await;
    let status = async || get(&app, "/media/anime/1?username=learner").await["mediaStatus"].clone();
    call(&app, "POST", "/users/media/status", json!({ "type": "anime", "mediaId": "1", "status": "in_progress" })).await;
    assert_eq!(status().await, "in_progress");
    sources.all();

    let preview = get(&app, "/media/anime/1/update").await;
    assert_eq!((&preview["found"], &preview["status"]), (&json!(true), &json!("completed")), "{preview}");
    assert_eq!(change(&preview, "episodes"), Some((&json!(12), &json!(4))));
    assert_eq!(change(&preview, "contentImage").unwrap().0, OLD_COVER);
    assert_eq!(change(&preview, "airingEndDate"), None, "a value that the source lost stays");
    assert_eq!(preview["changes"].as_array().unwrap().len(), 2);
    assert!(sources.take("/anilist") > 0, "an answer in memory is too old for this");
    assert_eq!(get(&app, "/media/anime/1").await["episodes"], 12, "a preview changes nothing");

    assert_eq!(call(&app, "POST", "/media/anime/1/update", json!({})).await.0, 204);
    let page = get(&app, "/media/anime/1").await;
    assert_eq!((&page["episodes"], &page["contentImage"]), (&json!(4), &json!("https://s4.anilist.co/a.jpg")));
    assert_eq!((&page["airingEndDate"], &page["nicknames"]), (&json!("2020-06-01"), &json!(["neko"])));
    assert_eq!(status().await, "completed");
    assert_eq!(get(&app, "/media/anime/1/update").await["changes"], json!([]));
}

#[tokio::test]
async fn a_new_length_opens_a_title_and_moves_its_plan() {
    let (_sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state.clone(), None);
    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "1" })).await;
    let mut title = state.store().title("1", "anime").unwrap().clone();
    title["episodes"] = json!(2);
    state.store().apply(vec![Change::PutMedia(title)]).unwrap();
    let day = (chrono::Utc::now() + chrono::Duration::days(20)).format("%Y-%m-%d").to_string();
    let (code, plan) = call(&app, "POST", "/goals/forecasts", json!({ "mediaId": "1", "mediaType": "anime", "targetDate": day })).await;
    assert!(code < 300, "{plan}");
    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "1" })).await;
    assert_eq!(get(&app, "/media/anime/1?username=learner").await["mediaStatus"], "completed");
    assert_eq!(get(&app, "/media/anime/1/update").await["status"], "in_progress");
    assert_eq!(call(&app, "POST", "/media/anime/1/update", json!({})).await.0, 204);
    assert_eq!(get(&app, "/media/anime/1?username=learner").await["mediaStatus"], "in_progress");
    let plans = state.store().documents(nihongotracker::store::Kind::Forecast).map(|plan| plan["targetTotal"].clone()).collect::<Vec<_>>();
    assert_eq!(plans, [json!(4)]);
}

#[tokio::test]
async fn keeps_a_title_that_the_source_lost() {
    let (sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state, None);
    let data = json!({ "contentTitleNative": "消えた", "episodes": 12 });
    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "404", "mediaData": data })).await;
    let preview = get(&app, "/media/anime/404/update").await;
    assert_eq!((&preview["found"], &preview["changes"]), (&json!(false), &json!([])));
    let (status, error) = call(&app, "POST", "/media/anime/404/update", json!({})).await;
    assert_eq!((status, &error["code"]), (409, &json!("media.updateExpired")));
    assert_eq!(get(&app, "/media/anime/404").await["title"]["contentTitleNative"], "消えた");
    // Without a key, IGDB gives nothing, but the game is not lost.
    add(&app, json!({ "type": "game", "time": 1, "mediaId": "igdb-9", "mediaData": { "contentTitleNative": "遊び" } })).await;
    assert_eq!(call(&app, "GET", "/media/game/igdb-9/update", Value::Null).await.1["code"], "media.igdbKey");
    // A source that does not answer is no lost title.
    sources.set_down(true);
    assert_eq!(call(&app, "GET", "/media/anime/404/update", Value::Null).await.0, 502);
}
