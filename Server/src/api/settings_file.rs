//! The page for the settings of this computer and for its data folder. Only pages of the app on this
//! computer use these routes.
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::{Request, State};
use axum::middleware::{from_fn, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post, put};
use axum::{Json, Router};
use serde_json::{json, Map, Value};

use super::{is_from_app, App, Body};
use crate::data_move::{self, Choice};
use crate::error::{ApiError, Result};
use crate::notifications::{self, New};
use crate::server::Restart;
use crate::settings_file::{SettingsFile, DATA_PATH};
use crate::sources::Sources;
use crate::{anki, backup, foreground, paths};

/// The kind of the notification about data that did not move.
const MOVE_PROBLEM: &str = "data_folder";
/// The page gets its answer before the program stops.
const RESTART_DELAY: Duration = Duration::from_millis(300);

async fn only_this_computer(request: Request, next: Next) -> Response {
    if is_from_app(request.headers()) {
        next.run(request).await
    } else {
        ApiError::new("auth.forbidden", 403, "Only the app on this computer can change its settings").into_response()
    }
}

impl App {
    pub fn with_settings_file(mut self, file: Option<Arc<SettingsFile>>, restart: Option<Restart>) -> Self {
        self.settings = file;
        self.restart = restart;
        self.tell_move_problem();
        self
    }

    fn settings_file(&self) -> Result<&Arc<SettingsFile>> {
        let error = || ApiError::new("settingsFile.missing", 404, "This server reads its settings only from the environment");
        self.settings.as_ref().ok_or_else(error)
    }

    /// A notification says that the data is still in the old folder.
    fn tell_move_problem(&self) {
        let Some(file) = &self.settings else { return };
        let problem = file.move_problem.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).clone();
        let new = problem.map(|problem| New {
            kind: "system",
            title: "Your data is still in the old folder".into(),
            title_key: None,
            body: Some(format!("The app could not copy it: {problem}. Nothing is lost. The next start tries again.")),
            body_key: None,
            link: Some("/settings?tab=computer".into()),
            entity_type: Some(MOVE_PROBLEM),
            entity_id: None,
            meta: Map::new(),
            expire_at: None,
        });
        let mut store = self.store();
        let changes = new.map(|new| notifications::create(new, chrono::Utc::now())).into_iter().collect();
        let saved = notifications::delete_of(&mut store, MOVE_PROBLEM).and_then(|()| store.apply(changes));
        if let Err(error) = saved {
            crate::problems::report(format!("Could not save a notification: {error}"));
        }
    }

    fn computer_settings(&self) -> Result<Value> {
        let file = self.settings_file()?;
        let current = self.data_folder();
        let copied = data_move::planned(file);
        let next = copied.clone().or_else(|| {
            let next = file.next(DATA_PATH).map_or_else(paths::default_folder, PathBuf::from);
            (next != current && file.is_changed(DATA_PATH)).then_some(next)
        });
        let problem = file.move_problem.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).clone();
        Ok(json!({
            "settings": file.list(),
            "needsRestart": file.needs_restart() || next.is_some(),
            "canRestart": self.restart.is_some(),
            "dataFolder": {
                "current": current,
                "default": paths::default_folder(),
                "isFixed": file.is_fixed(DATA_PATH),
                "next": next,
                "copies": copied.is_some(),
                "problem": problem,
                "canPick": foreground::CAN_PICK,
            },
        }))
    }
}

async fn show(State(app): State<App>) -> Result<Json<Value>> {
    app.computer_settings().map(Json)
}

async fn save(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    app.settings_file()?.save(&body)?;
    app.computer_settings().map(Json)
}

/// Tests the key that the user typed, or the saved one, with one request to its service.
async fn test(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let value = app.settings_file()?.typed_or_saved(&body["values"])?;
    let mut config = app.library.sources.config.clone();
    config.google_books_key = value("GOOGLE_BOOKS_API_KEY");
    config.youtube_key = value("YOUTUBE_API_KEY");
    config.igdb_keys = value("IGDB_CLIENT_ID").zip(value("IGDB_CLIENT_SECRET"));
    let service = body["service"].as_str().unwrap_or_default();
    if service == "anki" {
        let url = value("ANKICONNECT_URL").unwrap_or_else(|| anki::DEFAULT_URL.into());
        let answer = anki::AnkiConnect::new(&url, value("ANKICONNECT_KEY")).deck_names().await;
        let problem = answer.err().map(|error| error.message);
        return Ok(Json(json!({ "state": if problem.is_none() { "ok" } else { "failed" }, "problem": problem })));
    }
    let answer = Sources::new(config).check_key(service).await;
    answer.map(Json).ok_or_else(|| ApiError::invalid("Unknown service"))
}

/// Without `folder`, the data stays where it is. `use` accepts a folder that has data of its own.
async fn choose_folder(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let own = app.clone();
    let done = tokio::task::spawn_blocking(move || {
        let file = own.settings_file()?;
        if file.is_fixed(DATA_PATH) {
            let message = "The environment of this computer sets the data folder, so the app cannot change it";
            return Err(ApiError::new("settingsFile.fixed", 409, message).params(json!({ "name": DATA_PATH })));
        }
        let current = own.data_folder();
        let Some(folder) = body["folder"].as_str() else { return data_move::stay(file, &current).map(|()| None) };
        match data_move::choose(&current, &paths::default_folder(), folder)? {
            Choice::Move(folder) => data_move::plan(file, &folder).map(|()| None),
            Choice::HasData(folder) if body["use"] == true => data_move::switch(file, &folder).map(|()| None),
            Choice::HasData(folder) => Ok(Some(folder)),
        }
    });
    let has_data = done.await.map_err(backup::internal)??;
    let mut answer = app.computer_settings()?;
    answer["hasData"] = json!(has_data);
    Ok(Json(answer))
}

async fn restart(State(app): State<App>) -> Result<Json<Value>> {
    let restart = app.restart.clone();
    let restart = restart.ok_or_else(|| ApiError::new("settingsFile.noRestart", 409, "This server cannot restart itself"))?;
    tokio::spawn(async move {
        tokio::time::sleep(RESTART_DELAY).await;
        restart();
    });
    Ok(Json(json!({ "message": "The app starts again" })))
}

pub fn routes() -> Router<App> {
    Router::new()
        .route("/settings-file", get(show).put(save))
        .route("/settings-file/test", post(test))
        .route("/settings-file/data-folder", put(choose_folder))
        .route("/settings-file/restart", post(restart))
        .layer(from_fn(only_this_computer))
}
