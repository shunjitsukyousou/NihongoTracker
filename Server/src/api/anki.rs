//! Anki decks and the review time of AnkiConnect. No handler holds the store while Anki answers.
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use chrono::Utc;
use serde_json::Value;

use super::{App, Body};
use crate::anki;
use crate::error::Result;
use crate::user;

pub async fn overview(State(app): State<App>) -> Json<Value> {
    let attached = {
        let store = app.store();
        anki::attached(&store, user::day_rule(&store), Utc::now())
    };
    Json(anki::overview(&app.anki, attached).await)
}

pub async fn attach(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    Ok((StatusCode::CREATED, Json(anki::attach(&mut app.store(), &body)?)))
}

pub async fn update(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(anki::update(&mut app.store(), &id, &body)?))
}

pub async fn detach(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    anki::detach(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}
