//! The covers that the owner chose in place of the ones of the sources. A record of its own keeps the
//! address of each picture, because the app removes a title without logs and can read it again.
//!
//! The titles in the memory of the store show the own cover, so each page gets it. Such a title keeps
//! the values of its source in `sourceCover`. The database, the cache, and the sync never get them mixed:
//! the store calls `without` before each write.
use serde_json::{json, Value};

use crate::error::Result;
use crate::library::Ref;
use crate::media::pick;
use crate::store::{media_type, Change, Kind, Store};

/// The values of the source, while a title shows a picture of the owner.
const SOURCE: &str = "sourceCover";
const FIELDS: [&str; 3] = ["contentImage", "isAdult", "isAdultImage"];

pub fn key(kind: &str, id: &str) -> String {
    format!("{kind}:{id}")
}

pub fn title_of(record: &Value) -> Option<Ref> {
    Some((record["type"].as_str()?.into(), record["mediaId"].as_str()?.into()))
}

/// Puts the own cover of a record on a title.
pub fn show(media: &mut Value, record: &Value) {
    remove(media);
    let source = pick(media, &FIELDS);
    media["contentImage"] = record["url"].clone();
    media["isAdultImage"] = json!(record["isAdult"] == true);
    // The pages read `isAdultImage` only for a VN. For the other types, `isAdult` blurs the cover.
    if media_type(media) != "vn" {
        media["isAdult"] = json!(record["isAdult"] == true);
    }
    media[SOURCE] = source;
}

/// Gives a title the cover of its source again.
pub fn remove(media: &mut Value) {
    let Some(fields) = media.as_object_mut() else { return };
    let Some(source) = fields.shift_remove(SOURCE) else { return };
    for field in FIELDS {
        match source.get(field) {
            Some(value) => drop(fields.insert(field.into(), value.clone())),
            None => drop(fields.shift_remove(field)),
        }
    }
}

/// The title as its source gives it.
pub fn without(mut media: Value) -> Value {
    remove(&mut media);
    media
}

/// Whether the work itself is for adults, also when its own cover is not.
pub fn is_adult_work(media: &Value) -> bool {
    media["isAdult"] == true || media[SOURCE]["isAdult"] == true
}

/// The cover record of a title.
pub fn of<'a>(store: &'a Store, kind: &str, id: &str) -> Option<&'a Value> {
    store.document(Kind::Cover, &key(kind, id))
}

/// Puts the own cover on a title that does not come from the store.
pub fn apply(store: &Store, media: &mut Value) {
    let record = media["contentId"].as_str().and_then(|id| of(store, media_type(media), id));
    if let Some(record) = record.filter(|_| media[SOURCE].is_null()) {
        show(media, record);
    }
}

/// Puts the own cover on a search result or a card. `isAdult` stays true for a work for adults, because
/// the search can hide these, also when the own cover is safe.
pub fn apply_to_card(store: &Store, media: &mut Value) {
    let is_adult = is_adult_work(media);
    apply(store, media);
    if let Some(fields) = media.as_object_mut().filter(|fields| fields.contains_key(SOURCE)) {
        fields.shift_remove(SOURCE);
        media["isAdult"] = json!(is_adult || media["isAdult"] == true);
    }
}

/// The cover to show for a record that has a copy of the address, such as a program. The copy is
/// only for a title that the app does not know anymore.
pub fn current(store: &Store, kind: &str, id: &str, copy: &Value) -> Value {
    if let Some(image) = store.known(id, kind).map(|media| &media["contentImage"]).filter(|image| image.is_string()) {
        return image.clone();
    }
    // The picture of a removed cover goes away.
    let is_own = copy.as_str().is_some_and(|url| url.starts_with(crate::uploads::URL));
    if is_own { json!("") } else { copy.clone() }
}

/// The addresses of all own covers.
pub fn pictures(store: &Store) -> impl Iterator<Item = String> + '_ {
    store.documents(Kind::Cover).filter_map(|record| record["url"].as_str().map(String::from))
}

/// The change that saves an own cover.
pub fn record(kind: &str, id: &str, url: &str, is_adult: bool) -> Change {
    let record = json!({ "type": kind, "mediaId": id, "url": url, "isAdult": is_adult });
    Change::Put(Kind::Cover, key(kind, id), record)
}

pub fn set(store: &mut Store, kind: &str, id: &str, url: &str, is_adult: bool) -> Result<()> {
    let is_saved = of(store, kind, id).is_some_and(|saved| saved["url"] == url && saved["isAdult"] == is_adult);
    if is_saved { Ok(()) } else { store.apply(vec![record(kind, id, url, is_adult)]) }
}

/// Goes back to the cover of the source.
pub fn reset(store: &mut Store, kind: &str, id: &str) -> Result<()> {
    if of(store, kind, id).is_none() {
        return Ok(());
    }
    store.apply(vec![Change::Delete(Kind::Cover, key(kind, id))])
}
