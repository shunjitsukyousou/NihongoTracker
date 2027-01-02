//! The moments that the owner writes into the story. `GET /users/{name}/story` shows them.
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::routing::{patch, post};
use axum::{Json, Router};
use serde_json::Value;

use super::{App, Body};
use crate::error::Result;
use crate::story_moments;

async fn add(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    Ok((StatusCode::CREATED, Json(story_moments::add(&mut app.store(), &body)?)))
}

async fn update(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(story_moments::update(&mut app.store(), &id, &body)?))
}

async fn delete(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    story_moments::delete(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

pub(super) fn routes() -> Router<App> {
    Router::new().route("/story-moments", post(add)).route("/story-moments/{id}", patch(update).delete(delete))
}
