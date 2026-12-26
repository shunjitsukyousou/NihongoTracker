//! A log as the lists and the feed show it.
use serde_json::{json, Value};

use crate::error::Result;
use crate::log::Log;
use crate::media::{name, pick};
use crate::store::{Kind, Store};

pub const LIST_MEDIA: [&str; 7] =
    ["contentId", "title", "contentImage", "type", "isAdult", "isAdultImage", "originalLanguage"];

pub fn media<'a>(store: &'a Store, log: &Log) -> Option<&'a Value> {
    store.media(log.media_id.as_deref()?, &log.kind)
}

/// The name that the owner typed for a log without a title. An import has it only in the description.
pub fn typed_name(log: &Log) -> &str {
    let name = log.media_title.as_deref().map(str::trim).filter(|name| !name.is_empty());
    name.unwrap_or(log.description.trim())
}

/// Adds the title, the names of the tags, and a description.
pub fn present(store: &Store, log: &Log, media_fields: Option<&[&str]>) -> Result<Value> {
    let media = media(store, log);
    let mut body = serde_json::to_value(log)?;
    if log.description.trim().is_empty() {
        let text = name(media).or(log.media_title.as_deref()).unwrap_or_default();
        body["description"] = json!(text);
    }
    if let Some(media) = media {
        body["media"] = media_fields.map_or_else(|| media.clone(), |fields| pick(media, fields));
    }
    let tags = log.tags.iter().filter_map(|id| store.document(Kind::Tag, id));
    body["tags"] = tags.map(|tag| pick(tag, &["_id", "name", "color"])).collect();
    Ok(body)
}
