//! The small window of the timer: when it opens and closes, its key, and its size.
use std::sync::{Arc, MutexGuard, PoisonError};

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::{json, Value};

use super::{App, Body};
use crate::error::Result;
use crate::foreground::{self, Focus};
use crate::hotkey::Key;
use crate::programs;
use crate::small_window::{self, Games, SmallWindow};

/// The key while the window is open. The other programs keep it the rest of the time.
#[derive(Default)]
pub(super) struct SeeThroughKey {
    #[cfg(windows)]
    hotkey: std::sync::OnceLock<Option<crate::hotkey::Hotkey>>,
}

impl App {
    pub fn with_small_window(mut self, window: Option<Arc<dyn SmallWindow>>) -> Self {
        self.small_window = window;
        self
    }

    /// Lock the store first when both are necessary.
    pub(super) fn games(&self) -> MutexGuard<'_, Games> {
        self.games.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Opens the window when a linked game starts, and closes it with the last game. When the user closes it
    /// before, it stays closed until the next start of a game.
    pub fn follow_games(&self, focus: Option<&Focus>, is_running: impl Fn(&str, &str) -> bool) {
        let (game, opens, key) = {
            let store = self.store();
            let program = focus.and_then(|focus| programs::program_of(&store, focus));
            let game = program.filter(|program| small_window::is_game(program)).and_then(|program| program["_id"].as_str());
            (game.map(String::from), small_window::opens(&store), small_window::key(&store))
        };
        let (started, all_closed) = {
            let mut games = self.games();
            let had_games = games.current().is_some();
            let started = game.as_deref().zip(focus).is_some_and(|(game, focus)| games.see(game, &focus.process, &focus.path));
            games.forget_closed(game.as_deref(), is_running);
            (started, had_games && games.current().is_none())
        };
        let Some(window) = &self.small_window else { return };
        if started && opens && !window.is_open() {
            window.open();
            self.games().opened_window = true;
        } else if game.is_some() && window.is_open() {
            window.raise();
        }
        if all_closed && std::mem::take(&mut self.games().opened_window) {
            window.close();
        }
        self.set_see_through_key(key.filter(|_| window.is_open()).and_then(|key| Key::parse(&key)));
    }

    #[cfg(windows)]
    fn set_see_through_key(&self, key: Option<Key>) {
        if key.is_none() && self.see_through_key.hotkey.get().is_none() {
            return;
        }
        let hotkey = self.see_through_key.hotkey.get_or_init(|| {
            let window = self.small_window.clone()?;
            let started = crate::hotkey::Hotkey::start(move || window.toggle_see_through());
            started.map_err(|error| crate::problems::report(format!("The key of the small window does not work: {error}"))).ok()
        });
        if let Some(hotkey) = hotkey {
            hotkey.set(key);
        }
    }

    #[cfg(not(windows))]
    fn set_see_through_key(&self, _key: Option<Key>) {}

    /// Another program has the key, so a press does nothing here.
    #[cfg(windows)]
    fn is_see_through_key_taken(&self) -> bool {
        self.see_through_key.hotkey.get().and_then(Option::as_ref).is_some_and(crate::hotkey::Hotkey::is_taken)
    }

    #[cfg(not(windows))]
    fn is_see_through_key_taken(&self) -> bool {
        false
    }
}

async fn read(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    Json(json!({
        "opens": small_window::opens(&store), "key": small_window::key(&store),
        "isSupported": foreground::SUPPORTED && app.small_window.is_some(), "isTaken": app.is_see_through_key_taken(),
    }))
}

async fn change(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    small_window::change(&mut app.store(), &body)?;
    Ok(StatusCode::NO_CONTENT)
}

/// The page knows what it shows, and only the app can change its window.
async fn resize(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    let (width, height) = small_window::size(&body)?;
    if let Some(window) = &app.small_window {
        window.resize(width, height);
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn close(State(app): State<App>) -> StatusCode {
    if let Some(window) = &app.small_window {
        window.close();
    }
    StatusCode::NO_CONTENT
}

/// The window is on this computer. `programs.rs` puts these routes behind its check.
pub(super) fn routes() -> Router<App> {
    Router::new()
        .route("/programs/small-window", get(read).put(change))
        .route("/programs/small-window/size", post(resize))
        .route("/programs/small-window/close", post(close))
}
