//! The topic tree: subjects, fields, and topics. A topic can have more than one parent, so the tree
//! is a graph without loops.
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};

use serde_json::{json, Value};
use unicode_normalization::UnicodeNormalization;

use crate::error::{Error, Result};
use crate::input;
use crate::model::{new_id, Topic};
use crate::times::{self, MadeAt};
use crate::store::{Change, Store};
use crate::views::{TopicDetail, TopicView, TriedCounts};
use crate::{exercises, logs, resources};

type Topics = BTreeMap<String, Topic>;

const MAX_LEVEL: usize = 3;
const MAX_NAME: usize = 120;

/// Whether a topic is deleted. Two computers can merge two topics into each other at the same time.
/// Then the one with the lowest ID stays.
fn is_gone(all: &Topics, topic: &Topic) -> bool {
    let mut path = vec![topic];
    while let Some(last) = path.last().filter(|last| last.deleted) {
        let Some(next) = last.merged_into.as_ref().and_then(|id| all.get(id)) else { return true };
        if next.id == topic.id {
            return path.iter().any(|other| other.id < topic.id);
        }
        if path.iter().any(|other| other.id == next.id) {
            return true;
        }
        path.push(next);
    }
    topic.deleted
}

/// The visible topics with their real parents. Two computers can change the tree at the same time,
/// so the records can name deleted parents or make a loop. The tree reads such records in the same
/// way on all computers, and it changes no record.
pub struct Tree<'a> {
    all: &'a Topics,
    parents: BTreeMap<&'a str, Vec<&'a str>>,
    /// The number of links that would close a loop. The tree leaves them out.
    loops: usize,
}

impl<'a> Tree<'a> {
    pub fn new(all: &'a Topics) -> Self {
        let mut tree = Self { all, parents: BTreeMap::new(), loops: 0 };
        for topic in all.values().filter(|topic| !is_gone(all, topic)) {
            let mut parents = tree.resolve(&topic.parents);
            parents.retain(|parent| *parent != topic.id);
            tree.parents.insert(&topic.id, parents);
        }
        tree.break_loops();
        // A parent that is already above another parent adds nothing.
        let direct: Vec<(&str, Vec<&str>)> =
            tree.parents.iter().map(|(id, parents)| (*id, tree.without_ancestors(parents))).collect();
        tree.parents = direct.into_iter().collect();
        tree
    }

    /// Follows the parents from each topic in the order of the IDs, and removes each link that comes
    /// back to a topic of the same path.
    fn break_loops(&mut self) {
        fn visit<'a>(tree: &mut Tree<'a>, id: &'a str, path: &mut Vec<&'a str>, done: &mut HashSet<&'a str>) {
            if done.contains(id) {
                return;
            }
            path.push(id);
            let parents = tree.parents.get(id).cloned().unwrap_or_default();
            let (closing, open): (Vec<&str>, Vec<&str>) = parents.into_iter().partition(|parent| path.contains(parent));
            tree.loops += closing.len();
            for parent in &open {
                visit(tree, parent, path, done);
            }
            tree.parents.insert(id, open);
            path.pop();
            done.insert(id);
        }
        let ids: Vec<&str> = self.parents.keys().copied().collect();
        let mut done = HashSet::new();
        for id in ids {
            visit(self, id, &mut Vec::new(), &mut done);
        }
    }

    pub fn has(&self, id: &str) -> bool {
        self.parents.contains_key(id)
    }

    pub fn parents(&self, id: &str) -> &[&'a str] {
        self.parents.get(id).map_or(&[], Vec::as_slice)
    }

    /// Replaces deleted topics with the topics that stand for them, without doubles.
    pub fn resolve(&self, ids: &[String]) -> Vec<&'a str> {
        fn visit<'a>(all: &'a Topics, id: &str, seen: &mut HashSet<String>, found: &mut Vec<&'a str>) {
            if !seen.insert(id.into()) {
                return;
            }
            let Some(topic) = all.get(id) else { return };
            if !is_gone(all, topic) {
                found.push(&topic.id);
            } else if let Some(target) = &topic.merged_into {
                visit(all, target, seen, found);
            } else {
                topic.parents.iter().for_each(|parent| visit(all, parent, seen, found));
            }
        }
        let (mut seen, mut found) = (HashSet::new(), Vec::new());
        ids.iter().for_each(|id| visit(self.all, id, &mut seen, &mut found));
        found
    }

    /// `of_record`, as texts for an answer.
    pub fn ids_of_record(&self, ids: &[String]) -> Vec<String> {
        self.of_record(ids).into_iter().map(String::from).collect()
    }

    /// The topics of a record, for the client. When a deleted topic became its parent, the record
    /// does not show the parent beside a topic below it.
    pub fn of_record(&self, ids: &[String]) -> Vec<&'a str> {
        let found = self.resolve(ids);
        let named = |id: &str| ids.iter().any(|named| named == id);
        let below: HashSet<&str> = found.iter().flat_map(|id| self.above(id)).collect();
        found.into_iter().filter(|id| named(id) || !below.contains(id)).collect()
    }

    fn without_ancestors(&self, ids: &[&'a str]) -> Vec<&'a str> {
        let above: HashSet<&str> = ids.iter().flat_map(|id| self.above(id)).collect();
        ids.iter().copied().filter(|id| !above.contains(id)).collect()
    }

    /// The topics of a record that have no other topic of the record below them.
    pub fn lowest(&self, ids: &[String]) -> Vec<&'a str> {
        self.without_ancestors(&self.resolve(ids))
    }

    /// Whether a topic is the other one, or below it.
    pub fn is_in(&self, id: &str, other: &str) -> bool {
        id == other || self.above(id).contains(other)
    }

    /// All topics above a topic, without the topic.
    fn above(&self, id: &str) -> BTreeSet<&'a str> {
        let mut found = BTreeSet::new();
        let mut open: Vec<&str> = self.parents(id).to_vec();
        while let Some(id) = open.pop() {
            if found.insert(id) {
                open.extend(self.parents(id));
            }
        }
        found
    }

    /// The topics of records with all topics above them. Statistics and filters use this set.
    pub fn with_above<'b>(&self, ids: impl IntoIterator<Item = &'b String>) -> BTreeSet<&'a str> {
        let ids: Vec<String> = ids.into_iter().cloned().collect();
        let own = self.resolve(&ids);
        own.iter().flat_map(|id| self.above(id)).chain(own.iter().copied()).collect()
    }

    pub fn subjects(&self, ids: &[String]) -> BTreeSet<&'a str> {
        self.only_subjects(&self.with_above(ids))
    }

    pub fn only_subjects(&self, topics: &BTreeSet<&'a str>) -> BTreeSet<&'a str> {
        topics.iter().copied().filter(|id| self.parents(id).is_empty()).collect()
    }

    /// 1 for a subject, 2 for a field, 3 for a topic. With parents of different levels, the longest
    /// path counts.
    fn level(&self, id: &str) -> usize {
        1 + self.parents(id).iter().map(|parent| self.level(parent)).max().unwrap_or(0)
    }

    /// The pairs of siblings that have the same name.
    fn same_names(&self) -> HashSet<(&'a str, &'a str)> {
        let mut names: HashMap<(&str, String), Vec<&'a str>> = HashMap::new();
        for (id, parents) in &self.parents {
            let name = normalize(&self.all[*id].name);
            let parents = if parents.is_empty() { &vec![""] } else { parents };
            for parent in parents {
                names.entry((*parent, name.clone())).or_default().push(*id);
            }
        }
        let twins = names.into_values().filter(|ids| ids.len() > 1);
        twins.flat_map(|ids| ids[1..].iter().map(|id| (ids[0], *id)).collect::<Vec<_>>()).collect()
    }
}

/// Compares names without differences of case, width, or spaces.
pub fn normalize(name: &str) -> String {
    let text: String = name.nfkc().collect::<String>().to_lowercase();
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn not_found() -> Error {
    Error::new("stem.topicNotFound", 404, "Topic not found")
}

fn find<'a>(store: &'a Store, id: &str) -> Result<&'a Topic> {
    store.topics().get(id).filter(|topic| !is_gone(store.topics(), topic)).ok_or_else(not_found)
}

/// Reads the topics of a request. A deleted topic becomes the topics that stand for it, because a
/// phone can send a log that it saved before the deletion.
pub fn read(store: &Store, value: &Value) -> Result<Vec<String>> {
    let ids = input::texts(value, "topics")?;
    if ids.iter().any(|id| !store.topics().contains_key(id)) {
        return Err(not_found());
    }
    Ok(Tree::new(store.topics()).ids_of_record(&ids))
}

/// The numbers of the topics.
struct Numbers<'a> {
    logs: HashMap<&'a str, (f64, usize)>,
    exercises: HashMap<&'a str, TriedCounts>,
}

impl<'a> Numbers<'a> {
    fn new(store: &'a Store, tree: &Tree<'a>) -> Self {
        let tried = exercises::tried(store);
        Self { logs: logs::by_topic(store, tree, &tried), exercises: exercises::by_topic(tree, &tried) }
    }
}

fn view(tree: &Tree, numbers: &Numbers, topic: &Topic) -> TopicView {
    let (minutes, logs) = numbers.logs.get(topic.id.as_str()).copied().unwrap_or_default();
    TopicView {
        minutes,
        logs,
        exercises: numbers.exercises.get(topic.id.as_str()).copied().unwrap_or_default(),
        id: topic.id.clone(),
        name: topic.name.clone(),
        parents: tree.parents(&topic.id).iter().copied().map(String::from).collect(),
        color: topic.color.clone(),
        order: topic.order,
        archived: topic.archived,
        level: tree.level(&topic.id),
    }
}

/// All topics: subjects first, then fields, then topics.
pub fn list(store: &Store) -> Vec<TopicView> {
    let tree = Tree::new(store.topics());
    let mut topics: Vec<&Topic> = store.topics().values().filter(|topic| tree.has(&topic.id)).collect();
    topics.sort_by_cached_key(|topic| (tree.level(&topic.id), topic.order, topic.name.clone(), topic.id.clone()));
    let numbers = Numbers::new(store, &tree);
    topics.into_iter().map(|topic| view(&tree, &numbers, topic)).collect()
}

pub fn read_one(store: &Store, id: &str) -> Result<TopicView> {
    let tree = Tree::new(store.topics());
    Ok(view(&tree, &Numbers::new(store, &tree), find(store, id)?))
}

pub fn detail(store: &Store, id: &str) -> Result<TopicDetail> {
    Ok(TopicDetail { topic: read_one(store, id)?, resources: resources::of_topic(store, id) })
}

/// Puts siblings in the order of the list: all subjects, or all topics below one parent. A topic
/// with two parents has one order, so it can also move below its other parent.
pub fn reorder(store: &mut Store, body: &Value) -> Result<()> {
    let ids = input::texts(&body["topics"], "topics")?;
    let named: BTreeSet<&str> = ids.iter().map(String::as_str).collect();
    let tree = Tree::new(store.topics());
    let siblings = |parent: Option<&str>| -> BTreeSet<&str> {
        let below = |parents: &[&str]| parent.map_or(parents.is_empty(), |id| parents.contains(&id));
        tree.parents.iter().filter(|(_, parents)| below(parents)).map(|(id, _)| *id).collect()
    };
    let first = ids.first().map(String::as_str).unwrap_or_default();
    let parents = tree.parents(first);
    let complete =
        if parents.is_empty() { siblings(None) == named } else { parents.iter().any(|id| siblings(Some(id)) == named) };
    if !complete {
        let message = "The topics changed in the meantime. Load them again.";
        return Err(Error::new("stem.topicsChanged", 409, message));
    }
    let moved = (1..).zip(&ids).filter(|(order, id)| store.topics()[*id].order != *order);
    let changes = moved.map(|(order, id)| Change::put(Topic { order, ..store.topics()[id].clone() })).collect();
    store.apply(changes)
}

/// Saves a topic when the tree stays valid. Problems that existed before do not stop the change,
/// because two computers can make them, and the user must be able to repair the tree.
fn save(store: &mut Store, topic: Topic) -> Result<()> {
    let mut topics = store.topics().clone();
    topics.insert(topic.id.clone(), topic.clone());
    let (before, after) = (Tree::new(store.topics()), Tree::new(&topics));
    if after.loops > before.loops {
        return Err(Error::new("stem.topicLoop", 400, "A topic cannot be below itself"));
    }
    let too_deep = |tree: &Tree, id: &str| tree.has(id) && tree.level(id) > MAX_LEVEL;
    if after.parents.keys().any(|id| too_deep(&after, id) && !too_deep(&before, id)) {
        let message = "The tree has three levels: subject, field, and topic";
        return Err(Error::new("stem.topicTooDeep", 400, message));
    }
    let known = before.same_names();
    if let Some((id, _)) = after.same_names().into_iter().find(|pair| !known.contains(pair)) {
        let name = &topics[id].name;
        let message = format!("Two topics at the same place would have the name {name}");
        return Err(Error::new("stem.topicExists", 409, message).params(json!({ "name": name })));
    }
    store.apply(vec![Change::put(topic)])
}

fn read_name(value: &Value) -> Result<String> {
    let name = input::text(value, "name", MAX_NAME)?;
    name.ok_or_else(|| Error::new("stem.topicNameRequired", 400, "Enter a name for the topic"))
}

fn read_color(value: &Value) -> Result<Option<String>> {
    let color = input::text(value, "color", 7)?;
    let valid = |text: &String| {
        text.len() == 7 && text.starts_with('#') && text[1..].bytes().all(|byte| byte.is_ascii_hexdigit())
    };
    if color.as_ref().is_some_and(|color| !valid(color)) {
        return Err(Error::invalid("color"));
    }
    Ok(color)
}

/// Sets the fields of a request in a topic.
fn change(store: &Store, topic: &mut Topic, body: &Value) -> Result<()> {
    if let Some(value) = body.get("name") {
        topic.name = read_name(value)?;
    }
    if let Some(value) = body.get("parents") {
        topic.parents = read(store, value)?;
    }
    if let Some(value) = body.get("color") {
        topic.color = read_color(value)?;
    }
    if let Some(value) = body.get("order") {
        topic.order = input::whole(value, "order", i64::from(i32::MIN), i64::from(i32::MAX))?.unwrap_or(0);
    }
    if let Some(value) = body.get("archived") {
        topic.archived = input::flag(value, "archived")?;
    }
    Ok(())
}

/// The topic that stands for an ID: the topic itself, or the one that it was merged into.
pub fn current(store: &Store, id: &str) -> Result<String> {
    let found = Tree::new(store.topics()).resolve(&[id.into()]);
    found.first().map(|id| id.to_string()).ok_or_else(not_found)
}

/// A topic at the same place with the same name.
fn twin(store: &Store, topic: &Topic) -> Option<String> {
    let tree = Tree::new(store.topics());
    let name = normalize(&topic.name);
    let is_beside = |id: &str| {
        let parents = tree.parents(id);
        if topic.parents.is_empty() { parents.is_empty() } else { parents.iter().any(|id| topic.parents.iter().any(|own| own == id)) }
    };
    let found = tree.parents.keys().find(|id| is_beside(id) && normalize(&store.topics()[**id].name) == name);
    found.map(|id| id.to_string())
}

/// Adds a topic at the end of its siblings, and returns its ID. The same ID again gives the same topic.
/// A phone gives its own ID. When the computer got the same topic in the meantime, the new one joins
/// it, so the logs that wait on the phone find it.
pub fn create(store: &mut Store, body: &Value) -> Result<String> {
    let own_id = input::new_id(&body["_id"])?;
    if let Some(id) = own_id.as_ref().filter(|id| store.topics().contains_key(*id)) {
        return Ok(id.clone());
    }
    let has_own_id = own_id.is_some();
    let mut topic = Topic {
        id: own_id.unwrap_or_else(new_id),
        name: read_name(&body["name"])?,
        parents: Vec::new(),
        color: None,
        order: 0,
        archived: false,
        deleted: false,
        merged_into: None,
        field_times: Default::default(),
        other: Default::default(),
    };
    change(store, &mut topic, body)?;
    if body["order"].is_null() {
        let tree = Tree::new(store.topics());
        let sibling = |id: &&&str| {
            let parents = tree.parents(id);
            if topic.parents.is_empty() { parents.is_empty() } else { parents.iter().any(|id| topic.parents.iter().any(|own| own == id)) }
        };
        let last = tree.parents.keys().filter(sibling).map(|id| store.topics()[*id].order).max();
        topic.order = last.map_or(1, |last| last.saturating_add(1));
    }
    if let Some(twin) = twin(store, &topic).filter(|_| has_own_id) {
        topic.deleted = true;
        topic.merged_into = Some(twin);
    }
    let id = topic.id.clone();
    save(store, topic)?;
    Ok(id)
}

/// Changes a topic and returns its ID. A change of a topic that joined another one changes that one.
pub fn update(store: &mut Store, id: &str, body: &Value, made: MadeAt) -> Result<String> {
    let is_merged = store.topics().get(id).is_some_and(|topic| topic.merged_into.is_some());
    let id = if is_merged { current(store, id)? } else { id.into() };
    let before = find(store, &id)?.clone();
    let mut field_times = before.field_times.clone();
    let body = times::newer(&field_times, body, made, |field| field);
    let mut topic = before.clone();
    change(store, &mut topic, &body)?;
    times::mark(&mut field_times, &before, &topic, &body, made, |field| field);
    topic.field_times = field_times;
    save(store, topic)?;
    Ok(id)
}

/// Deletes a topic. Its children and its records go to its parents, because `Tree` reads a deleted
/// topic as its parents. No other record changes, so a sync cannot undo a change of another computer.
pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    let mut topic = find(store, id)?.clone();
    let tree = Tree::new(store.topics());
    let only_parent = |parents: &Vec<&str>| parents.as_slice() == [id];
    if tree.parents(id).is_empty() && tree.parents.values().any(only_parent) {
        let message = "This subject has fields. Move or delete them first.";
        return Err(Error::new("stem.subjectHasFields", 409, message));
    }
    topic.deleted = true;
    topic.merged_into = None;
    save(store, topic)
}

/// Joins a topic with another one, which gets its children and its records.
pub fn merge(store: &mut Store, id: &str, body: &Value) -> Result<String> {
    let mut topic = find(store, id)?.clone();
    let target = find(store, body["into"].as_str().unwrap_or_default())?.id.clone();
    if target == id || Tree::new(store.topics()).above(&target).contains(id) {
        return Err(Error::new("stem.topicLoop", 400, "A topic cannot join itself or a topic below it"));
    }
    topic.deleted = true;
    topic.merged_into = Some(target.clone());
    save(store, topic)?;
    Ok(target)
}
