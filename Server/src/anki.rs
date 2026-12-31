//! Anki decks that count toward a language. AnkiConnect, an add-on of Anki, gives the decks and the
//! time of their reviews. The owner logs this time, or `anki_log.rs` does it before the day ends, so a
//! deck keeps the ID of the newest review that a log or a skip covers.
use std::collections::{BTreeMap, HashSet};
use std::time::Duration;

use chrono::{DateTime, Utc};
use reqwest::Client;
use serde_json::{json, Value};

use crate::day::DayRule;
use crate::error::{ApiError, Result};
use crate::known_words::has_kanji;
use crate::languages;
use crate::log::{date_text, new_id};
use crate::store::{Change, Kind, Store};

pub const DEFAULT_URL: &str = "http://127.0.0.1:8765";
/// AnkiConnect answers at once while Anki is open. A long wait means that Anki is busy or closed.
const TIMEOUT: Duration = Duration::from_secs(5);
const VERSION: i64 = 6;
/// AnkiConnect answers only after the sync with AnkiWeb.
const SYNC_TIMEOUT: Duration = Duration::from_secs(120);
/// AnkiConnect gives this error when the owner does not use AnkiWeb.
const NO_ANKIWEB: &str = "auth not configured";
/// A deck can have many thousand notes.
pub(crate) const NOTES_TIMEOUT: Duration = Duration::from_secs(60);
pub(crate) const NOTES_IN_REQUEST: usize = 500;
/// The notes that show the fields of a deck.
const SAMPLE: usize = 12;
/// The interval in days that makes a card mature in Anki.
const MATURE_DAYS: i64 = 21;
/// A longer text is a sentence.
const MAX_WORD: usize = 20;
/// The HTML tags that start a line. The other ones can be inside a word.
const LINE_TAGS: [&str; 4] = ["br", "div", "p", "li"];
/// The usual names of the field with the word.
const WORD_FIELDS: [&str; 8] = ["expression", "word", "vocab", "vocabulary", "vocabkanji", "vocabulary-kanji", "targetword", "kanji"];
const MAX_NAME: usize = 200;
const MAX_DECKS: usize = 100;
/// The columns of a row of `cardReviews`.
const REVIEW_ID: usize = 0;
const REVIEW_TIME: usize = 7;

/// The code of the error while Anki is closed or busy.
pub const UNAVAILABLE: &str = "ankiConnect.unavailable";

fn unavailable(message: impl Into<String>) -> ApiError {
    ApiError::new(UNAVAILABLE, 502, message)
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
    pub(crate) fn request(&self, action: &str, params: Value) -> Value {
        let mut request = json!({ "action": action, "version": VERSION, "params": params });
        if let Some(key) = &self.key {
            request["key"] = json!(key);
        }
        request
    }

    async fn call(&self, action: &str, params: Value) -> Result<Value> {
        self.call_within(TIMEOUT, action, params).await
    }

    pub(crate) async fn call_within(&self, time: Duration, action: &str, params: Value) -> Result<Value> {
        if self.url.is_empty() {
            return Err(unavailable("AnkiConnect has no address"));
        }
        let body = self.request(action, params);
        let response = self.http.post(&self.url).json(&body).timeout(time).send().await.map_err(|error| unavailable(error.to_string()))?;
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

    /// The reviews after `loggedUntil` of the attached decks, as lists of rows with the index of their deck.
    pub async fn unlogged(&self, attached: &[Value]) -> Result<Vec<(usize, Value)>> {
        let names = self.deck_names().await?;
        self.reviews_of(attached, &names).await
    }

    async fn reviews_of(&self, attached: &[Value], names: &[String]) -> Result<Vec<(usize, Value)>> {
        let owners = owners(attached, names);
        let requests: Vec<(String, i64)> = owners
            .iter()
            .map(|(name, index)| ((*name).clone(), attached[*index]["loggedUntil"].as_i64().unwrap_or_default()))
            .collect();
        let rows = self.reviews(&requests).await?;
        Ok(owners.into_iter().map(|(_, index)| index).zip(rows).collect())
    }

    /// Syncs Anki with AnkiWeb, so the reviews of a phone arrive. Without an account there is nothing to sync.
    pub async fn sync(&self) -> Result<()> {
        match self.call_within(SYNC_TIMEOUT, "sync", json!({})).await {
            Err(error) if error.message.contains(NO_ANKIWEB) => Ok(()),
            answer => answer.map(drop),
        }
    }

    /// Whether AnkiConnect is on this computer. Only then can the app open Anki.
    pub fn is_here(&self) -> bool {
        let url = reqwest::Url::parse(&self.url).ok();
        url.and_then(|url| url.host_str().map(|host| ["127.0.0.1", "localhost", "[::1]"].contains(&host))).unwrap_or(false)
    }

    /// Whether nothing listens at the address. A busy Anki accepts the connection and answers late.
    pub async fn is_closed(&self) -> bool {
        self.http.get(&self.url).send().await.is_err_and(|error| error.is_connect())
    }
}

impl AnkiConnect {
    pub(crate) async fn notes(&self, query: &str) -> Result<Vec<i64>> {
        let found = self.call_within(NOTES_TIMEOUT, "findNotes", json!({ "query": query })).await?;
        Ok(found.as_array().into_iter().flatten().filter_map(Value::as_i64).collect())
    }

    async fn fields_of(&self, notes: &[i64]) -> Result<Vec<Value>> {
        let found = self.call_within(NOTES_TIMEOUT, "notesInfo", json!({ "notes": notes })).await?;
        Ok(found.as_array().into_iter().flatten().map(|note| note["fields"].clone()).collect())
    }

    /// The fields of the notes of a deck with an example, and the one that probably has the word.
    pub async fn fields(&self, deck: &str) -> Result<Value> {
        let notes = self.notes(&deck_query(deck)).await?;
        let step = notes.len().div_ceil(SAMPLE).max(1);
        let sample: Vec<i64> = notes.into_iter().step_by(step).collect();
        let mut fields: BTreeMap<(i64, String), String> = BTreeMap::new();
        for note in self.fields_of(&sample).await? {
            for (name, field) in note.as_object().into_iter().flatten() {
                let example = fields.entry((field["order"].as_i64().unwrap_or(0), name.clone())).or_default();
                if example.is_empty() {
                    *example = words(field["value"].as_str().unwrap_or_default()).swap_remove(0);
                }
            }
        }
        let usual = fields.keys().find(|(_, name)| WORD_FIELDS.contains(&name.to_lowercase().replace([' ', '_'], "").as_str()));
        let first = || fields.iter().find(|(_, example)| is_word(example)).map(|(key, _)| key);
        let suggested = usual.or_else(first).map(|(_, name)| name.clone());
        let views: Vec<Value> = fields
            .iter()
            .map(|((_, name), example)| json!({ "name": name, "example": example.chars().take(MAX_WORD * 2).collect::<String>() }))
            .collect();
        Ok(json!({ "fields": views, "suggested": suggested }))
    }

    /// The words with kanji on the mature cards of the Japanese decks that have a word field.
    pub async fn known_words(&self, attached: &[Value]) -> Result<HashSet<String>> {
        let names = self.deck_names().await?;
        let is_there = |deck: &&Value| names.iter().any(|name| deck["name"] == name.as_str());
        let decks: Vec<&Value> = attached.iter().filter(|deck| has_words(deck)).filter(is_there).collect();
        // Another profile of Anki can be open, and its words are not the ones of the owner.
        if decks.is_empty() {
            return Err(not_found());
        }
        let mut known = HashSet::new();
        for deck in decks {
            let (Some(name), Some(field)) = (deck["name"].as_str(), deck["wordField"].as_str()) else { continue };
            let mut query = format!("{} prop:ivl>={MATURE_DAYS}", deck_query(name));
            for other in attached.iter().filter_map(|other| other["name"].as_str()) {
                if other != name && in_family(name, other) {
                    query += &format!(" -{}", deck_query(other));
                }
            }
            for notes in self.notes(&query).await?.chunks(NOTES_IN_REQUEST) {
                for note in self.fields_of(notes).await? {
                    known.extend(words(note[field]["value"].as_str().unwrap_or_default()).into_iter().filter(|word| is_word(word)));
                }
            }
        }
        Ok(known)
    }
}

/// The search of Anki for a deck with its subdecks. The marks have a meaning in a search.
pub(crate) fn deck_query(name: &str) -> String {
    let name: String = name.chars().flat_map(|letter| matches!(letter, '\\' | '"' | '*' | '_').then_some('\\').into_iter().chain([letter])).collect();
    format!("\"deck:{name}\"")
}

fn is_word(text: &str) -> bool {
    has_kanji(text) && text.chars().count() <= MAX_WORD
}

/// The words of a field, without HTML and without the readings in brackets. There is always one, also when it is empty.
fn words(field: &str) -> Vec<String> {
    let mut text = String::new();
    let mut tag = String::new();
    let mut end = None;
    for letter in field.replace("&nbsp;", " ").chars() {
        match (end, letter) {
            (Some(wanted), _) if letter == wanted => {
                end = None;
                let name = tag.trim_start_matches('/').split([' ', '/']).next().unwrap_or_default().to_lowercase();
                if letter == '>' && LINE_TAGS.contains(&name.as_str()) {
                    text.push('\n');
                }
                tag.clear();
            }
            (Some(_), _) => tag.push(letter),
            (None, '<') => end = Some('>'),
            (None, '[') => end = Some(']'),
            // The spaces of the furigana notation split one word.
            (None, letter) if letter == ' ' || letter == '\u{3000}' => {}
            (None, letter) => text.push(letter),
        }
    }
    let parts = text.split(['\n', '\r', '、', ',', ';', '；', '/', '／', '・']).map(str::trim).filter(|part| !part.is_empty());
    let mut words: Vec<String> = parts.map(String::from).collect();
    if words.is_empty() {
        words.push(String::new());
    }
    words
}

/// Whether a deck gives known words. Jiten has only Japanese words.
pub fn has_words(deck: &Value) -> bool {
    deck["wordField"].is_string() && deck["language"] == languages::JAPANESE
}

/// Version 6 of AnkiConnect puts the result and the error in an object. `multi` does the same for
/// each action.
pub(crate) fn read_answer(answer: Value) -> Result<Value> {
    if !answer.is_object() {
        return Ok(answer);
    }
    match answer["error"].as_str() {
        Some(error) => Err(unavailable(error)),
        None => Ok(answer["result"].clone()),
    }
}

/// The reviews of today that no log covers yet.
#[derive(Default, Debug, PartialEq)]
pub struct Pending {
    pub reviews: u64,
    /// Milliseconds.
    pub time: i64,
    /// The ID of the newest review. A log of this time covers all reviews up to it.
    pub until: i64,
}

/// The ID of a row of `cardReviews`, which is the time of the review in milliseconds.
pub(crate) fn review_id(row: &Value) -> Option<i64> {
    row[REVIEW_ID].as_i64()
}

impl Pending {
    fn add(&mut self, rows: &Value) {
        rows.as_array().into_iter().flatten().for_each(|row| self.add_row(row));
    }

    pub(crate) fn add_row(&mut self, row: &Value) {
        let (Some(id), Some(time)) = (review_id(row), row[REVIEW_TIME].as_i64()) else { return };
        // Anki writes a manual change of the due date as a review without time.
        if time > 0 {
            self.reviews += 1;
            self.time += time;
        }
        self.until = self.until.max(id);
    }

    fn view(&self) -> Value {
        json!({ "reviews": self.reviews, "time": self.time, "until": self.until })
    }
}

/// Whether `name` is `deck` or one of its subdecks.
fn in_family(deck: &str, name: &str) -> bool {
    name == deck || name.strip_prefix(deck).is_some_and(|rest| rest.starts_with("::"))
}

/// The index of the attached deck that owns each deck of Anki. `cardReviews` reads only the cards of
/// one deck, so the server asks for each deck of Anki. A deck and its subdeck can both be attached.
/// Then a review counts once, for the most specific attached deck.
fn owners<'a>(attached: &[Value], names: &'a [String]) -> Vec<(&'a String, usize)> {
    names
        .iter()
        .filter_map(|name| {
            attached
                .iter()
                .enumerate()
                .filter_map(|(index, deck)| deck["name"].as_str().map(|deck| (index, deck)))
                .filter(|(_, deck)| in_family(deck, name))
                .max_by_key(|(_, deck)| deck.len())
                .map(|(index, _)| (name, index))
        })
        .collect()
}

pub fn decks(store: &Store) -> Vec<Value> {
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
    let rows = match anki.reviews_of(&attached, &names).await {
        Ok(rows) => rows,
        Err(error) => {
            let decks: Vec<Value> = attached.into_iter().map(|deck| with_pending(deck, Some(&names), None)).collect();
            return json!({ "connected": false, "error": error.message, "ankiDecks": names, "decks": decks });
        }
    };
    let mut pending: Vec<Pending> = attached
        .iter()
        .map(|deck| Pending { until: deck["loggedUntil"].as_i64().unwrap_or_default(), ..Pending::default() })
        .collect();
    for (index, rows) in &rows {
        pending[*index].add(rows);
    }
    let decks: Vec<Value> = attached.into_iter().zip(pending).map(|(deck, total)| with_pending(deck, Some(&names), Some(total))).collect();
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

/// The attached decks. Only the reviews of today count, so an older `loggedUntil` moves to the start
/// of the day. The key of a log contains this value, so the logs of two days never have the same key.
pub fn attached(store: &Store, rule: DayRule, now: DateTime<Utc>) -> Vec<Value> {
    let today = rule.start_of(rule.day_of(now)).timestamp_millis();
    let mut decks = decks(store);
    for deck in &mut decks {
        deck["loggedUntil"] = json!(deck["loggedUntil"].as_i64().unwrap_or_default().max(today));
    }
    decks
}

pub fn deck(store: &Store, id: &str) -> Result<Value> {
    store.document(Kind::AnkiDeck, id).cloned().ok_or_else(not_found)
}

/// Sets the field that has the word. Without a field, the deck gives no known words.
pub fn set_word_field(store: &mut Store, id: &str, field: &Value) -> Result<()> {
    let mut deck = deck(store, id)?;
    deck["wordField"] = match field {
        Value::Null => Value::Null,
        Value::String(name) if !name.is_empty() && name.chars().count() <= MAX_NAME => field.clone(),
        _ => return Err(ApiError::invalid("Validation Error: field")),
    };
    deck["updatedAt"] = json!(date_text(&Utc::now()));
    store.apply(vec![Change::Put(Kind::AnkiDeck, id.into(), deck)])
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
        // The app can log the reviews while a log form is open, and the form then sends an older review.
        deck["loggedUntil"] = json!(until.max(deck["loggedUntil"].as_i64().unwrap_or_default()));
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
    fn reads_the_words_of_a_field() {
        assert_eq!(words("<b>食</b>[た]べる"), ["食べる"]);
        assert_eq!(words(" 食[た]べ 物[もの]&nbsp;"), ["食べ物"]);
        assert_eq!(words("見る、観る<br>視る"), ["見る", "観る", "視る"]);
        assert_eq!(words("<img src=\"a.png\">"), [""]);
        assert!(is_word("食べ物") && !is_word("たべもの") && !is_word(&"猫".repeat(21)));
        assert_eq!(deck_query("My_deck::\"A\""), "\"deck:My\\_deck::\\\"A\\\"\"");
    }

    #[test]
    fn finds_subdecks() {
        assert!(in_family("日本語", "日本語"));
        assert!(in_family("日本語", "日本語::Kanji"));
        assert!(!in_family("日本語", "日本語2"));
        assert!(!in_family("日本語", "Other"));
    }

    #[test]
    fn gives_each_deck_to_the_most_specific_attached_deck() {
        let names: Vec<String> = ["Languages", "Languages::Chinese", "Languages::Chinese::Hanzi", "Languages::Korean", "Other"].map(String::from).into();
        let attached = [json!({ "name": "Languages::Chinese" }), json!({ "name": "Languages" })];
        let owners: Vec<(&str, usize)> = owners(&attached, &names).into_iter().map(|(name, index)| (name.as_str(), index)).collect();
        assert_eq!(
            owners,
            [("Languages", 1), ("Languages::Chinese", 0), ("Languages::Chinese::Hanzi", 0), ("Languages::Korean", 1)]
        );
    }
}
