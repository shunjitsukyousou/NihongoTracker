//! The decks of the quizzes, their reports, and the cards that the owner misses.
use crate::common::{call, get, new_server, send};
use axum::body::Body;
use axum::http::{header, Request};
use axum::Router;
use http_body_util::BodyExt;
use tower::ServiceExt;
use serde_json::{json, Value};

const MATH: &str = "57e000000000000000000000";

fn deck(name: &str) -> Value {
    json!({
        "channel": "ja", "name": name, "title": "Station words", "instructions": "Type the reading.",
        "cards": [
            { "question": "駅", "answers": ["えき"], "note": "Station" },
            { "question": "後", "answers": ["あと", " のち ", ""] },
        ],
    })
}

async fn create(app: &Router, body: Value) -> Value {
    let (status, deck) = call(app, "POST", "/quiz/decks", body).await;
    assert_eq!(status, 201, "{deck}");
    deck
}

async fn code(app: &Router, method: &str, path: &str, body: Value) -> (u16, String) {
    let (status, error) = call(app, method, path, body).await;
    (status, error["code"].as_str().unwrap_or_default().into())
}

/// A report of one quiz, with the questions that were right or missed.
fn report(deck: &Value, minute: usize, answers: &[(&str, bool)]) -> Value {
    let answers: Vec<Value> = answers
        .iter()
        .map(|(question, right)| {
            json!({ "deckId": deck["_id"], "question": question, "answer": "x", "note": "", "typed": "y", "right": right, "tries": 1, "seconds": 2.5 })
        })
        .collect();
    let moment = |second: usize| format!("2026-12-26T10:{minute:02}:{second:02}Z");
    json!({ "channel": "ja", "title": "Station words", "startedAt": moment(0), "endedAt": moment(30), "answers": answers })
}

async fn finish(app: &Router, body: Value) -> Value {
    let (status, report) = call(app, "POST", "/quiz/reports", body).await;
    assert_eq!(status, 201, "{report}");
    report
}

#[tokio::test]
async fn keeps_decks() {
    let app = new_server();
    let made = create(&app, deck("N5")).await;
    assert_eq!((&made["name"], &made["cards"]), (&json!("n5"), &json!(2)), "a name is in small letters");
    assert_eq!(get(&app, "/quiz/decks").await, json!([made]));
    let path = format!("/quiz/decks/{}", made["_id"].as_str().unwrap());
    let full = get(&app, &path).await;
    assert_eq!(full["cards"][1], json!({ "question": "後", "answers": ["あと", "のち"], "note": "" }));

    let many: Vec<Value> = (0..10_000).map(|n| json!({ "question": format!("{n}"), "answers": ["あ".repeat(100)] })).collect();
    let mut large = deck("large");
    large["cards"] = json!(many);
    assert_eq!(create(&app, large).await["cards"], 10_000, "a deck can be larger than other requests");

    // The same name fits in another channel, but not twice in one.
    assert_eq!(code(&app, "POST", "/quiz/decks", deck("n5")).await, (409, "quiz.nameExists".into()));
    let mut other = deck("n5");
    other["channel"] = json!(MATH);
    create(&app, other).await;

    let (status, changed) = call(&app, "PATCH", &path, json!({ "title": "Words" })).await;
    assert_eq!((status, &changed["title"], &changed["cards"]), (200, &json!("Words"), &json!(2)));
    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 204);
    assert_eq!(code(&app, "DELETE", &path, json!({})).await, (404, "quiz.deckNotFound".into()));
}

#[tokio::test]
async fn refuses_decks_that_a_command_cannot_start() {
    let app = new_server();
    for name in ["", "two words", "20", "mistakes", "conquest", "a-name-that-is-longer-than-it-can-be"] {
        assert_eq!(code(&app, "POST", "/quiz/decks", deck(name)).await, (400, "quiz.invalidName".into()), "{name}");
    }
    let with = |field: &str, value: Value| {
        let mut body = deck("n5");
        body[field] = value;
        body
    };
    let twice = json!([{ "question": "駅", "answers": ["えき"] }, { "question": "駅 ", "answers": ["eki"] }]);
    for (field, value, expected) in [
        ("channel", json!("japanese"), "common.validationError"),
        ("title", json!(" "), "quiz.invalidTitle"),
        ("cards", json!("駅"), "common.validationError"),
        ("cards", json!([{ "question": "駅", "answers": [" "] }]), "quiz.invalidCard"),
        ("cards", twice, "quiz.invalidCard"),
    ] {
        assert_eq!(code(&app, "POST", "/quiz/decks", with(field, value)).await, (400, expected.into()), "{field}");
    }
    assert_eq!(get(&app, "/quiz/decks").await, json!([]));
}

#[tokio::test]
async fn puts_quizzes_inside_others() {
    let app = new_server();
    let make = |name: &str, parent: &Value, instructions: &str, questions: &[&str]| {
        let cards: Vec<Value> = questions.iter().map(|question| json!({ "question": question, "answers": ["x"] })).collect();
        json!({ "channel": "ja", "name": name, "title": name, "instructions": instructions, "parent": parent, "cards": cards })
    };
    let top = create(&app, make("geometry", &Value::Null, "Type the formula.", &[])).await;
    let plane = create(&app, make("plane", &top["_id"], "", &["area"])).await;
    let square = create(&app, make("square", &plane["_id"], "Type the side.", &["diagonal", "area"])).await;
    let circle = create(&app, make("circle", &Value::Null, "", &["radius"])).await;
    assert_eq!((&top["cards"], &square["parent"]), (&json!(0), &plane["_id"]));

    let id = |deck: &Value| deck["_id"].as_str().unwrap().to_string();
    let questions = |cards: Value| {
        let mut found: Vec<String> = cards.as_array().unwrap().iter().map(|card| card["question"].as_str().unwrap().into()).collect();
        found.sort();
        found
    };
    let all = get(&app, &format!("/quiz/cards?deck={}", id(&top))).await;
    let texts: Vec<_> = all.as_array().unwrap().iter().map(|card| (&card["question"], &card["deckId"], &card["instructions"])).collect();
    assert_eq!(
        texts,
        [(&json!("area"), &plane["_id"], &json!("Type the formula.")), (&json!("diagonal"), &square["_id"], &json!("Type the side."))],
        "the same card comes once, and a quiz without instructions has the ones above it"
    );
    let mixed = get(&app, &format!("/quiz/cards?deck={}&deck={}&deck={}", id(&square), id(&circle), id(&plane))).await;
    assert_eq!(questions(mixed), ["area", "diagonal", "radius"], "a quiz inside another one of the mix counts once");
    assert_eq!(code(&app, "GET", "/quiz/cards?deck=57e000000000000000000009", json!({})).await.0, 404);

    let path = |deck: &Value| format!("/quiz/decks/{}", id(deck));
    for parent in [&top, &square] {
        let expected = (400, "quiz.parentInside".to_string());
        assert_eq!(code(&app, "PATCH", &path(&top), json!({ "parent": parent["_id"] })).await, expected);
    }
    let mut other = make("other", &top["_id"], "", &[]);
    other["channel"] = json!(MATH);
    assert_eq!(code(&app, "POST", "/quiz/decks", other).await.0, 404, "a parent is in the same channel");

    assert_eq!(call(&app, "DELETE", &path(&plane), json!({})).await.0, 204);
    assert_eq!(get(&app, &path(&square)).await["parent"], top["_id"], "the quizzes of a deleted one move up");
}

#[tokio::test]
async fn keeps_reports_once() {
    let app = new_server();
    let made = create(&app, deck("n5")).await;
    let old = finish(&app, report(&made, 1, &[("駅", true)])).await;
    let save = || {
        let request = Request::post("/api/quiz/reports").header("content-type", "application/json").header("idempotency-key", "run-1");
        send(&app, request.body(Body::from(report(&made, 2, &[("駅", false)]).to_string())).unwrap())
    };
    let (first, second) = (save().await, save().await);
    assert_eq!((first.0, &first.1), (201, &second.1));

    let list = get(&app, "/quiz/reports?channel=ja&limit=1").await;
    assert_eq!((&list["total"], &list["reports"]), (&json!(2), &json!([first.1])), "the newest one is first");
    assert_eq!(get(&app, "/quiz/reports?channel=zh").await["total"], 0);

    let mut empty = report(&made, 3, &[]);
    assert_eq!(call(&app, "POST", "/quiz/reports", empty.clone()).await.0, 400);
    empty = report(&made, 3, &[("駅", true)]);
    empty["endedAt"] = json!("2020-01-01T00:00:00Z");
    assert_eq!(call(&app, "POST", "/quiz/reports", empty).await.0, 400, "a quiz cannot end before its start");

    let path = format!("/quiz/reports/{}", old["_id"].as_str().unwrap());
    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 204);
    assert_eq!(code(&app, "DELETE", &path, json!({})).await, (404, "quiz.reportNotFound".into()));
}

#[tokio::test]
async fn lists_the_cards_that_the_owner_misses() {
    let app = new_server();
    let made = create(&app, deck("n5")).await;
    let missed = |list: &Value| -> Vec<(String, u64)> {
        let row = |card: &Value| (card["question"].as_str().unwrap().into(), card["missed"].as_u64().unwrap());
        list.as_array().unwrap().iter().map(row).collect()
    };
    // The last report arrives first, as after a sync.
    let last = finish(&app, report(&made, 9, &[("後", false)])).await;
    finish(&app, report(&made, 1, &[("駅", false), ("後", true)])).await;
    finish(&app, report(&made, 2, &[("駅", false), ("後", true)])).await;
    finish(&app, report(&made, 3, &[("後", true)])).await;
    let list = get(&app, "/quiz/mistakes?channel=ja").await;
    assert_eq!(missed(&list), [("駅".into(), 2), ("後".into(), 1)]);
    assert_eq!((&list[1]["answers"], &list[1]["deckId"]), (&json!(["あと", "のち"]), &made["_id"]));

    // Three right answers in a row take a card from the list.
    finish(&app, report(&made, 10, &[("駅", true), ("駅", true)])).await;
    assert_eq!(get(&app, "/quiz/mistakes?channel=ja").await.as_array().unwrap().len(), 2);
    finish(&app, report(&made, 11, &[("駅", true)])).await;
    assert_eq!(missed(&get(&app, "/quiz/mistakes?channel=ja").await), [("後".into(), 1)]);

    // A deleted report no longer counts.
    call(&app, "DELETE", &format!("/quiz/reports/{}", last["_id"].as_str().unwrap()), json!({})).await;
    assert_eq!(get(&app, "/quiz/mistakes?channel=ja").await, json!([]));
}

#[tokio::test]
async fn counts_a_quiz_of_the_app_as_one_mistake() {
    let app = new_server();
    let quiz = json!({ "_id": "3d5e0f81d652bf1c2854688b" });
    let run = |minute: usize, answers: &[(&str, bool)]| {
        let mut body = report(&quiz, minute, answers);
        for answer in body["answers"].as_array_mut().unwrap() {
            answer["generated"] = json!(true);
        }
        body
    };
    let saved = finish(&app, run(1, &[("1+2", false), ("3+4", true), ("5+6", false)])).await;
    assert_eq!(saved["answers"][0]["generated"], true);
    let list = get(&app, "/quiz/mistakes?channel=ja").await;
    assert_eq!(list.as_array().unwrap().len(), 1);
    let expected = json!({
        "deckId": quiz["_id"], "deckTitle": null, "generated": true, "question": "5+6", "answers": ["x"], "note": "",
        "missed": 2, "lastMissedAt": saved["endedAt"],
    });
    assert_eq!(list[0], expected, "the last missed problem stands for its quiz");
    finish(&app, run(2, &[("7+8", true), ("1+2", true), ("2+2", true)])).await;
    assert_eq!(get(&app, "/quiz/mistakes?channel=ja").await, json!([]), "other numbers of the same kind count too");
}

#[tokio::test]
async fn leaves_out_mistakes_of_cards_that_are_gone() {
    let app = new_server();
    let made = create(&app, deck("n5")).await;
    finish(&app, report(&made, 1, &[("駅", false), ("後", false)])).await;
    let path = format!("/quiz/decks/{}", made["_id"].as_str().unwrap());
    call(&app, "PATCH", &path, json!({ "cards": [{ "question": "駅", "answers": ["エキ"] }] })).await;
    let list = get(&app, "/quiz/mistakes?channel=ja").await;
    assert_eq!((list.as_array().unwrap().len(), &list[0]["answers"]), (1, &json!(["エキ"])));
    call(&app, "DELETE", &path, json!({})).await;
    assert_eq!(get(&app, "/quiz/mistakes?channel=ja").await, json!([]));
    assert_eq!(get(&app, "/quiz/reports?channel=ja").await["total"], 1, "the report stays");
}

async fn upload(app: &Router, method: &str, path: &str, bytes: Vec<u8>) -> (u16, Value) {
    send(app, Request::builder().method(method).uri(format!("/api{path}")).body(Body::from(bytes)).unwrap()).await
}

/// Follows the address of a file of a card.
async fn file(app: &Router, path: &str) -> (String, Vec<u8>) {
    let ask = |uri: String| app.clone().oneshot(Request::get(uri).body(Body::empty()).unwrap());
    let answer = ask(format!("/api{path}")).await.unwrap();
    assert_eq!(answer.status(), 307, "{path}");
    let answer = ask(answer.headers()[header::LOCATION].to_str().unwrap().into()).await.unwrap();
    assert_eq!(answer.status(), 200);
    let kind = answer.headers()[header::CONTENT_TYPE].to_str().unwrap().to_string();
    (kind, answer.into_body().collect().await.unwrap().to_bytes().to_vec())
}

#[tokio::test]
async fn counts_a_typo_as_right() {
    let app = new_server();
    let made = create(&app, deck("n5")).await;
    let saved = finish(&app, report(&made, 1, &[("駅", false), ("後", false)])).await;
    let path = format!("/quiz/reports/{}", saved["_id"].as_str().unwrap());
    let (status, changed) = call(&app, "PATCH", &path, json!({ "right": [1] })).await;
    assert_eq!((status, &changed["answers"][0]["right"], &changed["answers"][1]["right"]), (200, &json!(false), &json!(true)));
    assert_eq!(changed["answers"][1]["typed"], "y", "the report keeps what the owner typed");
    assert_eq!(get(&app, "/quiz/reports?channel=ja").await["reports"], json!([changed]));
    let mistakes = get(&app, "/quiz/mistakes?channel=ja").await;
    assert_eq!((mistakes.as_array().unwrap().len(), &mistakes[0]["question"]), (1, &json!("駅")));

    for right in [json!([2]), json!([-1]), json!("1"), Value::Null] {
        assert_eq!(call(&app, "PATCH", &path, json!({ "right": right })).await.0, 400, "{right}");
    }
    let expected = (404, "quiz.reportNotFound".to_string());
    assert_eq!(code(&app, "PATCH", "/quiz/reports/57e000000000000000000009", json!({ "right": [0] })).await, expected);
}

#[tokio::test]
async fn keeps_the_images_and_the_audio_of_cards() {
    let app = new_server();
    let mut png = std::io::Cursor::new(Vec::new());
    image::RgbImage::new(3, 3).write_to(&mut png, image::ImageFormat::Png).unwrap();
    let png = png.into_inner();
    let (status, image) = upload(&app, "POST", "/quiz/images", png.clone()).await;
    assert_eq!(status, 201, "{image}");
    assert_eq!(upload(&app, "POST", "/quiz/images", png.clone()).await.1, image, "the same image is one file");
    assert_eq!(upload(&app, "POST", "/quiz/images", b"text".to_vec()).await.1["code"], "upload.invalidPhotoType");

    let mut body = deck("n5");
    body["cards"] = json!([{ "question": "[image:a.png] [sound:駅 1.mp3]", "answers": ["えき"], "note": "[sound:b.ogg]" }]);
    for bad in ["/api/uploads/avatars/a.png", "/api/uploads/quiz/../a.png", "https://example.com/a.png"] {
        body["images"] = json!({ "a.png": bad });
        assert_eq!(code(&app, "POST", "/quiz/decks", body.clone()).await.0, 400, "{bad}");
    }
    body["images"] = json!({ "a.png": image["url"] });
    let made = create(&app, body).await;
    assert_eq!(made.get("images"), None, "a list has no images");
    let path = format!("/quiz/decks/{}", made["_id"].as_str().unwrap());
    assert_eq!(get(&app, &path).await["missingAudio"], json!(["b.ogg", "駅 1.mp3"]));

    let name = "%E9%A7%85%201.mp3";
    assert_eq!(code(&app, "GET", &format!("{path}/files/{name}"), json!({})).await, (404, "quiz.fileNotFound".into()));
    assert_eq!(upload(&app, "PUT", &format!("{path}/files/{name}"), b"one".to_vec()).await.0, 204);
    assert_eq!(file(&app, &format!("{path}/files/{name}")).await, ("audio/mpeg".into(), b"one".to_vec()));
    assert_eq!(upload(&app, "PUT", &format!("{path}/files/{name}"), b"two".to_vec()).await.0, 204);
    assert_eq!(file(&app, &format!("{path}/files/{name}")).await.1, b"two");
    assert_eq!(file(&app, &format!("{path}/files/a.png")).await, ("image/png".into(), png));
    assert_eq!(get(&app, &path).await["missingAudio"], json!(["b.ogg"]));

    for (name, bytes) in [("a.exe", b"x".to_vec()), ("a.mp3", vec![])] {
        assert_eq!(upload(&app, "PUT", &format!("{path}/files/{name}"), bytes).await.1["code"], "upload.invalidAudioType");
    }
    let large = vec![0; 8 * 1024 * 1024 + 1];
    assert_eq!(upload(&app, "PUT", &format!("{path}/files/a.mp3"), large).await.1["code"], "upload.fileTooLarge");
    // An older version of the app sends no images.
    assert_eq!(call(&app, "PATCH", &path, json!({ "title": "Words" })).await.0, 200);
    assert_eq!(get(&app, &path).await["images"]["a.png"], image["url"]);
}

#[tokio::test]
async fn keeps_the_choices_and_the_time_of_a_card() {
    let app = new_server();
    let with = |fields: Value| {
        let mut body = deck("n1");
        let mut card = json!({ "question": "密集", "answers": ["b"], "note": "n".repeat(2000) });
        card.as_object_mut().unwrap().extend(fields.as_object().unwrap().clone());
        body["cards"] = json!([card]);
        body
    };
    for wrong in [
        json!({ "options": ["b"] }),
        json!({ "options": ["a", "c"] }),
        json!({ "options": ["b", "b"] }),
        json!({ "options": ["b", ""] }),
        json!({ "options": "b" }),
        json!({ "options": ["b", "1", "2", "3", "4", "5", "6", "7", "8", "9"] }),
        json!({ "seconds": 4 }),
        json!({ "seconds": 601 }),
        json!({ "note": "n".repeat(2001) }),
    ] {
        assert_eq!(code(&app, "POST", "/quiz/decks", with(wrong.clone())).await, (400, "quiz.invalidCard".into()), "{wrong}");
    }
    let made = create(&app, with(json!({ "options": ["a", " b ", "c"], "seconds": 45 }))).await;
    let id = made["_id"].as_str().unwrap();
    let cards = get(&app, &format!("/quiz/cards?deck={id}")).await;
    assert_eq!((&cards[0]["options"], &cards[0]["seconds"]), (&json!(["a", "b", "c"]), &json!(45)), "the order stays");
    let mut missed = report(&made, 0, &[("密集", false)]);
    missed["answers"][0]["note"] = json!("n".repeat(2000));
    missed["answers"][0]["answer"] = json!(format!("B. {}", "b".repeat(600)));
    finish(&app, missed).await;
    assert_eq!(get(&app, "/quiz/mistakes?channel=ja").await[0]["options"], json!(["a", "b", "c"]));
}
