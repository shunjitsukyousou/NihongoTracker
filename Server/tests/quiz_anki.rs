//! Quiz cards that go to Anki and come from it, with a fake AnkiConnect.
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::extract::State;
use axum::http::Request;
use axum::routing::post;
use axum::{Json, Router};
use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use http_body_util::BodyExt;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use serde_json::{json, Value};
use tower::ServiceExt;

use crate::common::{call, encode, get, new_server, send, server_with};

/// The notes and the files of the fake Anki.
#[derive(Default)]
struct Anki {
    notes: Vec<Value>,
    files: Vec<(String, String)>,
}

type Shared = Arc<Mutex<Anki>>;

/// The text of the field in a search such as `"note:Basic" "Front:駅"`.
fn searched(query: &str) -> String {
    let text = query.split_once("\"Front:").expect("the search names the field").1;
    text.trim_end_matches('"').replace('\\', "")
}

fn answer(anki: &mut Anki, request: &Value) -> Value {
    assert_eq!(request["version"], 6, "each action needs a version");
    let params = &request["params"];
    let result = match request["action"].as_str().unwrap() {
        "deckNames" => json!(["Default", "日本語"]),
        "modelNames" => json!(["Cloze", "Basic"]),
        "modelFieldNames" => if params["modelName"] == "Basic" { json!(["Front", "Back"]) } else { json!(["Text"]) },
        "multi" => {
            let actions = params["actions"].as_array().unwrap();
            Value::Array(actions.iter().map(|action| answer(anki, action)).collect())
        }
        "findNotes" => {
            let query = params["query"].as_str().unwrap();
            let is_found = |note: &Value| match query.starts_with("\"deck:") {
                true => true,
                // The search of Anki takes small and large letters as the same.
                false => note["fields"]["Front"].as_str().unwrap().to_lowercase() == searched(query).to_lowercase(),
            };
            anki.notes.iter().enumerate().filter(|(_, note)| is_found(note)).map(|(index, _)| json!(index)).collect()
        }
        "notesInfo" => {
            let ids = params["notes"].as_array().unwrap().iter().map(|id| id.as_u64().unwrap() as usize);
            ids.map(|id| {
                let field = |name: &str, order: i64| json!({ "value": anki.notes[id]["fields"][name], "order": order });
                json!({ "modelName": "Basic", "fields": { "Back": field("Back", 1), "Front": field("Front", 0) } })
            })
            .collect()
        }
        "addNote" => {
            let note = &params["note"];
            assert_eq!((&note["deckName"], &note["modelName"]), (&json!("日本語"), &json!("Basic")));
            if note["fields"]["Front"] == "bad" {
                return json!({ "result": null, "error": "Anki refuses it" });
            }
            anki.notes.push(note.clone());
            json!(anki.notes.len())
        }
        "storeMediaFile" => {
            assert_eq!(params["deleteExisting"], false, "a file of the owner in Anki must stay");
            let name = format!("new-{}", params["filename"].as_str().unwrap());
            anki.files.push((name.clone(), params["data"].as_str().unwrap().into()));
            json!(name)
        }
        "retrieveMediaFile" => {
            let file = anki.files.iter().find(|(name, _)| params["filename"] == name.as_str());
            file.map_or(json!(false), |(_, data)| json!(data))
        }
        action => panic!("unexpected action {action}"),
    };
    json!({ "result": result, "error": null })
}

async fn with_anki() -> (Router, Shared) {
    let anki = Shared::default();
    let handler = |State(anki): State<Shared>, Json(request): Json<Value>| async move {
        Json(answer(&mut anki.lock().unwrap(), &request))
    };
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    let fake = Router::new().route("/", post(handler)).with_state(anki.clone());
    tokio::spawn(async move { axum::serve(listener, fake).await });
    (server_with(Store::in_memory().unwrap(), Config { anki: url, ..Config::default() }), anki)
}

fn target() -> Value {
    json!({ "deck": "日本語", "noteType": "Basic", "question": "Front", "answers": "Back", "note": null })
}

fn card(deck: &Value, question: &str) -> Value {
    json!({ "deckId": deck, "question": question, "answers": ["えき", "eki"], "note": "Station" })
}

#[tokio::test]
async fn adds_cards_that_anki_does_not_have() {
    let (app, anki) = with_anki().await;
    assert_eq!(
        get(&app, "/quiz/anki").await,
        json!({ "decks": ["Default", "日本語"], "noteTypes": [{ "name": "Basic", "fields": ["Front", "Back"] }, { "name": "Cloze", "fields": ["Text"] }] })
    );
    let deck = json!({ "channel": "ja", "name": "station", "title": "Station", "cards": [{ "question": "駅 [sound:eki.mp3]", "answers": ["えき"] }] });
    let (_, deck) = call(&app, "POST", "/quiz/decks", deck).await;
    let id = &deck["_id"];
    let upload = Request::put(format!("/api/quiz/decks/{}/files/eki.mp3", id.as_str().unwrap())).body(Body::from("audio")).unwrap();
    assert_eq!(send(&app, upload).await.0, 204);

    let path = "/quiz/channels/ja/anki";
    let cards = json!({ "cards": [card(id, "駅 [sound:eki.mp3]"), card(id, "V"), card(id, "v <1>"), card(id, "V"), card(id, "bad"), card(id, "x [image:gone.png]")] });
    let (status, error) = call(&app, "POST", &format!("{path}/cards"), cards.clone()).await;
    assert_eq!((status, &error["code"]), (409, &json!("quiz.noAnkiTarget")));
    assert_eq!(get(&app, path).await, Value::Null);
    assert_eq!(call(&app, "PUT", path, target()).await, (200, target()));
    assert_eq!(get(&app, path).await, target());
    assert_eq!(get(&app, "/quiz/channels/zh/anki").await, Value::Null, "each channel has its own choice");

    // Anki has the small letter, which its search does not tell from the large one.
    anki.lock().unwrap().notes.push(json!({ "fields": { "Front": "v", "Back": "velocity" } }));
    let (status, result) = call(&app, "POST", &format!("{path}/cards"), cards.clone()).await;
    assert_eq!(status, 200, "{result}");
    assert_eq!(result, json!({ "added": 4, "known": 1, "failed": 1, "missingFiles": 1, "error": "Anki refuses it" }));
    let notes: Vec<Value> = anki.lock().unwrap().notes[1..].iter().map(|note| note["fields"]["Front"].clone()).collect();
    assert_eq!(notes, ["駅 [sound:new-eki.mp3]", "V", "v &lt;1&gt;", "x"]);
    assert_eq!(anki.lock().unwrap().notes[1]["fields"]["Back"], "えき, eki<br><br>Station");
    assert_eq!(anki.lock().unwrap().files, [("new-eki.mp3".to_string(), STANDARD.encode("audio"))]);

    let (_, again) = call(&app, "POST", &format!("{path}/cards"), cards).await;
    assert_eq!((&again["added"], &again["known"]), (&json!(0), &json!(5)));
}

#[tokio::test]
async fn refuses_a_target_that_cannot_work() {
    let (app, _) = with_anki().await;
    let path = "/quiz/channels/ja/anki";
    for (field, value) in [("deck", json!("")), ("answers", json!("Front")), ("question", Value::Null)] {
        let mut body = target();
        body[field] = value;
        assert_eq!(call(&app, "PUT", path, body).await.0, 400, "{field}");
    }
    let mut gone = target();
    gone["deck"] = json!("Another profile");
    call(&app, "PUT", path, gone).await;
    let (status, error) = call(&app, "POST", &format!("{path}/cards"), json!({ "cards": [card(&json!("d"), "駅")] })).await;
    assert_eq!((status, &error["code"]), (409, &json!("quiz.ankiDeckGone")));

    let closed = new_server();
    let mut body = target();
    body["note"] = json!("Extra");
    assert_eq!(call(&closed, "PUT", path, body).await.0, 200, "the choice needs no open Anki");
    let (status, error) = call(&closed, "GET", "/quiz/anki", json!({})).await;
    assert_eq!((status, &error["code"]), (502, &json!("ankiConnect.unavailable")));
}

#[tokio::test]
async fn reads_the_notes_and_the_files_of_a_deck() {
    let (app, anki) = with_anki().await;
    {
        let mut anki = anki.lock().unwrap();
        anki.notes.push(json!({ "fields": { "Front": "<b>駅</b>", "Back": "えき" } }));
        anki.files.push(("駅 1.mp3".into(), STANDARD.encode("audio")));
    }
    assert_eq!(
        get(&app, &format!("/quiz/anki/notes?deck={}", encode("日本語"))).await,
        json!([{ "noteType": "Basic", "fields": ["Front", "Back"], "rows": [["<b>駅</b>", "えき"]] }])
    );
    let file = |name: &str| Request::get(format!("/api/quiz/anki/files/{}", encode(name).replace('+', "%20"))).body(Body::empty()).unwrap();
    let response = app.clone().oneshot(file("駅 1.mp3")).await.unwrap();
    assert_eq!(response.headers()["content-type"], "application/octet-stream");
    assert_eq!(response.into_body().collect().await.unwrap().to_bytes(), "audio");
    assert_eq!(send(&app, file("gone.mp3")).await.0, 404);
}
