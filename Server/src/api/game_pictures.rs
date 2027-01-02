//! The pictures of games: the key that takes one, and the ones on the page of a title.
use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use axum::body::Bytes;
use axum::extract::rejection::BytesRejection;
use axum::extract::{DefaultBodyLimit, Path, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post, put};
use axum::{Json, Router};
use chrono::Utc;
use serde_json::{json, Value};

use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::foreground::Focus;
use crate::hotkey::Key;
use crate::notices::Notice;
use crate::store::Kind;
use crate::{backup, foreground, game_pictures, media, programs, screen, uploads};

/// Windows draws the screen again in this time.
const NEW_FRAME: Duration = Duration::from_millis(60);

/// The key while a linked game has the focus. The other programs keep it the rest of the time.
#[derive(Default)]
pub(super) struct PictureKey {
    #[cfg(windows)]
    hotkey: std::sync::OnceLock<Option<crate::hotkey::Hotkey>>,
    /// One press at a time.
    taking: Mutex<()>,
}

impl App {
    /// Takes or frees the key, by the program that has the focus.
    pub(super) fn follow_picture_key(&self, focus: Option<&Focus>) {
        let key = {
            let store = self.store();
            let is_game = focus.is_some_and(|focus| programs::is_linked(&store, focus));
            is_game.then(|| game_pictures::key(&store)).flatten().and_then(|key| Key::parse(&key))
        };
        self.set_picture_key(key);
    }

    #[cfg(windows)]
    fn set_picture_key(&self, key: Option<Key>) {
        if key.is_none() && self.picture_key.hotkey.get().is_none() {
            return;
        }
        let hotkey = self.picture_key.hotkey.get_or_init(|| {
            let app = self.clone();
            let started = crate::hotkey::Hotkey::start(move || app.take_picture());
            started.map_err(|error| crate::problems::report(format!("The key for pictures does not work: {error}"))).ok()
        });
        if let Some(hotkey) = hotkey {
            hotkey.set(key);
        }
    }

    #[cfg(not(windows))]
    fn set_picture_key(&self, _key: Option<Key>) {}

    /// Another program has the key, so a press does nothing here.
    #[cfg(windows)]
    fn is_picture_key_taken(&self) -> bool {
        self.picture_key.hotkey.get().and_then(Option::as_ref).is_some_and(crate::hotkey::Hotkey::is_taken)
    }

    #[cfg(not(windows))]
    fn is_picture_key_taken(&self) -> bool {
        false
    }

    /// Saves a picture of the game that has the focus.
    #[cfg_attr(not(windows), allow(dead_code))]
    fn take_picture(&self) {
        let _one = self.picture_key.taking.lock().unwrap_or_else(PoisonError::into_inner);
        let Some(shot) = self.capture_game() else { return };
        let Some(program) = programs::program_of(&self.store(), &shot.focus).cloned() else { return };
        self.finish_picture(self.keep_picture(&program, shot.picture.as_ref()));
    }

    /// Saves a picture of a game after a click in the small window. The game gets the focus back first, so it is in
    /// front and the owner can play on.
    fn take_picture_of(&self, program: &Value) {
        let _one = self.picture_key.taking.lock().unwrap_or_else(PoisonError::into_inner);
        let window = foreground::open_windows().into_iter().find(|(_, focus)| programs::is_focused(program, focus));
        if let Some((window, _)) = window {
            foreground::give_focus(window);
            std::thread::sleep(NEW_FRAME);
        }
        let shot = self.capture_game().filter(|shot| programs::is_focused(program, &shot.focus));
        self.finish_picture(match shot {
            Some(shot) => self.keep_picture(program, shot.picture.as_ref()),
            None => Err("The window of the game is closed or minimized.".into()),
        });
    }

    /// Tells the owner with a sound or a notification, because both work above a game.
    fn finish_picture(&self, saved: std::result::Result<(), String>) {
        match saved {
            Ok(()) => screen::beep(),
            Err(text) => {
                crate::problems::report(format!("No picture was saved: {text}"));
                if let Some(notifier) = &self.notifier {
                    notifier(Notice { title: "No picture was saved".into(), text, button: None });
                }
            }
        }
    }

    /// The small window can be above the game, and it is not a part of the picture.
    fn capture_game(&self) -> Option<screen::Shot> {
        let Some(window) = self.small_window.as_ref().filter(|window| window.is_open()) else { return screen::capture() };
        window.hide_from_pictures(true);
        std::thread::sleep(NEW_FRAME);
        let shot = screen::capture();
        window.hide_from_pictures(false);
        shot
    }

    fn keep_picture(&self, program: &Value, picture: Option<&image::RgbImage>) -> std::result::Result<(), String> {
        let (kind, id) = (program["type"].as_str().unwrap_or_default(), program["mediaId"].as_str().unwrap_or_default());
        if kind == programs::CUSTOM {
            return Err("This program has only a name. Link it to a title, so the picture has a page.".into());
        }
        let picture =
            picture.ok_or("Windows gave a picture of one color. Try again, or play in a window or without borders.")?;
        let bytes = screen::jpeg(picture).map_err(|error| error.to_string())?;
        let saved = game_pictures::save(&self.data_folder(), kind, id, &bytes, Utc::now());
        saved.map(drop).map_err(|error| error.to_string())
    }
}

async fn list(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Json<Value> {
    Json(json!(game_pictures::list(&app.data_folder(), &kind, &id)))
}

/// Adds a picture that the page made. It is always JPEG.
async fn add(
    State(app): State<App>,
    Path((kind, id)): Path<(String, String)>,
    file: std::result::Result<Bytes, BytesRejection>,
) -> Result<(StatusCode, Json<Value>)> {
    let file = file.map_err(|_| uploads::too_large())?;
    if !media::TYPES.contains(&kind.as_str()) || image::guess_format(&file).ok() != Some(image::ImageFormat::Jpeg) {
        return Err(ApiError::invalid("Invalid picture"));
    }
    let name = game_pictures::save(&app.data_folder(), &kind, &id, &file, Utc::now()).map_err(backup::internal)?;
    Ok((StatusCode::CREATED, Json(json!({ "name": name }))))
}

async fn read(State(app): State<App>, Path((kind, id, name)): Path<(String, String, String)>) -> Result<Response> {
    let path = game_pictures::path(&app.data_folder(), &kind, &id, &name).ok_or_else(game_pictures::not_found)?;
    let bytes = tokio::fs::read(path).await.map_err(backup::internal)?;
    let headers = [(header::CONTENT_TYPE, "image/jpeg"), (header::CACHE_CONTROL, "private, max-age=31536000, immutable")];
    Ok((headers, bytes).into_response())
}

async fn delete(State(app): State<App>, Path((kind, id, name)): Path<(String, String, String)>) -> Result<StatusCode> {
    game_pictures::delete(&app.data_folder(), &kind, &id, &name)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn read_key(State(app): State<App>) -> Json<Value> {
    let key = game_pictures::key(&app.store());
    Json(json!({ "key": key, "isSupported": foreground::SUPPORTED, "isTaken": app.is_picture_key_taken() }))
}

async fn set_key(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    if !(body["key"].is_string() || body["key"].is_null()) {
        return Err(ApiError::invalid("Invalid key"));
    }
    game_pictures::set_key(&mut app.store(), body["key"].as_str())?;
    Ok(StatusCode::NO_CONTENT)
}

/// Takes a picture of a linked program. The owner hears or reads the result.
async fn take(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    let id = body["program"].as_str().unwrap_or_default();
    let program = app.store().document(Kind::Program, id).cloned().ok_or_else(programs::not_linked)?;
    tokio::task::spawn_blocking(move || app.take_picture_of(&program)).await.map_err(backup::internal)?;
    Ok(StatusCode::NO_CONTENT)
}

/// The key belongs to this computer. `programs.rs` puts it behind its check.
pub(super) fn key_routes() -> Router<App> {
    Router::new().route("/programs/screenshot-key", put(set_key).get(read_key)).route("/programs/screenshot", post(take))
}

/// A phone shows the pictures too.
pub(super) fn routes() -> Router<App> {
    Router::new()
        .route("/game-pictures/{type}/{id}", get(list).post(add).layer(DefaultBodyLimit::max(uploads::MAX_BYTES)))
        .route("/game-pictures/{type}/{id}/{name}", get(read).delete(delete))
}
