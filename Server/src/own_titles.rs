//! Titles that the owner adds by hand, because no source has them. The record (`Kind::OwnTitle`) is the
//! whole title, so it also exists without logs, and the sync gives it the same ID on all computers.
//! The store shows each record between the logged titles, so the rest of the server finds it there.
use serde_json::{json, Value};

use crate::covers;
use crate::error::{ApiError, Result};
use crate::forecasts;
use crate::languages;
use crate::library_entries;
use crate::log::{date_text, new_id};
use crate::nicknames;
use crate::note_pages;
use crate::notebooks;
use crate::reading_titles::{set_author, Typed, READING};
use crate::status;
use crate::store::{media_type, Change, Kind, Store};
use crate::user::owner;

/// No source has an ID with this start.
pub const ID_PREFIX: &str = "own-";
pub const TYPES: [&str; 2] = ["vn", "book"];
pub const MAX_NAME: usize = 300;
const MAX_LENGTH: u64 = 100_000_000;

pub fn is_own(id: &str) -> bool {
    id.starts_with(ID_PREFIX)
}

fn not_found() -> ApiError {
    ApiError::new("ownTitle.notFound", 404, "You did not add this title")
}

fn read_length(value: &Value) -> Result<Option<u64>> {
    if value.is_null() {
        return Ok(None);
    }
    let length = value.as_u64().filter(|length| (1..=MAX_LENGTH).contains(length));
    let invalid = || ApiError::new("ownTitle.invalidLength", 400, "A length is a whole number above 0");
    length.map(Some).ok_or_else(invalid)
}

/// Writes the fields of a request into a title. An empty length or language goes away.
fn write(title: &mut Value, body: &Value) -> Result<()> {
    let name = body["name"].as_str().map(str::trim).unwrap_or_default();
    if name.is_empty() || name.chars().count() > MAX_NAME {
        let error = ApiError::new("ownTitle.nameRequired", 400, format!("Enter a name with at most {MAX_NAME} characters"));
        return Err(error.params(json!({ "max": MAX_NAME })));
    }
    let characters = read_length(&body["characters"])?;
    let pages = read_length(&body["pageCount"])?.filter(|_| media_type(title) == "book");
    let language = languages::read(body)?;
    title["title"] = json!({ "contentTitleNative": name });
    if let Some(author) = body["author"].as_str().filter(|_| media_type(title) == READING) {
        set_author(title, author);
    }
    let fields = [("characters", json!(characters)), ("pageCount", json!(pages)), ("originalLanguage", json!(language))];
    for (field, value) in fields {
        if let Some(title) = title.as_object_mut() {
            title.shift_remove(field);
            if !value.is_null() {
                title.insert(field.into(), value);
            }
        }
    }
    Ok(())
}

pub fn create(store: &mut Store, body: &Value) -> Result<Value> {
    let kind = TYPES.into_iter().find(|kind| body["type"] == *kind);
    let kind = kind.ok_or_else(|| ApiError::new("ownTitle.invalidType", 400, "Only a visual novel or a book can be added"))?;
    let id = format!("{ID_PREFIX}{}", new_id());
    let created = date_text(&chrono::Utc::now());
    let mut title = json!({ "_id": new_id(), "contentId": id, "type": kind, "isAdult": false, "createdAt": created });
    write(&mut title, body)?;
    store.apply(vec![Change::Put(Kind::OwnTitle, id, title.clone())])?;
    Ok(title)
}

/// The title of an imported log. The file has only its ID and its name, so the rest stays empty. `None`
/// means that the file does not have the name.
pub fn from_import(kind: &str, id: &str, name: Option<&str>, language: &str) -> Option<Value> {
    if !is_own(id) || !(TYPES.contains(&kind) || kind == READING) {
        return None;
    }
    let mut title = Typed::new(name?, None)?.title(language);
    title["contentId"] = json!(id);
    title["type"] = json!(kind);
    Some(title)
}

/// Changes a title. A new length can finish it or open it again.
pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<Value> {
    let mut title = store.document(Kind::OwnTitle, id).cloned().ok_or_else(not_found)?;
    write(&mut title, body)?;
    let mut changes = vec![Change::Put(Kind::OwnTitle, id.into(), title.clone())];
    changes.extend(status::after_new_length(store, media_type(&title), id, &title));
    changes.extend(forecasts::after_new_length(store, id, media_type(&title), &title));
    store.apply(changes)?;
    Ok(title)
}

/// Removes the entries of a title from the lists and the favorites.
fn leave_lists(store: &Store, kind: &str, id: &str) -> Vec<Change> {
    let is_other = |entry: &Value| entry["mediaId"] != id || entry["mediaType"] != kind;
    let without = |record: &Value, field: &str| {
        let entries = record[field].as_array()?;
        let left: Vec<&Value> = entries.iter().filter(|entry| is_other(entry)).collect();
        if left.len() == entries.len() {
            return None;
        }
        let mut changed = record.clone();
        changed[field] = json!(left);
        Some((record["_id"].as_str()?.to_string(), changed))
    };
    let lists = store.documents(Kind::MediaList).filter_map(|list| without(list, "entries"));
    let lists = lists.map(|(id, list)| Change::Put(Kind::MediaList, id, list));
    let owner = without(owner(store), "favorites").map(|(id, owner)| Change::Put(Kind::User, id, owner));
    lists.chain(owner).collect()
}

/// Deletes a title with all that belongs to it. The logs must go to another title first.
pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    let kind = media_type(store.document(Kind::OwnTitle, id).ok_or_else(not_found)?).to_string();
    if store.logs().any(|log| log.media_id.as_deref() == Some(id)) {
        return Err(ApiError::new("ownTitle.hasLogs", 409, "Move or delete the logs of this title first"));
    }
    if note_pages::of_title(store, &kind, id).next().is_some() {
        return Err(ApiError::new("ownTitle.hasPages", 409, "Delete the note pages of this title first"));
    }
    let mut changes = leave_lists(store, &kind, id);
    let keyed = [
        (Kind::MediaStatus, status::key(&kind, id)),
        (Kind::Nicknames, nicknames::key(&kind, id)),
        (Kind::Cover, covers::key(&kind, id)),
        (Kind::SeriesTitle, status::key(&kind, id)),
        (Kind::Program, status::key(&kind, id)),
        (Kind::Notebook, status::key(&kind, id)),
        (Kind::NoteDraft, status::key(&kind, id)),
    ];
    changes.extend(keyed.into_iter().filter(|(kind, key)| store.document(*kind, key).is_some()).map(|(kind, key)| Change::Delete(kind, key)));
    for kind in [Kind::Forecast, Kind::VnRoute, Kind::VnEnding, Kind::SavedLine] {
        let of_title = store.documents(kind).filter(|record| record["mediaId"] == id);
        changes.extend(of_title.filter_map(|record| Some(Change::Delete(kind, record["_id"].as_str()?.into()))));
    }
    changes.extend(notebooks::leave(store, &kind, id));
    changes.extend(library_entries::delete_entry(store, &status::key(&kind, id)));
    changes.push(Change::Delete(Kind::OwnTitle, id.into()));
    store.apply(changes)
}
