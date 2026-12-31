//! The problems of the exercises: what a problem says, and photos of it and of the work of the user.
//! This crate keeps the records, and the host keeps the files of the photos.
//!
//! A problem belongs to a number, so it stays when the exercise has no try. It goes when the user
//! deletes the exercise itself.
use std::collections::{BTreeMap, HashMap, HashSet};

use chrono::Utc;
use serde_json::{json, Value};

use crate::error::{Error, Result};
use crate::exercises;
use crate::input;
use crate::model::{id_of, new_id, Photo, Problem};
use crate::store::{Change, Kind, Store};
use crate::views::PHOTO_KINDS;

/// The largest file. The frontend makes photos much smaller before it sends them.
pub const MAX_BYTES: usize = 8 * 1024 * 1024;
const MAX_PHOTOS: usize = 12;
const MAX_TEXT: usize = 10_000;

/// What the problem of an exercise says, or an empty text.
pub fn text<'a>(store: &'a Store, exercise: &str) -> &'a str {
    store.problems().get(exercise).map(|problem| problem.text.as_str()).unwrap_or_default()
}

/// The text that a request sends, or `None` when it does not change the text.
pub fn read(body: &Value) -> Result<Option<String>> {
    body.get("problem").map(|value| Ok(input::text(value, "problem", MAX_TEXT)?.unwrap_or_default())).transpose()
}

fn write(store: &Store, exercise: &str, new: String) -> Option<Change> {
    if new == text(store, exercise) {
        None
    } else if new.is_empty() {
        Some(Change::Delete(Kind::Problem, exercise.into()))
    } else {
        let other = store.problems().get(exercise).map(|old| old.other.clone()).unwrap_or_default();
        Some(Change::put(Problem { id: exercise.into(), text: new, other }))
    }
}

/// Both texts, without a repeat.
pub fn joined(text: &str, other: &str) -> String {
    match (text.contains(other), other.contains(text)) {
        (true, _) => text.into(),
        (_, true) => other.into(),
        _ => format!("{text}\n\n{other}"),
    }
}

/// The changes that write new texts and move problems to other exercises, with their photos. A move
/// gives both IDs. `texts` has the texts of the request, by the ID after the move. A problem that
/// arrives at an exercise joins the one that stays there, so no text goes away.
pub fn changes(store: &Store, moves: &[(String, String)], mut texts: BTreeMap<String, String>) -> Vec<Change> {
    let left: HashSet<&String> = moves.iter().map(|(from, _)| from).collect();
    let mut found: BTreeMap<&String, String> = left.iter().map(|from| (*from, String::new())).collect();
    let mut changes = Vec::new();
    for (from, to) in moves {
        let own = found.entry(to).or_insert_with(|| text(store, to).into());
        *own = joined(own, &texts.remove(to).unwrap_or_else(|| text(store, from).into()));
        changes.extend(of(store, from).map(|photo| Change::put(Photo { exercise_id: to.clone(), ..photo.clone() })));
    }
    let found = found.into_iter().map(|(id, text)| (id.clone(), text));
    changes.extend(texts.into_iter().chain(found).filter_map(|(id, text)| write(store, &id, text)));
    changes
}

/// The changes that remove the problem of an exercise.
pub fn removals(store: &Store, exercise: &str) -> Vec<Change> {
    let photos = of(store, exercise).map(|photo| Change::Delete(Kind::Photo, photo.id.clone()));
    photos.chain(write(store, exercise, String::new())).collect()
}

/// The changes that bring back what a backup has of a problem and the app does not have.
pub fn missing(store: &Store, backup: &Store, exercise: &str) -> Vec<Change> {
    let photos = of(backup, exercise).filter(|photo| !store.photos().contains_key(&photo.id)).cloned().map(Change::put);
    let own = text(store, exercise);
    let text = if own.is_empty() { text(backup, exercise) } else { own };
    photos.chain(write(store, exercise, text.into())).collect()
}

/// The photos of each exercise, oldest first.
pub fn photos(store: &Store) -> HashMap<&str, Vec<&Photo>> {
    let mut found: HashMap<&str, Vec<&Photo>> = HashMap::new();
    for photo in store.photos().values() {
        found.entry(&photo.exercise_id).or_default().push(photo);
    }
    found.values_mut().for_each(|own| own.sort_by_key(|photo| (photo.created_at, &photo.id)));
    found
}

fn of<'a>(store: &'a Store, exercise: &'a str) -> impl Iterator<Item = &'a Photo> {
    store.photos().values().filter(move |photo| photo.exercise_id == exercise)
}

fn id_for(operation: Option<&str>) -> String {
    operation.map_or_else(new_id, |key| id_of(&format!("photo/{key}")))
}

/// Tells whether the exercise needs the new photo. A repeated request has its photo already.
pub fn is_new_photo(store: &Store, exercise: &str, kind: &str, operation: Option<&str>) -> Result<bool> {
    exercises::check(store, exercise)?;
    input::choice(&json!(kind), "kind", &PHOTO_KINDS)?;
    if store.photos().contains_key(&id_for(operation)) {
        return Ok(false);
    }
    if of(store, exercise).count() >= MAX_PHOTOS {
        let message = format!("An exercise can have at most {MAX_PHOTOS} photos");
        return Err(Error::new("stem.tooManyPhotos", 400, message).params(json!({ "max": MAX_PHOTOS })));
    }
    Ok(true)
}

/// Adds a photo whose file the host saved at `url`.
pub fn add_photo(store: &mut Store, exercise: &str, kind: &str, url: String, operation: Option<&str>) -> Result<()> {
    // The exercise can go while the host writes the file. The host then removes the unused file later.
    if !is_new_photo(store, exercise, kind, operation)? {
        return Ok(());
    }
    let photo = Photo {
        id: id_for(operation),
        exercise_id: exercise.into(),
        kind: kind.into(),
        url,
        created_at: Utc::now(),
        other: Default::default(),
    };
    store.apply(vec![Change::put(photo)])
}

pub fn delete_photo(store: &mut Store, id: &str) -> Result<()> {
    if !store.photos().contains_key(id) {
        return Err(Error::new("stem.photoNotFound", 404, "Photo not found"));
    }
    store.apply(vec![Change::Delete(Kind::Photo, id.into())])
}
