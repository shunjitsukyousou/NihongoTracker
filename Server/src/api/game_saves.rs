//! The copies of the saves of games. `programs.rs` puts these routes behind its check of this computer.
use std::path::Path as FilePath;
use std::sync::MutexGuard;
use std::time::Duration;

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::Utc;
use serde_json::{json, Value};

use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::game_saves::{self, Watch};
use crate::{backup, foreground, programs};

/// The time between two looks at the games that ran. A game also gets this time to finish its files.
const LOOK: Duration = Duration::from_secs(5);

impl App {
    pub(super) fn saves(&self) -> MutexGuard<'_, Watch> {
        self.saves.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub(super) fn start_save_copies(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            app.watch_all_saves();
            loop {
                tokio::time::sleep(LOOK).await;
                let own = app.clone();
                let _ = tokio::task::spawn_blocking(move || own.copy_closed_saves()).await;
            }
        });
    }

    /// Looks at the saves of each game once, because the app was perhaps closed when a game ended.
    pub fn watch_all_saves(&self) {
        // The tracker takes the store first, so all others must too.
        let store = self.store();
        self.saves().add_all(&store);
    }

    /// Copies the saves of the games that closed.
    pub fn copy_closed_saves(&self) {
        let closed = self.saves().take_closed(foreground::is_running);
        let mut is_new = false;
        for key in closed {
            let program = self.store().document(crate::store::Kind::Program, &key).cloned();
            let Some((program, folder)) = program.and_then(|program| folder_of(&program).map(|folder| (program, folder))) else {
                self.saves().note(&key, None);
                continue;
            };
            let copied = game_saves::copy(&self.data_folder(), &key, &folder, Utc::now());
            if copied.as_ref().is_err_and(|error| error.code == "saves.changing") {
                self.saves().again(&program);
                continue;
            }
            is_new |= matches!(copied, Ok(Some(_)));
            self.note_saves(&key, copied.err());
        }
        if is_new {
            self.copy_saves_to_drive();
        }
    }

    /// Keeps a problem for the page and tells the owner once.
    fn note_saves(&self, key: &str, error: Option<ApiError>) {
        let has_problems = {
            let mut saves = self.saves();
            if error.is_none() && saves.problem(key).is_none() {
                return;
            }
            saves.note(key, error.clone());
            saves.has_problems()
        };
        let noted = match error {
            Some(error) => {
                crate::problems::report(format!("The saves of {key} were not copied: {error}"));
                backup::note_failure(&mut self.store(), &backup::SAVES, &error, Utc::now())
            }
            None if has_problems => Ok(()),
            None => backup::forget_failure(&mut self.store(), &backup::SAVES),
        };
        if let Err(error) = noted {
            crate::problems::report(format!("Could not save the notification about the saves: {error}"));
        }
    }

    /// Puts the copies into the folder for backups on another drive, when the owner chose one.
    pub(super) fn copy_saves_to_drive(&self) {
        let _one = self.copying.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let Some(folder) = backup::copy_folder(&self.store()) else { return };
        // A missing drive must not become a new folder on another one. The weekly copy tells about it.
        if !FilePath::new(&folder).is_dir() {
            return;
        }
        let drive = FilePath::new(&folder).join(backup::computer_folder());
        if let Err(error) = game_saves::copy_to_drive(&self.data_folder(), &drive) {
            crate::problems::report(format!("The copies of the saves did not reach {folder}: {error}"));
        }
    }

    /// The program and the folder of its saves, when the game does not run.
    fn closed_game(&self, kind: &str, id: &str) -> Result<(String, String)> {
        let program = programs::read(&self.store(), kind, id).ok_or_else(programs::not_linked)?;
        let folder = folder_of(&program)
            .ok_or_else(|| ApiError::new("saves.noFolder", 400, "Choose the folder of the saves first"))?;
        let file = programs::tracked_file(&program);
        if !file.process.is_empty() && foreground::is_running(&file.process, &file.path) {
            return Err(ApiError::new("saves.running", 409, "Close the game first"));
        }
        Ok((programs::key(kind, id), folder))
    }
}

fn folder_of(program: &Value) -> Option<String> {
    program["savesFolder"].as_str().map(String::from)
}

/// Runs work with files outside of the async threads.
async fn with_files<T: Send + 'static>(work: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T> {
    tokio::task::spawn_blocking(work).await.map_err(backup::internal)?
}

async fn view(app: App, kind: String, id: String) -> Result<Json<Value>> {
    let key = programs::key(&kind, &id);
    let folder = programs::read(&app.store(), &kind, &id).as_ref().and_then(folder_of);
    let problem = app.saves().problem(&key).map(|error| error.message.clone());
    let data = app.data_folder();
    let copies = with_files(move || Ok(game_saves::list(&data, &key))).await?;
    Ok(Json(json!({ "folder": folder, "problem": problem, "copies": copies })))
}

async fn list(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    view(app, kind, id).await
}

async fn copy(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    let (own, game) = (app.clone(), (kind.clone(), id.clone()));
    let made = with_files(move || {
        let (key, folder) = own.closed_game(&game.0, &game.1)?;
        let made = game_saves::copy(&own.data_folder(), &key, &folder, Utc::now())?;
        own.note_saves(&key, None);
        own.copy_saves_to_drive();
        Ok(made.is_some())
    });
    let made = made.await?;
    let Json(mut view) = view(app, kind, id).await?;
    view["made"] = json!(made);
    Ok(Json(view))
}

async fn restore(State(app): State<App>, Path((kind, id, name)): Path<(String, String, String)>) -> Result<StatusCode> {
    let done = with_files(move || {
        let (key, folder) = app.closed_game(&kind, &id)?;
        game_saves::restore(&app.data_folder(), &key, &name, &folder, Utc::now())
    });
    done.await.map(|()| StatusCode::NO_CONTENT)
}

async fn suggest(Body(body): Body) -> Result<Json<Value>> {
    let text = |field: &str| body[field].as_str().unwrap_or_default().to_string();
    let (path, title) = (text("path"), text("title"));
    Ok(Json(json!(with_files(move || Ok(game_saves::suggest(&path, &title))).await?)))
}

pub(super) fn routes() -> Router<App> {
    Router::new()
        .route("/programs/suggest-saves", post(suggest))
        .route("/programs/{type}/{id}/saves", get(list).post(copy))
        .route("/programs/{type}/{id}/saves/{name}/restore", post(restore))
}
