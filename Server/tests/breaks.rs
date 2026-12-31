//! Breaks from the study, and the timer that a page reports.
use crate::common::{app_with, call, get, new_server, send};
use axum::body::Body;
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use nihongotracker::timer_mark::TimerMark;
use axum::http::Request;
use serde_json::json;

#[tokio::test]
async fn a_break_lasts_until_the_timer_runs_again() {
    let page = new_server();
    let state = get(&page, "/breaks").await;
    assert_eq!(state, json!({ "minutes": 50, "studiedSeconds": 0, "isDue": false, "restingSince": null, "crash": null }));
    assert_eq!(call(&page, "PUT", "/breaks/timer", json!({ "running": true })).await.0, 200);
    assert!(call(&page, "POST", "/breaks/start", json!({})).await.1["restingSince"].is_string());
    // The page saw the break and paused its timer.
    call(&page, "PUT", "/breaks/timer", json!({ "running": false })).await;
    assert!(get(&page, "/breaks").await["restingSince"].is_string());
    let (_, state) = call(&page, "PUT", "/breaks/timer", json!({ "running": true })).await;
    assert_eq!(state["restingSince"], json!(null));

    call(&page, "POST", "/breaks/start", json!({})).await;
    assert_eq!(call(&page, "POST", "/breaks/end", json!({})).await.1["restingSince"], json!(null));
    assert_eq!(call(&page, "PUT", "/breaks/timer", json!({})).await.0, 400);
}

#[tokio::test]
async fn the_user_sets_the_time() {
    let page = new_server();
    let (status, state) = call(&page, "PUT", "/breaks/settings", json!({ "minutes": 25 })).await;
    assert_eq!((status, &state["minutes"]), (200, &json!(25)));
    let (status, error) = call(&page, "PUT", "/breaks/settings", json!({ "minutes": 1000 })).await;
    assert_eq!((status, &error["code"]), (400, &json!("breaks.invalidMinutes")));
    call(&page, "PUT", "/breaks/settings", json!({ "minutes": null })).await;
    assert_eq!(get(&page, "/breaks").await["minutes"], json!(null));
}

#[tokio::test]
async fn other_programs_cannot_start_a_break() {
    let page = new_server();
    let request = Request::post("/api/breaks/start").header("origin", "https://example.com");
    assert_eq!(send(&page, request.body(Body::empty()).unwrap()).await.0, 403);
}

#[tokio::test]
async fn a_crash_shows_until_the_owner_answers() {
    let folder = std::env::temp_dir().join("nihongotracker-tests").join(nihongotracker::log::new_id());
    let start = chrono::Utc::now() - chrono::Duration::hours(1);
    let page = || {
        let app = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
        router(app.with_timer_mark(TimerMark::open(&folder, chrono::Utc::now())), None)
    };
    TimerMark::open(&folder, start).set(true, start);

    let first = page();
    let (_, state) = call(&first, "PUT", "/breaks/timer", json!({ "running": true })).await;
    assert_eq!(state["crash"]["at"], json!(nihongotracker::log::date_text(&start)));
    call(&first, "PUT", "/breaks/timer", json!({ "running": false })).await;
    assert!(get(&first, "/breaks").await["crash"].is_object());
    assert_eq!(call(&first, "DELETE", "/breaks/crash", json!({})).await.1["crash"], json!(null));
    assert_eq!(get(&page(), "/breaks").await["crash"], json!(null), "the timer was paused");
    std::fs::remove_dir_all(folder).unwrap();
}
