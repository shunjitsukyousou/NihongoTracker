//! Study logs. A log needs time or exercises. Its exercises are records of their own.
use std::collections::{BTreeSet, HashMap};

use chrono::{DateTime, Utc};
use serde_json::Value;

use crate::error::{Error, Result};
use crate::exercises::{self, Rows, RowsOf, Tried};
use crate::input;
use crate::model::{date_text, id_of, new_id, Attempt, Log};
use crate::resources;
use crate::store::{Change, Kind, Store};
use crate::topics::{self, Tree};
use crate::views::{LogPage, LogResource, LogView};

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

fn view(store: &Store, tree: &Tree, tried: &[Tried], topics: &HashMap<&str, Vec<&String>>, log: &Log) -> LogView {
    let resource = log.resource_id.as_ref().and_then(|id| store.resources().get(id));
    let sections = log.sections.iter().filter_map(|id| store.sections().get(id));
    let all_topics = all_topics(store, tree, log, topics.get(log.id.as_str()).map_or(&[], Vec::as_slice));
    LogView {
        id: log.id.clone(),
        date: date_text(&log.date),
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
        }),
        section_names: sections.map(|section| section.name.clone()).collect(),
        exercises: exercises::rows(tree, tried, &log.id),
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
    pub page: usize,
    pub limit: usize,
}

/// The logs, newest first, with the number of all logs that match.
pub fn list(store: &Store, filter: &Filter) -> LogPage {
    let (tree, tried) = (Tree::new(store.topics()), exercises::tried(store));
    let topics = exercise_topics(&tried);
    let mut logs: Vec<&Log> = store
        .logs()
        .values()
        .filter(|log| filter.resource.is_none_or(|id| log.resource_id.as_deref() == Some(id)))
        .filter(|log| filter.section.is_none_or(|id| log.sections.iter().any(|section| section == id)))
        .filter(|log| filter.from.is_none_or(|from| log.date >= from) && filter.to.is_none_or(|to| log.date < to))
        .filter(|log| {
            let own = topics.get(log.id.as_str()).map_or(&[][..], Vec::as_slice);
            filter.topic.is_none_or(|id| all_topics(store, &tree, log, own).contains(id))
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
        log.date = input::date(value)?;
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
    let mut changes = vec![Change::put(log)];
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
        resource_id: None,
        sections: Vec::new(),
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

/// Deletes a log with its attempts. An exercise that another log or a review tried stays.
pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    find(store, id)?;
    let own = store.attempts().values().filter(|attempt| attempt.log_id.as_deref() == Some(id));
    let mut changes: Vec<Change> = own.map(|attempt| Change::Delete(Kind::Attempt, attempt.id.clone())).collect();
    changes.push(Change::Delete(Kind::Log, id.into()));
    store.apply(changes)
}
