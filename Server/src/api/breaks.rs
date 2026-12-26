//! Breaks from the study on this computer. Phones cannot use these routes.
use std::sync::{Arc, MutexGuard, PoisonError};

use axum::extract::State;
use axum::middleware::from_fn;
use axum::routing::{get, post, put};
use axum::{Json, Router};
use chrono::Utc;
use serde_json::Value;

use super::programs::only_this_computer;
use super::{App, Body};
use crate::breaks::{self, Breaks};
use crate::error::{ApiError, Result};
use crate::notices::Notice;

impl App {
    pub(super) fn breaks(&self) -> MutexGuard<'_, Breaks> {
        self.breaks.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn break_state(&self) -> Json<Value> {
        let limit = breaks::limit(&self.store());
        Json(self.breaks().json(limit))
    }

    /// Offers a break in a message of the operating system.
    pub(super) fn offer_break(&self, minutes: i64) {
        let Some(notifier) = &self.notifier else { return };
        let app = self.clone();
        notifier(Notice {
            title: format!("{minutes} {} without a break", if minutes == 1 { "minute" } else { "minutes" }),
            text: "Your timer pauses while you rest.".into(),
            button: Some(("Start break".into(), Arc::new(move || app.breaks().start(Utc::now())))),
        });
    }
}

async fn read(State(app): State<App>) -> Json<Value> {
    app.break_state()
}

async fn start(State(app): State<App>) -> Json<Value> {
    app.breaks().start(Utc::now());
    app.break_state()
}

async fn end(State(app): State<App>) -> Json<Value> {
    app.breaks().end();
    app.break_state()
}

/// A page tells if its timer runs, because the timer is only in the browser.
async fn timer(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let runs = body["running"].as_bool().ok_or_else(|| ApiError::invalid("Tell if the timer runs"))?;
    app.breaks().set_timer(runs);
    Ok(app.break_state())
}

async fn settings(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    breaks::set_limit(&mut app.store(), &body["minutes"])?;
    Ok(app.break_state())
}

pub fn routes() -> Router<App> {
    Router::new()
        .route("/breaks", get(read))
        .route("/breaks/start", post(start))
        .route("/breaks/end", post(end))
        .route("/breaks/timer", put(timer))
        .route("/breaks/settings", put(settings))
        .layer(from_fn(only_this_computer))
}
