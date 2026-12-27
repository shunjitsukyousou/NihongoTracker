//! The CSV export: files with the logs, all tries of the exercises, and the resources.
use std::collections::{BTreeSet, HashMap};

use crate::error::{Error, Result};
use crate::exercises::{self, Tried};
use crate::{logs, resources};
use crate::model::{date_text, Exercise, Log, Outcome};
use crate::store::Store;
use crate::topics::Tree;
use crate::views::Source;

/// Put new columns at the end, so the spreadsheets of the user keep their columns.
const LOG_HEADERS: [&str; 18] = [
    "date", "resource", "kind", "sections", "subjects", "topics", "minutes", "firstPage", "lastPage", "pages", "units",
    "exercises", "right", "xp", "note", "startedAt", "endedAt", "dayOnly",
];
const TRY_HEADERS: [&str; 17] = [
    "date", "resource", "section", "number", "text", "subjects", "topics", "difficulty", "result", "source", "seconds",
    "xp", "unsure", "retired", "note", "cause", "problem",
];

const RESOURCE_HEADERS: [&str; 13] = [
    "title", "kind", "authors", "status", "level", "subjects", "topics", "minutes", "logs", "firstLog", "lastLog",
    "finishedAt", "link",
];

fn text<T: ToString>(value: Option<T>) -> String {
    value.map(|value| value.to_string()).unwrap_or_default()
}

fn flag(value: bool) -> String {
    if value { "true".into() } else { String::new() }
}

fn names<'a>(store: &'a Store, topics: impl IntoIterator<Item = &'a str>) -> String {
    let names = topics.into_iter().filter_map(|id| store.topics().get(id)).map(|topic| topic.name.as_str());
    names.collect::<Vec<_>>().join(";")
}

/// The names of the subjects, and of the lowest topics.
fn topic_names<'a>(store: &'a Store, tree: &Tree<'a>, topics: &BTreeSet<&'a str>) -> [String; 2] {
    let ids: Vec<String> = topics.iter().map(|id| id.to_string()).collect();
    [names(store, tree.only_subjects(topics)), names(store, tree.lowest(&ids))]
}

fn resource_title(store: &Store, id: Option<&String>) -> String {
    text(id.and_then(|id| store.resources().get(id)).map(|resource| &resource.title))
}

fn section_name<'a>(store: &'a Store, id: &String) -> Option<&'a str> {
    store.sections().get(id).map(|section| section.name.as_str())
}

fn write<const N: usize>(headers: [&str; N], rows: impl Iterator<Item = [String; N]>) -> Result<String> {
    let failed = |error: csv::Error| Error::internal(format!("Cannot write the CSV file: {error}"));
    let mut writer = csv::Writer::from_writer(Vec::new());
    writer.write_record(headers).map_err(failed)?;
    for row in rows {
        writer.write_record(row).map_err(failed)?;
    }
    let bytes = writer.into_inner().map_err(|error| failed(error.into_error().into()))?;
    Ok(String::from_utf8(bytes).unwrap_or_default())
}

/// All logs, newest first.
pub fn log_file(store: &Store) -> Result<String> {
    let (tree, tried) = (Tree::new(store.topics()), exercises::tried(store));
    let mut logs = logs::with_topics(store, &tree, &tried);
    logs.sort_by(|(a, _), (b, _)| b.date.cmp(&a.date).then_with(|| a.id.cmp(&b.id)));
    // The number of tries, the right ones, and the XP of each log.
    let mut sums: HashMap<&str, (usize, usize, f64)> = HashMap::new();
    for (attempt, xp) in tried.iter().flat_map(|tried| tried.attempts.iter().zip(&tried.xp)) {
        if let Some(log) = &attempt.log_id {
            let (exercises, right, sum) = sums.entry(log).or_default();
            *exercises += 1;
            *right += usize::from(attempt.result == Outcome::Right);
            *sum += xp;
        }
    }
    let row = |(log, topics): (&Log, BTreeSet<&str>)| {
        let resource = log.resource_id.as_ref().and_then(|id| store.resources().get(id));
        let sections: Vec<&str> = log.sections.iter().filter_map(|id| section_name(store, id)).collect();
        let [subjects, topics] = topic_names(store, &tree, &topics);
        let (exercises, right, xp) = sums.get(log.id.as_str()).copied().unwrap_or_default();
        let pages = log.pages.map(|pages| pages.to - pages.from + 1).or(log.page_count);
        [
            date_text(&log.date),
            text(resource.map(|resource| &resource.title)),
            text(resource.map(|resource| &resource.kind)),
            sections.join(";"),
            subjects,
            topics,
            text(log.minutes),
            text(log.pages.map(|pages| pages.from)),
            text(log.pages.map(|pages| pages.to)),
            text(pages),
            text(Some(log.units).filter(|units| *units > 0)),
            text(Some(exercises).filter(|count| *count > 0)),
            text((exercises > 0).then_some(right)),
            xp.to_string(),
            log.note.clone(),
            text(log.started_at.as_ref().map(date_text)),
            text(log.ended_at.as_ref().map(date_text)),
            flag(log.day_only),
        ]
    };
    write(LOG_HEADERS, logs.into_iter().map(row))
}

/// All tries, newest first. The note, the topics, and the rating belong to the exercise, so they are
/// the same in all its rows.
pub fn try_file(store: &Store) -> Result<String> {
    let (tree, tried) = (Tree::new(store.topics()), exercises::tried(store));
    let mut tries: Vec<(&Tried, usize)> =
        tried.iter().flat_map(|tried| (0..tried.attempts.len()).map(move |index| (tried, index))).collect();
    tries.sort_by_key(|(tried, index)| {
        let attempt = tried.attempts[*index];
        (std::cmp::Reverse(attempt.date), attempt.order, &attempt.id)
    });
    let row = |(tried, index): (&Tried, usize)| {
        let attempt = tried.attempts[index];
        let Exercise { place, topics, difficulty, unsure, retired, note, .. } = tried.exercise;
        let [subjects, topics] = topic_names(store, &tree, &tree.with_above(topics));
        let result = if attempt.result == Outcome::Right { "right" } else { "wrong" };
        let source = match tried.source(attempt) {
            Source::First => "first",
            Source::Review => "review",
            Source::Redo => "redo",
        };
        [
            date_text(&attempt.date),
            resource_title(store, place.resource_id.as_ref()),
            text(place.section_id.as_ref().and_then(|id| section_name(store, id))),
            text(place.number),
            text(place.text.as_ref()),
            subjects,
            topics,
            difficulty.to_string(),
            result.into(),
            source.into(),
            text(attempt.seconds),
            tried.xp[index].to_string(),
            flag(*unsure),
            flag(*retired),
            note.clone(),
            text(attempt.cause.as_ref()),
            tried.problem.into(),
        ]
    };
    write(TRY_HEADERS, tries.into_iter().map(row))
}

/// The resources in the order of their page.
pub fn resource_file(store: &Store) -> Result<String> {
    let tree = Tree::new(store.topics());
    let row = |view: crate::views::ResourceView| {
        let first = store.logs().values().filter(|log| log.resource_id.as_ref() == Some(&view.id)).map(|log| log.date).min();
        let finished = store.resources().get(&view.id).filter(|_| view.status == "finished").and_then(|resource| resource.finished_at);
        let [subjects, topics] = topic_names(store, &tree, &tree.with_above(&view.topics));
        [
            view.title,
            view.kind,
            view.authors.join(";"),
            view.status,
            view.level.to_string(),
            subjects,
            topics,
            text(Some(view.minutes).filter(|minutes| *minutes > 0.0)),
            view.logs.to_string(),
            text(first.as_ref().map(date_text)),
            text(view.last_log_at),
            text(finished.as_ref().map(date_text)),
            text(view.link),
        ]
    };
    write(RESOURCE_HEADERS, resources::list(store).into_iter().map(row))
}
