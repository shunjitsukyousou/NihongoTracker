//! One title in two languages: each language has its own status, passes, and progress.
use crate::common::{add, call, get, new_server, server};
use axum::Router;
use chrono::{Datelike, Days, Utc};
use nihongotracker::store::{Change, Kind, Store};
use serde_json::{json, Value};

const REPEAT: &str = "/users/media/anime/7/repeat";

async fn watch(app: &Router, language: &str, episodes: i64) -> Value {
    let media = json!({ "contentTitleNative": "猫", "episodes": 12, "episodeDuration": 24 });
    let log = json!({ "type": "anime", "episodes": episodes, "mediaId": "7", "mediaData": media, "language": language });
    add(app, log).await
}

async fn entry(app: &Router) -> Value {
    get(app, "/users/learner/immersionlist").await["anime"][0].clone()
}

async fn page(app: &Router) -> Value {
    get(app, "/media/anime/7?username=learner").await
}

/// The status and the pass of each language, such as "ja completed 1".
fn tracks(title: &Value) -> Vec<String> {
    let text = |track: &Value| {
        let field = |name: &str| track[name].as_str().unwrap_or("none").to_string();
        format!("{} {} {}", field("language"), field("mediaStatus"), track["pass"])
    };
    title["tracks"].as_array().into_iter().flatten().map(text).collect()
}

fn path(log: &Value) -> String {
    format!("/logs/{}", log["_id"].as_str().unwrap())
}

#[tokio::test]
async fn starts_a_watch_for_each_language() {
    let app = new_server();
    watch(&app, "ja", 12).await;
    let first = entry(&app).await;
    assert_eq!((&first["trackLanguage"], first.get("tracks")), (&json!("ja"), None));

    let log = watch(&app, "zh", 5).await;
    assert_eq!((log.get("pass"), &log["justFinished"]), (None, &json!(false)));
    let both = entry(&app).await;
    assert_eq!(tracks(&both), ["ja completed 1", "zh in_progress 1"]);
    assert_eq!((&both["trackLanguage"], &both["mediaStatus"], &both["totalEpisodes"]), (&json!("zh"), &json!("in_progress"), &json!(5)));
    assert_eq!((&both["logCount"], &both["tracks"][0]["completedAt"]), (&json!(2), &first["completedAt"]));
    let recent = get(&app, "/users/learner/recentlogs").await;
    assert_eq!((recent.as_array().unwrap().len(), &recent[0]["language"], &recent[0]["episodesDone"]), (1, &json!("zh"), &json!(5.0)));

    assert_eq!(watch(&app, "zh", 7).await["justFinished"], true);
    assert_eq!(tracks(&page(&app).await), ["ja completed 1", "zh completed 1"]);
    let year = Utc::now().year();
    for (language, count) in [("", 2), ("&language=ja", 1), ("&language=zh", 1), ("&language=ko", 0)] {
        let wrapped = get(&app, &format!("/users/learner/wrapped?year={year}{language}")).await;
        assert_eq!(wrapped["completed"]["total"], count, "{language}");
    }
}

#[tokio::test]
async fn watches_in_two_languages_at_once() {
    let app = new_server();
    watch(&app, "ja", 3).await;
    watch(&app, "zh", 2).await;
    watch(&app, "ja", 4).await;
    let recent = get(&app, "/users/learner/recentlogs").await;
    let done: Vec<_> = recent.as_array().unwrap().iter().map(|log| log["episodesDone"].as_f64().unwrap()).collect();
    assert_eq!(done, [7.0, 2.0]);
    let current = get(&app, "/users/learner/current-media").await;
    let current: Vec<_> = current.as_array().unwrap().iter().map(|item| (&item["language"], &item["progress"]["current"])).collect();
    assert_eq!(current, [(&json!("ja"), &json!(7)), (&json!("zh"), &json!(2))]);

    assert_eq!(watch(&app, "ja", 5).await["justFinished"], true);
    let title = entry(&app).await;
    assert_eq!((&title["trackLanguage"], &title["totalEpisodes"]), (&json!("zh"), &json!(2)), "the open watch shows");
    assert_eq!(tracks(&title), ["ja completed 1", "zh in_progress 1"]);
}

#[tokio::test]
async fn repeats_one_language() {
    let app = new_server();
    watch(&app, "ja", 12).await;
    watch(&app, "zh", 5).await;
    let (status, started) = call(&app, "POST", &format!("{REPEAT}?language=ja"), json!({})).await;
    assert_eq!((status, &started["trackLanguage"], &started["pass"]), (200, &json!("ja"), &json!(2)));
    assert_eq!(watch(&app, "ja", 1).await["pass"], 2);
    assert_eq!(watch(&app, "zh", 1).await.get("pass"), None);
    assert_eq!(tracks(&page(&app).await), ["ja in_progress 2", "zh in_progress 1"]);
    call(&app, "DELETE", &format!("{REPEAT}?language=ja"), json!({})).await;
    assert_eq!(tracks(&page(&app).await), ["ja completed 1", "zh in_progress 1"]);

    let change = json!({ "type": "anime", "mediaId": "7", "status": "dropped", "language": "zh" });
    let (_, dropped) = call(&app, "POST", "/users/media/status", change).await;
    assert_eq!((&dropped["trackLanguage"], &dropped["status"]), (&json!("zh"), &json!("dropped")));
    assert_eq!(tracks(&page(&app).await), ["ja completed 1", "zh dropped 1"]);
    let change = json!({ "type": "anime", "mediaId": "7", "status": "dropped", "language": "ko" });
    assert_eq!(call(&app, "POST", "/users/media/status", change).await.0, 404);
}

#[tokio::test]
async fn follows_edits_and_deletes() {
    let app = new_server();
    watch(&app, "ja", 12).await;
    let wrong = watch(&app, "ja", 2).await;
    call(&app, "PATCH", &path(&wrong), json!({ "language": "zh" })).await;
    assert_eq!(tracks(&page(&app).await), ["ja completed 1", "zh in_progress 1"]);
    call(&app, "PATCH", &path(&wrong), json!({ "language": "ja" })).await;
    let title = page(&app).await;
    assert_eq!((title.get("tracks"), &title["isCompleted"]), (None, &json!(true)));

    let log = watch(&app, "zh", 12).await;
    let finished = page(&app).await["tracks"][1]["completedAt"].clone();
    call(&app, "DELETE", &path(&log), json!({})).await;
    let title = page(&app).await;
    assert_eq!((title.get("tracks"), &title["trackLanguage"]), (None, &json!("ja")));
    let (status, _) = call(&app, "POST", "/logs/deleted/restore", json!({ "ids": [log["_id"]] })).await;
    assert_eq!(status, 200);
    let title = page(&app).await;
    assert_eq!(tracks(&title), ["ja completed 1", "zh completed 1"]);
    assert_eq!(title["tracks"][1]["completedAt"], finished, "the old day stays");
}

#[tokio::test]
async fn gives_the_status_to_the_new_language_of_all_logs() {
    let app = new_server();
    let log = watch(&app, "ja", 2).await;
    call(&app, "POST", "/users/media/status", json!({ "type": "anime", "mediaId": "7", "status": "paused" })).await;
    call(&app, "PATCH", &path(&log), json!({ "language": "zh" })).await;
    let title = page(&app).await;
    assert_eq!((&title["trackLanguage"], &title["mediaStatus"], title.get("tracks")), (&json!("zh"), &json!("paused"), None));
}

/// The owner corrects the language of the logs one after another.
#[tokio::test]
async fn gives_the_status_to_the_new_language_with_the_last_log() {
    let status = |app: &Router, status: &str, language: &str| {
        let body = json!({ "type": "anime", "mediaId": "7", "status": status, "language": language });
        let app = app.clone();
        async move { assert_eq!(call(&app, "POST", "/users/media/status", body).await.0, 200) }
    };
    for wanted in ["completed", "dropped"] {
        let app = new_server();
        let logs = [watch(&app, "zh", 2).await, watch(&app, "zh", 3).await, watch(&app, "zh", 1).await];
        status(&app, wanted, "zh").await;
        let before = page(&app).await;
        for log in &logs {
            call(&app, "PATCH", &path(log), json!({ "language": "ja" })).await;
        }
        let title = page(&app).await;
        assert_eq!((&title["trackLanguage"], &title["mediaStatus"], title.get("tracks")), (&json!("ja"), &json!(wanted), None));
        assert_eq!(title["completedAt"], before["completedAt"]);
    }

    // A status that the new language got in the meantime stays, and so does one with logs of its own.
    let app = new_server();
    let logs = [watch(&app, "ja", 2).await, watch(&app, "ja", 3).await];
    status(&app, "completed", "ja").await;
    call(&app, "PATCH", &path(&logs[0]), json!({ "language": "zh" })).await;
    status(&app, "paused", "zh").await;
    call(&app, "PATCH", &path(&logs[1]), json!({ "language": "zh" })).await;
    assert_eq!(page(&app).await["mediaStatus"], "paused");

    let app = new_server();
    watch(&app, "zh", 2).await;
    let log = watch(&app, "ja", 3).await;
    status(&app, "completed", "ja").await;
    call(&app, "PATCH", &path(&log), json!({ "language": "zh" })).await;
    assert_eq!(page(&app).await["mediaStatus"], "in_progress");
}

#[tokio::test]
async fn a_finish_counts_while_another_language_is_open() {
    let app = new_server();
    watch(&app, "zh", 2).await;
    watch(&app, "ja", 12).await;
    assert_eq!(entry(&app).await["trackLanguage"], "zh", "the open watch shows");
    let done = page(&app).await["tracks"][0]["completedAt"].clone();
    for (language, is_completed) in [("", true), ("?language=ja", true), ("?language=zh", false)] {
        let timeline = get(&app, &format!("/users/learner/gantt{language}")).await;
        assert_eq!(timeline[0]["isCompleted"], is_completed, "{language}");
        assert_eq!(timeline[0].get("completedAt"), is_completed.then_some(&done), "{language}");
    }
    assert_eq!(get(&app, "/users/up-next").await["finished"]["contentId"], "7");

    // The same title in one more language is a new start, so Home suggests nothing.
    watch(&app, "ko", 1).await;
    assert_eq!(get(&app, "/users/up-next").await["finished"], Value::Null);
}

#[tokio::test]
async fn plans_each_language() {
    let app = new_server();
    watch(&app, "ja", 3).await;
    let day = (Utc::now().date_naive() + Days::new(10)).to_string();
    let body = |language: &str| json!({ "mediaId": "7", "mediaType": "anime", "targetDate": day, "language": language });
    assert_eq!(call(&app, "POST", "/goals/forecasts", body("ja")).await.0, 201);
    watch(&app, "zh", 5).await;
    let (status, plan) = call(&app, "POST", "/goals/forecasts", body("zh")).await;
    assert_eq!((status, &plan["startingProgress"]), (201, &json!(5)));
    let plans = get(&app, "/goals/forecasts").await["forecasts"].clone();
    let mut left: Vec<_> = plans.as_array().unwrap().iter().map(|plan| plan["progress"]["remaining"].as_i64()).collect();
    left.sort();
    assert_eq!(left, [Some(7), Some(9)], "5 and 3 of the 12 episodes are done");
    assert_eq!(call(&app, "POST", "/goals/forecasts", body("zh")).await.0, 409);
}

/// Logs in two languages from before the tracks have one status together.
#[tokio::test]
async fn separates_the_logs_from_before() {
    let old = new_server();
    let first = watch(&old, "ja", 12).await;
    let second = watch(&old, "zh", 2).await;
    let store = |second_pass: Option<i64>, status: Value| {
        let mut store = Store::in_memory().unwrap();
        let mut second = second.clone();
        second["pass"] = json!(second_pass);
        let logs = [&first, &second].map(|log| Change::PutLog(Box::new(serde_json::from_value(log.clone()).unwrap())));
        let title = json!({ "contentId": "7", "type": "anime", "title": { "contentTitleNative": "猫" }, "episodes": 12 });
        store.apply(logs.into_iter().chain([Change::PutMedia(title), Change::Put(Kind::MediaStatus, "anime:7".into(), status)]).collect()).unwrap();
        server(store)
    };
    let done = "2026-01-02T00:00:00.000Z";
    let status = json!({ "type": "anime", "mediaId": "7", "status": "completed", "completed": true, "completedAt": done });
    let app = store(None, status);
    let title = entry(&app).await;
    assert_eq!(tracks(&title), ["ja completed 1", "zh in_progress 1"]);
    assert_eq!(title["totalEpisodes"], 2);

    // The owner started the title again to log it in Chinese.
    let status = json!({
        "type": "anime", "mediaId": "7", "status": "in_progress", "completed": false, "pass": 2,
        "finished": [{ "startedAt": null, "completedAt": done }], "startedAt": "2026-01-03T00:00:00.000Z",
    });
    let app = store(Some(2), status);
    let title = entry(&app).await;
    assert_eq!((&title["trackLanguage"], &title["totalEpisodes"], title.get("tracks")), (&json!("zh"), &json!(2), None));
    assert_eq!(get(&app, "/users/learner/recentlogs").await.as_array().unwrap().len(), 1);
    assert_eq!(watch(&app, "ja", 1).await["pass"], 2, "the finished pass stays");
    assert_eq!(tracks(&entry(&app).await), ["ja in_progress 2", "zh in_progress 2"]);
}
