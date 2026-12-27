//! Characters that the owner pins to the profile.
use axum::Router;
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::kept_covers;
use nihongotracker::store::Store;
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{app_with, call, get};

const PINS: &str = "/users/favorite-characters";

async fn start() -> (Sources, App, Router) {
    let (sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state.clone(), None);
    (sources, state, app)
}

fn ids(characters: &Value) -> Vec<&str> {
    characters.as_array().unwrap().iter().map(|character| character["characterId"].as_str().unwrap()).collect()
}

#[tokio::test]
async fn reads_the_characters_of_both_sources() {
    let (_, _, app) = start().await;
    assert_eq!(ids(&get(&app, "/media/vn/v1/characters").await), ["c9", "c10"]);
    let characters = get(&app, "/media/anime/1/characters").await;
    assert_eq!(ids(&characters), ["ac11", "ac12", "ac13"], "a character of two pages is there once");
    let first = &characters[0];
    assert_eq!((&first["role"], &first["original"], &first["age"]), (&json!("primary"), &json!("猫 11"), &json!("17")));
    assert_eq!(first["description"], "Height: 160 cm. [spoiler]She is a cat.[/spoiler]");
    assert_eq!((&characters[1]["role"], &characters[1]["description"]), (&json!("side"), &Value::Null));
    assert_eq!(get(&app, "/media/book/b1/characters").await, json!([]));
}

#[tokio::test]
async fn a_pin_works_without_its_source() {
    let (sources, state, app) = start().await;
    let (status, pins) = call(&app, "PUT", "/media/anime/1/characters/ac11/favorite", Value::Null).await;
    assert_eq!(status, 200, "{pins}");
    call(&app, "PUT", "/media/vn/v1/characters/c9/favorite", Value::Null).await;
    call(&app, "PUT", "/media/vn/v1/characters/c9/favorite", Value::Null).await;
    let (status, error) = call(&app, "PUT", "/media/vn/v1/characters/c8/favorite", Value::Null).await;
    assert_eq!((status, &error["code"]), (404, &json!("favorites.unknownCharacter")));

    sources.set_down(true);
    let pins = get(&app, PINS).await;
    assert_eq!(ids(&pins), ["ac11", "c9"]);
    assert_eq!((&pins[0]["name"], &pins[0]["image"]), (&json!("Neko 11"), &json!("https://s4.anilist.co/11.jpg")));
    assert_eq!(pins[0]["media"]["title"]["contentTitleNative"], "猫物語", "the title has no log");
    assert!(kept_covers::wanted(&state.store()).contains("https://s4.anilist.co/11.jpg"));
}

#[tokio::test]
async fn arranges_and_removes_the_pins() {
    let (_, _, app) = start().await;
    for id in ["ac11", "ac12", "ac13"] {
        call(&app, "PUT", &format!("/media/anime/1/characters/{id}/favorite"), Value::Null).await;
    }
    let order = json!({ "characters": [{ "characterId": "ac13", "note": " cat " }, { "characterId": "x" }, { "characterId": "ac11", "note": "" }] });
    let (_, pins) = call(&app, "PATCH", PINS, order).await;
    assert_eq!((ids(&pins), &pins[0]["note"], &pins[1]["note"]), (vec!["ac13", "ac11"], &json!("cat"), &Value::Null));
    let long = json!({ "characters": [{ "characterId": "ac13", "note": "猫".repeat(501) }] });
    assert_eq!(call(&app, "PATCH", PINS, long).await.1["code"], "favorites.noteTooLong");
    let (_, pins) = call(&app, "DELETE", &format!("{PINS}/ac13"), Value::Null).await;
    assert_eq!(ids(&pins), ["ac11"]);
}
