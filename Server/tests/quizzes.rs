//! The decks of the quizzes, their reports, and the cards that the owner misses.
use crate::common::{add, call, get, new_server, send};
use axum::body::Body;
use axum::http::{header, Request};
use axum::Router;
use chrono::{Duration, Utc};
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

    assert_eq!(list[1]["instructions"], "Type the reading.");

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

/// A quiz of the app can keep its questions. Then each one has a variant and counts alone.
#[tokio::test]
async fn counts_each_question_of_the_app_that_comes_back() {
    let app = new_server();
    let quiz = json!({ "_id": "3d5e0f81d652bf1c2854688b" });
    let run = |minute: usize, answers: &[(&str, bool)]| {
        let mut body = report(&quiz, minute, answers);
        for answer in body["answers"].as_array_mut().unwrap() {
            answer["generated"] = json!(true);
            // The choices have another order each time, but the variant stays.
            answer["variant"] = answer["question"].clone();
            answer["question"] = json!("Which one?");
        }
        body
    };
    let variants = |list: &Value| -> Vec<(String, u64)> {
        let read = |card: &Value| (card["variant"].as_str().unwrap().into(), card["missed"].as_u64().unwrap());
        list.as_array().unwrap().iter().map(read).collect()
    };
    finish(&app, run(1, &[("n01", false), ("n02", false), ("n03", true)])).await;
    finish(&app, run(2, &[("n02", false), ("n01", true)])).await;
    assert_eq!(variants(&get(&app, "/quiz/mistakes?channel=ja").await), [("n02".into(), 2), ("n01".into(), 1)]);
    finish(&app, run(3, &[("n01", true), ("n01", true)])).await;
    assert_eq!(variants(&get(&app, "/quiz/mistakes?channel=ja").await), [("n02".into(), 2)]);

    let mut conquest = run(4, &[("n01", true), ("n02", false)]);
    for (field, value) in [("kind", json!("conquest")), ("decks", json!([quiz["_id"]])), ("total", json!(3)), ("round", json!("one")), ("conquered", json!(0))] {
        conquest[field] = value;
    }
    finish(&app, conquest).await;
    let state = get(&app, "/quiz/conquest?channel=ja&deck=3d5e0f81d652bf1c2854688b").await;
    assert_eq!(state["generators"], json!(["3d5e0f81d652bf1c2854688b:n01"]));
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

#[tokio::test]
async fn gives_the_time_of_each_day_until_it_is_logged() {
    let app = new_server();
    let deck = create(&app, deck("n5")).await;
    let time = |minute: usize, day: usize, channel: &str, count: usize| {
        let mut body = report(&deck, minute, &vec![("駅", true); count]);
        for field in ["startedAt", "endedAt"] {
            body[field] = json!(body[field].as_str().unwrap().replace("-26T", &format!("-{day}T")));
        }
        body["channel"] = json!(channel);
        body
    };
    let first = finish(&app, time(1, 26, "ja", 20)).await;
    let mut other = time(9, 26, "ja", 4);
    other["title"] = json!("Mix");
    let other = finish(&app, other).await;
    finish(&app, time(20, 26, "ja", 4)).await;
    finish(&app, time(1, 26, MATH, 11)).await;
    let alone = finish(&app, time(1, 27, "ja", 12)).await;

    let waiting = get(&app, "/quiz/time").await;
    let waiting = waiting.as_array().unwrap();
    assert_eq!(waiting.len(), 2, "27 seconds are too short for a log: {waiting:?}");
    assert_eq!((&waiting[0]["channel"], &waiting[0]["day"], &waiting[0]["seconds"]), (&json!("ja"), &json!("2026-12-26"), &json!(70.0)));
    assert_eq!((&waiting[0]["titles"], &waiting[0]["reports"][0]), (&json!(["Station words", "Mix"]), &first["_id"]));
    assert_eq!(waiting[0]["startedAt"], Value::Null, "there are pauses between the quizzes");
    assert_eq!((&waiting[1]["day"], &waiting[1]["startedAt"]), (&json!("2026-12-27"), &alone["startedAt"]));

    let reports = json!({ "reports": [first["_id"], other["_id"], "gone"] });
    assert_eq!(call(&app, "POST", "/quiz/time", reports).await.0, 204);
    let left = get(&app, "/quiz/time").await;
    assert_eq!(left.as_array().unwrap().len(), 1, "the quiz that is left has only 10 seconds: {left}");
    assert_eq!(get(&app, "/quiz/reports?channel=ja").await["total"], 4, "the reports stay");
}

#[tokio::test]
async fn a_quiz_log_gives_xp_as_anki_does() {
    let app = new_server();
    assert_eq!(call(&app, "POST", "/logs", json!({ "type": "quiz", "description": "Words" })).await.0, 400, "the time is required");
    let log = add(&app, json!({ "type": "quiz", "time": 60, "description": "Words" })).await;
    assert_eq!(log["xp"], 135);
    let levels = get(&app, "/levels").await;
    let xp = ["reading", "listening"].map(|part| levels["languages"][part]["xp"].as_f64().unwrap());
    assert_eq!((levels["languages"]["xp"].as_f64(), xp), (Some(135.0), [0.0, 0.0]));
}

fn test_report(decks: &[&Value], minutes_ago: i64, right: usize, total: usize) -> Value {
    let answers: Vec<(&str, bool)> = (0..total.min(right + 1)).map(|index| ("駅", index < right)).collect();
    let mut body = report(decks[0], 0, &answers);
    let started = Utc::now() - Duration::minutes(minutes_ago);
    body["startedAt"] = json!(started.to_rfc3339());
    body["endedAt"] = json!((started + Duration::minutes(5)).to_rfc3339());
    body["kind"] = json!("test");
    body["decks"] = decks.iter().map(|deck| deck["_id"].clone()).collect();
    body["total"] = json!(total);
    body
}

#[tokio::test]
async fn keeps_the_scores_of_the_tests_and_the_wait_for_the_next_one() {
    let app = new_server();
    let words = create(&app, deck("words")).await;
    let trains = create(&app, deck("trains")).await;
    // A stop after the first miss leaves the other questions missed too.
    finish(&app, test_report(&[&words], 3 * 24 * 60, 7, 10)).await;
    let failed = finish(&app, test_report(&[&words], 25 * 60, 7, 10)).await;
    finish(&app, test_report(&[&trains, &words, &trains], 60, 8, 10)).await;
    finish(&app, report(&words, 1, &[("駅", true)])).await;

    let tests = get(&app, "/quiz/tests?channel=ja").await;
    assert_eq!(tests.as_array().unwrap().len(), 2, "a mix has a test of its own: {tests}");
    let [mix, single] = [&tests[0], &tests[1]];
    assert_eq!(mix["decks"].as_array().unwrap().len(), 2);
    assert!(mix["nextAt"].is_string());
    let score = &mix["scores"][0];
    assert_eq!((&score["right"], &score["total"], &score["isPassed"]), (&json!(8), &json!(10), &json!(true)));
    assert_eq!((&single["decks"], &single["nextAt"]), (&json!([words["_id"]]), &Value::Null), "a day is over");
    let passed = |test: &Value| test["scores"].as_array().unwrap().iter().map(|score| score["isPassed"] == true).collect::<Vec<_>>();
    assert_eq!(passed(single), [false, false]);

    // A typo that counts as right later can pass a test.
    let path = format!("/quiz/reports/{}", failed["_id"].as_str().unwrap());
    call(&app, "PATCH", &path, json!({ "right": [7] })).await;
    call(&app, "DELETE", &format!("/quiz/decks/{}", words["_id"].as_str().unwrap()), json!({})).await;
    let tests = get(&app, "/quiz/tests?channel=ja").await;
    assert_eq!((passed(&tests[1]), &tests[1]["decks"]), (vec![true, false], &json!([words["_id"]])));

    let mut bad = test_report(&[&trains], 1, 3, 10);
    for (field, value) in [("total", json!(2)), ("decks", json!([])), ("kind", json!("race"))] {
        let old = std::mem::replace(&mut bad[field], value);
        assert_eq!(call(&app, "POST", "/quiz/reports", bad.clone()).await.0, 400, "{field}");
        bad[field] = old;
    }
}

/// The report of one quiz of a conquest: the questions with their tries, all right at the end.
async fn conquer(app: &Router, decks: &[&Value], round: &str, before: u64, minute: usize, tries: &[(&Value, &str, u64)]) -> Value {
    let mut body = report(decks[0], minute, &[]);
    let answer = |(deck, question, tries): &(&Value, &str, u64)| {
        json!({ "deckId": deck["_id"], "question": question, "answer": "x", "note": "", "typed": "x", "right": true, "tries": tries, "seconds": 2 })
    };
    body["answers"] = tries.iter().map(answer).collect();
    body["kind"] = json!("conquest");
    body["decks"] = decks.iter().map(|deck| deck["_id"].clone()).collect();
    body["total"] = json!(2 * decks.len());
    body["round"] = json!(round);
    body["conquered"] = json!(before);
    finish(app, body).await
}

#[tokio::test]
async fn leaves_the_first_right_answers_out_of_a_conquest() {
    let app = new_server();
    let words = create(&app, deck("words")).await;
    let mut other = deck("trains");
    other["cards"] = json!([{ "question": "後", "answers": ["うしろ"] }, { "question": "前", "answers": ["まえ"] }]);
    let trains = create(&app, other).await;
    let path = format!("/quiz/conquest?channel=ja&deck={}", words["_id"].as_str().unwrap());
    let mix = format!("{path}&deck={}", trains["_id"].as_str().unwrap());
    let open = |state: &Value| state["cards"].as_array().unwrap().iter().map(|card| card["question"].as_str().unwrap().to_string()).collect::<Vec<_>>();

    let state = get(&app, &path).await;
    assert_eq!((&state["round"], &state["total"], open(&state).len()), (&Value::Null, &json!(2), 2));
    // A practice and the conquest of a mix are no part of the conquest of one quiz.
    finish(&app, report(&words, 0, &[("駅", true)])).await;
    conquer(&app, &[&trains, &words], "mix", 0, 1, &[(&trains, "後", 1)]).await;
    conquer(&app, &[&words], "one", 0, 2, &[(&words, "駅", 1), (&words, "後", 2)]).await;
    let state = get(&app, &path).await;
    assert_eq!((&state["round"], open(&state)), (&json!("one"), vec!["後".to_string()]));
    let state = get(&app, &mix).await;
    assert_eq!((&state["round"], &state["total"], open(&state).len()), (&json!("mix"), &json!(4), 3), "the same question of the other quiz stays: {state}");

    conquer(&app, &[&words], "one", 1, 3, &[(&words, "後", 1)]).await;
    assert!(open(&get(&app, &path).await).is_empty());
    let list = get(&app, "/quiz/conquests?channel=ja").await;
    assert_eq!((&list[0]["decks"], &list[0]["conquered"], &list[0]["total"]), (&json!([words["_id"]]), &json!(2), &json!(2)));
    assert_eq!(list.as_array().unwrap().len(), 2);

    // A new card is open at once, and a restart opens all of them.
    let mut more = deck("words");
    more["cards"].as_array_mut().unwrap().push(json!({ "question": "道", "answers": ["みち"] }));
    call(&app, "PATCH", &format!("/quiz/decks/{}", words["_id"].as_str().unwrap()), more).await;
    assert_eq!(open(&get(&app, &path).await), ["道"]);
    let again = get(&app, &format!("{path}&restart=true")).await;
    assert_eq!((&again["round"], open(&again).len()), (&Value::Null, 3));
    conquer(&app, &[&words], "two", 0, 4, &[(&words, "道", 1)]).await;
    assert_eq!(open(&get(&app, &path).await).len(), 2, "only the newest round counts");

    assert_eq!(code(&app, "GET", "/quiz/conquest?channel=ja", Value::Null).await.0, 400);
}

/// The server does not know the quizzes of the app, so it only names the ones that are done.
#[tokio::test]
async fn counts_a_quiz_that_makes_its_problems_as_one_card() {
    let app = new_server();
    let (first, second) = (json!({ "_id": "a00000000000000000000001" }), json!({ "_id": "a00000000000000000000002" }));
    let mut body = report(&first, 0, &[("x+1=3", true), ("x+2=5", false)]);
    body["answers"][1]["deckId"] = second["_id"].clone();
    for answer in body["answers"].as_array_mut().unwrap() {
        answer["generated"] = json!(true);
    }
    for (field, value) in [("kind", json!("conquest")), ("decks", json!(["b00000000000000000000001"])), ("total", json!(2)), ("round", json!("one")), ("conquered", json!(0))] {
        body[field] = value;
    }
    finish(&app, body).await;
    let state = get(&app, "/quiz/conquest?channel=ja&deck=b00000000000000000000001").await;
    assert_eq!(state, json!({ "round": "one", "total": 0, "cards": [], "generators": [first["_id"]] }));
    let list = get(&app, "/quiz/conquests?channel=ja").await;
    assert_eq!((&list[0]["generators"], &list[0]["total"], &list[0]["conquered"]), (&json!([first["_id"]]), &json!(0), &json!(0)));
    let stats = get(&app, "/quiz/stats?channel=ja").await;
    assert_eq!(stats["decks"].as_array().unwrap().len(), 2);
    assert_eq!((&stats["decks"][0]["id"], &stats["decks"][0]["title"]), (&first["_id"], &Value::Null));
}

#[tokio::test]
async fn adds_the_numbers_of_each_day_and_each_quiz() {
    let app = new_server();
    let words = create(&app, deck("words")).await;
    let gone = create(&app, deck("gone")).await;
    finish(&app, report(&words, 0, &[("駅", true), ("後", false), ("駅", true)])).await;
    let mut early = report(&gone, 1, &[("駅", true)]);
    early["startedAt"] = json!("2026-12-24T10:00:00Z");
    early["endedAt"] = json!("2026-12-24T10:01:00Z");
    finish(&app, early).await;
    call(&app, "DELETE", &format!("/quiz/decks/{}", gone["_id"].as_str().unwrap()), json!({})).await;

    let stats = get(&app, "/quiz/stats?channel=ja").await;
    assert_eq!(stats["days"], json!([
        { "day": "2026-12-24", "quizzes": 1, "answers": 1, "right": 1, "firstTry": 1, "seconds": 3.0 },
        { "day": "2026-12-26", "quizzes": 1, "answers": 3, "right": 2, "firstTry": 2, "seconds": 8.0 },
    ]));
    assert_eq!(stats["decks"], json!([
        { "id": words["_id"], "title": "Station words", "answers": 3, "right": 2, "seconds": 8.0 },
        { "id": null, "title": null, "answers": 1, "right": 1, "seconds": 3.0 },
    ]));
    let stats = get(&app, "/quiz/stats?channel=ja&from=2026-12-25&to=2026-12-31").await;
    assert_eq!((stats["days"].as_array().unwrap().len(), stats["decks"].as_array().unwrap().len()), (1, 1));
    assert_eq!(get(&app, "/quiz/stats?channel=zh").await, json!({ "days": [], "decks": [] }));
    assert_eq!(code(&app, "GET", "/quiz/stats?channel=ja&from=soon", Value::Null).await.0, 400);
}

#[tokio::test]
async fn cards_share_a_text() {
    let app = new_server();
    let mut body = deck("reading");
    body["cards"] = json!([
        { "question": "(41)", "answers": ["a"], "passage": "t1" },
        { "question": "(42)", "answers": ["b"], "passage": "t1" },
        { "question": "駅", "answers": ["えき"] },
    ]);
    assert_eq!(code(&app, "POST", "/quiz/decks", body.clone()).await, (400, "quiz.noPassage".into()));
    for wrong in [json!({ "t1": "" }), json!({ "": "x" }), json!({ "t1": "x".repeat(5001) }), json!(["x"])] {
        body["passages"] = wrong;
        assert_eq!(code(&app, "POST", "/quiz/decks", body.clone()).await.0, 400);
    }
    body["passages"] = json!({ "t1": "本文".repeat(2000) });
    let made = create(&app, body).await;
    assert!(made.get("passages").is_none(), "a list does not have the texts");
    let id = made["_id"].as_str().unwrap();
    let cards = get(&app, &format!("/quiz/cards?deck={id}")).await;
    assert_eq!(cards[1]["passage"], json!("本文".repeat(2000)));
    assert!(cards[2].get("passage").is_none());
    finish(&app, report(&made, 0, &[("(42)", false)])).await;
    assert_eq!(get(&app, "/quiz/mistakes?channel=ja").await[0]["passage"], json!("本文".repeat(2000)));

    let path = format!("/quiz/decks/{id}");
    let (status, _) = call(&app, "PATCH", &path, json!({ "title": "Texts" })).await;
    assert_eq!(status, 200);
    assert_eq!(get(&app, &path).await["passages"]["t1"], json!("本文".repeat(2000)), "a change of the title keeps the texts");
    assert_eq!(code(&app, "PATCH", &path, json!({ "passages": {} })).await, (400, "quiz.noPassage".into()));
}

/// A reading exam asks the same question about more than one text.
#[tokio::test]
async fn a_question_comes_again_with_another_text_or_other_choices() {
    let app = new_server();
    let mut body = deck("exam");
    let card = |options: Value, passage: Value| json!({ "question": "主旨は何か", "answers": ["a"], "options": options, "passage": passage });
    let choices = json!(["a", "b"]);
    body["cards"] = json!([card(choices.clone(), json!("t1")), card(choices.clone(), json!("t2")), card(json!(["a", "c"]), json!("t2"))]);
    body["passages"] = json!({ "t1": "一", "t2": "二" });
    let made = create(&app, body.clone()).await;
    let id = made["_id"].as_str().unwrap();
    let cards = get(&app, &format!("/quiz/cards?deck={id}")).await;
    let variants: Vec<&Value> = cards.as_array().unwrap().iter().map(|card| &card["variant"]).collect();
    assert_eq!(variants.len(), 3);
    assert!(variants.iter().all(|variant| variant.is_string()) && variants[0] != variants[1] && variants[1] != variants[2]);
    let full = get(&app, &format!("/quiz/decks/{id}")).await;
    assert_eq!((&full["cards"][1]["variant"], &full["cards"][1]["passage"]), (variants[1], &json!("t2")));

    let mut played = conquer_all(&made, &cards);
    played["answers"][1]["right"] = json!(false);
    finish(&app, played).await;
    let mistakes = get(&app, "/quiz/mistakes?channel=ja").await;
    assert_eq!((mistakes.as_array().unwrap().len(), &mistakes[0]["passage"], &mistakes[0]["variant"]), (1, &json!("二"), variants[1]));
    let open = get(&app, &format!("/quiz/conquest?channel=ja&deck={id}")).await["cards"].clone();
    assert_eq!((open.as_array().unwrap().len(), &open[0]["variant"]), (1, variants[1]));

    // The same card twice stays an error, and a card alone with its question needs no variant.
    let mut twice = body.clone();
    twice["cards"][1] = body["cards"][0].clone();
    twice["name"] = json!("twice");
    assert_eq!(code(&app, "POST", "/quiz/decks", twice).await, (400, "quiz.invalidCard".into()));
    let words = create(&app, deck("words")).await;
    let cards = get(&app, &format!("/quiz/cards?deck={}", words["_id"].as_str().unwrap())).await;
    assert!(cards[0].get("variant").is_none());
}

/// The report of a conquest of one deck with all its cards right at the first try.
fn conquer_all(deck: &Value, cards: &Value) -> Value {
    let cards = cards.as_array().unwrap();
    let mut body = report(deck, 0, &[]);
    let answer = |card: &Value| {
        json!({
            "deckId": deck["_id"], "question": card["question"], "variant": card["variant"], "answer": "a", "note": "", "typed": "a",
            "right": true, "tries": 1, "seconds": 2,
        })
    };
    body["answers"] = cards.iter().map(answer).collect();
    body["kind"] = json!("conquest");
    body["decks"] = json!([deck["_id"]]);
    body["total"] = json!(cards.len());
    body["round"] = json!("one");
    body["conquered"] = json!(0);
    body
}

#[tokio::test]
async fn the_quizzes_of_the_app_come_back() {
    let app = new_server();
    let (one, two) = ("a".repeat(24), "b".repeat(24));
    let quiz = |days_ago: i64, kind: &str, answers: &[(&str, bool)]| {
        let ended = Utc::now() - Duration::days(days_ago);
        let answers = answers.iter().map(|(deck, right)| {
            json!({ "deckId": deck, "question": "1+1", "answer": "2", "note": "", "typed": "", "right": right, "tries": 1, "seconds": 3, "generated": true })
        });
        json!({
            "channel": MATH, "title": "Mix", "kind": kind, "startedAt": ended.to_rfc3339(), "endedAt": ended.to_rfc3339(),
            "answers": answers.collect::<Vec<_>>(),
        })
    };
    let states = async || {
        let answer = get(&app, "/quiz/reviews").await;
        let quizzes = answer["quizzes"].as_array().unwrap().iter();
        let states: Vec<Value> = quizzes.map(|quiz| json!([quiz["deckId"], quiz["step"], quiz["questions"], quiz["dueOn"].is_string()])).collect();
        (states, answer)
    };
    finish(&app, quiz(9, "practice", &[(&one, true), (&one, true), (&one, true), (&two, true)])).await;
    let (found, answer) = states().await;
    assert_eq!(found, [json!([one, "check", 2, true]), json!([two, "practice", 2, false])]);
    assert!(answer["quizzes"][0]["dueOn"].as_str() < answer["today"].as_str());
    assert_eq!(answer["quizzes"][0]["channel"], MATH);

    let review = finish(&app, quiz(8, "review", &[(&one, true), (&one, true)])).await;
    assert_eq!(review["kind"], "review");
    let (found, answer) = states().await;
    assert_eq!(found[0], json!([one, "learned", 1, true]));
    let ended = review["endedAt"].as_str().unwrap()[..10].to_string();
    assert!(answer["quizzes"][0]["dueOn"].as_str().unwrap() > ended.as_str());

    // A miss brings it back at once, and a deleted report takes its answers out.
    let missed = finish(&app, quiz(0, "practice", &[(&one, false), (&one, true)])).await;
    let (found, answer) = states().await;
    assert_eq!((&found[0], &answer["quizzes"][0]["dueOn"]), (&json!([one, "again", 2, true]), &answer["today"]));
    call(&app, "DELETE", &format!("/quiz/reports/{}", missed["_id"].as_str().unwrap()), json!({})).await;
    assert_eq!(states().await.0[0][1], "learned");

    // A failed check also comes back.
    finish(&app, quiz(1, "practice", &[(&two, true), (&two, true)])).await;
    finish(&app, quiz(0, "review", &[(&two, false)])).await;
    assert!(states().await.0.contains(&json!([two, "practice", 3, true])));

    // The cards of an own quiz do not come back.
    let own = create(&app, deck("n5")).await;
    finish(&app, report(&own, 1, &[("駅", true), ("駅", true), ("駅", true)])).await;
    assert_eq!(states().await.0.len(), 2);
}

#[tokio::test]
async fn keeps_mock_exams() {
    let app = new_server();
    let question = |deck: &str, place: usize, right: bool, seconds: f64| {
        json!({
            "deckId": deck.repeat(24), "question": format!("{place}+1"), "answer": "2", "note": "", "typed": "", "right": right, "tries": 1,
            "seconds": seconds, "generated": true, "place": place, "points": 2.5, "flagged": place == 2,
        })
    };
    let body = json!({
        "channel": MATH, "title": "Mock exam", "kind": "mock", "minutes": 60, "startedAt": "2026-12-26T10:00:00Z", "endedAt": "2026-12-26T10:50:00Z",
        "answers": [question("a", 1, true, 20.0), question("b", 2, false, 20.0)], "blanks": [question("c", 3, false, 15.0)],
    });
    let saved = finish(&app, body.clone()).await;
    assert_eq!((&saved["total"], &saved["minutes"], &saved["answers"][1]["flagged"]), (&json!(3), &json!(60), &json!(true)));
    assert_eq!((&saved["blanks"][0]["place"], &saved["blanks"][0]["points"]), (&json!(3), &json!(2.5)));
    finish(&app, json!({ "channel": MATH, "title": "Mix", "startedAt": "2026-12-26T11:00:00Z", "endedAt": "2026-12-26T11:01:00Z", "answers": [question("a", 1, true, 2.0)] })).await;
    let mocks = get(&app, &format!("/quiz/reports?channel={MATH}&kind=mock")).await;
    assert_eq!((&mocks["total"], &mocks["reports"][0]["_id"]), (&json!(1), &saved["_id"]));

    // A question without an answer is no mistake, but its time is study.
    let mistakes = get(&app, &format!("/quiz/mistakes?channel={MATH}")).await;
    assert_eq!(mistakes.as_array().unwrap().iter().map(|mistake| &mistake["deckId"]).collect::<Vec<_>>(), [&json!("b".repeat(24))]);
    assert_eq!(get(&app, "/quiz/time").await[0]["seconds"], 57.0);

    // The owner thinks 25 minutes about one question.
    let mut long = body.clone();
    long["answers"][0]["seconds"] = json!(1500.0);
    assert_eq!(finish(&app, long).await["answers"][0]["seconds"], 1500.0);

    for (field, value) in [("minutes", json!(0)), ("blanks", json!(null)), ("blanks", json!([{}]))] {
        let mut wrong = body.clone();
        wrong[field] = value;
        assert_eq!(code(&app, "POST", "/quiz/reports", wrong).await.0, 400, "{field}");
    }
}

#[tokio::test]
async fn a_reported_question_does_not_count() {
    let app = new_server();
    let made = create(&app, deck("n5")).await;
    let mut body = report(&made, 1, &[("駅", true), ("後", false)]);
    body["kind"] = json!("test");
    body["decks"] = json!([made["_id"]]);
    body["total"] = json!(2);
    let saved = finish(&app, body).await;
    let path = format!("/quiz/reports/{}", saved["_id"].as_str().unwrap());
    let change = async |problem: Value| call(&app, "PATCH", &path, json!({ "problem": problem })).await;
    let score = async || get(&app, "/quiz/tests?channel=ja").await[0]["scores"][0].clone();
    assert_eq!((&score().await["right"], &score().await["total"]), (&json!(1), &json!(2)));

    assert_eq!(change(json!({ "place": 1, "text": " The answer is old. " })).await.0, 200);
    assert_eq!((&score().await["right"], &score().await["total"]), (&json!(1), &json!(1)));
    assert_eq!(get(&app, "/quiz/mistakes?channel=ja").await, json!([]));
    assert_eq!(get(&app, "/quiz/stats?channel=ja").await["days"][0]["answers"], 1);
    let problems = get(&app, "/quiz/problems?channel=ja").await;
    assert_eq!((&problems[0]["report"], &problems[0]["place"]), (&saved["_id"], &json!(1)));
    assert_eq!((&problems[0]["answer"]["problem"], &problems[0]["answer"]["question"]), (&json!("The answer is old."), &json!("後")));

    // A solved one leaves the list and still does not count.
    change(json!({ "place": 1, "text": "", "isSolved": true })).await;
    assert_eq!(get(&app, "/quiz/problems?channel=ja").await, json!([]));
    assert_eq!(get(&app, "/quiz/mistakes?channel=ja").await, json!([]));
    change(json!({ "place": 1, "text": null })).await;
    assert_eq!(get(&app, "/quiz/mistakes?channel=ja").await.as_array().unwrap().len(), 1);

    for wrong in [json!({ "place": 2, "text": "" }), json!({ "place": 0, "text": "x".repeat(601) }), json!({ "text": "" })] {
        assert_eq!(change(wrong.clone()).await.0, 400, "{wrong}");
    }

    // A question can have its problem before the save of the report.
    let mut early = report(&made, 5, &[("駅", false)]);
    early["answers"][0]["problem"] = json!("");
    finish(&app, early).await;
    assert_eq!(get(&app, "/quiz/problems?channel=ja").await.as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn keeps_the_plan_until_the_exam() {
    let app = new_server();
    let empty = get(&app, "/quiz/plan").await;
    assert_eq!((&empty["plan"], &empty["mocks"]), (&json!(null), &json!([])));
    let plan = json!({ "newUntil": "2027-03-31", "reviewUntil": "2027-05-31", "examOn": "2027-06-26", "reviewMocks": 1, "examMocks": 2 });
    let save = async |plan: Value| call(&app, "PUT", "/quiz/plan", json!({ "plan": plan })).await;
    assert_eq!(save(plan.clone()).await.1["plan"], plan);
    for (field, value) in [("newUntil", json!("soon")), ("reviewUntil", json!("2027-03-31")), ("examOn", json!(null)), ("examMocks", json!(15))] {
        let mut wrong = plan.clone();
        wrong[field] = value;
        assert_eq!(save(wrong).await.0, 400, "{field}");
    }
    let answer = json!({
        "deckId": "a".repeat(24), "question": "1+1", "answer": "2", "note": "", "typed": "2", "right": true, "tries": 1, "seconds": 3,
        "generated": true, "place": 1, "points": 2,
    });
    let body = json!({
        "channel": MATH, "title": "Mock exam", "kind": "mock", "minutes": 60, "startedAt": "2026-12-26T14:00:00Z", "endedAt": "2026-12-26T15:00:00Z",
        "answers": [answer, answer, answer], "blanks": [],
    });
    finish(&app, body).await;
    assert_eq!(get(&app, "/quiz/plan").await["mocks"], json!([{ "channel": MATH, "day": "2026-12-26" }]));
    assert_eq!(get(&app, "/quiz/reviews").await["quizzes"][0]["knownOn"], "2026-12-26");
    assert_eq!(save(json!(null)).await.1["plan"], json!(null));
}

#[tokio::test]
async fn gives_the_times_of_the_newest_right_answers() {
    let app = new_server();
    let answer = |seconds: usize, right: bool, tries: usize| {
        json!({
            "deckId": "a".repeat(24), "question": "1+1", "answer": "2", "note": "", "typed": "", "right": right, "tries": tries,
            "seconds": seconds, "generated": true,
        })
    };
    let quiz = |hour: usize, answers: Value| {
        let moment = format!("2026-12-26T{hour}:00:00Z");
        json!({ "channel": MATH, "title": "Mix", "startedAt": moment, "endedAt": moment, "answers": answers })
    };
    finish(&app, quiz(12, json!([answer(7, true, 1), answer(8, false, 1), answer(9, true, 2), answer(10, true, 1)]))).await;
    finish(&app, quiz(11, json!([answer(1, true, 1), answer(2, true, 1), answer(3, true, 1), answer(4, true, 1)]))).await;
    let own = create(&app, deck("n5")).await;
    finish(&app, report(&own, 1, &[("駅", true)])).await;
    // A choice from A to D needs another time than a typed answer.
    let mut exam = quiz(13, json!([answer(40, true, 1)]));
    for (field, value) in [("kind", json!("mock")), ("minutes", json!(60)), ("blanks", json!([])), ("hasChoices", json!(true))] {
        exam[field] = value;
    }
    assert_eq!(finish(&app, exam).await["hasChoices"], json!(true));
    let times = get(&app, &format!("/quiz/times?channel={MATH}")).await;
    assert_eq!(times, json!([{ "deckId": "a".repeat(24), "seconds": [10.0, 7.0, 4.0, 3.0, 2.0] }]));
    assert_eq!(get(&app, "/quiz/times?channel=ja").await, json!([]));
}

fn paper(key: &str, is_kept: bool) -> Value {
    json!({
        "channel": MATH, "key": key, "title": format!("Paper {key}"), "date": "2026-11-15", "minutes": 60, "isKept": is_kept,
        "passages": { "moon": "The moon is round." },
        "questions": [
            { "text": "1+1", "answer": 2, "points": 2, "solution": "Add.", "topic": "Sums", "type": "Sum", "lesson": "sums", "isOfficial": true },
            { "text": "What is round?", "options": ["Moon", "Box"], "answer": 0, "points": 2, "passage": "moon" },
            { "text": "No letter", "points": 2 },
        ],
    })
}

/// The report of the exam of a paper.
fn paper_exam(paper: &Value) -> Value {
    let answer = json!({
        "deckId": paper["_id"], "question": "1+1", "answer": "C", "note": "", "typed": "A", "right": false, "tries": 1, "seconds": 3,
        "place": 1, "points": 2,
    });
    json!({
        "channel": MATH, "title": paper["title"], "kind": "mock", "minutes": 60, "paper": paper["_id"], "answers": [answer], "blanks": [],
        "startedAt": "2026-12-26T14:00:00Z", "endedAt": "2026-12-26T15:00:00Z",
    })
}

#[tokio::test]
async fn keeps_the_real_papers() {
    let app = new_server();
    let import = async |papers: Value| call(&app, "POST", "/quiz/papers", json!({ "papers": papers })).await;
    let list = async || get(&app, &format!("/quiz/papers?channel={MATH}")).await;
    assert_eq!(import(json!([paper("nov", false), paper("dec", false)])).await, (201, json!({ "papers": 2 })));
    let first = list().await;
    assert_eq!((first.as_array().unwrap().len(), &first[0]["seal"], &first[0]["count"]), (2, &json!(null), &json!(3)));
    assert_eq!(first[0]["questions"][1]["passage"], "moon");
    assert_eq!(first[0]["questions"][2]["answer"], json!(null));

    // The same paper again replaces the old one, and a wrong one in the file stops all of them.
    let mut other = paper("nov", false);
    other["title"] = json!("November");
    import(json!([other.clone()])).await;
    let titles: Vec<Value> = list().await.as_array().unwrap().iter().map(|paper| paper["title"].clone()).collect();
    assert!(titles.len() == 2 && titles.contains(&json!("November")), "{titles:?}");
    other["title"] = json!("Not saved");
    for (field, value) in [("answer", json!(4)), ("options", json!(["a", "a"])), ("passage", json!("sun")), ("text", json!("")), ("points", json!(null))] {
        let mut wrong = paper("jan", false);
        wrong["questions"][0][field] = value;
        let (status, error) = import(json!([other, wrong])).await;
        assert_eq!((status, &error["code"], &error["params"]["number"]), (400, &json!("quiz.invalidPaper"), &json!(2)), "{field}");
    }
    assert_eq!(code(&app, "POST", "/quiz/papers", json!({ "cards": [] })).await, (400, "quiz.notPapers".into()));
    assert!(!list().await.to_string().contains("Not saved"));

    // The answers of a paper are in the statistics, and nowhere in the mistakes.
    finish(&app, paper_exam(&first[0])).await;
    assert_eq!(get(&app, &format!("/quiz/mistakes?channel={MATH}")).await, json!([]));
    let title = get(&app, &format!("/quiz/stats?channel={MATH}")).await["decks"][0]["title"].clone();
    assert!(titles.contains(&title) || title == first[0]["title"], "{title}");

    let path = format!("/quiz/papers/{}", first[0]["_id"].as_str().unwrap());
    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 204);
    assert_eq!(code(&app, "GET", &path, json!({})).await, (404, "quiz.paperNotFound".into()));
}

#[tokio::test]
async fn keeps_a_paper_sealed_until_the_last_part_of_the_plan() {
    let app = new_server();
    call(&app, "POST", "/quiz/papers", json!({ "papers": [paper("dec", true)] })).await;
    let kept = async || get(&app, &format!("/quiz/papers?channel={MATH}")).await[0].clone();
    let today = Utc::now().date_naive();
    let plan = async |review: i64, exam: i64| {
        let day = |days: i64| (today + Duration::days(days)).to_string();
        let plan = json!({ "newUntil": day(review - 1), "reviewUntil": day(review), "examOn": day(exam), "reviewMocks": 1, "examMocks": 2 });
        assert_eq!(call(&app, "PUT", "/quiz/plan", json!({ "plan": plan })).await.0, 200);
    };
    let path = format!("/quiz/papers/{}", kept().await["_id"].as_str().unwrap());

    // Without a plan, the owner can take it, and the list does not show its questions.
    assert_eq!((&kept().await["seal"], &kept().await["questions"], &kept().await["count"]), (&json!("ready"), &json!(null), &json!(3)));
    plan(5, 9).await;
    assert_eq!((&kept().await["seal"], &kept().await["passages"]), (&json!("hidden"), &json!(null)));
    assert_eq!(code(&app, "GET", &path, json!({})).await, (403, "quiz.paperSealed".into()));
    plan(-3, 9).await;
    assert_eq!((&kept().await["seal"], &kept().await["questions"]), (&json!("ready"), &json!(null)));
    assert_eq!(get(&app, &path).await["questions"][0]["text"], "1+1");
    plan(-9, -3).await;
    assert_eq!((&kept().await["seal"], &kept().await["questions"][0]["text"]), (&json!(null), &json!("1+1")));
    plan(5, 9).await;
    finish(&app, paper_exam(&kept().await)).await;
    assert_eq!((&kept().await["seal"], &kept().await["questions"][0]["text"]), (&json!(null), &json!("1+1")));
}
