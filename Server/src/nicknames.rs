//! Short names that the owner gives titles, only for the search. A record of its own keeps them,
//! because the app removes a title without logs, and a source can give a title again.
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::library::Ref;
use crate::media;
use crate::store::{media_type, Change, Kind, Store};
use crate::title_match::{normalize, Wanted};

const MAX_NICKNAMES: usize = 10;
const MAX_LENGTH: usize = 60;

pub fn key(kind: &str, id: &str) -> String {
    format!("{kind}:{id}")
}

fn names(record: &Value) -> impl Iterator<Item = &str> {
    record["nicknames"].as_array().into_iter().flatten().filter_map(Value::as_str)
}

pub fn of<'a>(store: &'a Store, kind: &str, id: &str) -> impl Iterator<Item = &'a str> {
    store.document(Kind::Nicknames, &key(kind, id)).into_iter().flat_map(names)
}

/// The names of a title for a search: the ones of its source and the nicknames.
pub fn all_names<'a>(store: &'a Store, media: &'a Value) -> impl Iterator<Item = &'a str> {
    media::names(media).chain(of(store, media_type(media), media["contentId"].as_str().unwrap_or_default()))
}

pub fn title_of(record: &Value) -> Option<Ref> {
    Some((record["type"].as_str()?.into(), record["mediaId"].as_str()?.into()))
}

/// The titles with a nickname that a test accepts.
pub fn find<'a>(store: &'a Store, accepts: impl Fn(&str) -> bool + 'a) -> impl Iterator<Item = Ref> + 'a {
    let found = store.documents(Kind::Nicknames).filter(move |record| names(record).any(&accepts));
    found.filter_map(title_of)
}

/// The titles whose nickname matches a search and that the cache lost.
pub fn lost(store: &Store, kinds: &[&str], wanted: &Wanted) -> Vec<Ref> {
    let found = find(store, |name| wanted.score(std::iter::once(name)) > 0.0);
    found.filter(|(kind, id)| kinds.contains(&kind.as_str()) && store.known(id, kind).is_none()).collect()
}

/// Reads the nicknames of a request, without repeated ones.
pub fn read(body: &Value) -> Result<Vec<String>> {
    let items = body["nicknames"].as_array().ok_or_else(|| ApiError::invalid("Invalid nicknames"))?;
    let mut found: Vec<String> = Vec::new();
    for item in items {
        let text = item.as_str().ok_or_else(|| ApiError::invalid("Invalid nicknames"))?;
        let name = text.split_whitespace().collect::<Vec<_>>().join(" ");
        let is_same = |other: &String| *other == name || !normalize(&name).is_empty() && normalize(other) == normalize(&name);
        if !name.is_empty() && !found.iter().any(is_same) {
            found.push(name);
        }
    }
    if found.len() > MAX_NICKNAMES || found.iter().any(|name| name.chars().count() > MAX_LENGTH) {
        let message = format!("A title can have {MAX_NICKNAMES} nicknames of {MAX_LENGTH} characters");
        let limits = json!({ "count": MAX_NICKNAMES, "length": MAX_LENGTH });
        return Err(ApiError::new("media.nicknameLimit", 400, message).params(limits));
    }
    Ok(found)
}

/// Replaces the nicknames of a title. An empty list removes the record.
pub fn set(store: &mut Store, kind: &str, id: &str, nicknames: &[String]) -> Result<()> {
    if of(store, kind, id).eq(nicknames.iter().map(String::as_str)) {
        return Ok(());
    }
    let key = key(kind, id);
    let change = if nicknames.is_empty() {
        Change::Delete(Kind::Nicknames, key)
    } else {
        Change::Put(Kind::Nicknames, key, json!({ "type": kind, "mediaId": id, "nicknames": nicknames }))
    };
    store.apply(vec![change])
}
