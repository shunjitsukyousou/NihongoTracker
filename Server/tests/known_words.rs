//! The known words of Anki, and how much of a title they are.
use axum::routing::post;
use axum::{Json, Router};
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get};

/// Answers like AnkiConnect with two decks. The word of the note 3 is not mature.
async fn answer(Json(request): Json<Value>) -> Json<Value> {
    let note = |id: i64| match id {
        1 => json!({ "Sentence": { "value": "猫がいる。猫が水を飲む。とても長い文です。", "order": 0 }, "Word": { "value": "<b>猫</b>[ねこ]", "order": 1 } }),
        2 => json!({ "Sentence": { "value": "", "order": 0 }, "Word": { "value": "食べる", "order": 1 } }),
        _ => json!({ "Sentence": { "value": "", "order": 0 }, "Word": { "value": "犬", "order": 1 } }),
    };
    let result = match request["action"].as_str().unwrap() {
        "deckNames" => json!(["日本語", "日本語::中文"]),
        "findNotes" => match request["params"]["query"].as_str().unwrap() {
            r#""deck:日本語""# => json!([1, 2, 3]),
            r#""deck:日本語" prop:ivl>=21 -"deck:日本語::中文""# => json!([1, 2]),
            query => panic!("unexpected query {query}"),
        },
        "notesInfo" => {
            let notes = request["params"]["notes"].as_array().unwrap();
            notes.iter().map(|id| json!({ "fields": note(id.as_i64().unwrap()) })).collect()
        }
        action => panic!("unexpected action {action}"),
    };
    Json(json!({ "result": result, "error": null }))
}

#[tokio::test]
async fn estimates_how_much_of_a_title_the_owner_knows() {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let anki = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, Router::new().route("/", post(answer))).await });
    let (sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), Config { anki, ..config }, Catalogue::in_memory());
    let app = router(state.clone(), None);
    // Jiten has the word list of the VN, and it does not know the anime 2.
    add(&app, json!({ "type": "vn", "chars": 100, "time": 10, "mediaId": "v1" })).await;
    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "2" })).await;
    let deck = call(&app, "POST", "/anki/decks", json!({ "name": "日本語", "language": "ja" })).await.1;
    call(&app, "POST", "/anki/decks", json!({ "name": "日本語::中文", "language": "zh" })).await;
    let deck = deck["_id"].as_str().unwrap();

    state.update_known_words().await;
    assert_eq!(sources.take("/download"), 0, "nothing starts before the owner chooses a field");
    let fields = get(&app, &format!("/anki/decks/{deck}/fields")).await;
    assert_eq!(fields["suggested"], "Word");
    assert_eq!(fields["fields"][1], json!({ "name": "Word", "example": "猫" }));

    let (code, report) = call(&app, "PUT", &format!("/anki/decks/{deck}/words"), json!({ "field": "Word" })).await;
    assert_eq!((code, &report["isOn"], &report["words"], &report["waiting"]), (200, &json!(true), &json!(2), &json!(2)));
    state.update_known_words().await;
    let report = get(&app, "/anki/words").await;
    assert_eq!((&report["titles"], &report["waiting"]), (&json!(1), &json!(0)));
    let list = get(&app, "/users/learner/immersionlist").await;
    // The word 猫 is 6 times in the text, 犬 2 times, and の has no kanji.
    assert_eq!((&list["vn"][0]["knownWords"], &list["anime"][0]["knownWords"]), (&json!(75), &Value::Null));
    assert_eq!(sources.take("/download"), 1);
    state.update_known_words().await;
    assert_eq!(sources.take("/download"), 0, "the words stay on the computer");

    call(&app, "PUT", &format!("/anki/decks/{deck}/words"), json!({ "field": null })).await;
    state.update_known_words().await;
    assert_eq!(get(&app, "/users/learner/immersionlist").await["vn"][0]["knownWords"], Value::Null);
}
