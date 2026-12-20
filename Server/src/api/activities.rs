use axum::extract::{Path, RawQuery, State};
use axum::http::StatusCode;
use axum::Json;
use serde_json::{json, Value};

use super::params::Params;
use super::App;
use crate::activity::{self, Query};
use crate::error::Result;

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
