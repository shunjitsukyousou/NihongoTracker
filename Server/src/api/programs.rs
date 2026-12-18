//! Programs that open titles, and the play sessions of the focus tracker.
//! Only pages of the app on this computer use these routes. Phones and API keys cannot start programs.
use std::time::{Duration, Instant};

use axum::extract::{Path, Request, State};
use axum::http::StatusCode;
use axum::middleware::{from_fn, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use chrono::Utc;
use serde_json::{json, Value};

use super::{is_from_app, App, Body};
use crate::error::{ApiError, Result};
use crate::{foreground, programs};

const STEP: Duration = Duration::from_secs(1);
/// A longer step means that the computer was asleep. That time does not count.
const MAX_STEP_SECONDS: f64 = 5.0;

async fn only_this_computer(request: Request, next: Next) -> Response {
    if is_from_app(request.headers()) {
        next.run(request).await
    } else {
        ApiError::new("auth.forbidden", 403, "Only the app on this computer can use programs").into_response()
    }
}

impl App {
    /// Saves the open play sessions before the server stops.
    pub(super) fn save_play_sessions(&self) {
        let mut store = self.store();
        if let Err(error) = self.tracker().save(&mut store) {
            eprintln!("The play sessions were not saved: {error}");
        }
    }

    fn tracker(&self) -> std::sync::MutexGuard<'_, programs::Tracker> {
        self.tracker.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub(super) fn start_focus_tracker(&self) {
        if !foreground::SUPPORTED {
            return;
        }
        let app = self.clone();
        tokio::spawn(async move {
            let mut last = Instant::now();
            loop {
                tokio::time::sleep(STEP).await;
                let step = last.elapsed().as_secs_f64();
                last = Instant::now();
                let focus = tokio::task::spawn_blocking(foreground::current).await.ok().flatten();
                let focus = focus.filter(|focus| focus.idle_seconds < programs::IDLE_SECONDS);
                let step = if step > MAX_STEP_SECONDS { 0.0 } else { step };
                let mut store = app.store();
                let mut tracker = app.tracker.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
                if let Err(error) = tracker.step(&mut store, focus.as_ref(), Utc::now(), step) {
                    eprintln!("The focus tracker failed: {error}");
                }
            }
        });
    }
}

async fn status() -> Json<Value> {
    Json(json!({ "tracking": foreground::SUPPORTED, "canPick": foreground::CAN_PICK }))
}

async fn list(State(app): State<App>) -> Json<Value> {
    Json(json!(programs::list(&app.store())))
}

/// Adds a program with a custom name. A program of a title uses `PUT /programs/{type}/{id}`.
async fn add(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    let mut store = app.store();
    let program = programs::add_custom(&mut store, &body)?;
    if let Some(detected) = body["detected"].as_str() {
        app.tracker().adopt(&mut store, detected, &program, Utc::now())?;
    }
    Ok((StatusCode::CREATED, Json(program)))
}

async fn open_windows(State(app): State<App>) -> Json<Value> {
    let windows = tokio::task::spawn_blocking(foreground::windows).await.unwrap_or_default();
    Json(json!(programs::open_windows(&app.store(), windows)))
}

async fn read(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Json<Value> {
    Json(programs::read(&app.store(), &kind, &id).unwrap_or(Value::Null))
}

/// Links a program. With `detected`, the time of that detection moves to a play session.
async fn link(State(app): State<App>, Path((kind, id)): Path<(String, String)>, Body(body): Body) -> Result<Json<Value>> {
    let mut store = app.store();
    let program = programs::link(&mut store, &kind, &id, &body)?;
    if let Some(detected) = body["detected"].as_str() {
        app.tracker().adopt(&mut store, detected, &program, Utc::now())?;
    }
    Ok(Json(program))
}

async fn unlink(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<StatusCode> {
    programs::unlink(&mut app.store(), &kind, &id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn launch(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    Ok(Json(programs::launch(&mut app.store(), &kind, &id)?))
}

/// Opens the file dialog of the system on this computer.
async fn pick() -> Result<Json<Value>> {
    if !foreground::CAN_PICK {
        return Err(ApiError::new("programs.cannotPick", 404, "This build cannot show a file dialog"));
    }
    let path = tokio::task::spawn_blocking(foreground::pick_program).await.ok().flatten();
    Ok(Json(json!({ "path": path })))
}

async fn sessions(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    Json(json!(app.tracker().sessions(&store)))
}

async fn detected(State(app): State<App>) -> Json<Value> {
    Json(json!(app.tracker().detected()))
}

async fn ignore(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    let id = body["id"].as_str().filter(|id| !id.trim().is_empty()).ok_or_else(|| ApiError::invalid("id is required"))?;
    let mut store = app.store();
    app.tracker().ignore(&mut store, id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn ignored(State(app): State<App>) -> Json<Value> {
    Json(json!(programs::ignored(&app.store())))
}

async fn unignore(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    let id = body["id"].as_str().ok_or_else(|| ApiError::invalid("id is required"))?;
    programs::unignore(&mut app.store(), id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn discard(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    programs::discard_session(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

pub fn routes() -> Router<App> {
    Router::new()
        .route("/programs", get(list).post(add))
        .route("/programs/windows", get(open_windows))
        .route("/programs/status", get(status))
        .route("/programs/pick", post(pick))
        .route("/programs/detected", get(detected))
        .route("/programs/ignored", get(ignored).post(ignore).delete(unignore))
        .route("/programs/{type}/{id}", get(read).put(link).delete(unlink))
        .route("/programs/{type}/{id}/launch", post(launch))
        .route("/play-sessions", get(sessions))
        .route("/play-sessions/{id}", delete(discard))
        .layer(from_fn(only_this_computer))
}
