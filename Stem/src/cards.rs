//! Formula cards. A card is an exercise with an answer, and its question is the text of its place. So
//! its tries count in the accuracy, the number of exercises, and the XP like the ones of an exercise.
//!
//! A card differs in three ways. It exists for the user before its first try, it comes back also after
//! right tries only, and its tries never make a skill solid.
use std::collections::HashMap;

use chrono::Utc;
use serde_json::Value;

use crate::error::{Error, Result};
use crate::exercises::{self, Tried, MAX_PLACE};
use crate::input;
use crate::model::{id_of, new_id, Exercise, Place};
use crate::reviews::Schedule;
use crate::store::{Change, Store};
use crate::topics::{self, Tree};
use crate::views::CardView;

const MAX_ANSWER: usize = 5000;

fn text_required() -> Error {
    Error::new("stem.cardTextRequired", 400, "Write a question and an answer")
}

fn find<'a>(store: &'a Store, id: &str) -> Result<&'a Exercise> {
    let card = store.exercises().get(id).filter(|exercise| exercise.is_card());
    card.ok_or_else(|| Error::new("stem.cardNotFound", 404, "Card not found"))
}

/// The cards without a try. They are due from their first day.
pub fn new_cards<'a>(store: &'a Store, tried: &[Tried]) -> Vec<&'a Exercise> {
    let mut found: Vec<&Exercise> = store.exercises().values().filter(|card| card.is_card() && !card.retired).collect();
    found.retain(|card| !tried.iter().any(|tried| tried.exercise.id == card.id));
    found
}

fn view(tree: &Tree, schedule: &Schedule, card: &Exercise, tried: Option<&Tried>) -> CardView {
    let due_on = match tried {
        Some(tried) => schedule.due_on(tried),
        None => (!card.retired).then(|| schedule.day_of(Utc::now())),
    };
    CardView {
        id: card.id.clone(),
        question: card.place.text.clone().unwrap_or_default(),
        answer: card.answer.clone().unwrap_or_default(),
        topics: tree.ids_of_record(&card.topics),
        retired: card.retired,
        tries: tried.map_or(0, |tried| tried.attempts.len()),
        last_result: tried.and_then(|tried| tried.attempts.last()).map(|attempt| attempt.result),
        due_on: due_on.map(|day| day.to_string()),
    }
}

/// The cards of a topic with the topics below it, or all cards, by their questions.
pub fn list(store: &Store, schedule: &Schedule, topic: Option<&str>) -> Vec<CardView> {
    let tree = Tree::new(store.topics());
    let tried = exercises::tried(store);
    let by_id: HashMap<&str, &Tried> = tried.iter().map(|tried| (tried.exercise.id.as_str(), tried)).collect();
    let mut found: Vec<&Exercise> = store.exercises().values().filter(|exercise| exercise.is_card()).collect();
    found.retain(|card| topic.is_none_or(|id| tree.with_above(&card.topics).contains(id)));
    found.sort_by_key(|card| (card.place.text.as_ref().map(|text| text.to_lowercase()), &card.id));
    found.iter().map(|card| view(&tree, schedule, card, by_id.get(card.id.as_str()).copied())).collect()
}

pub fn read_one(store: &Store, schedule: &Schedule, id: &str) -> Result<CardView> {
    let card = find(store, id)?;
    let tried = exercises::tried(store);
    let tried = tried.iter().find(|tried| tried.exercise.id == id);
    Ok(view(&Tree::new(store.topics()), schedule, card, tried))
}

fn change(store: &Store, card: &mut Exercise, body: &Value) -> Result<()> {
    if let Some(value) = body.get("question") {
        let text = input::text(value, "question", MAX_PLACE)?.ok_or_else(text_required)?;
        card.place = Place { text: Some(text), ..Place::default() };
    }
    if let Some(value) = body.get("answer") {
        card.answer = Some(input::text(value, "answer", MAX_ANSWER)?.ok_or_else(text_required)?);
    }
    if let Some(value) = body.get("topics") {
        card.topics = topics::read(store, value)?;
        if card.topics.is_empty() {
            return Err(Error::new("stem.cardTopicRequired", 400, "Select a topic for the card"));
        }
    }
    if let Some(value) = body.get("retired") {
        card.retired = input::flag(value, "retired")?;
    }
    Ok(())
}

/// Adds a card and returns its ID.
pub fn create(store: &mut Store, body: &Value, operation: Option<&str>) -> Result<String> {
    let id = operation.map_or_else(new_id, |key| id_of(&format!("card/{key}")));
    if store.exercises().contains_key(&id) {
        return Ok(id);
    }
    let mut card = exercises::new_exercise(id.clone(), Place::default(), Vec::new());
    // A missing field of a new card is an error.
    change(store, &mut card, &serde_json::json!({ "question": body["question"], "answer": body["answer"], "topics": body["topics"] }))?;
    store.apply(vec![Change::put(card)])?;
    Ok(id)
}

pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<()> {
    let mut card = find(store, id)?.clone();
    change(store, &mut card, body)?;
    store.apply(vec![Change::put(card)])
}
