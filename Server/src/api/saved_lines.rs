//! The lines that the owner saved on a title.
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::routing::{get, patch};
use axum::{Json, Router};
use serde_json::{json, Value};

use super::{App, Body};
use crate::error::Result;
use crate::saved_lines;

async fn list(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Json<Value> {
    Json(json!(saved_lines::list(&app.store(), &app.data_folder(), &kind, &id)))
}

async fn from_texthooker(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Json<Value> {
    Json(json!(saved_lines::from_texthooker(&app.store(), &kind, &id)))
}

async fn add(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    Body(body): Body,
) -> Result<(StatusCode, Json<Value>)> {
    let line = saved_lines::add(&mut app.store(), &app.data_folder(), &kind, &id, &body)?;
    Ok((StatusCode::CREATED, Json(line)))
}

async fn update(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(saved_lines::update(&mut app.store(), &app.data_folder(), &id, &body)?))
}

async fn delete(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    saved_lines::delete(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

pub(super) fn routes() -> Router<App> {
    Router::new()
        .route("/saved-lines/{id}", patch(update).delete(delete))
        .route("/saved-lines/title/{type}/{id}", get(list).post(add))
        .route("/saved-lines/title/{type}/{id}/texthooker", get(from_texthooker))
}
