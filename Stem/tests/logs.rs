//! Logs, exercises, and attempts through their routes.
mod common;

use common::{computer, id, names, Computer};
use serde_json::{json, Value};

/// A book with one section, and the topic of its exercises.
struct Book {
    book: String,
    section: String,
    topic: String,
}

async fn book(app: &Computer) -> Book {
    let topic = app.topic("Math/Combinatorics").await;
    let book = app.add_book(&[]).await;
    let section = app.add_section(&book, "5.1 Binomial coefficients").await;
    Book { book, section, topic }
}

impl Book {
    fn row(&self, number: i64, result: &str) -> Value {
        json!({
            "where": { "sectionId": self.section, "number": number },
            "topics": [self.topic], "difficulty": 3, "result": result,
        })
    }

    async fn log(&self, app: &Computer, date: &str, rows: Vec<Value>) -> Value {
        let log = json!({ "resourceId": self.book, "sections": [self.section], "date": date, "exercises": rows });
        app.call("POST", "/logs", log).await
    }
}

#[tokio::test]
async fn a_log_needs_study_and_a_topic() {
    let app = computer();
    let algebra = app.topic("Math/Algebra").await;
    assert_eq!(app.fails("POST", "/logs", json!({ "topics": [algebra] })).await.1, "stem.logEmpty");
    assert_eq!(app.fails("POST", "/logs", json!({ "minutes": 20 })).await.1, "stem.logTopicRequired");
    assert_eq!(app.fails("POST", "/logs", json!({ "minutes": 2000, "topics": [algebra] })).await.1, "stem.invalidMinutes");
    let both = json!({ "minutes": 5, "topics": [algebra], "pages": { "from": 1, "to": 2 }, "pageCount": 2 });
    assert_eq!(app.fails("POST", "/logs", both).await.1, "stem.invalidPages");

    let log = json!({ "minutes": 12.5, "topics": [algebra], "pages": { "from": 153, "to": 161 }, "note": "Theory", "units": 1 });
    let log = app.call("POST", "/logs", log).await;
    assert_eq!((&log["minutes"], &log["resourceId"], &log["exercises"]), (&json!(12.5), &json!(null), &json!([])));
    let path = format!("/logs/{}", id(&log));
    let changed = app.call("PATCH", &path, json!({ "pages": null, "pageCount": 9 })).await;
    assert_eq!((&changed["pages"], &changed["pageCount"], &changed["note"]), (&json!(null), &json!(9), &json!("Theory")));
    assert_eq!(app.fails("PATCH", &path, json!({ "minutes": null })).await.1, "stem.logEmpty");
    app.call("DELETE", &path, json!({})).await;
    assert_eq!(app.fails("GET", &path, json!({})).await, (404, "stem.logNotFound".into()));
}

#[tokio::test]
async fn a_log_takes_the_topics_of_its_section_and_resource() {
    let app = computer();
    let (combinatorics, dynamics) = (app.topic("Math/Combinatorics").await, app.topic("Physics/Dynamics").await);
    let book = app.add_book(&[&combinatorics]).await;
    let (chapter, section) = (app.add_section(&book, "5").await, app.add_section(&book, "5.1").await);
    app.call("PATCH", &format!("/sections/{chapter}"), json!({ "topics": [dynamics] })).await;
    app.call("PATCH", &format!("/sections/{section}"), json!({ "parent": chapter })).await;
    let log = app.call("POST", "/logs", json!({ "resourceId": book, "sections": [section], "minutes": 5 })).await;
    assert_eq!(log["topics"], json!([]));
    assert_eq!(log["allTopics"].as_array().unwrap().len(), 4, "two fields and two subjects");
}

#[tokio::test]
async fn the_same_number_is_the_same_exercise() {
    let app = computer();
    let book = book(&app).await;
    let first = book.log(&app, "2026-12-01T10:00:00Z", vec![book.row(14, "wrong"), book.row(15, "right")]).await;
    // A redo needs no rating and no topic, and it keeps the ones of the first try.
    let redo = json!({ "where": { "sectionId": book.section, "number": 14 }, "result": "right", "seconds": 90 });
    let second = book.log(&app, "2026-12-03T10:00:00Z", vec![redo]).await;
    let row = &second["exercises"][0];
    assert_eq!(row["exerciseId"], first["exercises"][0]["exerciseId"]);
    assert_eq!((&row["source"], &row["difficulty"], &row["topics"]), (&json!("redo"), &json!(3), &json!([book.topic])));

    let list = app.get(&format!("/exercises?resource={}&section={}", book.book, book.section)).await;
    assert_eq!(list.as_array().unwrap().len(), 2, "14 is one exercise");
    let fourteen = &list[0];
    assert_eq!((&fourteen["tries"], &fourteen["firstResult"], &fourteen["lastResult"]), (&json!(2), &json!("wrong"), &json!("right")));
    assert_eq!(fourteen["lastDate"], "2026-12-03T10:00:00.000Z");

    // The same number of another section or of the whole book is another exercise.
    let whole = json!({ "resourceId": book.book, "exercises": [{ "where": { "number": 14 }, "topics": [book.topic], "difficulty": 1, "result": "right" }] });
    let whole = app.call("POST", "/logs", whole).await;
    assert_eq!(whole["exercises"][0]["source"], "first");
    assert_eq!(app.get(&format!("/exercises?resource={}&section=none", book.book)).await.as_array().unwrap().len(), 1);

    // An older log that comes later has the first try.
    book.log(&app, "2026-11-01T10:00:00Z", vec![book.row(14, "right")]).await;
    let exercise = app.get(&format!("/exercises/{}", id(fourteen))).await;
    assert_eq!(names(&exercise["attempts"], "source"), ["first", "redo", "redo"]);
    assert_eq!(names(&exercise["attempts"], "result"), ["right", "wrong", "right"]);
}

#[tokio::test]
async fn two_tries_in_one_log_keep_their_order() {
    let app = computer();
    let book = book(&app).await;
    let log = book.log(&app, "2026-12-01T10:00:00Z", vec![book.row(1, "wrong"), book.row(2, "right"), book.row(1, "right")]).await;
    assert_eq!(names(&log["exercises"], "source"), ["first", "first", "redo"]);
    assert_eq!(names(&log["exercises"], "result"), ["wrong", "right", "right"]);
    assert_eq!(app.get("/exercises").await.as_array().unwrap().len(), 2);
}

#[tokio::test]
async fn checks_each_exercise() {
    let app = computer();
    let book = book(&app).await;
    let fails = |change: Value, resource: Value| {
        let mut row = book.row(1, "right");
        for (key, value) in change.as_object().unwrap() {
            row[key] = value.clone();
        }
        let log = json!({ "resourceId": resource, "minutes": 5, "topics": [book.topic], "exercises": [row] });
        let app = &app;
        async move { app.fails("POST", "/logs", log).await.1 }
    };
    let own = json!(book.book);
    assert_eq!(fails(json!({ "difficulty": null }), own.clone()).await, "stem.difficultyRequired");
    assert_eq!(fails(json!({ "topics": [] }), own.clone()).await, "stem.exerciseTopicRequired");
    assert_eq!(fails(json!({ "result": null }), own.clone()).await, "stem.resultRequired");
    assert_eq!(fails(json!({ "where": null }), own.clone()).await, "stem.exerciseNumberRequired");
    assert_eq!(fails(json!({ "where": { "number": 0 } }), own.clone()).await, "common.validationError");
    assert_eq!(fails(json!({ "where": { "number": 3 } }), json!(null)).await, "stem.numberNeedsResource");
    assert_eq!(fails(json!({ "where": null, "result": "wrong" }), json!(null)).await, "stem.exerciseTextRequired");
    assert_eq!(fails(json!({ "where": null, "unsure": true }), json!(null)).await, "stem.exerciseTextRequired");
    assert_eq!(app.get("/logs").await["total"], 0, "a refused log saves nothing");
    assert_eq!(app.get("/exercises").await, json!([]));

    // A right exercise without a resource needs no text.
    let row = json!({ "topics": [book.topic], "difficulty": 2, "result": "right" });
    let text = json!({ "where": { "text": "Fuvest 2024, question 4" }, "topics": [book.topic], "difficulty": 5, "result": "wrong", "note": "sign" });
    let log = app.call("POST", "/logs", json!({ "topics": [book.topic], "exercises": [row, text] })).await;
    assert_eq!(log["exercises"][1]["where"]["text"], "Fuvest 2024, question 4");
    // A later try names the exercise by its ID, because a text is no number.
    let redo = json!({ "exerciseId": log["exercises"][1]["exerciseId"], "result": "right" });
    let again = app.call("POST", "/logs", json!({ "topics": [book.topic], "exercises": [redo] })).await;
    assert_eq!((&again["exercises"][0]["source"], &again["exercises"][0]["note"]), (&json!("redo"), &json!("sign")));
}

#[tokio::test]
async fn changes_the_rows_of_a_log() {
    let app = computer();
    let book = book(&app).await;
    let log = book.log(&app, "2026-12-01T10:00:00Z", vec![book.row(1, "right"), book.row(2, "right"), book.row(3, "right")]).await;
    let path = format!("/logs/{}", id(&log));
    let rows = &log["exercises"];
    let changes = json!({ "exercises": [
        { "attemptId": rows[0]["attemptId"], "result": "wrong", "note": "forgot the square" },
        // A wrong number: the row moves with its other fields.
        { "attemptId": rows[2]["attemptId"], "where": { "sectionId": book.section, "number": 4 } },
        book.row(5, "right"),
    ] });
    let changed = app.call("PATCH", &path, changes).await;
    let numbers: Vec<i64> = changed["exercises"].as_array().unwrap().iter().map(|row| row["where"]["number"].as_i64().unwrap()).collect();
    assert_eq!(numbers, [1, 4, 5]);
    assert_eq!(names(&changed["exercises"], "result"), ["wrong", "right", "right"]);
    assert_eq!((&changed["exercises"][0]["note"], &changed["exercises"][1]["difficulty"]), (&json!("forgot the square"), &json!(3)));
    assert_eq!(app.get("/exercises").await.as_array().unwrap().len(), 3, "2 and 3 have no attempts, so they are gone");

    // The attempts follow the date of the log. A change without rows keeps them.
    let changed = app.call("PATCH", &path, json!({ "date": "2026-11-20T08:00:00Z", "minutes": 40 })).await;
    assert_eq!(changed["exercises"].as_array().unwrap().len(), 3);
    assert_eq!(app.get("/exercises").await[0]["lastDate"], "2026-11-20T08:00:00.000Z");
    let foreign = json!({ "exercises": [{ "attemptId": "nope", "result": "right" }] });
    assert_eq!(app.fails("PATCH", &path, foreign).await, (404, "stem.attemptNotFound".into()));

    // A number whose attempts are gone starts again.
    let fresh = json!({ "resourceId": book.book, "exercises": [{ "where": { "sectionId": book.section, "number": 2 }, "result": "right" }] });
    assert_eq!(app.fails("POST", "/logs", fresh).await.1, "stem.exerciseTopicRequired");
}

#[tokio::test]
async fn a_deleted_log_keeps_the_other_attempts() {
    let app = computer();
    let book = book(&app).await;
    let first = book.log(&app, "2026-12-01T10:00:00Z", vec![book.row(1, "wrong"), book.row(2, "right")]).await;
    let exercise = first["exercises"][0]["exerciseId"].as_str().unwrap().to_string();
    app.call("POST", &format!("/exercises/{exercise}/attempts"), json!({ "result": "right", "seconds": 60 })).await;
    app.call("DELETE", &format!("/logs/{}", id(&first)), json!({})).await;
    let list = app.get("/exercises").await;
    assert_eq!(names(&list, "_id"), [exercise.as_str()], "only the exercise with a review stays");
    assert_eq!((&list[0]["tries"], &list[0]["note"]), (&json!(1), &json!("")));
}

#[tokio::test]
async fn adds_changes_and_undoes_attempts() {
    let app = computer();
    let book = book(&app).await;
    let log = book.log(&app, "2026-12-01T10:00:00Z", vec![book.row(1, "wrong")]).await;
    let path = format!("/exercises/{}", log["exercises"][0]["exerciseId"].as_str().unwrap());
    let review = json!({ "result": "right", "seconds": 200 });
    for _ in 0..2 {
        // The browser sends the same answer again when it got no response.
        let (status, exercise) = app.send("POST", &format!("{path}/attempts"), Some("review-1"), review.clone()).await;
        assert_eq!(status, 201);
        assert_eq!(names(&exercise["attempts"], "source"), ["first", "review"]);
    }
    let exercise = app.get(&path).await;
    let attempt = format!("/attempts/{}", id(&exercise["attempts"][1]));
    let changed = app.call("PATCH", &attempt, json!({ "result": "wrong" })).await;
    assert_eq!((&changed["attempts"][1]["result"], &changed["attempts"][1]["seconds"]), (&json!("wrong"), &json!(200)));
    app.call("DELETE", &attempt, json!({})).await;
    assert_eq!(app.get(&path).await["tries"], 1);
    assert_eq!(app.fails("DELETE", &attempt, json!({})).await, (404, "stem.attemptNotFound".into()));
    app.call("DELETE", &path, json!({})).await;
    assert_eq!(app.fails("GET", &path, json!({})).await, (404, "stem.exerciseNotFound".into()));
}

#[tokio::test]
async fn moves_an_exercise_to_another_number() {
    let app = computer();
    let book = book(&app).await;
    let log = book.log(&app, "2026-12-01T10:00:00Z", vec![book.row(1, "wrong"), book.row(2, "right")]).await;
    let exercise = |row: usize| log["exercises"][row]["exerciseId"].as_str().unwrap().to_string();
    let place = |number: i64| json!({ "sectionId": book.section, "number": number });
    let path = format!("/exercises/{}", exercise(0));
    assert_eq!(app.fails("PATCH", &path, json!({ "where": place(2) })).await, (409, "stem.exerciseExists".into()));
    let moved = app.call("PATCH", &path, json!({ "where": place(9), "retired": true, "difficulty": 5 })).await;
    assert_eq!((&moved["where"]["number"], &moved["retired"], &moved["difficulty"]), (&json!(9), &json!(true), &json!(5)));
    assert_eq!(app.fails("GET", &path, json!({})).await.0, 404);
    let joined = app.call("PATCH", &format!("/exercises/{}", id(&moved)), json!({ "where": place(2), "join": true })).await;
    assert_eq!((&joined["_id"], &joined["tries"]), (&json!(exercise(1)), &json!(2)));
}

#[tokio::test]
async fn keeps_the_ratio_of_subjects() {
    let app = computer();
    let book = book(&app).await;
    let (math, physics) = (app.topic("Math").await, app.topic("Physics").await);
    let dynamics = app.topic("Physics/Dynamics").await;
    let mut row = book.row(1, "right");
    row["shares"] = json!({ &math: 100 });
    row["topics"] = json!([book.topic, dynamics]);
    let log = json!({ "resourceId": book.book, "exercises": [row.clone()] });
    assert_eq!(app.fails("POST", "/logs", log).await.1, "stem.invalidShares", "each subject needs a part");
    row["shares"] = json!({ &physics: 70, &math: 30 });
    let log = book.log(&app, "2026-12-01T10:00:00Z", vec![row]).await;
    assert_eq!(log["exercises"][0]["shares"], json!({ &math: 30.0, &physics: 70.0 }));
    let path = format!("/exercises/{}", log["exercises"][0]["exerciseId"].as_str().unwrap());
    let changed = app.call("PATCH", &path, json!({ "topics": [dynamics] })).await;
    assert_eq!(changed["shares"], json!(null), "one subject has no ratio");
}

#[tokio::test]
async fn a_repeated_save_gives_the_same_log() {
    let app = computer();
    let book = book(&app).await;
    let body = json!({ "resourceId": book.book, "exercises": [book.row(1, "right"), book.row(2, "wrong")] });
    let (_, first) = app.send("POST", "/logs", Some("op-1"), body.clone()).await;
    let (status, second) = app.send("POST", "/logs", Some("op-1"), body.clone()).await;
    assert_eq!((status, &first["_id"], &first["exercises"]), (201, &second["_id"], &second["exercises"]));
    assert_eq!(app.get("/logs").await["total"], 1);
    assert_eq!(app.send("POST", "/logs", Some("a b"), body).await.0, 400);
}

#[tokio::test]
async fn filters_and_pages_the_logs() {
    let app = computer();
    let book = book(&app).await;
    for day in 1..=5 {
        book.log(&app, &format!("2026-12-0{day}T10:00:00Z"), vec![book.row(day, "right")]).await;
    }
    let page = app.get("/logs?limit=2&page=2").await;
    assert_eq!(page["total"], 5);
    assert_eq!(names(&page["logs"], "date"), ["2026-12-03T10:00:00.000Z", "2026-12-02T10:00:00.000Z"]);
    assert_eq!(app.get("/logs?from=2026-12-02T10:00:00Z&to=2026-12-04T10:00:00Z").await["total"], 2);
    let math = app.topic("Math").await;
    assert_eq!(app.get(&format!("/logs?topic={math}&section={}", book.section)).await["total"], 5, "the exercises give the topic");
    assert_eq!(app.fails("GET", "/logs?from=yesterday", json!({})).await.0, 400);
}

#[tokio::test]
async fn refuses_a_body_that_is_not_an_object() {
    let app = computer();
    assert_eq!(app.fails("POST", "/logs", json!([1])).await, (400, "common.validationError".into()));
}

#[tokio::test]
async fn a_log_keeps_the_moments_of_its_study() {
    let app = computer();
    let algebra = app.topic("Math/Algebra").await;
    let (date, started, ended) = ("2026-03-01T12:30:00.000Z", "2026-03-01T11:00:00.000Z", "2026-03-01T12:20:00.000Z");
    let log = json!({ "topics": [algebra], "minutes": 60, "date": date, "startedAt": started, "endedAt": ended });
    let log = app.call("POST", "/logs", log).await;
    let moments = |log: &Value| (log["startedAt"].clone(), log["endedAt"].clone(), log["dayOnly"].clone());
    assert_eq!(moments(&log), (json!(started), json!(ended), json!(false)));
    let path = format!("/logs/{}", id(&log));
    let changed = app.call("PATCH", &path, json!({ "note": "Theory", "date": date, "minutes": 50 })).await;
    assert_eq!(moments(&changed), moments(&log), "the same date keeps the moments");
    let moved = app.call("PATCH", &path, json!({ "date": "2026-02-20T12:00:00.000Z", "dayOnly": true })).await;
    assert_eq!(moments(&moved), (json!(null), json!(null), json!(true)));

    let wrong = json!({ "topics": [algebra], "minutes": 5, "startedAt": ended, "endedAt": started });
    let saved = app.call("POST", "/logs", wrong).await;
    assert_eq!(moments(&saved), (json!(null), json!(null), json!(false)), "a clock that went back does not stop the save");
    let ids = json!({ "ids": [id(&saved)], "updates": { "date": "2026-02-20T12:00:00.000Z", "dayOnly": true } });
    app.call("PATCH", "/logs/bulk", ids).await;
    assert_eq!(app.get(&format!("/logs/{}", id(&saved))).await["dayOnly"], true);
}
