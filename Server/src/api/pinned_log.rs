use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use serde_json::Value;

use super::App;
use crate::error::Result;
use crate::pinned_log;

pub async fn read(State(app): State<App>) -> Result<Json<Value>> {
    Ok(Json(pinned_log::read(&app.store())?))
}

pub async fn pin(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    pinned_log::pin(&mut app.store(), Some(&id))?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn unpin(State(app): State<App>) -> Result<StatusCode> {
    pinned_log::pin(&mut app.store(), None)?;
    Ok(StatusCode::NO_CONTENT)
}
