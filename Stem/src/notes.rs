//! The notes of the user on topics. A note is a record of its own, apart from its topic, so a change of
//! the topic on another computer never removes it.
//!
//! A merge changes no note. The target then shows its own note and the ones of the merged topics.
use std::collections::BTreeMap;

use serde_json::Value;

use crate::error::Result;
use crate::input;
use crate::model::TopicNote;
use crate::problems::joined;
use crate::store::{Change, Kind, Store};
use crate::topics::{self, Tree};

/// A note can be the summary of a whole chapter.
const MAX_TEXT: usize = 20_000;

/// The note of each visible topic that has one. The own note comes before the ones of merged topics. The
/// note of a deleted topic stays in the database, and does not show.
pub fn all(store: &Store) -> BTreeMap<String, String> {
    let tree = Tree::new(store.topics());
    let (own, merged): (Vec<_>, Vec<_>) = store.topic_notes().values().partition(|note| tree.has(&note.id));
    let mut found: BTreeMap<String, String> = BTreeMap::new();
    for note in own.into_iter().chain(merged) {
        let Some(topic) = tree.stands_for(&note.id) else { continue };
        found.entry(topic.into()).and_modify(|text| *text = joined(text, &note.text)).or_insert_with(|| note.text.clone());
    }
    found
}

/// Replaces the note of a topic. An empty text removes it. The new text also has what the notes of
/// merged topics said, so these go.
pub fn write(store: &mut Store, id: &str, body: &Value) -> Result<()> {
    let text = input::text(&body["text"], "text", MAX_TEXT)?;
    let tree = Tree::new(store.topics());
    if !tree.has(id) {
        return Err(topics::not_found());
    }
    let is_old = |note: &&TopicNote| tree.stands_for(&note.id) == Some(id) && (note.id != id || text.is_none());
    let old = store.topic_notes().values().filter(is_old).map(|note| Change::Delete(Kind::TopicNote, note.id.clone()));
    let mut changes: Vec<Change> = old.collect();
    if let Some(text) = text {
        let other = store.topic_notes().get(id).map(|note| note.other.clone()).unwrap_or_default();
        changes.push(Change::put(TopicNote { id: id.into(), text, other }));
    }
    store.apply(changes)
}
