//! Programs that open titles, and the play sessions of the focus tracker.

use axum::body::Body;
use axum::http::Request;
use crate::common::{call, get, new_server, send};
use serde_json::{json, Value};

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
async fn a_program_has_the_mark_of_the_cover() {
    let page = new_server();
    let program = if cfg!(windows) { "C:\\Windows\\System32\\whoami.exe" } else { "/bin/true" };
    let marks = async |media: serde_json::Value| {
        call(&page, "PUT", "/programs/vn/v1", json!({ "path": program, "media": media })).await;
        let media = get(&page, "/programs").await[0]["media"].clone();
        (media["isAdult"] == true, media["isAdultImage"] == true)
    };
    assert_eq!(marks(json!({ "isAdult": true, "isAdultImage": false })).await, (true, false));
    assert_eq!(marks(json!({ "isAdult": false, "isAdultImage": true })).await, (false, true));
    assert_eq!(marks(json!({ "isAdult": true })).await, (true, true), "an old program hides its cover");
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
    assert_eq!(get(&page, "/programs/ignored").await, json!([]));
    let gone = json!({ "id": "c:\\games\\game.exe", "ignored": true });
    assert_eq!(call(&page, "PUT", "/programs/ignored", gone).await.0, 204);
    assert_eq!(call(&page, "PUT", "/programs/ignored", json!({ "ignored": true })).await.0, 400);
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

#[tokio::test]
async fn shows_what_is_on_the_disk() {
    let page = new_server();
    let root = std::env::temp_dir().join(format!("nihongotracker-disk-{}", nihongotracker::log::new_id()));
    std::fs::create_dir_all(root.join("bin")).unwrap();
    std::fs::write(root.join("bin").join("game.exe"), vec![0; 300]).unwrap();
    std::fs::write(root.join("data.arc"), vec![0; 700]).unwrap();
    let path = root.join("bin").join("game.exe").display().to_string();
    let link = |id: &'static str, body: serde_json::Value| {
        let page = page.clone();
        async move { call(&page, "PUT", &format!("/programs/vn/{id}"), body).await }
    };
    assert_eq!(link("v1", json!({ "path": path, "folder": "games" })).await.1["code"], "programs.invalidFolder");
    link("v1", json!({ "path": path, "folder": root.display().to_string() })).await;
    let (_, kept) = link("v1", json!({ "path": path })).await;
    assert_eq!(kept["folder"], json!(root.display().to_string()), "a request without the field keeps it");
    link("v2", json!({ "path": root.join("gone").join("game.exe").display().to_string() })).await;
    link("v3", json!({ "path": "steam://rungameid/1", "track": false })).await;
    call(&page, "POST", "/users/media/status", json!({ "mediaId": "v1", "type": "vn", "status": "completed" })).await;

    let mut disk = get(&page, "/programs/disk").await;
    for _ in 0..100 {
        if disk["isCounting"] == false {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
        disk = get(&page, "/programs/disk").await;
    }
    let of = |id: &str| disk["programs"].as_array().unwrap().iter().find(|program| program["_id"] == id).unwrap().clone();
    let first = of("vn:v1");
    assert_eq!((&first["state"], &first["bytes"], &first["isFinished"]), (&json!("installed"), &json!(1000), &json!(true)));
    assert_eq!((&of("vn:v2")["state"], &of("vn:v2")["bytes"]), (&json!("missing"), &json!(null)));
    assert_eq!((&of("vn:v3")["state"], &of("vn:v3")["folder"]), (&json!("unknown"), &json!(null)));
    assert_eq!(disk["totalBytes"], 1000);

    let (status, error) = call(&page, "POST", "/programs/vn/v2/open-folder", json!({})).await;
    assert_eq!((status, &error["code"]), (404, &json!("programs.missing")));
    assert_eq!(call(&page, "POST", "/programs/vn/v9/open-folder", json!({})).await.0, 404);
    std::fs::remove_dir_all(&root).unwrap();
}

#[tokio::test]
async fn starts_a_game_without_meikipop() {
    let page = new_server();
    let program = if cfg!(windows) { "C:\\Windows\\System32\\whoami.exe" } else { "/bin/true" };
    let (_, linked) = call(&page, "PUT", "/programs/vn/v1", json!({ "path": program })).await;
    assert_eq!(linked["meikipop"], true, "it is on for a new program");
    let (_, launched) = call(&page, "POST", "/programs/vn/v1/launch", json!({})).await;
    assert_eq!(launched["meikipopError"], json!(null), "a computer without meikipop has no problem");
    let folder = std::env::temp_dir().join(format!("nihongotracker-meikipop-{}", nihongotracker::log::new_id()));
    std::fs::create_dir_all(&folder).unwrap();
    let meikipop = folder.join("meikipop-test.exe");
    let path = meikipop.display().to_string();
    assert_eq!(call(&page, "PUT", "/programs/meikipop", json!({ "path": path })).await.0, 404, "the file is not there");
    std::fs::write(&meikipop, "no program").unwrap();
    assert_eq!(call(&page, "PUT", "/programs/meikipop", json!({ "path": path })).await.0, 204);
    assert_eq!(get(&page, "/programs/status").await["meikipop"], json!(path));
    std::fs::remove_dir_all(&folder).unwrap();

    let (status, launched) = call(&page, "POST", "/programs/vn/v1/launch", json!({})).await;
    assert_eq!(status, 200, "the game starts anyway: {launched}");
    assert!(launched["meikipopError"].as_str().unwrap().contains("does not exist"), "{launched}");
    assert_eq!(get(&page, "/programs/vn/v1").await["meikipopError"], json!(null), "the problem is not saved");

    assert_eq!(call(&page, "PUT", "/programs/vn/v1/meikipop", json!({ "on": false })).await.0, 200);
    let (_, kept) = call(&page, "PUT", "/programs/vn/v1", json!({ "path": program })).await;
    assert_eq!(kept["meikipop"], false, "a request without the field keeps the choice");
    let (_, launched) = call(&page, "POST", "/programs/vn/v1/launch", json!({})).await;
    assert_eq!(launched["meikipopError"], json!(null));
    assert_eq!(call(&page, "PUT", "/programs/meikipop", json!({ "path": "" })).await.0, 204);
    assert_eq!(get(&page, "/programs/status").await["meikipop"], json!(null));
}

#[tokio::test]
async fn the_library_has_entries_with_and_without_a_program() {
    let page = new_server();
    let program = if cfg!(windows) { "C:\\Windows\\System32\\whoami.exe" } else { "/bin/true" };
    call(&page, "PUT", "/programs/vn/v1", json!({ "path": program })).await;
    let planned = json!({ "type": "custom", "name": "Kanon", "logType": "vn", "link": "magnet:?xt=urn:btih:1" });
    let (status, added) = call(&page, "POST", "/library", planned.clone()).await;
    assert_eq!((status, &added["program"]), (201, &json!(null)), "{added}");
    assert_eq!(call(&page, "POST", "/library", planned).await.0, 409);
    assert_eq!(call(&page, "POST", "/library", json!({ "type": "vn", "mediaId": "v2", "link": "a.exe" })).await.1["code"], "library.invalidLink");
    let all = get(&page, "/library").await;
    assert_eq!(all.as_array().unwrap().len(), 2);
    assert_eq!(get(&page, "/programs").await.as_array().unwrap().len(), 1, "only the linked program can start");

    let place = format!("/library/custom/{}", added["mediaId"].as_str().unwrap());
    let (_, changed) = call(&page, "PUT", &place, json!({ "program": { "path": program } })).await;
    assert_eq!(changed["link"], "magnet:?xt=urn:btih:1");
    assert_eq!(changed["program"]["path"], program);
    assert_eq!(call(&page, "POST", "/library/vn/v1/open-link", json!({})).await.1["code"], "library.noLink");

    assert_eq!(call(&page, "DELETE", "/programs/vn/v1", json!({})).await.0, 204);
    assert_eq!(get(&page, "/library/vn/v1").await["program"], json!(null), "the entry stays");
    assert_eq!(call(&page, "DELETE", "/library/vn/v1", json!({})).await.0, 204);
    assert_eq!(get(&page, "/library/vn/v1").await, json!(null));
    assert_eq!(call(&page, "DELETE", "/library/vn/v1", json!({})).await.0, 404);

    let request = Request::get("/api/library").header("origin", "https://example.com");
    assert_eq!(send(&page, request.body(Body::empty()).unwrap()).await.0, 403);
}

#[tokio::test]
async fn copies_the_saves_of_a_closed_game() {
    let app = crate::common::app_with(
        nihongotracker::store::Store::in_memory().unwrap(),
        Default::default(),
        nihongotracker::catalogue::Catalogue::in_memory(),
    );
    let page = nihongotracker::api::router(app.clone(), None);
    let root = std::env::temp_dir().join(format!("nihongotracker-game-saves-{}", nihongotracker::log::new_id()));
    let saves = root.join("savedata");
    std::fs::create_dir_all(&saves).unwrap();
    std::fs::write(saves.join("1.sav"), "first").unwrap();
    // The ID is new each time, because the tests share a data folder.
    let place = format!("/programs/vn/{}", nihongotracker::log::new_id());
    let path = root.join("nihongotracker-test-game.exe");
    std::fs::write(&path, "").unwrap();
    let body = json!({ "path": path.display().to_string() });
    call(&page, "PUT", &place, body.clone()).await;
    assert_eq!(call(&page, "POST", &format!("{place}/saves"), json!({})).await.1["code"], "saves.noFolder");
    let suggested = call(&page, "POST", "/programs/suggest-saves", body.clone()).await.1;
    assert_eq!(suggested[0], json!(saves.display().to_string()));
    let with_folder = json!({ "path": path.display().to_string(), "savesFolder": suggested[0] });
    call(&page, "PUT", &place, with_folder).await;
    let (_, kept) = call(&page, "PUT", &place, body).await;
    assert_eq!(kept["savesFolder"], suggested[0], "a request without the field keeps the folder");

    app.watch_all_saves();
    app.copy_closed_saves();
    app.watch_all_saves();
    app.copy_closed_saves();
    let list = get(&page, &format!("{place}/saves")).await;
    assert_eq!(list["copies"].as_array().unwrap().len(), 1, "{list}");
    std::fs::write(saves.join("1.sav"), "second").unwrap();
    let (_, second) = call(&page, "POST", &format!("{place}/saves"), json!({})).await;
    assert_eq!((&second["made"], second["copies"].as_array().unwrap().len()), (&json!(true), 2));

    let name = list["copies"][0]["name"].as_str().unwrap();
    assert_eq!(call(&page, "POST", &format!("{place}/saves/{name}/restore"), json!({})).await.0, 204);
    assert_eq!(std::fs::read_to_string(saves.join("1.sav")).unwrap(), "first");
    assert_eq!(call(&page, "POST", &format!("{place}/saves/..%2F..%2Fx/restore"), json!({})).await.0, 404);

    let system = root.join("system.dat").display().to_string();
    std::fs::write(&system, "system").unwrap();
    let with_files = |files: Value| json!({ "path": path.display().to_string(), "savesFolder": "", "savesFiles": files });
    let (_, program) = call(&page, "PUT", &place, with_files(json!([system, "", format!("\"{system}\"")]))).await;
    assert_eq!((&program["savesFolder"], &program["savesFiles"]), (&Value::Null, &json!([system])));
    let (_, kept) = call(&page, "PUT", &place, json!({ "path": path.display().to_string() })).await;
    assert_eq!(kept["savesFiles"], json!([system]), "a request without the field keeps the files");
    app.watch_all_saves();
    app.copy_closed_saves();
    let list = get(&page, &format!("{place}/saves")).await;
    assert_eq!((&list["folder"], &list["chosen"]), (&Value::Null, &json!([system])));
    assert_eq!(list["copies"][0]["chosen"], json!([system]));
    for wrong in ["save.dat".to_string(), saves.display().to_string()] {
        assert_eq!(call(&page, "PUT", &place, with_files(json!([wrong]))).await.1["code"], "programs.invalidSaveFile");
    }
    std::fs::remove_dir_all(&root).unwrap();
}
