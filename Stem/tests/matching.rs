//! The skills that the names of sections suggest, and the exercises without a rating, through their routes.
mod common;

use common::{computer, id, Computer};
use serde_json::{json, Value};

const CHAIN: &str = "Math/Calculus/Chain rule";

async fn book(app: &Computer, topics: Vec<String>, outline: &str) -> (String, Vec<String>) {
    let book = json!({ "title": "Book", "kind": "textbook", "level": 3, "topics": topics });
    let book = id(&app.call("POST", "/resources", book).await);
    let detail = app.call("POST", &format!("/resources/{book}/sections/bulk"), json!({ "text": outline })).await;
    let sections = detail["sections"].as_array().unwrap().iter().map(id).collect();
    (book, sections)
}

#[tokio::test]
async fn suggests_and_saves_the_skills_of_sections() {
    let app = computer();
    let (field, chain) = (app.topic("Math/Calculus").await, app.topic(CHAIN).await);
    let (book, sections) = book(&app, vec![], "Derivatives\n  Regra da cadeia\n  Exercises\n  第三节 链式法则").await;
    app.call("PATCH", &format!("/sections/{}", sections[1]), json!({ "topics": [field] })).await;
    let path = format!("/resources/{book}/matches");

    // The skill replaces its field, and the chapter with sections gets no suggestion.
    let found = app.get(&path).await;
    assert_eq!(found, json!([{ "section": sections[1], "topics": [chain] }, { "section": sections[3], "topics": [chain] }]));
    assert_eq!(app.get(&format!("/resources/{book}")).await["sections"][1]["topics"], json!([field]), "a suggestion saves nothing");

    let saved = app.call("PUT", &path, json!({ "sections": [found[0]] })).await;
    assert_eq!(saved["sections"][1]["topics"], json!([chain]));
    assert_eq!(app.get(&path).await.as_array().unwrap().len(), 1, "a section with a skill needs no suggestion");

    let other = id(&app.call("POST", "/resources", json!({ "title": "Other", "kind": "textbook", "level": 3 })).await);
    let wrong = json!({ "sections": [{ "section": sections[1], "topics": [] }] });
    assert_eq!(app.fails("PUT", &format!("/resources/{other}/matches"), wrong).await.1, "stem.sectionOfOtherResource");
}

#[tokio::test]
async fn a_book_of_another_subject_gets_no_skill_from_one_word() {
    let app = computer();
    let physics = app.topic("Physics").await;
    let (path, _) = book(&app, vec![physics], "Work\nDot product").await;
    let found = app.get(&format!("/resources/{path}/matches")).await;
    assert_eq!(found.as_array().unwrap().len(), 1);
    assert_eq!(found[0]["topics"], json!([app.topic("Math/Vectors/Dot product and angles").await]));
}

#[tokio::test]
async fn a_topic_of_the_user_matches_by_its_name() {
    let app = computer();
    let physics = app.topic("Physics/Kinematics").await;
    let own = id(&app.call("POST", "/topics", json!({ "name": "Projectile motion", "parents": [physics] })).await);
    let (path, _) = book(&app, vec![], "4.2 Projectile Motion").await;
    assert_eq!(app.get(&format!("/resources/{path}/matches")).await[0]["topics"], json!([own]));
}

#[tokio::test]
async fn keeps_the_ranges_of_the_topics_of_a_section() {
    let app = computer();
    let (chain, limits) = (app.topic(CHAIN).await, app.topic("Math/Calculus/Limits of functions").await);
    let (_, sections) = book(&app, vec![], "One").await;
    let path = format!("/sections/{}", sections[0]);
    let mut ranges = json!({});
    ranges[&chain] = json!({ "from": 1, "to": 20 });
    let saved = app.call("PATCH", &path, json!({ "topics": [chain, limits], "ranges": ranges })).await;
    assert_eq!(saved["sections"][0]["ranges"], ranges);
    let without = app.call("PATCH", &path, json!({ "topics": [limits] })).await;
    assert_eq!(without["sections"][0]["ranges"], json!({}), "a range goes with its topic");
    assert_eq!(app.fails("PATCH", &path, json!({ "ranges": ranges })).await.1, "common.validationError");
    ranges = json!({});
    ranges[&limits] = json!({ "from": 9, "to": 2 });
    assert_eq!(app.fails("PATCH", &path, json!({ "ranges": ranges })).await.1, "common.validationError");
}

#[tokio::test]
async fn an_exercise_without_a_rating_counts_like_three() {
    let app = computer();
    let chain = app.topic(CHAIN).await;
    let row = |name: &str, more: Value| {
        let mut row = json!({ "where": { "text": name }, "topics": [chain], "result": "right" });
        more.as_object().unwrap().iter().for_each(|(key, value)| row[key] = value.clone());
        row
    };
    let rows = [row("a", json!({})), row("b", json!({ "difficulty": null })), row("c", json!({ "difficulty": 3 }))];
    let log = app.call("POST", "/logs", json!({ "topics": [chain], "exercises": rows })).await;
    let of = |name: &str| log["exercises"].as_array().unwrap().iter().map(|row| row[name].clone()).collect::<Vec<Value>>();
    assert_eq!(of("difficulty"), [json!(null), json!(null), json!(3)]);
    assert!(of("xp").iter().all(|xp| xp.as_f64() == Some(6.0)));

    let path = format!("/exercises/{}", of("exerciseId")[0].as_str().unwrap());
    assert_eq!(app.call("PATCH", &path, json!({ "note": "n" })).await["difficulty"], json!(null));
    assert_eq!(app.call("PATCH", &path, json!({ "difficulty": 3 })).await["difficulty"], 3);
    assert_eq!(app.call("PATCH", &path, json!({ "difficulty": null })).await["difficulty"], json!(null));
    assert_eq!(app.fails("PATCH", &path, json!({ "difficulty": 6 })).await.1, "stem.invalidDifficulty");
}
