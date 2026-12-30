//! The CSV export, the import of log files, and backups.

use axum::body::Body;
use axum::http::Request;
use axum::Router;
use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get, new_server};
use http_body_util::BodyExt;
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::new_id;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use serde_json::{json, Value};
use tower::ServiceExt;

/// Sends a form with one file and some text fields.
async fn send_file(app: &Router, method: &str, path: &str, file: (&str, &[u8]), fields: &[(&str, &str)]) -> (u16, Value) {
    let mut body = Vec::new();
    for (name, value) in fields {
        body.extend(format!("--edge\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n").bytes());
    }
    body.extend(format!("--edge\r\nContent-Disposition: form-data; name=\"{}\"; filename=\"f\"\r\n\r\n", file.0).bytes());
    body.extend(file.1);
    body.extend(b"\r\n--edge--\r\n");
    let request = Request::builder().method(method).uri(format!("/api{path}")).header("content-type", "multipart/form-data; boundary=edge");
    crate::common::send(app, request.body(Body::from(body)).unwrap()).await
}

/// Imports a file. An old app also sends the format.
async fn import(app: &Router, format: Option<&str>, text: &str) -> (u16, Value) {
    let fields: Vec<(&str, &str)> = format.map(|format| ("logImportType", format)).into_iter().collect();
    send_file(app, "POST", "/logs/logfileimport", ("logFileImport", text.as_bytes()), &fields).await
}

/// The bytes and the headers of a download.
async fn download(app: &Router, path: &str, origin: Option<&str>) -> (u16, Vec<u8>, String) {
    let mut request = Request::get(format!("/api{path}"));
    if let Some(origin) = origin {
        request = request.header("origin", origin);
    }
    let response = app.clone().oneshot(request.body(Body::empty()).unwrap()).await.unwrap();
    let status = response.status().as_u16();
    let disposition = response.headers().get("content-disposition").map(|value| value.to_str().unwrap().to_string()).unwrap_or_default();
    (status, response.into_body().collect().await.unwrap().to_bytes().to_vec(), disposition)
}

fn times(app_logs: &Value) -> Vec<i64> {
    let mut found: Vec<i64> = app_logs.as_array().unwrap().iter().map(|log| log["time"].as_i64().unwrap_or(0)).collect();
    found.sort();
    found
}

#[tokio::test]
async fn exports_logs_and_reads_them_back() {
    let app = new_server();
    let (_, tag) = call(&app, "POST", "/tags", json!({ "name": "fun", "color": "#fff" })).await;
    add(&app, json!({ "type": "audio", "time": 30, "description": "A, \"quoted\" podcast", "tags": [tag["_id"]], "date": "2026-01-02T10:15:00.000Z" })).await;
    add(&app, json!({ "type": "reading", "chars": 5000, "time": 20, "language": "zh" })).await;
    let (status, bytes, disposition) = download(&app, "/users/export/csv", None).await;
    assert_eq!(status, 200);
    assert!(disposition.contains("nihongotracker-export-learner-"));
    let text = String::from_utf8(bytes).unwrap();
    assert!(
        text.starts_with("date,type,mediaId,time,characters,episodes,pages,description,tags,language,volume,mediaTitle,unknownDate,vnRoute,startedAt,endedAt,dayOnly\n"),
        "{text}"
    );
    assert!(text.contains("2026-01-02T10:15:00.000Z,audio,,30,,,,\"A, \"\"quoted\"\" podcast\",fun,ja,,,,,,,\n"), "{text}");

    let other = new_server();
    let (status, result) = import(&other, Some("other"), &text).await;
    assert_eq!((status, &result["message"]), (200, &json!("2 logs imported successfully")));
    let logs = get(&other, "/users/learner/logs").await;
    assert_eq!(times(&logs), [20, 30]);
    let podcast = logs.as_array().unwrap().iter().find(|log| log["type"] == "audio").unwrap();
    assert_eq!((&podcast["date"], &podcast["description"]), (&json!("2026-01-02T10:15:00.000Z"), &json!("A, \"quoted\" podcast")));
    assert_eq!(get(&other, "/tags/user/learner").await[0]["name"], "fun", "the import creates missing tags");
    assert!(logs.as_array().unwrap().iter().any(|log| log["language"] == "zh"));
    assert!(podcast["xp"].as_i64().unwrap() > 0);

    let (_, again) = import(&other, Some("other"), &text).await;
    assert_eq!(again["message"], "0 logs imported successfully\n2 duplicate logs skipped");
    assert_eq!(get(&other, "/users/learner/logs").await.as_array().unwrap().len(), 2);
}

#[tokio::test]
async fn an_import_skips_the_logs_that_the_app_has() {
    let app = new_server();
    let vn = json!({ "contentTitleNative": "猫" });
    let own = call(&app, "POST", "/own-titles", json!({ "type": "vn", "name": "一人旅" })).await.1["contentId"].clone();
    let podcast = json!({ "type": "audio", "time": 30, "description": " radio, \"1\"\nsecond line ", "date": "2026-01-02T10:15:00.123Z" });
    for log in [
        podcast.clone(),
        podcast,
        json!({ "type": "vn", "mediaId": "v11", "mediaData": vn, "time": 12.5, "chars": 5000.4 }),
        json!({ "type": "vn", "mediaId": own, "chars": 300 }),
        json!({ "type": "reading", "mediaTitle": "a blog", "chars": 700, "language": "zh" }),
        json!({ "type": "video", "time": 0, "mediaTitle": "a stream" }),
        json!({ "type": "audio", "time": 3, "unknownDate": true }),
    ] {
        add(&app, log).await;
    }
    let text = String::from_utf8(download(&app, "/users/export/csv", None).await.1).unwrap();
    let (_, result) = import(&app, None, &text).await;
    assert_eq!(result["message"], "0 logs imported successfully\n7 duplicate logs skipped");
    assert_eq!(get(&app, "/users/learner/logs").await.as_array().unwrap().len(), 7);

    // The app has two of these logs, so the third row is a new one.
    let row = text.lines().skip(1).collect::<Vec<_>>().join("\n");
    let equal = &row[row.find("2026-01-02T10:15").unwrap()..];
    let one = &equal[..equal[1..].find("2026-01-02T10:15").unwrap() + 1];
    let (_, result) = import(&app, None, &format!("{text}{one}\n")).await;
    assert_eq!(result["message"], "1 log imported successfully\n7 duplicate logs skipped");
}

#[tokio::test]
async fn an_import_brings_the_titles_that_the_owner_added() {
    let app = new_server();
    let own = async |kind: &str, name: &str| {
        let body = json!({ "type": kind, "name": name, "characters": 1000 });
        call(&app, "POST", "/own-titles", body).await.1["contentId"].as_str().unwrap().to_string()
    };
    let (vn, book) = (own("vn", "一人旅").await, own("book", "手作りの本").await);
    add(&app, json!({ "type": "vn", "mediaId": vn, "chars": 300, "language": "zh" })).await;
    add(&app, json!({ "type": "vn", "mediaId": vn, "chars": 400 })).await;
    add(&app, json!({ "type": "book", "mediaId": book, "chars": 500 })).await;
    let blog = add(&app, json!({ "type": "reading", "mediaTitle": "a blog", "chars": 700 })).await["mediaId"].clone();
    let text = String::from_utf8(download(&app, "/users/export/csv", None).await.1).unwrap();

    // The other copy of the app asks no source for these titles.
    let (sources, config) = Sources::start().await;
    let other = router(app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory()), None);
    let (_, result) = import(&other, None, &text).await;
    assert_eq!(result["message"], "4 logs imported successfully");
    assert_eq!(sources.all(), Vec::<String>::new());
    let name = async |kind: &str, id: &str| {
        get(&other, &format!("/media/{kind}/{id}")).await["title"]["contentTitleNative"].clone()
    };
    assert_eq!((name("vn", &vn).await, name("book", &book).await), (json!("一人旅"), json!("手作りの本")));
    assert_eq!(name("reading", blog.as_str().unwrap()).await, "a blog");
    let logs = get(&other, "/users/learner/logs?type=vn").await;
    for log in logs.as_array().unwrap() {
        assert_eq!((&log["mediaId"], &log["media"]["title"]["contentTitleNative"]), (&json!(vn), &json!("一人旅")), "{log}");
    }
    assert_eq!(get(&other, "/users/learner/immersionlist").await["vn"].as_array().unwrap().len(), 1);
    // The title is one of the owner again, so its name can change.
    let renamed = call(&other, "PUT", &format!("/own-titles/{vn}"), json!({ "name": "二人旅" })).await;
    assert_eq!(renamed.0, 200, "{}", renamed.1);

    let (_, again) = import(&other, None, &text).await;
    assert_eq!(again["message"], "0 logs imported successfully\n4 duplicate logs skipped");
}

#[tokio::test]
async fn exports_the_titles_of_the_list() {
    let app = new_server();
    let media = json!({ "contentTitleNative": "猫, \"犬\"", "contentTitleEnglish": "Cat", "episodes": 2, "episodeDuration": 24 });
    add(&app, json!({ "type": "anime", "episodes": 2, "mediaId": "7", "mediaData": media, "date": "2026-01-02T10:15:00.000Z" })).await;
    call(&app, "POST", "/users/media/anime/7/repeat", json!({})).await;
    add(&app, json!({ "type": "anime", "episodes": 2, "mediaId": "7", "mediaData": media, "date": "2026-02-03T10:15:00.000Z" })).await;
    let own = call(&app, "POST", "/own-titles", json!({ "type": "vn", "name": "一人旅" })).await.1["contentId"].clone();
    call(&app, "POST", "/users/media/status", json!({ "type": "vn", "mediaId": own, "status": "planning" })).await;
    let (status, bytes, disposition) = download(&app, "/users/export/titles", None).await;
    assert_eq!(status, 200);
    assert!(disposition.contains("titles-learner-"));
    let text = String::from_utf8(bytes).unwrap();
    assert!(text.starts_with("Title,Type,Status,Characters per hour,Hours,Characters,First log,Last log,Logs,XP,Times finished,"), "{text}");
    let row = text.lines().find(|line| line.contains("猫")).unwrap();
    assert!(row.starts_with("\"猫, \"\"犬\"\"\",anime,completed,,1.60,,2026-01-02,2026-02-03,2,"), "{row}");
    let planned = text.lines().find(|line| line.contains("一人旅")).unwrap();
    assert!(planned.starts_with("一人旅,vn,planning,,,,,,0,0,0,,") && planned.contains(",Own title,own-"), "{planned}");
    assert!(row.ends_with(",Cat,,AniList,7,") || row.ends_with(",Cat,ja,AniList,7,"), "{row}");
}

#[tokio::test]
async fn an_export_keeps_fractions_and_log_details() {
    let app = new_server();
    add(&app, json!({ "type": "video", "time": 12.5, "mediaTitle": "My stream" })).await;
    add(&app, json!({ "type": "video", "time": 0 })).await;
    add(&app, json!({ "type": "audio", "time": 3, "unknownDate": true })).await;
    let (started, ended) = ("2026-01-02T21:00:00.000Z", "2026-01-02T22:00:00.000Z");
    add(&app, json!({ "type": "vn", "time": 50, "date": "2026-01-02T22:01:00.000Z", "startedAt": started, "endedAt": ended })).await;
    add(&app, json!({ "type": "game", "time": 9, "date": "2026-01-03T12:00:00.000Z", "dayOnly": true })).await;
    let (_, bytes, _) = download(&app, "/users/export/csv", None).await;
    let text = String::from_utf8(bytes).unwrap();

    let other = new_server();
    let (status, result) = import(&other, None, &text).await;
    assert_eq!((status, &result["message"]), (200, &json!("5 logs imported successfully")), "{text}");
    let logs = get(&other, "/users/learner/logs").await;
    let logs = logs.as_array().unwrap();
    let stream = logs.iter().find(|log| log["mediaTitle"] == "My stream").unwrap();
    assert_eq!(stream["time"], 12.5);
    assert!(logs.iter().any(|log| log["type"] == "video" && log["time"].as_f64() == Some(0.0)));
    assert!(logs.iter().any(|log| log["type"] == "audio" && log["unknownDate"] == true));
    let find = |kind: &str| logs.iter().find(|log| log["type"] == kind).unwrap();
    assert_eq!((&find("vn")["startedAt"], &find("vn")["endedAt"]), (&json!(started), &json!(ended)));
    assert_eq!((&find("game")["dayOnly"], find("vn").get("dayOnly")), (&json!(true), None));

    // A file of an older version has none of these columns, and a day without a time stays one.
    let (_, result) = import(&other, None, "date,type,time\n2026-01-05,movie,90\n2026-01-05T10:00:00Z,movie,80\n").await;
    assert_eq!(result["message"], "2 logs imported successfully");
    let logs = get(&other, "/users/learner/logs?type=movie").await;
    let only: Vec<(&Value, Option<&Value>)> = logs.as_array().unwrap().iter().map(|log| (&log["time"], log.get("dayOnly"))).collect();
    assert_eq!(only, [(&json!(90), Some(&json!(true))), (&json!(80), None)]);
}

#[tokio::test]
async fn reports_failures_and_keeps_equal_rows() {
    let app = new_server();
    let text = "date,type,time,description\n\
        2026-01-02,audio,45,podcast\n\
        2026-01-02,audio,45,podcast\n\
        not a date,audio,10,x\n\
        2026-01-03,manga,0,no amount\n";
    let (status, result) = import(&app, None, text).await;
    assert_eq!((status, &result["message"]), (200, &json!("2 logs imported successfully\n2 logs failed to import")));
    assert_eq!(times(&get(&app, "/users/learner/logs").await), [45, 45], "equal rows of one file all stay");

    let (status, error) = import(&app, Some("tmw"), text).await;
    assert_eq!((status, &error["code"]), (400, &json!("import.invalidType")), "other formats are gone");
    let (status, error) = send_file(&app, "POST", "/logs/logfileimport", ("other", b"x"), &[]).await;
    assert_eq!((status, &error["code"]), (400, &json!("import.noFile")));
}

#[tokio::test]
async fn restores_a_backup() {
    let app = new_server();
    add(&app, json!({ "type": "audio", "time": 30 })).await;
    let (status, backup, disposition) = download(&app, "/backup", None).await;
    assert_eq!(status, 200);
    assert!(disposition.contains(".ntbackup"));
    assert_eq!(download(&app, "/backup", Some("https://example.com")).await.0, 403, "other sites cannot read it");

    add(&app, json!({ "type": "audio", "time": 99 })).await;
    let (status, result) = send_file(&app, "POST", "/backup", ("backup", &backup), &[]).await;
    assert_eq!((status, &result["message"]), (200, &json!("Backup restored")));
    assert_eq!(times(&get(&app, "/users/learner/logs").await), [30]);
    assert_eq!(get(&app, "/users/me").await["stats"]["listeningXp"], 67);

    let (status, error) = send_file(&app, "POST", "/backup", ("backup", b"nope"), &[]).await;
    assert_eq!((status, &error["code"]), (400, &json!("backup.invalidFile")));
}

#[tokio::test]
async fn sync_starts_off_and_checks_the_repository() {
    let app = new_server();
    let status = get(&app, "/sync").await;
    assert_eq!(status["connected"], json!(false));
    assert_eq!(status["pending"], json!(0));
    let (code, body) = call(&app, "PUT", "/sync", json!({ "repository": "not a repository", "token": "x" })).await;
    assert_eq!((code, body["code"].as_str()), (400, Some("sync.invalidRepository")));
    let (code, body) = call(&app, "PUT", "/sync", json!({ "repository": "me/data" })).await;
    assert_eq!((code, body["code"].as_str()), (400, Some("sync.tokenRequired")));
    let (code, _) = call(&app, "POST", "/sync/run", json!({})).await;
    assert_eq!(code, 200, "a sync without settings does nothing");
}

#[tokio::test]
async fn adds_titles_and_difficulties_when_the_sources_answer_again() {
    let file = std::env::temp_dir().join(new_id()).join("test.db");
    std::fs::create_dir_all(file.parent().unwrap()).unwrap();
    let open = |config: Config| app_with(Store::open(&file).unwrap(), config, Catalogue::in_memory());
    let logs = "/users/learner/logs?limit=0&sortDirection=asc";

    let app = open(Config::default());
    let offline = router(app.clone(), None);
    let text = "date,type,mediaId,episodes\n2026-01-02,anime,2,2\n2026-01-03,podcast,,1\n";
    let (_, answer) = import(&offline, None, text).await;
    let message = answer["message"].as_str().unwrap();
    assert!(message.contains("1 log imported") && message.contains("1 row left out") && message.contains("1 title did not load"), "{message}");
    let log = add(&offline, json!({ "type": "anime", "mediaId": "1", "episodes": 2, "mediaData": { "contentTitleNative": "猫" } })).await;
    assert_eq!((&log["difficultyPending"], &log["xpBreakdown"]["multiplier"]), (&json!(true), &json!(1)));
    app.repair().await;
    assert!(get(&offline, logs).await[0]["media"].is_null(), "the sources still fail");
    drop((offline, app));

    let (_sources, config) = Sources::start().await;
    let app = open(config);
    let online = router(app.clone(), None);
    app.repair().await;
    let found = get(&online, logs).await;
    assert!(found[0]["media"]["title"]["contentTitleNative"].is_string(), "{found}");
    let after = get(&online, &format!("/logs/{}", log["_id"].as_str().unwrap())).await;
    assert!(after["difficultyPending"].is_null());
    let (xp, multiplier) = (after["xp"].as_f64().unwrap(), after["xpBreakdown"]["multiplier"].as_f64().unwrap());
    assert!(multiplier > 1.0 && xp > log["xp"].as_f64().unwrap(), "{after}");
    app.repair().await;
    assert_eq!(get(&online, logs).await, found, "a second repair changes nothing");
}

#[tokio::test]
async fn restores_the_weekly_backup() {
    let folder = std::env::temp_dir().join(format!("nihongotracker-weekly-test-{}", new_id()));
    let mut store = Store::in_memory().unwrap();
    nihongotracker::user::ensure_owner(&mut store, None).unwrap();
    let state = nihongotracker::api::App::new(store, folder.join("uploads"), Config::default(), Catalogue::in_memory());
    let app = router(state.clone(), None);
    let today = "2026-12-23".parse().unwrap();
    assert!(state.weekly_backup(today).unwrap().is_none());
    assert_eq!(get(&app, "/backup/saved").await, json!([]));

    add(&app, json!({ "type": "audio", "time": 30 })).await;
    assert!(state.weekly_backup(today).unwrap().is_some());
    add(&app, json!({ "type": "audio", "time": 99 })).await;
    let saved = get(&app, "/backup/saved").await;
    let name = "weekly-2026-12-23.ntbackup";
    assert_eq!((&saved[0]["name"], &saved[0]["kind"], &saved[0]["day"]), (&json!(name), &json!("weekly"), &json!("2026-12-23")));
    assert_eq!(download(&app, "/backup/saved", Some("https://example.com")).await.0, 403);

    let (status, _) = call(&app, "POST", &format!("/backup/saved/{name}"), json!({})).await;
    assert_eq!(status, 200);
    assert_eq!(times(&get(&app, "/users/learner/logs").await), [30]);
    let (status, error) = call(&app, "POST", "/backup/saved/..%2Fnihongotracker.db", json!({})).await;
    assert_eq!((status, &error["code"]), (404, &json!("backup.notFound")));

    let path = format!("/backup/saved/{name}");
    let delete = || call(&app, "DELETE", &path, json!({}));
    assert_eq!(delete().await.0, 200);
    assert_eq!(get(&app, "/backup/saved").await, json!([]));
    assert_eq!(delete().await.1["code"], "backup.notFound");
}

/// An app with one log and its data folder.
async fn app_with_folder() -> (nihongotracker::api::App, Router, std::path::PathBuf) {
    let folder = std::env::temp_dir().join(format!("nihongotracker-weekly-test-{}", new_id()));
    std::fs::create_dir_all(&folder).unwrap();
    let mut store = Store::in_memory().unwrap();
    nihongotracker::user::ensure_owner(&mut store, None).unwrap();
    let state = nihongotracker::api::App::new(store, folder.join("uploads"), Config::default(), Catalogue::in_memory());
    let app = router(state.clone(), None);
    add(&app, json!({ "type": "audio", "time": 30 })).await;
    (state, app, folder)
}

#[tokio::test]
async fn a_failed_weekly_backup_reaches_the_owner() {
    let (state, app, folder) = app_with_folder().await;
    let today = "2026-12-23".parse().unwrap();
    // A file with the name of the folder stops the backup.
    std::fs::write(folder.join("backups"), "").unwrap();
    assert!(state.weekly_backup(today).is_err());
    assert!(state.weekly_backup(today).is_err());
    let list = get(&app, "/notifications/list").await;
    assert_eq!((&list["total"], &list["items"][0]["link"]), (&json!(1), &json!("/check-up")), "one notification: {list}");

    std::fs::remove_file(folder.join("backups")).unwrap();
    assert!(state.weekly_backup(today).unwrap().is_some());
    assert_eq!(get(&app, "/notifications/list").await["total"], 0, "it goes when the backup works");
    let _ = std::fs::remove_dir_all(&folder);
}

#[tokio::test]
async fn the_owner_tries_a_failed_backup_again() {
    let (state, app, folder) = app_with_folder().await;
    std::fs::write(folder.join("backups"), "").unwrap();
    assert!(state.weekly_backup("2026-12-23".parse().unwrap()).is_err());
    let list = get(&app, "/notifications/list").await;
    let path = format!("/notifications/{}", list["items"][0]["id"].as_str().unwrap());
    call(&app, "DELETE", &path, json!({})).await;
    let (_, answer) = call(&app, "POST", "/backup/weekly", json!({})).await;
    assert!(answer["problem"].as_str().unwrap().starts_with("Backup failed"), "{answer}");
    assert_eq!(get(&app, "/notifications/list").await["total"], 0, "a deleted notification does not come back each hour");

    std::fs::remove_file(folder.join("backups")).unwrap();
    let (_, answer) = call(&app, "POST", "/backup/weekly", json!({})).await;
    assert_eq!((&answer["problem"], answer["newest"].is_string()), (&json!(null), true));
    assert_eq!(get(&app, "/backup/weekly").await, answer);
    assert_eq!(download(&app, "/backup/weekly", Some("https://example.com")).await.0, 403);
    let _ = std::fs::remove_dir_all(&folder);
}

#[tokio::test]
async fn a_change_of_many_logs_makes_a_backup_first() {
    let (_state, app, folder) = app_with_folder().await;
    let backups = || async { get(&app, "/backup/saved").await.as_array().unwrap().len() };
    let rows: String = (1..=21).map(|time| format!("2026-01-02,audio,{time}\n")).collect();
    let text = format!("date,type,time\n{rows}");
    // A file with the name of the folder stops the backup.
    std::fs::write(folder.join("backups"), "").unwrap();
    let (status, error) = import(&app, None, &text).await;
    assert_eq!((status, &error["code"]), (500, &json!("backup.beforeChange")));
    let logs = || async { get(&app, "/users/learner/logs?limit=0").await };
    assert_eq!(logs().await.as_array().unwrap().len(), 1, "nothing changed");
    std::fs::remove_file(folder.join("backups")).unwrap();
    assert_eq!(import(&app, None, &text).await.0, 200);
    assert_eq!(backups().await, 1);
    assert_eq!(import(&app, None, &text).await.0, 200);
    assert_eq!(backups().await, 1, "an import without new logs makes none");

    let all = logs().await;
    let ids: Vec<Value> = all.as_array().unwrap().iter().map(|log| log["_id"].clone()).collect();
    let edit = |ids: &[Value]| json!({ "ids": ids, "updates": { "description": "x" } });
    assert_eq!(call(&app, "PATCH", "/logs/bulk", edit(&ids[..20])).await.0, 200);
    assert_eq!(backups().await, 1, "a small change makes none");
    assert_eq!(call(&app, "PATCH", "/logs/bulk", edit(&ids)).await.0, 200);
    assert_eq!(call(&app, "DELETE", "/logs/bulk", json!({ "ids": ids })).await.0, 200);
    let saved = get(&app, "/backup/saved").await;
    assert_eq!((saved.as_array().unwrap().len(), &saved[0]["kind"]), (3, &json!("change")));
    let path = format!("/backup/saved/{}", saved[0]["name"].as_str().unwrap());
    assert_eq!(call(&app, "POST", &path, json!({})).await.0, 200);
    assert_eq!(logs().await.as_array().unwrap().len(), 22, "the backup has the deleted logs");
    let _ = std::fs::remove_dir_all(&folder);
}

#[tokio::test]
async fn copies_the_weekly_backup_to_another_folder() {
    let (state, app, folder) = app_with_folder().await;
    let drive = folder.with_extension("drive");
    std::fs::create_dir_all(&drive).unwrap();
    let set = |path: &std::path::Path| call(&app, "PUT", "/backup/folder", json!({ "folder": path.to_str() }));
    assert_eq!(set(&drive.join("missing")).await.1["code"], "backup.folderNotFound");
    assert_eq!(set(std::path::Path::new("relative")).await.1["code"], "backup.folderNotFound");
    assert_eq!(set(&folder).await.1["code"], "backup.folderInData");
    assert!(get(&app, "/backup/weekly").await["copy"].is_null());

    let (status, answer) = set(&drive).await;
    assert_eq!((status, &answer["copy"]["newest"]), (200, &json!(null)), "there is no backup to copy yet");
    let copies = || -> Vec<String> {
        let own = std::fs::read_dir(&drive).unwrap().next().unwrap().unwrap().path();
        let mut names: Vec<String> =
            std::fs::read_dir(own).unwrap().map(|entry| entry.unwrap().file_name().to_string_lossy().into()).collect();
        names.sort();
        names
    };
    for day in ["2026-11-01", "2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29"] {
        assert!(state.weekly_backup(day.parse().unwrap()).unwrap().is_some());
        state.copy_backup().unwrap();
        assert_eq!(get(&app, "/backup/weekly").await["copy"]["newest"], day);
    }
    assert_eq!(copies().len(), 4, "the newest four stay");
    assert_eq!(copies()[3], "weekly-2026-11-29.ntbackup");

    let gone = drive.with_extension("gone");
    std::fs::rename(&drive, &gone).unwrap();
    state.copy_backup().expect("nothing new to copy, so a drive that is away is fine");
    assert!(state.weekly_backup("2026-12-06".parse().unwrap()).unwrap().is_some(), "the backup in the data folder works");
    assert!(state.copy_backup().is_err());
    assert!(state.copy_backup().is_err());
    assert!(!drive.exists(), "a missing drive does not become a folder");
    let status = get(&app, "/backup/weekly").await;
    assert_eq!((&status["problem"], &status["copy"]["newest"]), (&json!(null), &json!("2026-11-29")));
    assert!(status["copy"]["problem"].as_str().unwrap().contains("is not there"), "{status}");
    let list = get(&app, "/notifications/list").await;
    assert_eq!((&list["total"], &list["items"][0]["label"]), (&json!(1), &json!("The copy of the weekly backup failed")));

    std::fs::rename(&gone, &drive).unwrap();
    state.copy_backup().unwrap();
    assert_eq!(get(&app, "/notifications/list").await["total"], 0);
    assert_eq!(get(&app, "/backup/weekly").await["copy"]["problem"], json!(null));
    let (_, answer) = call(&app, "PUT", "/backup/folder", json!({ "folder": null })).await;
    assert!(answer["copy"].is_null());
    assert_eq!(copies().len(), 4, "the copies stay");
    let _ = (std::fs::remove_dir_all(&folder), std::fs::remove_dir_all(&drive));
}
