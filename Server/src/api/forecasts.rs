//! The Immersion Planner. No handler holds the store while a source answers.
use axum::extract::{Path, RawQuery, State};
use axum::http::StatusCode;
use axum::Json;
use chrono::Utc;
use serde_json::{json, Value};

use super::params::Params;
use super::{App, Body};
use crate::error::Result;
use crate::forecasts::{self, not_measurable, Target};

/// Finds a title and the total to finish it. A title without a total gives `None`.
async fn measure(app: &App, id: &str, kind: &str) -> Result<Option<(Value, Option<Target>)>> {
    // A source that fails counts as a title without a total.
    let Some(media) = app.title(kind, id).await.ok().flatten() else {
        return Ok(None);
    };
    let jiten = match forecasts::needs_jiten(kind, &media) {
        true => app.library.jiten(kind, id, &media).await,
        false => None,
    };
    let characters = jiten.and_then(|detail| detail["mainDeck"]["characterCount"].as_f64());
    let target = forecasts::target_of(kind, &media, characters);
    Ok(Some((media, target)))
}

/// The title and the target of a request. A target that the user typed wins.
async fn target(app: &App, body: &Value) -> Result<(String, String, Value, Target)> {
    let (id, kind) = forecasts::read_title(&body["mediaId"], &body["mediaType"])?;
    let typed = !body["targetTotal"].is_null();
    let media = if typed { app.title(&kind, &id).await.ok().flatten() } else { None };
    if typed {
        let media = media.ok_or_else(not_measurable)?;
        let target = forecasts::manual_target(body, Some(&media))?.ok_or_else(not_measurable)?;
        return Ok((id, kind, media, target));
    }
    match measure(app, &id, &kind).await? {
        Some((media, Some(target))) => Ok((id, kind, media, target)),
        _ => Err(not_measurable()),
    }
}

pub async fn list(State(app): State<App>) -> Json<Value> {
    Json(forecasts::list(&app.store(), Utc::now()))
}

pub async fn availability(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let (id, kind) = forecasts::read_title(&json!(params.one("mediaId")), &json!(params.one("mediaType")))?;
    let target = measure(&app, &id, &kind).await?.and_then(|(_, target)| target);
    Ok(Json(json!({
        "hasReliableTarget": target.is_some(),
        "target": target.map(|target| json!({ "metric": target.metric, "total": crate::stats::number(target.total) })),
    })))
}

pub async fn preview(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let (id, kind, _, target) = target(&app, &body).await?;
    Ok(Json(forecasts::preview(&app.store(), &id, &kind, &target, &body, Utc::now())?))
}

pub async fn create(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    let (id, kind, media, target) = target(&app, &body).await?;
    let plan = forecasts::create(&mut app.store(), &id, &kind, &media, target, &body)?;
    app.keep(vec![(kind, id)]).await;
    Ok((StatusCode::CREATED, Json(plan)))
}

pub async fn update(State(app): State<App>, Path(plan_id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let plan = forecasts::find(&app.store(), &plan_id)?;
    // Only an episode target reads the title, for the length of an episode.
    let media = match body["metric"].as_str() {
        Some("episodes") => {
            let field = |name: &str| plan[name].as_str().unwrap_or_default().to_string();
            app.title(&field("mediaType"), &field("mediaId")).await.ok().flatten()
        }
        _ => None,
    };
    Ok(Json(forecasts::update(&mut app.store(), &plan_id, &body, media.as_ref())?))
}

pub async fn delete(State(app): State<App>, Path(plan_id): Path<String>) -> Result<Json<Value>> {
    forecasts::delete(&mut app.store(), &plan_id)?;
    Ok(Json(json!({ "message": "Forecast deleted successfully" })))
}
