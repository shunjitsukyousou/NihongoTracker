//! Rewatches and rereads: each one is a new pass of the title.
use crate::common::{add, call, get, new_server};
use axum::Router;
use chrono::{Datelike, Days, Duration, Utc};
use nihongotracker::log::date_text;
use serde_json::{json, Value};

const REPEAT: &str = "/users/media/anime/7/repeat";

async fn watch(app: &Router, episodes: i64) -> Value {
    let media = json!({ "contentTitleNative": "猫", "episodes": 12, "episodeDuration": 24 });
    add(app, json!({ "type": "anime", "episodes": episodes, "mediaId": "7", "mediaData": media })).await
}

async fn entry(app: &Router) -> Value {
    get(app, "/users/learner/immersionlist").await["anime"][0].clone()
}

async fn repeat(app: &Router, method: &str, body: Value) -> (u16, Value) {
    call(app, method, REPEAT, body).await
}

#[tokio::test]
async fn counts_a_repeat_when_it_is_finished() {
    let app = new_server();
    assert_eq!(watch(&app, 11).await["justFinished"], false);
    assert_eq!(repeat(&app, "POST", json!({})).await.1["code"], "immersionList.notCompleted");
    assert_eq!(watch(&app, 1).await["justFinished"], true);
    let first = entry(&app).await;
    assert_eq!((&first["isCompleted"], &first["repeatCount"], &first["pass"]), (&json!(true), &json!(0), &json!(1)));
    assert_eq!(get(&app, "/users/learner/recentlogs").await, json!([]));

    let (status, started) = repeat(&app, "POST", json!({})).await;
    assert_eq!((status, &started["status"], &started["pass"]), (200, &json!("in_progress"), &json!(2)));
    assert_eq!(started["repeatCount"], 0, "an open repeat does not count");
    assert_eq!(repeat(&app, "POST", json!({})).await.0, 409);
    let recent = get(&app, "/users/learner/recentlogs").await;
    assert_eq!((recent.as_array().unwrap().len(), recent[0].get("episodesDone")), (1, None), "the newest log finished the first pass");

    let log = watch(&app, 5).await;
    assert_eq!(log["pass"], 2);
    let open = entry(&app).await;
    assert_eq!((&open["mediaStatus"], &open["totalEpisodes"], &open["logCount"]), (&json!("in_progress"), &json!(5), &json!(3)));
    let current = get(&app, "/users/learner/current-media").await;
    assert_eq!(current[0]["progress"], json!({ "unit": "episodes", "current": 5, "total": 12 }));
    let recent = get(&app, "/users/learner/recentlogs").await;
    assert_eq!((recent.as_array().unwrap().len(), &recent[0]["episodesDone"]), (1, &json!(5.0)), "only the current pass counts");

    watch(&app, 7).await;
    let media = get(&app, "/media/anime/7?username=learner").await;
    assert_eq!((&media["isCompleted"], &media["repeatCount"]), (&json!(true), &json!(1)));
    let dates = media["finishDates"].as_array().unwrap();
    assert_eq!((dates.len(), &dates[0]), (2, &first["completedAt"]), "the first date stays");
    let year = Utc::now().year();
    let wrapped = get(&app, &format!("/users/learner/wrapped?year={year}")).await;
    assert_eq!(wrapped["completed"]["total"], 2);
    let finished = wrapped["finished"].as_array().unwrap();
    assert_eq!((finished.len(), &finished[0]["mediaId"]), (1, &json!("7")), "a title is in the list once");
    let other = get(&app, &format!("/users/learner/wrapped?year={year}&language=zh")).await;
    assert_eq!((&other["completed"]["total"], &other["finished"]), (&json!(0), &json!([])));
}

#[tokio::test]
async fn cancels_an_open_repeat() {
    let app = new_server();
    watch(&app, 12).await;
    let first = entry(&app).await;
    assert_eq!(repeat(&app, "DELETE", json!({})).await.1["code"], "immersionList.noRepeat");
    repeat(&app, "POST", json!({})).await;
    watch(&app, 2).await;
    let (status, back) = repeat(&app, "DELETE", json!({})).await;
    assert_eq!((status, &back["status"], &back["pass"]), (200, &json!("completed"), &json!(1)));
    assert_eq!(back["completedAt"], first["completedAt"]);
    let logs = get(&app, "/users/learner/logs").await;
    assert!(logs.as_array().unwrap().iter().all(|log| log.get("pass").is_none()));
    assert_eq!(entry(&app).await["totalEpisodes"], 14);
}

#[tokio::test]
async fn sets_repeats_from_before_the_app() {
    let app = new_server();
    watch(&app, 1).await;
    assert_eq!(repeat(&app, "PUT", json!({ "count": 2 })).await.1["code"], "immersionList.notCompleted");
    watch(&app, 11).await;
    assert_eq!(repeat(&app, "PUT", json!({ "count": 2 })).await.1["repeatCount"], 2);
    repeat(&app, "POST", json!({})).await;
    watch(&app, 12).await;
    assert_eq!(entry(&app).await["repeatCount"], 3);
    for count in [json!(0), json!(1.5), json!("2"), json!(1000)] {
        assert_eq!(repeat(&app, "PUT", json!({ "count": count })).await.1["code"], "immersionList.invalidRepeatCount");
    }
    assert_eq!(repeat(&app, "PUT", json!({ "count": 1 })).await.1["repeatCount"], 1);
}

#[tokio::test]
async fn keeps_edits_in_their_pass() {
    let app = new_server();
    let first = watch(&app, 12).await;
    repeat(&app, "POST", json!({})).await;
    let second = watch(&app, 12).await;
    let path = |log: &Value| format!("/logs/{}", log["_id"].as_str().unwrap());
    call(&app, "PATCH", &path(&first), json!({ "episodes": 3 })).await;
    assert_eq!(entry(&app).await["isCompleted"], true, "the first pass does not open the second one");
    call(&app, "PATCH", &path(&second), json!({ "episodes": 3 })).await;
    let open = entry(&app).await;
    assert_eq!((&open["isCompleted"], &open["totalEpisodes"], &open["repeatCount"]), (&json!(false), &json!(3), &json!(0)));
}

#[tokio::test]
async fn starts_a_new_plan_for_a_repeat() {
    let app = new_server();
    watch(&app, 3).await;
    let day = (Utc::now().date_naive() + Days::new(10)).to_string();
    let body = json!({ "mediaId": "7", "mediaType": "anime", "targetDate": day });
    assert_eq!(call(&app, "POST", "/goals/forecasts", body.clone()).await.0, 201);
    watch(&app, 9).await;
    repeat(&app, "POST", json!({})).await;
    watch(&app, 1).await;
    let plans = get(&app, "/goals/forecasts").await["forecasts"].clone();
    assert_eq!(plans[0]["progress"]["status"], "completed", "the old plan keeps its pass");

    let (status, plan) = call(&app, "POST", "/goals/forecasts", body.clone()).await;
    assert_eq!((status, &plan["startingProgress"], &plan["progress"]["remaining"]), (201, &json!(1), &json!(11)));
    assert_eq!(get(&app, "/goals/forecasts").await["forecasts"].as_array().unwrap().len(), 1);
    assert_eq!(call(&app, "POST", "/goals/forecasts", body).await.0, 409);
    repeat(&app, "DELETE", json!({})).await;
    let plans = get(&app, "/goals/forecasts").await["forecasts"].clone();
    assert_eq!(plans[0]["progress"]["currentProgress"], 13, "a cancelled repeat moves its plan too");
}

#[tokio::test]
async fn finds_the_pass_of_an_old_date() {
    use nihongotracker::status::pass_on;
    let now = Utc::now();
    let ago = |days: i64| date_text(&(now - Duration::days(days)));
    let status = json!({ "pass": 3, "startedAt": ago(1),
        "finished": [{ "startedAt": null, "completedAt": ago(20) }, { "startedAt": ago(10), "completedAt": ago(5) }] });
    let on = |days: i64| pass_on(Some(&status), now - Duration::days(days));
    assert_eq!((on(30), on(7), on(0)), (1, 2, 3));
    assert_eq!(pass_on(None, now), 1);
}

#[tokio::test]
async fn says_once_that_a_title_is_finished() {
    let app = new_server();
    watch(&app, 3).await;
    let set = async |status: &str| {
        let body = json!({ "type": "anime", "mediaId": "7", "status": status });
        call(&app, "POST", "/users/media/status", body).await.1["justFinished"].clone()
    };
    assert_eq!((set("paused").await, set("completed").await, set("completed").await), (json!(false), json!(true), json!(false)));
    assert_eq!(watch(&app, 1).await["justFinished"], false, "the title was finished before this log");
}

#[tokio::test]
async fn counts_all_passes_in_the_table_of_titles() {
    let app = new_server();
    watch(&app, 12).await;
    repeat(&app, "POST", json!({})).await;
    watch(&app, 2).await;
    let entry = entry(&app).await;
    assert_eq!((&entry["totalEpisodes"], &entry["allMinutes"]), (&json!(2), &json!(14 * 24)));
    assert_eq!((&entry["allChars"], &entry["charsPerHour"]), (&json!(0), &Value::Null));

    let media = json!({ "contentTitleNative": "本" });
    for log in [json!({ "chars": 6000, "time": 30 }), json!({ "chars": 4000 }), json!({ "time": 60 })] {
        let mut log = log;
        log["type"] = json!("vn");
        log["mediaId"] = json!("v1");
        log["mediaData"] = media.clone();
        add(&app, log).await;
    }
    let vn = get(&app, "/users/learner/immersionlist").await["vn"][0].clone();
    assert_eq!((&vn["allChars"], &vn["allMinutes"]), (&json!(10000), &json!(90)));
    assert_eq!(vn["charsPerHour"], 12000, "only a log with both numbers has a speed");
}

#[tokio::test]
async fn knows_since_when_a_title_is_quiet() {
    let app = new_server();
    let media = json!({ "contentTitleNative": "猫", "episodes": 12, "episodeDuration": 24 });
    let old = "2026-01-02T10:15:00.000Z";
    add(&app, json!({ "type": "anime", "episodes": 3, "mediaId": "7", "mediaData": media, "date": old })).await;
    assert_eq!(entry(&app).await["quietSince"], old);
    assert_eq!(call(&app, "POST", "/users/media/anime/8/keep", json!({})).await.0, 404);

    let before = date_text(&Utc::now());
    let (status, kept) = call(&app, "POST", "/users/media/anime/7/keep", json!({})).await;
    assert_eq!((status, &kept["status"], &kept["autoCompleteSuppressed"]), (200, &json!("in_progress"), &json!(false)));
    assert!(entry(&app).await["quietSince"].as_str().unwrap() >= before.as_str());

    let paused = json!({ "type": "anime", "mediaId": "7", "status": "paused" });
    call(&app, "POST", "/users/media/status", paused).await;
    assert_eq!(entry(&app).await["quietSince"], Value::Null, "only a title in progress goes cold");
}

#[tokio::test]
async fn keeps_the_score_of_a_title() {
    let app = new_server();
    let path = "/users/media/anime/7/score";
    assert_eq!(call(&app, "PUT", path, json!({ "score": 8 })).await.0, 404, "the title is not in the list");
    watch(&app, 12).await;
    for score in [json!(0), json!(11), json!(7.5), json!("8")] {
        assert_eq!(call(&app, "PUT", path, json!({ "score": score })).await.1["code"], "immersionList.invalidScore");
    }
    assert_eq!(call(&app, "PUT", path, json!({ "score": 8 })).await.1["score"], 8);
    repeat(&app, "POST", json!({})).await;
    watch(&app, 1).await;
    assert_eq!(entry(&app).await["score"], 8, "a repeat keeps the score");
    assert_eq!(get(&app, "/media/anime/7?username=learner").await["score"], 8);
    call(&app, "PUT", path, json!({ "score": null })).await;
    assert_eq!(entry(&app).await["score"], Value::Null);
}

#[tokio::test]
async fn counts_finished_titles_for_goals() {
    let app = new_server();
    let finish = |kind: &'static str, id: &'static str, language: &'static str| {
        let media = json!({ "contentTitleNative": "本", "characters": 100 });
        add(&app, json!({ "type": kind, "chars": 100, "time": 5, "mediaId": id, "mediaData": media, "language": language }))
    };
    finish("vn", "v1", "ja").await;
    finish("vn", "v2", "zh").await;
    finish("manga", "3", "ja").await;
    watch(&app, 5).await;

    let short = |body: Value| call(&app, "POST", "/goals/daily", body);
    let (status, all) = short(json!({ "type": "titles", "target": 3, "cadence": "weekly" })).await;
    assert_eq!(status, 201, "{all}");
    let (_, vn) = short(json!({ "type": "titles", "target": 5, "mediaType": "vn" })).await;
    let (_, zh) = short(json!({ "type": "titles", "target": 5, "language": "zh" })).await;
    let goals = get(&app, "/goals/daily/learner").await;
    let progress = |goal: &Value| goals["goalProgress"][goal["_id"].as_str().unwrap()].clone();
    assert_eq!((progress(&all), progress(&vn), progress(&zh)), (json!(3), json!(2), json!(1)), "an open title does not count");
    assert_eq!(goals["weeklyProgress"]["completed"]["time"], false, "a goal in titles completes no other total");
    for media_type in ["video", "audio"] {
        let (status, error) = short(json!({ "type": "titles", "target": 1, "mediaType": media_type })).await;
        assert_eq!((status, &error["code"]), (400, &json!("goal.invalidType")), "nobody finishes a {media_type}");
    }

    let day = |offset: i64| (Utc::now() + Duration::days(offset)).date_naive().to_string();
    let year = json!({ "type": "titles", "totalTarget": 12, "mediaType": "vn", "startDate": day(0), "targetDate": day(364) });
    let (status, goal) = call(&app, "POST", "/goals/long-term", year).await;
    assert_eq!(status, 201, "{goal}");
    let progress = &goal["progress"];
    assert_eq!((&progress["totalProgress"], &progress["progressToday"], &progress["isOnTrack"]), (&json!(2), &json!(2), &json!(true)));
    assert_eq!(progress["requiredPerTimeframe"], 10.0 / 365.0, "a day does not need a full title");

    // A finished repeat counts again, and an open one does not.
    call(&app, "POST", "/users/media/vn/v1/repeat", json!({})).await;
    let read = || async { get(&app, "/goals/long-term/learner").await["goals"][0]["progress"]["totalProgress"].clone() };
    assert_eq!(read().await, 2);
    finish("vn", "v1", "ja").await;
    assert_eq!(read().await, 3);
    let last_year = date_text(&(Utc::now() - Duration::days(400)));
    let old = json!({ "mediaId": "v2", "type": "vn", "status": "completed", "completedAt": last_year });
    assert_eq!(call(&app, "POST", "/users/media/status", old).await.0, 200);
    assert_eq!(read().await, 2, "a title from before the goal does not count");
}

#[tokio::test]
async fn a_title_completed_by_hand_stays_completed() {
    let media = json!({ "contentId": "1", "episodes": 12, "title": { "contentTitleNative": "猫" } });
    let watch = |episodes: i64| json!({ "type": "anime", "mediaId": "1", "episodes": episodes, "mediaData": media });
    let id = |log: &Value| log["_id"].as_str().unwrap().to_string();
    let state = |app: &axum::Router| {
        let app = app.clone();
        async move {
            let title = get(&app, "/users/learner/immersionlist").await["anime"][0].clone();
            (title["mediaStatus"].clone(), title["completedAt"].clone())
        }
    };
    let date = "2026-05-01T10:00:00.000Z";
    let by_hand = json!({ "type": "anime", "mediaId": "1", "status": "completed", "completedAt": date });
    let kept = (json!("completed"), json!(date));

    // The logs have fewer episodes than the title.
    let app = new_server();
    let first = add(&app, watch(9)).await;
    call(&app, "POST", "/users/media/status", by_hand.clone()).await;
    call(&app, "PATCH", &format!("/logs/{}", id(&first)), json!({ "description": "a typo" })).await;
    assert_eq!(state(&app).await, kept, "after an edit");
    let second = add(&app, watch(3)).await;
    assert_eq!(state(&app).await, kept, "after a new log");
    call(&app, "DELETE", &format!("/logs/{}", id(&second)), json!({})).await;
    assert_eq!(state(&app).await, kept, "after a delete");

    // A repeat that the owner cancels gives the finished title back as it was.
    call(&app, "POST", "/users/media/anime/1/repeat", json!({})).await;
    assert_eq!(call(&app, "DELETE", "/users/media/anime/1/repeat", json!({})).await.0, 200);
    call(&app, "DELETE", &format!("/logs/{}", id(&first)), json!({})).await;
    assert_eq!(state(&app).await, kept);

    // The logs completed this title, so they can open it again.
    let app = new_server();
    add(&app, watch(9)).await;
    let last = add(&app, watch(3)).await;
    assert_eq!(state(&app).await.0, "completed");
    call(&app, "DELETE", &format!("/logs/{}", id(&last)), json!({})).await;
    assert_eq!(state(&app).await, (json!("in_progress"), Value::Null));
}

#[tokio::test]
async fn a_finish_has_the_date_of_its_log() {
    let media = json!({ "contentId": "1", "episodes": 12, "title": { "contentTitleNative": "猫" } });
    let watch = |app: &axum::Router, episodes: i64, more: Value| {
        let mut log = json!({ "type": "anime", "mediaId": "1", "episodes": episodes, "mediaData": media });
        log.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        let app = app.clone();
        async move { add(&app, log).await }
    };
    let on = |date: &str| json!({ "date": format!("{date}T12:00:00.000Z") });
    let finish = |app: &axum::Router| {
        let app = app.clone();
        async move {
            let title = get(&app, "/users/learner/immersionlist").await["anime"][0].clone();
            assert_eq!(title["mediaStatus"], "completed");
            title["completedAt"].clone()
        }
    };

    // The owner saves the last episodes before the first ones.
    let app = new_server();
    let last = watch(&app, 6, on("2025-03-09")).await;
    watch(&app, 6, on("2025-03-01")).await;
    assert_eq!(finish(&app).await, "2025-03-09T12:00:00.000Z");
    let years = get(&app, "/users/learner/years").await;
    assert_eq!((&years["years"][0]["year"], &years["years"][0]["finished"]), (&json!(2025), &json!(1)), "{years}");

    // A new date of the last log moves the finish. More logs do not.
    let path = format!("/logs/{}", last["_id"].as_str().unwrap());
    call(&app, "PATCH", &path, on("2025-04-02")).await;
    assert_eq!(finish(&app).await, "2025-04-02T12:00:00.000Z");
    watch(&app, 2, on("2025-02-01")).await;
    assert_eq!(finish(&app).await, "2025-04-02T12:00:00.000Z");

    // Without a known date, the finish has none.
    let app = new_server();
    watch(&app, 12, json!({ "unknownDate": true })).await;
    assert_eq!(finish(&app).await, Value::Null);
    assert_eq!(get(&app, "/users/learner/years").await["undated"]["finished"], 1);
    let repeats = call(&app, "PUT", "/users/media/anime/1/repeat", json!({ "count": 2 })).await;
    assert_eq!((repeats.0, &repeats.1["repeatCount"]), (200, &json!(2)), "it can still have repeats");

    // Of an old title, only the last episode has a date.
    let app = new_server();
    watch(&app, 11, json!({ "unknownDate": true })).await;
    watch(&app, 1, on("2025-05-01")).await;
    assert_eq!(finish(&app).await, "2025-05-01T12:00:00.000Z");
}

#[tokio::test]
async fn waits_for_the_next_title_before_a_goal_is_behind() {
    let app = new_server();
    let day = |offset: i64| (Utc::now() + Duration::days(offset)).date_naive().to_string();
    let on_track = |first: i64| {
        let body = json!({ "type": "titles", "totalTarget": 2, "startDate": day(first), "targetDate": day(first + 99), "displayTimeframe": "monthly" });
        let app = app.clone();
        async move { call(&app, "POST", "/goals/long-term", body).await.1["progress"].clone() }
    };
    let early = on_track(-40).await;
    assert_eq!((&early["isOnTrack"], &early["requiredPerTimeframe"]), (&json!(true), &json!(1)));
    assert_eq!(on_track(-60).await["isOnTrack"], false);
}
