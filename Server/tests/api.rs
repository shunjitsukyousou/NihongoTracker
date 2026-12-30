use axum::body::Body;
use axum::http::Request;
use axum::Router;
use chrono::{Datelike, Duration, Months, Utc};
use crate::common::{add, app_with, call, get, new_server, send, server};
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::date_text;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use serde_json::{json, Value};
use tower::ServiceExt;

#[tokio::test]
async fn counts_xp_level_and_streak_from_the_logs() {
    let app = new_server();
    assert_eq!(get(&app, "/users/me").await["stats"]["userLevel"], 1);
    let yesterday = date_text(&(Utc::now() - Duration::days(1)));
    let first = add(&app, json!({ "type": "audio", "time": 600, "description": "podcast", "date": yesterday })).await;
    assert_eq!(first["xp"], 1350);
    let second = add(&app, json!({ "type": "vn", "time": 60 })).await;
    assert_eq!(second["celebration"]["streak"], 2);
    let stats = get(&app, "/users/me").await["stats"].clone();
    assert_eq!((&stats["userXp"], &stats["readingXp"], &stats["listeningXp"]), (&json!(1485), &json!(135), &json!(1350)));
    assert_eq!((&stats["currentStreak"], &stats["longestStreak"]), (&json!(2), &json!(2)));

    let path = format!("/logs/{}", first["_id"].as_str().unwrap());
    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 204);
    let stats = get(&app, "/users/learner").await["stats"].clone();
    assert_eq!((&stats["userXp"], &stats["currentStreak"]), (&json!(135), &json!(1)));
}

#[tokio::test]
async fn keeps_the_bonus_of_an_edited_log() {
    let app = new_server();
    let media = json!({ "contentTitleNative": "本", "jitenDifficulty": 5, "isAdult": true });
    let log = add(&app, json!({ "type": "vn", "time": 60, "mediaId": "v1", "mediaData": media })).await;
    assert_eq!((&log["xp"], &log["isAdult"]), (&json!(175), &json!(true)));
    add(&app, json!({ "type": "vn", "time": 60000 })).await;
    let path = format!("/logs/{}", log["_id"].as_str().unwrap());
    let (_, edited) = call(&app, "PATCH", &path, json!({ "time": 120 })).await;
    assert_eq!(edited["xp"], 351);
    assert_eq!(edited["xpBreakdown"]["categoryLevelAt"], log["xpBreakdown"]["categoryLevelAt"]);
}

#[tokio::test]
async fn stores_a_title_only_while_it_has_a_log() {
    let state = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
    let app = router(state.clone(), None);
    let body = json!({ "type": "anime", "episodes": 12, "mediaId": "7", "mediaData": { "contentTitleNative": "猫", "episodes": 12 } });
    let log = add(&app, body).await;
    let list = get(&app, "/users/learner/logs").await;
    assert_eq!((&list[0]["media"]["contentId"], &list[0]["description"]), (&json!("7"), &json!("猫")));
    assert_eq!(get(&app, "/users/learner/recentlogs").await, json!([]), "a finished title is not recent");

    let path = format!("/logs/{}", log["_id"].as_str().unwrap());
    call(&app, "PATCH", &path, json!({ "episodes": 3 })).await;
    assert_eq!(get(&app, "/users/learner/recentlogs").await[0]["media"]["title"]["contentTitleNative"], "猫");
    call(&app, "PATCH", &path, json!({ "mediaId": null })).await;
    assert!(state.store().title("7", "anime").is_none(), "the title was removed");
    call(&app, "PATCH", &path, json!({ "mediaId": "7" })).await;
    assert_eq!(get(&app, "/users/learner/logs").await[0]["media"]["contentId"], "7", "the title came back with its log");
}

#[tokio::test]
async fn filters_sorts_and_pages_logs() {
    let app = new_server();
    let (_, tag) = call(&app, "POST", "/tags", json!({ "name": " fun ", "color": "#fff" })).await;
    assert_eq!(tag["name"], "fun");
    for (time, kind) in [(10, "audio"), (30, "video"), (20, "audio")] {
        add(&app, json!({ "type": kind, "time": time, "description": format!("Log {time}"), "tags": if time == 30 { json!([tag["_id"]]) } else { json!([]) } })).await;
    }
    let names = |list: Value| list.as_array().unwrap().iter().map(|log| log["time"].as_i64().unwrap()).collect::<Vec<_>>();
    let logs = |query: &'static str| { let app = app.clone(); async move { names(get(&app, &format!("/users/learner/logs?{query}")).await) } };
    assert_eq!(logs("sortBy=time&sortDirection=asc").await, [10, 20, 30]);
    assert_eq!(logs("sortBy=time&limit=1&page=2").await, [20]);
    assert_eq!(logs("type[]=audio&sortBy=time").await, [20, 10]);
    assert_eq!(logs("timeMin=15&timeMax=25").await, [20]);
    assert_eq!(logs("search=LOG%2010").await, [10]);
    let id = tag["_id"].as_str().unwrap();
    assert_eq!(names(get(&app, &format!("/users/learner/logs?tags={id}")).await), [30]);
    let (status, error) = call(&app, "GET", "/users/learner/logs?timeMin=9&timeMax=1", json!({})).await;
    assert_eq!((status, &error["code"], &error["params"]["field"]), (400, &json!("log.rangeMinAboveMax"), &json!("time")));

    assert_eq!(call(&app, "DELETE", &format!("/tags/{id}"), json!({})).await.0, 200);
    assert_eq!(get(&app, "/users/learner/logs?type=video").await[0]["tags"], json!([]));
}

#[tokio::test]
async fn a_day_filter_counts_the_whole_end_day() {
    let app = new_server();
    for (time, date) in [(1, "2026-03-10T23:30:00Z"), (2, "2026-03-11T00:30:00Z"), (3, "2026-03-11T23:30:00Z"), (4, "2026-03-12T00:30:00Z")] {
        add(&app, json!({ "type": "audio", "time": time, "date": date })).await;
    }
    let list = get(&app, "/users/learner/logs?start=2026-03-11&end=2026-03-11&sortBy=time&sortDirection=asc").await;
    let times: Vec<i64> = list.as_array().unwrap().iter().map(|log| log["time"].as_i64().unwrap()).collect();
    assert_eq!(times, [2, 3]);
}

#[tokio::test]
async fn a_date_replaces_an_unknown_date() {
    let app = new_server();
    let log = add(&app, json!({ "type": "audio", "time": 10, "unknownDate": true })).await;
    assert_eq!(log["unknownDate"], true);
    let id = log["_id"].as_str().unwrap();
    let (status, edited) = call(&app, "PATCH", &format!("/logs/{id}"), json!({ "date": "2026-03-11T12:00:00Z" })).await;
    assert_eq!(status, 200, "{edited}");
    assert_eq!(edited["unknownDate"], false);

    let ids = [add(&app, json!({ "type": "audio", "time": 20, "unknownDate": true })).await["_id"].clone()];
    let updates = json!({ "date": "2026-03-12T12:00:00Z", "dayOnly": true });
    assert_eq!(call(&app, "PATCH", "/logs/bulk", json!({ "ids": ids, "updates": updates })).await.0, 200);
    let edited = get(&app, &format!("/logs/{}", ids[0].as_str().unwrap())).await;
    assert_eq!((&edited["unknownDate"], &edited["dayOnly"]), (&json!(false), &json!(true)), "the bulk edit does the same");
}

#[tokio::test]
async fn groups_the_videos_of_a_playlist() {
    let app = new_server();
    for batch in [Some("a"), Some("a"), None] {
        add(&app, json!({ "type": "video", "time": 5, "playlistBatchId": batch })).await;
    }
    assert_eq!(get(&app, "/users/learner/logs?limit=2").await.as_array().unwrap().len(), 3);
    assert_eq!(get(&app, "/users/learner/logs?limit=0").await.as_array().unwrap().len(), 3);
}

#[tokio::test]
async fn saves_a_repeated_request_once() {
    let app = new_server();
    let request = || {
        Request::post("/api/logs").header("content-type", "application/json").header("idempotency-key", "a:1")
            .body(Body::from(r#"{"type":"audio","time":10}"#)).unwrap()
    };
    let (first, second) = (send(&app, request()).await.1, send(&app, request()).await.1);
    assert_eq!(first["_id"], second["_id"]);
    assert_eq!(get(&app, "/users/learner/logs").await.as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn changes_all_selected_logs_or_none() {
    let app = new_server();
    let mut ids = Vec::new();
    for _ in 0..2 {
        ids.push(add(&app, json!({ "type": "vn", "chars": 1000 })).await["_id"].clone());
    }
    let (status, _) = call(&app, "PATCH", "/logs/bulk", json!({ "ids": ids, "updates": { "type": "audio" } })).await;
    assert_eq!(status, 400, "an audio log needs time");
    assert_eq!(get(&app, "/users/learner/logs?type=vn").await.as_array().unwrap().len(), 2);
    let (_, result) = call(&app, "PATCH", "/logs/bulk", json!({ "ids": ids, "updates": { "time": 60 } })).await;
    assert_eq!(result["updatedCount"], 2);
    let (_, result) = call(&app, "DELETE", "/logs/bulk", json!({ "ids": ids })).await;
    assert_eq!(result["deletedCount"], 2);
    assert_eq!(get(&app, "/users/me").await["stats"]["userXp"], 0);
}

#[tokio::test]
async fn refuses_invalid_logs() {
    let app = new_server();
    for body in [
        json!({}),
        json!({ "type": "nothing", "time": 1 }),
        json!({ "type": "video" }),
        json!({ "type": "manga" }),
        json!({ "type": "audio", "time": -1 }),
        json!({ "type": "audio", "time": "many" }),
        json!({ "type": "audio", "time": 1, "date": "never" }),
        json!([]),
    ] {
        let (status, error) = call(&app, "POST", "/logs", body.clone()).await;
        assert_eq!(status, 400, "{body}: {error}");
        assert!(error["code"].is_string());
    }
    assert_eq!(call(&app, "PATCH", "/logs/0123456789abcdef01234567", json!({ "time": 1 })).await.0, 404);
    assert_eq!(get(&app, "/users/learner/logs").await, json!([]));
}

#[tokio::test]
async fn counts_goals_for_today_and_this_week() {
    let app = new_server();
    let goal = |body| call(&app, "POST", "/goals/daily", body);
    let (status, all) = goal(json!({ "type": "time", "target": 30 })).await;
    assert_eq!(status, 201);
    let (_, vn) = goal(json!({ "type": "chars", "target": 500, "mediaType": "vn", "cadence": "weekly" })).await;
    let (status, error) = goal(json!({ "type": "time", "target": 5 })).await;
    assert_eq!((status, &error["code"]), (400, &json!("goal.alreadyActive")));
    add(&app, json!({ "type": "vn", "time": 20, "chars": 400 })).await;
    add(&app, json!({ "type": "anime", "episodes": 1 })).await;
    let goals = get(&app, "/goals/daily/learner").await;
    assert_eq!((&goals["todayProgress"]["time"], &goals["todayProgress"]["completed"]["time"]), (&json!(44), &json!(true)));
    assert_eq!(goals["goalProgress"][all["_id"].as_str().unwrap()], 44);
    assert_eq!(goals["goalProgress"][vn["_id"].as_str().unwrap()], 400);
    assert_eq!(get(&app, "/logs/stats/logscreen?type=anime").await["today"]["minutes"], 24);
    assert_eq!(get(&app, "/users/learner/dashboard").await["currentMonth"], json!({ "totalTime": 44, "readingTime": 20, "listeningTime": 24 }));
}

fn day(offset: i64) -> String {
    (Utc::now() + Duration::days(offset)).date_naive().to_string()
}

#[tokio::test]
async fn the_amount_of_a_period_stays_while_the_user_studies() {
    let app = new_server();
    let now = Utc::now();
    // A week starts on Monday, and the clock of the tests is UTC.
    let monday = now.date_naive() - Duration::days(now.weekday().num_days_from_monday().into());
    let first = now.date_naive().with_day(1).unwrap();
    let last = first + Months::new(2) - Duration::days(1);
    for (timeframe, start, end, target) in [
        ("daily", now.date_naive(), now.date_naive(), 100),
        ("weekly", monday, monday + Duration::days(27), 400),
        ("monthly", first, last, 200),
    ] {
        let body = json!({
            "type": "time", "totalTarget": target, "startDate": start.to_string(), "targetDate": end.to_string(),
            "displayTimeframe": timeframe,
        });
        assert_eq!(call(&app, "POST", "/goals/long-term", body).await.0, 201);
    }
    let amounts = || async {
        let goals = get(&app, "/goals/long-term/learner").await;
        let goals: Vec<Value> = goals["goals"].as_array().unwrap().clone();
        goals.into_iter().map(|goal| goal["progress"]["requiredPerTimeframe"].clone()).collect::<Vec<_>>()
    };
    assert_eq!(amounts().await, [100, 100, 100]);
    add(&app, json!({ "type": "audio", "time": 80 })).await;
    assert_eq!(amounts().await, [100, 100, 100], "80 of 100, not 80 of 80");
}

#[tokio::test]
async fn follows_a_long_term_goal() {
    let app = new_server();
    let body = json!({ "type": "time", "totalTarget": 1000, "startDate": day(-9), "targetDate": day(9), "displayTimeframe": "daily" });
    for (time, offset) in [(500, -20), (100, -9), (60, 0)] {
        add(&app, json!({ "type": "audio", "time": time, "date": date_text(&(Utc::now() + Duration::days(offset))) })).await;
    }
    add(&app, json!({ "type": "anime", "episodes": 2 })).await;
    let (status, goal) = call(&app, "POST", "/goals/long-term", body).await;
    assert_eq!(status, 201, "{goal}");
    let progress = &goal["progress"];
    assert_eq!((&progress["totalProgress"], &progress["progressToday"]), (&json!(208), &json!(108)));
    // Ten days are left with today, and 900 minutes were left at the start of today.
    assert_eq!((&progress["remainingDays"], &progress["requiredPerTimeframe"]), (&json!(9), &json!(90)));
    assert_eq!((&progress["isOnTrack"], &progress["timeframeName"]), (&json!(false), &json!("today")));

    let path = format!("/goals/long-term/{}", goal["_id"].as_str().unwrap());
    let (_, edited) = call(&app, "PATCH", &path, json!({ "totalTarget": 200, "mediaType": "audio" })).await;
    assert_eq!((&edited["progress"]["totalProgress"], &edited["progress"]["remainingTarget"]), (&json!(160), &json!(40)));
    for (body, code) in [
        (json!({ "targetDate": day(-2) }), "goal.targetInFuture"),
        (json!({ "startDate": day(10) }), "goal.startBeforeTarget"),
        (json!({ "totalTarget": 0 }), "goal.totalTargetPositive"),
        (json!({ "type": "xp" }), "goal.invalidType"),
    ] {
        let (status, error) = call(&app, "PATCH", &path, body).await;
        assert_eq!((status, &error["code"]), (400, &json!(code)));
    }
    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 200);
    assert_eq!(get(&app, "/goals/long-term/learner").await, json!({ "goals": [] }));
}

#[tokio::test]
async fn reports_statistics() {
    let app = new_server();
    let media = json!({ "contentTitleNative": "本", "jitenDifficulty": 2.5, "contentImage": "a.jpg" });
    let (_, tag) = call(&app, "POST", "/tags", json!({ "name": "t", "color": "#fff" })).await;
    let week_ago = date_text(&(Utc::now() - Duration::days(7)));
    add(&app, json!({ "type": "vn", "time": 60, "chars": 9000, "mediaId": "v1", "mediaData": media, "tags": [tag["_id"]] })).await;
    add(&app, json!({ "type": "anime", "episodes": 5, "date": week_ago })).await;

    let all = get(&app, "/users/learner/stats?topMedia=3").await;
    let expected = json!({
        "totalLogs": 2, "totalXp": all["totals"]["totalXp"], "totalTimeHours": 3, "readingHours": 1, "listeningHours": 2,
        "untrackedCount": 0, "totalChars": 9000, "dailyAverageHours": 0.375, "dailyAverageChars": 1125, "dayCount": 8,
    });
    assert_eq!(all["totals"], expected);
    assert_eq!(all["readingSpeedData"][0]["charsPerHour"], 9000);
    let day_of = |kind: &str| all["statsByType"].as_array().unwrap().iter().find(|report| report["type"] == kind).unwrap()["dates"][0].clone();
    assert_eq!((&day_of("vn")["minutes"], &day_of("vn")["chars"]), (&json!(60), &json!(9000)));
    assert_eq!(day_of("anime")["minutes"], 120, "episodes without a time count 24 minutes each");
    let until_today = get(&app, &format!("/users/learner/stats?end={}", day(0))).await;
    assert_eq!(until_today["totals"]["dayCount"], 8, "a period without a first day starts with the first log");
    assert_eq!(all["readingSpeedByDifficultyData"][0]["difficulty"], 50);
    assert_eq!((&all["topMedia"][0]["mediaId"], &all["topMedia"][0]["image"]), (&json!("v1"), &json!("a.jpg")));
    let id = tag["_id"].as_str().unwrap();
    for (query, hours) in [
        ("timeRange=today".into(), 1),
        ("type[]=anime&type[]=audio".into(), 2),
        (format!("excludedTags={id}"), 2),
        (format!("includedTags={id}"), 1),
        (format!("start={}&end={}", day(-7), day(-7)), 2),
    ] {
        let stats = get(&app, &format!("/users/learner/stats?{query}")).await;
        assert_eq!(stats["totals"]["totalTimeHours"], hours, "{query}");
    }
    add(&app, json!({ "type": "vn", "time": 30, "mediaId": "v2", "mediaData": { "contentTitleNative": "犬" }, "date": week_ago })).await;
    let old = date_text(&(Utc::now() - Duration::days(9)));
    add(&app, json!({ "type": "vn", "time": 30, "mediaId": "v2", "date": old })).await;
    for (titles, hours, days) in [("vn:v1", 1, 1), ("vn:v2", 1, 3), ("vn:v1,vn:v2", 2, 10), ("anime:v1", 0, 1)] {
        let totals = get(&app, &format!("/users/learner/stats?titles={titles}")).await["totals"].clone();
        assert_eq!((&totals["totalTimeHours"], &totals["dayCount"]), (&json!(hours), &json!(days)), "{titles}");
    }
    let row = get(&app, "/users/learner/gantt?titles=vn:v2").await;
    assert_eq!((row.as_array().unwrap().len(), &row[0]["mediaId"]), (1, &json!("v2")));

    for query in ["timeRange=never", "type=nothing", "start=soon", "timezone=Moon"] {
        assert_eq!(call(&app, "GET", &format!("/users/learner/stats?{query}"), json!({})).await.0, 400, "{query}");
    }

    let timeline = get(&app, "/users/learner/gantt?titles=vn:v1").await;
    assert_eq!((&timeline[0]["title"], &timeline[0]["activeDates"]), (&json!("本"), &json!([day(0)])));
    let list = get(&app, "/users/learner/immersionlist").await;
    assert_eq!((&list["vn"][0]["totalChars"], &list["vn"][0]["mediaStatus"]), (&json!(9000), &json!("in_progress")));
    assert_eq!(get(&app, "/users/learner/immersionlist/stats").await["readingSpeed"]["charsPerHour"], 9000);
}

#[tokio::test]
async fn counts_24_minutes_for_each_episode_without_a_time() {
    let app = new_server();
    let goal = call(&app, "POST", "/goals/daily", json!({ "type": "time", "target": 100 })).await;
    assert!(goal.0 < 300, "{goal:?}");
    for kind in ["anime", "tv show"] {
        add(&app, json!({ "type": kind, "episodes": 2 })).await;
    }
    let stats = get(&app, "/users/learner/stats?timeRange=total").await;
    assert_eq!((&stats["totals"]["totalTimeHours"], &stats["totals"]["untrackedCount"]), (&json!(1.6), &json!(0)));
    assert_eq!(get(&app, "/goals/daily/learner").await["todayProgress"]["time"], 96);
}

#[tokio::test]
async fn a_log_without_a_known_date_is_in_no_period() {
    let app = new_server();
    let hour = json!({ "type": "time", "target": 60 });
    assert_eq!(call(&app, "POST", "/goals/daily", hour).await.0, 201);
    let long = json!({ "type": "time", "totalTarget": 6000, "startDate": day(0), "targetDate": day(30) });
    assert_eq!(call(&app, "POST", "/goals/long-term", long).await.0, 201);
    let media = json!({ "contentTitleNative": "猫" });
    let old = json!({ "type": "vn", "time": 1200, "chars": 90000, "mediaId": "v1", "mediaData": media, "unknownDate": true });
    add(&app, old).await;

    let goals = get(&app, "/goals/daily/learner").await;
    assert_eq!((&goals["todayProgress"]["time"], &goals["weeklyProgress"]["time"]), (&json!(0), &json!(0)));
    assert_eq!(goals["goalProgress"], json!({ (goals["goals"][0]["_id"].as_str().unwrap()): 0 }));
    let long = get(&app, "/goals/long-term/learner").await["goals"][0]["progress"].clone();
    assert_eq!((&long["totalProgress"], &long["progressToday"]), (&json!(0), &json!(0)));

    let screen = get(&app, "/logs/stats/logscreen").await;
    assert_eq!(["today", "thisWeek", "thisMonth", "total"].map(|period| screen[period]["minutes"].clone()), [0, 0, 0, 1200]);
    let query = format!("aStart={}&aEnd={}&bStart={}&bEnd={}", day(0), day(0), day(-1), day(-1));
    assert_eq!(get(&app, &format!("/insights/compare?{query}")).await["a"]["time"], 0);
    let insights = get(&app, "/insights").await;
    assert_eq!(insights["readingSpeed"]["overall"][11]["logs"], 0);

    let hours = |range: String| {
        let app = app.clone();
        async move { get(&app, &format!("/users/learner/stats?{range}")).await["totals"]["totalTimeHours"].clone() }
    };
    for range in ["timeRange=today".to_string(), "timeRange=year".into(), format!("start={}&end={}", day(0), day(0))] {
        assert_eq!(hours(range.clone()).await, 0, "{range}");
    }
    assert_eq!(hours("timeRange=total".into()).await, 20, "all time has it");
}

#[tokio::test]
async fn reports_insights_and_the_year() {
    let app = new_server();
    for _ in 0..2 {
        add(&app, json!({ "type": "vn", "time": 30, "chars": 4000 })).await;
    }
    let insights = get(&app, "/insights?compareMonths=3").await;
    assert_eq!(insights["months"].as_array().unwrap().len(), 12);
    assert_eq!(insights["readingSpeed"]["overall"][11]["charsPerHour"], 8000);
    assert_eq!(insights["readingSpeed"]["comparison"]["monthsAgo"], 3);
    let query = format!("aStart={}&aEnd={}&bStart={}&bEnd={}", day(0), day(0), day(-1), day(-1));
    let periods = get(&app, &format!("/insights/compare?{query}")).await;
    assert_eq!((&periods["a"]["time"], &periods["b"]["time"], &periods["change"]["time"]), (&json!(60), &json!(0), &Value::Null));
    let reversed = format!("/insights/compare?aStart={}&aEnd={}&bStart={}&bEnd={}", day(0), day(-1), day(0), day(0));
    assert_eq!(call(&app, "GET", &reversed, json!({})).await.1["code"], "insights.invalidPeriod");
    assert_eq!(call(&app, "PUT", "/insights/digest", json!({ "weekly": true })).await.1, json!({ "weekly": true, "monthly": false }));

    let year = get(&app, "/users/learner/wrapped").await;
    assert_eq!((&year["totals"]["time"], &year["daysActive"], &year["longestStreak"]), (&json!(60), &json!(1), &json!(1)));
    assert_eq!(year["previous"], Value::Null);
    for wrong in ["year=1999", "month=0", "month=13", "month=1.5", "month=x"] {
        assert_eq!(call(&app, "GET", &format!("/users/learner/wrapped?{wrong}"), json!({})).await.0, 400, "{wrong}");
    }
}

type Part<'a> = (&'a str, Option<&'a str>, Vec<u8>);

async fn send_form(app: &Router, parts: &[Part<'_>]) -> (u16, Value) {
    let mut body = Vec::new();
    for (name, mime, bytes) in parts {
        let file = mime.map(|mime| format!("; filename=\"file\"\r\nContent-Type: {mime}")).unwrap_or_default();
        body.extend(format!("--edge\r\nContent-Disposition: form-data; name=\"{name}\"{file}\r\n\r\n").bytes());
        body.extend(bytes);
        body.extend(b"\r\n");
    }
    body.extend(b"--edge--\r\n");
    let request = Request::put("/api/users").header("content-type", "multipart/form-data; boundary=edge");
    send(app, request.body(Body::from(body)).unwrap()).await
}

async fn send_fields(app: &Router, fields: &[(&str, &str)]) -> (u16, Value) {
    let parts: Vec<Part> = fields.iter().map(|(name, value)| (*name, None, value.as_bytes().to_vec())).collect();
    send_form(app, &parts).await
}

async fn file_status(app: &Router, url: &Value) -> u16 {
    let request = Request::get(url.as_str().unwrap()).body(Body::empty()).unwrap();
    let response = app.clone().oneshot(request).await.unwrap();
    assert!(response.headers()["content-security-policy"].to_str().unwrap().contains("sandbox"));
    response.status().as_u16()
}

#[tokio::test]
async fn changes_the_profile_and_settings() {
    let app = new_server();
    let (status, user) = send_fields(&app, &[
        ("username", "reader_1"), ("displayName", " か\u{3099}く\u{202e}\u{3000} せい "), ("about", "hello"),
        ("timezone", "America/Sao_Paulo"), ("weekStartsOn", "0"), ("dayStartHour", "4"), ("blurAdultContent", "false"),
    ]).await;
    assert_eq!(status, 200, "{user}");
    assert_eq!((&user["username"], &user["displayName"]), (&json!("reader_1"), &json!("がく せい")));
    let settings = &get(&app, "/users/reader_1").await["settings"];
    assert_eq!((&settings["timezone"], &settings["dayStartHour"]), (&json!("America/Sao_Paulo"), &json!(4)));
    assert_eq!((&settings["weekStartsOn"], &settings["blurAdultContent"]), (&json!(0), &json!(false)));
    for (field, value, code) in [
        ("username", "a b", "user.usernameInvalid"),
        ("username", "deleted", "user.usernameTaken"),
        ("timezone", "Moon", "user.invalidTimezone"),
        ("dayStartHour", "13", "common.validationError"),
        ("discordId", "12", "user.invalidDiscordId"),
    ] {
        let (status, error) = send_fields(&app, &[("about", "changed"), (field, value)]).await;
        assert_eq!((status, &error["code"]), (400, &json!(code)), "{field}");
    }
    assert_eq!(get(&app, "/users/me").await["about"], "hello", "a wrong field saves nothing");
}

#[tokio::test]
async fn replaces_and_removes_images() {
    let app = new_server();
    let png = || ("avatar", Some("image/png"), b"first".to_vec());
    let first = send_form(&app, &[png()]).await.1["avatar"].clone();
    assert_eq!(file_status(&app, &first).await, 200);
    let second = send_form(&app, &[png()]).await.1["avatar"].clone();
    assert_eq!((file_status(&app, &first).await, file_status(&app, &second).await), (404, 200));

    let wrong = [png(), ("dayStartHour", None, b"99".to_vec())];
    assert_eq!(send_form(&app, &wrong).await.0, 400);
    assert_eq!(get(&app, "/users/me").await["avatar"], second);
    for (parts, code) in [
        (vec![("avatar", Some("text/html"), vec![1])], "upload.invalidImageType"),
        (vec![("avatar", Some("image/png"), vec![0; 8 * 1024 * 1024 + 1])], "upload.fileTooLarge"),
        (vec![("avatar", Some("image/png"), vec![0; 18 * 1024 * 1024])], "upload.fileTooLarge"),
        (vec![png(), ("removeAvatar", None, b"true".to_vec())], "upload.avatarRemoveWithUpload"),
        (vec![("bannerCrop", None, br#"{"x":0,"y":0,"width":1,"height":1}"#.to_vec())], "upload.bannerCropWithoutFile"),
    ] {
        let (status, error) = send_form(&app, &parts).await;
        assert_eq!((status, &error["code"]), (400, &json!(code)));
    }
    assert_eq!(send_fields(&app, &[("removeAvatar", "true")]).await.1["avatar"], "");
    assert_eq!(file_status(&app, &second).await, 404);
}

#[tokio::test]
async fn saves_layouts_and_customization() {
    let app = new_server();
    let layout = json!([{ "id": "totals", "visible": true, "cards": [{ "id": "totalXp", "visible": false }] }]);
    assert_eq!(call(&app, "PATCH", "/users/settings/stats-layout", json!({ "layout": layout })).await.0, 200);
    let widgets = json!([{ "id": "about", "visible": false }]);
    assert_eq!(call(&app, "PATCH", "/users/settings/profile-layout", json!({ "layout": widgets })).await.0, 200);
    let blocks = json!([{ "id": "waiting", "visible": false }, { "id": "today", "visible": true }]);
    assert_eq!(call(&app, "PATCH", "/users/settings/home-layout", json!({ "layout": blocks })).await.0, 200);
    assert_eq!(get(&app, "/users/me").await["settings"]["homeLayout"], blocks);
    assert_eq!(call(&app, "PATCH", "/users/settings/home-layout", json!({ "layout": widgets })).await.0, 400, "a block of the profile");
    let split = |parts: Value| call(&app, "PUT", "/users/settings/week-split", json!({ "parts": parts }));
    assert_eq!(split(json!({ "zh-TW": 30, "ja": 30, "stem": 40, "en": 0 })).await.0, 200);
    let saved = json!({ "zh": 30, "ja": 30, "stem": 40 });
    assert_eq!(get(&app, "/users/me").await["settings"]["weekSplit"], saved);
    for wrong in [json!({ "ja": 60, "stem": 30 }), json!({ "ja": 101, "stem": -1 }), json!({ "books": 100 }), json!({ "ja": 99.5 }), json!([])] {
        let (status, error) = split(wrong.clone()).await;
        assert_eq!((status, &error["code"]), (400, &json!("user.invalidWeekSplit")), "{wrong}");
    }
    assert_eq!(get(&app, "/users/me").await["settings"]["weekSplit"], saved, "an error changes nothing");
    assert_eq!(split(json!({})).await, (200, json!({ "weekSplit": {} })));
    let twice = json!({ "layout": [widgets[0], widgets[0]] });
    assert_eq!(call(&app, "PATCH", "/users/settings/profile-layout", twice).await.1["code"], "layout.duplicateWidgetId");
    let change = json!({ "avatarFrame": "petals", "frameColor1": "#AABBCC", "signatureStat": "logs" });
    let (_, saved) = call(&app, "PATCH", "/users/me/customization", change).await;
    assert_eq!((&saved["customization"]["avatarFrame"], &saved["customization"]["frameColor1"]), (&json!("petals"), &json!("#aabbcc")));
    for (body, status) in [
        (json!({ "avatarFrame": "gold" }), 400),
        (json!({ "frameColor1": "red" }), 400),
        (json!({ "profileAccent": "custom" }), 400),
        (json!({ "equippedTitle": "king" }), 403),
    ] {
        assert_eq!(call(&app, "PATCH", "/users/me/customization", body.clone()).await.0, status, "{body}");
    }

    let profile = get(&app, "/users/learner").await;
    assert_eq!((&profile["statsLayout"], &profile["profileLayout"]), (&layout, &widgets));
    assert_eq!(profile["signature"], json!({ "stat": "logs", "value": 0 }));
}

#[tokio::test]
async fn hides_titles_and_keeps_favorites() {
    let app = new_server();
    let media = json!({ "contentTitleNative": "猫" });
    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "7", "mediaData": media })).await;
    let hide = |action: &'static str| call(&app, "PATCH", "/users/settings/hidden-media", json!({ "action": action, "mediaId": "7" }));
    assert_eq!(hide("add").await.1["hiddenRecentMedia"], json!(["7"]));
    assert_eq!(get(&app, "/users/learner/recentlogs").await, json!([]));
    assert_eq!(get(&app, "/users/settings/hidden-media").await[0]["title"]["contentTitleNative"], "猫");
    assert_eq!(hide("remove").await.1["hiddenRecentMedia"], json!([]));
    let favorite = json!({ "favorites": [{ "mediaId": "7", "mediaType": "anime", "note": " good " }] });
    let (_, favorites) = call(&app, "PATCH", "/users/favorites", favorite).await;
    assert_eq!((&favorites["favorites"][0]["note"], &favorites["favorites"][0]["media"]["contentId"]), (&json!("good"), &json!("7")));
}

#[tokio::test]
async fn refuses_pages_of_other_sites() {
    let app = new_server();
    for (name, value, status) in [
        ("host", "localhost:3000", 200),
        ("host", "192.168.0.5:3000", 200),
        ("host", "evil.example", 403),
        ("origin", "http://localhost:5173", 200),
        ("origin", "http://tauri.localhost", 200),
        ("origin", "https://evil.example", 403),
        ("origin", "https://localhost.evil.example", 403),
        ("origin", "null", 403),
    ] {
        let request = Request::get("/api/users/me").header(name, value).body(Body::empty()).unwrap();
        assert_eq!(send(&app, request).await.0, status, "{name}: {value}");
    }
}

#[tokio::test]
async fn keeps_the_data_after_a_restart() {
    let file = std::env::temp_dir().join(format!("nihongotracker-{}.db", nihongotracker::log::new_id()));
    let app = server(Store::open(&file).unwrap());
    let before = add(&app, json!({ "type": "vn", "time": 12.5, "chars": 2000, "mediaId": "v2", "mediaData": { "contentTitleNative": "空" } })).await;
    let user = get(&app, "/users/me").await;
    drop(app);
    // SQLite removes this file when the last connection closes.
    assert!(!std::path::Path::new(&format!("{}-wal", file.display())).exists(), "something still holds the database");
    let app = server(Store::open(&file).unwrap());
    assert_eq!(get(&app, "/users/me").await["_id"], user["_id"]);
    let log = get(&app, "/users/learner/logs").await[0].clone();
    for field in ["_id", "date", "time", "xp", "xpBreakdown", "chars"] {
        assert_eq!(log[field], before[field], "{field}");
    }
    assert_eq!(log["media"]["title"]["contentTitleNative"], "空");
    for end in ["", "-wal", "-shm"] {
        let _ = std::fs::remove_file(format!("{}{end}", file.display()));
    }
}
