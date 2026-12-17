use axum::extract::{Path, RawQuery, State};
use axum::http::StatusCode;
use axum::Json;
use serde_json::Value;

use super::params::Params;
use super::{App, Body};
use crate::error::Result;
use crate::lists::{self, Query};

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
    Json(lists::browse(&app.store(), &query))
}

pub async fn of_user(State(app): State<App>, Path(name): Path<String>) -> Result<Json<Value>> {
    drop(app.owner(&name)?);
    app.restore().await;
    Ok(Json(lists::of_user(&app.store())))
}

pub async fn mine(State(app): State<App>, RawQuery(query): RawQuery) -> Json<Value> {
    let params = Params::new(query);
    Json(lists::mine(&app.store(), params.one("mediaType").zip(params.one("mediaId"))))
}

pub async fn read(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    app.restore().await;
    Ok(Json(lists::read(&app.store(), &id)?))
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

pub async fn like(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    Ok(Json(lists::toggle_like(&mut app.store(), &id)?))
}

pub async fn copy(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Created {
    Ok((StatusCode::CREATED, Json(lists::copy(&mut app.store(), &id, &body)?)))
}

pub async fn comments(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    Ok(Json(lists::list_comments(&app.store(), &id)?))
}

pub async fn add_comment(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Created {
    Ok((StatusCode::CREATED, Json(lists::add_comment(&mut app.store(), &id, &body)?)))
}

pub async fn delete_comment(
    State(app): State<App>,
    Path((id, comment_id)): Path<(String, String)>,
) -> Result<Json<Value>> {
    Ok(Json(lists::delete_comment(&mut app.store(), &id, &comment_id)?))
}
