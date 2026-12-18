//! The catalogue of popular titles, the AniList sync, and the VNDB import.
mod common;

use std::fs;

use axum::body::Body;
use axum::http::Request;
use axum::Router;
use chrono::{Duration, Utc};
use common::sources::Sources;
use common::{add, app_with, call, get, server_with};
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::{date_text, new_id};
use nihongotracker::store::Store;
use serde_json::{json, Value};
use tower::ServiceExt;

async fn online() -> (Sources, App, Router) {
    let (sources, config) = Sources::start().await;
    let app = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    (sources, app.clone(), router(app, None))
}

fn ids(list: &Value) -> Vec<&str> {
    list.as_array().unwrap().iter().map(|item| item["contentId"].as_str().unwrap()).collect()
}

#[tokio::test]
async fn fills_the_catalogue_once_a_week() {
    let (sources, config) = Sources::start().await;
    let file = std::env::temp_dir().join(format!("nihongotracker-{}", new_id())).join("catalogue.db");
    let open = || app_with(Store::in_memory().unwrap(), config.clone(), Catalogue::open(&file));
    let app = open();
    // AniList is busy at first, and VNDB refuses a request for two VNs as too large.
    sources.refuse("TRENDING_DESC", 429);
    sources.refuse("va.staff", 400);
    app.refresh_catalogue().await;
    let page = router(app.clone(), None);
    let found = get(&page, "/media/browse").await;
    assert_eq!(ids(&found["items"]), ["3", "jiten-70", "v1", "1", "v2"]);
    assert_eq!(ids(&get(&page, "/media/browse?sort=trending").await["items"]), ["1", "3", "v2"]);
    let easiest = get(&page, "/media/browse?sort=easiest").await;
    assert_eq!(ids(&easiest["items"]), ["v2", "3"], "the complete lists of Jiten give the difficulty");
    assert_eq!((&easiest["items"][0]["genres"], &easiest["items"][0]["rating"]), (&json!(["Drama"]), &json!(3.8)));

    // Chinese titles stay out until the user learns Chinese, and one language shows only its titles.
    let mut chinese = ids(&get(&page, "/media/browse?language=zh").await["items"]).into_iter().map(String::from).collect::<Vec<_>>();
    chinese.sort();
    assert_eq!(chinese, ["50", "51", "v2"]);
    assert!(!ids(&get(&page, "/media/browse?language=ja").await["items"]).contains(&"50"));
    call(&page, "PUT", "/users/me/immersion-languages", json!({ "languages": ["ja", "zh"] })).await;
    let both = get(&page, "/media/browse").await;
    assert!(ids(&both["items"]).contains(&"50") && ids(&both["items"]).contains(&"3"));
    let level = get(&page, "/media-recommendations/level?language=zh").await;
    assert_eq!((&level["items"], &level["languageWithoutDifficulty"]), (&json!([]), &json!(true)));
    call(&page, "PUT", "/users/me/immersion-languages", json!({ "languages": ["ja"] })).await;

    sources.take("");
    app.refresh_catalogue().await;
    assert_eq!(sources.take(""), 0, "the catalogue is new");
    let again = open();
    again.refresh_catalogue().await;
    assert_eq!(sources.take(""), 0, "the file keeps the titles and the time");
    assert_eq!(get(&router(again, None), "/media/browse").await, found);

    fs::write(&file, "damaged").unwrap();
    for end in ["-wal", "-shm"] {
        let _ = fs::remove_file(format!("{}{end}", file.display()));
    }
    assert_eq!(get(&router(open(), None), "/media/browse").await["items"], json!([]));
    let _ = fs::remove_dir_all(file.parent().unwrap());
}

#[tokio::test]
async fn a_source_that_fails_does_not_stop_the_others() {
    let (sources, app, page) = online().await;
    (0..5).for_each(|_| sources.refuse("/vndb/vn", 503));
    app.refresh_catalogue().await;
    assert_eq!(ids(&get(&page, "/media/browse?types=anime,vn").await["items"]), ["3", "1"]);
    sources.take("");
    app.refresh_catalogue().await;
    assert_eq!(sources.take("/anilist"), 0);
    assert_eq!(ids(&get(&page, "/media/browse?types=vn&sort=easiest").await["items"]), ["v2"], "Jiten runs again for new titles");
}

#[tokio::test]
async fn reads_the_taste_of_titles_outside_the_catalogue() {
    let (sources, config) = Sources::start().await;
    let page = server_with(Store::in_memory().unwrap(), config);
    add(&page, json!({ "type": "vn", "time": 60, "mediaId": "v1" })).await;
    sources.take("");
    assert_eq!(get(&page, "/media-recommendations/taste").await, json!({ "basedOn": 1, "items": [], "availableGenres": [] }));
    get(&page, "/media-recommendations/taste").await;
    assert_eq!(sources.take("va.staff"), 1, "the app keeps the features");
}

#[tokio::test]
async fn imports_a_vndb_list() {
    let (sources, _, page) = online().await;
    call(&page, "POST", "/users/media/status", json!({ "type": "vn", "mediaId": "v2", "status": "paused" })).await;
    let preview = "/users/media/vndb-import/preview";
    let (status, found) = call(&page, "POST", preview, json!({ "user": "cat" })).await;
    assert_eq!((status, &found["vndbUser"], &found["truncated"]), (200, &json!({ "id": "u5", "username": "Cat" }), &json!(false)));
    let rows: Vec<Value> = found["items"].as_array().unwrap().iter()
        .map(|item| json!([item["mediaId"], item["status"], item["state"], item["finished"], item["current"]])).collect();
    assert_eq!(json!(rows), json!([
        ["v1", "completed", "new", "2024-02-03", null], ["v2", "in_progress", "conflict", null, "paused"], ["v3", "planning", "new", null, null],
    ]));
    assert_eq!(found["items"][0]["title"]["contentTitleNative"], "物語v1");

    let import = "/users/media/vndb-import";
    let items = found["items"].clone();
    sources.refuse("/vndb/vn", 429);
    let (status, error) = call(&page, "POST", import, json!({ "items": items })).await;
    assert_eq!((status, &error["code"]), (429, &json!("vndbImport.rateLimited")));
    // VNDB does not know v3, and v2 has another status.
    let (_, result) = call(&page, "POST", import, json!({ "items": items })).await;
    assert_eq!(result, json!({ "imported": 1, "skipped": 2 }));
    let (_, result) = call(&page, "POST", import, json!({ "items": items, "overwrite": true })).await;
    assert_eq!(result, json!({ "imported": 1, "skipped": 2 }));
    let list = get(&page, "/users/learner/immersionlist").await;
    let vns: Vec<Value> = list["vn"].as_array().unwrap().iter()
        .map(|vn| json!([vn["contentId"], vn["mediaStatus"], vn["completedAt"]])).collect();
    assert_eq!(json!(vns), json!([["v1", "completed", "2024-02-03T12:00:00.000Z"], ["v2", "in_progress", null]]));

    for (user, status, code) in [("nobody", 404, "userNotFound"), ("a b", 400, "invalidUser")] {
        let (found, error) = call(&page, "POST", preview, json!({ "user": user })).await;
        assert_eq!((found, error["code"].as_str().unwrap()), (status, format!("vndbImport.{code}").as_str()));
    }
    let wrong = json!({ "items": [{ "mediaId": "v1", "status": "reading" }] });
    assert_eq!(call(&page, "POST", import, wrong).await.1["code"], "vndbImport.invalidItems");
}

/// Sends the browser through the sign-in. Returns the last address.
async fn link(page: &Router) -> String {
    let address = get(page, "/anilist/oauth/init").await["authUrl"].as_str().unwrap().to_string();
    assert!(address.contains("client_id=client") && address.contains("oauth%2Fcallback"), "{address}");
    let state = address.rsplit_once("state=").unwrap().1.to_string();
    open(page, &format!("code=abc&state={state}")).await
}

async fn open(page: &Router, query: &str) -> String {
    let request = Request::get(format!("/api/anilist/oauth/callback?{query}")).body(Body::empty()).unwrap();
    let response = page.clone().oneshot(request).await.unwrap();
    response.headers()["location"].to_str().unwrap().to_string()
}

fn entry(id: i64, status: &str, progress: &str, media: i64, minutes_ahead: i64) -> Value {
    json!({
        "id": id, "status": status, "progress": progress, "createdAt": (Utc::now() + Duration::minutes(minutes_ahead)).timestamp(),
        "media": { "id": media, "type": if media == 20 { "MANGA" } else { "ANIME" } },
    })
}

async fn synced(page: &Router) -> Vec<Value> {
    let logs = get(page, "/anilist/logs").await;
    let mut logs: Vec<Value> = logs.as_array().unwrap().iter()
        .map(|log| json!([log["anilistActivityId"], log["mediaId"], log["episodes"], log["time"]])).collect();
    logs.sort_by_key(|log| log[0].as_i64());
    logs
}

#[tokio::test]
async fn links_an_anilist_account() {
    let (_, _, page) = online().await;
    assert_eq!(get(&page, "/anilist/status").await, json!({ "linked": false }));
    assert_eq!(call(&page, "POST", "/anilist/sync", json!({})).await.1["code"], "anilist.notLinked");
    assert_eq!(open(&page, "error=access_denied").await, "/settings?anilist=error&message=missing_params");
    assert_eq!(open(&page, "code=abc&state=guess").await, "/settings?anilist=error&message=invalid_state");
    assert_eq!(link(&page).await, "/settings?anilist=success");
    let status = get(&page, "/anilist/status").await;
    assert_eq!((&status["anilistId"], &status["anilistUsername"], &status["tokenExpired"]), (&json!(77), &json!("cat"), &json!(false)));
    for path in ["/anilist/status", "/users/me", "/users/learner"] {
        assert!(!get(&page, path).await.to_string().contains("secret-token"), "{path} must not show the token");
    }
    let body = json!({ "autoSync": false, "excludedMedia": [{ "anilistId": 2, "title": "猫" }, { "anilistId": 2 }, { "anilistId": "x" }] });
    let (_, status) = call(&page, "PATCH", "/anilist/settings", body).await;
    assert_eq!((&status["autoSync"], &status["excludedMedia"]), (&json!(false), &json!([{ "anilistId": 2, "title": "猫", "image": null }])));
    link(&page).await;
    assert_eq!(get(&page, "/anilist/status").await["excludedMedia"][0]["anilistId"], 2, "the same account keeps its settings");
    call(&page, "POST", "/anilist/unlink", json!({})).await;
    assert_eq!(get(&page, "/anilist/status").await, json!({ "linked": false }));

    let (_, config) = Sources::start().await;
    let config = nihongotracker::sources::Config { anilist_keys: None, ..config };
    let (_, error) = call(&server_with(Store::in_memory().unwrap(), config), "GET", "/anilist/oauth/init", json!({})).await;
    assert_eq!(error["code"], "anilist.notConfigured");
}

#[tokio::test]
async fn logs_new_anilist_activity() {
    let (sources, app, page) = online().await;
    app.sync_anilist_when_due().await;
    link(&page).await;
    *sources.activity.lock().unwrap() = vec![
        entry(15, "read chapter", "3", 20, 5), entry(14, "watched episode", "1", 2, 4), entry(13, "plans to watch", "", 1, 3),
        entry(12, "watched episode", "2 - 3", 1, 2), json!({}), entry(11, "watched episode", "1", 1, 1),
        entry(10, "watched episode", "9", 1, -60),
    ];
    // The entry from before the link makes no log.
    app.sync_anilist_when_due().await;
    let status = get(&page, "/anilist/status").await;
    assert_eq!((&status["lastSyncStatus"], &status["lastActivityId"]), (&json!("ok"), &json!(15)), "{status}");
    assert_eq!(synced(&page).await, [json!([11, "1", 1, 24]), json!([12, "1", 2, 48]), json!([14, "2", 1, 24])]);
    let log = &get(&page, "/anilist/logs?limit=1").await[0];
    assert_eq!((&log["description"], &log["media"]["genres"]), (&json!("Neko"), &json!(["Drama"])));
    let title = get(&page, "/media/anime/1?username=learner").await;
    assert_eq!((&title["mediaStatus"], title["jitenDifficulty"].as_f64()), (&json!("in_progress"), Some(5.0)));
    app.sync_anilist_when_due().await;
    let (status, error) = call(&page, "POST", "/anilist/sync", json!({})).await;
    assert_eq!((status, &error["code"]), (429, &json!("anilist.syncCooldown")));
}

#[tokio::test]
async fn joins_the_logs_of_joined_entries() {
    let (sources, _, page) = online().await;
    link(&page).await;
    let full = |body: Value| {
        let page = page.clone();
        async move {
            let (status, result) = call(&page, "POST", "/anilist/backfill", body).await;
            assert_eq!(status, 200, "{result}");
            json!([result["created"], result["updated"], result["skipped"], result["skippedExistingMedia"]])
        }
    };
    let old = vec![entry(12, "watched episode", "2", 1, -10), entry(11, "watched episode", "1", 1, -20)];
    *sources.activity.lock().unwrap() = old.clone();
    assert_eq!(full(json!({})).await, json!([2, 0, 0, 0]));
    assert_eq!(full(json!({})).await, json!([0, 0, 0, 0]), "a second full sync adds nothing");
    let first = get(&page, "/anilist/logs").await[1]["_id"].clone();
    call(&page, "PATCH", &format!("/logs/{}", first.as_str().unwrap()), json!({ "description": "With my cat", "language": "zh" })).await;

    // AniList deletes both entries and makes a new one for the complete range.
    *sources.activity.lock().unwrap() = vec![entry(13, "watched episode", "1 - 3", 1, -5)];
    assert_eq!(full(json!({})).await, json!([0, 1, 0, 0]));
    assert_eq!(synced(&page).await, [json!([13, "1", 3, 72])]);
    let log = get(&page, "/anilist/logs").await[0].clone();
    assert_eq!((&log["_id"], &log["description"], &log["language"]), (&first, &json!("With my cat"), &json!("zh")));

    // The same episodes for a second time are new immersion, and they complete the title.
    assert_eq!(get(&page, "/anilist/status").await["language"], "ja");
    assert_eq!(call(&page, "PATCH", "/anilist/settings", json!({ "language": "ko-KR" })).await.1["language"], "ko");
    sources.activity.lock().unwrap().insert(0, entry(14, "rewatched episode", "1 - 3", 1, -1));
    assert_eq!(full(json!({ "includeExistingMedia": false })).await, json!([0, 0, 2, 2]));
    assert_eq!(full(json!({})).await, json!([1, 0, 0, 0]));
    assert_eq!(synced(&page).await.len(), 2);
    assert_eq!(get(&page, "/anilist/logs").await[0]["language"], "ko", "new synced logs get the chosen language");
    assert_eq!(get(&page, "/media/anime/1?username=learner").await["isCompleted"], true);
    let status = get(&page, "/anilist/status").await;
    assert_eq!((&status["hasCompletedFullSync"], &status["syncedLogCount"], &status["syncFrom"]), (&json!(true), &json!(3), &Value::Null));
}

#[tokio::test]
async fn syncs_with_the_activity_of_the_page() {
    let (sources, _, page) = online().await;
    link(&page).await;
    sources.take("");
    let media = json!([{ "contentId": "9", "type": "anime", "title": { "contentTitleNative": "鳥" }, "episodeDuration": 10, "evil": 1 }]);
    let body = json!({ "activities": [entry(5, "watched episode", "1", 9, 1), entry(4, "watched episode", "1", 9, -90)], "media": media });
    let (status, result) = call(&page, "POST", "/anilist/sync", body).await;
    assert_eq!((status, &result["created"], &result["mediaCreated"], &result["status"]["linked"]), (200, &json!(1), &json!(1), &json!(true)));
    assert_eq!(sources.take("activities("), 0, "the server does not read the activity again");
    let title = get(&page, "/anilist/logs").await[0]["media"].clone();
    assert_eq!((&title["title"]["contentTitleNative"], title.get("evil")), (&json!("鳥"), None));
}

#[tokio::test]
async fn shows_a_failed_sync_and_tries_again() {
    let file = std::env::temp_dir().join(format!("nihongotracker-{}", new_id())).join("test.db");
    fs::create_dir_all(file.parent().unwrap()).unwrap();
    let (sources, config) = Sources::start().await;
    let app = app_with(Store::open(&file).unwrap(), config, Catalogue::in_memory());
    let page = router(app.clone(), None);
    link(&page).await;
    *sources.activity.lock().unwrap() = vec![entry(1, "watched episode", "1", 1, 1)];
    sources.refuse("activities(", 500);
    let (status, error) = call(&page, "POST", "/anilist/sync", json!({})).await;
    assert_eq!((status, &error["code"]), (502, &json!("anilist.syncFailed")));
    let state = get(&page, "/anilist/status").await;
    assert_eq!((&state["lastSyncStatus"], &state["lastActivityId"]), (&json!("error"), &json!(0)));
    assert!(state["lastSyncedAt"].as_str().unwrap() <= date_text(&Utc::now()).as_str());
    let (_, result) = call(&page, "POST", "/anilist/backfill", json!({})).await;
    assert_eq!(result["created"], 1);
    // The link and the fields of the log are also in the file.
    drop((app, page));
    let store = Store::open(&file).unwrap();
    assert_eq!(store.logs().next().unwrap().anilist_activity_id, Some(1));
    assert_eq!(nihongotracker::anilist_sync::report(&store)["anilistUsername"], "cat");
    let _ = fs::remove_dir_all(file.parent().unwrap());
}
