//! Programs that open titles, and the play sessions of the focus tracker.
mod common;

use axum::body::Body;
use axum::http::Request;
use common::{call, get, new_server, send};
use serde_json::json;

#[tokio::test]
async fn links_launches_and_unlinks_a_program() {
    let page = new_server();
    assert_eq!(get(&page, "/programs/vn/v1").await, json!(null));

    let (status, _) = call(&page, "PUT", "/programs/vn/v1", json!({ "path": "true" })).await;
    assert_eq!(status, 400, "a relative path is not valid");
    let program = if cfg!(windows) { "C:\\Windows\\System32\\whoami.exe" } else { "/bin/true" };
    let body = json!({ "path": program, "media": { "title": { "contentTitleNative": "テスト" }, "contentImage": "x.jpg" } });
    let (status, linked) = call(&page, "PUT", "/programs/vn/v1", body).await;
    assert_eq!(status, 200, "{linked}");
    assert_eq!(linked["processName"], if cfg!(windows) { "whoami.exe" } else { "true" });
    assert_eq!(get(&page, "/programs").await[0]["media"]["title"]["contentTitleNative"], "テスト");

    let (status, launched) = call(&page, "POST", "/programs/vn/v1/launch", json!({})).await;
    assert_eq!(status, 200, "{launched}");
    assert!(launched["launchedAt"].is_string());

    let (status, _) = call(&page, "PUT", "/programs/vn/v2", json!({ "path": "/missing/game.exe" })).await;
    assert_eq!(status, 200);
    let (status, error) = call(&page, "POST", "/programs/vn/v2/launch", json!({})).await;
    assert_eq!((status, &error["code"]), (404, &json!("programs.missing")));

    let (status, _) = call(&page, "DELETE", "/programs/vn/v1", json!({})).await;
    assert_eq!(status, 204);
    assert_eq!(get(&page, "/programs/vn/v1").await, json!(null));
    assert_eq!(get(&page, "/play-sessions").await, json!([]));
}

#[tokio::test]
async fn other_sites_cannot_start_programs() {
    let page = new_server();
    let request = Request::post("/api/programs/vn/v1/launch").header("origin", "https://example.com");
    let (status, _) = send(&page, request.body(Body::empty()).unwrap()).await;
    assert_eq!(status, 403);
}

#[tokio::test]
async fn ignores_and_restores_programs() {
    let page = new_server();
    assert_eq!(get(&page, "/programs/detected").await, json!([]));
    let (status, _) = call(&page, "POST", "/programs/ignored", json!({ "id": "C:/Apps/Reader.exe" })).await;
    assert_eq!(status, 204);
    let ignored = get(&page, "/programs/ignored").await;
    assert_eq!((&ignored[0]["_id"], &ignored[0]["process"]), (&json!("c:\\apps\\reader.exe"), &json!("reader.exe")));
    let (status, _) = call(&page, "DELETE", "/programs/ignored", json!({ "id": "c:\\apps\\reader.exe" })).await;
    assert_eq!(status, 204);
    assert_eq!(get(&page, "/programs/ignored").await, json!([]));
}
