//! The session that a program on this computer or the browser extension shows on the profile.
//! The program sends it every 30 seconds, so it stays only in memory.
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

use chrono::Utc;
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::{date_text, parse_date};

const KEEP: Duration = Duration::from_secs(90);
const MAX_SECONDS: f64 = 31_536_000.0;

#[derive(Default)]
pub struct Presence(Mutex<Option<(Instant, Value)>>);

fn source(body: &Value) -> &'static str {
    if body["source"] == "extension" { "extension" } else { "desktop" }
}

fn text(value: &Value, limit: usize) -> Option<String> {
    let text: String = value.as_str()?.trim().chars().take(limit).collect();
    (!text.is_empty()).then_some(text)
}

impl Presence {
    fn open(&self) -> MutexGuard<'_, Option<(Instant, Value)>> {
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub fn update(&self, body: &Value) -> Result<Value> {
        let source = source(body);
        let mut open = self.open();
        if body["sharing"] != true || body["active"] != true {
            // One program must not end the session of another one.
            if open.as_ref().is_some_and(|(_, session)| session["source"] == source) {
                *open = None;
            }
            return Ok(json!({ "active": false }));
        }
        let (Some(title), Some(kind)) = (text(&body["mediaTitle"], 180), text(&body["mediaType"], 40)) else {
            return Err(ApiError::invalid("Media title and type are required"));
        };
        let is_id = |id: &&str| {
            (1..=64).contains(&id.len()) && id.bytes().all(|c| c.is_ascii_alphanumeric() || b"_.:-".contains(&c))
        };
        let is_shown = body["titleHidden"] != true;
        let now = Utc::now();
        let session = json!({
            "active": true,
            "source": source,
            // A hidden title holds a general text, so the profile shows no title.
            "mediaTitle": is_shown.then_some(title),
            "mediaType": kind,
            "mediaId": body["mediaId"].as_str().filter(is_id).filter(|_| is_shown),
            "startedAt": date_text(&body["startedAt"].as_str().and_then(parse_date).unwrap_or(now)),
            "elapsedSeconds": body["elapsedSeconds"].as_f64().unwrap_or(0.0).clamp(0.0, MAX_SECONDS) as i64,
            "updatedAt": date_text(&now),
        });
        *open = Some((Instant::now() + KEEP, session));
        Ok(json!({ "active": true }))
    }

    pub fn current(&self) -> Value {
        let open = self.open();
        let session = open.as_ref().filter(|(end, _)| *end > Instant::now());
        session.map_or_else(|| json!({ "active": false }), |(_, session)| session.clone())
    }
}
