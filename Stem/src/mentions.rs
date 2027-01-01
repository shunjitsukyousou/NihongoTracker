//! The texts of the user that a host searches for mentions, and the topics that a text can mention. The
//! host keeps the pages of the notebook and the format of a mention, so this crate knows neither.
use std::collections::BTreeSet;

use chrono::{DateTime, Utc};
use unicode_normalization::UnicodeNormalization;

use crate::matching;
use crate::skills;
use crate::store::Store;
use crate::topics::Tree;

/// Where a text is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Source {
    Log,
    Exercise,
    Topic,
}

/// A text of the user with its place.
#[derive(Clone, Debug)]
pub struct Noted {
    pub source: Source,
    pub id: String,
    /// The resource of a log, the place of an exercise, or the name of a topic.
    pub name: String,
    /// The day of a log or of the last try. A topic has none.
    pub date: Option<DateTime<Utc>>,
    pub text: String,
}

/// A topic as a preview shows it.
#[derive(Clone, Debug)]
pub struct TopicCard {
    pub id: String,
    pub name: String,
    /// The topics above it, from the subject down.
    pub path: Vec<String>,
    /// The names in other languages that the app knows.
    pub names: Vec<String>,
}

fn path(tree: &Tree, id: &str) -> Vec<String> {
    let mut path = Vec::new();
    let mut above = tree.parents(id).first();
    while let Some(parent) = above {
        path.push(tree.name(parent).to_string());
        above = tree.parents(parent).first();
    }
    path.reverse();
    path
}

fn other_names(id: &str) -> Vec<String> {
    let skill = skills::all().find(|skill| skill.id == id);
    skill.map(|skill| matching::names_of(skill.key).iter().map(|name| name.to_string()).collect()).unwrap_or_default()
}

fn card_of(tree: &Tree, id: &str) -> TopicCard {
    TopicCard { id: id.into(), name: tree.name(id).into(), path: path(tree, id), names: other_names(id) }
}

/// The topic behind an ID. A merged topic gives its target, and a deleted one gives nothing.
pub fn card(store: &Store, id: &str) -> Option<TopicCard> {
    let tree = Tree::new(store.topics());
    tree.stands_for(id).map(|id| card_of(&tree, id))
}

/// All IDs that mean a topic now: its own and the ones of the topics that were merged into it.
pub fn ids_of(store: &Store, id: &str) -> BTreeSet<String> {
    let tree = Tree::new(store.topics());
    let Some(topic) = tree.stands_for(id) else { return BTreeSet::new() };
    store.topics().keys().filter(|other| tree.stands_for(other) == Some(topic)).cloned().collect()
}

/// The topics with a text in one of their names. A name that starts with it comes
/// first, then the shorter one, then the name of the tree before the other names.
pub fn find(store: &Store, text: &str, limit: usize) -> Vec<TopicCard> {
    let fold = |text: &str| text.nfkc().collect::<String>().to_lowercase();
    let wanted = fold(text.trim());
    if wanted.is_empty() {
        return Vec::new();
    }
    let tree = Tree::new(store.topics());
    let rank = |id: &str| {
        let own = std::iter::once((false, tree.name(id).to_string()));
        let names = own.chain(other_names(id).into_iter().map(|name| (true, name))).map(|(is_other, name)| (is_other, fold(&name)));
        names.filter(|(_, name)| name.contains(&wanted)).map(|(is_other, name)| (!name.starts_with(&wanted), name.chars().count(), is_other)).min()
    };
    let is_open = |id: &&str| store.topics().get(*id).is_some_and(|topic| !topic.archived);
    let mut found: Vec<_> = tree.ids().filter(is_open).filter_map(|id| Some((rank(id)?, id))).collect();
    found.sort_unstable();
    found.into_iter().take(limit).map(|(_, id)| card_of(&tree, id)).collect()
}

/// The texts that `is_wanted` accepts: the notes of logs, of exercises, and of topics.
pub fn texts(store: &Store, is_wanted: impl Fn(&str) -> bool) -> Vec<Noted> {
    let tree = Tree::new(store.topics());
    let title = |id: Option<&String>| id.and_then(|id| store.resources().get(id)).map(|resource| resource.title.clone()).unwrap_or_default();
    let logs = store.logs().values().filter(|log| is_wanted(&log.note)).map(|log| Noted {
        source: Source::Log,
        id: log.id.clone(),
        name: title(log.resource_id.as_ref()),
        date: Some(log.date),
        text: log.note.clone(),
    });
    let exercises = store.exercises().values().filter(|exercise| is_wanted(&exercise.note)).filter_map(|exercise| {
        let date = store.attempts().values().filter(|attempt| attempt.exercise_id == exercise.id).map(|attempt| attempt.date).max();
        if date.is_none() && !exercise.is_card() {
            return None;
        }
        let place = &exercise.place;
        let section = place.section_id.as_ref().and_then(|id| store.sections().get(id)).map(|section| section.name.clone());
        let number = place.number.map(|number| number.to_string()).or_else(|| place.text.clone());
        let parts = [Some(title(place.resource_id.as_ref())), section, number].into_iter().flatten().filter(|part| !part.is_empty());
        let name = parts.collect::<Vec<_>>().join(", ");
        Some(Noted { source: Source::Exercise, id: exercise.id.clone(), name, date, text: exercise.note.clone() })
    });
    let notes = crate::notes::all(store).into_iter().filter(|(_, text)| is_wanted(text));
    let topics = notes.map(|(id, text)| Noted { source: Source::Topic, name: tree.name(&id).into(), id, date: None, text });
    logs.chain(exercises).chain(topics).collect()
}
