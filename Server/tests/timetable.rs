//! The plan for the days of a week, and what each day had.
use crate::common::{add, call, get, new_server, server};
use axum::Router;
use chrono::{Days, Utc};
use nihongotracker::store::Store;
use nihongotracker::user::{change, ensure_owner};
use serde_json::{json, Value};

const EACH_DAY: [u8; 7] = [0, 1, 2, 3, 4, 5, 6];

async fn save(app: &Router, items: Value) -> (u16, Value) {
    call(app, "PUT", "/study/timetable", json!({ "items": items })).await
}

/// The planned and the done minutes of today, in the order of the plan.
async fn today(app: &Router) -> Vec<(i64, f64, bool)> {
    let today = Utc::now().date_naive();
    let week = get(app, &format!("/study/timetable?from={today}")).await;
    let items = week["days"][0]["items"].as_array().unwrap();
    items.iter().map(|item| (item["minutes"].as_i64().unwrap(), item["done"].as_f64().unwrap(), item["isKept"] == true)).collect()
}

fn vn(id: &str, time: i64) -> Value {
    json!({ "type": "vn", "mediaId": id, "time": time, "mediaData": { "contentTitleNative": id } })
}

#[tokio::test]
async fn counts_each_minute_for_one_item() {
    let app = new_server();
    let items = json!([
        { "days": EACH_DAY, "minutes": 60, "language": "ja" },
        { "days": EACH_DAY, "minutes": 30, "type": "vn", "mediaId": "v1" },
        { "days": EACH_DAY, "minutes": 20, "type": "audio" },
        { "days": EACH_DAY, "minutes": 10, "language": "zh" },
    ]);
    assert_eq!(save(&app, items).await.0, 204);
    assert_eq!(today(&app).await, [(60, 0.0, false), (30, 0.0, false), (20, 0.0, false), (10, 0.0, false)]);

    // 30 of the 50 minutes are for the title, and the rest is for the language.
    add(&app, vn("v1", 50)).await;
    add(&app, json!({ "type": "audio", "time": 25, "description": "radio", "language": "zh" })).await;
    add(&app, json!({ "type": "audio", "time": 5, "description": "old", "unknownDate": true })).await;
    assert_eq!(today(&app).await, [(60, 20.0, false), (30, 30.0, true), (20, 20.0, true), (10, 5.0, false)]);

    // All items are done, so the title gets the time above the plan.
    add(&app, vn("v1", 100)).await;
    assert_eq!(today(&app).await[..2], [(60, 60.0, true), (30, 90.0, true)]);
    let week = get(&app, &format!("/study/timetable?from={}", Utc::now().date_naive())).await;
    assert_eq!(week["days"][0]["items"][1]["media"]["title"]["contentTitleNative"], "v1");
    assert_eq!(week["days"].as_array().unwrap().len(), 7);
}

#[cfg(feature = "stem")]
#[tokio::test]
async fn counts_stem_by_topic() {
    let app = new_server();
    let topics = get(&app, "/stem/topics").await;
    let id = |name: &str| topics.as_array().unwrap().iter().find(|topic| topic["name"] == name).unwrap()["_id"].clone();
    let items = json!([
        { "days": EACH_DAY, "minutes": 30, "stem": true },
        { "days": EACH_DAY, "minutes": 30, "stem": true, "topic": id("Math") },
        { "days": EACH_DAY, "minutes": 30 },
    ]);
    assert_eq!(save(&app, items).await.0, 204);
    call(&app, "POST", "/stem/logs", json!({ "topics": [id("Algebra")], "minutes": 40 })).await;
    assert_eq!(today(&app).await, [(30, 10.0, false), (30, 30.0, true), (30, 0.0, false)]);
    let wrong = json!([{ "days": [1], "minutes": 30, "stem": true, "topic": "nothing" }]);
    assert_eq!(save(&app, wrong).await.1["code"], "timetable.invalid");
}

#[tokio::test]
async fn a_change_keeps_the_plan_of_the_days_before() {
    let mut store = Store::in_memory().unwrap();
    ensure_owner(&mut store, None).unwrap();
    let now = Utc::now().date_naive();
    let old = json!([{ "from": (now - Days::new(20)).to_string(), "items": [{ "id": "a", "days": EACH_DAY, "minutes": 15 }] }]);
    let old = change(&store, |user| user["settings"]["timetable"] = old);
    store.apply(vec![old]).unwrap();
    let app = server(store);
    for minutes in [30, 40] {
        assert_eq!(save(&app, json!([{ "id": "a", "days": EACH_DAY, "minutes": minutes }])).await.0, 204);
    }
    let week = get(&app, &format!("/study/timetable?from={}", now - Days::new(1))).await;
    let planned: Vec<&Value> = week["days"].as_array().unwrap().iter().map(|day| &day["items"][0]["minutes"]).collect();
    assert_eq!(planned, [15, 40, 40, 40, 40, 40, 40]);
    assert_eq!(week["plan"][0]["minutes"], 40);
    let plans = get(&app, "/users/me").await["settings"]["timetable"].as_array().unwrap().len();
    assert_eq!(plans, 2, "a day has one plan");

    save(&app, json!([])).await;
    let week = get(&app, &format!("/study/timetable?from={}", now - Days::new(1))).await;
    let counts: Vec<usize> = week["days"].as_array().unwrap().iter().map(|day| day["items"].as_array().unwrap().len()).collect();
    assert_eq!(counts, [1, 0, 0, 0, 0, 0, 0]);
}

#[tokio::test]
async fn rejects_wrong_items() {
    let app = new_server();
    for wrong in [
        json!({ "days": [], "minutes": 30 }),
        json!({ "days": [7], "minutes": 30 }),
        json!({ "days": [1], "minutes": 0 }),
        json!({ "days": [1], "minutes": 1441 }),
        json!({ "days": [1], "minutes": 30, "type": "duel" }),
        json!({ "days": [1], "minutes": 30, "language": 5 }),
    ] {
        assert_eq!(save(&app, json!([wrong])).await.0, 400, "{wrong}");
    }
    assert_eq!(call(&app, "GET", "/study/timetable?from=soon", Value::Null).await.0, 400);
}
