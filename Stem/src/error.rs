use std::sync::OnceLock;

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde_json::{json, Value};

/// An error for the client, in the format of the errors of `Server/`. Each code needs a text in
/// `Frontend/src/text/errors.json`. A test checks this.
#[derive(Debug)]
pub struct Error {
    pub status: u16,
    pub code: &'static str,
    pub message: String,
    pub params: Option<Value>,
}

pub type Result<T> = std::result::Result<T, Error>;

impl Error {
    pub fn new(code: &'static str, status: u16, message: impl Into<String>) -> Self {
        Self { status, code, message: message.into(), params: None }
    }

    pub fn params(mut self, params: Value) -> Self {
        self.params = Some(params);
        self
    }

    /// A field with a value that the form cannot send.
    pub fn invalid(field: &str) -> Self {
        Self::new("common.validationError", 400, format!("Validation Error: {field}"))
    }

    pub fn internal(message: impl Into<String>) -> Self {
        Self::new("common.internal", 500, message)
    }
}

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.message)
    }
}

impl std::error::Error for Error {}

static REPORT: OnceLock<fn(&str)> = OnceLock::new();

/// Sends the errors of the server to `to`, which can write them to a file. Without this, they go
/// only to the console.
pub fn report_errors_to(to: fn(&str)) {
    let _ = REPORT.set(to);
}

fn report(message: &str) {
    match REPORT.get() {
        Some(to) => to(message),
        None => eprintln!("{message}"),
    }
}

impl IntoResponse for Error {
    fn into_response(self) -> Response {
        if self.status >= 500 {
            report(&format!("STEM error: {}", self.message));
        }
        let mut body = json!({ "message": self.message, "code": self.code });
        if let Some(params) = self.params {
            body["params"] = params;
        }
        let status = StatusCode::from_u16(self.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
        (status, Json(body)).into_response()
    }
}

impl From<rusqlite::Error> for Error {
    fn from(error: rusqlite::Error) -> Self {
        Self::internal(format!("STEM database error: {error}"))
    }
}

impl From<serde_json::Error> for Error {
    fn from(error: serde_json::Error) -> Self {
        Self::internal(format!("Stored STEM data is not valid: {error}"))
    }
}
