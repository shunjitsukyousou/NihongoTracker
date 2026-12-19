//! Anki decks that count toward a language. AnkiConnect, an add-on of Anki, gives the decks and the
//! time of their reviews. The owner logs this time by hand, so a deck keeps the ID of the newest
//! review that a log or a skip covers.
use std::collections::BTreeMap;
use std::time::Duration;

use chrono::Utc;
use reqwest::Client;
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::languages;
use crate::log::{date_text, new_id};
use crate::store::{Change, Kind, Store};

pub const DEFAULT_URL: &str = "http://127.0.0.1:8765";
/// AnkiConnect answers at once while Anki is open. A long wait means that Anki is busy or closed.
const TIMEOUT: Duration = Duration::from_secs(5);
const VERSION: i64 = 6;
const MAX_NAME: usize = 200;
const MAX_DECKS: usize = 100;
/// The columns of a row of `cardReviews`.
const REVIEW_ID: usize = 0;
const REVIEW_TIME: usize = 7;

fn unavailable(message: impl Into<String>) -> ApiError {
    ApiError::new("ankiConnect.unavailable", 502, message)
}

fn not_found() -> ApiError {
    ApiError::new("ankiDeck.notFound", 404, "Deck not found")
}

pub struct AnkiConnect {
    url: String,
    /// The API key of AnkiConnect, when its settings require one.
    key: Option<String>,
    http: Client,
}

impl AnkiConnect {
    /// An empty address turns AnkiConnect off, as in the tests that do not need it.
    pub fn new(url: &str, key: Option<String>) -> Self {
        // AnkiConnect is on this computer, so a proxy of the system must not get the requests.
        let http = Client::builder().timeout(TIMEOUT).no_proxy().build();
        let url = url.trim_end_matches('/').into();
        Self { url, key, http: http.expect("the settings of the client are valid") }
    }

    /// Each action of `multi` needs its own version and key.
    fn request(&self, action: &str, params: Value) -> Value {
        let mut request = json!({ "action": action, "version": VERSION, "params": params });
        if let Some(key) = &self.key {
            request["key"] = json!(key);
        }
        request
    }

    async fn call(&self, action: &str, params: Value) -> Result<Value> {
        if self.url.is_empty() {
            return Err(unavailable("AnkiConnect has no address"));
        }
        let body = self.request(action, params);
        let response = self.http.post(&self.url).json(&body).send().await.map_err(|error| unavailable(error.to_string()))?;
        let answer: Value = response.json().await.map_err(|error| unavailable(error.to_string()))?;
        read_answer(answer)
    }

    pub async fn deck_names(&self) -> Result<Vec<String>> {
        let names = self.call("deckNames", json!({})).await?;
        let mut names: Vec<String> = names.as_array().into_iter().flatten().filter_map(|name| name.as_str().map(String::from)).collect();
        names.sort();
        Ok(names)
    }

    /// The reviews after `since` of each deck in `decks`, in one request.
    async fn reviews(&self, decks: &[(String, i64)]) -> Result<Vec<Value>> {
        if decks.is_empty() {
            return Ok(Vec::new());
        }
        let actions: Vec<Value> = decks
            .iter()
            .map(|(deck, since)| self.request("cardReviews", json!({ "deck": deck, "startID": since })))
            .collect();
        let results = self.call("multi", json!({ "actions": actions })).await?;
        results.as_array().cloned().into_iter().flatten().map(read_answer).collect()
    }
}

/// Version 6 of AnkiConnect puts the result and the error in an object. `multi` does the same for
/// each action.
fn read_answer(answer: Value) -> Result<Value> {
    if !answer.is_object() {
        return Ok(answer);
    }
    match answer["error"].as_str() {
        Some(error) => Err(unavailable(error)),
        None => Ok(answer["result"].clone()),
    }
}

/// The reviews that no log covers yet.
#[derive(Default, Debug, PartialEq)]
pub struct Pending {
    pub reviews: u64,
    /// Milliseconds.
    pub time: i64,
    /// The ID of the newest review. A log of this time covers all reviews up to it.
    pub until: i64,
}

impl Pending {
    fn add(&mut self, rows: &Value) {
        for row in rows.as_array().into_iter().flatten() {
            let (Some(id), Some(time)) = (row[REVIEW_ID].as_i64(), row[REVIEW_TIME].as_i64()) else { continue };
            // Anki writes a manual change of the due date as a review without time.
            if time > 0 {
                self.reviews += 1;
                self.time += time;
            }
            self.until = self.until.max(id);
        }
    }

    fn view(&self) -> Value {
        json!({ "reviews": self.reviews, "time": self.time, "until": self.until })
    }
}

/// The deck and its subdecks, because `cardReviews` reads only the cards of one deck.
fn deck_family<'a>(deck: &'a str, names: &'a [String]) -> impl Iterator<Item = &'a String> {
    let prefix = format!("{deck}::");
    names.iter().filter(move |name| *name == deck || name.starts_with(&prefix))
}

fn decks(store: &Store) -> Vec<Value> {
    let mut decks: Vec<Value> = store.documents(Kind::AnkiDeck).cloned().collect();
    decks.sort_by(|a, b| a["name"].as_str().cmp(&b["name"].as_str()));
    decks
}

/// The attached decks, the decks of Anki, and the time to log. The time is null for a deck that
/// Anki does not have, and for all decks while Anki does not answer.
pub async fn overview(anki: &AnkiConnect, attached: Vec<Value>) -> Value {
    let names = match anki.deck_names().await {
        Ok(names) => names,
        Err(error) => {
            let decks: Vec<Value> = attached.into_iter().map(|deck| with_pending(deck, None, None)).collect();
            return json!({ "connected": false, "error": error.message, "ankiDecks": [], "decks": decks });
        }
    };
    let mut requests = Vec::new();
    for deck in &attached {
        let since = deck["loggedUntil"].as_i64().unwrap_or_default();
        let name = deck["name"].as_str().unwrap_or_default();
        requests.extend(deck_family(name, &names).map(|name| (name.clone(), since)));
    }
    let rows = match anki.reviews(&requests).await {
        Ok(rows) => rows,
        Err(error) => {
            let decks: Vec<Value> = attached.into_iter().map(|deck| with_pending(deck, Some(&names), None)).collect();
            return json!({ "connected": false, "error": error.message, "ankiDecks": names, "decks": decks });
        }
    };
    let mut pending: BTreeMap<&str, Pending> = BTreeMap::new();
    for ((name, _), rows) in requests.iter().zip(&rows) {
        pending.entry(name).or_default().add(rows);
    }
    let decks: Vec<Value> = attached
        .into_iter()
        .map(|deck| {
            let name = deck["name"].as_str().unwrap_or_default().to_string();
            let mut total = Pending { until: deck["loggedUntil"].as_i64().unwrap_or_default(), ..Pending::default() };
            for member in deck_family(&name, &names) {
                if let Some(part) = pending.get(member.as_str()) {
                    total.reviews += part.reviews;
                    total.time += part.time;
                    total.until = total.until.max(part.until);
                }
            }
            with_pending(deck, Some(&names), Some(total))
        })
        .collect();
    json!({ "connected": true, "error": null, "ankiDecks": names, "decks": decks })
}

fn with_pending(mut deck: Value, names: Option<&[String]>, pending: Option<Pending>) -> Value {
    let name = deck["name"].as_str().unwrap_or_default();
    deck["found"] = match names {
        Some(names) => json!(names.iter().any(|known| known == name)),
        None => Value::Null,
    };
    deck["pending"] = pending.filter(|_| deck["found"] == true).map_or(Value::Null, |pending| pending.view());
    deck
}

pub fn attached(store: &Store) -> Vec<Value> {
    decks(store)
}

fn read_language(store: &Store, body: &Value) -> Result<String> {
    match languages::read(body)? {
        Some(code) => Ok(code),
        None => Ok(languages::of_user(store).swap_remove(0)),
    }
}

fn read_time(value: &Value) -> Result<Option<i64>> {
    match value {
        Value::Null => Ok(None),
        value => value.as_i64().filter(|time| *time >= 0).map(Some).ok_or_else(|| ApiError::invalid("Validation Error: until")),
    }
}

/// Attaches a deck. Its time counts from `since` (a time in milliseconds), or else from now.
pub fn attach(store: &mut Store, body: &Value) -> Result<Value> {
    let name = body["name"].as_str().map(str::trim).unwrap_or_default().to_string();
    if name.is_empty() || name.chars().count() > MAX_NAME {
        return Err(ApiError::new("ankiDeck.invalid", 400, "Select a deck").params(json!({ "max": MAX_NAME })));
    }
    if store.documents(Kind::AnkiDeck).any(|deck| deck["name"] == name.as_str()) {
        return Err(ApiError::new("ankiDeck.exists", 409, "This deck is already attached"));
    }
    if store.documents(Kind::AnkiDeck).count() >= MAX_DECKS {
        return Err(ApiError::new("ankiDeck.tooMany", 400, "Too many decks").params(json!({ "max": MAX_DECKS })));
    }
    let language = read_language(store, body)?;
    let now = Utc::now();
    let since = read_time(&body["since"])?.unwrap_or(now.timestamp_millis());
    let id = new_id();
    let deck = json!({
        "_id": id, "name": name, "language": language, "loggedUntil": since,
        "createdAt": date_text(&now), "updatedAt": date_text(&now),
    });
    store.apply(vec![Change::Put(Kind::AnkiDeck, id, deck.clone())])?;
    Ok(deck)
}

/// Changes the language of a deck, or the newest review that the logs cover.
pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<Value> {
    let mut deck = store.document(Kind::AnkiDeck, id).cloned().ok_or_else(not_found)?;
    if !body["language"].is_null() {
        deck["language"] = json!(read_language(store, body)?);
    }
    if let Some(until) = read_time(&body["loggedUntil"])? {
        deck["loggedUntil"] = json!(until);
    }
    deck["updatedAt"] = json!(date_text(&Utc::now()));
    store.apply(vec![Change::Put(Kind::AnkiDeck, id.into(), deck.clone())])?;
    Ok(deck)
}

/// Removes a deck. Its logs stay.
pub fn detach(store: &mut Store, id: &str) -> Result<()> {
    if store.document(Kind::AnkiDeck, id).is_none() {
        return Err(not_found());
    }
    store.apply(vec![Change::Delete(Kind::AnkiDeck, id.into())])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds_the_time_of_reviews_with_time() {
        let mut pending = Pending::default();
        pending.add(&json!([[10, 1, 0, 3, 1, 0, 2500, 4000, 1], [12, 2, 0, 1, 0, 0, 0, 0, 4], [11, 3, 0, 3, 1, 0, 2500, 1500, 1]]));
        assert_eq!(pending, Pending { reviews: 2, time: 5500, until: 12 });
    }

    #[test]
    fn finds_subdecks() {
        let names: Vec<String> = ["日本語", "日本語::Kanji", "日本語2", "Other"].map(String::from).into();
        let family: Vec<&String> = deck_family("日本語", &names).collect();
        assert_eq!(family, ["日本語", "日本語::Kanji"]);
    }
}
