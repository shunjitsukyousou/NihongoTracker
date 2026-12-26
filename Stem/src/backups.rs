//! Single logs from a backup. `Server/` opens the backup as a store of its own. A log comes back with
//! its attempts, and all other data stays as it is.
use std::collections::{BTreeMap, BTreeSet};

use crate::error::{Error, Result};
use crate::exercises;
use crate::problems;
use crate::model::{date_text, Attempt, Log};
use crate::resources;
use crate::store::{Change, Kind, Store, Trash};
use crate::topics::Tree;
use crate::views::{BackupLog, BackupLogView, BackupTry};

/// The attempts of each log, in the order of the rows.
fn attempts(store: &Store) -> BTreeMap<&str, Vec<&Attempt>> {
    let mut found: BTreeMap<&str, Vec<&Attempt>> = BTreeMap::new();
    for attempt in store.attempts().values() {
        if let Some(log) = attempt.log_id.as_deref() {
            found.entry(log).or_default().push(attempt);
        }
    }
    found.values_mut().for_each(|own| own.sort_by_key(|attempt| (attempt.order, &attempt.id)));
    found
}

/// A log as the user sees it in one of the two stores.
fn side(store: &Store, tree: &Tree, log: &Log, attempts: &[&Attempt]) -> BackupLog {
    let exercise = |attempt: &Attempt| store.exercises().get(&attempt.exercise_id);
    let tries = attempts.iter().filter_map(|attempt| {
        let exercise = exercise(attempt)?;
        let section = exercise.place.section_id.as_ref().and_then(|id| store.sections().get(id));
        Some(BackupTry {
            place: exercise.place.clone(),
            section_name: section.map(|section| section.name.clone()),
            result: attempt.result,
            seconds: attempt.seconds,
            cause: attempt.cause.clone(),
        })
    });
    let inherited = attempts.iter().filter_map(|attempt| exercise(attempt)).flat_map(|exercise| &exercise.topics);
    let topics: Vec<String> = log.topics.iter().chain(inherited).cloned().collect();
    let topics = tree.ids_of_record(&topics);
    let sections = log.sections.iter().filter_map(|id| store.sections().get(id));
    BackupLog {
        date: date_text(&log.date),
        day_only: log.day_only,
        resource: log.resource_id.as_ref().and_then(|id| store.resources().get(id)).map(|resource| resource.title.clone()),
        sections: sections.map(|section| section.name.clone()).collect(),
        topics: topics.iter().filter_map(|id| store.topics().get(id)).map(|topic| topic.name.clone()).collect(),
        minutes: log.minutes,
        pages: log.pages,
        page_count: log.page_count,
        units: log.units,
        note: log.note.clone(),
        tries: tries.collect(),
    }
}

/// Whether the user changed something of a log. A new name of a topic or a resource is no change.
fn is_same(now: (&Log, &[&Attempt]), old: (&Log, &[&Attempt])) -> bool {
    let fields = |log: &Log| {
        let Log { date, started_at, ended_at, day_only, resource_id, sections, topics, minutes, pages, page_count, units, note, .. } =
            log.clone();
        // The database keeps milliseconds, but a log that the app did not read again can have more.
        let moments = [Some(date), started_at, ended_at].map(|moment| moment.map(|moment| moment.timestamp_millis()));
        (moments, day_only, resource_id, (sections, topics, minutes, pages, page_count, units, note))
    };
    let tries = |own: &[&Attempt]| {
        own.iter().map(|own| (own.id.clone(), own.exercise_id.clone(), own.result, own.seconds, own.cause.clone())).collect::<Vec<_>>()
    };
    fields(now.0) == fields(old.0) && tries(now.1) == tries(old.1)
}

/// The logs of a backup that the app does not have, or has with other values. The newest is first.
pub fn differences(store: &Store, backup: &Store) -> Vec<BackupLogView> {
    let (now_tree, old_tree) = (Tree::new(store.topics()), Tree::new(backup.topics()));
    let (now_tries, old_tries) = (attempts(store), attempts(backup));
    let of = |tries: &BTreeMap<&str, Vec<&Attempt>>, id: &str| tries.get(id).map_or(0, Vec::len);
    let mut logs: Vec<&Log> = backup.logs().values().collect();
    logs.sort_by(|a, b| (b.date, &b.id).cmp(&(a.date, &a.id)));
    let found = logs.into_iter().filter_map(|old| {
        let id = old.id.as_str();
        let old_own = if of(&old_tries, id) == 0 { &[][..] } else { &old_tries[id] };
        let now = store.logs().get(id);
        let now_own = if of(&now_tries, id) == 0 { &[][..] } else { &now_tries[id] };
        if now.is_some_and(|now| is_same((now, now_own), (old, old_own))) {
            return None;
        }
        Some(BackupLogView {
            id: id.into(),
            backup: side(backup, &old_tree, old, old_own),
            now: now.map(|now| side(store, &now_tree, now, now_own)),
        })
    });
    found.collect()
}

/// Records that the logs name and that the app does not have at all, for example after a restore of an
/// older backup. A deleted topic or resource still is a record, so it stays deleted.
fn named(store: &Store, backup: &Store, logs: &[&Log], tries: &[&Attempt]) -> Vec<Change> {
    let mut changes = Vec::new();
    let exercises = tries.iter().filter_map(|attempt| backup.exercises().get(&attempt.exercise_id));
    let exercises: BTreeMap<&String, _> = exercises.map(|exercise| (&exercise.id, exercise)).collect();
    let mut resources: BTreeSet<&String> = logs.iter().filter_map(|log| log.resource_id.as_ref()).collect();
    let mut sections: Vec<&String> = logs.iter().flat_map(|log| &log.sections).collect();
    let mut topics: Vec<&String> = logs.iter().flat_map(|log| &log.topics).collect();
    for exercise in exercises.values() {
        resources.extend(&exercise.place.resource_id);
        sections.extend(&exercise.place.section_id);
        topics.extend(&exercise.topics);
        if !store.exercises().contains_key(&exercise.id) {
            changes.push(Change::put((*exercise).clone()));
        }
        // An exercise with a try has the problem that the user wants. The delete of an exercise also
        // removed its problem, so that one comes back.
        if exercises::check(store, &exercise.id).is_err() {
            changes.extend(problems::missing(store, backup, &exercise.id));
        }
    }
    let mut seen = BTreeSet::new();
    while let Some(id) = sections.pop() {
        let Some(section) = backup.sections().get(id).filter(|_| seen.insert(id) && !store.sections().contains_key(id)) else { continue };
        sections.extend(&section.parent);
        topics.extend(&section.topics);
        resources.insert(&section.resource_id);
        changes.push(Change::put(section.clone()));
    }
    for resource in resources.into_iter().filter_map(|id| backup.resources().get(id)) {
        if !store.resources().contains_key(&resource.id) {
            topics.extend(&resource.topics);
            changes.push(Change::put(resource.clone()));
        }
    }
    let mut seen = BTreeSet::new();
    while let Some(id) = topics.pop() {
        let Some(topic) = backup.topics().get(id).filter(|_| seen.insert(id) && !store.topics().contains_key(id)) else { continue };
        topics.extend(topic.parents.iter().chain(&topic.merged_into));
        changes.push(Change::put(topic.clone()));
    }
    changes
}

/// Brings logs back as they are in the backup, and returns the number of them. They are new changes,
/// so the other computers get them too.
pub fn bring_back(store: &mut Store, backup: &Store, ids: &BTreeSet<String>) -> Result<usize> {
    let wanted: BTreeSet<String> = differences(store, backup).into_iter().map(|log| log.id).filter(|id| ids.contains(id)).collect();
    if wanted.is_empty() {
        return Err(Error::new("stem.deletedLogNotFound", 404, "These logs are not in the list anymore"));
    }
    let old_tries = attempts(backup);
    let logs: Vec<&Log> = wanted.iter().filter_map(|id| backup.logs().get(id)).collect();
    let tries: Vec<&Attempt> = wanted.iter().filter_map(|id| old_tries.get(id.as_str())).flatten().copied().collect();
    // The status of the sections needs their records.
    let records = named(store, backup, &logs, &tries);
    if !records.is_empty() {
        store.apply(records)?;
    }

    let (changed, missing): (Vec<&Log>, Vec<&Log>) = logs.into_iter().partition(|log| store.logs().contains_key(&log.id));
    let with_tries = |log: &Log| old_tries.get(log.id.as_str()).into_iter().flatten().map(|own| Change::put((*own).clone()));
    if !missing.is_empty() {
        let missing: Vec<Log> = missing.into_iter().cloned().collect();
        let mut changes = resources::restore_logs(store, &missing);
        changes.extend(missing.iter().flat_map(with_tries));
        let trash = missing.iter().map(|log| Trash::Forget(log.id.clone())).collect();
        changes.extend(missing.into_iter().map(Change::put));
        store.apply_with_trash(changes, trash)?;
    }
    // Two of these logs can change the same section, so each one needs the result of the one before.
    for log in changed {
        let done = resources::done_with(store, log);
        let mut log = log.clone();
        let mut changes = resources::save_log(store, &mut log, Some(&done));
        let kept: BTreeSet<&str> = old_tries.get(log.id.as_str()).into_iter().flatten().map(|own| own.id.as_str()).collect();
        let own = store.attempts().values().filter(|own| own.log_id.as_deref() == Some(&log.id) && !kept.contains(own.id.as_str()));
        changes.extend(own.map(|own| Change::Delete(Kind::Attempt, own.id.clone())));
        changes.extend(with_tries(&log));
        changes.push(Change::put(log));
        store.apply(changes)?;
    }
    Ok(wanted.len())
}
