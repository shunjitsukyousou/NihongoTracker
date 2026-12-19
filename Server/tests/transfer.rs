//! The CSV export, the import of log files, and backups.
mod common;

use axum::body::Body;
use axum::http::Request;
use axum::Router;
use common::{add, call, get, new_server};
use http_body_util::BodyExt;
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
    common::send(app, request.body(Body::from(body)).unwrap()).await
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
        text.starts_with("date,type,mediaId,time,characters,episodes,pages,description,tags,language,volume,mediaTitle,private,unknownDate,vnRoute\n"),
        "{text}"
    );
    assert!(text.contains("2026-01-02T10:15:00.000Z,audio,,30,,,,\"A, \"\"quoted\"\" podcast\",fun,ja,,,,,"), "{text}");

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
async fn an_export_keeps_fractions_and_log_details() {
    let app = new_server();
    add(&app, json!({ "type": "video", "time": 12.5, "mediaTitle": "My stream", "private": true })).await;
    add(&app, json!({ "type": "video", "time": 0 })).await;
    add(&app, json!({ "type": "audio", "time": 3, "unknownDate": true })).await;
    let (_, bytes, _) = download(&app, "/users/export/csv", None).await;
    let text = String::from_utf8(bytes).unwrap();

    let other = new_server();
    let (status, result) = import(&other, None, &text).await;
    assert_eq!((status, &result["message"]), (200, &json!("3 logs imported successfully")), "{text}");
    let logs = get(&other, "/users/learner/logs").await;
    let logs = logs.as_array().unwrap();
    let stream = logs.iter().find(|log| log["mediaTitle"] == "My stream").unwrap();
    assert_eq!((&stream["time"], &stream["private"]), (&json!(12.5), &json!(true)));
    assert!(logs.iter().any(|log| log["type"] == "video" && log["time"].as_f64() == Some(0.0)));
    assert!(logs.iter().any(|log| log["type"] == "audio" && log["unknownDate"] == true));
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
