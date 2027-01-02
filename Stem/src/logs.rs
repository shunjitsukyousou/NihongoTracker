//! Study logs. A log needs time or exercises. Its exercises are records of their own.
use std::collections::{BTreeSet, HashMap};

use chrono::{DateTime, Utc};
use serde_json::Value;

use crate::error::{Error, Result};
use crate::exercises::{self, Rows, RowsOf, Tried};
use crate::input;
use crate::model::{date_text, id_of, new_id, Attempt, DeletedLog, Log};
use crate::resources;
use crate::store::{Change, Kind, Store, Trash};
use crate::topics::{self, Tree};
use crate::views::{DeletedLogView, LogPage, LogResource, LogView};

/// One day, as for the time of an exercise.
const MAX_MINUTES: f64 = 24.0 * 60.0;
const MAX_AMOUNT: i64 = 100_000;

fn find<'a>(store: &'a Store, id: &str) -> Result<&'a Log> {
    store.logs().get(id).ok_or_else(|| Error::new("stem.logNotFound", 404, "Log not found"))
}

/// All topics that a log counts for: its own topics, the ones of its sections, its resource, and
/// its exercises, and all topics above them.
fn all_topics<'a>(store: &Store, tree: &Tree<'a>, log: &Log, exercises: &[&String]) -> BTreeSet<&'a str> {
    let resource = log.resource_id.as_ref().and_then(|id| store.resources().get(id));
    let sections = log.sections.iter().flat_map(|id| resources::section_topics(store, id));
    let inherited = resource.into_iter().flat_map(|resource| &resource.topics).chain(sections);
    tree.with_above(log.topics.iter().chain(inherited).chain(exercises.iter().copied()))
}

/// The topics of the exercises of each log.
fn exercise_topics<'a>(tried: &[Tried<'a>]) -> HashMap<&'a str, Vec<&'a String>> {
    let mut found: HashMap<&str, Vec<&String>> = HashMap::new();
    for tried in tried {
        for log in tried.attempts.iter().filter_map(|attempt| attempt.log_id.as_deref()) {
            found.entry(log).or_default().extend(&tried.exercise.topics);
        }
    }
    found
}

/// All logs with the topics that they count for.
pub fn with_topics<'a>(store: &'a Store, tree: &Tree<'a>, tried: &[Tried<'a>]) -> Vec<(&'a Log, BTreeSet<&'a str>)> {
    let topics = exercise_topics(tried);
    let of = |log: &Log| all_topics(store, tree, log, topics.get(log.id.as_str()).map_or(&[], Vec::as_slice));
    store.logs().values().map(|log| (log, of(log))).collect()
}

/// The minutes and the number of logs of each topic, with the logs of the topics below it.
pub fn by_topic<'a>(store: &'a Store, tree: &Tree<'a>, tried: &[Tried<'a>]) -> HashMap<&'a str, (f64, usize)> {
    let mut found: HashMap<&str, (f64, usize)> = HashMap::new();
    for (log, topics) in with_topics(store, tree, tried) {
        for topic in topics {
            let numbers = found.entry(topic).or_default();
            numbers.0 += log.minutes.unwrap_or(0.0);
            numbers.1 += 1;
        }
    }
    found
}

/// Whether a log has each word of a search in its note, resource, sections, or topics.
fn has_words(store: &Store, log: &Log, topics: &BTreeSet<&str>, words: &[String]) -> bool {
    let resource = log.resource_id.as_ref().and_then(|id| store.resources().get(id)).map(|resource| &resource.title);
    let sections = log.sections.iter().filter_map(|id| store.sections().get(id)).map(|section| &section.name);
    let topics = topics.iter().filter_map(|id| store.topics().get(*id)).map(|topic| &topic.name);
    let texts: Vec<String> =
        std::iter::once(&log.note).chain(resource).chain(sections).chain(topics).map(|text| topics::normalize(text)).collect();
    words.iter().all(|word| texts.iter().any(|text| text.contains(word)))
}

fn view(store: &Store, tree: &Tree, tried: &[Tried], topics: &HashMap<&str, Vec<&String>>, log: &Log) -> LogView {
    let resource = log.resource_id.as_ref().and_then(|id| store.resources().get(id));
    let sections = log.sections.iter().filter_map(|id| store.sections().get(id));
    let all_topics = all_topics(store, tree, log, topics.get(log.id.as_str()).map_or(&[], Vec::as_slice));
    let exercises = exercises::rows(store, tree, tried, &log.id);
    LogView {
        xp: exercises.iter().map(|row| row.xp).sum(),
        id: log.id.clone(),
        date: date_text(&log.date),
        started_at: log.started_at.as_ref().map(date_text),
        ended_at: log.ended_at.as_ref().map(date_text),
        day_only: log.day_only,
        resource_id: log.resource_id.clone(),
        sections: log.sections.clone(),
        topics: tree.ids_of_record(&log.topics),
        minutes: log.minutes,
        pages: log.pages,
        page_count: log.page_count,
        units: log.units,
        note: log.note.clone(),
        created_at: date_text(&log.created_at),
        updated_at: date_text(&log.updated_at),
        all_topics: all_topics.into_iter().map(String::from).collect(),
        resource: resource.map(|resource| LogResource {
            id: resource.id.clone(),
            title: resource.title.clone(),
            kind: resource.kind.clone(),
            image: resource.image.clone(),
            deleted: resource.deleted,
        }),
        section_names: sections.map(|section| section.name.clone()).collect(),
        exercises,
    }
}

pub fn read_one(store: &Store, id: &str) -> Result<LogView> {
    let tried = exercises::tried(store);
    Ok(view(store, &Tree::new(store.topics()), &tried, &exercise_topics(&tried), find(store, id)?))
}

/// The filters of the log list. Pages start at 1.
#[derive(Default)]
pub struct Filter<'a> {
    pub resource: Option<&'a str>,
    pub section: Option<&'a str>,
    pub topic: Option<&'a str>,
    pub from: Option<DateTime<Utc>>,
    pub to: Option<DateTime<Utc>>,
    /// Words that a log must have.
    pub search: Option<&'a str>,
    pub page: usize,
    pub limit: usize,
}

/// The logs, newest first, with the number of all logs that match.
pub fn list(store: &Store, filter: &Filter) -> LogPage {
    let (tree, tried) = (Tree::new(store.topics()), exercises::tried(store));
    let topics = exercise_topics(&tried);
    let words = topics::normalize(filter.search.unwrap_or_default());
    let words: Vec<String> = words.split_whitespace().map(String::from).collect();
    let mut logs: Vec<&Log> = store
        .logs()
        .values()
        .filter(|log| filter.resource.is_none_or(|id| log.resource_id.as_deref() == Some(id)))
        .filter(|log| filter.section.is_none_or(|id| log.sections.iter().any(|section| section == id)))
        .filter(|log| filter.from.is_none_or(|from| log.date >= from) && filter.to.is_none_or(|to| log.date < to))
        .filter(|log| {
            if filter.topic.is_none() && words.is_empty() {
                return true;
            }
            let own = topics.get(log.id.as_str()).map_or(&[][..], Vec::as_slice);
            let all = all_topics(store, &tree, log, own);
            filter.topic.is_none_or(|id| all.contains(id)) && has_words(store, log, &all, &words)
        })
        .collect();
    logs.sort_by(|a, b| (b.date, b.created_at, &b.id).cmp(&(a.date, a.created_at, &a.id)));
    let total = logs.len();
    let skip = filter.page.saturating_sub(1).saturating_mul(filter.limit);
    let page = logs.into_iter().skip(skip).take(filter.limit).map(|log| view(store, &tree, &tried, &topics, log));
    LogPage { logs: page.collect(), total }
}

fn read_minutes(value: &Value) -> Result<Option<f64>> {
    if value.is_null() {
        return Ok(None);
    }
    let minutes = value.as_f64().filter(|minutes| (0.0..=MAX_MINUTES).contains(minutes));
    let minutes = minutes.ok_or_else(|| Error::new("stem.invalidMinutes", 400, "The time must be at most one day"))?;
    Ok((minutes > 0.0).then_some(minutes))
}

/// Sets the fields of a request in a log.
fn change(store: &Store, log: &mut Log, body: &Value) -> Result<()> {
    if let Some(value) = body.get("date").filter(|value| !value.is_null()) {
        log.move_to(input::date(value)?);
    }
    if let Some(value) = body.get("dayOnly") {
        log.set_day_only(input::flag(value, "dayOnly")?);
    }
    if body.get("startedAt").is_some() || body.get("endedAt").is_some() {
        let moment = |field: &str| body.get(field).filter(|value| !value.is_null()).map(input::date).transpose();
        log.set_moments(moment("startedAt")?, moment("endedAt")?);
    }
    if let Some(value) = body.get("resourceId") {
        let resource = resources::read_for_log(store, value)?;
        if resource != log.resource_id {
            log.sections.clear();
        }
        log.resource_id = resource;
    }
    if let Some(value) = body.get("sections") {
        log.sections = input::texts(value, "sections")?;
        for section in &log.sections {
            resources::check_section(store, section, log.resource_id.as_deref())?;
        }
    }
    if let Some(value) = body.get("topics") {
        log.topics = topics::read(store, value)?;
    }
    if let Some(value) = body.get("minutes") {
        log.minutes = read_minutes(value)?;
    }
    if let Some(value) = body.get("pages") {
        log.pages = input::pages(value)?;
    }
    if let Some(value) = body.get("pageCount") {
        log.page_count = input::whole(value, "pageCount", 1, MAX_AMOUNT)?;
    }
    if log.pages.is_some() && log.page_count.is_some() {
        return Err(Error::new("stem.invalidPages", 400, "Give a page range or a number of pages, not both"));
    }
    if let Some(value) = body.get("units") {
        log.units = input::whole(value, "units", 0, MAX_AMOUNT)?.unwrap_or(0);
    }
    if let Some(value) = body.get("note") {
        log.note = input::note(value)?;
    }
    log.updated_at = Utc::now();
    Ok(())
}

/// Reads the fields and the rows of a request, checks the whole log, and saves everything together.
fn save(store: &mut Store, mut log: Log, body: &Value, operation: Option<&str>) -> Result<()> {
    change(store, &mut log, body)?;
    let of = RowsOf { log: &log.id, date: log.date, resource: log.resource_id.as_deref(), operation };
    let rows = match body.get("exercises").filter(|rows| !rows.is_null()) {
        Some(rows) => exercises::read_rows(store, &of, rows)?,
        None => keep_rows(store, &log),
    };
    if log.minutes.is_none() && rows.count == 0 {
        return Err(Error::new("stem.logEmpty", 400, "Enter the time or at least one exercise"));
    }
    if all_topics(store, &Tree::new(store.topics()), &log, &rows.topics.iter().collect::<Vec<_>>()).is_empty() {
        return Err(Error::new("stem.logTopicRequired", 400, "Select at least one topic"));
    }
    let done = body.get("doneSections").filter(|done| !done.is_null());
    let done = done.map(|done| input::texts(done, "doneSections")).transpose()?;
    if done.iter().flatten().any(|section| !log.sections.contains(section)) {
        return Err(Error::invalid("doneSections"));
    }
    let mut changes = resources::save_log(store, &mut log, done.as_deref());
    changes.extend(resources::quizzes_for(store, &log).map(Change::put));
    changes.push(Change::put(log));
    changes.extend(rows.changes);
    store.apply(changes)
}

/// The rows of a log that a request does not change. They follow the date of the log.
fn keep_rows(store: &Store, log: &Log) -> Rows {
    let own: Vec<&Attempt> =
        store.attempts().values().filter(|attempt| attempt.log_id.as_deref() == Some(&log.id)).collect();
    let exercises = own.iter().filter_map(|attempt| store.exercises().get(&attempt.exercise_id));
    let moved = own.iter().filter(|attempt| attempt.date != log.date);
    Rows {
        topics: exercises.flat_map(|exercise| exercise.topics.iter().cloned()).collect(),
        changes: moved
            .map(|attempt| Change::put(Attempt { date: log.date, ..(*attempt).clone() }))
            .collect(),
        count: own.len(),
    }
}

/// Adds a log with its exercises and returns its ID. The same `operation` again gives the same log.
pub fn create(store: &mut Store, body: &Value, operation: Option<&str>) -> Result<String> {
    let id = operation.map_or_else(new_id, |key| id_of(&format!("log/{key}")));
    if store.logs().contains_key(&id) {
        return Ok(id);
    }
    let now = Utc::now();
    let log = Log {
        id: id.clone(),
        date: now,
        started_at: None,
        ended_at: None,
        day_only: false,
        resource_id: None,
        sections: Vec::new(),
        done_sections: Vec::new(),
        topics: Vec::new(),
        minutes: None,
        pages: None,
        page_count: None,
        units: 0,
        note: String::new(),
        operation_id: operation.map(String::from),
        created_at: now,
        updated_at: now,
        other: Default::default(),
    };
    save(store, log, body, operation)?;
    Ok(id)
}

pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<()> {
    let log = find(store, id)?.clone();
    save(store, log, body, None)
}

/// The logs that a request names. A missing one stops the request, so it changes all or none.
fn read_many(store: &Store, body: &Value) -> Result<Vec<Log>> {
    let ids = input::texts(&body["ids"], "ids")?;
    if ids.is_empty() {
        return Err(Error::invalid("ids"));
    }
    ids.iter().map(|id| find(store, id).cloned()).collect()
}

/// A change of many logs before its save.
pub struct Plan {
    pub changes: Vec<Change>,
    pub trash: Vec<Trash>,
    /// The number of logs.
    pub count: usize,
}

/// Sets the date of logs, or adds topics to them.
pub fn edits(store: &Store, body: &Value) -> Result<Plan> {
    let logs = read_many(store, body)?;
    let updates = &body["updates"];
    let date = updates.get("date").map(input::date).transpose()?;
    let day_only = updates.get("dayOnly").map(|value| input::flag(value, "dayOnly")).transpose()?;
    let topics = topics::read(store, &updates["addTopics"])?;
    if date.is_none() && topics.is_empty() {
        return Err(Error::invalid("updates"));
    }
    let count = logs.len();
    let mut changes = Vec::new();
    for mut log in logs {
        if let Some(date) = date {
            log.move_to(date);
            if let Some(day_only) = day_only {
                log.set_day_only(day_only);
            }
        }
        let new: Vec<String> = topics.iter().filter(|topic| !log.topics.contains(topic)).cloned().collect();
        log.topics.extend(new);
        log.updated_at = Utc::now();
        changes.extend(keep_rows(store, &log).changes);
        changes.push(Change::put(log));
    }
    Ok(Plan { changes, trash: Vec::new(), count })
}

/// Deletes logs with their attempts.
pub fn removals(store: &Store, body: &Value) -> Result<Plan> {
    Ok(removal(store, &read_many(store, body)?))
}

/// The deleted logs keep their attempts, so they can come back.
fn removal(store: &Store, logs: &[Log]) -> Plan {
    let mut attempts: HashMap<&str, Vec<Attempt>> = logs.iter().map(|log| (log.id.as_str(), Vec::new())).collect();
    for attempt in store.attempts().values() {
        if let Some(own) = attempt.log_id.as_deref().and_then(|id| attempts.get_mut(id)) {
            own.push(attempt.clone());
        }
    }
    let own = attempts.values().flatten();
    let mut changes: Vec<Change> = own.map(|attempt| Change::Delete(Kind::Attempt, attempt.id.clone())).collect();
    changes.extend(logs.iter().map(|log| Change::Delete(Kind::Log, log.id.clone())));
    changes.extend(resources::delete_logs(store, logs));
    let deleted_at = Utc::now();
    let keep = |log: &Log| {
        let attempts = attempts.get(log.id.as_str()).cloned().unwrap_or_default();
        Trash::Keep(Box::new(DeletedLog { deleted_at, log: log.clone(), attempts }))
    };
    Plan { changes, trash: logs.iter().map(keep).collect(), count: logs.len() }
}

/// Deletes a log with its attempts. An exercise that another log or a review tried stays.
pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    let log = find(store, id)?.clone();
    let plan = removal(store, &[log]);
    store.apply_with_trash(plan.changes, plan.trash)
}

/// The deleted logs that are still gone, the newest delete first. A sync or a backup can bring one
/// back too.
pub fn deleted(store: &Store) -> Vec<DeletedLogView> {
    let tree = Tree::new(store.topics());
    let gone = store.deleted_logs(Utc::now()).filter(|deleted| !store.logs().contains_key(&deleted.log.id));
    let mut gone: Vec<&DeletedLog> = gone.collect();
    gone.sort_by(|a, b| (b.deleted_at, b.log.date, &b.log.id).cmp(&(a.deleted_at, a.log.date, &a.log.id)));
    let view = |deleted: &DeletedLog| {
        let log = &deleted.log;
        let exercises = deleted.attempts.iter().filter_map(|attempt| store.exercises().get(&attempt.exercise_id));
        let topics: Vec<String> = log.topics.iter().chain(exercises.flat_map(|exercise| &exercise.topics)).cloned().collect();
        let topics = tree.ids_of_record(&topics);
        let resource = log.resource_id.as_ref().and_then(|id| store.resources().get(id));
        DeletedLogView {
            id: log.id.clone(),
            deleted_at: date_text(&deleted.deleted_at),
            date: date_text(&log.date),
            resource: resource.map(|resource| resource.title.clone()),
            topics: topics.iter().filter_map(|id| store.topics().get(id)).map(|topic| topic.name.clone()).collect(),
            minutes: log.minutes,
            tries: deleted.attempts.len(),
            note: log.note.clone(),
        }
    };
    gone.into_iter().map(view).collect()
}

/// Brings deleted logs back with their attempts and the status of their sections. They are new
/// changes, so the other computers get them again.
pub fn restores(store: &Store, body: &Value) -> Result<Plan> {
    let ids = input::texts(&body["ids"], "ids")?;
    let is_wanted = |deleted: &&DeletedLog| ids.contains(&deleted.log.id) && !store.logs().contains_key(&deleted.log.id);
    let back: Vec<&DeletedLog> = store.deleted_logs(Utc::now()).filter(is_wanted).collect();
    if back.is_empty() {
        return Err(Error::new("stem.deletedLogNotFound", 404, "These logs are not in the list anymore"));
    }
    let logs: Vec<Log> = back.iter().map(|deleted| deleted.log.clone()).collect();
    let mut changes = resources::restore_logs(store, &logs);
    changes.extend(logs.iter().cloned().map(Change::put));
    changes.extend(back.iter().flat_map(|deleted| &deleted.attempts).cloned().map(Change::put));
    let trash = logs.iter().map(|log| Trash::Forget(log.id.clone())).collect();
    Ok(Plan { changes, trash, count: logs.len() })
}
