use axum::body::Body;
use axum::http::Request;
use axum::Router;
use chrono::{Duration, Utc};
use http_body_util::BodyExt;
use nihongotracker::api::{router, App};
use nihongotracker::log::date_text;
use nihongotracker::store::Store;
use nihongotracker::user::ensure_owner;
use serde_json::{json, Value};
use tower::ServiceExt;

fn server(mut store: Store) -> Router {
    ensure_owner(&mut store, None).unwrap();
    router(App::new(store), None)
}

fn new_server() -> Router {
    server(Store::in_memory().unwrap())
}

async fn send(app: &Router, request: Request<Body>) -> (u16, Value) {
    let response = app.clone().oneshot(request).await.unwrap();
    let status = response.status().as_u16();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    (status, if bytes.is_empty() { Value::Null } else { serde_json::from_slice(&bytes).unwrap() })
}

async fn call(app: &Router, method: &str, path: &str, body: Value) -> (u16, Value) {
    let request = Request::builder().method(method).uri(format!("/api{path}")).header("content-type", "application/json");
    send(app, request.body(Body::from(body.to_string())).unwrap()).await
}

async fn get(app: &Router, path: &str) -> Value {
    let (status, body) = send(app, Request::get(format!("/api{path}")).body(Body::empty()).unwrap()).await;
    assert_eq!(status, 200, "{path}: {body}");
    body
}

async fn add(app: &Router, body: Value) -> Value {
    let (status, log) = call(app, "POST", "/logs", body).await;
    assert_eq!(status, 200, "{log}");
    log
}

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
    let app = new_server();
    let body = json!({ "type": "anime", "episodes": 12, "mediaId": "7", "mediaData": { "contentTitleNative": "猫", "episodes": 12 } });
    let log = add(&app, body).await;
    let list = get(&app, "/users/learner/logs").await;
    assert_eq!((&list[0]["media"]["contentId"], &list[0]["description"]), (&json!("7"), &json!("猫")));
    assert_eq!(get(&app, "/users/learner/recentlogs").await, json!([]), "a finished title is not recent");

    let path = format!("/logs/{}", log["_id"].as_str().unwrap());
    call(&app, "PATCH", &path, json!({ "episodes": 3 })).await;
    assert_eq!(get(&app, "/users/learner/recentlogs").await[0]["media"]["title"]["contentTitleNative"], "猫");
    call(&app, "PATCH", &path, json!({ "mediaId": null })).await;
    call(&app, "PATCH", &path, json!({ "mediaId": "7" })).await;
    assert!(get(&app, "/users/learner/logs").await[0].get("media").is_none(), "the title was removed");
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
