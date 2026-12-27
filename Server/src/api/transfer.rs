//! The CSV export, the import of log files, and backups.
use std::collections::BTreeSet;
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

use super::logs::unlogged_media;
use super::{is_from_app, App, BackupProblem, Body};
use crate::bring_back::{Plan, Wanted};
use crate::error::{ApiError, Result};
use crate::library::Ref;
use crate::log::new_id;
use crate::status::LISTED;
use crate::store::Store;
use crate::{backup, bring_back, foreground, log_export, log_import, reading_titles, user};

/// The time for the titles of imported logs. A log without its title still imports.
const TITLES_TIMEOUT: Duration = Duration::from_secs(60);
/// The time for the names of titles without a log. The page shows a title without its name too.
const NAMES_TIMEOUT: Duration = Duration::from_secs(10);

fn download(bytes: Vec<u8>, mime: &'static str, name: String) -> Response {
    let disposition = format!("attachment; filename=\"{name}\"");
    ([(header::CONTENT_TYPE, mime.to_string()), (header::CONTENT_DISPOSITION, disposition)], bytes).into_response()
}

fn today() -> String {
    Utc::now().format("%Y-%m-%d").to_string()
}

fn csv_file(app: &App, write: fn(&Store) -> Result<String>, file: &str) -> Result<Response> {
    let (text, name) = {
        let store = app.store();
        (write(&store)?, user::owner(&store)["username"].as_str().unwrap_or("data").to_string())
    };
    Ok(download(text.into_bytes(), "text/csv; charset=utf-8", format!("{file}-{name}-{}.csv", today())))
}

pub async fn export_csv(State(app): State<App>) -> Result<Response> {
    csv_file(&app, log_export::csv, "nihongotracker-export")
}

pub async fn export_titles(State(app): State<App>) -> Result<Response> {
    csv_file(&app, log_export::titles, "titles")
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
    reading_titles::add_missing(&mut store)?;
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

async fn delete_saved(State(app): State<App>, Path(name): Path<String>) -> Result<Json<Value>> {
    backup::delete_saved(&app.data_folder(), &name)?;
    Ok(Json(json!({ "message": "Backup deleted" })))
}

/// What a backup has and the app does not have, or has with other values.
async fn backup_items(State(app): State<App>, Path(name): Path<String>) -> Result<Json<Value>> {
    let own = app.clone();
    let compared = tokio::task::spawn_blocking(move || {
        let backup = backup::open_saved(&own.stem, &own.data_folder(), &name)?;
        let mut found = bring_back::differences(&own.store(), &backup.store)?;
        found["stem"] = backup.stem.as_ref().map_or_else(|| Ok(json!([])), |copy| own.stem.backup_logs(copy))?;
        Ok::<Value, ApiError>(found)
    });
    let mut found = compared.await.map_err(backup::internal)??;
    let names = timeout(NAMES_TIMEOUT, app.library.many(&bring_back::unnamed(&found))).await.unwrap_or_default();
    bring_back::add_names(&mut found, &names);
    Ok(Json(found))
}

/// Brings single items of a backup back.
async fn bring_items_back(State(app): State<App>, Path(name): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let wanted = Wanted::read(&body)?;
    let stem_logs = body["stem"].as_array().into_iter().flatten().filter_map(|id| id.as_str().map(String::from));
    let stem_logs: BTreeSet<String> = stem_logs.collect();
    if wanted.is_empty() && stem_logs.is_empty() {
        return Err(ApiError::invalid("Invalid items"));
    }
    let changed = tokio::task::spawn_blocking(move || {
        let backup = backup::open_saved(&app.stem, &app.data_folder(), &name)?;
        if !wanted.is_empty() {
            let mut store = app.store();
            let Plan { mut changes, before, back } = bring_back::plan(&store, &backup.store, &wanted);
            if changes.is_empty() {
                return Err(bring_back::nothing_found());
            }
            changes.extend(unlogged_media(&store, &before, &back));
            app.back_up_before(&store, back.len())?;
            store.apply(changes)?;
            reading_titles::add_missing(&mut store)?;
        }
        if let Some(copy) = backup.stem.as_ref().filter(|_| !stem_logs.is_empty()) {
            app.back_up_before(&app.store(), stem_logs.len())?;
            app.stem.bring_back(copy, &stem_logs)?;
            backup.restore_pictures(&app.uploads, &app.stem.pictures().unwrap_or_default())?;
        }
        Ok(())
    });
    changed.await.map_err(backup::internal)??;
    Ok(Json(json!({ "message": "Brought back" })))
}

/// A backup holds all data, and a restore replaces it, so only this computer can use them.
async fn only_this_computer(request: Request, next: Next) -> Response {
    if is_from_app(request.headers()) {
        next.run(request).await
    } else {
        ApiError::new("auth.forbidden", 403, "Only this computer can use backups").into_response()
    }
}

pub fn routes() -> Router<App> {
    Router::new()
        .route("/backup", get(backup_file).post(restore).layer(DefaultBodyLimit::max(backup::MAX_BYTES)))
        .route("/backup/weekly", get(weekly_status).post(retry_weekly))
        .route("/backup/folder", put(set_copy_folder))
        .route("/backup/folder/pick", post(pick_folder))
        .route("/backup/saved", get(saved_backups))
        .route("/backup/saved/{name}", post(restore_saved).delete(delete_saved))
        .route("/backup/saved/{name}/items", get(backup_items).post(bring_items_back))
        .layer(from_fn(only_this_computer))
}
