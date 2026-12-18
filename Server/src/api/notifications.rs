use axum::extract::{Path, RawQuery, State};
use axum::http::StatusCode;
use axum::Json;
use chrono::Utc;
use serde_json::Value;

use super::params::Params;
use super::App;
use crate::error::Result;
use crate::notifications;

pub async fn summary(State(app): State<App>) -> Json<Value> {
    Json(notifications::summary(&app.store(), Utc::now()))
}

pub async fn list(State(app): State<App>, RawQuery(query): RawQuery) -> Json<Value> {
    let params = Params::new(query);
    let (page, limit) = (params.count("page", 1), params.count("limit", 0));
    Json(notifications::list(&app.store(), page, limit, Utc::now()))
}

pub async fn read(State(app): State<App>) -> Result<StatusCode> {
    notifications::mark_all(&mut app.store(), true)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn unread(State(app): State<App>) -> Result<StatusCode> {
    notifications::mark_all(&mut app.store(), false)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    notifications::delete(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}
