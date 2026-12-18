use axum::extract::{Multipart, State};
use axum::Json;
use chrono::Utc;
use serde_json::{json, Value};

use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::settings::{self, Form};
use crate::stats::user_stats;
use crate::store::Store;
use crate::uploads::{self, File};
use crate::{customization, languages, user};

/// Two images and the text of the form.
pub const MAX_FORM_BYTES: usize = 2 * uploads::MAX_BYTES + 1024 * 1024;

fn form_error(error: axum::extract::multipart::MultipartError) -> ApiError {
    if error.status() == axum::http::StatusCode::PAYLOAD_TOO_LARGE {
        uploads::too_large()
    } else {
        ApiError::invalid(error.body_text())
    }
}

async fn read_form(mut parts: Multipart) -> Result<Form> {
    let mut form = Form::default();
    while let Some(part) = parts.next_field().await.map_err(form_error)? {
        let name = part.name().unwrap_or_default().to_string();
        if part.file_name().is_none() {
            let text = part.text().await.map_err(form_error)?;
            form.fields.insert(name, text);
            continue;
        }
        let mime = part.content_type().unwrap_or_default().to_ascii_lowercase();
        let file = Some(File { mime, bytes: part.bytes().await.map_err(form_error)?.to_vec() });
        match name.as_str() {
            "avatar" => form.avatar = file,
            "banner" => form.banner = file,
            _ => {
                let message = "Invalid field name. Only avatar and banner uploads are allowed.";
                return Err(ApiError::new("upload.invalidFieldName", 400, message));
            }
        }
    }
    Ok(form)
}

pub async fn update_profile(State(app): State<App>, parts: Multipart) -> Result<Json<Value>> {
    let form = read_form(parts).await?;
    let mut store = app.store();
    settings::update_profile(&mut store, &app.uploads, &form)?;
    Ok(Json(user::authenticated(&store)))
}

pub async fn clear_data(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let mut store = app.store();
    settings::clear_data(&mut store, &app.uploads, &body)?;
    Ok(Json(json!({ "message": "User data cleared", "user": user::authenticated(&store) })))
}

pub async fn stats_layout(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(settings::stats_layout(&mut app.store(), &body)?))
}

pub async fn profile_layout(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(settings::profile_layout(&mut app.store(), &body)?))
}

pub async fn social_privacy(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(settings::social_privacy(&mut app.store(), &body)?))
}

pub async fn hidden_media(State(app): State<App>) -> Json<Value> {
    Json(json!(settings::hidden_recent_media(&app.store())))
}

pub async fn hide_media(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(settings::hide_recent_media(&mut app.store(), &body)?))
}

pub async fn favorites(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    settings::update_favorites(&mut app.store(), &body)?;
    app.restore().await;
    Ok(Json(json!({ "favorites": settings::favorites(&app.store()) })))
}

pub async fn custom_themes(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(settings::custom_themes(&mut app.store(), &body)?))
}

/// Saves the languages that the user learns. The first one is the default of new logs.
pub async fn immersion_languages(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let codes = languages::read_list(&body)?;
    let mut store = app.store();
    let change = user::change(&store, |user| user["settings"]["immersionLanguages"] = languages::list_value(&codes));
    store.apply(vec![change])?;
    Ok(Json(user::authenticated(&store)))
}

pub async fn manual_immersion(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(settings::add_manual_immersion(&mut app.store(), &body)?))
}

pub async fn digest(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(settings::digest(&mut app.store(), &body)?))
}

fn stats(store: &Store) -> Value {
    user_stats(store, user::day_rule(store), Utc::now())
}

pub async fn customization(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    Json(customization::report(&store, &stats(&store)))
}

pub async fn customize(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let mut store = app.store();
    let stats = stats(&store);
    Ok(Json(customization::update(&mut store, &stats, &body)?))
}
