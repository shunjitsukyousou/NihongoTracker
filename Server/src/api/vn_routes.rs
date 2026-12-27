//! Routes and endings of a VN. No handler holds the store while VNDB answers.
use axum::extract::{Path, State};
use axum::Json;
use serde_json::{json, Value};

use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::sources::vndb;
use crate::{own_titles, vn_routes};

fn not_found() -> ApiError {
    ApiError::new("vnRoute.mediaNotFound", 404, "Visual novel not found")
}

/// The VNDB characters of a VN. The routes still work when VNDB does not answer.
async fn characters(app: &App, id: &str) -> Vec<Value> {
    match app.library.characters(id).await {
        Ok(characters) => characters.to_vec(),
        Err(error) => {
            crate::problems::report(format!("Could not read VN characters: {error}"));
            Vec::new()
        }
    }
}

/// Whether an ID can be the one of a VN, from VNDB or from the owner.
fn has_routes(id: &str) -> bool {
    vndb::is_vn_id(id) || own_titles::is_own(id)
}

/// Checks that a VN exists before something new refers to it.
async fn existing_vn(app: &App, id: &str) -> Result<()> {
    let found = has_routes(id) && app.title("vn", id).await.ok().flatten().is_some();
    if found {
        Ok(())
    } else {
        Err(not_found())
    }
}

async fn list(app: &App, id: &str) -> Value {
    let characters = characters(app, id).await;
    vn_routes::list(&app.store(), id, json!(characters))
}

pub async fn routes(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    if !has_routes(&id) {
        return Err(not_found());
    }
    Ok(Json(list(&app, &id).await))
}

pub async fn add_route(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    existing_vn(&app, &id).await?;
    let characters = characters(&app, &id).await;
    let route_id = vn_routes::create(&mut app.store(), &id, &body, &characters)?;
    let mut result = vn_routes::list(&app.store(), &id, json!(characters));
    result["routeId"] = json!(route_id);
    Ok(Json(result))
}

pub async fn update_route(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let media_id = vn_routes::update(&mut app.store(), &id, &body)?;
    Ok(Json(list(&app, &media_id).await))
}

pub async fn set_order(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    vn_routes::set_order(&mut app.store(), &id, &body)?;
    Ok(Json(list(&app, &id).await))
}

pub async fn finish(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let media_id = vn_routes::update(&mut app.store(), &id, &json!({ "completed": true }))?;
    Ok(Json(list(&app, &media_id).await))
}

pub async fn unfinish(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let media_id = vn_routes::update(&mut app.store(), &id, &json!({ "completed": false }))?;
    Ok(Json(list(&app, &media_id).await))
}

pub async fn delete_route(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let mut store = app.store();
    app.back_up_before(&store, vn_routes::logs_of_route(&store, &id).count())?;
    vn_routes::delete(&mut store, &id)?;
    Ok(Json(json!({ "message": "Route deleted" })))
}

pub async fn endings(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    if !has_routes(&id) {
        return Err(not_found());
    }
    Ok(Json(vn_routes::endings(&app.store(), &id)))
}

pub async fn add_ending(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    existing_vn(&app, &id).await?;
    let characters = characters(&app, &id).await;
    let ending_id = vn_routes::add_ending(&mut app.store(), &id, &body, &characters)?;
    let mut result = vn_routes::endings(&app.store(), &id);
    result["endingId"] = json!(ending_id);
    Ok(Json(result))
}

pub async fn delete_ending(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    vn_routes::delete_ending(&mut app.store(), &id)?;
    Ok(Json(json!({ "message": "Ending deleted" })))
}
