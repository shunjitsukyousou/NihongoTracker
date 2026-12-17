use axum::extract::{Path, RawQuery, State};
use axum::http::StatusCode;
use axum::Json;
use serde_json::{json, Value};

use super::params::Params;
use super::{App, Body};
use crate::activity::{self, Query};
use crate::error::Result;

type CommentPath = Path<(String, String)>;

pub async fn feed(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    if params.one("scope") == Some("user") {
        drop(app.owner(params.one("username").unwrap_or_default())?);
    }
    let query = Query {
        scope: params.one("scope"),
        types: params.one("types"),
        exclude_types: params.one("excludeTypes"),
        before: params.one("before"),
        limit: params.count("limit", 0),
    };
    app.restore().await;
    Ok(Json(activity::feed(&app.store(), &query)?))
}

/// The feed entry of a log has the ID of the log.
pub async fn of_log(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    activity::check_log(&app.store(), &id)?;
    Ok(Json(json!({ "activityId": id })))
}

pub async fn pin(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    activity::pin(&mut app.store(), Some(&id))?;
    Ok(Json(json!({ "pinnedActivity": id })))
}

pub async fn unpin(State(app): State<App>) -> Result<StatusCode> {
    activity::pin(&mut app.store(), None)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn react(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(activity::react(&mut app.store(), &id, &body)?))
}

pub async fn unreact(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    activity::unreact(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn comments(
    State(app): State<App>,
    Path(id): Path<String>,
    RawQuery(query): RawQuery,
) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(activity::list_comments(&app.store(), &id, params.count("page", 1), params.count("limit", 0))?))
}

pub async fn add_comment(
    State(app): State<App>,
    Path(id): Path<String>,
    Body(body): Body,
) -> Result<(StatusCode, Json<Value>)> {
    let comment = activity::add_comment(&mut app.store(), &id, &body)?;
    Ok((StatusCode::CREATED, Json(json!({ "comment": comment }))))
}

pub async fn edit_comment(State(app): State<App>, Path((id, comment)): CommentPath, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(json!({ "comment": activity::edit_comment(&mut app.store(), &id, &comment, &body)? })))
}

pub async fn delete_comment(State(app): State<App>, Path((id, comment)): CommentPath) -> Result<StatusCode> {
    activity::delete_comment(&mut app.store(), &id, &comment)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn like_comment(State(app): State<App>, Path((id, comment)): CommentPath) -> Result<Json<Value>> {
    Ok(Json(activity::like_comment(&mut app.store(), &id, &comment, true)?))
}

pub async fn unlike_comment(State(app): State<App>, Path((id, comment)): CommentPath) -> Result<Json<Value>> {
    Ok(Json(activity::like_comment(&mut app.store(), &id, &comment, false)?))
}
