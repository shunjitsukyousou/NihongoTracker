//! Programs that open titles, and the play sessions of the focus tracker.
//! Only pages of the app on this computer use these routes. Phones cannot start programs.
use std::time::{Duration, Instant};

use axum::extract::{Path, Query, Request, State};
use axum::http::StatusCode;
use axum::middleware::{from_fn, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, post, put};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use super::{is_from_app, App, Body};
use crate::breaks::limit;
use crate::error::{ApiError, Result};
use crate::foreground::Focus;
use crate::{anki_program, disk, foreground, game_folders, library_entries, meikipop, programs};

const STEP: Duration = Duration::from_secs(1);
/// A longer step means that the computer was asleep. That time does not count.
const MAX_STEP_SECONDS: f64 = 5.0;

pub(super) async fn only_this_computer(request: Request, next: Next) -> Response {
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
            crate::problems::report(format!("The play sessions were not saved: {error}"));
        }
    }

    pub(super) fn tracker(&self) -> std::sync::MutexGuard<'_, programs::Tracker> {
        self.tracker.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Counts the time of the programs and of the study without a break, every second.
    pub(super) fn start_focus_tracker(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            let mut last = Instant::now();
            loop {
                tokio::time::sleep(STEP).await;
                let elapsed = last.elapsed().as_secs_f64();
                last = Instant::now();
                let own = app.clone();
                let looked = tokio::task::spawn_blocking(move || {
                    let focus = foreground::current();
                    own.follow_games(focus.as_ref(), foreground::is_running);
                    focus
                });
                let focus = looked.await.ok().flatten();
                app.follow_picture_key(focus.as_ref());
                let focus = focus.filter(|focus| focus.idle_seconds < programs::IDLE_SECONDS);
                if let Some(minutes) = app.count_second(focus, Utc::now(), elapsed) {
                    app.offer_break(minutes);
                }
            }
        });
    }
}

impl App {
    /// Counts a step of the tracker. Gives the minutes of study when a break is due.
    fn count_second(&self, focus: Option<Focus>, now: DateTime<Utc>, elapsed: f64) -> Option<i64> {
        let slept = elapsed > MAX_STEP_SECONDS;
        let mut store = self.store();
        if let Some(focus) = &focus {
            self.saves().see(&store, focus);
        }
        let mut tracker = self.tracker();
        let mut breaks = self.breaks();
        let focus = focus
            .filter(|focus| !programs::is_linked(&store, focus) || breaks.lets_count(focus.idle_seconds, now));
        if let Err(error) = tracker.step(&mut store, focus.as_ref(), now, if slept { 0.0 } else { elapsed }) {
            crate::problems::report(format!("The focus tracker failed: {error}"));
        }
        if slept {
            breaks.rest(elapsed);
            return None;
        }
        breaks.step(tracker.counted(now), elapsed, limit(&store))
    }
}

async fn status(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    Json(json!({
        "tracking": foreground::SUPPORTED, "canPick": foreground::CAN_PICK, "computer": library_entries::computer_name(),
        "meikipop": meikipop::path(&store), "anki": anki_program::view(&store),
    }))
}

/// Chooses the program file of Anki, and if the app opens it at the end of the day.
async fn set_anki(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    anki_program::change(&mut app.store(), &body)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn set_meikipop(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    meikipop::set_path(&mut app.store(), body["path"].as_str().unwrap_or_default())?;
    Ok(StatusCode::NO_CONTENT)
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

/// Opens the folder dialog of the system on this computer.
async fn pick_folder() -> Json<Value> {
    let path = tokio::task::spawn_blocking(foreground::pick_folder).await.ok().flatten();
    Json(json!({ "path": path }))
}

/// Opens the dialog of the system for some files on this computer.
async fn pick_files() -> Json<Value> {
    let paths = tokio::task::spawn_blocking(foreground::pick_files).await.unwrap_or_default();
    Json(json!({ "paths": paths }))
}

/// The folder of the games and the games in it. A folder that is gone gives no games.
async fn games(State(app): State<App>) -> Json<Value> {
    let folder = game_folders::folder(&app.store());
    let path = folder.clone().unwrap_or_default();
    let found = tokio::task::spawn_blocking(move || {
        let path = std::path::Path::new(&path);
        path.is_dir().then(|| game_folders::scan(path))
    });
    let found = found.await.ok().flatten();
    let exists = found.is_some();
    let games = game_folders::view(&app.store(), found.unwrap_or_default());
    Json(json!({ "folder": folder, "exists": exists, "games": games }))
}

async fn set_games_folder(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    let folder = body["folder"].as_str().map(|folder| folder.trim().trim_matches('"')).filter(|folder| !folder.is_empty());
    game_folders::set_folder(&mut app.store(), folder)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn open_folder(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<StatusCode> {
    let program = programs::read(&app.store(), &kind, &id).ok_or_else(programs::not_linked)?;
    programs::open_folder(&program)?;
    Ok(StatusCode::NO_CONTENT)
}

/// What is on the disk. The sizes come later, so the page asks again while `isCounting`.
async fn on_disk(State(app): State<App>) -> Json<Value> {
    let items = disk::items(&app.store());
    let checked = tokio::task::spawn_blocking(move || {
        let states = disk::states(&items);
        (items, states)
    });
    let (items, states) = checked.await.unwrap_or_default();
    app.count_sizes(&disk::folders(&items));
    let sizes = app.sizes();
    Json(disk::view(&items, &states, &sizes))
}

impl App {
    fn sizes(&self) -> std::sync::MutexGuard<'_, disk::Sizes> {
        self.sizes.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Counts the folders without a new size, one after another in the background.
    fn count_sizes(&self, folders: &std::collections::BTreeSet<String>) {
        let mut sizes = self.sizes();
        let due = sizes.due(folders);
        if sizes.is_counting || due.is_empty() {
            return;
        }
        sizes.is_counting = true;
        let app = self.clone();
        tokio::task::spawn_blocking(move || {
            for folder in due {
                let size = disk::size(std::path::Path::new(&folder));
                app.sizes().put(folder, size);
            }
            app.sizes().is_counting = false;
        });
    }
}

async fn sessions(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    Json(json!(app.tracker().sessions(&store)))
}

/// The session that the small window shows, or null: the one that counts now, or else the one of the game that
/// runs, also without time.
async fn current(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    let game = app.games().current().map(String::from);
    let tracker = app.tracker();
    let now = Utc::now();
    let last = tracker.current(&store, now);
    let counts = last.as_ref().is_some_and(|session| session["counts"] == true);
    let of_game = game.filter(|_| !counts).and_then(|game| tracker.of_game(&store, &game, now));
    Json(of_game.or(last).unwrap_or(Value::Null))
}

/// Adds the characters that a texthooker on this computer read. The user still logs the session.
async fn add_characters(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let store = app.store();
    let added = app.tracker().add_characters(&store, &body)?;
    Ok(Json(json!({ "added": added })))
}

async fn detected(State(app): State<App>) -> Json<Value> {
    Json(json!(app.tracker().detected()))
}

async fn ignored(State(app): State<App>) -> Json<Value> {
    Json(json!(app.tracker().ignored()))
}

/// Hides a detected game (`ignored: true`) or shows it again. The ID is a path, so it is in the body.
async fn set_ignored(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    let (Some(id), Some(ignored)) = (body["id"].as_str(), body["ignored"].as_bool()) else {
        return Err(ApiError::invalid("Invalid detected game"));
    };
    let mut store = app.store();
    app.tracker().set_ignored(&mut store, id, ignored)?;
    Ok(StatusCode::NO_CONTENT)
}

/// Deletes a session. With `seconds` and the other numbers of a log, only the part of the log goes away.
async fn discard(State(app): State<App>, Path(id): Path<String>, Query(logged): Query<programs::Logged>) -> Result<StatusCode> {
    let mut store = app.store();
    app.tracker().take_logged(&mut store, &id, &logged)?;
    Ok(StatusCode::NO_CONTENT)
}

pub fn routes() -> Router<App> {
    Router::new()
        .route("/programs", get(list).post(add))
        .route("/programs/windows", get(open_windows))
        .route("/programs/status", get(status))
        .route("/programs/pick", post(pick))
        .route("/programs/detected", get(detected))
        .route("/programs/ignored", get(ignored).put(set_ignored))
        .route("/programs/pick-folder", post(pick_folder))
        .route("/programs/pick-files", post(pick_files))
        .route("/programs/games", get(games).put(set_games_folder))
        .route("/programs/{type}/{id}", get(read).put(link).delete(unlink))
        .route("/programs/{type}/{id}/launch", post(launch))
        .route("/programs/{type}/{id}/open-folder", post(open_folder))
        .route("/programs/disk", get(on_disk))
        .route("/programs/meikipop", put(set_meikipop))
        .route("/programs/anki", put(set_anki))
        .merge(super::library_entries::routes())
        .merge(super::game_saves::routes())
        .merge(super::game_pictures::key_routes())
        .merge(super::small_window::routes())
        .merge(super::page_links::settings_routes())
        .route("/play-sessions", get(sessions))
        .route("/play-sessions/current", get(current))
        .route("/play-sessions/characters", post(add_characters))
        .route("/play-sessions/{id}", delete(discard))
        .layer(from_fn(only_this_computer))
}
