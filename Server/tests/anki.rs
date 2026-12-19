//! Anki decks attached to languages, and their review time from a fake AnkiConnect.
mod common;

use axum::routing::post;
use axum::{Json, Router};
use common::{call, get, server, server_with};
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use serde_json::{json, Value};

/// A review row of `cardReviews`: ID, card, usn, ease, interval, last interval, factor, time, type.
fn review(id: i64, time: i64) -> Value {
    json!([id, 1, 0, 3, 1, 0, 2500, time, 1])
}

/// Answers like AnkiConnect with two decks and a subdeck.
async fn answer(Json(request): Json<Value>) -> Json<Value> {
    assert_eq!(request["version"], 6);
    let result = match request["action"].as_str().unwrap() {
        "deckNames" => json!(["Default", "日本語", "日本語::Kanji", "中文"]),
        "multi" => {
            let actions = request["params"]["actions"].as_array().unwrap();
            let mut decks: Vec<&str> = actions.iter().map(|action| action["params"]["deck"].as_str().unwrap()).collect();
            decks.sort();
            decks.dedup();
            assert_eq!(decks.len(), actions.len(), "each deck is read once");
            let results: Vec<Value> = actions
                .iter()
                .map(|action| {
                    assert_eq!(action["version"], 6, "each action needs a version");
                    let since = action["params"]["startID"].as_i64().unwrap();
                    let rows: Vec<Value> = match action["params"]["deck"].as_str().unwrap() {
                        "日本語" => vec![review(100, 60_000), review(200, 30_000)],
                        "日本語::Kanji" => vec![review(150, 90_000), review(300, 0)],
                        "中文" => vec![review(120, 45_000)],
                        _ => vec![],
                    };
                    let rows: Vec<Value> = rows.into_iter().filter(|row| row[0].as_i64().unwrap() > since).collect();
                    json!({ "result": rows, "error": null })
                })
                .collect();
            json!(results)
        }
        action => panic!("unexpected action {action}"),
    };
    Json(json!({ "result": result, "error": null }))
}

async fn with_anki() -> Router {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, Router::new().route("/", post(answer))).await });
    server_with(Store::in_memory().unwrap(), Config { anki: url, ..Config::default() })
}

fn deck<'a>(overview: &'a Value, name: &str) -> &'a Value {
    overview["decks"].as_array().unwrap().iter().find(|deck| deck["name"] == name).unwrap()
}

#[tokio::test]
async fn counts_the_review_time_since_the_last_log() {
    let app = with_anki().await;
    let (status, japanese) = call(&app, "POST", "/anki/decks", json!({ "name": "日本語", "since": 0 })).await;
    assert_eq!(status, 201, "{japanese}");
    assert_eq!(japanese["language"], "ja", "the default language of the user");
    let (status, _) = call(&app, "POST", "/anki/decks", json!({ "name": "中文", "language": "zh", "since": 0 })).await;
    assert_eq!(status, 201);
    let (status, error) = call(&app, "POST", "/anki/decks", json!({ "name": "日本語" })).await;
    assert_eq!((status, &error["code"]), (409, &json!("ankiDeck.exists")));

    let overview = get(&app, "/anki").await;
    assert_eq!(overview["connected"], true);
    assert_eq!(overview["ankiDecks"], json!(["Default", "中文", "日本語", "日本語::Kanji"]));
    let pending = &deck(&overview, "日本語")["pending"];
    assert_eq!(pending, &json!({ "reviews": 3, "time": 180_000, "until": 300 }), "the subdeck counts too");
    assert_eq!(deck(&overview, "中文")["language"], "zh");

    let id = japanese["_id"].as_str().unwrap();
    let (status, _) = call(&app, "PATCH", &format!("/anki/decks/{id}"), json!({ "loggedUntil": 150 })).await;
    assert_eq!(status, 200);
    let overview = get(&app, "/anki").await;
    assert_eq!(deck(&overview, "日本語")["pending"], json!({ "reviews": 1, "time": 30_000, "until": 300 }));

    let (status, _) = call(&app, "PATCH", &format!("/anki/decks/{id}"), json!({ "language": "zh-TW" })).await;
    assert_eq!(status, 200);
    let (status, _) = call(&app, "DELETE", &format!("/anki/decks/{id}"), json!({})).await;
    assert_eq!(status, 204);
    assert_eq!(get(&app, "/anki").await["decks"].as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn counts_a_review_once_for_the_most_specific_deck() {
    let app = with_anki().await;
    let (status, _) = call(&app, "POST", "/anki/decks", json!({ "name": "日本語", "language": "ja", "since": 0 })).await;
    assert_eq!(status, 201);
    let (status, _) = call(&app, "POST", "/anki/decks", json!({ "name": "日本語::Kanji", "language": "zh", "since": 0 })).await;
    assert_eq!(status, 201);

    let overview = get(&app, "/anki").await;
    assert_eq!(deck(&overview, "日本語")["pending"], json!({ "reviews": 2, "time": 90_000, "until": 200 }));
    assert_eq!(deck(&overview, "日本語::Kanji")["pending"], json!({ "reviews": 1, "time": 90_000, "until": 300 }));
}

#[tokio::test]
async fn keeps_the_decks_while_anki_is_closed() {
    let app = server(Store::in_memory().unwrap());
    let (status, _) = call(&app, "POST", "/anki/decks", json!({ "name": "Mining", "language": "ja" })).await;
    assert_eq!(status, 201);
    let overview = get(&app, "/anki").await;
    assert_eq!(overview["connected"], false);
    assert_eq!((&overview["decks"][0]["name"], &overview["decks"][0]["pending"]), (&json!("Mining"), &Value::Null));
    let (status, error) = call(&app, "POST", "/anki/decks", json!({ "name": "  " })).await;
    assert_eq!((status, &error["code"]), (400, &json!("ankiDeck.invalid")));
}
