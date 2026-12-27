//! Programs that open titles, and the play sessions of the focus tracker.

use axum::body::Body;
use axum::http::Request;
use crate::common::{call, get, new_server, send};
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

    let missing = if cfg!(windows) { "C:\\missing\\game.exe" } else { "/missing/game.exe" };
    let (status, _) = call(&page, "PUT", "/programs/vn/v2", json!({ "path": missing })).await;
    assert_eq!(status, 200);
    let (status, error) = call(&page, "POST", "/programs/vn/v2/launch", json!({})).await;
    assert_eq!((status, &error["code"]), (404, &json!("programs.missing")));

    let (status, _) = call(&page, "DELETE", "/programs/vn/v1", json!({})).await;
    assert_eq!(status, 204);
    assert_eq!(get(&page, "/programs/vn/v1").await, json!(null));
    assert_eq!(get(&page, "/play-sessions").await, json!([]));
    assert_eq!(get(&page, "/play-sessions/current").await, json!(null));
}

#[tokio::test]
async fn other_sites_cannot_start_programs() {
    let page = new_server();
    let request = Request::post("/api/programs/vn/v1/launch").header("origin", "https://example.com");
    let (status, _) = send(&page, request.body(Body::empty()).unwrap()).await;
    assert_eq!(status, 403);
}

#[tokio::test]
async fn characters_need_a_session_and_make_no_log() {
    let page = new_server();
    let body = json!({ "path": "/games/game.exe", "characters": 10 });
    let (status, answer) = call(&page, "POST", "/play-sessions/characters", body).await;
    assert_eq!((status, answer), (200, json!({ "added": false })));
    let (status, _) = call(&page, "POST", "/play-sessions/characters", json!({ "path": "" })).await;
    assert_eq!(status, 400);
    assert_eq!(get(&page, "/play-sessions").await, json!([]));
}

#[tokio::test]
async fn starts_without_detected_games() {
    let page = new_server();
    assert_eq!(get(&page, "/programs/detected").await, json!([]));
}

#[tokio::test]
async fn finds_the_games_of_a_folder() {
    let page = new_server();
    assert_eq!(get(&page, "/programs/games").await, json!({ "folder": null, "exists": false, "games": [] }));
    let (status, error) = call(&page, "PUT", "/programs/games", json!({ "folder": "games" })).await;
    assert_eq!((status, &error["code"]), (400, &json!("programs.folderNotFound")));

    let root = std::env::temp_dir().join(format!("nihongotracker-games-{}", nihongotracker::log::new_id()));
    for file in ["[Key] Air/air.exe", "[Key] Air/config.exe", "Kanon/kanon.exe"] {
        std::fs::create_dir_all(root.join(file).parent().unwrap()).unwrap();
        std::fs::write(root.join(file), "x").unwrap();
    }
    let folder = root.display().to_string();
    assert_eq!(call(&page, "PUT", "/programs/games", json!({ "folder": folder })).await.0, 204);
    let path = root.join("Kanon").join("kanon.exe").display().to_string();
    assert_eq!(call(&page, "PUT", "/programs/vn/v33", json!({ "path": path })).await.0, 200);
    let found = get(&page, "/programs/games").await;
    let games = found["games"].as_array().unwrap();
    assert_eq!((games.len(), &found["exists"]), (2, &json!(true)));
    let air = games.iter().find(|game| game["query"] == "Air").unwrap();
    assert!(air["programs"][0].as_str().unwrap().ends_with("air.exe"), "{air}");
    assert_eq!((air["programs"].as_array().unwrap().len(), &air["linked"]), (2, &json!(null)));
    let kanon = games.iter().find(|game| game["name"] == "Kanon").unwrap();
    assert_eq!((&kanon["linked"], &kanon["programs"][0]), (&json!("vn:v33"), &json!(path)));

    std::fs::remove_dir_all(&root).unwrap();
    let gone = get(&page, "/programs/games").await;
    assert_eq!((&gone["folder"], &gone["exists"]), (&json!(folder), &json!(false)));
}
