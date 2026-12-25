use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use chrono::Utc;
use serde_json::{json, Value};

use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::log::{date_text, new_id};
use crate::store::{Change, Kind, Store};
use crate::user::owner_id;

fn name_is_free(store: &Store, name: &str, id: &str) -> Result<()> {
    if store.documents(Kind::Tag).any(|tag| tag["name"] == name && tag["_id"] != id) {
        return Err(ApiError::new("tag.nameExists", 400, "A tag with this name already exists"));
    }
    Ok(())
}

fn field(body: &Value, name: &str) -> Option<String> {
    body[name].as_str().map(str::trim).filter(|text| !text.is_empty()).map(String::from)
}

pub async fn list(State(app): State<App>, Path(name): Path<String>) -> Result<Json<Value>> {
    let store = app.owner(&name)?;
    let mut tags: Vec<&Value> = store.documents(Kind::Tag).collect();
    tags.sort_by(|a, b| a["name"].as_str().cmp(&b["name"].as_str()));
    Ok(Json(json!(tags)))
}

pub async fn create(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    let (Some(name), Some(color)) = (field(&body, "name"), field(&body, "color")) else {
        return Err(ApiError::new("tag.fieldsRequired", 400, "Name and color are required"));
    };
    let mut store = app.store();
    let id = new_id();
    name_is_free(&store, &name, &id)?;
    let now = date_text(&Utc::now());
    let tag = json!({
        "_id": id, "user": owner_id(&store), "name": name, "color": color, "createdAt": now, "updatedAt": now,
    });
    store.apply(vec![Change::Put(Kind::Tag, id, tag.clone())])?;
    Ok((StatusCode::CREATED, Json(tag)))
}

fn find(store: &Store, id: &str) -> Result<Value> {
    store.document(Kind::Tag, id).cloned().ok_or_else(|| ApiError::new("tag.notFound", 404, "Tag not found"))
}

pub async fn update(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let mut store = app.store();
    let mut tag = find(&store, &id)?;
    if let Some(name) = field(&body, "name") {
        name_is_free(&store, &name, &id)?;
        tag["name"] = json!(name);
    }
    if let Some(color) = field(&body, "color") {
        tag["color"] = json!(color);
    }
    tag["updatedAt"] = json!(date_text(&Utc::now()));
    store.apply(vec![Change::Put(Kind::Tag, id, tag.clone())])?;
    Ok(Json(tag))
}

/// Deletes a tag and removes it from all logs.
pub async fn delete(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let mut store = app.store();
    find(&store, &id)?;
    let mut changes: Vec<Change> = store
        .logs()
        .filter(|log| log.tags.contains(&id))
        .map(|log| {
            let mut log = log.clone();
            log.tags.retain(|tag| *tag != id);
            Change::PutLog(Box::new(log))
        })
        .collect();
    app.back_up_before(&store, changes.len())?;
    changes.push(Change::Delete(Kind::Tag, id));
    store.apply(changes)?;
    Ok(Json(json!({ "message": "Tag deleted successfully" })))
}
