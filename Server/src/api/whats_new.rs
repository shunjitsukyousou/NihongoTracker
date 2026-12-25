//! The changes of the app since the last visit of the owner. Only this computer has these routes, because
//! the seen version belongs to it.
use axum::extract::State;
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::{json, Value};

use super::App;
use crate::error::Result;
use crate::whats_new;

async fn read(State(app): State<App>) -> Json<Value> {
    Json(whats_new::view(&app.store(), app.version.as_deref()))
}

async fn mark_seen(State(app): State<App>) -> Result<Json<Value>> {
    whats_new::mark_seen(&mut app.store(), app.version.as_deref())?;
    Ok(Json(json!({ "message": "Seen" })))
}

pub fn routes() -> Router<App> {
    Router::new().route("/whats-new", get(read)).route("/whats-new/seen", post(mark_seen))
}
