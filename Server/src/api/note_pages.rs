//! The pages of the notebook, and what the texts mention.
use axum::extract::{Path, RawQuery, State};
use axum::http::StatusCode;
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{json, Value};

use super::params::Params;
use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::note_pages::{self, Notebook};

fn notebook(params: &Params) -> Result<Notebook> {
    Notebook::read(params.one("type"), params.one("mediaId"))
}

async fn list(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    Ok(Json(json!(note_pages::list(&app.store(), &notebook(&Params::new(query))?))))
}

async fn categories(State(app): State<App>) -> Json<Value> {
    Json(note_pages::categories(&app.store()))
}

async fn add(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    let notebook = Notebook::read(body["type"].as_str(), body["mediaId"].as_str())?;
    if let Notebook::Title(kind, id) = &notebook {
        // The page can outlive the logs, so the title must stay in the cache.
        app.title(kind, id).await?.ok_or_else(|| ApiError::new("media.notFound", 404, "Media not found"))?;
        app.keep(vec![(kind.to_string(), id.clone())]).await;
    }
    Ok((StatusCode::CREATED, Json(note_pages::add(&mut app.store(), &notebook, &body)?)))
}

async fn read(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    Ok(Json(note_pages::read(&app.store(), &id)?))
}

async fn update(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(note_pages::update(&mut app.store(), &id, &body)?))
}

async fn delete(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    note_pages::delete(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn find(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let notebook = notebook(&params)?;
    Ok(Json(json!(note_pages::find(&app.store(), &app.stem, &notebook, params.one("search").unwrap_or_default()))))
}

async fn card(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    Ok(Json(note_pages::card(&app.store(), &app.stem, &kind, &id)?))
}

async fn mentioned_in(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    Ok(Json(note_pages::mentioned_in(&app.store(), &app.stem, &kind, &id)?))
}

pub(super) fn routes() -> Router<App> {
    Router::new()
        .route("/notes/pages", get(list).post(add))
        .route("/notes/pages/{id}", get(read).patch(update).delete(delete))
        .route("/notes/categories", get(categories))
        .route("/notes/find", get(find))
        .route("/notes/card/{kind}/{id}", get(card))
        .route("/notes/mentioned-in/{kind}/{id}", get(mentioned_in))
}
