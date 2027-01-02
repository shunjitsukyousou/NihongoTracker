//! People and studios that the owner adds to the favorites.
use axum::Router;
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::kept_covers;
use nihongotracker::store::Store;
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get};

const FAVORITES: &str = "/users/favorite-makers";

async fn start() -> (Sources, App, Router) {
    let (sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state.clone(), None);
    (sources, state, app)
}

fn all<'a>(list: &'a Value, field: &str) -> Vec<&'a str> {
    list.as_array().unwrap().iter().map(|item| item[field].as_str().unwrap()).collect()
}

async fn favorite(app: &Router, method: &str, id: &str) -> (u16, Value) {
    call(app, method, &format!("/makers/{id}/favorite"), Value::Null).await
}

#[tokio::test]
async fn previews_a_person_with_the_logged_titles_first() {
    let (_, _, app) = start().await;
    let preview = get(&app, "/makers/as6/preview").await;
    assert_eq!((&preview["original"], &preview["roles"]), (&json!("猫太郎"), &json!(["Director", "Voice actor"])));
    assert_eq!(all(&preview["titles"], "contentId"), ["2", "1", "60"]);
    assert_eq!(preview["titles"][1]["roles"], json!(["Director", "Script (eps 1-3)"]), "a title is there once");

    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "1" })).await;
    let preview = get(&app, "/makers/as6/preview").await;
    assert_eq!(all(&preview["titles"], "contentId"), ["1", "2", "60"]);
    let (status, error) = call(&app, "GET", "/makers/s7/preview", Value::Null).await;
    assert_eq!((status, &error["code"]), (404, &json!("media.makerNotFound")));
}

#[tokio::test]
async fn a_favorite_works_without_its_source() {
    let (sources, state, app) = start().await;
    for id in ["s5", "s5", "p1", "ast5"] {
        assert_eq!(favorite(&app, "PUT", id).await.0, 200);
    }
    assert_eq!(favorite(&app, "PUT", "s7").await.1["code"], "media.makerNotFound");
    // The source gives only v1 for this person, and the record of the new log has one more title.
    add(&app, json!({ "type": "vn", "time": 60, "mediaId": "v2" })).await;
    state.repair().await;

    sources.set_down(true);
    let favorites = get(&app, FAVORITES).await;
    assert_eq!(all(&favorites, "makerId"), ["s5", "p1", "ast5"]);
    assert_eq!((&favorites[1]["roles"], &favorites[2]["roles"]), (&json!(["Developer"]), &json!(["Studio"])));
    assert_eq!(favorites[0]["original"], "猫太郎");
    assert_eq!(all(&favorites[0]["titles"], "contentId"), ["v2", "v1"], "a log puts a title first");
    assert!(kept_covers::wanted(&state.store()).contains("https://s4.anilist.co/a.jpg"));
}

#[tokio::test]
async fn arranges_and_removes_the_favorites() {
    let (_, _, app) = start().await;
    for id in ["s5", "p1", "as6"] {
        favorite(&app, "PUT", id).await;
    }
    let order = json!({ "makers": [{ "makerId": "as6", "note": " cat " }, { "makerId": "x" }, { "makerId": "s5", "note": "" }] });
    let (_, favorites) = call(&app, "PATCH", FAVORITES, order).await;
    assert_eq!((all(&favorites, "makerId"), &favorites[0]["note"]), (vec!["as6", "s5"], &json!("cat")));
    assert_eq!((&favorites[1]["note"], all(&favorites[1]["titles"], "contentId")), (&Value::Null, vec!["v1"]));
    assert_eq!(call(&app, "PATCH", FAVORITES, json!({})).await.1["code"], "favorites.mustBeArray");
    assert_eq!(all(&favorite(&app, "DELETE", "as6").await.1, "makerId"), ["s5"]);
}

#[tokio::test]
async fn names_the_voice_actors_of_a_title() {
    let (_, _, app) = start().await;
    assert_eq!(get(&app, "/media/anime/1/actors").await, json!([{ "id": "as77", "name": "Voice", "original": "声" }]));
    assert_eq!(get(&app, "/media/manga/20/actors").await, json!([]));
}
