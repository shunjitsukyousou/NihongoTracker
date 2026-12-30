//! The routes of the quizzes. `quizzes.rs` has the rules.
use axum::body::Bytes;
use axum::extract::{Path, RawQuery, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::Redirect;
use axum::Json;
use serde_json::{json, Value};

use super::params::Params;
use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::{quiz_files, quizzes};

const REPORTS: usize = 20;
const MAX_KEY: usize = 200;

pub async fn decks(State(app): State<App>) -> Json<Value> {
    Json(quizzes::decks(&app.store()))
}

pub async fn deck(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let mut deck = quizzes::deck(&app.store(), &id)?;
    deck["missingAudio"] = json!(quiz_files::missing_audio(&app.uploads, &deck));
    Ok(Json(deck))
}

/// The cards of one quiz: `?deck=<id>`, once for each deck of a mix.
pub async fn cards(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let decks: Vec<&str> = params.all("deck").collect();
    Ok(Json(quizzes::cards(&app.store(), &decks)?))
}

/// Goes to the file of a card. Each page finds it by the deck and the name, so a report needs no address.
pub async fn file(State(app): State<App>, Path((id, name)): Path<(String, String)>) -> Result<Redirect> {
    Ok(Redirect::temporary(&quiz_files::address(&app.store(), &app.uploads, &id, &name)?))
}

pub async fn add_audio(State(app): State<App>, Path((id, name)): Path<(String, String)>, bytes: Bytes) -> Result<StatusCode> {
    quiz_files::add_audio(&app.store(), &app.uploads, &id, &name, &bytes)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn add_image(State(app): State<App>, bytes: Bytes) -> Result<(StatusCode, Json<Value>)> {
    Ok((StatusCode::CREATED, Json(json!({ "url": quiz_files::add_image(&app.uploads, &bytes)? }))))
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

pub async fn correct_report(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(quizzes::correct_report(&mut app.store(), &id, &body)?))
}

pub async fn delete_report(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    quizzes::delete_report(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn mistakes(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(quizzes::mistakes(&app.store(), channel(&params)?)))
}
