//! Statistics through their route.
mod common;

use chrono::{Duration, SecondsFormat, Utc};
use common::{computer, id, Computer};
use serde_json::{json, Value};

fn ago(days: i64) -> String {
    (Utc::now() - Duration::days(days)).to_rfc3339_opts(SecondsFormat::Millis, true)
}

fn day(days_ago: i64) -> String {
    (Utc::now() - Duration::days(days_ago)).date_naive().to_string()
}

struct Study {
    app: Computer,
    book: String,
    first: String,
    math: String,
    physics: String,
    algebra: String,
}

/// 60 days ago one hour of physics. Two days ago a log with four exercises and pages, today a
/// review of 6 minutes and a log on two subjects.
async fn study() -> Study {
    let app = computer();
    let (math, algebra) = (app.topic("Math").await, app.topic("Math/Algebra").await);
    let (physics, dynamics) = (app.topic("Physics").await, app.topic("Physics/Dynamics").await);
    let book = app.add_book(&[&algebra]).await;
    let first = app.add_section(&book, "1").await;
    app.add_section(&book, "2").await;
    app.call("POST", "/logs", json!({ "topics": [dynamics], "minutes": 60, "date": ago(60) })).await;
    let row = |number: i64, result: &str| json!({
        "where": { "sectionId": first, "number": number }, "topics": [algebra], "difficulty": 3, "result": result,
    });
    let rows = [row(1, "right"), row(2, "wrong"), row(3, "wrong"), row(4, "right")];
    let log = json!({
        "resourceId": book, "sections": [first], "doneSections": [first], "minutes": 40, "date": ago(2),
        "pages": { "from": 11, "to": 20 }, "exercises": rows,
    });
    app.call("POST", "/logs", log).await;
    let list = app.get(&format!("/exercises?section={first}")).await;
    let review = json!({ "result": "wrong", "seconds": 360 });
    app.call("POST", &format!("/exercises/{}/attempts", id(&list[1])), review).await;
    app.call("POST", "/logs", json!({ "topics": [algebra, physics], "minutes": 30 })).await;
    Study { app, book, first, math, physics, algebra }
}

fn of<'a>(list: &'a Value, id: &str) -> &'a Value {
    list.as_array().unwrap().iter().find(|item| item["_id"] == id).unwrap_or(&Value::Null)
}

#[tokio::test]
async fn adds_up_the_study_of_a_period() {
    let Study { app, book, first, math, physics, algebra } = study().await;
    let all = app.get("/stats").await;
    assert_eq!(all["totals"], json!({
        "minutes": 136, "logs": 3, "exercises": 4, "right": 2, "exercisesPerHour": 6, "reviews": 1, "reviewsRight": 0, "xp": 12,
    }));

    let recent = app.get(&format!("/stats?from={}&to={}", day(2), day(0))).await;
    assert_eq!((&recent["totals"]["minutes"], &recent["totals"]["logs"]), (&json!(76), &json!(2)));
    let days = recent["days"].as_array().unwrap();
    assert_eq!(days.len(), 2, "only days with study");
    assert_eq!((&days[0]["day"], &days[0]["exercises"], &days[0]["right"]), (&json!(day(2)), &json!(4), &json!(2)));
    assert_eq!((&days[0]["subjectXp"], &days[1]["subjectXp"]), (&json!({ math.clone(): 12.0 }), &json!({})), "a wrong try gives no XP");
    assert_eq!(days[1]["subjects"], json!({ math.clone(): 21.0, physics.clone(): 15.0 }), "the parts add up to the day");
    assert_eq!((&days[1]["minutes"], &days[1]["reviews"], &days[1]["reviewsRight"]), (&json!(36), &json!(1), &json!(0)));

    // Time does not split between topics, so both have the full log.
    assert_eq!((&of(&recent["topics"], &algebra)["minutes"], &of(&recent["topics"], &physics)["minutes"]), (&json!(76), &json!(30)));
    assert_eq!((&of(&recent["topics"], &math)["xp"], &of(&recent["topics"], &algebra)["reviews"]), (&json!(12), &json!(1)));

    let resource = of(&recent["resources"], &book);
    assert_eq!((&resource["minutes"], &resource["pages"], &resource["pagesPerHour"]), (&json!(46), &json!(10), &json!(15)));
    assert_eq!((&resource["sectionsDone"], &resource["sections"]), (&json!(1), &json!(2)));
    assert_eq!((&of(&recent["weakSections"], &first)["right"], &recent["hardest"][0]["wrong"]), (&json!(2), &json!(2)));
    assert_eq!(recent["hardest"][0]["exercise"]["where"]["number"], 2);

    // Two wrong exercises come back, and no filter or period hides a neglected topic.
    let due: i64 = recent["due"].as_array().unwrap().iter().map(|day| day["count"].as_i64().unwrap()).sum();
    assert_eq!((due, recent["due"].as_array().unwrap().len(), &recent["due"][0]["count"]), (2, 30, &json!(1)));
    let dynamics = app.topic("Physics/Dynamics").await;
    assert_eq!(recent["neglected"], json!([{ "_id": dynamics, "lastDay": day(60) }]));
}

#[tokio::test]
async fn filters_by_topic_resource_and_kind() {
    let Study { app, book, physics, .. } = study().await;
    let minutes = |answer: &Value| answer["totals"]["minutes"].clone();
    assert_eq!(minutes(&app.get(&format!("/stats?topic={physics}")).await), 90);
    assert_eq!(minutes(&app.get(&format!("/stats?resource={book}")).await), 46);
    assert_eq!(minutes(&app.get("/stats?kind=textbook").await), 46);
    assert_eq!(minutes(&app.get("/stats?kind=video").await), 0);
    assert_eq!(app.get(&format!("/stats?topic={physics}")).await["due"][0]["count"], 0);
    assert_eq!(app.fails("GET", "/stats?from=soon", json!({})).await.0, 400);
}

#[tokio::test]
async fn gives_the_days_to_the_host() {
    let Study { app, math, physics, .. } = study().await;
    let days = app.stem.days(Box::new(|date| date.date_naive()));
    assert_eq!(days.len(), 3);
    let today = days.values().last().unwrap();
    assert_eq!((today.minutes, today.review_minutes, today.reviews, today.reviews_right), (36.0, 6.0, 1, 0));
    assert_eq!((today.tries, today.tries_right), (1, 0), "a review is a try too");
    let before = days.values().nth(1).unwrap();
    assert_eq!((before.tries, before.tries_right, before.pages), (4, 2, 10));
    assert_eq!(today.subjects, [math, physics].into());
}

#[tokio::test]
async fn has_the_right_answers_and_the_speed_of_each_month() {
    let Study { app, .. } = study().await;
    let months = app.get("/insights").await;
    let months = months.as_array().unwrap();
    assert_eq!(months.len(), 12);
    assert_eq!(months[11]["month"], day(0)[..7]);
    // The study of two days ago can be in the month before.
    let of = |days_ago: i64| months.iter().find(|month| month["month"] == day(days_ago)[..7]).unwrap();
    let log = of(2);
    assert_eq!((&log["exercises"], &log["right"], &log["exercisesPerHour"]), (&json!(4), &json!(2), &json!(6)));
    assert_eq!((&of(0)["reviews"], &of(0)["reviewsRight"]), (&json!(1), &json!(0)));
    assert_eq!((&of(60)["exercises"], &of(60)["exercisesPerHour"]), (&json!(0), &Value::Null), "a log without exercises has no speed");
}

#[tokio::test]
async fn counts_why_the_wrong_tries_went_wrong() {
    let app = computer();
    let algebra = app.topic("Math/Algebra").await;
    let book = app.add_book(&[&algebra]).await;
    let row = |number: i64, result: &str, cause: Value| json!({
        "where": { "number": number }, "topics": [algebra], "difficulty": 3, "result": result, "seconds": 120, "cause": cause,
    });
    let rows = [
        row(1, "wrong", json!("misread")), row(2, "wrong", json!("concept")), row(3, "wrong", json!("concept")),
        row(4, "wrong", Value::Null), row(5, "right", json!("concept")),
    ];
    let log = app.call("POST", "/logs", json!({ "resourceId": book, "minutes": 10, "exercises": rows })).await;
    assert_eq!(log["exercises"][4]["cause"], Value::Null, "a right try has no cause");
    let causes = app.get("/stats").await["causes"].clone();
    assert_eq!(causes, json!([
        { "cause": "concept", "wrong": 2, "minutes": 4 },
        { "cause": "misread", "wrong": 1, "minutes": 2 },
        { "cause": null, "wrong": 1, "minutes": 2 },
    ]));

    let first = log["exercises"][0]["attemptId"].as_str().unwrap();
    let path = format!("/attempts/{first}");
    let after = app.call("PATCH", &path, json!({ "seconds": 60 })).await;
    assert_eq!(after["attempts"][0]["cause"], "misread", "a missing field stays");
    app.call("PATCH", &path, json!({ "result": "right" })).await;
    let after = app.call("PATCH", &path, json!({ "result": "wrong" })).await;
    assert_eq!(after["attempts"][0]["cause"], Value::Null, "a change to right removes it");
    assert_eq!(app.fails("PATCH", &path, json!({ "cause": "other" })).await.0, 400);

    // A change of the log that does not name the cause keeps it.
    let ids: Vec<Value> = log["exercises"].as_array().unwrap().iter().map(|row| json!({ "attemptId": row["attemptId"] })).collect();
    let saved = app.call("PATCH", &format!("/logs/{}", id(&log)), json!({ "exercises": ids })).await;
    assert_eq!(saved["exercises"][1]["cause"], "concept");
}

#[tokio::test]
async fn counts_the_tries_in_each_hour() {
    let app = computer();
    let algebra = app.topic("Math/Algebra").await;
    let book = app.add_book(&[&algebra]).await;
    let section = app.add_section(&book, "1").await;
    let rows = |first: i64, results: &[&str]| -> Vec<Value> {
        let row = |(index, result): (usize, &&str)| json!({
            "where": { "sectionId": section, "number": first + index as i64 }, "topics": [algebra], "difficulty": 3, "result": result,
        });
        results.iter().enumerate().map(row).collect()
    };
    let log = |fields: Value, exercises: Vec<Value>| {
        let mut log = json!({ "resourceId": book, "sections": [section], "minutes": 60, "exercises": exercises });
        log.as_object_mut().unwrap().extend(fields.as_object().unwrap().clone());
        app.call("POST", "/logs", log)
    };
    // The tries of a timed log follow each other: two in the first hour, and two in the second one.
    let timed = json!({ "date": "2026-03-01T11:05:00Z", "startedAt": "2026-03-01T09:00:00Z", "endedAt": "2026-03-01T11:00:00Z" });
    log(timed, rows(1, &["right", "right", "wrong", "right"])).await;
    log(json!({ "date": "2026-03-02T20:15:00Z" }), rows(5, &["wrong"])).await;
    // These logs have a day and no time.
    log(json!({ "date": "2026-03-03T12:00:00Z", "dayOnly": true }), rows(6, &["right"])).await;
    log(json!({ "date": "2026-03-04T12:00:00Z" }), rows(7, &["right"])).await;
    let list = app.get(&format!("/exercises?section={section}")).await;
    let again = json!({ "result": "right", "date": "2026-03-05T20:40:00Z" });
    app.call("POST", &format!("/exercises/{}/attempts", id(&list[4])), again).await;

    let hours = app.get("/stats/hours").await;
    let row = |hour: usize| (0..4).map(|field| hours[hour][["exercises", "right", "reviews", "reviewsRight"][field]].as_i64().unwrap()).collect::<Vec<_>>();
    assert_eq!(hours.as_array().unwrap().len(), 24);
    assert_eq!([row(9), row(10), row(12), row(20)], [[2, 2, 0, 0], [2, 1, 0, 0], [0, 0, 0, 0], [1, 0, 1, 1]]);
    let recent = app.get("/stats/hours?from=2026-03-02").await;
    assert_eq!((&recent[9]["exercises"], &recent[20]["exercises"]), (&json!(0), &json!(1)));
    let other = app.get(&format!("/stats/hours?topic={}", app.topic("Physics").await)).await;
    assert_eq!(other[20]["exercises"], 0);
}
