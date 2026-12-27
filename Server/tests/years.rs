//! The table with one row for each year.
use chrono::{Datelike, Utc};
use serde_json::json;

use crate::common::{add, call, get, new_server};

const PATH: &str = "/users/learner/years";

#[tokio::test]
async fn gives_a_row_for_each_year() {
    let app = new_server();
    assert_eq!(get(&app, PATH).await["years"], json!([]));
    let log = |kind: &str, date: &str, time: i64, chars: i64| json!({ "type": kind, "time": time, "chars": chars, "date": format!("{date}T12:00:00.000Z"), "description": "x" });
    // The streak over New Year ends with the year.
    for (date, time, chars) in [("2023-12-30", 60, 6000), ("2023-12-31", 30, 0), ("2024-01-01", 60, 12000)] {
        add(&app, log("reading", date, time, chars)).await;
    }
    add(&app, log("audio", "2024-01-03", 45, 0)).await;
    let mut old = log("reading", "2022-05-05", 20, 1000);
    old["unknownDate"] = json!(true);
    add(&app, old).await;

    let report = get(&app, PATH).await;
    let row = |year: i32, minutes: i64, chars: i64, speed: i64, streak: i64| json!({ "year": year, "minutes": minutes, "chars": chars, "speed": speed, "finished": 0, "longestStreak": streak });
    assert_eq!(report["years"], json!([row(2024, 105, 12000, 12000, 1), row(2023, 90, 6000, 6000, 2)]));
    assert_eq!(report["firstDay"], "2023-12-30", "a log without a date has no first day");
    assert_eq!(report["undated"], json!({ "minutes": 20, "chars": 1000, "speed": 3000, "finished": 0 }));
}

#[tokio::test]
async fn counts_each_finished_pass_in_its_language() {
    let app = new_server();
    let title = |id: &str, language: &str| json!({ "type": "vn", "time": 60, "date": "2024-02-01T12:00:00.000Z", "mediaId": id, "language": language, "mediaData": { "contentTitleNative": id } });
    add(&app, title("v1", "ja")).await;
    add(&app, title("v2", "zh")).await;
    let finish = |id: &str| call(&app, "POST", "/users/media/status", json!({ "mediaId": id, "type": "vn", "completed": true }));
    finish("v1").await;
    call(&app, "POST", "/users/media/vn/v1/repeat", json!({})).await;
    finish("v1").await;
    finish("v2").await;

    let rows = |report: serde_json::Value| -> Vec<(i64, i64)> {
        report["years"].as_array().unwrap().iter().map(|row| (row["year"].as_i64().unwrap(), row["finished"].as_i64().unwrap())).collect()
    };
    let this_year = i64::from(Utc::now().year());
    assert_eq!(rows(get(&app, PATH).await), [(this_year, 3), (2024, 0)]);
    assert_eq!(rows(get(&app, &format!("{PATH}?language=zh")).await), [(this_year, 1), (2024, 0)]);
}
