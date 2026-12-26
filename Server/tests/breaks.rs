//! Breaks from the study, and the timer that a page reports.
use crate::common::{call, get, new_server, send};
use axum::body::Body;
use axum::http::Request;
use serde_json::json;

#[tokio::test]
async fn a_break_lasts_until_the_timer_runs_again() {
    let page = new_server();
    let state = get(&page, "/breaks").await;
    assert_eq!(state, json!({ "minutes": 50, "studiedSeconds": 0, "isDue": false, "restingSince": null }));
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
