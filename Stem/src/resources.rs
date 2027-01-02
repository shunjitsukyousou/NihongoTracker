//! Books, courses, and other resources, with their sections in two levels.
use std::collections::{BTreeMap, BTreeSet, HashMap};

use chrono::Utc;
use serde_json::{json, Value};

use crate::error::{Error, Result};
use crate::exercises::{self, Tried};
use crate::input;
use crate::model::{date_text, new_id, Length, Log, Pages, Resource, Section};
use crate::store::{Change, Store};
use crate::topics::{self, Tree};
use crate::xp;
use crate::views::{
    LengthView, ResourceDetail, ResourceView, SectionName, SectionView, SkillSection, TopicResource, LENGTH_UNITS, RESOURCE_KINDS, RESOURCE_STATUSES, SECTION_STATUSES,
};

const NOT_STARTED: &str = SECTION_STATUSES[0];
const IN_PROGRESS: &str = SECTION_STATUSES[1];
const DONE: &str = SECTION_STATUSES[2];
const ACTIVE: &str = RESOURCE_STATUSES[1];
pub const FINISHED: &str = RESOURCE_STATUSES[3];
const DROPPED: &str = RESOURCE_STATUSES[4];

/// The resource of the logs from the quizzes of the host. The first such log makes it. Never change the
/// ID, because all computers must make the same one.
pub const QUIZZES_ID: &str = "57e100000000000000000001";

const MAX_TITLE: usize = 300;
const MAX_LINK: usize = 2000;
const MAX_AUTHORS: usize = 50;
/// Stops a mistake, such as a whole book in the table of contents.
const MAX_SECTIONS: usize = 1000;
const MAX_COUNT: i64 = 1_000_000;

fn not_found() -> Error {
    Error::new("stem.resourceNotFound", 404, "Resource not found")
}

fn section_not_found() -> Error {
    Error::new("stem.sectionNotFound", 404, "Section not found")
}

pub fn find<'a>(store: &'a Store, id: &str) -> Result<&'a Resource> {
    store.resources().get(id).filter(|resource| !resource.deleted).ok_or_else(not_found)
}

fn find_section<'a>(store: &'a Store, id: &str) -> Result<&'a Section> {
    store.sections().get(id).filter(|section| !section.deleted).ok_or_else(section_not_found)
}

/// Reads the resource of a goal. A deleted one gets no new goal.
pub fn read_for_goal(store: &Store, value: &Value) -> Result<Option<String>> {
    if value.is_null() { Ok(None) } else { find(store, value.as_str().unwrap_or_default()).map(|resource| Some(resource.id.clone())) }
}

/// Reads the resource of a log. A deleted resource is allowed, because another window can
/// have an older copy of the form, and an old log keeps its resource. The one of the quizzes does not
/// need to exist, because `quizzes_for` makes it.
pub fn read_for_log(store: &Store, value: &Value) -> Result<Option<String>> {
    if value.is_null() {
        return Ok(None);
    }
    let id = value.as_str().filter(|id| *id == QUIZZES_ID || store.resources().contains_key(*id));
    id.map(|id| Some(id.into())).ok_or_else(not_found)
}

/// The resource of the quizzes, when a log newly takes it and the user has none. A deleted one comes back.
/// It has no topics, because each log has the ones of its quizzes.
pub fn quizzes_for(store: &Store, log: &Log) -> Option<Resource> {
    let is = |log: &Log| log.resource_id.as_deref() == Some(QUIZZES_ID);
    if !is(log) || store.logs().get(&log.id).is_some_and(is) {
        return None;
    }
    match store.resources().get(QUIZZES_ID) {
        Some(resource) if !resource.deleted => None,
        Some(resource) => Some(Resource { deleted: false, updated_at: Utc::now(), ..resource.clone() }),
        None => Some(new_resource(QUIZZES_ID.into(), "quiz".into(), "Quizzes".into(), 3)),
    }
}

/// Checks that a section belongs to a resource.
pub fn check_section(store: &Store, id: &str, resource: Option<&str>) -> Result<()> {
    let section = store.sections().get(id).ok_or_else(section_not_found)?;
    if Some(section.resource_id.as_str()) != resource {
        return Err(Error::new("stem.sectionOfOtherResource", 400, "This section belongs to another resource"));
    }
    Ok(())
}

/// The visible sections of a resource in book order: each chapter, then its sections.
fn ordered<'a>(store: &'a Store, resource: &str) -> Vec<&'a Section> {
    let sections = store.sections().values().filter(|section| section.resource_id == resource && !section.deleted);
    let mut sections: Vec<&Section> = sections.collect();
    sections.sort_by_key(|section| (section.order, &section.id));
    let of = |parent: Option<&str>| {
        let found = sections.iter().copied().filter(move |section| parent_of(store, section) == parent);
        found.collect::<Vec<_>>()
    };
    of(None).into_iter().flat_map(|chapter| std::iter::once(chapter).chain(of(Some(&chapter.id)))).collect()
}

/// The sections without the chapters that have sections.
pub fn lowest<'a>(store: &'a Store, resource: &str) -> Vec<&'a Section> {
    let sections = ordered(store, resource);
    let parents: BTreeSet<&str> = sections.iter().filter_map(|section| parent_of(store, section)).collect();
    sections.into_iter().filter(|section| !parents.contains(section.id.as_str())).collect()
}

pub fn done_sections<'a>(store: &'a Store, resource: &str) -> Vec<&'a Section> {
    lowest(store, resource).into_iter().filter(|section| section.status == DONE).collect()
}

/// The number of done sections and of all sections. A chapter with sections does not count.
pub fn progress(store: &Store, resource: &str) -> (usize, usize) {
    (done_sections(store, resource).len(), lowest(store, resource).len())
}

/// The place of each section in the order of its book.
pub fn section_places(store: &Store) -> BTreeMap<&str, usize> {
    let visible = store.resources().values().filter(|resource| !resource.deleted);
    visible.flat_map(|resource| ordered(store, &resource.id).into_iter().enumerate().map(|(place, section)| (section.id.as_str(), place))).collect()
}

/// The visible chapter of a section. A section of a deleted chapter has the first level. Two
/// computers can move sections at the same time, so a chapter that is itself in a chapter is none.
pub fn parent_of<'a>(store: &Store, section: &'a Section) -> Option<&'a str> {
    let id = section.parent.as_deref()?;
    let chapter = store.sections().get(id).filter(|chapter| !chapter.deleted && chapter.resource_id == section.resource_id)?;
    let has_parent = chapter.parent.as_ref().and_then(|id| store.sections().get(id)).is_some_and(|parent| !parent.deleted);
    (!has_parent).then_some(id)
}

/// The topics that a log gets from its sections. A section also has the topics of its chapter.
pub fn section_topics<'a>(store: &'a Store, id: &str) -> Vec<&'a String> {
    let Some(section) = store.sections().get(id) else { return Vec::new() };
    let chapter = section.parent.as_ref().and_then(|id| store.sections().get(id));
    section.topics.iter().chain(chapter.into_iter().flat_map(|chapter| &chapter.topics)).collect()
}

/// The topics of the sections that the user did not finish yet in the active resources.
pub fn open_topics<'a>(store: &'a Store, tree: &Tree<'a>) -> BTreeSet<&'a str> {
    let active = store.resources().values().filter(|resource| !resource.deleted && resource.status == ACTIVE);
    let sections = active.flat_map(|resource| lowest(store, &resource.id)).filter(|section| section.status != DONE);
    sections.flat_map(|section| section_topics(store, &section.id)).flat_map(|id| tree.resolve(std::slice::from_ref(id))).collect()
}

/// The best section for each topic. A section of an active resource comes first, then one that is not
/// done, then the order of the book.
pub fn teaching<'a>(store: &'a Store, tree: &Tree<'a>) -> HashMap<&'a str, SkillSection> {
    let mut resources: Vec<&Resource> = store.resources().values().filter(|resource| !resource.deleted && resource.status != DROPPED).collect();
    resources.sort_by_key(|resource| (resource.status != ACTIVE, &resource.id));
    let mut sections: Vec<(&Resource, &Section)> =
        resources.into_iter().flat_map(|resource| lowest(store, &resource.id).into_iter().map(move |section| (resource, section))).collect();
    sections.sort_by_key(|(resource, section)| (resource.status != ACTIVE, section.status == DONE));
    let mut found = HashMap::new();
    for (resource, section) in sections {
        for topic in section_topics(store, &section.id).into_iter().flat_map(|id| tree.resolve(std::slice::from_ref(id))) {
            found.entry(topic).or_insert_with(|| SkillSection {
                resource_id: resource.id.clone(),
                resource_title: resource.title.clone(),
                section_id: section.id.clone(),
                section_name: section.name.clone(),
            });
        }
    }
    found
}

fn minutes<'a>(logs: impl Iterator<Item = &'a Log>) -> f64 {
    logs.filter_map(|log| log.minutes).sum()
}

/// The ranges of the topics that the section still has.
fn ranges(tree: &Tree, section: &Section) -> BTreeMap<String, Pages> {
    let topics = tree.ids_of_record(&section.topics);
    let ranges = section.ranges.iter().filter_map(|(topic, range)| Some((tree.stands_for(topic)?.to_string(), *range)));
    ranges.filter(|(topic, _)| topics.contains(topic)).collect()
}

/// A section with numbered exercises, for the ones that the user did not try yet.
pub struct Numbered<'a> {
    pub resource: &'a Resource,
    pub section: &'a Section,
    /// The topics of the section. Without any, the ones of its chapter.
    pub topics: Vec<&'a str>,
    ranges: BTreeMap<String, Pages>,
}

impl<'a> Numbered<'a> {
    /// The numbers of the exercises. Without a count, only the ranges say which numbers exist.
    pub fn numbers(&self) -> impl Iterator<Item = i64> + '_ {
        let count = self.section.exercise_count;
        let last = count.or_else(|| self.ranges.values().map(|range| range.to).max()).unwrap_or(0).min(exercises::MAX_NUMBER);
        (1..=last).filter(move |number| count.is_some() || self.ranges.values().any(|range| is_inside(range, *number)))
    }

    /// The topics of one exercise. A topic with a range has only the numbers in it. `topicsOfNumber` of
    /// the frontend has the same rule.
    pub fn topics_of(&self, number: i64) -> Vec<&'a str> {
        let has_number = |topic: &&str| self.ranges.get(*topic).is_none_or(|range| is_inside(range, number));
        let own: Vec<&str> = self.topics.iter().copied().filter(has_number).collect();
        if own.is_empty() { self.topics.clone() } else { own }
    }
}

fn is_inside(range: &Pages, number: i64) -> bool {
    (range.from..=range.to).contains(&number)
}

fn numbered_section<'a>(store: &'a Store, tree: &Tree<'a>, resource: &'a Resource, section: &'a Section) -> Numbered<'a> {
    let mut topics = tree.of_record(&section.topics);
    if topics.is_empty() {
        let chapter = parent_of(store, section).and_then(|id| store.sections().get(id));
        topics = chapter.map(|chapter| tree.of_record(&chapter.topics)).unwrap_or_default();
    }
    Numbered { resource, section, topics, ranges: ranges(tree, section) }
}

/// The sections of all resources that the user did not drop. The active resources come first, and then
/// the order of the book.
pub fn numbered<'a>(store: &'a Store, tree: &Tree<'a>) -> Vec<Numbered<'a>> {
    let mut resources: Vec<&Resource> = store.resources().values().filter(|resource| !resource.deleted && resource.status != DROPPED).collect();
    resources.sort_by_key(|resource| (resource.status != ACTIVE, &resource.id));
    let sections = resources.into_iter().flat_map(|resource| lowest(store, &resource.id).into_iter().map(move |section| (resource, section)));
    sections.map(|(resource, section)| numbered_section(store, tree, resource, section)).collect()
}

/// The topics of a number in a section, for a new exercise.
pub fn topics_of_number(store: &Store, id: &str, number: i64) -> Result<Vec<String>> {
    let section = find_section(store, id)?;
    let tree = Tree::new(store.topics());
    let numbered = numbered_section(store, &tree, find(store, &section.resource_id)?, section);
    Ok(numbered.topics_of(number).into_iter().map(String::from).collect())
}

fn section_view(store: &Store, tree: &Tree, tried: &[Tried], section: &Section) -> SectionView {
    let logs = store.logs().values().filter(|log| log.sections.contains(&section.id));
    let own: Vec<&Tried> =
        tried.iter().filter(|tried| tried.exercise.place.section_id.as_deref() == Some(&section.id)).collect();
    let highest = own.iter().filter_map(|tried| tried.exercise.place.number).max();
    SectionView {
        id: section.id.clone(),
        resource_id: section.resource_id.clone(),
        parent: parent_of(store, section).map(String::from),
        name: section.name.clone(),
        order: section.order,
        topics: tree.ids_of_record(&section.topics),
        pages: section.pages,
        exercise_count: section.exercise_count,
        ranges: ranges(tree, section),
        status: status_of(store, section).into(),
        minutes: minutes(logs),
        exercises: exercises::counts(own, section.exercise_count.or(highest), highest),
    }
}

fn resource_view(store: &Store, tree: &Tree, tried: &[Tried], resource: &Resource) -> ResourceView {
    let logs: Vec<&Log> = store.logs().values().filter(|log| log.resource_id.as_deref() == Some(&resource.id)).collect();
    let newest = logs.iter().max_by_key(|log| (log.date, log.created_at));
    let own: Vec<&Tried> =
        tried.iter().filter(|tried| tried.exercise.place.resource_id.as_deref() == Some(&resource.id)).collect();
    // The numbers of a resource without sections. A section has numbers of its own.
    let whole = own.iter().filter(|tried| tried.exercise.place.section_id.is_none());
    let highest = whole.filter_map(|tried| tried.exercise.place.number).max();
    let sections = ordered(store, &resource.id);
    let topics = resource.topics.iter().chain(sections.iter().flat_map(|section| &section.topics));
    ResourceView {
        xp_at_levels: xp::at_levels(store, &own),
        xp_multiplier: xp::of_level(resource.level),
        all_topics: tree.with_above(topics).into_iter().map(String::from).collect(),
        id: resource.id.clone(),
        kind: resource.kind.clone(),
        title: resource.title.clone(),
        authors: resource.authors.clone(),
        link: resource.link.clone(),
        image: resource.image.clone(),
        length: resource.length.as_ref().map(|length| LengthView { unit: length.unit.clone(), total: length.total }),
        language: resource.language.clone(),
        topics: tree.ids_of_record(&resource.topics),
        level: resource.level,
        status: resource.status.clone(),
        minutes: minutes(logs.iter().copied()),
        logs: logs.len(),
        exercises: exercises::counts(own, None, highest),
        last_log_at: newest.map(|log| date_text(&log.date)),
        // The log form selects these sections first.
        last_sections: newest.map(|log| log.sections.clone()),
        created_at: date_text(&resource.created_at),
        updated_at: date_text(&resource.updated_at),
    }
}

/// The resources, the one with the newest log or change first.
pub fn list(store: &Store) -> Vec<ResourceView> {
    let (tree, tried) = (Tree::new(store.topics()), exercises::tried(store));
    let visible = store.resources().values().filter(|resource| !resource.deleted);
    let mut views: Vec<ResourceView> = visible.map(|resource| resource_view(store, &tree, &tried, resource)).collect();
    let newest = |view: &ResourceView| view.last_log_at.clone().max(Some(view.created_at.clone()));
    views.sort_by_cached_key(|view| std::cmp::Reverse(newest(view)));
    views
}

pub fn read_one(store: &Store, id: &str) -> Result<ResourceDetail> {
    let (tree, tried) = (Tree::new(store.topics()), exercises::tried(store));
    let resource = resource_view(store, &tree, &tried, find(store, id)?);
    let sections = ordered(store, id).into_iter().map(|section| section_view(store, &tree, &tried, section));
    Ok(ResourceDetail { resource, sections: sections.collect() })
}

/// The resources that have a topic or a topic below it, in the order of `list`.
pub fn of_topic(store: &Store, topic: &str) -> Vec<TopicResource> {
    let tree = Tree::new(store.topics());
    let has = |topics: &[String]| tree.with_above(topics).contains(topic);
    let found = list(store).into_iter().filter(|resource| resource.all_topics.iter().any(|id| id == topic));
    let views = found.map(|resource| {
        let sections = ordered(store, &resource.id).into_iter().filter(|section| has(&section.topics));
        let sections = sections.map(|section| SectionName { id: section.id.clone(), name: section.name.clone() }).collect();
        TopicResource { whole: has(&resource.topics), sections, resource }
    });
    views.collect()
}

fn read_link(value: &Value, field: &str) -> Result<Option<String>> {
    let link = input::text(value, field, MAX_LINK)?;
    if link.as_ref().is_some_and(|link| !link.starts_with("https://") && !link.starts_with("http://")) {
        return Err(Error::new("stem.invalidLink", 400, "A link must start with https:// or http://"));
    }
    Ok(link)
}

fn read_length(value: &Value) -> Result<Option<Length>> {
    if value.is_null() {
        return Ok(None);
    }
    let unit = input::choice(&value["unit"], "length", &LENGTH_UNITS)?;
    let total = input::whole(&value["total"], "length", 1, MAX_COUNT)?.ok_or_else(|| Error::invalid("length"))?;
    Ok(Some(Length { unit, total }))
}

/// Reads the main part of a language code, as the host does.
fn read_language(value: &Value) -> Result<Option<String>> {
    if value.is_null() {
        return Ok(None);
    }
    let code = value.as_str().and_then(|text| text.trim().split(['-', '_']).next()).map(str::to_ascii_lowercase);
    let code = code.filter(|code| (2..=3).contains(&code.len()) && code.bytes().all(|byte| byte.is_ascii_lowercase()));
    code.map(Some).ok_or_else(|| Error::invalid("language"))
}

fn read_title(value: &Value) -> Result<String> {
    let title = input::text(value, "title", MAX_TITLE)?;
    title.ok_or_else(|| Error::new("stem.titleRequired", 400, "Enter a title for the resource"))
}

fn read_level(value: &Value) -> Result<i64> {
    input::rating(value, "stem.levelRequired", "Select the level of the resource, from 1 to 5")
}

fn change(store: &Store, resource: &mut Resource, body: &Value) -> Result<()> {
    if let Some(value) = body.get("kind") {
        resource.kind = input::choice(value, "kind", &RESOURCE_KINDS)?;
    }
    if let Some(value) = body.get("title") {
        resource.title = read_title(value)?;
    }
    if let Some(value) = body.get("authors") {
        let authors = input::texts(value, "authors")?;
        if authors.len() > MAX_AUTHORS || authors.iter().any(|author| author.chars().count() > MAX_TITLE) {
            return Err(Error::invalid("authors"));
        }
        resource.authors = authors;
    }
    if let Some(value) = body.get("link") {
        resource.link = read_link(value, "link")?;
    }
    if let Some(value) = body.get("image") {
        resource.image = read_link(value, "image")?;
    }
    if let Some(value) = body.get("length") {
        resource.length = read_length(value)?;
    }
    if let Some(value) = body.get("language") {
        resource.language = read_language(value)?;
    }
    if let Some(value) = body.get("topics") {
        resource.topics = topics::read(store, value)?;
    }
    if let Some(value) = body.get("level") {
        resource.level = read_level(value)?;
    }
    if let Some(value) = body.get("status") {
        let status = input::choice(value, "status", &RESOURCE_STATUSES)?;
        if status != resource.status {
            resource.finished_at = (status == FINISHED).then(Utc::now);
        }
        resource.status = status;
    }
    resource.updated_at = Utc::now();
    Ok(())
}

fn new_resource(id: String, kind: String, title: String, level: i64) -> Resource {
    let now = Utc::now();
    Resource {
        id,
        kind,
        title,
        authors: Vec::new(),
        link: None,
        image: None,
        length: None,
        language: None,
        topics: Vec::new(),
        level,
        status: ACTIVE.into(),
        finished_at: None,
        deleted: false,
        created_at: now,
        updated_at: now,
        other: Default::default(),
    }
}

pub fn create(store: &mut Store, body: &Value) -> Result<String> {
    let kind = input::choice(&body["kind"], "kind", &RESOURCE_KINDS)?;
    let mut resource = new_resource(new_id(), kind, read_title(&body["title"])?, read_level(&body["level"])?);
    change(store, &mut resource, body)?;
    // The user can add a book of the past, so this moment is not the one when it was finished.
    resource.finished_at = None;
    let id = resource.id.clone();
    store.apply(vec![Change::put(resource)])?;
    Ok(id)
}

pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<()> {
    let mut resource = find(store, id)?.clone();
    change(store, &mut resource, body)?;
    store.apply(vec![Change::put(resource)])
}

pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    let resource = Resource { deleted: true, updated_at: Utc::now(), ..find(store, id)?.clone() };
    store.apply(vec![Change::put(resource)])
}

/// The status of a chapter after a change of the sections in it.
fn chapter_status<'a>(current: &'a str, sections: &[&Section]) -> &'a str {
    if sections.is_empty() {
        current
    } else if sections.iter().all(|section| section.status == DONE) {
        DONE
    } else if current == DONE || sections.iter().any(|section| section.status != NOT_STARTED) {
        IN_PROGRESS
    } else {
        current
    }
}

/// The status that a section shows. The change of a section also saves its chapter, but two computers
/// can change different sections before a sync. So a chapter follows its sections again when one of
/// them changed after the last own change of the chapter. The answer comes only from the records, so
/// all computers show the same.
fn status_of<'a>(store: &Store, section: &'a Section) -> &'a str {
    let sections = store.sections().values().filter(|other| !other.deleted && parent_of(store, other) == Some(&section.id));
    let sections: Vec<&Section> = sections.collect();
    let is_newer = sections.iter().any(|other| other.status_at > section.status_at);
    if is_newer { chapter_status(&section.status, &sections) } else { &section.status }
}

/// How a chapter follows the sections in it. The last one is the strongest.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Follow {
    /// A section went. That can finish the chapter, but it does not start it again.
    Finish,
    /// A section came, or it has another status.
    Change,
    /// A section or the chapter went back, so nothing is left of the old status of the chapter.
    Back,
}

/// Saves sections together with the status of their chapters. A chapter follows its sections only
/// when one of them changes its status, comes, or goes, so the user can also set it by hand.
/// `logs` are the logs after the change, and `back` has the sections that lost a log.
fn save_sections(store: &Store, changed: Vec<Section>, logs: &[&Log], back: &BTreeSet<String>) -> Vec<Change> {
    let mut changed: BTreeMap<String, Section> = changed.into_iter().map(|section| (section.id.clone(), section)).collect();
    let mut chapters: BTreeMap<String, Follow> = BTreeMap::new();
    let mut add = |id: &str, follow: Follow| {
        let known = chapters.entry(id.into()).or_insert(follow);
        *known = follow.max(*known);
    };
    for section in changed.values() {
        let before = store.sections().get(&section.id);
        let old = before.and_then(|before| parent_of(store, before));
        let new = parent_of(store, section).filter(|_| !section.deleted);
        let is_other = before.is_none_or(|before| before.status != section.status);
        if let Some(id) = new.filter(|_| new != old || is_other) {
            let went_back = before.is_some() && is_other && section.status == NOT_STARTED;
            add(id, if went_back { Follow::Back } else { Follow::Change });
        }
        if let Some(id) = old.filter(|_| new != old) {
            add(id, Follow::Finish);
        }
        if back.contains(&section.id) {
            add(&section.id, Follow::Back);
        }
    }
    for (id, follow) in chapters {
        let Some(chapter) = changed.get(&id).or_else(|| store.sections().get(&id)) else { continue };
        let others = store.sections().values().filter(|section| !changed.contains_key(&section.id));
        let sections: Vec<&Section> = others
            .chain(changed.values())
            .filter(|section| !section.deleted && parent_of(store, section) == Some(&id))
            .collect();
        let current = match follow {
            Follow::Back if logs.iter().any(|log| log.sections.contains(&id)) => IN_PROGRESS,
            Follow::Back => NOT_STARTED,
            _ if changed.contains_key(&id) => &chapter.status,
            _ => status_of(store, chapter),
        };
        let status = chapter_status(current, &sections);
        if status != chapter.status && (follow != Follow::Finish || status == DONE) {
            // Its time stays, because only a change by the user or by its own log keeps it from its sections.
            let chapter = Section { status: status.into(), ..chapter.clone() };
            changed.insert(id, chapter);
        }
    }
    changed.into_values().map(Change::put).collect()
}

/// Saves one section that the user changed.
fn save_section(store: &Store, section: Section) -> Vec<Change> {
    save_sections(store, vec![section], &store.logs().values().collect::<Vec<_>>(), &BTreeSet::new())
}

/// The clock of another computer can be ahead, and the time of a status must not go back.
fn set_status(section: &Section, status: &str) -> Section {
    let status_at = section.status_at.into_iter().fold(Utc::now(), |now, last| now.max(last));
    Section { status: status.into(), status_at: Some(status_at), ..section.clone() }
}

fn with_status(store: &Store, section: &Section, status: &str) -> Option<Section> {
    (status != status_of(store, section)).then(|| set_status(section, status))
}

/// The sections that go back, because logs leave them. `gone` has these logs with the sections that
/// they leave, and `logs` has the logs after the change. A section that the user set to done stays.
fn leave(store: &Store, gone: &[(&Log, &String)], logs: &[&Log]) -> Vec<Section> {
    let ids: BTreeSet<&String> = gone.iter().map(|(_, id)| *id).collect();
    let time = |log: &Log| (log.date, log.created_at);
    let changed = ids.into_iter().filter_map(|id| {
        let section = find_section(store, id).ok()?;
        let has_log = logs.iter().any(|log| log.sections.contains(id));
        let finished = gone.iter().filter(|(log, of)| *of == id && log.done_sections.contains(id)).map(|(log, _)| time(log)).max();
        let is_finished_later =
            || logs.iter().any(|log| log.done_sections.contains(id) && finished.is_some_and(|finished| time(log) > finished));
        let current = status_of(store, section);
        let goes_back = if current == DONE { finished.is_some() && !is_finished_later() } else { !has_log };
        let status = if !goes_back { current } else if has_log { IN_PROGRESS } else { NOT_STARTED };
        with_status(store, section, status)
    });
    changed.collect()
}

/// The sections that a new or changed log changes. A new section of the log starts, and a section
/// that the log leaves goes back. With `done`, the user says for each section of the log whether it
/// is done. The log keeps the ones that it finished.
pub fn save_log(store: &Store, log: &mut Log, done: Option<&[String]>) -> Vec<Change> {
    let before = store.logs().get(&log.id);
    let had = |id: &String| before.is_some_and(|before| before.sections.contains(id));
    let mut changed = Vec::new();
    let mut finished = Vec::new();
    for id in &log.sections {
        let was_finished = before.is_some_and(|before| before.done_sections.contains(id));
        let Ok(section) = find_section(store, id) else { continue };
        let current = status_of(store, section);
        let status = match done {
            Some(done) if done.contains(id) => DONE,
            Some(_) => IN_PROGRESS,
            None if current == NOT_STARTED && !had(id) => IN_PROGRESS,
            None => current,
        };
        if status == DONE && (was_finished || current != DONE) {
            finished.push(id.clone());
        }
        changed.extend(with_status(store, section, status));
    }
    log.done_sections = finished;

    let log = &*log;
    let logs: Vec<&Log> = store.logs().values().filter(|other| other.id != log.id).chain([log]).collect();
    let left = before.into_iter().flat_map(|before| before.sections.iter().map(move |id| (before, id)));
    let left: Vec<(&Log, &String)> = left.filter(|(_, id)| !log.sections.contains(id)).collect();
    let back = leave(store, &left, &logs);
    let ids = back.iter().map(|section| section.id.clone()).collect();
    changed.extend(back);
    save_sections(store, changed, &logs, &ids)
}

/// The sections that go back after logs are deleted.
pub fn delete_logs(store: &Store, gone: &[Log]) -> Vec<Change> {
    let logs: Vec<&Log> = store.logs().values().filter(|log| gone.iter().all(|other| other.id != log.id)).collect();
    let left: Vec<(&Log, &String)> = gone.iter().flat_map(|log| log.sections.iter().map(move |id| (log, id))).collect();
    let back = leave(store, &left, &logs);
    let ids = back.iter().map(|section| section.id.clone()).collect();
    save_sections(store, back, &logs, &ids)
}

/// The sections of a log that are done after the log goes back to an older version. A section that
/// another log finished stays done.
pub fn done_with(store: &Store, old: &Log) -> Vec<String> {
    let now = store.logs().get(&old.id);
    let is_done = |id: &&String| {
        let by_this = now.is_some_and(|now| now.done_sections.contains(id));
        let is_done = find_section(store, id).is_ok_and(|section| status_of(store, section) == DONE);
        old.done_sections.contains(id) || (is_done && !by_this)
    };
    old.sections.iter().filter(is_done).cloned().collect()
}

/// The sections that change when deleted logs come back. A section that one of them finished is done
/// again, and one that is not started is in progress.
pub fn restore_logs(store: &Store, back: &[Log]) -> Vec<Change> {
    let ids: BTreeSet<&String> = back.iter().flat_map(|log| &log.sections).collect();
    let changed = ids.into_iter().filter_map(|id| {
        let section = find_section(store, id).ok()?;
        let current = status_of(store, section);
        let status = if back.iter().any(|log| log.done_sections.contains(id)) {
            DONE
        } else if current == NOT_STARTED {
            IN_PROGRESS
        } else {
            current
        };
        with_status(store, section, status)
    });
    let logs: Vec<&Log> = store.logs().values().chain(back).collect();
    save_sections(store, changed.collect(), &logs, &BTreeSet::new())
}

fn read_section_name(value: &Value) -> Result<String> {
    let name = input::text(value, "name", MAX_TITLE)?;
    name.ok_or_else(|| Error::new("stem.sectionNameRequired", 400, "Enter a name for the section"))
}

fn new_section(resource: &str, name: String, parent: Option<String>, order: i64) -> Section {
    Section {
        id: new_id(),
        resource_id: resource.into(),
        parent,
        name,
        order,
        topics: Vec::new(),
        pages: None,
        exercise_count: None,
        ranges: BTreeMap::new(),
        status: NOT_STARTED.into(),
        status_at: None,
        deleted: false,
        other: Default::default(),
    }
}

/// Reads the chapter of a section. Only two levels exist.
fn read_parent(store: &Store, section: &Section, value: &Value) -> Result<Option<String>> {
    if value.is_null() {
        return Ok(None);
    }
    let parent = find_section(store, value.as_str().unwrap_or_default())?;
    check_section(store, &parent.id, Some(&section.resource_id))?;
    let mut visible = store.sections().values().filter(|other| !other.deleted);
    let has_children = visible.any(|other| parent_of(store, other) == Some(&section.id));
    if parent.id == section.id || parent_of(store, parent).is_some() || has_children {
        return Err(Error::new("stem.sectionTooDeep", 400, "Sections have two levels: chapter and section"));
    }
    Ok(Some(parent.id.clone()))
}

/// Reads the first and the last exercise of topics of the section.
fn read_ranges(store: &Store, section: &Section, value: &Value) -> Result<BTreeMap<String, Pages>> {
    let invalid = || Error::invalid("ranges");
    let ranges: BTreeMap<String, Pages> = serde_json::from_value(value.clone()).map_err(|_| invalid())?;
    let is_valid = |range: &Pages| 1 <= range.from && range.from <= range.to && range.to <= exercises::MAX_NUMBER;
    let topics = Tree::new(store.topics()).ids_of_record(&section.topics);
    let valid = ranges.iter().all(|(topic, range)| topics.contains(topic) && is_valid(range));
    valid.then_some(ranges).ok_or_else(invalid)
}

/// Sets the topics of many sections of a resource.
pub fn set_topics(store: &mut Store, resource: &str, topics: &BTreeMap<String, Vec<String>>) -> Result<()> {
    find(store, resource)?;
    let changes = topics.iter().map(|(id, topics)| {
        check_section(store, id, Some(resource))?;
        Ok(Change::put(Section { topics: topics.clone(), ..find_section(store, id)?.clone() }))
    });
    let changes = changes.collect::<Result<Vec<Change>>>()?;
    store.apply(changes)
}

fn change_section(store: &Store, section: &mut Section, body: &Value) -> Result<()> {
    if let Some(value) = body.get("name") {
        section.name = read_section_name(value)?;
    }
    if let Some(value) = body.get("parent") {
        section.parent = read_parent(store, section, value)?;
    }
    if let Some(value) = body.get("topics") {
        section.topics = topics::read(store, value)?;
    }
    if let Some(value) = body.get("pages") {
        section.pages = input::pages(value)?;
    }
    if let Some(value) = body.get("exerciseCount") {
        section.exercise_count = input::whole(value, "exerciseCount", 0, exercises::MAX_NUMBER)?;
    }
    if let Some(value) = body.get("ranges") {
        section.ranges = read_ranges(store, section, value)?;
    }
    if let Some(value) = body.get("status") {
        let status = input::choice(value, "status", &SECTION_STATUSES)?;
        // The form of a section sends its status also without a change.
        if status != status_of(store, section) {
            *section = set_status(section, &status);
        }
    }
    Ok(())
}

/// The order of a new section at the end, when `count` more sections fit.
fn next_order(store: &Store, resource: &str, count: usize) -> Result<i64> {
    let sections = ordered(store, resource);
    if sections.len() + count > MAX_SECTIONS {
        let message = "This resource has too many sections";
        return Err(Error::new("stem.tooManySections", 400, message).params(json!({ "max": MAX_SECTIONS })));
    }
    Ok(sections.iter().map(|section| section.order).max().map_or(1, |last| last.saturating_add(1)))
}

pub fn add_section(store: &mut Store, resource: &str, body: &Value) -> Result<String> {
    find(store, resource)?;
    let order = next_order(store, resource, 1)?;
    let mut section = new_section(resource, read_section_name(&body["name"])?, None, order);
    section.status_at = Some(Utc::now());
    change_section(store, &mut section, body)?;
    let id = section.id.clone();
    store.apply(save_section(store, section))?;
    Ok(id)
}

/// Adds the lines of a table of contents. An indented line is a section of the chapter above it.
pub fn add_sections(store: &mut Store, resource: &str, body: &Value) -> Result<usize> {
    find(store, resource)?;
    let text = body["text"].as_str().unwrap_or_default();
    let lines: Vec<&str> = text.lines().filter(|line| !line.trim().is_empty()).collect();
    if lines.is_empty() {
        return Err(Error::new("stem.sectionNameRequired", 400, "Enter a name for the section"));
    }
    let indent = |line: &str| line.chars().take_while(|char| char.is_whitespace()).count();
    let first_level = lines.iter().map(|line| indent(line)).min().unwrap_or(0);
    let first_order = next_order(store, resource, lines.len())?;
    let mut chapter: Option<String> = None;
    let mut changes = Vec::new();
    for (order, line) in (first_order..).zip(lines) {
        let name = read_section_name(&json!(line))?;
        let parent = chapter.clone().filter(|_| indent(line) > first_level);
        let section = new_section(resource, name, parent.clone(), order);
        if parent.is_none() {
            chapter = Some(section.id.clone());
        }
        changes.push(Change::put(section));
    }
    let count = changes.len();
    store.apply(changes)?;
    Ok(count)
}

/// Changes a section and returns its resource.
pub fn update_section(store: &mut Store, id: &str, body: &Value) -> Result<String> {
    let mut section = find_section(store, id)?.clone();
    change_section(store, &mut section, body)?;
    let resource = section.resource_id.clone();
    store.apply(save_section(store, section))?;
    Ok(resource)
}

pub fn delete_section(store: &mut Store, id: &str) -> Result<String> {
    let section = Section { deleted: true, ..find_section(store, id)?.clone() };
    let resource = section.resource_id.clone();
    store.apply(save_section(store, section))?;
    Ok(resource)
}

/// Puts the sections of a resource in the order of the list. The list must name all of them.
pub fn order_sections(store: &mut Store, resource: &str, body: &Value) -> Result<()> {
    find(store, resource)?;
    let ids = input::texts(&body["sections"], "sections")?;
    let known: BTreeSet<&str> = ordered(store, resource).into_iter().map(|section| section.id.as_str()).collect();
    if ids.iter().map(String::as_str).collect::<BTreeSet<_>>() != known {
        let message = "The sections changed in the meantime. Load the resource again.";
        return Err(Error::new("stem.sectionsChanged", 409, message));
    }
    let moved = (1..).zip(&ids).filter(|(order, id)| store.sections()[*id].order != *order);
    let changes: Vec<Change> = moved
        .map(|(order, id)| Change::put(Section { order, ..store.sections()[id].clone() }))
        .collect();
    store.apply(changes)
}
