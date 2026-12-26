//! The problem of an exercise: its text and its photos.
mod common;

use std::collections::BTreeSet;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

use axum::body::Body;
use axum::http::Request;
use common::{id, names, Computer};
use http_body_util::BodyExt;
use nihongotracker_stem::{router, Stem, Store};
use serde_json::{json, Value};
use tower::ServiceExt;

/// A computer whose host keeps files. It gives each one a number.
fn with_files() -> (Computer, Arc<AtomicUsize>) {
    let files = Arc::new(AtomicUsize::new(0));
    let count = files.clone();
    let save = move |_: &[u8]| Ok(format!("/files/{}.jpg", count.fetch_add(1, Ordering::SeqCst) + 1));
    let stem = Stem::new(Store::in_memory().unwrap()).with_pictures(save);
    (Computer { app: router(stem.clone()), stem }, files)
}

async fn upload(app: &Computer, exercise: &str, kind: &str, key: Option<&str>, bytes: usize) -> (u16, Value) {
    let path = format!("/exercises/{exercise}/photos?kind={kind}");
    let mut request = Request::builder().method("POST").uri(path).header("content-type", "image/jpeg");
    if let Some(key) = key {
        request = request.header("idempotency-key", key);
    }
    let response = app.app.clone().oneshot(request.body(Body::from(vec![1; bytes])).unwrap()).await.unwrap();
    let status = response.status().as_u16();
    (status, serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap())
}

async fn add(app: &Computer, exercise: &str, kind: &str) {
    let (status, answer) = upload(app, exercise, kind, None, 10).await;
    assert_eq!(status, 201, "{answer}");
}

struct Book {
    id: String,
    topic: String,
}

impl Book {
    async fn new(app: &Computer) -> Self {
        let topic = app.topic("Math/Algebra").await;
        Self { id: app.add_book(&[&topic]).await, topic }
    }

    fn row(&self, number: i64) -> Value {
        json!({ "where": { "number": number }, "topics": [self.topic], "difficulty": 2, "result": "wrong" })
    }

    async fn log(&self, app: &Computer, rows: Vec<Value>) -> Value {
        app.call("POST", "/logs", json!({ "resourceId": self.id, "exercises": rows })).await
    }
}

fn exercise_of(log: &Value, row: usize) -> String {
    log["exercises"][row]["exerciseId"].as_str().unwrap().into()
}

/// The text and the addresses of the photos that the exercise with a number shows.
async fn problem(app: &Computer, number: i64) -> Option<(String, Vec<String>)> {
    let list = app.get("/exercises").await;
    let exercise = list.as_array().unwrap().iter().find(|exercise| exercise["where"]["number"] == number)?;
    Some((exercise["problem"].as_str().unwrap().into(), names(&exercise["photos"], "url")))
}

fn shows(text: &str, photos: &[&str]) -> Option<(String, Vec<String>)> {
    Some((text.into(), photos.iter().map(|url| url.to_string()).collect()))
}

#[tokio::test]
async fn an_exercise_keeps_its_problem() {
    let (app, files) = with_files();
    let book = Book::new(&app).await;
    let mut row = book.row(1);
    row["problem"] = json!("  Solve x² = 2.\nGive both roots. ");
    let log = book.log(&app, vec![row]).await;
    let exercise = exercise_of(&log, 0);
    assert_eq!(log["exercises"][0]["problem"], "Solve x² = 2.\nGive both roots.");
    assert_eq!(log["exercises"][0]["photos"], json!([]), "a text alone is enough");

    let (status, answer) = upload(&app, &exercise, "problem", Some("one"), 10).await;
    assert_eq!((status, &answer["photos"][0]["kind"], &answer["photos"][0]["url"]), (201, &json!("problem"), &json!("/files/1.jpg")));
    let (_, again) = upload(&app, &exercise, "problem", Some("one"), 10).await;
    assert_eq!((&again["photos"], files.load(Ordering::SeqCst)), (&answer["photos"], 1), "a repeated upload adds nothing");
    add(&app, &exercise, "work").await;
    let review = app.get("/reviews?days=30").await;
    assert_eq!(names(&app.get("/logs").await["logs"][0]["exercises"][0]["photos"], "kind"), ["problem", "work"]);
    assert!(review.is_object());
    assert_eq!(app.stem.pictures(), BTreeSet::from(["/files/1.jpg".into(), "/files/2.jpg".into()]));

    app.call("DELETE", &format!("/photos/{}", id(&answer["photos"][0])), json!({})).await;
    assert_eq!(problem(&app, 1).await, shows("Solve x² = 2.\nGive both roots.", &["/files/2.jpg"]));
    app.call("PATCH", &format!("/exercises/{exercise}"), json!({ "problem": "" })).await;
    assert_eq!(problem(&app, 1).await, shows("", &["/files/2.jpg"]));
}

#[tokio::test]
async fn checks_a_photo() {
    let (app, files) = with_files();
    let book = Book::new(&app).await;
    let exercise = exercise_of(&book.log(&app, vec![book.row(1)]).await, 0);
    let code = |(status, answer): (u16, Value)| (status, answer["code"].as_str().unwrap_or_default().to_string());
    assert_eq!(code(upload(&app, "none", "problem", None, 10).await), (404, "stem.exerciseNotFound".into()));
    assert_eq!(code(upload(&app, &exercise, "answer", None, 10).await), (400, "common.validationError".into()));
    assert_eq!(code(upload(&app, &exercise, "problem", None, 8 * 1024 * 1024 + 1).await), (413, "stem.photoTooLarge".into()));
    assert_eq!(files.load(Ordering::SeqCst), 0, "the host gets no file that nothing needs");
    for _ in 0..12 {
        add(&app, &exercise, "problem").await;
    }
    assert_eq!(code(upload(&app, &exercise, "problem", None, 10).await), (400, "stem.tooManyPhotos".into()));
    assert_eq!(app.fails("DELETE", "/photos/none", json!({})).await, (404, "stem.photoNotFound".into()));
    let long = json!({ "problem": "x".repeat(10_001) });
    assert_eq!(app.fails("PATCH", &format!("/exercises/{exercise}"), long).await.1, "stem.textTooLong");
}

#[tokio::test]
async fn a_restored_log_shows_the_problem_again() {
    let (app, _) = with_files();
    let book = Book::new(&app).await;
    let log = book.log(&app, vec![book.row(1)]).await;
    app.call("PATCH", &format!("/exercises/{}", exercise_of(&log, 0)), json!({ "problem": "2 + 2" })).await;
    add(&app, &exercise_of(&log, 0), "problem").await;
    let before = problem(&app, 1).await;
    app.call("DELETE", &format!("/logs/{}", id(&log)), json!({})).await;
    assert_eq!((problem(&app, 1).await, app.stem.pictures().len()), (None, 1), "the file must stay");
    app.call("POST", "/logs/deleted/restore", json!({ "ids": [id(&log)] })).await;
    assert_eq!(problem(&app, 1).await, before);

    // The same number of the same book is the same problem, also in a new log.
    app.call("DELETE", &format!("/logs/{}", id(&log)), json!({})).await;
    book.log(&app, vec![book.row(1)]).await;
    assert_eq!(problem(&app, 1).await, before);
}

#[tokio::test]
async fn a_deleted_exercise_takes_its_problem_with_it() {
    let (app, _) = with_files();
    let book = Book::new(&app).await;
    for number in [1, 2] {
        let mut row = book.row(number);
        row["problem"] = json!("2 + 2");
        let exercise = exercise_of(&book.log(&app, vec![row]).await, 0);
        add(&app, &exercise, "problem").await;
        // An exercise goes with its last try too.
        let last = id(&app.get(&format!("/exercises/{exercise}")).await["attempts"][0]);
        let path = if number == 1 { format!("/exercises/{exercise}") } else { format!("/attempts/{last}") };
        app.call("DELETE", &path, json!({})).await;
        assert!(app.stem.pictures().is_empty());
        book.log(&app, vec![book.row(number)]).await;
        assert_eq!(problem(&app, number).await, shows("", &[]), "the number starts again");
    }
}

#[tokio::test]
async fn a_moved_exercise_takes_its_problem_along() {
    let (app, _) = with_files();
    let book = Book::new(&app).await;
    let log = book.log(&app, vec![book.row(1), book.row(2)]).await;
    for (row, text) in [(0, "first"), (1, "second")] {
        let exercise = exercise_of(&log, row);
        app.call("PATCH", &format!("/exercises/{exercise}"), json!({ "problem": text })).await;
        add(&app, &exercise, "problem").await;
    }
    let to = |number: i64, join: bool| json!({ "where": { "resourceId": book.id, "number": number }, "join": join });
    app.call("PATCH", &format!("/exercises/{}", exercise_of(&log, 0)), to(7, false)).await;
    assert_eq!(problem(&app, 7).await, shows("first", &["/files/1.jpg"]));
    book.log(&app, vec![book.row(1)]).await;
    assert_eq!(problem(&app, 1).await, shows("", &[]), "the old number is another problem");

    let seven = app.get("/exercises").await.as_array().unwrap().iter().find(|exercise| exercise["where"]["number"] == 7).map(id).unwrap();
    app.call("PATCH", &format!("/exercises/{seven}"), to(2, true)).await;
    assert_eq!(problem(&app, 2).await, shows("second\n\nfirst", &["/files/1.jpg", "/files/2.jpg"]), "a join loses nothing");
}

#[tokio::test]
async fn a_new_number_in_the_log_takes_the_problem_along() {
    let (app, _) = with_files();
    let book = Book::new(&app).await;
    let log = book.log(&app, vec![book.row(1)]).await;
    let exercise = exercise_of(&log, 0);
    app.call("PATCH", &format!("/exercises/{exercise}"), json!({ "problem": "text" })).await;
    add(&app, &exercise, "problem").await;
    let rows = |number: i64| {
        json!({ "exercises": [{ "attemptId": log["exercises"][0]["attemptId"], "where": { "number": number }, "result": "wrong" }] })
    };
    let path = format!("/logs/{}", id(&log));
    app.call("PATCH", &path, rows(3)).await;
    assert_eq!((problem(&app, 1).await, problem(&app, 3).await), (None, shows("text", &["/files/1.jpg"])));
    book.log(&app, vec![book.row(1)]).await;
    assert_eq!(problem(&app, 1).await, shows("", &[]));

    // Number 3 has another try now, so its photo is of number 3.
    book.log(&app, vec![book.row(3)]).await;
    app.call("PATCH", &path, rows(4)).await;
    assert_eq!(problem(&app, 3).await, shows("text", &["/files/1.jpg"]));
    assert_eq!(problem(&app, 4).await.unwrap().1, Vec::<String>::new());
}

#[tokio::test]
async fn numbers_that_shift_keep_their_problems_apart() {
    let (app, _) = with_files();
    let book = Book::new(&app).await;
    let mut rows = vec![book.row(1), book.row(2)];
    rows[0]["problem"] = json!("first");
    rows[1]["problem"] = json!("second");
    let log = book.log(&app, rows).await;
    for row in [0, 1] {
        add(&app, &exercise_of(&log, row), "problem").await;
    }
    let row = |index: usize, number: i64| json!({ "attemptId": log["exercises"][index]["attemptId"], "where": { "number": number }, "result": "wrong" });
    app.call("PATCH", &format!("/logs/{}", id(&log)), json!({ "exercises": [row(0, 2), row(1, 3)] })).await;
    assert_eq!(problem(&app, 2).await, shows("first", &["/files/1.jpg"]));
    assert_eq!(problem(&app, 3).await, shows("second", &["/files/2.jpg"]));
}

#[tokio::test]
async fn a_backup_brings_the_problem_of_a_deleted_exercise_back() {
    let (app, _) = with_files();
    let book = Book::new(&app).await;
    let log = book.log(&app, vec![book.row(1), book.row(2)]).await;
    for row in [0, 1] {
        app.call("PATCH", &format!("/exercises/{}", exercise_of(&log, row)), json!({ "problem": "old" })).await;
        add(&app, &exercise_of(&log, row), "problem").await;
    }
    let file = std::env::temp_dir().join(format!("stem-photos-{}.db", app.stem.store().device()));
    app.stem.store().copy_to(&file).unwrap();
    let backup = Store::open(&file).unwrap();
    app.call("DELETE", &format!("/exercises/{}", exercise_of(&log, 0)), json!({})).await;
    app.call("PATCH", &format!("/exercises/{}", exercise_of(&log, 1)), json!({ "problem": "new" })).await;
    app.call("DELETE", &format!("/photos/{}", id(&app.get(&format!("/exercises/{}", exercise_of(&log, 1))).await["photos"][0])), json!({})).await;
    app.stem.bring_back(&backup, &BTreeSet::from([id(&log)])).unwrap();
    assert_eq!(problem(&app, 1).await, shows("old", &["/files/1.jpg"]));
    assert_eq!(problem(&app, 2).await, shows("new", &[]), "an exercise of the app keeps the problem that it has");
    drop(backup);
    std::fs::remove_file(&file).unwrap();
}

#[tokio::test]
async fn a_host_without_files_refuses_photos() {
    let stem = Stem::new(Store::in_memory().unwrap());
    let app = Computer { app: router(stem.clone()), stem };
    let book = Book::new(&app).await;
    let exercise = exercise_of(&book.log(&app, vec![book.row(1)]).await, 0);
    assert_eq!(upload(&app, &exercise, "problem", None, 10).await.0, 500);
    assert_eq!(problem(&app, 1).await, shows("", &[]));
}
