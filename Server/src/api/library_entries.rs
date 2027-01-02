//! The library: the games and other programs of the owner, on all computers. See `../library_entries.rs`.
//! `programs::routes` has these routes, so only the app on this computer can use them.
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::routing::{get, post, put};
use axum::{Json, Router};
use chrono::Utc;
use serde_json::{json, Value};

use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::{disk, library_entries, programs};

async fn list(State(app): State<App>) -> Json<Value> {
    Json(json!(library_entries::list(&app.store())))
}

/// Adds an entry. With `detected`, the time of that detection moves to a play session of its program.
async fn add(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    let mut store = app.store();
    let entry = library_entries::add(&mut store, &body)?;
    if let Some(detected) = body["detected"].as_str().filter(|_| !entry["program"].is_null()) {
        app.tracker().adopt(&mut store, detected, &entry["program"], Utc::now())?;
    }
    Ok((StatusCode::CREATED, Json(entry)))
}

/// One entry, with the `state` of its program on the disk.
async fn read(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Json<Value> {
    let Some(mut entry) = library_entries::read(&app.store(), &kind, &id) else { return Json(Value::Null) };
    if !entry["program"].is_null() {
        let program = entry["program"].clone();
        entry["state"] = json!(tokio::task::spawn_blocking(move || disk::state_of(&program)).await.ok());
    }
    Json(entry)
}

async fn change(State(app): State<App>, Path((kind, id)): Path<(String, String)>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(library_entries::change(&mut app.store(), &kind, &id, &body)?))
}

async fn delete(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<StatusCode> {
    library_entries::delete(&mut app.store(), &kind, &id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn open_link(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<StatusCode> {
    let address = library_entries::address(&app.store(), &kind, &id)?;
    let opened = tokio::task::spawn_blocking(move || library_entries::open(&address)).await;
    opened.map_err(|_| ApiError::new("library.linkFailed", 500, "The link did not open"))??;
    Ok(StatusCode::NO_CONTENT)
}

/// Chooses if meikipop starts with a program on this computer.
async fn set_meikipop(State(app): State<App>, Path((kind, id)): Path<(String, String)>, Body(body): Body) -> Result<Json<Value>> {
    let is_on = body["on"].as_bool().ok_or_else(|| ApiError::invalid("Invalid choice"))?;
    Ok(Json(programs::set_meikipop(&mut app.store(), &kind, &id, is_on)?))
}

pub(super) fn routes() -> Router<App> {
    Router::new()
        .route("/library", get(list).post(add))
        .route("/library/{type}/{id}", get(read).put(change).delete(delete))
        .route("/library/{type}/{id}/open-link", post(open_link))
        .route("/programs/{type}/{id}/meikipop", put(set_meikipop))
}
