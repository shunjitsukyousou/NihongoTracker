//! The routes of the quizzes. `quizzes.rs` has the rules.
use axum::extract::{Path, RawQuery, State};
use axum::http::{HeaderMap, StatusCode};
use axum::Json;
use serde_json::Value;

use super::params::Params;
use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::quizzes;

const REPORTS: usize = 20;
const MAX_KEY: usize = 200;

pub async fn decks(State(app): State<App>) -> Json<Value> {
    Json(quizzes::decks(&app.store()))
}

pub async fn deck(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    Ok(Json(quizzes::deck(&app.store(), &id)?))
}

pub async fn create_deck(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    Ok((StatusCode::CREATED, Json(quizzes::create_deck(&mut app.store(), &body)?)))
}

pub async fn update_deck(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(quizzes::update_deck(&mut app.store(), &id, &body)?))
}

pub async fn delete_deck(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    quizzes::delete_deck(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

fn channel(params: &Params) -> Result<&str> {
    params.one("channel").ok_or_else(|| ApiError::invalid("Validation Error: channel"))
}

pub async fn reports(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(quizzes::reports(&app.store(), channel(&params)?, params.count("limit", REPORTS))))
}

pub async fn add_report(State(app): State<App>, headers: HeaderMap, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    let key = headers.get("idempotency-key").and_then(|key| key.to_str().ok());
    if key.is_some_and(|key| key.is_empty() || key.len() > MAX_KEY) {
        return Err(ApiError::invalid("Invalid idempotency key"));
    }
    Ok((StatusCode::CREATED, Json(quizzes::add_report(&mut app.store(), key, &body)?)))
}

pub async fn delete_report(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    quizzes::delete_report(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn mistakes(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(quizzes::mistakes(&app.store(), channel(&params)?)))
}
