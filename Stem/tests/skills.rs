//! The skill map through its routes.
mod common;

use common::{computer, with, Computer};
use chrono::{Duration, Utc};
use nihongotracker_stem::{router, QuizAnswer, Stem, Store};
use serde_json::{json, Value};

const CHAIN: &str = "Math/Calculus/Chain rule";
const RULES: &str = "Math/Calculus/Derivatives of powers, products, and quotients";
const COMPOSITION: &str = "Math/Functions/Composition of functions";
const LIMITS: &str = "Math/Calculus/Limits of functions";

async fn skill(app: &Computer, id: &str) -> Value {
    let skills = app.get("/skills").await;
    skills.as_array().unwrap().iter().find(|skill| skill["_id"] == id).cloned().unwrap_or_default()
}

async fn needs(app: &Computer, id: &str) -> Vec<String> {
    let mut needs: Vec<String> = serde_json::from_value(skill(app, id).await["needs"].clone()).unwrap();
    needs.sort();
    needs
}

fn sorted(ids: &[&str]) -> Vec<String> {
    let mut ids: Vec<String> = ids.iter().map(|id| id.to_string()).collect();
    ids.sort();
    ids
}

async fn change(app: &Computer, id: &str, body: Value) {
    app.call("PATCH", &format!("/skills/{id}"), body).await;
}

async fn known(app: &Computer, id: &str) -> Value {
    skill(app, id).await["known"].clone()
}

#[tokio::test]
async fn starts_with_the_map_of_math() {
    let app = computer();
    let (chain, rules, composition) = (app.topic(CHAIN).await, app.topic(RULES).await, app.topic(COMPOSITION).await);
    assert_eq!(needs(&app, &chain).await, sorted(&[&rules, &composition]), "a need can be in another field");
    assert_eq!(app.get("/skills").await.as_array().unwrap().len(), 388);
    let field = app.topic("Math/Calculus").await;
    assert_eq!(skill(&app, &field).await, Value::Null, "a field is no skill");
    let body = json!({ "known": true });
    assert_eq!(app.fails("PATCH", &format!("/skills/{field}"), body.clone()).await, (400, "stem.notASkill".into()));
    assert_eq!(app.fails("PATCH", "/skills/nope", body).await, (404, "stem.topicNotFound".into()));
}

#[tokio::test]
async fn the_user_changes_the_links() {
    let app = computer();
    let (chain, rules, composition) = (app.topic(CHAIN).await, app.topic(RULES).await, app.topic(COMPOSITION).await);
    let kinematics = app.topic("Physics/Kinematics").await;
    let speed = app.add_topic("Speed", &[&kinematics]).await;
    assert_eq!(needs(&app, &speed).await, Vec::<String>::new(), "an own topic is a skill too");
    change(&app, &speed, json!({ "needs": [rules] })).await;
    assert_eq!(needs(&app, &speed).await, sorted(&[&rules]), "a need can be in another subject");

    change(&app, &chain, json!({ "needs": [rules, speed] })).await;
    assert_eq!(needs(&app, &chain).await, sorted(&[&rules, &speed]));
    change(&app, &chain, json!({ "needs": [rules, composition] })).await;
    assert_eq!(needs(&app, &chain).await, sorted(&[&rules, &composition]), "a link of the app comes back");

    for body in [json!([chain]), json!([rules])] {
        let path = format!("/skills/{rules}");
        assert_eq!(app.fails("PATCH", &path, json!({ "needs": body })).await, (400, "stem.skillLoop".into()));
    }
    let body = json!({ "needs": [kinematics] });
    assert_eq!(app.fails("PATCH", &format!("/skills/{chain}"), body).await, (400, "stem.notASkill".into()));
}

#[tokio::test]
async fn a_mark_covers_the_skills_below_it() {
    let app = computer();
    let (chain, rules, limits) = (app.topic(CHAIN).await, app.topic(RULES).await, app.topic(LIMITS).await);
    let optimization = app.topic("Math/Calculus/Optimization problems").await;
    change(&app, &chain, json!({ "known": true })).await;
    assert_eq!(known(&app, &chain).await, "marked");
    assert_eq!(known(&app, &limits).await, "covered", "far below too");
    assert_eq!(known(&app, &optimization).await, Value::Null);
    let count = |skills: &Value| skills.as_array().unwrap().iter().filter(|skill| !skill["known"].is_null()).count();
    assert_eq!(count(&app.get("/skills").await), 20);

    // Not known stops the mark above it, but not the skill that has the mark.
    change(&app, &rules, json!({ "known": false })).await;
    assert_eq!((known(&app, &rules).await, known(&app, &limits).await), (Value::Null, Value::Null));
    assert_eq!(known(&app, &chain).await, "marked");
    // A new mark above counts for all skills below it again.
    change(&app, &chain, json!({ "known": true })).await;
    assert_eq!((known(&app, &rules).await, known(&app, &limits).await), (json!("covered"), json!("covered")));

    change(&app, &chain, json!({ "known": false })).await;
    assert_eq!(count(&app.get("/skills").await), 0);
}

#[tokio::test]
async fn an_unmarked_skill_can_be_covered_by_another_one() {
    let app = computer();
    let (chain, rules) = (app.topic(CHAIN).await, app.topic(RULES).await);
    change(&app, &rules, json!({ "known": true })).await;
    change(&app, &chain, json!({ "known": true })).await;
    assert_eq!(known(&app, &rules).await, "marked");
    change(&app, &rules, json!({ "known": false })).await;
    assert_eq!(known(&app, &rules).await, Value::Null, "the press must do something");
}

#[tokio::test]
async fn links_and_marks_follow_the_topics() {
    let app = computer();
    let (chain, rules, composition) = (app.topic(CHAIN).await, app.topic(RULES).await, app.topic(COMPOSITION).await);
    let below = needs(&app, &rules).await;

    // A deleted skill gives its needs to the skills above it.
    app.call("DELETE", &format!("/topics/{rules}"), json!({})).await;
    let mut expected = below.clone();
    expected.push(composition.clone());
    expected.sort();
    assert_eq!(needs(&app, &chain).await, expected);

    // A removed link stays away, also when another topic brings it.
    let without: Vec<String> = expected.iter().filter(|id| **id != below[0]).cloned().collect();
    change(&app, &chain, json!({ "needs": without })).await;
    assert_eq!(needs(&app, &chain).await, without);

    // A merged skill gives its links and its mark to the target.
    let calculus = app.topic("Math/Calculus").await;
    let own = app.add_topic("Nested functions", &[&calculus]).await;
    change(&app, &chain, json!({ "known": true })).await;
    app.call("POST", &format!("/topics/{chain}/merge"), json!({ "into": own })).await;
    assert_eq!(needs(&app, &own).await, without);
    assert_eq!(known(&app, &own).await, "marked");
    change(&app, &own, json!({ "known": false })).await;
    assert_eq!(known(&app, &own).await, Value::Null);

    // Without its field, a skill moves up and keeps its links.
    let limits = app.topic(LIMITS).await;
    let before = needs(&app, &limits).await;
    app.call("DELETE", &format!("/topics/{calculus}"), json!({})).await;
    assert_eq!(needs(&app, &limits).await, before);
}

#[tokio::test]
async fn an_update_adds_the_skills_and_keeps_the_changes_of_the_user() {
    let path = std::env::temp_dir().join(format!("nihongotracker-skills-{:016x}.db", rand::random::<u64>()));
    let (algebra, chain, vectors);
    {
        let app = with(Store::open(&path).unwrap());
        (algebra, chain, vectors) = (app.topic("Math/Algebra").await, app.topic(CHAIN).await, app.topic("Math/Vectors").await);
        app.call("PATCH", &format!("/topics/{algebra}"), json!({ "name": "My algebra" })).await;
        app.call("PATCH", &format!("/topics/{vectors}"), json!({ "name": "My vectors" })).await;
        app.stem.store().checkpoint();
    }
    // The database of the version before the map: 44 topics, and no skill.
    let db = rusqlite::Connection::open(&path).unwrap();
    let old = "id LIKE '57e0%' AND (id NOT LIKE '57e00000000001%' OR substr(id, -10) < '0000000010')";
    let deleted = db.execute(&format!("DELETE FROM documents WHERE kind = 'topic' AND NOT ({old}) AND id <> ?1"), [&vectors]).unwrap();
    assert_eq!(deleted, 388 + 9);
    db.execute_batch("DELETE FROM sync_stamps WHERE substr(key, 7) NOT IN (SELECT id FROM documents); PRAGMA user_version = 6;").unwrap();
    drop(db);

    let app = with(Store::open(&path).unwrap());
    let topics = app.get("/topics").await;
    let name = |id: &str| topics.as_array().unwrap().iter().find(|topic| topic["_id"] == id).unwrap()["name"].clone();
    assert_eq!(topics.as_array().unwrap().len(), 4 + 50 + 388);
    assert_eq!((name(&algebra), name(&vectors), name(&chain)), (json!("My algebra"), json!("My vectors"), json!("Chain rule")));
    assert_eq!(needs(&app, &chain).await.len(), 2);
    drop(app);
    for end in ["", "-wal", "-shm"] {
        let _ = std::fs::remove_file(format!("{}{end}", path.display()));
    }
}

#[tokio::test]
async fn a_quiz_is_practice_and_never_makes_a_skill_solid() {
    let ids = computer();
    let (chain, rules, limits) = (ids.topic(CHAIN).await, ids.topic(RULES).await, ids.topic(LIMITS).await);
    let answer = |skill: &str, days: i64, is_right| QuizAnswer { skill: skill.into(), date: Utc::now() - Duration::days(days), is_right };
    let quizzes: Vec<QuizAnswer> = (0..20).map(|day| answer(&chain, day + 3, true)).chain([answer(&chain, 1, false), answer("gone", 1, true)]).collect();
    let stem = Stem::new(Store::in_memory().unwrap()).with_quizzes(move || quizzes.clone());
    let app = Computer { app: router(stem.clone()), stem };

    let quizzed = skill(&app, &chain).await;
    assert_eq!((&quizzed["state"], &quizzed["quizAnswers"], &quizzed["quizRight"]), (&json!("learning"), &json!(21), &json!(20)));
    assert_eq!((&quizzed["exercises"], &quizzed["idleDays"]), (&json!(0), &json!(3)), "a wrong answer is no practice");
    let below = skill(&app, &rules).await;
    assert_eq!((&below["state"], &below["idleDays"], &below["quizAnswers"]), (&json!("not-started"), &json!(3), &json!(0)));

    // Old exercises made this skill solid, and only the quizzes above keep it from fading.
    let field = app.topic("Math/Calculus").await;
    for (days, number) in [(60, 1), (60, 2), (60, 3), (59, 4), (59, 5)] {
        let date = (Utc::now() - Duration::days(days)).to_rfc3339();
        let row = json!({ "where": { "text": format!("Limit {number}") }, "topics": [limits], "result": "right" });
        app.call("POST", "/logs", json!({ "topics": [field], "minutes": 5, "date": date, "exercises": [row] })).await;
    }
    assert_eq!(skill(&app, &limits).await["state"], "solid");
    let without = Computer { app: router(app.stem.clone().with_quizzes(Vec::new)), stem: app.stem.clone() };
    assert_eq!(skill(&without, &limits).await["state"], "fading");
}
