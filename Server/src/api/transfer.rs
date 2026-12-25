//! The CSV export, the import of log files, and backups.
use std::sync::Mutex;
use std::time::Duration;

use axum::extract::{DefaultBodyLimit, Multipart, Path, Request, State};
use axum::http::header;
use axum::middleware::{from_fn, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post, put};
use axum::{Json, Router};
use chrono::Utc;
use serde_json::{json, Value};
use tokio::time::timeout;

use super::{is_from_app, App, BackupProblem, Body};
use crate::error::{ApiError, Result};
use crate::library::Ref;
use crate::log::new_id;
use crate::status::LISTED;
use crate::{backup, foreground, log_export, log_import, user};

/// The time for the titles of imported logs. A log without its title still imports.
const TITLES_TIMEOUT: Duration = Duration::from_secs(60);

fn download(bytes: Vec<u8>, mime: &'static str, name: String) -> Response {
    let disposition = format!("attachment; filename=\"{name}\"");
    ([(header::CONTENT_TYPE, mime.to_string()), (header::CONTENT_DISPOSITION, disposition)], bytes).into_response()
}

fn today() -> String {
    Utc::now().format("%Y-%m-%d").to_string()
}

pub async fn export_csv(State(app): State<App>) -> Result<Response> {
    let (text, name) = {
        let store = app.store();
        (log_export::csv(&store)?, user::owner(&store)["username"].as_str().unwrap_or("data").to_string())
    };
    Ok(download(text.into_bytes(), "text/csv; charset=utf-8", format!("nihongotracker-export-{name}-{}.csv", today())))
}

fn form_error(error: axum::extract::multipart::MultipartError) -> ApiError {
    if error.status() == axum::http::StatusCode::PAYLOAD_TOO_LARGE {
        ApiError::new("import.fileTooLarge", 400, "File size exceeds the 5MB limit")
    } else {
        ApiError::invalid(error.body_text())
    }
}

/// Reads the file and the text fields of a form.
async fn read_form(mut parts: Multipart, file_field: &str) -> Result<(Option<Vec<u8>>, Vec<(String, String)>)> {
    let (mut file, mut fields) = (None, Vec::new());
    while let Some(part) = parts.next_field().await.map_err(form_error)? {
        let name = part.name().unwrap_or_default().to_string();
        if name == file_field {
            file = Some(part.bytes().await.map_err(form_error)?.to_vec());
        } else {
            fields.push((name, part.text().await.map_err(form_error)?));
        }
    }
    Ok((file, fields))
}

/// Imports the logs of a file. Titles that the store does not have come from the sources first.
pub async fn import_file(State(app): State<App>, parts: Multipart) -> Result<Json<Value>> {
    let (file, fields) = read_form(parts, "logFileImport").await?;
    let file = file.ok_or_else(|| ApiError::new("import.noFile", 400, "No file uploaded"))?;
    let format = fields.iter().find(|(name, _)| name == "logImportType").map(|(_, value)| value.as_str());
    let rule = user::day_rule(&app.store());
    let log_import::File { rows, unknown } = log_import::read(format, &file, &rule)?;

    let missing: Vec<Ref> = {
        let store = app.store();
        let mut refs: Vec<Ref> = rows
            .iter()
            .filter(|row| LISTED.contains(&row.kind.as_str()))
            .filter_map(|row| Some((row.kind.clone(), row.media_id.clone()?)))
            .filter(|(kind, id)| store.title(id, kind).is_none())
            .collect();
        refs.sort();
        refs.dedup();
        refs
    };
    let mut titles = timeout(TITLES_TIMEOUT, app.library.many(&missing)).await.unwrap_or_default();
    titles.iter_mut().for_each(|title| title["_id"] = json!(new_id()));

    let mut store = app.store();
    let built = log_import::build(&store, rows, &titles);
    let imported = built.logs.len();
    app.back_up_before(&store, imported)?;
    store.apply(built.changes)?;
    if built.untitled > 0 {
        app.repair_soon();
    }
    Ok(Json(json!({ "message": log_import::message(imported, built.skipped, built.failed, unknown, built.untitled) })))
}

async fn backup_file(State(app): State<App>) -> Result<Response> {
    let bytes = backup::create(&app.store(), &app.stem, &app.uploads)?;
    Ok(download(bytes, "application/octet-stream", format!("nihongotracker-backup-{}.ntbackup", today())))
}

async fn restore(State(app): State<App>, parts: Multipart) -> Result<Json<Value>> {
    let (file, _) = read_form(parts, "backup").await?;
    let file = file.ok_or_else(|| ApiError::new("import.noFile", 400, "No file uploaded"))?;
    backup::restore(&mut app.store(), &app.stem, &file, &app.data_folder(), &app.uploads)?;
    Ok(Json(json!({ "message": "Backup restored" })))
}

async fn saved_backups(State(app): State<App>) -> Json<Value> {
    Json(backup::list(&app.data_folder()))
}

/// The state of the weekly backup, for the check-up page.
fn weekly_state(app: &App) -> Value {
    let message = |problem: &Mutex<Option<BackupProblem>>| {
        let problem = problem.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        problem.as_ref().map(|problem| problem.message.clone())
    };
    let (problem, copy_problem) = (message(&app.backup_problem), message(&app.copy_problem));
    let store = app.store();
    let copy = backup::copy_folder(&store).map(|folder| {
        json!({ "folder": folder, "newest": backup::newest_copy(&store), "problem": copy_problem })
    });
    json!({
        "problem": problem,
        "newest": backup::newest_weekly(&app.data_folder()),
        "copy": copy,
        "canPickFolder": foreground::CAN_PICK,
    })
}

/// Sets the folder for the copies of the weekly backups, and copies the newest one at once. With
/// `null`, the copies stop.
async fn set_copy_folder(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let folder = body["folder"].as_str().map(str::trim).filter(|folder| !folder.is_empty()).map(String::from);
    let own = app.clone();
    let saved = tokio::task::spawn_blocking(move || {
        if let Some(folder) = &folder {
            backup::check_copy_folder(&own.data_folder(), folder)?;
        }
        backup::set_copy_folder(&mut own.store(), folder.as_deref())?;
        if let Err(error) = own.copy_backup() {
            crate::problems::report(format!("The copy of the weekly backup failed: {error}"));
        }
        Ok::<(), ApiError>(())
    });
    saved.await.map_err(backup::internal)??;
    Ok(Json(weekly_state(&app)))
}

/// Opens the folder dialog of the system on this computer.
async fn pick_folder() -> Json<Value> {
    let path = tokio::task::spawn_blocking(foreground::pick_folder).await.ok().flatten();
    Json(json!({ "path": path }))
}

async fn weekly_status(State(app): State<App>) -> Json<Value> {
    Json(weekly_state(&app))
}

/// Tries the weekly backup again. The answer has the problem when it fails again.
async fn retry_weekly(State(app): State<App>) -> Json<Value> {
    let own = app.clone();
    let _ = tokio::task::spawn_blocking(move || own.run_backups()).await;
    Json(weekly_state(&app))
}

async fn restore_saved(State(app): State<App>, Path(name): Path<String>) -> Result<Json<Value>> {
    let folder = app.data_folder();
    let file = backup::read_saved(&folder, &name)?;
    backup::restore(&mut app.store(), &app.stem, &file, &folder, &app.uploads)?;
    Ok(Json(json!({ "message": "Backup restored" })))
}

/// A backup holds all data, and a restore replaces it, so only this computer can use them.
async fn only_this_computer(request: Request, next: Next) -> Response {
    if is_from_app(request.headers()) {
        next.run(request).await
    } else {
        ApiError::new("auth.forbidden", 403, "Only this computer can download or restore a backup").into_response()
    }
}

pub fn routes() -> Router<App> {
    Router::new()
        .route("/backup", get(backup_file).post(restore).layer(DefaultBodyLimit::max(backup::MAX_BYTES)))
        .route("/backup/weekly", get(weekly_status).post(retry_weekly))
        .route("/backup/folder", put(set_copy_folder))
        .route("/backup/folder/pick", post(pick_folder))
        .route("/backup/saved", get(saved_backups))
        .route("/backup/saved/{name}", post(restore_saved))
        .layer(from_fn(only_this_computer))
}
