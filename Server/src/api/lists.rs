use axum::extract::{Path, RawQuery, State};
use axum::http::StatusCode;
use axum::Json;
use chrono::Utc;
use serde_json::{json, Value};

use super::media::lengths_of;
use super::params::Params;
use super::{App, Body};
use crate::error::Result;
use crate::filled_lists::{self, FilledLists, Titles};
use crate::lists::{self, Query};

impl App {
    /// The titles of the lists that fill themselves, and the number of titles whose length the app did not ask for
    /// yet. Only the page of one list asks Jiten. The cards of many lists show what the app knows.
    async fn filled_lists(&self, id: Option<&str>) -> (FilledLists, usize) {
        let (titles, missing) = {
            let store = self.store();
            let lists = filled_lists::with_filter(&store, id);
            if lists.is_empty() {
                return (FilledLists::new(), 0);
            }
            let titles = Titles::read(&store, Utc::now());
            let missing = titles.without_length(&store, &lists);
            (titles, missing)
        };
        let (lengths, waiting) = lengths_of(self, &missing, id.is_some()).await;
        let store = self.store();
        let lists = filled_lists::with_filter(&store, id);
        (filled_lists::fill_all(&store, &titles, &lists, &lengths), waiting)
    }
}

type Created = Result<(StatusCode, Json<Value>)>;

pub async fn browse(State(app): State<App>, RawQuery(query): RawQuery) -> Json<Value> {
    app.restore().await;
    let params = Params::new(query);
    let query = Query {
        search: params.one("q"),
        media_type: params.one("mediaType"),
        sort: params.one("sort"),
        page: params.count("page", 1),
        limit: params.count("limit", 24),
    };
    let (filled, _) = app.filled_lists(None).await;
    Json(lists::browse(&app.store(), &query, &filled))
}

pub async fn of_user(State(app): State<App>, Path(name): Path<String>) -> Result<Json<Value>> {
    drop(app.owner(&name)?);
    app.restore().await;
    let (filled, _) = app.filled_lists(None).await;
    Ok(Json(lists::of_user(&app.store(), &filled)))
}

pub async fn mine(State(app): State<App>, RawQuery(query): RawQuery) -> Json<Value> {
    let params = Params::new(query);
    Json(lists::mine(&app.store(), params.one("mediaType").zip(params.one("mediaId"))))
}

pub async fn read(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    app.restore().await;
    let (filled, waiting) = app.filled_lists(Some(&id)).await;
    let mut answer = lists::read(&app.store(), &id, &filled)?;
    answer["list"]["waiting"] = json!(waiting);
    Ok(Json(answer))
}

/// The genres of the titles of the owner, for the filter of a list.
pub async fn genres(State(app): State<App>) -> Json<Value> {
    Json(json!(Titles::read(&app.store(), Utc::now()).genres()))
}

pub async fn create(State(app): State<App>, Body(body): Body) -> Created {
    let created = lists::create(&mut app.store(), &body)?;
    app.keep(lists::refs(&body)).await;
    Ok((StatusCode::CREATED, Json(created)))
}

pub async fn update(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let updated = lists::update(&mut app.store(), &id, &body)?;
    app.keep(lists::refs(&body)).await;
    Ok(Json(updated))
}

pub async fn delete(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    Ok(Json(lists::delete(&mut app.store(), &id)?))
}

pub async fn add_entry(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let updated = lists::add_entry(&mut app.store(), &id, &body)?;
    app.keep(lists::refs(&body)).await;
    Ok(Json(updated))
}

pub async fn remove_entry(
    State(app): State<App>,
    Path((id, kind, media_id)): Path<(String, String, String)>,
) -> Result<Json<Value>> {
    Ok(Json(lists::remove_entry(&mut app.store(), &id, &kind, &media_id)?))
}
