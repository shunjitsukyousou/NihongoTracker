//! Lines that the owner likes, on the page of a title. A line syncs. Its picture is one of
//! `game_pictures.rs`, which stays on the computer that has it.
use std::path::Path;

use chrono::Utc;
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::game_pictures;
use crate::languages;
use crate::log::{date_text, new_id};
use crate::media;
use crate::store::{Change, Kind, Store};

const MAX_TEXT: usize = 2000;
/// A mention takes about 40 characters, so a note needs more room than its words.
const MAX_NOTE: usize = 2000;
const MAX_PICTURE: usize = 500;
/// Stops a mistake, such as a script that adds lines again and again.
const MAX_LINES: usize = 2000;
const TEXTHOOKER_LINES: usize = 500;

fn not_found() -> ApiError {
    ApiError::new("savedLine.notFound", 404, "This line is gone")
}

pub fn of_title<'a>(store: &'a Store, kind: &'a str, id: &'a str) -> impl Iterator<Item = &'a Value> {
    store.documents(Kind::SavedLine).filter(move |line| line["type"] == kind && line["mediaId"] == id)
}

/// A line as the page reads it. A picture that this computer does not have is null.
fn view(data: &Path, line: &Value) -> Value {
    let mut line = line.clone();
    let text = |field: &str| line[field].as_str().unwrap_or_default().to_string();
    if game_pictures::path(data, &text("type"), &text("mediaId"), &text("picture")).is_none() {
        line["picture"] = Value::Null;
    }
    line
}

/// The lines of a title, newest first.
pub fn list(store: &Store, data: &Path, kind: &str, id: &str) -> Vec<Value> {
    let mut lines: Vec<&Value> = of_title(store, kind, id).collect();
    lines.sort_by(|a, b| b["createdAt"].as_str().cmp(&a["createdAt"].as_str()));
    lines.into_iter().map(|line| view(data, line)).collect()
}

/// The newest lines that the texthooker read in a title, newest first.
pub fn from_texthooker(store: &Store, kind: &str, id: &str) -> Vec<Value> {
    if store.document(Kind::TextSession, id).is_none_or(|session| session["mediaType"] != kind) {
        return Vec::new();
    }
    let lines = store.lines(id).iter().rev().filter(|line| line["text"].as_str().is_some_and(|text| !text.trim().is_empty()));
    lines.take(TEXTHOOKER_LINES).map(|line| json!({ "id": line["id"], "text": line["text"] })).collect()
}

/// Reads a text field. `None` means that the request does not have it.
fn read(body: &Value, field: &str, max: usize) -> Result<Option<String>> {
    if body[field].is_null() {
        return Ok(None);
    }
    let text = body[field].as_str().map(str::trim).ok_or_else(|| ApiError::invalid("Invalid line"))?;
    if text.chars().count() > max {
        let message = format!("Use {max} characters or fewer");
        return Err(ApiError::new("savedLine.tooLong", 400, message).params(json!({ "max": max.to_string() })));
    }
    Ok(Some(text.into()))
}

/// Puts the fields of a request on a line.
fn change(line: &mut Value, body: &Value, data: &Path) -> Result<()> {
    if let Some(text) = read(body, "text", MAX_TEXT)? {
        line["text"] = json!(text);
    }
    if line["text"].as_str().is_none_or(str::is_empty) {
        return Err(ApiError::new("savedLine.textRequired", 400, "Write the line"));
    }
    if let Some(note) = read(body, "note", MAX_NOTE)? {
        line["note"] = json!(note);
    }
    if let Some(picture) = read(body, "picture", MAX_PICTURE)? {
        let (kind, id) = (line["type"].as_str().unwrap_or_default(), line["mediaId"].as_str().unwrap_or_default());
        if !picture.is_empty() && game_pictures::path(data, kind, id, &picture).is_none() {
            return Err(game_pictures::not_found());
        }
        line["picture"] = if picture.is_empty() { Value::Null } else { json!(picture) };
    }
    Ok(())
}

pub fn add(store: &mut Store, data: &Path, kind: &str, id: &str, body: &Value) -> Result<Value> {
    if !media::TYPES.contains(&kind) || id.trim().is_empty() {
        return Err(ApiError::invalid("Invalid media"));
    }
    if of_title(store, kind, id).count() >= MAX_LINES {
        let message = format!("A title can have {MAX_LINES} lines");
        return Err(ApiError::new("savedLine.tooMany", 400, message).params(json!({ "max": MAX_LINES.to_string() })));
    }
    let mut line = json!({
        "_id": new_id(), "type": kind, "mediaId": id, "text": "", "note": "", "picture": null,
        "language": languages::to_show(store, kind, id), "createdAt": date_text(&Utc::now()),
    });
    change(&mut line, body, data)?;
    store.apply(vec![Change::Put(Kind::SavedLine, line["_id"].as_str().unwrap_or_default().into(), line.clone())])?;
    Ok(view(data, &line))
}

pub fn update(store: &mut Store, data: &Path, id: &str, body: &Value) -> Result<Value> {
    let mut line = store.document(Kind::SavedLine, id).ok_or_else(not_found)?.clone();
    change(&mut line, body, data)?;
    store.apply(vec![Change::Put(Kind::SavedLine, id.into(), line.clone())])?;
    Ok(view(data, &line))
}

pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    store.document(Kind::SavedLine, id).ok_or_else(not_found)?;
    store.apply(vec![Change::Delete(Kind::SavedLine, id.into())])
}
