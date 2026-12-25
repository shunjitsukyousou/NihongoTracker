//! The report about the last problems, and the errors that the pages send.
use axum::extract::State;
use axum::Json;
use serde_json::{json, Value};

use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::problems;

/// The longest error of a page, with its stack.
const MAX_CHARS: usize = 4000;

pub async fn read(State(app): State<App>) -> Json<Value> {
    let repository = app.store().sync_info("repository");
    Json(json!({ "text": problems::text(repository.as_deref()) }))
}

/// Writes an error of a page to the file, and gives the report with it.
pub async fn add(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let message = body["message"].as_str().map(str::trim).filter(|message| !message.is_empty());
    let message = message.ok_or_else(|| ApiError::invalid("Invalid message"))?;
    let message: String = message.chars().take(MAX_CHARS).collect();
    problems::report(format!("Error in a page: {message}"));
    Ok(read(State(app)).await)
}
