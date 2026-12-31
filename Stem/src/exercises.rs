//! Exercises and their attempts. An exercise is where a problem is, and `problems.rs` has what
//! the problem says.
//!
//! An exercise without attempts does not exist for the user, but its record stays. So an attempt
//! that arrives from another computer after a deletion still finds its exercise.
use std::collections::{BTreeMap, HashMap, HashSet};

use chrono::{DateTime, Utc};
use serde_json::Value;

use crate::error::{Error, Result};
use crate::input;
use crate::model::{date_text, id_of, new_id, Attempt, Exercise, Origin, Outcome, Photo, Place, UNRATED};
use crate::problems;
use crate::resources::{self, Numbered};
use crate::reviews::Schedule;
use crate::scheduler::Fsrs;
use crate::store::{Change, Kind, Store};
use crate::topics::{self, Tree};
use crate::views::{AttemptView, ExerciseCounts, ExerciseDetail, ExerciseFields, ExerciseView, LogRow, PhotoView, Source, TriedCounts, UntriedExercise, WRONG_CAUSES};
use crate::xp;

pub const MAX_NUMBER: i64 = 10_000;
pub const MAX_PLACE: usize = 300;
/// One day. A longer time is a timer that the user forgot.
const MAX_SECONDS: i64 = 24 * 60 * 60;

pub fn not_found() -> Error {
    Error::new("stem.exerciseNotFound", 404, "Exercise not found")
}

fn topic_required() -> Error {
    Error::new("stem.exerciseTopicRequired", 400, "Select a topic for each exercise")
}

fn attempt_not_found() -> Error {
    Error::new("stem.attemptNotFound", 404, "Attempt not found")
}

/// An exercise with its attempts, oldest first.
pub struct Tried<'a> {
    pub exercise: &'a Exercise,
    pub attempts: Vec<&'a Attempt>,
    /// The XP of each attempt.
    pub xp: Vec<f64>,
    /// What the problem says.
    pub problem: &'a str,
    /// The photos, oldest first.
    pub photos: Vec<&'a Photo>,
}

impl Tried<'_> {
    /// Right on the first try. `tried` gives only exercises with an attempt.
    pub fn right_first(&self) -> bool {
        self.attempts[0].result == Outcome::Right
    }

    pub fn xp_of(&self, attempt: &Attempt) -> f64 {
        self.attempts.iter().position(|other| other.id == attempt.id).map_or(0.0, |index| self.xp[index])
    }

    /// What an attempt is: the first try, a try on the review screen, or a later try in a log. The
    /// place in the list decides the first try, because a log can get an earlier date later, and
    /// two computers can both record a first try.
    pub fn source(&self, attempt: &Attempt) -> Source {
        if self.attempts.first().is_some_and(|first| first.id == attempt.id) {
            Source::First
        } else if attempt.origin == Origin::Review {
            Source::Review
        } else {
            Source::Redo
        }
    }
}

/// All exercises that have an attempt.
pub fn tried(store: &Store) -> Vec<Tried<'_>> {
    let mut attempts: HashMap<&str, Vec<&Attempt>> = HashMap::new();
    for attempt in store.attempts().values() {
        attempts.entry(&attempt.exercise_id).or_default().push(attempt);
    }
    let scheduler = Fsrs::default();
    let mut photos = problems::photos(store);
    let found = store.exercises().values().filter_map(|exercise| {
        let mut attempts = attempts.remove(exercise.id.as_str())?;
        attempts.sort_by_key(|attempt| (attempt.date, attempt.order, &attempt.id));
        let xp = xp::of_tries(store, &scheduler, exercise, &attempts);
        let photos = photos.remove(exercise.id.as_str()).unwrap_or_default();
        Some(Tried { exercise, attempts, xp, problem: problems::text(store, &exercise.id), photos })
    });
    found.collect()
}

fn find<'a>(store: &'a Store, id: &str) -> Result<Tried<'a>> {
    tried(store).into_iter().find(|tried| tried.exercise.id == id).ok_or_else(not_found)
}

/// The exercise with this ID that the user has, which means that it has an attempt or is a card.
fn known<'a>(store: &'a Store, id: &str) -> Result<&'a Exercise> {
    let has_try = || store.attempts().values().any(|attempt| attempt.exercise_id == id);
    store.exercises().get(id).filter(|exercise| exercise.is_card() || has_try()).ok_or_else(not_found)
}

/// Checks that the user has an exercise.
pub fn check(store: &Store, id: &str) -> Result<()> {
    known(store, id).map(|_| ())
}

/// The numbers of each topic, with the exercises of the topics below it.
pub fn by_topic<'a>(tree: &Tree<'a>, tried: &[Tried]) -> HashMap<&'a str, TriedCounts> {
    let mut found: HashMap<&str, TriedCounts> = HashMap::new();
    for tried in tried {
        for topic in tree.with_above(&tried.exercise.topics) {
            let counts = found.entry(topic).or_default();
            counts.tried += 1;
            counts.right += usize::from(tried.right_first());
        }
    }
    found
}

/// The numbers of a group of exercises. `right` counts the exercises that were right on the first
/// try, so a redo does not raise the accuracy.
pub fn counts<'a>(group: Vec<&Tried<'a>>, count: Option<i64>, last_number: Option<i64>) -> ExerciseCounts {
    let right = group.iter().filter(|tried| tried.right_first()).count();
    ExerciseCounts { tried: group.len(), right, count, last_number }
}

fn fields(store: &Store, tree: &Tree, tried: &Tried) -> ExerciseFields {
    let exercise = tried.exercise;
    let place = &exercise.place;
    let resource = place.resource_id.as_ref().and_then(|id| store.resources().get(id));
    let section = place.section_id.as_ref().and_then(|id| store.sections().get(id));
    ExerciseFields {
        place: place.clone(),
        resource_title: resource.map(|resource| resource.title.clone()),
        section_name: section.map(|section| section.name.clone()),
        topics: tree.ids_of_record(&exercise.topics),
        difficulty: exercise.rating(),
        shares: exercise.shares.clone(),
        unsure: exercise.unsure,
        retired: exercise.retired,
        note: exercise.note.clone(),
        problem: tried.problem.into(),
        photos: tried.photos.iter().map(|photo| photo_view(photo)).collect(),
        answer: exercise.answer.clone(),
    }
}

fn photo_view(photo: &Photo) -> PhotoView {
    PhotoView { id: photo.id.clone(), kind: photo.kind.clone(), url: photo.url.clone() }
}

fn wrong_tries<'a>(tried: &'a Tried) -> impl DoubleEndedIterator<Item = &'a Attempt> {
    tried.attempts.iter().copied().filter(|attempt| attempt.result == Outcome::Wrong)
}

/// The reasons of the wrong tries without doubles, the newest first.
fn causes(tried: &Tried) -> Vec<String> {
    let mut found: Vec<String> = Vec::new();
    for cause in wrong_tries(tried).rev().filter_map(|attempt| attempt.cause.as_ref()) {
        if !found.contains(cause) {
            found.push(cause.clone());
        }
    }
    found
}

/// A number of a section without a try, as a practice shows it.
pub fn untried_view(store: &Store, of: &Numbered, number: i64) -> UntriedExercise {
    let (resource, section) = (&of.resource.id, &of.section.id);
    let id = Place::exercise_id(resource, Some(section), number);
    let topics = of.topics_of(number).into_iter().map(String::from).collect();
    let fields = ExerciseFields {
        place: Place { resource_id: Some(resource.clone()), section_id: Some(section.clone()), number: Some(number), text: None },
        resource_title: Some(of.resource.title.clone()),
        section_name: Some(of.section.name.clone()),
        topics,
        difficulty: None,
        shares: None,
        unsure: false,
        retired: false,
        note: String::new(),
        problem: problems::text(store, &id).into(),
        photos: Vec::new(),
        answer: None,
    };
    UntriedExercise { id, fields, tries: 0 }
}

/// A card without a try, as a review shows it.
pub fn new_card_view(store: &Store, tree: &Tree, card: &Exercise) -> UntriedExercise {
    let tried = Tried { exercise: card, attempts: Vec::new(), xp: Vec::new(), problem: problems::text(store, &card.id), photos: Vec::new() };
    UntriedExercise { id: card.id.clone(), fields: fields(store, tree, &tried), tries: 0 }
}

pub fn view(store: &Store, tree: &Tree, schedule: &Schedule, tried: &Tried) -> ExerciseView {
    // `tried` gives only exercises with an attempt.
    let (first, last) = (tried.attempts[0], tried.attempts[tried.attempts.len() - 1]);
    ExerciseView {
        id: tried.exercise.id.clone(),
        fields: fields(store, tree, tried),
        tries: tried.attempts.len(),
        first_result: first.result,
        last_result: last.result,
        last_date: date_text(&last.date),
        wrong_tries: wrong_tries(tried).count(),
        causes: causes(tried),
        due_on: schedule.due_on(tried).map(|day| day.to_string()),
    }
}

/// The row of an attempt in a log.
fn row(store: &Store, tree: &Tree, tried: &Tried, attempt: &Attempt) -> LogRow {
    LogRow {
        attempt_id: attempt.id.clone(),
        exercise_id: tried.exercise.id.clone(),
        result: attempt.result,
        source: tried.source(attempt),
        seconds: attempt.seconds,
        cause: attempt.cause.clone(),
        xp: tried.xp_of(attempt),
        fields: fields(store, tree, tried),
    }
}

/// The rows of a log in the order of the form.
pub fn rows(store: &Store, tree: &Tree, tried: &[Tried], log: &str) -> Vec<LogRow> {
    let mut rows: Vec<(&Tried, &Attempt)> = tried
        .iter()
        .flat_map(|tried| tried.attempts.iter().map(move |attempt| (tried, *attempt)))
        .filter(|(_, attempt)| attempt.log_id.as_deref() == Some(log))
        .collect();
    rows.sort_by_key(|(_, attempt)| (attempt.order, &attempt.id));
    rows.into_iter().map(|(tried, attempt)| row(store, tree, tried, attempt)).collect()
}

/// The filters of the exercise list.
#[derive(Default)]
pub struct Filter<'a> {
    pub resource: Option<&'a str>,
    /// A section, or `none` for the exercises of a resource that are in no section.
    pub section: Option<&'a str>,
    pub topic: Option<&'a str>,
    /// Only the exercises with a wrong try. A card is no mistake to work on, because it comes back anyway.
    pub wrong: bool,
    /// Only the exercises with a wrong try for this reason, or `none` for one without a reason.
    pub cause: Option<&'a str>,
}

/// The exercises in the order of their places. The log form reads the last result of a number here.
pub fn list(store: &Store, schedule: &Schedule, filter: &Filter) -> Vec<ExerciseView> {
    let tree = Tree::new(store.topics());
    let mut found = tried(store);
    found.retain(|tried| {
        let place = &tried.exercise.place;
        let section = match filter.section {
            None => true,
            Some("none") => place.section_id.is_none(),
            section => place.section_id.as_deref() == section,
        };
        section
            && filter.resource.is_none_or(|id| place.resource_id.as_deref() == Some(id))
            && (!filter.wrong || (!tried.exercise.is_card() && wrong_tries(tried).next().is_some()))
            && filter.cause.is_none_or(|cause| wrong_tries(tried).any(|attempt| attempt.cause.as_deref().unwrap_or("none") == cause))
            && filter.topic.is_none_or(|id| tree.with_above(&tried.exercise.topics).contains(id))
    });
    found.sort_by_key(|tried| {
        let place = &tried.exercise.place;
        (&place.resource_id, &place.section_id, place.number, &place.text, &tried.exercise.id)
    });
    found.iter().map(|tried| view(store, &tree, schedule, tried)).collect()
}

pub fn read_one(store: &Store, schedule: &Schedule, id: &str) -> Result<ExerciseDetail> {
    let tried = find(store, id)?;
    let exercise = view(store, &Tree::new(store.topics()), schedule, &tried);
    let attempts = tried.attempts.iter().map(|attempt| AttemptView {
        id: attempt.id.clone(),
        exercise_id: attempt.exercise_id.clone(),
        log_id: attempt.log_id.clone(),
        date: date_text(&attempt.date),
        order: attempt.order,
        result: attempt.result,
        origin: attempt.origin,
        source: tried.source(attempt),
        seconds: attempt.seconds,
        cause: attempt.cause.clone(),
        xp: tried.xp_of(attempt),
    });
    Ok(ExerciseDetail { exercise, attempts: attempts.collect() })
}

pub fn new_exercise(id: String, place: Place, topics: Vec<String>) -> Exercise {
    Exercise {
        id,
        place,
        topics,
        difficulty: UNRATED,
        unrated: true,
        shares: None,
        unsure: false,
        retired: false,
        note: String::new(),
        answer: None,
        other: Default::default(),
    }
}

/// Reads where an exercise is. `resource` is the resource of the log.
fn read_place(store: &Store, value: &Value, resource: Option<&str>) -> Result<Place> {
    let number = input::whole(&value["number"], "number", 1, MAX_NUMBER)?;
    let text = input::text(&value["text"], "text", MAX_PLACE)?;
    if number.is_none() {
        if text.is_none() && resource.is_some() {
            let message = "Enter the number of each exercise of the resource";
            return Err(Error::new("stem.exerciseNumberRequired", 400, message));
        }
        return Ok(Place { text, ..Place::default() });
    }
    let own = resources::read_for_log(store, &value["resourceId"])?;
    let resource = own.or_else(|| resource.map(String::from)).ok_or_else(|| {
        let message = "Without a resource, write where the exercise is instead of a number";
        Error::new("stem.numberNeedsResource", 400, message)
    })?;
    let section = match &value["sectionId"] {
        Value::Null => None,
        section => {
            let id = section.as_str().unwrap_or_default();
            resources::check_section(store, id, Some(&resource))?;
            Some(id.to_string())
        }
    };
    Ok(Place { resource_id: Some(resource), section_id: section, number, text: None })
}

/// Reads the ratio between the subjects of an exercise.
fn read_shares(tree: &Tree, value: &Value, topics: &[String]) -> Result<Option<BTreeMap<String, f64>>> {
    let invalid = || Error::new("stem.invalidShares", 400, "The ratio needs a part for each subject of the exercise");
    if value.is_null() {
        return Ok(None);
    }
    let shares: BTreeMap<String, f64> = serde_json::from_value(value.clone()).map_err(|_| invalid())?;
    let subjects = tree.subjects(topics);
    let valid = shares.keys().map(String::as_str).eq(subjects.iter().copied())
        && shares.values().all(|part| part.is_finite() && *part >= 0.0)
        && shares.values().sum::<f64>() > 0.0;
    if !valid {
        return Err(invalid());
    }
    Ok((subjects.len() > 1).then_some(shares))
}

/// Sets the fields of a request in an exercise.
fn change(store: &Store, exercise: &mut Exercise, body: &Value) -> Result<()> {
    let tree = Tree::new(store.topics());
    if let Some(value) = body.get("topics") {
        let topics = topics::read(store, value)?;
        if topics.is_empty() {
            return Err(topic_required());
        }
        // A ratio between other subjects says nothing about the new ones.
        if tree.subjects(&topics) != tree.subjects(&exercise.topics) {
            exercise.shares = None;
        }
        exercise.topics = topics;
    }
    if let Some(value) = body.get("difficulty") {
        exercise.unrated = value.is_null();
        exercise.difficulty = if exercise.unrated {
            UNRATED
        } else {
            input::rating(value, "stem.invalidDifficulty", "The difficulty must be from 1 to 5")?
        };
    }
    if let Some(value) = body.get("shares") {
        exercise.shares = read_shares(&tree, value, &exercise.topics)?;
    }
    if let Some(value) = body.get("unsure") {
        exercise.unsure = input::flag(value, "unsure")?;
    }
    if let Some(value) = body.get("retired") {
        exercise.retired = input::flag(value, "retired")?;
    }
    if let Some(value) = body.get("note") {
        exercise.note = input::note(value)?;
    }
    Ok(())
}

/// A review must be able to point to a wrong or unsure exercise.
fn check_text(exercise: &Exercise, has_wrong: bool) -> Result<()> {
    let place = &exercise.place;
    if place.number.is_none() && place.text.is_none() && (has_wrong || exercise.unsure) {
        let message = "Write where each wrong or unsure exercise is, so you can find it for a review";
        return Err(Error::new("stem.exerciseTextRequired", 400, message));
    }
    Ok(())
}

fn read_result(value: &Value) -> Result<Outcome> {
    let result = serde_json::from_value(value.clone());
    result.map_err(|_| Error::new("stem.resultRequired", 400, "Mark each exercise as right or wrong"))
}

fn read_seconds(value: &Value) -> Result<Option<i64>> {
    input::whole(value, "seconds", 0, MAX_SECONDS)
}

/// Reads why a try went wrong. A right try has no cause, so a change to right removes it.
fn read_cause(value: &Value, result: Outcome) -> Result<Option<String>> {
    if value.is_null() {
        return Ok(None);
    }
    let cause = input::choice(value, "cause", &WRONG_CAUSES)?;
    Ok((result == Outcome::Wrong).then_some(cause))
}

/// The rows of a log request, as changes of exercises and attempts.
pub struct Rows {
    pub changes: Vec<Change>,
    /// The topics of the exercises.
    pub topics: Vec<String>,
    pub count: usize,
}

/// The log that the rows belong to.
pub struct RowsOf<'a> {
    pub log: &'a str,
    pub date: DateTime<Utc>,
    pub resource: Option<&'a str>,
    /// Gives the attempts of a repeated save the same IDs.
    pub operation: Option<&'a str>,
}

/// The exercise of a row. A row names it by its place, by its ID, or by the attempt that it had.
/// The place is `None` when the exercise keeps its own.
fn locate(store: &Store, of: &RowsOf, row: &Value, attempt: &str, old: Option<&Exercise>) -> Result<(String, Option<Place>)> {
    let place = &row["where"];
    if place.is_null() {
        if let Some(id) = row["exerciseId"].as_str() {
            return if store.exercises().contains_key(id) { Ok((id.into(), None)) } else { Err(not_found()) };
        }
        if let Some(old) = old {
            return Ok((old.id.clone(), None));
        }
    }
    let place = read_place(store, place, of.resource)?;
    let id = match (&place.resource_id, place.number, old) {
        (Some(resource), Some(number), _) => Place::exercise_id(resource, place.section_id.as_deref(), number),
        (_, _, Some(old)) if old.place.number.is_none() => old.id.clone(),
        _ => id_of(&format!("exercise/{attempt}")),
    };
    Ok((id, Some(place)))
}

/// Reads all rows of a log. A row with `attemptId` changes that attempt. A row without it is a new
/// attempt. An attempt of the log that no row names goes.
pub fn read_rows(store: &Store, of: &RowsOf, value: &Value) -> Result<Rows> {
    let rows = value.as_array().ok_or_else(|| Error::invalid("exercises"))?;
    let tried: HashSet<&str> = store.attempts().values().map(|attempt| attempt.exercise_id.as_str()).collect();
    let before: Vec<&Attempt> =
        store.attempts().values().filter(|attempt| attempt.log_id.as_deref() == Some(of.log)).collect();
    let mut exercises: BTreeMap<String, Exercise> = BTreeMap::new();
    let mut attempts: Vec<Attempt> = Vec::new();
    // The exercises that rows left for another number, with the new one.
    let mut moved: Vec<(String, String)> = Vec::new();
    let mut texts: BTreeMap<String, String> = BTreeMap::new();
    for (order, row) in (0..).zip(rows) {
        let old = match row["attemptId"].as_str() {
            Some(id) => Some(*before.iter().find(|attempt| attempt.id == id).ok_or_else(attempt_not_found)?),
            None => None,
        };
        let id = match (old, of.operation) {
            (Some(attempt), _) => attempt.id.clone(),
            (None, Some(operation)) => id_of(&format!("attempt/{operation}/{order}")),
            (None, None) => new_id(),
        };
        if attempts.iter().any(|attempt| attempt.id == id) {
            return Err(Error::invalid("exercises"));
        }
        let old_exercise = old.and_then(|attempt| store.exercises().get(&attempt.exercise_id));
        let (exercise_id, place) = locate(store, of, row, &id, old_exercise)?;
        let saved = store.exercises().get(&exercise_id);
        let known = exercises.remove(&exercise_id).or_else(|| saved.filter(|saved| tried.contains(saved.id.as_str())).cloned());
        if let Some(old) = old_exercise.filter(|old| old.id != exercise_id) {
            moved.push((old.id.clone(), exercise_id.clone()));
        }
        if let Some(text) = problems::read(row)? {
            texts.insert(exercise_id.clone(), text);
        }
        let mut fields = row.clone();
        let mut exercise = match (known, old_exercise) {
            (Some(exercise), _) => exercise,
            // The row got another number, so the new exercise starts with the fields of the old one.
            (None, Some(old)) => Exercise { id: exercise_id.clone(), answer: None, ..old.clone() },
            (None, None) => {
                // A new exercise must have a topic, so a missing one is an error.
                if row.get("topics").is_none() {
                    fields["topics"] = Value::Null;
                }
                new_exercise(exercise_id.clone(), saved.map(|saved| saved.place.clone()).unwrap_or_default(), Vec::new())
            }
        };
        if let Some(place) = place {
            exercise.place = place;
        }
        change(store, &mut exercise, &fields)?;
        let result = match (row.get("result"), old) {
            (None, Some(old)) => old.result,
            _ => read_result(&row["result"])?,
        };
        let seconds = match (row.get("seconds"), old) {
            (None, Some(old)) => old.seconds,
            _ => read_seconds(&row["seconds"])?,
        };
        let cause = match (row.get("cause"), old) {
            (None, Some(old)) => old.cause.clone().filter(|_| result == Outcome::Wrong),
            _ => read_cause(&row["cause"], result)?,
        };
        check_text(&exercise, result == Outcome::Wrong)?;
        attempts.push(Attempt {
            id,
            exercise_id: exercise_id.clone(),
            log_id: Some(of.log.into()),
            date: of.date,
            order,
            result,
            origin: Origin::Log,
            seconds,
            cause,
            other: old.map(|old| old.other.clone()).unwrap_or_default(),
        });
        exercises.insert(exercise_id, exercise);
    }
    let topics = exercises.values().flat_map(|exercise| exercise.topics.iter().cloned()).collect();
    let mut changes: Vec<Change> = exercises
        .into_values()
        .filter(|exercise| store.exercises().get(&exercise.id) != Some(exercise))
        .map(Change::put)
        .collect();
    changes.extend(problems::changes(store, &moved_problems(store, of, moved, &attempts), texts));
    let gone = before.iter().filter(|old| !attempts.iter().any(|attempt| attempt.id == old.id));
    changes.extend(gone.map(|old| Change::Delete(Kind::Attempt, old.id.clone())));
    let count = attempts.len();
    let changed = attempts.into_iter().filter(|attempt| store.attempts().get(&attempt.id) != Some(attempt));
    changes.extend(changed.map(Change::put));
    Ok(Rows { changes, topics, count })
}

/// The moves of the problems of wrong numbers to the right ones. An exercise that keeps a try keeps its
/// problem too.
fn moved_problems(store: &Store, of: &RowsOf, moved: Vec<(String, String)>, attempts: &[Attempt]) -> Vec<(String, String)> {
    let others = store.attempts().values().filter(|attempt| attempt.log_id.as_deref() != Some(of.log));
    let stayed = attempts.iter().filter(|attempt| store.attempts().get(&attempt.id).is_some_and(|old| old.exercise_id == attempt.exercise_id));
    let kept: HashSet<&str> = others.chain(stayed).map(|attempt| attempt.exercise_id.as_str()).collect();
    moved.into_iter().filter(|(old, _)| !kept.contains(old.as_str())).collect()
}

/// Changes an exercise and returns its ID. Another place gives another ID, and the attempts move
/// with it. With `join`, the exercise at the new place gets the attempts and the problem.
pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<String> {
    let (exercise, attempts): (Exercise, Vec<Attempt>) = {
        let tried = find(store, id)?;
        (tried.exercise.clone(), tried.attempts.into_iter().cloned().collect())
    };
    let mut changed = exercise.clone();
    change(store, &mut changed, body)?;
    // The question of a card is its place, and `cards.rs` changes it.
    let place = match body.get("where").filter(|place| !place.is_null() && !exercise.is_card()) {
        Some(value) => read_place(store, value, exercise.place.resource_id.as_deref())?,
        None => exercise.place.clone(),
    };
    let has_wrong = attempts.iter().any(|attempt| attempt.result == Outcome::Wrong);
    let target = match (&place.resource_id, place.number) {
        (Some(resource), Some(number)) => Place::exercise_id(resource, place.section_id.as_deref(), number),
        _ if exercise.place.number.is_none() => exercise.id.clone(),
        _ => new_id(),
    };
    changed.place = place;
    check_text(&changed, has_wrong)?;
    let texts = problems::read(body)?.map(|text| (target.clone(), text)).into_iter().collect();
    if target == exercise.id {
        let mut changes = problems::changes(store, &[], texts);
        changes.push(Change::put(changed));
        store.apply(changes)?;
        return Ok(target);
    }
    // Another exercise can get the old number, and it has another problem.
    let mut changes = problems::changes(store, &[(exercise.id, target.clone())], texts);
    if check(store, &target).is_ok() {
        if body["join"] != true {
            let message = "Another exercise already has this number";
            return Err(Error::new("stem.exerciseExists", 409, message));
        }
    } else {
        changed.id = target.clone();
        changes.push(Change::put(changed));
    }
    changes.extend(attempts.into_iter().map(|attempt| {
        Change::put(Attempt { exercise_id: target.clone(), ..attempt })
    }));
    store.apply(changes)?;
    Ok(target)
}

/// Deletes all attempts of an exercise, and its problem. A card without its answer is no card, so it
/// goes too.
pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    let exercise = known(store, id)?;
    let attempts = store.attempts().values().filter(|attempt| attempt.exercise_id == id);
    let mut changes: Vec<Change> = attempts.map(|attempt| Change::Delete(Kind::Attempt, attempt.id.clone())).collect();
    changes.extend(problems::removals(store, id));
    if exercise.is_card() {
        changes.push(Change::put(Exercise { answer: None, ..exercise.clone() }));
    }
    store.apply(changes)
}

/// Adds an attempt that belongs to no log, such as an answer on the review screen. Returns its ID.
pub fn add_attempt(store: &mut Store, id: &str, body: &Value, operation: Option<&str>) -> Result<String> {
    let exercise = known(store, id)?;
    let attempt_id = operation.map_or_else(new_id, |key| id_of(&format!("attempt/{key}")));
    if store.attempts().contains_key(&attempt_id) {
        return Ok(attempt_id);
    }
    let attempt = read_attempt(exercise, attempt_id.clone(), body)?;
    store.apply(vec![Change::put(attempt)])?;
    Ok(attempt_id)
}

/// Reads an attempt without a log.
fn read_attempt(exercise: &Exercise, id: String, body: &Value) -> Result<Attempt> {
    let result = read_result(&body["result"])?;
    check_text(exercise, result == Outcome::Wrong)?;
    Ok(Attempt {
        id,
        exercise_id: exercise.id.clone(),
        log_id: None,
        date: if body["date"].is_null() { Utc::now() } else { input::date(&body["date"])? },
        order: 0,
        result,
        origin: Origin::Review,
        seconds: read_seconds(&body["seconds"])?,
        cause: read_cause(&body["cause"], result)?,
        other: Default::default(),
    })
}

/// Adds the first attempt of a number of a section, which belongs to no log. The exercise gets the
/// topics of its section. Returns the IDs of the exercise and of the attempt.
pub fn add_first(store: &mut Store, body: &Value, operation: Option<&str>) -> Result<(String, String)> {
    let place = read_place(store, &body["where"], None)?;
    let (Some(resource), Some(section), Some(number)) = (&place.resource_id, &place.section_id, place.number) else {
        return Err(Error::invalid("where"));
    };
    let id = Place::exercise_id(resource, Some(section), number);
    // Another window or computer can have a try by now.
    if check(store, &id).is_ok() {
        let attempt = add_attempt(store, &id, body, operation)?;
        return Ok((id, attempt));
    }
    let topics = resources::topics_of_number(store, section, number)?;
    if topics.is_empty() {
        return Err(topic_required());
    }
    let exercise = new_exercise(id.clone(), place, topics);
    let attempt_id = operation.map_or_else(new_id, |key| id_of(&format!("attempt/{key}")));
    let attempt = read_attempt(&exercise, attempt_id.clone(), body)?;
    store.apply(vec![Change::put(exercise), Change::put(attempt)])?;
    Ok((id, attempt_id))
}

/// Changes the result, the time, or the cause of an attempt. Returns its exercise.
pub fn update_attempt(store: &mut Store, id: &str, body: &Value) -> Result<String> {
    let mut attempt = store.attempts().get(id).cloned().ok_or_else(attempt_not_found)?;
    if let Some(value) = body.get("result") {
        attempt.result = read_result(value)?;
    }
    if let Some(value) = body.get("seconds") {
        attempt.seconds = read_seconds(value)?;
    }
    attempt.cause = match body.get("cause") {
        Some(value) => read_cause(value, attempt.result)?,
        None => attempt.cause.filter(|_| attempt.result == Outcome::Wrong),
    };
    let exercise = store.exercises().get(&attempt.exercise_id).ok_or_else(not_found)?;
    check_text(exercise, attempt.result == Outcome::Wrong)?;
    let exercise = exercise.id.clone();
    store.apply(vec![Change::put(attempt)])?;
    Ok(exercise)
}

/// Takes an attempt back. Without its last attempt, the exercise goes, and its problem too. A card
/// stays, and is new again.
pub fn delete_attempt(store: &mut Store, id: &str) -> Result<()> {
    let exercise = store.attempts().get(id).ok_or_else(attempt_not_found)?.exercise_id.clone();
    let mut changes = vec![Change::Delete(Kind::Attempt, id.into())];
    if store.attempts().values().filter(|attempt| attempt.exercise_id == exercise).count() == 1 {
        changes.extend(problems::removals(store, &exercise));
    }
    store.apply(changes)
}
