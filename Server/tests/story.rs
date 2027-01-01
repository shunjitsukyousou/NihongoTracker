//! The big moments of the languages.
use crate::common::{add, call, get, new_server};
use axum::Router;
use serde_json::{json, Value};

async fn moments(app: &Router, language: &str) -> Vec<Value> {
    get(app, &format!("/users/learner/story{language}")).await["moments"].as_array().unwrap().clone()
}

fn of_kind<'a>(moments: &'a [Value], kind: &str) -> Vec<&'a Value> {
    moments.iter().filter(|moment| moment["kind"] == kind).collect()
}

async fn finish(app: &Router, kind: &str, id: &str, date: &str) {
    let body = json!({ "type": kind, "mediaId": id, "status": "completed", "completedAt": format!("{date}T12:00:00.000Z") });
    assert_eq!(call(app, "POST", "/users/media/status", body).await.0, 200);
}

#[tokio::test]
async fn puts_the_moments_in_order() {
    let app = new_server();
    assert!(moments(&app, "").await.is_empty());
    let vn = |id: &str, date: &str| {
        json!({ "type": "vn", "time": 600, "chars": 90000, "mediaId": id, "mediaData": { "contentTitleNative": id }, "date": format!("{date}T12:00:00.000Z") })
    };
    add(&app, vn("v2", "2024-05-01")).await;
    add(&app, vn("v1", "2024-03-01")).await;
    let podcast = add(&app, json!({ "type": "audio", "time": 60, "description": "Podcast", "date": "2024-02-01T12:00:00.000Z" })).await;
    finish(&app, "vn", "v2", "2024-05-02").await;
    finish(&app, "vn", "v1", "2024-04-02").await;

    let found = moments(&app, "").await;
    let days: Vec<&str> = found.iter().map(|moment| moment["day"].as_str().unwrap()).collect();
    assert!(days.is_sorted(), "{days:?}");
    assert_eq!((&found[0]["kind"], &found[0]["day"], &found[0]["description"]), (&json!("firstLog"), &json!("2024-02-01"), &json!("Podcast")));
    let finished = of_kind(&found, "firstFinished");
    assert_eq!(finished.len(), 1, "only the first one of a type");
    assert_eq!((&finished[0]["media"]["mediaId"], &finished[0]["day"]), (&json!("v1"), &json!("2024-04-02")));
    let levels = of_kind(&found, "level");
    assert_eq!(levels.len(), 1, "only round levels count");
    assert_eq!((&levels[0]["level"], &levels[0]["day"]), (&json!(5), &json!("2024-05-01")));

    // A changed log moves the moments.
    let path = format!("/logs/{}", podcast["_id"].as_str().unwrap());
    assert_eq!(call(&app, "PATCH", &path, json!({ "date": "2024-06-01T12:00:00.000Z" })).await.0, 200);
    let moved = moments(&app, "").await;
    assert_eq!((&moved[0]["kind"], &moved[0]["day"], &moved[0]["media"]["mediaId"]), (&json!("firstLog"), &json!("2024-03-01"), &json!("v1")));

    // The logs of another language have moments of their own.
    assert!(moments(&app, "?language=zh").await.is_empty());
    assert_eq!(moments(&app, "?language=ja").await, moved);
}

#[tokio::test]
async fn leaves_out_logs_without_a_date() {
    let app = new_server();
    let media = json!({ "contentTitleNative": "猫", "episodes": 12, "episodeDuration": 24 });
    add(&app, json!({ "type": "anime", "episodes": 12, "mediaId": "7", "mediaData": media, "unknownDate": true })).await;
    assert!(moments(&app, "").await.is_empty());

    // Their XP and their time count, so the first log with a date passes the steps.
    add(&app, json!({ "type": "audio", "time": 5600, "unknownDate": true })).await;
    add(&app, json!({ "type": "audio", "time": 600, "date": "2024-02-01T12:00:00.000Z" })).await;
    let found = moments(&app, "").await;
    assert!(of_kind(&found, "firstFinished").is_empty());
    assert!(of_kind(&found, "level").is_empty(), "the logs without a date reached level 10 already");
    assert_eq!(of_kind(&found, "total"), [&json!({ "kind": "total", "total": "hours", "amount": 100, "day": "2024-02-01" })]);
}

#[tokio::test]
async fn shows_round_totals_and_streaks() {
    let app = new_server();
    let start: chrono::NaiveDate = "2024-01-01".parse().unwrap();
    for day in 0..31 {
        let date = format!("{}T12:00:00.000Z", start + chrono::Duration::days(day));
        let media = json!({ "contentTitleNative": "猫" });
        let log = json!({ "type": "vn", "time": 240, "chars": 40000, "mediaId": "v1", "mediaData": media, "date": date });
        add(&app, log).await;
    }
    for number in 1..=10 {
        let id = format!("v{number}");
        finish(&app, "vn", &id, &format!("2024-02-{number:02}")).await;
    }
    let found = moments(&app, "").await;
    let totals: Vec<(&str, i64, &str)> = of_kind(&found, "total")
        .into_iter()
        .map(|moment| (moment["total"].as_str().unwrap(), moment["amount"].as_i64().unwrap(), moment["day"].as_str().unwrap()))
        .collect();
    let expected = [
        ("hours", 100, "2024-01-25"), ("chars", 1_000_000, "2024-01-25"), ("title", 100, "2024-01-25"),
        ("streak", 30, "2024-01-30"), ("finished", 10, "2024-02-10"),
    ];
    assert_eq!(totals, expected);
    assert_eq!(of_kind(&found, "total")[1]["language"], "ja");
    assert_eq!(of_kind(&found, "total")[2]["media"]["mediaId"], "v1");
    let levels: Vec<i64> = of_kind(&found, "level").iter().map(|moment| moment["level"].as_i64().unwrap()).collect();
    assert!(levels.len() >= 2 && levels.iter().all(|level| *level == 5 || level % 10 == 0), "{levels:?}");
}

#[tokio::test]
async fn keeps_the_moments_of_the_owner() {
    let app = new_server();
    let post = |body: Value| call(&app, "POST", "/story-moments", body);
    assert_eq!(post(json!({ "text": " ", "day": "2024-01-01" })).await.1["code"], "storyMoment.textRequired");
    assert_eq!(post(json!({ "text": "あ".repeat(501), "day": "2024-01-01" })).await.1["code"], "storyMoment.tooLong");
    for day in [json!(null), json!("2024-02-30"), json!("2999-01-01")] {
        assert_eq!(post(json!({ "text": "N1", "day": day })).await.1["code"], "storyMoment.dayInvalid");
    }
    assert_eq!(post(json!({ "text": "N1", "day": "2024-01-01", "type": "nothing", "mediaId": "1" })).await.0, 400);

    let media = json!({ "contentTitleNative": "猫" });
    add(&app, json!({ "type": "vn", "time": 60, "mediaId": "v1", "mediaData": media, "date": "2024-02-01T12:00:00.000Z" })).await;
    let (status, saved) = post(json!({ "text": " Passed N1 ", "day": "2024-01-20", "language": "ja", "type": "vn", "mediaId": "v1" })).await;
    assert_eq!(status, 201, "{saved}");
    let found = moments(&app, "?language=ja").await;
    assert_eq!((&found[0]["kind"], &found[0]["text"], &found[0]["day"]), (&json!("own"), &json!("Passed N1"), &json!("2024-01-20")));
    assert_eq!(found[0]["media"]["mediaId"], "v1");
    assert!(moments(&app, "?language=zh").await.is_empty());

    let path = format!("/story-moments/{}", saved["_id"].as_str().unwrap());
    assert_eq!(call(&app, "PATCH", &path, json!({ "day": "2024-03-01", "language": null, "mediaId": null })).await.0, 200);
    let found = moments(&app, "?language=zh").await;
    assert_eq!((found.len(), &found[0]["text"], &found[0]["media"]), (1, &json!("Passed N1"), &json!(null)));
    assert_eq!(moments(&app, "").await.last().unwrap()["kind"], "own", "the new day moves it");

    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 204);
    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 404);
    assert!(of_kind(&moments(&app, "").await, "own").is_empty());
}

#[tokio::test]
async fn sums_each_year() {
    let app = new_server();
    let log = |date: &str, chars: i64| json!({ "type": "reading", "description": "a", "time": 600, "chars": chars, "date": format!("{date}T12:00:00.000Z") });
    add(&app, log("2023-03-01", 1000)).await;
    add(&app, log("2023-03-02", 1000)).await;
    add(&app, log("2024-12-31", 500)).await;
    finish(&app, "vn", "v1", "2024-05-01").await;
    let moment = json!({ "text": "Bought a grammar book", "day": "2021-05-01" });
    assert_eq!(call(&app, "POST", "/story-moments", moment).await.0, 201);

    let years = get(&app, "/users/learner/story").await["years"].clone();
    let of_year = |index: usize| &years[index];
    assert_eq!(years.as_array().unwrap().iter().map(|year| year["year"].as_i64().unwrap()).collect::<Vec<_>>(), [2021, 2023, 2024]);
    assert_eq!((&of_year(0)["chars"], &of_year(0)["level"]), (&json!(0), &json!({ "start": 1, "end": 1 })));
    assert_eq!((&of_year(1)["months"][2], &of_year(1)["chars"], &of_year(1)["finished"]), (&json!(1200), &json!(2000), &json!(0)));
    assert_eq!((&of_year(2)["months"][11], &of_year(2)["finished"]), (&json!(600), &json!(1)));
    assert_eq!(of_year(1)["level"]["end"], of_year(2)["level"]["start"], "a year starts with the level of the last one");
    assert_eq!(of_year(2)["level"]["end"], get(&app, "/levels").await["languages"]["level"]);
}

#[tokio::test]
async fn shows_the_firsts_of_each_year() {
    let app = new_server();
    for (id, day) in [("v1", "2023-12-30"), ("v2", "2023-12-31"), ("v3", "2024-02-01"), ("v4", "2024-03-01")] {
        let media = json!({ "contentTitleNative": id });
        add(&app, json!({ "type": "vn", "time": 10, "mediaId": id, "mediaData": media, "date": format!("{day}T12:00:00.000Z") })).await;
        finish(&app, "vn", id, day).await;
    }
    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "7", "mediaData": { "contentTitleNative": "7" }, "date": "2024-04-01T12:00:00.000Z" })).await;
    finish(&app, "anime", "7", "2024-04-02").await;

    let found = moments(&app, "").await;
    let firsts = |kind: &str| -> Vec<(Value, Value)> {
        of_kind(&found, kind).iter().map(|moment| (moment["year"].clone(), moment["media"]["mediaId"].clone())).collect()
    };
    assert_eq!(firsts("firstLog"), [(json!(null), json!("v1")), (json!(2024), json!("v3"))]);
    // The first anime of all shows once, also in its year.
    let expected = [(json!(null), json!("v1")), (json!(2024), json!("v3")), (json!(null), json!("7"))];
    assert_eq!(firsts("firstFinished"), expected);
}
