//! The conquest of a quiz: a card that is right at the first try stays out until the owner starts again.
//! Nothing keeps the open cards. The reports of a round give them, so a deleted report opens its cards,
//! and a new card is open at once.
use std::collections::{BTreeSet, HashSet};

use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::quizzes::{cards, deck_names, reports_of};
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

/// The cards that a round has already. `reports` are the ones of the same decks.
fn conquered<'a>(reports: &[&'a Value], round: &Value) -> HashSet<Card<'a>> {
    let own = reports.iter().filter(|report| report["round"] == *round);
    own.flat_map(|report| report["answers"].as_array().into_iter().flatten()).filter(|answer| is_first_try(answer)).map(card).collect()
}

fn state(store: &Store, ids: &[&str], reports: &[&Value]) -> Result<(usize, Vec<Value>)> {
    let Value::Array(all) = cards(store, ids)? else { return Ok((0, Vec::new())) };
    let total = all.len();
    let done = reports.first().map(|newest| conquered(reports, &newest["round"])).unwrap_or_default();
    Ok((total, all.into_iter().filter(|value| !done.contains(&card(value))).collect()))
}

fn conquest_reports<'a>(store: &'a Store, channel: &str) -> Vec<&'a Value> {
    reports_of(store, channel).into_iter().filter(|report| report["kind"] == "conquest").collect()
}

/// The open cards of the round of some decks. `round` is null when the next quiz starts a new one, which
/// `is_restart` asks for.
pub fn conquest(store: &Store, ids: &[&str], is_restart: bool) -> Result<Value> {
    // The order of the decks decides which one gives a card that two decks have.
    let ids: BTreeSet<&str> = ids.iter().copied().collect();
    let ids: Vec<&str> = ids.into_iter().collect();
    let first = ids.first().ok_or_else(|| ApiError::invalid("Validation Error: deck"))?;
    let channel = store.document(Kind::QuizDeck, first).and_then(|deck| deck["channel"].as_str()).unwrap_or_default();
    let mut reports = if is_restart { Vec::new() } else { conquest_reports(store, channel) };
    reports.retain(|report| report["decks"] == json!(ids));
    let (total, open) = state(store, &ids, &reports)?;
    let round = reports.first().map(|newest| &newest["round"]);
    Ok(json!({ "round": round, "total": total, "conquered": total - open.len(), "cards": open }))
}

/// The newest round of each conquest of a channel, the last played one first. One without its decks or
/// without cards is left out.
pub fn conquests(store: &Store, channel: &str) -> Value {
    let mut groups: Vec<(&Value, Vec<&Value>)> = Vec::new();
    for report in conquest_reports(store, channel) {
        match groups.iter_mut().find(|(decks, _)| **decks == report["decks"]) {
            Some((_, reports)) => reports.push(report),
            None => groups.push((&report["decks"], vec![report])),
        }
    }
    let view = |(decks, reports): (&Value, Vec<&Value>)| {
        let ids: Vec<&str> = decks.as_array()?.iter().filter_map(Value::as_str).collect();
        let (total, open) = state(store, &ids, &reports).ok().filter(|(total, _)| *total > 0)?;
        let newest = reports[0];
        Some(json!({
            "decks": ids, "names": deck_names(store, &ids), "title": newest["title"], "total": total,
            "conquered": total - open.len(), "lastAt": newest["endedAt"],
        }))
    };
    groups.into_iter().filter_map(view).collect()
}
