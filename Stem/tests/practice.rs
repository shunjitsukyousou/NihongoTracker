//! Practice by skill and the mistakes through their routes.
mod common;

use common::{computer, id, names, Computer};
use serde_json::{json, Value};

const CHAIN: &str = "Math/Calculus/Chain rule";
const RULES: &str = "Math/Calculus/Derivatives of powers, products, and quotients";

fn numbers(list: &Value) -> Vec<i64> {
    list["exercises"].as_array().unwrap().iter().map(|exercise| exercise["where"]["number"].as_i64().unwrap()).collect()
}

/// A book with one section of two skills. The chain rule has the first four exercises, and the rules have
/// the other two.
async fn book(app: &Computer) -> (String, String, [String; 2]) {
    let skills = [app.topic(CHAIN).await, app.topic(RULES).await];
    let book = app.add_book(&[]).await;
    let section = app.add_section(&book, "3.4").await;
    let ranges = json!({ &skills[0]: { "from": 1, "to": 4 }, &skills[1]: { "from": 5, "to": 6 } });
    app.call("PATCH", &format!("/sections/{section}"), json!({ "topics": skills, "exerciseCount": 6, "ranges": ranges })).await;
    (book, section, skills)
}

/// Logs exercises of a section some days ago, as pairs of a number and a result or a cause.
async fn log(app: &Computer, book: &str, section: &str, topic: &str, days_ago: i64, rows: &[(i64, &str)]) {
    let date = (chrono::Utc::now() - chrono::Duration::days(days_ago)).to_rfc3339();
    let row = |(number, what): &(i64, &str)| {
        let place = json!({ "sectionId": section, "number": number });
        match *what {
            "right" | "wrong" => json!({ "where": place, "topics": [topic], "result": what }),
            cause => json!({ "where": place, "topics": [topic], "result": "wrong", "cause": cause }),
        }
    };
    let rows: Vec<Value> = rows.iter().map(row).collect();
    app.call("POST", "/logs", json!({ "resourceId": book, "sections": [section], "date": date, "exercises": rows })).await;
}

#[tokio::test]
async fn a_practice_has_earlier_and_new_exercises_of_the_skills() {
    let app = computer();
    let (book, section, [chain, rules]) = book(&app).await;
    log(&app, &book, &section, &chain, 3, &[(1, "right"), (2, "wrong")]).await;

    let list = app.get(&format!("/practice?topics={chain}")).await;
    assert_eq!((&list["tried"], &list["untried"], numbers(&list)), (&json!(2), &json!(2), vec![1, 2, 3, 4]), "in the order of the book");
    assert_eq!((&list["exercises"][0]["lastResult"], &list["exercises"][2]["tries"]), (&json!("right"), &json!(0)));
    assert_eq!(list["exercises"][2]["topics"], json!([chain]), "the range gives the topic");
    assert_eq!(numbers(&app.get(&format!("/practice?topics={chain}&source=tried")).await), [1, 2]);
    assert_eq!(numbers(&app.get(&format!("/practice?topics={chain}&source=new&count=1")).await), [3], "the first new one");
    let mix = numbers(&app.get(&format!("/practice?topics={chain}&count=2")).await);
    assert!(mix[0] <= 2 && mix[1] == 3, "half of a mix is new: {mix:?}");

    // Each skill gets its turn, and a field has all skills below it.
    let both = numbers(&app.get(&format!("/practice?topics={chain},{rules}&source=new&count=2")).await);
    assert_eq!(both, [3, 5]);
    let field = app.topic("Math/Calculus").await;
    assert_eq!(numbers(&app.get(&format!("/practice?topics={field}")).await), [1, 2, 3, 4, 5, 6]);

    // Nothing without a topic, and nothing that the user is done with.
    assert_eq!(app.get("/practice").await, json!({ "tried": 0, "untried": 0, "exercises": [] }));
    app.call("PATCH", &format!("/exercises/{}", id(&list["exercises"][0])), json!({ "retired": true })).await;
    assert_eq!(numbers(&app.get(&format!("/practice?topics={chain}")).await), [2, 3, 4]);
    app.call("PATCH", &format!("/resources/{book}"), json!({ "status": "dropped" })).await;
    assert_eq!(numbers(&app.get(&format!("/practice?topics={chain}")).await), [2], "a dropped book gives no new ones");
    app.call("DELETE", &format!("/resources/{book}"), json!({})).await;
    assert_eq!(app.get(&format!("/practice?topics={chain}")).await["tried"], 0);
    assert_eq!(app.fails("GET", "/practice?topics=nope", json!({})).await, (404, "stem.topicNotFound".into()));
    assert_eq!(app.fails("GET", "/practice?source=nope", json!({})).await.0, 400);
}

#[tokio::test]
async fn the_exercises_of_today_come_last() {
    let app = computer();
    let (book, section, [chain, _]) = book(&app).await;
    log(&app, &book, &section, &chain, 0, &[(1, "right"), (2, "right"), (3, "right")]).await;
    log(&app, &book, &section, &chain, 5, &[(4, "right")]).await;
    for _ in 0..5 {
        assert_eq!(numbers(&app.get(&format!("/practice?topics={chain}&source=tried&count=1")).await), [4]);
    }
}

#[tokio::test]
async fn a_section_without_a_count_offers_only_its_ranges() {
    let app = computer();
    let (_, section, [chain, rules]) = book(&app).await;
    app.call("PATCH", &format!("/sections/{section}"), json!({ "exerciseCount": null, "ranges": { &rules: { "from": 5, "to": 6 } } })).await;
    assert_eq!(numbers(&app.get(&format!("/practice?topics={chain},{rules}")).await), [5, 6]);
    app.call("PATCH", &format!("/sections/{section}"), json!({ "ranges": {} })).await;
    assert_eq!(app.get(&format!("/practice?topics={chain},{rules}")).await["untried"], 0);
}

#[tokio::test]
async fn the_first_try_of_a_practice_makes_the_exercise() {
    let app = computer();
    let (book, section, [chain, _]) = book(&app).await;
    let new = app.get(&format!("/practice?topics={chain}")).await["exercises"][0].clone();
    let body = json!({ "where": { "resourceId": book, "sectionId": section, "number": 1 }, "result": "wrong", "seconds": 60, "cause": "concept" });
    let first = app.send("POST", "/exercises", Some("one"), body.clone()).await.1;
    assert_eq!((&first["_id"], &first["topics"], &first["difficulty"]), (&new["_id"], &json!([chain]), &json!(null)));
    assert_eq!((&first["attempts"][0]["source"], &first["attempts"][0]["logId"]), (&json!("first"), &json!(null)));
    assert!(first["dueOn"].is_string(), "a wrong try starts the reviews");
    let again = app.send("POST", "/exercises", Some("one"), body.clone()).await.1;
    assert_eq!((&again["attemptId"], &again["tries"]), (&first["attemptId"], &json!(1)), "the browser can send it twice");
    let second = app.send("POST", "/exercises", Some("two"), body).await.1;
    assert_eq!(second["tries"], 2, "another computer can have a try");

    // An undo takes the exercise back.
    for answer in [&first, &second] {
        app.call("DELETE", &format!("/attempts/{}", answer["attemptId"].as_str().unwrap()), json!({})).await;
    }
    assert_eq!(app.get(&format!("/practice?topics={chain}")).await["untried"], 4);

    let without = json!({ "where": { "resourceId": book, "number": 1 }, "result": "right" });
    assert_eq!(app.fails("POST", "/exercises", without).await.0, 400);
    let bare = app.add_section(&book, "3.5").await;
    let body = json!({ "where": { "resourceId": book, "sectionId": bare, "number": 1 }, "result": "right" });
    assert_eq!(app.fails("POST", "/exercises", body).await, (400, "stem.exerciseTopicRequired".into()));
}

#[tokio::test]
async fn practice_moves_the_due_day() {
    let app = computer();
    let (book, section, [chain, _]) = book(&app).await;
    log(&app, &book, &section, &chain, 0, &[(1, "wrong")]).await;
    let before = app.get(&format!("/practice?topics={chain}&source=tried")).await["exercises"][0].clone();
    let path = format!("/exercises/{}/attempts", id(&before));
    let date = (chrono::Utc::now() + chrono::Duration::days(1)).to_rfc3339();
    let after = app.call("POST", &path, json!({ "result": "right", "date": date })).await;
    assert!(after["dueOn"].as_str() > before["dueOn"].as_str());
}

#[tokio::test]
async fn the_exercise_list_finds_the_mistakes() {
    let app = computer();
    let (book, section, [chain, rules]) = book(&app).await;
    log(&app, &book, &section, &chain, 4, &[(1, "right"), (2, "concept"), (3, "wrong")]).await;
    log(&app, &book, &section, &chain, 3, &[(2, "misread"), (3, "right")]).await;
    log(&app, &book, &section, &chain, 2, &[(2, "concept")]).await;
    log(&app, &book, &section, &rules, 2, &[(5, "calculation")]).await;
    let found = |list: &Value| numbers(&json!({ "exercises": list }));
    let wrong = app.get("/exercises?wrong=true").await;
    assert_eq!(found(&wrong), [2, 3, 5], "a repaired mistake stays in the list");
    assert_eq!((&wrong[0]["wrongTries"], &wrong[0]["causes"]), (&json!(3), &json!(["concept", "misread"])));
    assert_eq!((&wrong[1]["wrongTries"], &wrong[1]["causes"], &wrong[1]["lastResult"]), (&json!(1), &json!([]), &json!("right")));
    assert_eq!(found(&app.get("/exercises?wrong=true&cause=misread").await), [2]);
    assert_eq!(found(&app.get("/exercises?wrong=true&cause=none").await), [3]);
    assert_eq!(found(&app.get(&format!("/exercises?wrong=true&topic={rules}")).await), [5]);
    assert_eq!(names(&app.get("/exercises").await, "_id").len(), 4);
}
