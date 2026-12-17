//! Lists of titles that the user makes, with a note for each title.
use chrono::Utc;
use serde_json::{json, Map, Value};

use crate::error::{ApiError, Result};
use crate::library::Ref;
use crate::log::{date_text, new_id, parse_date};
use crate::media::{author, pick, PREVIEW, TYPES};
use crate::store::{Change, Kind, Store};
use crate::user::owner_id;

const MAX_TITLE: usize = 100;
const MAX_DESCRIPTION: usize = 2000;
const MAX_NOTE: usize = 500;
const MAX_COMMENT: usize = 2000;
const MAX_ENTRIES: usize = 500;
const PREVIEWS: usize = 5;

fn length(text: &str) -> usize {
    text.encode_utf16().count()
}

fn fail<T>(code: &'static str, message: impl Into<String>) -> Result<T> {
    Err(ApiError::new(code, 400, message))
}

fn too_long<T>(code: &'static str, max: usize) -> Result<T> {
    let error = ApiError::new(code, 400, format!("Use at most {max} characters"));
    Err(error.params(json!({ "max": max })))
}

fn entries(list: &Value) -> &[Value] {
    list["entries"].as_array().map(Vec::as_slice).unwrap_or_default()
}

fn is_entry(entry: &Value, kind: &str, media_id: &str) -> bool {
    entry["mediaType"] == kind && entry["mediaId"] == media_id
}

fn comments<'a>(store: &'a Store, id: &'a str) -> impl Iterator<Item = &'a Value> {
    store.documents(Kind::ListComment).filter(move |comment| comment["list"] == id)
}

fn media(store: &Store, entry: &Value) -> Option<Value> {
    let media = store.known(entry["mediaId"].as_str()?, entry["mediaType"].as_str()?)?;
    Some(pick(media, &PREVIEW))
}

fn present(store: &Store, list: &Value) -> Value {
    let mut types = Map::new();
    for kind in entries(list).iter().filter_map(|entry| entry["mediaType"].as_str()) {
        let count = types.get(kind).and_then(Value::as_i64).unwrap_or(0);
        types.insert(kind.into(), json!(count + 1));
    }
    let mut view = pick(
        list,
        &["_id", "title", "description", "isRanked", "isPublic", "clonedFrom", "createdAt", "updatedAt"],
    );
    view["user"] = author(store);
    view["entryCount"] = json!(entries(list).len());
    view["entryTypeCounts"] = json!(types);
    view["likeCount"] = json!(i64::from(list["liked"] == true));
    view["isLiked"] = json!(list["liked"] == true);
    view["commentCount"] = json!(comments(store, list["_id"].as_str().unwrap_or_default()).count());
    view
}

fn with_preview(store: &Store, list: &Value) -> Value {
    let mut view = present(store, list);
    let shown = entries(list).iter().take(PREVIEWS).filter_map(|entry| media(store, entry));
    view["preview"] = json!(shown.collect::<Vec<_>>());
    view
}

/// All lists, with the last value of `field` first.
fn sorted<'a>(store: &'a Store, field: &str) -> Vec<&'a Value> {
    let mut lists: Vec<&Value> = store.documents(Kind::MediaList).collect();
    lists.sort_by_key(|list| std::cmp::Reverse((list[field].as_str(), list["_id"].as_str())));
    lists
}

/// The filters of the page that shows all public lists.
#[derive(Default)]
pub struct Query<'a> {
    pub search: Option<&'a str>,
    pub media_type: Option<&'a str>,
    pub sort: Option<&'a str>,
    pub page: usize,
    pub limit: usize,
}

pub fn browse(store: &Store, query: &Query) -> Value {
    let (page, limit) = (query.page.max(1), query.limit.clamp(1, 50));
    let search = query.search.map(|text| text.trim().to_lowercase()).unwrap_or_default();
    let kind = query.media_type.filter(|kind| TYPES.contains(kind));
    let mut lists = sorted(store, if query.sort == Some("updated") { "updatedAt" } else { "createdAt" });
    lists.retain(|list| {
        list["isPublic"] != false
            && list["title"].as_str().unwrap_or_default().to_lowercase().contains(&search)
            && kind.is_none_or(|kind| entries(list).iter().any(|entry| entry["mediaType"] == kind))
    });
    if !matches!(query.sort, Some("recent" | "updated")) {
        lists.sort_by_key(|list| list["liked"] != true);
    }
    let shown = lists.iter().skip((page - 1).saturating_mul(limit)).take(limit);
    json!({
        "lists": shown.map(|list| with_preview(store, list)).collect::<Vec<_>>(),
        "total": lists.len(), "page": page, "limit": limit, "hasMore": page.saturating_mul(limit) < lists.len(),
    })
}

pub fn of_user(store: &Store) -> Value {
    json!({ "lists": sorted(store, "updatedAt").iter().map(|list| with_preview(store, list)).collect::<Vec<_>>() })
}

/// All lists for the menu that adds a title. `title` marks the lists that have it.
pub fn mine(store: &Store, title: Option<(&str, &str)>) -> Value {
    let view = |list: &&Value| {
        let mut view = present(store, list);
        let has = |(kind, id): (&str, &str)| entries(list).iter().any(|entry| is_entry(entry, kind, id));
        view["containsMedia"] = json!(title.is_some_and(has));
        view
    };
    json!({ "lists": sorted(store, "updatedAt").iter().map(view).collect::<Vec<_>>() })
}

fn find(store: &Store, id: &str) -> Result<Value> {
    let missing = || ApiError::new("mediaList.notFound", 404, "List not found");
    store.document(Kind::MediaList, id).cloned().ok_or_else(missing)
}

/// One list with its titles.
pub fn read(store: &Store, id: &str) -> Result<Value> {
    let list = find(store, id)?;
    let mut view = present(store, &list);
    let original = list["clonedFrom"].as_str().and_then(|id| store.document(Kind::MediaList, id));
    view["clonedFrom"] = json!(original.map(|list| pick(list, &["_id", "title", "user"])));
    let entries = entries(&list).iter().map(|entry| {
        let mut entry = entry.clone();
        entry["media"] = json!(media(store, &entry));
        entry
    });
    view["entries"] = json!(entries.collect::<Vec<_>>());
    Ok(json!({ "list": view }))
}

fn read_note(value: &Value) -> Result<Option<String>> {
    match value.as_str().map(str::trim) {
        Some(note) if length(note) > MAX_NOTE => too_long("mediaList.noteTooLong", MAX_NOTE),
        note => Ok(note.filter(|note| !note.is_empty()).map(String::from)),
    }
}

fn read_entry(item: &Value) -> Result<Value> {
    let media_id = item["mediaId"].as_str().map(str::trim).filter(|id| !id.is_empty());
    let kind = item["mediaType"].as_str().filter(|kind| TYPES.contains(kind));
    let (Some(media_id), Some(kind)) = (media_id, kind) else {
        return fail("mediaList.invalidEntry", "Each entry needs a valid mediaId and mediaType");
    };
    let added = item["addedAt"].as_str().and_then(parse_date).unwrap_or_else(Utc::now);
    let mut entry = json!({ "mediaId": media_id, "mediaType": kind, "addedAt": date_text(&added) });
    if let Some(note) = read_note(&item["note"])? {
        entry["note"] = json!(note);
    }
    Ok(entry)
}

fn too_many<T>() -> Result<T> {
    let error = ApiError::new("mediaList.tooManyEntries", 400, format!("A list can hold at most {MAX_ENTRIES} entries"));
    Err(error.params(json!({ "max": MAX_ENTRIES })))
}

fn set_entries(list: &mut Value, mut entries: Vec<Value>) {
    for (order, entry) in entries.iter_mut().enumerate() {
        entry["order"] = json!(order);
    }
    list["entries"] = json!(entries);
}

/// Copies the fields of the form to a list. A missing field keeps its value.
fn edit(list: &mut Value, body: &Value) -> Result<()> {
    if let Some(title) = body.get("title") {
        let title = title.as_str().map(str::trim).unwrap_or_default();
        if title.is_empty() {
            return fail("mediaList.titleRequired", "List title is required");
        }
        if length(title) > MAX_TITLE {
            return too_long("mediaList.titleTooLong", MAX_TITLE);
        }
        list["title"] = json!(title);
    }
    if let Some(description) = body["description"].as_str().map(str::trim) {
        if length(description) > MAX_DESCRIPTION {
            return too_long("mediaList.descriptionTooLong", MAX_DESCRIPTION);
        }
        list["description"] = json!(description);
    }
    for field in ["isRanked", "isPublic"] {
        if let Some(value) = body[field].as_bool() {
            list[field] = json!(value);
        }
    }
    if let Some(items) = body.get("entries").filter(|items| !items.is_null()) {
        let Some(items) = items.as_array() else {
            return fail("mediaList.invalidEntry", "Entries must be an array");
        };
        if items.len() > MAX_ENTRIES {
            return too_many();
        }
        let mut entries: Vec<Value> = Vec::new();
        for item in items {
            let entry = read_entry(item)?;
            let is_same = |other: &Value| other["mediaId"] == entry["mediaId"] && other["mediaType"] == entry["mediaType"];
            if !entries.iter().any(is_same) {
                entries.push(entry);
            }
        }
        set_entries(list, entries);
    }
    Ok(())
}

fn save(store: &mut Store, mut list: Value, message: &str) -> Result<Value> {
    list["updatedAt"] = json!(date_text(&Utc::now()));
    let id = list["_id"].as_str().unwrap_or_default().to_string();
    store.apply(vec![Change::Put(Kind::MediaList, id, list.clone())])?;
    Ok(json!({ "message": message, "list": present(store, &list) }))
}

fn new_list(store: &Store) -> Value {
    json!({
        "_id": new_id(), "user": owner_id(store), "description": "", "isRanked": false, "isPublic": true,
        "entries": [], "liked": false, "clonedFrom": null, "createdAt": date_text(&Utc::now()),
    })
}

pub fn create(store: &mut Store, body: &Value) -> Result<Value> {
    let mut list = new_list(store);
    if body.get("title").is_none() {
        return fail("mediaList.titleRequired", "List title is required");
    }
    edit(&mut list, body)?;
    save(store, list, "List created")
}

pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<Value> {
    let mut list = find(store, id)?;
    edit(&mut list, body)?;
    save(store, list, "List updated")
}

pub fn delete(store: &mut Store, id: &str) -> Result<Value> {
    find(store, id)?;
    let comments = comments(store, id).filter_map(|comment| comment["_id"].as_str());
    let mut changes: Vec<Change> = comments.map(|id| Change::Delete(Kind::ListComment, id.into())).collect();
    changes.push(Change::Delete(Kind::MediaList, id.into()));
    store.apply(changes)?;
    Ok(json!({ "message": "List deleted" }))
}

pub fn add_entry(store: &mut Store, id: &str, body: &Value) -> Result<Value> {
    let mut list = find(store, id)?;
    let mut item = body.clone();
    item["addedAt"] = Value::Null;
    let entry = read_entry(&item)?;
    let mut entries = entries(&list).to_vec();
    if entries.len() >= MAX_ENTRIES {
        return too_many();
    }
    if entries.iter().any(|other| other["mediaId"] == entry["mediaId"] && other["mediaType"] == entry["mediaType"]) {
        return fail("mediaList.alreadyInList", "Media is already in this list");
    }
    entries.push(entry);
    set_entries(&mut list, entries);
    save(store, list, "Added to list")
}

pub fn remove_entry(store: &mut Store, id: &str, kind: &str, media_id: &str) -> Result<Value> {
    let mut list = find(store, id)?;
    let mut left = entries(&list).to_vec();
    left.retain(|entry| !is_entry(entry, kind, media_id));
    if left.len() == entries(&list).len() {
        return Err(ApiError::new("mediaList.entryNotFound", 404, "Entry not found in list"));
    }
    set_entries(&mut list, left);
    save(store, list, "Removed from list")
}

/// A like does not count as an edit, so the date of the list stays.
pub fn toggle_like(store: &mut Store, id: &str) -> Result<Value> {
    let mut list = find(store, id)?;
    let liked = list["liked"] != true;
    list["liked"] = json!(liked);
    store.apply(vec![Change::Put(Kind::MediaList, id.into(), list)])?;
    Ok(json!({ "isLiked": liked, "likeCount": i64::from(liked) }))
}

/// Copies a list to a new private list.
pub fn copy(store: &mut Store, id: &str, body: &Value) -> Result<Value> {
    let source = find(store, id)?;
    let name = body["title"].as_str().map(str::trim).filter(|title| !title.is_empty()).map(String::from);
    let name = name.unwrap_or_else(|| format!("{} (copy)", source["title"].as_str().unwrap_or_default()));
    let now = date_text(&Utc::now());
    let mut list = new_list(store);
    list["title"] = json!(name.chars().take(MAX_TITLE).collect::<String>());
    list["description"] = source["description"].clone();
    list["isRanked"] = source["isRanked"].clone();
    list["isPublic"] = json!(false);
    list["clonedFrom"] = json!(id);
    let mut entries = entries(&source).to_vec();
    entries.iter_mut().for_each(|entry| entry["addedAt"] = json!(now));
    set_entries(&mut list, entries);
    save(store, list, "List copied")
}

fn present_comment(store: &Store, comment: &Value) -> Value {
    let mut view = comment.clone();
    view["user"] = author(store);
    view
}

pub fn list_comments(store: &Store, id: &str) -> Result<Value> {
    find(store, id)?;
    let mut found: Vec<&Value> = comments(store, id).collect();
    found.sort_by_key(|comment| std::cmp::Reverse((comment["createdAt"].as_str(), comment["_id"].as_str())));
    Ok(json!({ "comments": found.iter().map(|comment| present_comment(store, comment)).collect::<Vec<_>>() }))
}

pub fn add_comment(store: &mut Store, id: &str, body: &Value) -> Result<Value> {
    find(store, id)?;
    let content = body["content"].as_str().map(str::trim).unwrap_or_default();
    if content.is_empty() {
        return fail("activity.commentRequired", "Comment content is required");
    }
    if length(content) > MAX_COMMENT {
        return too_long("mediaList.commentTooLong", MAX_COMMENT);
    }
    let now = date_text(&Utc::now());
    let comment = json!({ "_id": new_id(), "list": id, "content": content, "createdAt": now, "updatedAt": now });
    let key = comment["_id"].as_str().unwrap_or_default().to_string();
    store.apply(vec![Change::Put(Kind::ListComment, key, comment.clone())])?;
    Ok(json!({ "message": "Comment added", "comment": present_comment(store, &comment) }))
}

pub fn delete_comment(store: &mut Store, id: &str, comment_id: &str) -> Result<Value> {
    if !comments(store, id).any(|comment| comment["_id"] == comment_id) {
        return Err(ApiError::new("activity.commentNotFound", 404, "Comment not found"));
    }
    store.apply(vec![Change::Delete(Kind::ListComment, comment_id.into())])?;
    Ok(json!({ "message": "Comment deleted" }))
}

/// The titles that a request adds to a list.
pub fn refs(body: &Value) -> Vec<Ref> {
    let items = body["entries"].as_array().map(Vec::as_slice).unwrap_or(std::slice::from_ref(body));
    items.iter().filter_map(|item| Some((item["mediaType"].as_str()?.into(), item["mediaId"].as_str()?.into()))).collect()
}
