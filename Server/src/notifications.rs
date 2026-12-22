//! Notifications of the owner. The server makes them itself, such as the Insights digests.
use chrono::{DateTime, Utc};
use serde_json::{json, Map, Value};

use crate::error::Result;
use crate::log::{date_text, new_id, parse_date};
use crate::store::{Change, Kind, Store};

/// The unread notifications that the summary shows.
const SUMMARY_ITEMS: usize = 10;
const DEFAULT_PAGE_SIZE: usize = 15;
const MAX_PAGE_SIZE: usize = 50;

pub struct New {
    pub kind: &'static str,
    pub title: String,
    pub title_key: Option<String>,
    pub body: Option<String>,
    pub body_key: Option<String>,
    pub link: Option<String>,
    pub entity_type: Option<&'static str>,
    pub entity_id: Option<String>,
    pub meta: Map<String, Value>,
    pub expire_at: Option<DateTime<Utc>>,
}

pub fn create(new: New, now: DateTime<Utc>) -> Change {
    let id = new_id();
    let notification = json!({
        "_id": id,
        "type": new.kind,
        "title": new.title,
        "titleKey": new.title_key,
        "body": new.body,
        "bodyKey": new.body_key,
        "link": new.link,
        "entityType": new.entity_type,
        "entityId": new.entity_id,
        "meta": new.meta,
        "count": 1,
        "isRead": false,
        "readAt": null,
        "expireAt": new.expire_at.map(|date| date_text(&date)),
        "createdAt": date_text(&now),
    });
    Change::Put(Kind::Notification, id, notification)
}

fn is_live(notification: &Value, now: DateTime<Utc>) -> bool {
    notification["expireAt"].as_str().and_then(parse_date).is_none_or(|end| end > now)
}

/// The notifications that did not expire, unread first, then the newest first.
fn live(store: &Store, now: DateTime<Utc>) -> Vec<&Value> {
    let mut found: Vec<&Value> = store.documents(Kind::Notification).filter(|item| is_live(item, now)).collect();
    found.sort_by(|a, b| {
        let read = |item: &Value| item["isRead"] == true;
        read(a).cmp(&read(b)).then_with(|| b["createdAt"].as_str().cmp(&a["createdAt"].as_str()))
    });
    found
}

/// A notification as the list shows it.
fn item(notification: &Value) -> Value {
    let mut meta = notification["meta"].as_object().cloned().unwrap_or_default();
    for field in ["entityId", "entityType"] {
        if let Some(value) = notification[field].as_str() {
            meta.insert(field.into(), json!(value));
        }
    }
    let mut item = json!({
        "id": notification["_id"],
        "label": notification["title"],
        "count": notification["count"].as_i64().unwrap_or(1),
        "isRead": notification["isRead"] == true,
        "createdAt": notification["createdAt"],
        "type": notification["type"],
        "meta": meta,
    });
    for (from, to) in [("titleKey", "labelKey"), ("body", "body"), ("bodyKey", "bodyKey"), ("link", "link"), ("image", "image")] {
        if notification[from].as_str().is_some_and(|text| !text.is_empty()) {
            item[to] = notification[from].clone();
        }
    }
    item
}

pub fn summary(store: &Store, now: DateTime<Utc>) -> Value {
    let unread: Vec<&Value> = live(store, now).into_iter().filter(|item| item["isRead"] != true).collect();
    let items: Vec<Value> = unread.iter().take(SUMMARY_ITEMS).map(|notification| item(notification)).collect();
    let sections = if items.is_empty() {
        json!([])
    } else {
        json!([{ "type": "activity", "title": "Activity", "items": items }])
    };
    json!({ "totalCount": unread.len(), "sections": sections })
}

pub fn list(store: &Store, page: usize, limit: usize, now: DateTime<Utc>) -> Value {
    let page = page.max(1);
    let limit = if limit == 0 { DEFAULT_PAGE_SIZE } else { limit.min(MAX_PAGE_SIZE) };
    let all = live(store, now);
    let skip = (page - 1) * limit;
    let items: Vec<Value> = all.iter().skip(skip).take(limit).map(|notification| item(notification)).collect();
    json!({ "total": all.len(), "page": page, "limit": limit, "hasMore": skip + limit < all.len(), "items": items })
}

pub fn mark_all(store: &mut Store, read: bool) -> Result<()> {
    let now = date_text(&Utc::now());
    let changes = store.documents(Kind::Notification).filter(|item| (item["isRead"] == true) != read).map(|notification| {
        let mut notification = notification.clone();
        notification["isRead"] = json!(read);
        notification["readAt"] = if read { json!(now) } else { Value::Null };
        Change::Put(Kind::Notification, notification["_id"].as_str().unwrap_or_default().into(), notification)
    });
    let changes: Vec<Change> = changes.collect();
    store.apply(changes)
}

/// Deletes one notification. An unknown ID changes nothing, as in the TypeScript server.
pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    if store.document(Kind::Notification, id).is_none() {
        return Ok(());
    }
    store.apply(vec![Change::Delete(Kind::Notification, id.into())])
}

/// Deletes the notifications about a problem that is over.
pub fn delete_of(store: &mut Store, entity_type: &str) -> Result<()> {
    let found = store.documents(Kind::Notification).filter(|item| item["entityType"] == entity_type);
    let ids = found.filter_map(|item| item["_id"].as_str());
    let changes: Vec<Change> = ids.map(|id| Change::Delete(Kind::Notification, id.into())).collect();
    if changes.is_empty() {
        return Ok(());
    }
    store.apply(changes)
}

/// Deletes the notifications that expired.
pub fn delete_expired(store: &mut Store, now: DateTime<Utc>) -> Result<()> {
    let expired = store.documents(Kind::Notification).filter(|item| !is_live(item, now));
    let changes: Vec<Change> =
        expired.map(|item| Change::Delete(Kind::Notification, item["_id"].as_str().unwrap_or_default().into())).collect();
    if changes.is_empty() {
        return Ok(());
    }
    store.apply(changes)
}
