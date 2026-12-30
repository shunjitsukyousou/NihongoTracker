//! The conquest of a quiz: a card that is right at the first try stays out until the owner starts again.
//! Nothing keeps the open cards. The reports of a round give them, so a deleted report opens its cards,
//! and a new card is open at once.
use std::collections::{BTreeSet, HashSet};

use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::quizzes::{cards, reports_of};
use crate::store::{Kind, Store};

/// The deck and the question of a card.
type Card<'a> = (Option<&'a str>, Option<&'a str>);

fn card(value: &Value) -> Card<'_> {
    (value["deckId"].as_str(), value["question"].as_str())
}

pub fn is_first_try(answer: &Value) -> bool {
    answer["right"] == true && answer["tries"] == 1
}

/// The number of cards with a right first try after this report, and the number of all cards.
pub fn progress(report: &Value) -> (u64, u64) {
    let new = report["answers"].as_array().into_iter().flatten().filter(|answer| is_first_try(answer)).count() as u64;
    (report["conquered"].as_u64().unwrap_or(0) + new, report["total"].as_u64().unwrap_or(1))
}

/// What is right at the first try in the newest round of `reports`, which are the ones of the same decks.
/// A quiz of the app makes new problems, so it counts as one card, by its ID.
fn conquered<'a>(reports: &[&'a Value]) -> (HashSet<Card<'a>>, BTreeSet<&'a str>) {
    let own = reports.iter().filter(|report| report["round"] == reports[0]["round"]);
    let answers = own.flat_map(|report| report["answers"].as_array().into_iter().flatten()).filter(|answer| is_first_try(answer));
    let (generated, saved): (Vec<&Value>, Vec<&Value>) = answers.partition(|answer| answer["generated"] == true);
    (saved.into_iter().map(card).collect(), generated.into_iter().filter_map(|answer| answer["deckId"].as_str()).collect())
}

/// The state of a round. Only the page knows the quizzes of the app, so it adds them to the numbers.
struct State<'a> {
    total: usize,
    open: Vec<Value>,
    generators: BTreeSet<&'a str>,
}

fn state<'a>(store: &Store, ids: &[&str], reports: &[&'a Value]) -> Result<State<'a>> {
    let own: Vec<&str> = ids.iter().copied().filter(|id| store.document(Kind::QuizDeck, id).is_some()).collect();
    let mut open = match cards(store, &own)? {
        Value::Array(cards) => cards,
        _ => Vec::new(),
    };
    let total = open.len();
    let (done, generators) = conquered(reports);
    open.retain(|value| !done.contains(&card(value)));
    Ok(State { total, open, generators })
}

fn conquest_reports<'a>(store: &'a Store, channel: &str) -> Vec<&'a Value> {
    reports_of(store, channel).into_iter().filter(|report| report["kind"] == "conquest").collect()
}

/// The open cards of the round of some decks, and the quizzes of the app that are done. `round` is null
/// when the next quiz starts a new one, which `is_restart` asks for.
pub fn conquest(store: &Store, channel: &str, ids: &[&str], is_restart: bool) -> Result<Value> {
    // The order of the decks decides which one gives a card that two decks have.
    let ids: BTreeSet<&str> = ids.iter().copied().collect();
    let ids: Vec<&str> = ids.into_iter().collect();
    if ids.is_empty() {
        return Err(ApiError::invalid("Validation Error: deck"));
    }
    let mut reports = if is_restart { Vec::new() } else { conquest_reports(store, channel) };
    reports.retain(|report| report["decks"] == json!(ids));
    let State { total, open, generators } = state(store, &ids, &reports)?;
    let round = reports.first().map(|newest| &newest["round"]);
    Ok(json!({ "round": round, "total": total, "cards": open, "generators": generators }))
}

/// The newest round of each conquest of a channel, the last played one first.
pub fn conquests(store: &Store, channel: &str) -> Result<Value> {
    let mut groups: Vec<(&Value, Vec<&Value>)> = Vec::new();
    for report in conquest_reports(store, channel) {
        match groups.iter_mut().find(|(decks, _)| **decks == report["decks"]) {
            Some((_, reports)) => reports.push(report),
            None => groups.push((&report["decks"], vec![report])),
        }
    }
    let view = |(decks, reports): (&Value, Vec<&Value>)| {
        let ids: Vec<&str> = decks.as_array().into_iter().flatten().filter_map(Value::as_str).collect();
        let State { total, open, generators } = state(store, &ids, &reports)?;
        let newest = reports[0];
        Ok(json!({
            "decks": ids, "title": newest["title"], "total": total, "conquered": total - open.len(), "generators": generators,
            "lastAt": newest["endedAt"],
        }))
    };
    groups.into_iter().map(view).collect()
}
