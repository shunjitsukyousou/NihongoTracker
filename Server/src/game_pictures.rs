//! The pictures that the owner takes in a game, in `game-pictures/<title>/<time>.jpg` of the data folder.
//! They stay on this computer, out of the backup and the sync, because many pictures make both large.
use std::fs;
use std::path::{Path, PathBuf};

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::game_saves::{folder_name, moment, TIME};
use crate::hotkey::{self, Key};
use crate::log::date_text;
use crate::{programs, small_window};
use crate::store::Store;
use crate::uploads;

pub const FOLDER: &str = "game-pictures";
const EXTENSION: &str = ".jpg";
/// The value of this computer with the key. An empty text turns it off.
const KEY: &str = "screenshotKey";
const DEFAULT_KEY: &str = "Ctrl+F10";

/// The key that takes a picture. `None` means that it is off.
pub fn key(store: &Store) -> Option<String> {
    let key = store.sync_info(KEY).unwrap_or_else(|| DEFAULT_KEY.into());
    (!key.is_empty()).then_some(key)
}

pub fn set_key(store: &mut Store, key: Option<&str>) -> Result<()> {
    if key.is_some_and(|key| Key::parse(key).is_none()) {
        return Err(hotkey::invalid());
    }
    if key.is_some() && key == small_window::key(store).as_deref() {
        return Err(hotkey::in_use());
    }
    store.set_sync_info(&[(KEY, Some(key.unwrap_or_default()))])
}

fn folder(data: &Path, kind: &str, id: &str) -> PathBuf {
    data.join(FOLDER).join(folder_name(&programs::key(kind, id)))
}

fn time_of(name: &str) -> Option<DateTime<Utc>> {
    moment(name.strip_suffix(EXTENSION)?)
}

/// Saves a JPEG picture and gives its name.
pub fn save(data: &Path, kind: &str, id: &str, bytes: &[u8], now: DateTime<Utc>) -> std::io::Result<String> {
    let name = format!("{}{EXTENSION}", now.format(TIME));
    uploads::write(&folder(data, kind, id).join(&name), bytes)?;
    Ok(name)
}

/// The pictures of a title, newest first.
pub fn list(data: &Path, kind: &str, id: &str) -> Vec<Value> {
    let entries = fs::read_dir(folder(data, kind, id)).into_iter().flatten().flatten();
    let mut names: Vec<String> = entries.filter_map(|entry| entry.file_name().into_string().ok()).collect();
    names.sort_by(|a, b| b.cmp(a));
    names.iter().filter_map(|name| Some(json!({ "name": name, "at": date_text(&time_of(name)?) }))).collect()
}

/// The file of a picture. The name of another file gives `None`.
pub fn path(data: &Path, kind: &str, id: &str, name: &str) -> Option<PathBuf> {
    time_of(name)?;
    Some(folder(data, kind, id).join(name)).filter(|path| path.is_file())
}

pub fn not_found() -> ApiError {
    ApiError::new("pictures.notFound", 404, "This picture is not on this computer")
}

pub fn delete(data: &Path, kind: &str, id: &str, name: &str) -> Result<()> {
    let path = path(data, kind, id, name).ok_or_else(not_found)?;
    fs::remove_file(path).map_err(crate::backup::internal)
}
