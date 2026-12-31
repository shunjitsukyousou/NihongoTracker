//! Formula cards through their routes.
mod common;

use common::{computer, id};
use serde_json::{json, Value};

const CHAIN: &str = "Math/Calculus/Chain rule";

fn count(list: &Value) -> usize {
    list.as_array().unwrap().len()
}

fn days_ago(days: i64) -> String {
    (chrono::Utc::now() - chrono::Duration::days(days)).to_rfc3339()
}

#[tokio::test]
async fn a_card_comes_back_from_its_first_day() {
    let app = computer();
    let chain = app.topic(CHAIN).await;
    let body = json!({ "question": " Chain rule ", "answer": "$f'(g(x))g'(x)$", "topics": [chain] });
    let (_, card) = app.send("POST", "/cards", Some("key"), body.clone()).await;
    let (_, again) = app.send("POST", "/cards", Some("key"), body).await;
    assert_eq!((id(&card), &card["question"], &card["lastResult"]), (id(&again), &json!("Chain rule"), &json!(null)));

    let reviews = app.get("/reviews").await;
    assert_eq!((count(&reviews["newCards"]), count(&reviews["exercises"]), &reviews["inReviews"]), (1, 0, &json!(1)));
    assert_eq!((&reviews["newCards"][0]["_id"], &reviews["newCards"][0]["answer"]), (&card["_id"], &card["answer"]));
    assert_eq!(count(&app.get("/exercises").await), 0, "nothing counts before the first try");

    let path = format!("/exercises/{}/attempts", id(&card));
    let answer = app.call("POST", &path, json!({ "result": "right", "seconds": 4 })).await;
    assert!(answer["dueOn"].is_string(), "a card comes back also after a right try");
    let reviews = app.get("/reviews").await;
    assert_eq!((count(&reviews["newCards"]), &reviews["inReviews"], &reviews["next"]["count"]), (0, &json!(1), &json!(1)));
    let topic = app.get(&format!("/topics/{chain}")).await;
    assert_eq!((&topic["exercises"]["tried"], &topic["exercises"]["right"]), (&json!(1), &json!(1)));
    assert!(answer["attempts"][0]["xp"].as_f64().unwrap() > 0.0);

    // Without its only try, the card is new again.
    app.send("DELETE", &format!("/attempts/{}", answer["attemptId"].as_str().unwrap()), None, json!({})).await;
    assert_eq!(count(&app.get("/reviews").await["newCards"]), 1);
}

#[tokio::test]
async fn cards_change_retire_and_go() {
    let app = computer();
    let (chain, field) = (app.topic(CHAIN).await, app.topic("Math/Calculus").await);
    let algebra = app.topic("Math/Algebra").await;
    let card = app.call("POST", "/cards", json!({ "question": "A", "answer": "B", "topics": [chain] })).await;
    let path = format!("/cards/{}", id(&card));
    assert_eq!(count(&app.get(&format!("/cards?topic={field}")).await), 1);
    assert_eq!(count(&app.get(&format!("/cards?topic={algebra}")).await), 0);

    let changed = app.call("PATCH", &path, json!({ "question": "C", "retired": true })).await;
    assert_eq!((&changed["question"], &changed["answer"], &changed["dueOn"]), (&json!("C"), &json!("B"), &json!(null)));
    assert_eq!(app.get("/reviews").await["inReviews"], 0);
    app.call("PATCH", &path, json!({ "retired": false })).await;

    for (body, code) in [
        (json!({ "question": "A", "topics": [chain] }), "stem.cardTextRequired"),
        (json!({ "question": " ", "answer": "B", "topics": [chain] }), "stem.cardTextRequired"),
        (json!({ "question": "A", "answer": "B" }), "stem.cardTopicRequired"),
        (json!({ "question": "x".repeat(301), "answer": "B", "topics": [chain] }), "stem.textTooLong"),
    ] {
        assert_eq!(app.fails("POST", "/cards", body).await, (400, code.into()));
    }

    // A change of the exercise keeps the question, and a delete takes the card and its tries.
    app.call("POST", &format!("/exercises/{}/attempts", id(&card)), json!({ "result": "wrong" })).await;
    let kept = app.call("PATCH", &format!("/exercises/{}", id(&card)), json!({ "where": { "text": "D" }, "note": "n" })).await;
    assert_eq!((&kept["where"]["text"], &kept["answer"], &kept["note"]), (&json!("C"), &json!("B"), &json!("n")));
    app.send("DELETE", &format!("/exercises/{}", id(&card)), None, json!({})).await;
    assert_eq!((count(&app.get("/cards").await), &app.get("/reviews").await["inReviews"]), (0, &json!(0)));
    assert_eq!(app.fails("PATCH", &path, json!({ "question": "E" })).await, (404, "stem.cardNotFound".into()));
}

#[tokio::test]
async fn cards_are_practice_of_a_skill_and_no_problems() {
    let app = computer();
    let chain = app.topic(CHAIN).await;
    for index in 0..6 {
        let card = json!({ "question": format!("Q{index}"), "answer": "A", "topics": [chain] });
        let card = app.call("POST", "/cards", card).await;
        for (days, result) in [(3, "wrong"), (2, "right"), (1, "right")] {
            app.call("POST", &format!("/exercises/{}/attempts", id(&card)), json!({ "result": result, "date": days_ago(days) })).await;
        }
    }
    let skills = app.get("/skills").await;
    let skill = skills.as_array().unwrap().iter().find(|skill| skill["_id"] == json!(chain)).unwrap();
    assert_eq!((&skill["state"], &skill["exercises"], &skill["idleDays"]), (&json!("learning"), &json!(0), &json!(1)));
    assert_eq!(app.get(&format!("/practice?topics={chain}")).await["tried"], 0);
    assert_eq!(count(&app.get("/exercises?wrong=true").await), 0, "the mistakes have only problems");
}
