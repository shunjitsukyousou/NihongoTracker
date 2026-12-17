//! Copies the public list of a VNDB user to the immersion list.
use std::collections::BTreeMap;

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::parse_date;
use crate::sources::vndb::{is_vn_id, names};
use crate::sources::Failure;
use crate::status::{self, STATUSES};
use crate::store::{Change, Kind, Store};

const MAX_ITEMS: usize = 2000;
/// The labels of VNDB. The first one wins when a VN has more than one. Other labels have no status.
const LABELS: [(i64, &str); 5] = [(2, "completed"), (4, "dropped"), (3, "paused"), (1, "in_progress"), (5, "planning")];
const BLACKLIST: i64 = 6;

pub fn failed(failure: Failure) -> ApiError {
    if failure.is(reqwest::StatusCode::TOO_MANY_REQUESTS) {
        return ApiError::new("vndbImport.rateLimited", 429, "VNDB rate limit reached");
    }
    ApiError::new("vndbImport.unavailable", 502, format!("VNDB is not available: {failure}"))
}

/// Reads a VNDB user ID, the address of a profile, or a username.
pub fn read_user(text: &str) -> Option<String> {
    let text = text.trim();
    let lower = text.to_ascii_lowercase();
    let address = lower.match_indices("vndb.org/u").find_map(|(start, found)| {
        let rest = &lower[start + found.len()..];
        let digits = rest.find(|letter: char| !letter.is_ascii_digit()).unwrap_or(rest.len());
        (digits > 0).then(|| format!("u{}", &rest[..digits]))
    });
    if address.is_some() {
        return address;
    }
    let is_id = lower.strip_prefix('u').is_some_and(|id| !id.is_empty() && id.bytes().all(|byte| byte.is_ascii_digit()));
    let is_name = (2..=30).contains(&text.len())
        && text.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-');
    if is_id {
        Some(lower)
    } else {
        is_name.then(|| text.to_string())
    }
}

pub fn status_of_labels(labels: &Value) -> Option<&'static str> {
    let has = |id: i64| labels.as_array().into_iter().flatten().any(|label| label["id"] == id);
    let found = LABELS.iter().find(|(id, _)| has(*id));
    found.filter(|_| !has(BLACKLIST)).map(|(_, status)| *status)
}

/// VNDB dates can be partial. Only a complete date can end a title.
fn full_date(value: &Value) -> Option<&str> {
    let is_full = |text: &&str| {
        text.len() == 10 && text.bytes().enumerate().all(|(place, byte)| if place == 4 || place == 7 { byte == b'-' } else { byte.is_ascii_digit() })
    };
    value.as_str().filter(is_full)
}

/// Compares the rows of a VNDB list with the statuses of the user.
pub fn preview(store: &Store, rows: &[Value]) -> Vec<Value> {
    let item = |row: &Value| {
        let id = row["id"].as_str().filter(|id| is_vn_id(id))?;
        let status = status_of_labels(&row["labels"])?;
        let vn = &row["vn"];
        let known = store.known(id, "vn");
        let current = status::current(store, "vn", id);
        Some(json!({
            "mediaId": id,
            "title": known.map_or_else(|| names(vn, &row["id"]), |media| media["title"].clone()),
            "contentImage": known.map_or(&vn["image"]["url"], |media| &media["contentImage"]),
            "isAdult": known.map_or(vn["image"]["sexual"].as_f64().unwrap_or(0.0) >= 1.0, |media| media["isAdult"] == true),
            "status": status,
            "finished": full_date(&row["finished"]),
            "current": current,
            "state": match current {
                None => "new",
                Some(current) if current == status => "same",
                Some(_) => "conflict",
            },
        }))
    };
    rows.iter().filter_map(item).collect()
}

/// A VN that the user selected.
pub struct Item {
    status: String,
    finished: Option<DateTime<Utc>>,
}

/// The selected VNs by ID.
pub fn read_items(body: &Value) -> Result<BTreeMap<String, Item>> {
    let invalid = || ApiError::new("vndbImport.invalidItems", 400, "Invalid import items");
    let items = body["items"].as_array().filter(|items| items.len() <= MAX_ITEMS).ok_or_else(invalid)?;
    let read = |item: &Value| {
        let id = item["mediaId"].as_str().filter(|id| is_vn_id(id)).ok_or_else(invalid)?;
        let status = item["status"].as_str().filter(|status| STATUSES.contains(status)).ok_or_else(invalid)?;
        // Noon keeps the same day in most time zones.
        let finished = full_date(&item["finished"]).and_then(|day| parse_date(&format!("{day}T12:00:00Z")));
        Ok((id.to_string(), Item { status: status.into(), finished }))
    };
    items.iter().map(read).collect()
}

/// Saves the selected statuses. Another status changes only with `overwrite`.
pub fn import(store: &mut Store, items: &BTreeMap<String, Item>, overwrite: bool) -> Result<Value> {
    let now = Utc::now();
    let change = |(id, item): (&String, &Item)| {
        let current = status::current(store, "vn", id);
        let is_new = current.is_none() || overwrite && current != Some(item.status.as_str());
        (is_new && store.known(id, "vn").is_some()).then(|| {
            let status = status::chosen(store, "vn", id, Some(item.status.as_str()), item.finished.unwrap_or(now));
            Change::Put(Kind::MediaStatus, status::key("vn", id), status)
        })
    };
    let changes: Vec<Change> = items.iter().filter_map(change).collect();
    let imported = changes.len();
    store.apply(changes)?;
    Ok(json!({ "imported": imported, "skipped": items.len() - imported }))
}
