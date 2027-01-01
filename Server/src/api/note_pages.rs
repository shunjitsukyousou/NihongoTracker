//! The pages of the notebook, and what the texts mention.
use std::time::Duration;

use axum::extract::{Path, RawQuery, State};
use axum::http::StatusCode;
use axum::routing::{get, post, put};
use axum::{Json, Router};
use serde_json::{json, Value};

use super::params::Params;
use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::library::Ref;
use crate::note_pages::{self, Notebook};
use crate::{note_copies, notebooks, series};

/// The time that the suggestions wait for the sources of a series. The next search finds their answer.
const SERIES_WAIT: Duration = Duration::from_secs(2);

impl App {
    /// The notes of a title can outlive its logs, so the title must stay in the cache.
    async fn keep_title_of(&self, notebook: &Notebook) -> Result<()> {
        let Some((kind, id)) = notebook.title() else { return Ok(()) };
        self.title(&kind, &id).await?.ok_or_else(|| ApiError::new("media.notFound", 404, "Media not found"))?;
        self.keep(vec![(kind, id)]).await;
        Ok(())
    }

    /// The other titles of the same series that have pages.
    async fn noted_in_series(&self, notebook: &Notebook) -> Vec<Ref> {
        let Some(start) = notebook.title() else { return Vec::new() };
        let mut others = note_pages::titles(&self.store());
        others.remove(&start);
        if others.is_empty() {
            return Vec::new();
        }
        let Ok((found, ..)) = tokio::time::timeout(SERIES_WAIT, self.walk(&start)).await else { return Vec::new() };
        others.into_iter().filter(|(kind, id)| found.places.contains(&series::place(kind, id))).collect()
    }

    async fn notebook_view(&self, notebook: &Notebook) -> Value {
        let in_series = self.noted_in_series(notebook).await;
        notebooks::view(&self.store(), notebook, &in_series)
    }
}

async fn read_notebook(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    Ok(Json(app.notebook_view(&notebook(&Params::new(query))?).await))
}

async fn change_notebook(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let notebook = Notebook::read(body["type"].as_str(), body["mediaId"].as_str())?;
    app.keep_title_of(&notebook).await?;
    notebooks::update(&mut app.store(), &notebook, &body)?;
    Ok(Json(app.notebook_view(&notebook).await))
}

async fn save_draft(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    let notebook = Notebook::read(body["type"].as_str(), body["mediaId"].as_str())?;
    notebooks::save_draft(&mut app.store(), &notebook, &body["text"], &body["textBefore"])?;
    Ok(StatusCode::NO_CONTENT)
}

/// A log has the note now.
async fn take_draft(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    let notebook = Notebook::read(body["type"].as_str(), body["mediaId"].as_str())?;
    notebooks::take_draft(&mut app.store(), &notebook, body["text"].as_str().unwrap_or_default())?;
    Ok(StatusCode::NO_CONTENT)
}

/// Connects two titles, or takes the connection away with `isConnected: false`.
async fn connect(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let notebook = Notebook::read(body["type"].as_str(), body["mediaId"].as_str())?;
    let other = Notebook::read(body["other"]["type"].as_str(), body["other"]["mediaId"].as_str())?;
    let is_connected = body["isConnected"] != false;
    if is_connected {
        app.keep_title_of(&notebook).await?;
        app.keep_title_of(&other).await?;
    }
    notebooks::connect(&mut app.store(), &notebook, &other, is_connected)?;
    Ok(Json(app.notebook_view(&notebook).await))
}

async fn add_character(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let notebook = Notebook::read(body["type"].as_str(), body["mediaId"].as_str())?;
    let Notebook::Title(kind, id) = &notebook else { return Err(ApiError::invalid("Invalid notebook")) };
    let characters = app.library.characters_of(kind, id).await?;
    let found = characters.iter().find(|character| character["characterId"] == body["characterId"]);
    let found = found.ok_or_else(|| ApiError::new("favorites.unknownCharacter", 404, "This title has no such character"))?;
    app.keep_title_of(&notebook).await?;
    Ok(Json(note_pages::of_character(&mut app.store(), &notebook, found)?))
}

fn notebook(params: &Params) -> Result<Notebook> {
    Notebook::read(params.one("type"), params.one("mediaId"))
}

async fn list(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    Ok(Json(json!(note_pages::list(&app.store(), &notebook(&Params::new(query))?))))
}

async fn colors(State(app): State<App>) -> Json<Value> {
    Json(note_pages::colors(&app.store()))
}

async fn add(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    let notebook = Notebook::read(body["type"].as_str(), body["mediaId"].as_str())?;
    app.keep_title_of(&notebook).await?;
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
    let search = params.one("search").unwrap_or_default();
    // An empty search shows only the own pages, so it needs no series.
    let mut connected = if search.is_empty() { Vec::new() } else { app.noted_in_series(&notebook).await };
    let store = app.store();
    connected.extend(notebooks::connected(&store, &notebook));
    Ok(Json(note_pages::find(&store, &app.stem, &notebook, &connected, search)))
}

async fn card(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    Ok(Json(note_pages::card(&app.store(), &app.stem, &kind, &id)?))
}

async fn mentioned_in(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    Ok(Json(note_pages::mentioned_in(&app.store(), &app.stem, &kind, &id)?))
}

async fn copies(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    Ok(Json(json!(note_copies::list(&app.store(), &app.stem, &notebook(&Params::new(query))?))))
}

async fn restore_copy(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    note_copies::restore(&mut app.store(), &app.stem, &id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn delete_copy(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    note_copies::delete(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

pub(super) fn routes() -> Router<App> {
    Router::new()
        .route("/notes/pages", get(list).post(add))
        .route("/notes/pages/{id}", get(read).patch(update).delete(delete))
        .route("/notes/colors", get(colors))
        .route("/notes/notebook", get(read_notebook).patch(change_notebook))
        .route("/notes/draft", put(save_draft))
        .route("/notes/draft/taken", post(take_draft))
        .route("/notes/connections", post(connect))
        .route("/notes/characters", post(add_character))
        .route("/notes/copies", get(copies))
        .route("/notes/copies/{id}", axum::routing::delete(delete_copy))
        .route("/notes/copies/{id}/restore", post(restore_copy))
        .route("/notes/find", get(find))
        .route("/notes/card/{kind}/{id}", get(card))
        .route("/notes/mentioned-in/{kind}/{id}", get(mentioned_in))
}
