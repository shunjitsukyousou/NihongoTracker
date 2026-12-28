//! The states of the skills, the targets, and the next skills through their routes.
mod common;

use common::{computer, id, names, Computer};
use serde_json::{json, Value};

const CHAIN: &str = "Math/Calculus/Chain rule";
const RULES: &str = "Math/Calculus/Derivatives of powers, products, and quotients";
const COMPOSITION: &str = "Math/Functions/Composition of functions";

async fn skill(app: &Computer, id: &str) -> Value {
    let skills = app.get("/skills").await;
    skills.as_array().unwrap().iter().find(|skill| skill["_id"] == id).cloned().unwrap()
}

async fn state(app: &Computer, id: &str) -> String {
    skill(app, id).await["state"].as_str().unwrap().into()
}

async fn mark(app: &Computer, id: &str, known: bool) {
    app.call("PATCH", &format!("/skills/{id}"), json!({ "known": known })).await;
}

/// Logs exercises of a skill some days ago. A capital letter is a wrong exercise.
async fn log(app: &Computer, skill: &str, days_ago: i64, exercises: &str) -> String {
    let date = (chrono::Utc::now() - chrono::Duration::days(days_ago)).to_rfc3339();
    let row = |name: char| {
        let result = if name.is_uppercase() { "wrong" } else { "right" };
        json!({ "where": { "text": format!("{skill} {name}") }, "topics": [skill], "difficulty": 3, "result": result })
    };
    let rows: Vec<Value> = exercises.chars().map(row).collect();
    id(&app.call("POST", "/logs", json!({ "date": date, "topics": [skill], "minutes": 10, "exercises": rows })).await)
}

#[tokio::test]
async fn the_tries_give_the_state() {
    let app = computer();
    let (chain, rules) = (app.topic(CHAIN).await, app.topic(RULES).await);
    assert_eq!(state(&app, &chain).await, "not-started");
    log(&app, &chain, 40, "abC").await;
    let found = skill(&app, &chain).await;
    assert_eq!([&found["state"], &found["exercises"], &found["rightDays"], &found["score"]], [&json!("learning"), &json!(3), &json!(1), &json!(66)]);
    log(&app, &chain, 39, "def").await;
    assert_eq!((state(&app, &chain).await, skill(&app, &chain).await["idleDays"].clone()), ("fading".into(), json!(39)));
    assert_eq!(state(&app, &rules).await, "not-started", "practice above does not start a skill");

    // A field changes no state, and a deletion changes it back.
    log(&app, &app.topic("Math/Calculus").await, 0, "a").await;
    assert_eq!(state(&app, &chain).await, "fading");
    let last = log(&app, &chain, 0, "g").await;
    assert_eq!(state(&app, &chain).await, "solid");
    app.call("DELETE", &format!("/logs/{last}"), json!({})).await;
    assert_eq!(state(&app, &chain).await, "fading");
}

#[tokio::test]
async fn practice_above_keeps_a_skill_and_wrong_exercises_end_a_mark() {
    let app = computer();
    let (chain, rules) = (app.topic(CHAIN).await, app.topic(RULES).await);
    log(&app, &rules, 50, "abc").await;
    log(&app, &rules, 49, "de").await;
    assert_eq!(state(&app, &rules).await, "fading");
    log(&app, &chain, 1, "A").await;
    assert_eq!(state(&app, &rules).await, "fading", "a wrong answer above is no practice");
    log(&app, &chain, 1, "b").await;
    assert_eq!(state(&app, &rules).await, "solid");

    mark(&app, &chain, true).await;
    assert_eq!(state(&app, &chain).await, "solid");
    log(&app, &chain, 0, "XYZ").await;
    let found = skill(&app, &chain).await;
    assert_eq!([&found["state"], &found["doubts"], &found["known"]], [&json!("learning"), &json!(3), &json!("marked")]);
    mark(&app, &chain, true).await;
    assert_eq!(state(&app, &chain).await, "solid", "a new mark counts from now on");
}

#[tokio::test]
async fn the_path_goes_down_to_what_is_not_solid() {
    let app = computer();
    let (chain, rules, composition) = (app.topic(CHAIN).await, app.topic(RULES).await, app.topic(COMPOSITION).await);
    assert_eq!(app.get("/skills/next").await, json!({ "targets": [], "hasPath": false, "fix": [], "fixCount": 0, "ready": [], "readyCount": 0 }));

    let path = format!("/targets/{chain}");
    let next = app.call("PUT", &path, json!({})).await;
    assert_eq!(next["targets"], json!([{ "_id": chain, "skills": 20, "done": 0 }]));
    assert_eq!((next["ready"].as_array().unwrap().is_empty(), next["fixCount"].clone()), (false, json!(0)));
    assert_eq!(app.call("PUT", &path, json!({})).await["targets"].as_array().unwrap().len(), 1, "a second press adds nothing");

    // With both needs, only the target is left.
    mark(&app, &rules, true).await;
    mark(&app, &composition, true).await;
    let next = app.get("/skills/next").await;
    assert_eq!((names(&next["ready"], "_id"), next["targets"][0]["done"].clone()), (vec![chain.clone()], json!(19)));
    log(&app, &chain, 0, "a").await;
    let next = app.get("/skills/next").await;
    assert_eq!((names(&next["fix"], "_id"), next["readyCount"].clone()), (vec![chain.clone()], json!(0)));

    // Without a need, the target waits for it. The skills that the marks covered are open again too.
    mark(&app, &rules, false).await;
    let next = app.get("/skills/next").await;
    assert_eq!(names(&next["fix"], "_id"), std::slice::from_ref(&chain));
    assert!(next["readyCount"].as_u64().unwrap() > 0);

    mark(&app, &chain, true).await;
    let next = app.get("/skills/next").await;
    assert_eq!(next["targets"][0]["done"], 20, "a solid target needs nothing");
    assert_eq!((next["hasPath"].clone(), next["fixCount"].clone(), next["readyCount"].clone()), (json!(true), json!(0), json!(0)));
    assert_eq!(app.call("DELETE", &path, json!({})).await["targets"], json!([]));
}

#[tokio::test]
async fn a_field_is_a_target_and_follows_the_topics() {
    let app = computer();
    let (field, chain) = (app.topic("Math/Calculus").await, app.topic(CHAIN).await);
    let own_field = app.topic("Physics/Kinematics").await;
    let body = json!({});
    assert_eq!(app.fails("PUT", &format!("/targets/{own_field}"), body.clone()).await, (400, "stem.noSkills".into()));
    assert_eq!(app.fails("PUT", "/targets/nope", body.clone()).await, (404, "stem.topicNotFound".into()));
    let next = app.call("PUT", &format!("/targets/{field}"), body.clone()).await;
    let all = next["targets"][0]["skills"].as_u64().unwrap();
    assert!(all > 60, "the skills of other fields count too: {all}");
    assert_eq!(next["ready"].as_array().unwrap().len() as u64, next["readyCount"].as_u64().unwrap().min(3));

    // An archived skill leaves the path.
    let first = id(&next["ready"][0]);
    app.call("PATCH", &format!("/topics/{first}"), json!({ "archived": true })).await;
    let next = app.get("/skills/next").await;
    assert_eq!(next["targets"][0]["skills"], all - 1);
    assert!(!names(&next["ready"], "_id").contains(&first));
    app.call("DELETE", &format!("/targets/{field}"), body.clone()).await;

    // A merged topic gives its target to the other one.
    app.call("PUT", &format!("/targets/{chain}"), body.clone()).await;
    let own = app.add_topic("Nested functions", &[&field]).await;
    app.call("POST", &format!("/topics/{chain}/merge"), json!({ "into": own })).await;
    assert_eq!(names(&app.get("/skills/next").await["targets"], "_id"), std::slice::from_ref(&own));
    assert_eq!(app.call("DELETE", &format!("/targets/{own}"), body).await["targets"], json!([]));
}

#[tokio::test]
async fn the_active_resources_give_the_path_without_a_target() {
    let app = computer();
    let (chain, rules, composition) = (app.topic(CHAIN).await, app.topic(RULES).await, app.topic(COMPOSITION).await);
    mark(&app, &rules, true).await;
    mark(&app, &composition, true).await;
    let book = app.add_book(&[]).await;
    let (first, second) = (app.add_section(&book, "The chain rule").await, app.add_section(&book, "More of it").await);
    for section in [&first, &second] {
        app.call("PATCH", &format!("/sections/{section}"), json!({ "topics": [chain] })).await;
    }
    let next = app.get("/skills/next").await;
    assert_eq!((next["targets"].clone(), names(&next["ready"], "_id")), (json!([]), vec![chain.clone()]));
    let section = |id: &str, name: &str| json!({ "resourceId": book, "resourceTitle": "Concrete Mathematics", "sectionId": id, "sectionName": name });
    assert_eq!(next["ready"][0]["section"], section(&first, "The chain rule"));
    app.call("PATCH", &format!("/sections/{first}"), json!({ "status": "done" })).await;
    assert_eq!(app.get("/skills/next").await["ready"][0]["section"], section(&second, "More of it"));
    app.call("PATCH", &format!("/resources/{book}"), json!({ "status": "paused" })).await;
    assert_eq!(app.get("/skills/next").await["hasPath"], false);
}
