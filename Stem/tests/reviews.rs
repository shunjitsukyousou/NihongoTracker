//! Reviews through their routes.
mod common;

use chrono::{Duration, SecondsFormat, Utc};
use common::{computer, id, names, Computer};
use serde_json::{json, Value};

fn days_ago(days: i64) -> String {
    (Utc::now() - Duration::days(days)).to_rfc3339_opts(SecondsFormat::Millis, true)
}

fn day(days: i64) -> String {
    (Utc::now() + Duration::days(days)).date_naive().to_string()
}

/// Logs exercises of a section some days ago. `w` is a wrong exercise and `r` a right one.
async fn study(app: &Computer, book: &str, section: &str, results: &str, days: i64) {
    let topic = app.topic("Math/Algebra").await;
    let rows: Vec<Value> = (1..)
        .zip(results.chars())
        .map(|(number, result)| json!({
            "where": { "sectionId": section, "number": number }, "topics": [topic], "difficulty": 3,
            "result": if result == 'w' { "wrong" } else { "right" },
        }))
        .collect();
    let log = json!({ "resourceId": book, "sections": [section], "date": days_ago(days), "exercises": rows });
    app.call("POST", "/logs", log).await;
}

fn numbers(reviews: &Value) -> Vec<i64> {
    reviews["exercises"].as_array().unwrap().iter().map(|exercise| exercise["where"]["number"].as_i64().unwrap()).collect()
}

#[tokio::test]
async fn wrong_and_unsure_exercises_come_back() {
    let app = computer();
    let book = app.add_book(&[]).await;
    let section = app.add_section(&book, "5.1").await;
    study(&app, &book, &section, "wrrw", 0).await;
    let list = app.get(&format!("/exercises?section={section}")).await;
    assert_eq!((&list[0]["dueOn"], &list[1]["dueOn"]), (&json!(day(1)), &json!(null)), "never on the day of the log");

    let reviews = app.get("/reviews").await;
    assert_eq!((numbers(&reviews).len(), &reviews["today"], &reviews["inReviews"]), (0, &json!(day(0)), &json!(2)));
    assert_eq!(reviews["next"], json!({ "day": day(1), "count": 2 }));
    assert_eq!(numbers(&app.get("/reviews?days=7").await), [1, 4], "the screen asks for the coming days");

    // An unsure exercise comes back, and a retired one does not.
    app.call("PATCH", &format!("/exercises/{}", id(&list[1])), json!({ "unsure": true })).await;
    app.call("PATCH", &format!("/exercises/{}", id(&list[0])), json!({ "retired": true })).await;
    assert_eq!(numbers(&app.get("/reviews?days=7").await), [2, 4]);
}

#[tokio::test]
async fn an_answer_moves_the_exercise_and_an_undo_brings_it_back() {
    let app = computer();
    let book = app.add_book(&[]).await;
    let section = app.add_section(&book, "5.1").await;
    study(&app, &book, &section, "ww", 3).await;
    let due = app.get("/reviews").await;
    assert_eq!(numbers(&due), [1, 2]);
    assert_eq!(due["exercises"][0]["dueOn"], day(-2));

    let path = format!("/exercises/{}/attempts", id(&due["exercises"][0]));
    let answer = app.send("POST", &path, Some("answer-1"), json!({ "result": "right", "seconds": 90 })).await.1;
    assert!(answer["dueOn"].as_str().unwrap() > day(0).as_str());
    assert_eq!(answer["attempts"][1]["_id"], answer["attemptId"]);
    // The browser can send an answer twice.
    let again = app.send("POST", &path, Some("answer-1"), json!({ "result": "right", "seconds": 90 })).await.1;
    assert_eq!((&again["attemptId"], &again["tries"]), (&answer["attemptId"], &json!(2)));
    assert_eq!(numbers(&app.get("/reviews").await), [2]);

    app.call("DELETE", &format!("/attempts/{}", answer["attemptId"].as_str().unwrap()), json!({})).await;
    assert_eq!(numbers(&app.get("/reviews").await), [1, 2]);

    // A redo in a log counts as a review.
    study(&app, &book, &section, "rr", 0).await;
    assert_eq!(numbers(&app.get("/reviews").await), Vec::<i64>::new());
}

#[tokio::test]
async fn the_resource_with_the_most_overdue_exercise_comes_first() {
    let app = computer();
    let (new, old, gone) = (app.add_book(&[]).await, app.add_book(&[]).await, app.add_book(&[]).await);
    let (two, one) = (app.add_section(&old, "2").await, app.add_section(&old, "1").await);
    let order = json!({ "sections": [one, two] });
    app.call("PUT", &format!("/resources/{old}/sections/order"), order).await;
    let (section, other) = (app.add_section(&new, "1").await, app.add_section(&gone, "1").await);
    study(&app, &new, &section, "w", 4).await;
    study(&app, &old, &two, "w", 9).await;
    study(&app, &old, &one, "rw", 2).await;
    study(&app, &gone, &other, "w", 20).await;
    app.call("DELETE", &format!("/resources/{gone}"), json!({})).await;
    let reviews = app.get("/reviews").await;
    let places = names(&reviews["exercises"], "sectionName");
    assert_eq!(places, ["1", "2", "1"], "the order of the book inside a resource, and no deleted resource");
    assert_eq!(numbers(&reviews), [2, 1, 1]);
    assert_eq!(reviews["exercises"][2]["where"]["resourceId"], json!(new));
}

#[tokio::test]
async fn keeps_the_retention() {
    let app = computer();
    assert_eq!(app.get("/settings").await, json!({ "desiredRetention": 0.9 }));
    let book = app.add_book(&[]).await;
    let section = app.add_section(&book, "5.1").await;
    study(&app, &book, &section, "w", 9).await;
    study(&app, &book, &section, "r", 5).await;
    study(&app, &book, &section, "r", 0).await;
    let due = || async { app.get(&format!("/exercises?section={section}")).await[0]["dueOn"].as_str().unwrap().to_string() };
    let normal = due().await;
    app.call("PATCH", "/settings", json!({ "desiredRetention": 0.8 })).await;
    assert!(due().await > normal, "a lower retention gives fewer reviews");
    for wrong in [json!(0.5), json!(1), json!("0.9")] {
        assert_eq!(app.fails("PATCH", "/settings", json!({ "desiredRetention": wrong })).await.0, 400);
    }
}
