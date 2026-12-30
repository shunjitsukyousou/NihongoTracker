//! Logs with an unknown date. Their saved date is only the moment of the save, so nothing reads it as
//! the day of the activity.
use axum::Router;
use chrono::{Duration, Utc};
use serde_json::{json, Value};

use crate::common::{add, get, new_server};

fn novel(id: &str, chars: i64, minutes: i64) -> Value {
    let media = json!({ "contentId": id, "characters": 500_000, "title": { "contentTitleNative": id } });
    json!({ "type": "vn", "mediaId": id, "chars": chars, "time": minutes, "mediaData": media })
}

async fn read_yesterday(app: &Router) -> String {
    let mut log = novel("now", 100_000, 300);
    let date = (Utc::now() - Duration::days(1)).to_rfc3339();
    log["date"] = json!(date);
    add(app, log).await["date"].as_str().unwrap().to_string()
}

async fn read_long_ago(app: &Router, id: &str) {
    let mut log = novel(id, 200_000, 3000);
    log["unknownDate"] = json!(true);
    add(app, log).await;
}

#[tokio::test]
async fn an_unknown_date_is_not_recent() {
    let app = new_server();
    let yesterday = read_yesterday(&app).await;
    let before = get(&app, "/users/learner/immersionlist/stats").await;
    assert_eq!(before["readingSpeed"]["charsPerHour"], 20_000);

    read_long_ago(&app, "old").await;
    read_long_ago(&app, "now").await;
    assert_eq!(get(&app, "/users/learner/immersionlist/stats").await, before, "the speed and the pace of the last days");

    let list = get(&app, "/users/learner/immersionlist").await;
    let title = |id: &str| list["vn"].as_array().unwrap().iter().find(|title| title["contentId"] == id).unwrap().clone();
    assert_eq!((&title("now")["firstLogDate"], &title("now")["lastLogDate"]), (&json!(yesterday), &json!(yesterday)));
    assert_eq!((title("old").get("firstLogDate"), &title("old")["logCount"]), (None, &json!(1)));

    let current = get(&app, "/users/learner/current-media").await;
    let ids: Vec<&Value> = current.as_array().unwrap().iter().map(|title| &title["mediaId"]).collect();
    assert_eq!(ids, ["now"]);
    let recent = get(&app, "/users/learner/recentlogs?limit=5").await;
    let ids: Vec<&Value> = recent.as_array().unwrap().iter().map(|log| &log["mediaId"]).collect();
    assert_eq!(ids, ["now", "old"], "a title without a known date comes last");
    assert_eq!(recent[0]["unknownDate"], false);
}

#[tokio::test]
async fn an_unknown_date_is_in_no_period_of_the_search() {
    let app = new_server();
    read_yesterday(&app).await;
    read_long_ago(&app, "old").await;
    let day = |days: i64| (Utc::now() - Duration::days(days)).format("%Y-%m-%d").to_string();
    let found = get(&app, &format!("/users/learner/logs?start={}&end={}", day(5), day(-1))).await;
    assert_eq!(found.as_array().unwrap().len(), 1);
    assert_eq!(get(&app, "/users/learner/logs").await.as_array().unwrap().len(), 2);
}

#[tokio::test]
async fn the_list_can_leave_out_the_unknown_dates() {
    let app = new_server();
    read_yesterday(&app).await;
    read_long_ago(&app, "old").await;
    read_long_ago(&app, "older").await;
    let found = get(&app, "/users/learner/logs?limit=1&onlyDated=true").await;
    assert_eq!((found.as_array().unwrap().len(), &found[0]["mediaId"]), (1, &json!("now")));
}

#[tokio::test]
async fn an_unknown_date_is_in_no_wrapped() {
    let app = new_server();
    let yesterday = read_yesterday(&app).await;
    let year = &yesterday[..4];
    let summary = |report: &Value| {
        ["totals", "daysActive", "mostActiveDay", "monthsActive", "minutes", "xp", "previous", "lastMedia"].map(|field| report[field].clone())
    };
    let read = async || {
        let languages = get(&app, &format!("/users/learner/wrapped?year={year}")).await;
        let both = get(&app, &format!("/study/wrapped?year={year}")).await;
        (languages, both)
    };
    let before = read().await;
    read_long_ago(&app, "old").await;
    let after = read().await;
    assert_eq!((summary(&before.0), summary(&before.1)), (summary(&after.0), summary(&after.1)));
    let level = |report: &Value| report["level"]["start"].as_i64().unwrap();
    assert!(level(&after.0) > level(&before.0) && level(&after.1) > level(&before.1), "the XP counts before all periods");
}
