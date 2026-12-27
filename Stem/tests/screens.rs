//! The answers that the STEM screens need: numbers of topics, names, search, and changes of many
//! logs.
mod common;

use common::{computer, id, names, Computer};
use serde_json::{json, Value};

/// A book of combinatorics with a section about Newton's binomial, and a log with two exercises.
struct Study {
    combinatorics: String,
    binomial: String,
    book: String,
    section: String,
    log: String,
}

async fn study(app: &Computer) -> Study {
    let combinatorics = app.topic("Math/Combinatorics").await;
    let binomial = app.add_topic("Powers of Newton", &[&combinatorics]).await;
    let book = app.add_book(&[&combinatorics]).await;
    let section = app.add_section(&book, "Binomial coefficients").await;
    app.call("PATCH", &format!("/sections/{section}"), json!({ "topics": [binomial] })).await;
    let row = |number: i64, result: &str| {
        json!({ "where": { "sectionId": section, "number": number }, "topics": [binomial], "difficulty": 2, "result": result })
    };
    let log = json!({
        "date": "2026-12-01T10:00:00Z", "resourceId": book, "sections": [section], "minutes": 60,
        "note": "Pascal", "exercises": [row(1, "right"), row(2, "wrong")],
    });
    let log = id(&app.call("POST", "/logs", log).await);
    Study { combinatorics, binomial, book, section, log }
}

async fn numbers(app: &Computer, topic: &str) -> Value {
    let topic = app.get(&format!("/topics/{topic}")).await;
    json!([topic["minutes"], topic["logs"], topic["exercises"]["tried"], topic["exercises"]["right"]])
}

#[tokio::test]
async fn a_topic_counts_the_topics_below_it_once() {
    let app = computer();
    let study = study(&app).await;
    let math = app.topic("Math").await;
    for topic in [&math, &study.combinatorics, &study.binomial] {
        assert_eq!(numbers(&app, topic).await, json!([60, 1, 2, 1]));
    }
    // This log has both the field and the topic below it.
    app.call("POST", "/logs", json!({ "topics": [study.combinatorics, study.binomial], "minutes": 5 })).await;
    app.call("POST", "/logs", json!({ "topics": [math], "minutes": 7.5 })).await;
    assert_eq!(numbers(&app, &study.combinatorics).await, json!([65, 2, 2, 1]));
    assert_eq!(numbers(&app, &math).await, json!([72.5, 3, 2, 1]));
    let list = app.get("/topics").await;
    for topic in list.as_array().unwrap().iter().filter(|topic| topic["name"] == "Math") {
        assert_eq!((&topic["minutes"], &topic["logs"]), (&json!(72.5), &json!(3)), "the list has the same numbers");
    }
    let physics = app.topic("Physics").await;
    assert_eq!(numbers(&app, &physics).await, json!([0, 0, 0, 0]));
}

#[tokio::test]
async fn a_topic_names_its_resources_and_sections() {
    let app = computer();
    let study = study(&app).await;
    let binomial = app.get(&format!("/topics/{}", study.binomial)).await;
    let found = &binomial["resources"][0];
    assert_eq!((&found["resource"]["_id"], &found["whole"]), (&json!(study.book), &json!(false)));
    assert_eq!(names(&found["sections"], "name"), ["Binomial coefficients"]);
    let field = app.get(&format!("/topics/{}", study.combinatorics)).await;
    assert_eq!(field["resources"][0]["whole"], true);
    assert_eq!(field["resources"][0]["sections"][0]["_id"], json!(study.section), "a topic below the field counts");
    let physics = app.topic("Physics").await;
    assert_eq!(app.get(&format!("/topics/{physics}")).await["resources"], json!([]));
    assert_eq!(app.fails("GET", "/topics/nothing", json!({})).await, (404, "stem.topicNotFound".into()));
}

#[tokio::test]
async fn exercises_have_the_names_of_their_place() {
    let app = computer();
    let study = study(&app).await;
    let exercises = app.get("/exercises").await;
    let log = app.get(&format!("/logs/{}", study.log)).await;
    let one = app.get(&format!("/exercises/{}", exercises[0]["_id"].as_str().unwrap())).await;
    for exercise in [&exercises[0], &log["exercises"][0], &one] {
        assert_eq!(exercise["resourceTitle"], "Concrete Mathematics");
        assert_eq!(exercise["sectionName"], "Binomial coefficients");
    }
    let row = json!({ "where": { "text": "Fuvest 2024" }, "topics": [study.binomial], "difficulty": 1, "result": "right" });
    let log = app.call("POST", "/logs", json!({ "exercises": [row] })).await;
    assert_eq!((&log["exercises"][0]["resourceTitle"], &log["exercises"][0]["sectionName"]), (&Value::Null, &Value::Null));
}

#[tokio::test]
async fn a_resource_has_the_topics_of_its_sections() {
    let app = computer();
    let study = study(&app).await;
    let math = app.topic("Math").await;
    let book = app.get("/resources").await[0].clone();
    let mut expected = vec![math, study.combinatorics.clone(), study.binomial.clone()];
    expected.sort();
    assert_eq!(book["allTopics"], json!(expected));
    app.call("DELETE", &format!("/sections/{}", study.section), json!({})).await;
    let book = app.get(&format!("/resources/{}", study.book)).await;
    assert!(!book["allTopics"].as_array().unwrap().contains(&json!(study.binomial)));

    let path = format!("/logs/{}", study.log);
    assert_eq!(app.get(&path).await["resource"]["deleted"], false);
    app.call("DELETE", &format!("/resources/{}", study.book), json!({})).await;
    let resource = app.get(&path).await["resource"].clone();
    assert_eq!((&resource["deleted"], &resource["title"]), (&json!(true), &json!("Concrete Mathematics")));
}

#[tokio::test]
async fn puts_siblings_in_a_new_order() {
    let app = computer();
    let of = |topics: &Value, level: i64| -> Vec<String> {
        topics.as_array().unwrap().iter().filter(|topic| topic["level"] == level).map(id).collect()
    };
    let mut subjects = of(&app.get("/topics").await, 1);
    subjects.reverse();
    let topics = app.call("PUT", "/topics/order", json!({ "topics": subjects })).await;
    assert_eq!(of(&topics, 1), subjects);

    let kinematics = app.topic("Physics/Kinematics").await;
    let (first, second) = (app.add_topic("A", &[&kinematics]).await, app.add_topic("B", &[&kinematics]).await);
    let topics = app.call("PUT", "/topics/order", json!({ "topics": [second, first] })).await;
    let own: Vec<String> = of(&topics, 3).into_iter().filter(|id| [&first, &second].contains(&id)).collect();
    assert_eq!(own, [second.clone(), first.clone()]);

    // An incomplete list, topics of different parents, and nothing.
    for list in [json!([first]), json!([first, kinematics]), json!([]), json!(["nothing"])] {
        let error = app.fails("PUT", "/topics/order", json!({ "topics": list })).await;
        assert_eq!(error, (409, "stem.topicsChanged".into()));
    }
}

#[tokio::test]
async fn searches_the_logs() {
    let app = computer();
    let study = study(&app).await;
    app.call("POST", "/logs", json!({ "topics": [app.topic("Physics").await], "minutes": 5, "note": "ＡＢＣ" })).await;
    let found = [
        ("pascal", 1),
        ("concrete", 1),
        ("coefficients", 1),
        ("newton", 1),
        ("math", 1),
        ("pascal%20CONCRETE%20math", 1),
        ("pascal%20physics", 0),
        ("abc", 1),
        ("%20", 2),
        ("nothing", 0),
    ];
    for (words, total) in found {
        assert_eq!(app.get(&format!("/logs?search={words}")).await["total"], total, "{words}");
    }
    let path = format!("/logs?search=pascal&topic={}", study.binomial);
    assert_eq!(app.get(&path).await["total"], 1, "the filters join");
}

#[tokio::test]
async fn changes_and_deletes_many_logs() {
    let app = computer();
    let study = study(&app).await;
    let physics = app.topic("Physics").await;
    let other = id(&app.call("POST", "/logs", json!({ "topics": [physics], "minutes": 5 })).await);
    let ids = json!([study.log, other]);
    let updates = json!({ "date": "2026-12-05T10:00:00.000Z", "addTopics": [physics] });
    let answer = app.call("PATCH", "/logs/bulk", json!({ "ids": ids, "updates": updates })).await;
    assert_eq!(answer, json!({ "updatedCount": 2 }));
    for log in app.get("/logs").await["logs"].as_array().unwrap() {
        assert_eq!((&log["date"], &log["topics"]), (&json!("2026-12-05T10:00:00.000Z"), &json!([physics])));
    }
    assert_eq!(app.get("/exercises").await[0]["lastDate"], "2026-12-05T10:00:00.000Z", "the tries follow their log");

    // One wrong ID or no change stops the whole request.
    let missing = json!({ "ids": [other, "nothing"], "updates": { "addTopics": [study.binomial] } });
    assert_eq!(app.fails("PATCH", "/logs/bulk", missing).await, (404, "stem.logNotFound".into()));
    assert_eq!(app.get(&format!("/logs/{other}")).await["topics"], json!([physics]));
    for body in [json!({ "ids": [other], "updates": {} }), json!({ "ids": [], "updates": { "addTopics": [physics] } })] {
        assert_eq!(app.fails("PATCH", "/logs/bulk", body).await.0, 400);
    }
    assert_eq!(app.fails("DELETE", "/logs/bulk", json!({ "ids": [other, "nothing"] })).await.0, 404);

    assert_eq!(app.call("DELETE", "/logs/bulk", json!({ "ids": ids })).await, json!({ "deletedCount": 2 }));
    assert_eq!((app.get("/logs").await["total"].clone(), app.get("/exercises").await), (json!(0), json!([])));
}
