use chrono::{DateTime, Days, Utc};
use crate::common::{add, app_with, call, get};
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use serde_json::json;

fn day_after(days: u64) -> String {
    (Utc::now().date_naive() + Days::new(days)).to_string()
}

#[tokio::test]
async fn follows_a_plan_to_finish_a_title() {
    let app = router(app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory()), None);
    let media = json!({ "contentTitleNative": "猫", "episodes": 12, "episodeDuration": 24 });
    add(&app, json!({ "type": "anime", "episodes": 3, "mediaId": "7", "mediaData": media })).await;

    let check = get(&app, "/goals/forecasts/target-availability?mediaId=7&mediaType=anime").await;
    assert_eq!(check["target"], json!({ "metric": "episodes", "total": 12 }));
    let offline = get(&app, "/goals/forecasts/target-availability?mediaId=99&mediaType=anime").await;
    assert_eq!(offline["hasReliableTarget"], false);

    let body = json!({ "mediaId": "7", "mediaType": "anime", "targetDate": day_after(10) });
    let (status, preview) = call(&app, "POST", "/goals/forecasts/preview", body.clone()).await;
    assert_eq!((status, &preview["remaining"], &preview["estimatedMinutes"]), (200, &json!(9), &json!(216)));
    let (status, plan) = call(&app, "POST", "/goals/forecasts", body.clone()).await;
    assert_eq!(status, 201, "{plan}");
    assert_eq!((&plan["startingProgress"], &plan["targetSource"], &plan["mediaTitle"]), (&json!(3), &json!("media"), &json!("猫")));
    assert_eq!(plan["progress"]["status"], "on_track");
    assert_eq!(call(&app, "POST", "/goals/forecasts", body).await.1["code"], "forecast.alreadyExists");

    add(&app, json!({ "type": "anime", "episodes": 2, "mediaId": "7" })).await;
    let list = get(&app, "/goals/forecasts").await;
    assert_eq!(list["canManage"], true);
    let progress = &list["forecasts"][0]["progress"];
    assert_eq!((&progress["remaining"], &progress["remainingDays"]), (&json!(7), &json!(11)));
    assert_eq!(progress["requiredPerDay"], 1);

    let path = format!("/goals/forecasts/{}", plan["_id"].as_str().unwrap());
    let past = call(&app, "PATCH", &path, json!({ "targetDate": day_after(0) })).await;
    assert_eq!((past.0, &past.1["code"]), (400, &json!("forecast.invalidDate")));
    let edit = json!({ "targetDate": day_after(5), "metric": "episodes", "targetTotal": 24 });
    let (_, edited) = call(&app, "PATCH", &path, edit).await;
    assert_eq!((&edited["targetSource"], &edited["startingProgress"], &edited["episodeDuration"]), (&json!("manual"), &json!(5), &json!(24)));

    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 200);
    assert_eq!(get(&app, "/goals/forecasts").await["forecasts"], json!([]));
    assert_eq!(call(&app, "DELETE", &path, json!({})).await.1["code"], "forecast.notFound");
}

#[tokio::test]
async fn marks_the_cover_of_a_plan() {
    let app = router(app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory()), None);
    for (id, is_adult) in [("7", true), ("8", false)] {
        let media = json!({ "contentTitleNative": "猫", "episodes": 12, "isAdult": is_adult });
        add(&app, json!({ "type": "anime", "episodes": 3, "mediaId": id, "mediaData": media })).await;
        let body = json!({ "mediaId": id, "mediaType": "anime", "targetDate": day_after(10) });
        let (status, plan) = call(&app, "POST", "/goals/forecasts", body).await;
        assert_eq!((status, &plan["isAdult"]), (201, &json!(is_adult)), "{plan}");
        let row = get(&app, &format!("/users/learner/gantt?titles=anime:{id}")).await;
        assert_eq!(row[0]["isAdult"], is_adult, "the timeline");
    }
}

#[tokio::test]
async fn refuses_titles_without_a_total() {
    let app = router(app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory()), None);
    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "8", "mediaData": { "contentTitleNative": "犬" } })).await;
    let body = json!({ "mediaId": "8", "mediaType": "anime", "targetDate": day_after(3) });
    let (status, error) = call(&app, "POST", "/goals/forecasts", body.clone()).await;
    assert_eq!((status, &error["code"]), (422, &json!("forecast.mediaNotMeasurable")));

    let mut manual = body.clone();
    manual["targetTotal"] = json!(10);
    manual["metric"] = json!("pages?");
    assert_eq!(call(&app, "POST", "/goals/forecasts", manual.clone()).await.1["code"], "forecast.invalidManualTarget");
    manual["metric"] = json!("episodes");
    let (status, plan) = call(&app, "POST", "/goals/forecasts", manual).await;
    assert_eq!((status, &plan["targetSource"], &plan["progress"]["estimatedMinutes"]), (201, &json!("manual"), &json!(null)));
}

#[tokio::test]
async fn sends_each_digest_once() {
    let app = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
    let server = router(app.clone(), None);
    let date = |text: &str| text.parse::<DateTime<Utc>>().unwrap();
    for (day, time) in [("2026-11-30T12:00:00Z", 60), ("2026-12-08T12:00:00Z", 90), ("2026-12-09T12:00:00Z", 60)] {
        add(&server, json!({ "type": "audio", "time": time, "date": day })).await;
    }
    let monday = date("2026-12-14T10:00:00Z");
    assert_eq!(app.send_digests(monday).unwrap(), 0, "the digests are off");

    call(&server, "PUT", "/insights/digest", json!({ "weekly": true, "monthly": true })).await;
    assert_eq!(app.send_digests(date("2026-12-14T08:00:00Z")).unwrap(), 0, "before 09:00");
    // The week of 7 December has 150 minutes, and the week before has 60. November has 60 minutes.
    assert_eq!(app.send_digests(monday).unwrap(), 2);
    assert_eq!(app.send_digests(monday).unwrap(), 0, "each period sends once");
    call(&server, "PUT", "/insights/digest", json!({ "monthly": false })).await;
    call(&server, "PUT", "/insights/digest", json!({ "monthly": true })).await;
    assert_eq!(app.send_digests(monday).unwrap(), 0, "a toggle does not send again");

    let summary = get(&server, "/notifications/summary").await;
    assert_eq!(summary["totalCount"], 2);
    let found = get(&server, "/notifications/list").await;
    let items = &found["items"];
    let weekly = items.as_array().unwrap().iter().find(|item| item["labelKey"] == "insights.weeklyTitle").unwrap();
    assert_eq!(weekly["label"], "Your week: 2.5 h of immersion and 337 XP");
    assert_eq!((&weekly["bodyKey"], &weekly["meta"]["change"]), (&json!("insights.trendUp"), &json!("150")));
    assert_eq!(weekly["link"], "/user/learner/stats?tab=insights");
    let monthly = items.as_array().unwrap().iter().find(|item| item["labelKey"] == "insights.monthlyTitle").unwrap();
    assert_eq!(monthly["link"], "/user/learner/wrapped?year=2026&month=11", "the recap of the month");
    assert_eq!((&weekly["meta"]["count"], &monthly["meta"]["count"]), (&json!("0"), &json!("1")), "the first log unlocks one");

    assert_eq!(call(&server, "PATCH", "/notifications/read", json!({})).await.0, 204);
    assert_eq!(get(&server, "/notifications/summary").await, json!({ "totalCount": 0 }));
    let list = get(&server, "/notifications/list?page=1&limit=1").await;
    assert_eq!((&list["total"], &list["hasMore"], &list["items"][0]["isRead"]), (&json!(2), &json!(true), &json!(true)));
    let id = list["items"][0]["id"].as_str().unwrap();
    assert_eq!(call(&server, "DELETE", &format!("/notifications/{id}"), json!({})).await.0, 204);
    assert_eq!(get(&server, "/notifications/list").await["total"], 1);

    // A digest notification ends after 60 days.
    app.send_digests(date("2027-03-01T10:00:00Z")).unwrap();
    let left = get(&server, "/notifications/list").await;
    assert!(left["items"].as_array().unwrap().iter().all(|item| item["meta"]["entityId"] != "weekly:2026-12-07"));
}
