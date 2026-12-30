//! Quiz cards in Anki, in both directions: the missed cards become notes, and the notes of a deck become
//! the cards of a quiz. The owner chooses a deck and a note type once for each channel. The page writes
//! the formulas in the form of Anki, and this file writes the HTML and sends the files of the cards.
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde_json::{json, Map, Value};
use unicode_normalization::UnicodeNormalization;

use crate::anki::{deck_query, read_answer, AnkiConnect, NOTES_IN_REQUEST, NOTES_TIMEOUT};
use crate::error::{ApiError, Result};
use crate::quiz_files;
use crate::store::Store;
use crate::user;

/// Anki makes each note in some milliseconds.
const ACTIONS_IN_REQUEST: usize = 100;
/// The field of the settings of the owner. It has one target for each channel.
const SETTING: &str = "quizAnki";
/// The owner can find the notes of the quizzes with this tag.
const TAG: &str = "NihongoTracker";
/// The parts of a card that can have a field of a note. The note of a card can go without one.
const PARTS: [&str; 3] = ["question", "answers", "note"];
const NOTE: &str = "note";
const MAX_NAME: usize = 200;
const MAX_CARDS: usize = 10_000;
const MAX_TEXT: usize = 20_000;

/// The deck, the note type, and the fields for the cards of a channel, or null.
pub fn target(store: &Store, channel: &str) -> Value {
    user::owner(store)["settings"][SETTING][channel].clone()
}

pub fn set_target(store: &mut Store, channel: &str, body: &Value) -> Result<Value> {
    let invalid = |field: &str| ApiError::invalid(format!("Validation Error: {field}"));
    let name = |field: &str| {
        let name = body[field].as_str().filter(|name| !name.is_empty() && name.chars().count() <= MAX_NAME);
        name.map(|name| json!(name)).ok_or_else(|| invalid(field))
    };
    let mut target = json!({ "deck": name("deck")?, "noteType": name("noteType")? });
    let mut used = HashSet::new();
    for part in PARTS {
        target[part] = if part == NOTE && body[part].is_null() { Value::Null } else { name(part)? };
        if target[part].is_string() && !used.insert(target[part].to_string()) {
            return Err(invalid(part));
        }
    }
    let change = user::change(store, |user| {
        if !user["settings"][SETTING].is_object() {
            user["settings"][SETTING] = json!({});
        }
        user["settings"][SETTING][channel] = target.clone();
    });
    store.apply(vec![change])?;
    Ok(target)
}

fn escaped(text: &str) -> String {
    text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

/// The next file of a text: the text before it, its kind, its name, and the text after it.
fn next_file(text: &str) -> Option<(&str, &str, &str, &str)> {
    let mut from = 0;
    while let Some(start) = text[from..].find('[').map(|at| from + at) {
        let rest = &text[start + 1..];
        if let Some((mark, after)) = rest.split_once(']') {
            if let Some((kind @ ("image" | "sound"), name)) = mark.split_once(':') {
                return Some((&text[..start], kind, name, after));
            }
        }
        from = start + 1;
    }
    None
}

/// The names of the files in a text.
fn files_in(mut text: &str) -> Vec<&str> {
    let mut names = Vec::new();
    while let Some((_, _, name, after)) = next_file(text) {
        names.push(name);
        text = after;
    }
    names
}

/// Writes a text as the HTML of Anki. `names` has the files that Anki has now. The other ones are left out.
fn html(mut text: &str, names: &HashMap<&str, String>) -> String {
    let mut out = String::new();
    while let Some((before, kind, name, after)) = next_file(text) {
        out += &escaped(before);
        match names.get(name) {
            Some(name) if kind == "image" => out += &format!("<img src=\"{}\">", escaped(name)),
            Some(name) => out += &format!("[sound:{name}]"),
            None => {}
        }
        text = after;
    }
    out += &escaped(text);
    // Anki keeps its texts in this form of Unicode.
    out.trim().replace('\n', "<br>").nfc().collect()
}

/// The search for the notes of a type with this text in a field. Each mark has a meaning in a search.
fn field_query(note_type: &str, field: &str, text: &str) -> String {
    let plain = |text: &str| -> String {
        text.chars().flat_map(|letter| matches!(letter, '\\' | '"' | '*' | '_' | ':').then_some('\\').into_iter().chain([letter])).collect()
    };
    format!("\"note:{}\" \"{}:{}\"", plain(note_type), plain(field), plain(text))
}

/// A card for Anki.
pub struct Card {
    deck: String,
    question: String,
    answers: Vec<String>,
    note: String,
}

pub fn read_cards(value: &Value) -> Result<Vec<Card>> {
    let text = |value: &Value| value.as_str().filter(|text| text.len() <= MAX_TEXT).map(String::from);
    let read = |card: &Value| {
        let answers: Option<Vec<String>> = card["answers"].as_array()?.iter().map(text).collect();
        Some(Card {
            deck: text(&card["deckId"])?,
            question: text(&card["question"]).filter(|question| !question.trim().is_empty())?,
            answers: answers.filter(|answers| !answers.is_empty())?,
            note: text(&card["note"])?,
        })
    };
    let cards = value.as_array().filter(|cards| (1..=MAX_CARDS).contains(&cards.len()));
    cards.and_then(|cards| cards.iter().map(read).collect()).ok_or_else(|| ApiError::invalid("Validation Error: cards"))
}

/// The files that the cards name, by the deck and the name, with their place on this computer.
pub type Files = HashMap<(String, String), PathBuf>;

/// Finds the files of the cards. Call it before the wait for Anki, because it reads the store.
pub fn files_of(store: &Store, folder: &std::path::Path, cards: &[Card]) -> Files {
    let named = cards.iter().flat_map(|card| {
        let names = files_in(&card.question).into_iter().chain(files_in(&card.note));
        names.map(|name| (card.deck.clone(), name.to_string()))
    });
    let all: HashSet<(String, String)> = named.collect();
    all.into_iter().filter_map(|key| quiz_files::path(store, folder, &key.0, &key.1).map(|path| (key, path))).collect()
}

impl AnkiConnect {
    /// Runs actions, some at once, and gives the answer of each one.
    async fn each(&self, action: &str, params: Vec<Value>) -> Result<Vec<Result<Value>>> {
        let mut answers = Vec::with_capacity(params.len());
        for params in params.chunks(ACTIONS_IN_REQUEST) {
            let actions: Vec<Value> = params.iter().map(|params| self.request(action, params.clone())).collect();
            let results = self.call_within(NOTES_TIMEOUT, "multi", json!({ "actions": actions })).await?;
            answers.extend(results.as_array().cloned().into_iter().flatten().map(read_answer));
        }
        Ok(answers)
    }

    /// The decks and the note types with their fields, for the choice of the owner.
    pub async fn places(&self) -> Result<Value> {
        let names = self.call_within(NOTES_TIMEOUT, "modelNames", json!({})).await?;
        let mut names: Vec<&str> = names.as_array().into_iter().flatten().filter_map(Value::as_str).collect();
        names.sort_unstable();
        let fields = self.each("modelFieldNames", names.iter().map(|name| json!({ "modelName": name })).collect()).await?;
        let types: Result<Vec<Value>> =
            names.iter().zip(fields).map(|(name, fields)| Ok(json!({ "name": name, "fields": fields? }))).collect();
        Ok(json!({ "decks": self.deck_names().await?, "noteTypes": types? }))
    }

    /// The questions that notes of this type have already.
    async fn known_questions(&self, note_type: &str, field: &str, questions: &[&str]) -> Result<HashSet<String>> {
        let queries = questions.iter().map(|question| json!({ "query": field_query(note_type, field, question) }));
        let mut notes: HashSet<i64> = HashSet::new();
        for found in self.each("findNotes", queries.collect()).await? {
            notes.extend(found?.as_array().into_iter().flatten().filter_map(Value::as_i64));
        }
        // A search takes "v" and "V" as the same text, so compare the texts themselves.
        let notes: Vec<i64> = notes.into_iter().collect();
        let mut known = HashSet::new();
        for part in notes.chunks(NOTES_IN_REQUEST) {
            let details = self.call_within(NOTES_TIMEOUT, "notesInfo", json!({ "notes": part })).await?;
            let texts = details.as_array().into_iter().flatten().filter_map(|note| note["fields"][field]["value"].as_str());
            known.extend(texts.map(|text| text.trim().to_string()));
        }
        Ok(known)
    }

    /// Copies the files into Anki and gives the names that they have there. Anki gives another name to a
    /// new file with the name of another one, and the same name to the same file.
    async fn add_files(&self, files: &Files) -> Result<HashMap<(String, String), String>> {
        let mut names = HashMap::new();
        for (key, path) in files {
            let Ok(bytes) = std::fs::read(path) else { continue };
            let file = json!({ "filename": key.1, "data": STANDARD.encode(bytes), "deleteExisting": false });
            let saved = self.call_within(NOTES_TIMEOUT, "storeMediaFile", file).await?;
            names.insert(key.clone(), saved.as_str().unwrap_or(&key.1).to_string());
        }
        Ok(names)
    }

    /// Adds the cards as notes. A card whose question is on a note of this type already is left out.
    pub async fn add_cards(&self, target: &Value, cards: &[Card], files: &Files) -> Result<Value> {
        let text = |field: &str| target[field].as_str().unwrap_or_default();
        let (note_type, question_field) = (text("noteType"), text("question"));
        // Anki can be closed, or have another profile open. Then nothing changes there.
        if !self.deck_names().await?.iter().any(|name| name == text("deck")) {
            return Err(ApiError::new("quiz.ankiDeckGone", 409, "Anki does not have the deck"));
        }
        let names = self.add_files(files).await?;
        let mut missing_files = HashSet::new();
        let written: Vec<Map<String, Value>> = cards
            .iter()
            .map(|card| {
                let of_card: HashMap<&str, String> = names
                    .iter()
                    .filter(|((deck, _), _)| *deck == card.deck)
                    .map(|((_, name), saved)| (name.as_str(), saved.clone()))
                    .collect();
                for name in files_in(&card.question).into_iter().chain(files_in(&card.note)) {
                    if !of_card.contains_key(name) {
                        missing_files.insert((card.deck.clone(), name.to_string()));
                    }
                }
                let note = html(&card.note, &of_card);
                let mut answers = html(&card.answers.join(", "), &HashMap::new());
                let mut fields = Map::new();
                fields.insert(question_field.into(), json!(html(&card.question, &of_card)));
                match target[NOTE].as_str() {
                    Some(field) => drop(fields.insert(field.into(), json!(note))),
                    None if !note.is_empty() => answers += &format!("<br><br>{note}"),
                    None => {}
                }
                fields.insert(text("answers").into(), json!(answers));
                fields
            })
            .collect();
        let question_of = |fields: &Map<String, Value>| fields[question_field].as_str().unwrap_or_default().to_string();
        let questions: Vec<String> = written.iter().map(question_of).collect();
        let wanted: Vec<&str> = questions.iter().map(String::as_str).filter(|question| !question.is_empty()).collect();
        // Two quizzes can have the same card, so each new note also makes its question known.
        let mut known = self.known_questions(note_type, question_field, &wanted).await?;
        let new: Vec<Value> = written
            .iter()
            .zip(&questions)
            .filter(|(_, question)| known.insert((*question).clone()))
            .map(|(fields, _)| {
                // The search above decides, because Anki compares only the first field.
                let options = json!({ "allowDuplicate": true });
                json!({ "note": { "deckName": text("deck"), "modelName": note_type, "fields": fields, "tags": [TAG], "options": options } })
            })
            .collect();
        let count = new.len();
        let results = self.each("addNote", new).await?;
        let added = results.iter().filter(|result| result.as_ref().is_ok_and(|id| !id.is_null())).count();
        let error = results.into_iter().find_map(|result| result.err()).map(|error| error.message);
        Ok(json!({
            "added": added, "known": cards.len() - count, "failed": count - added, "missingFiles": missing_files.len(), "error": error,
        }))
    }

    /// The notes of a deck as tables, one for each note type, the largest first.
    pub async fn tables(&self, deck: &str) -> Result<Value> {
        let notes = self.notes(&deck_query(deck)).await?;
        let mut tables: Vec<(String, Vec<String>, Vec<Value>)> = Vec::new();
        for part in notes.chunks(NOTES_IN_REQUEST) {
            let details = self.call_within(NOTES_TIMEOUT, "notesInfo", json!({ "notes": part })).await?;
            for note in details.as_array().into_iter().flatten() {
                let (Some(kind), Some(fields)) = (note["modelName"].as_str(), note["fields"].as_object()) else { continue };
                let place = tables.iter().position(|(name, _, _)| name == kind).unwrap_or_else(|| {
                    let mut names: Vec<&String> = fields.keys().collect();
                    names.sort_by_key(|name| fields[*name]["order"].as_i64());
                    tables.push((kind.into(), names.into_iter().cloned().collect(), Vec::new()));
                    tables.len() - 1
                });
                let (_, names, rows) = &mut tables[place];
                rows.push(names.iter().map(|name| json!(fields.get(name).and_then(|field| field["value"].as_str()).unwrap_or_default())).collect());
            }
        }
        tables.sort_by_key(|(_, _, rows)| std::cmp::Reverse(rows.len()));
        Ok(tables.into_iter().map(|(name, fields, rows)| json!({ "noteType": name, "fields": fields, "rows": rows })).collect())
    }

    /// A file of the media folder of Anki, or nothing.
    pub async fn media_file(&self, name: &str) -> Result<Option<Vec<u8>>> {
        let data = self.call_within(NOTES_TIMEOUT, "retrieveMediaFile", json!({ "filename": name })).await?;
        Ok(data.as_str().and_then(|data| STANDARD.decode(data).ok()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_the_html_of_a_card() {
        let names = HashMap::from([("eki.jpg", "eki_1.jpg".to_string()), ("eki.mp3", "eki.mp3".to_string())]);
        assert_eq!(html("a < b & [1, 2]\n駅 [image:eki.jpg]", &names), "a &lt; b &amp; [1, 2]<br>駅 <img src=\"eki_1.jpg\">");
        assert_eq!(html("[sound:eki.mp3][sound:gone.mp3]", &names), "[sound:eki.mp3]");
        assert_eq!(files_in("[a][image:b.png] x [sound:c.mp3"), ["b.png"]);
        assert_eq!(html("か\u{3099}", &names), "が");
    }

    #[test]
    fn searches_for_the_text_itself() {
        assert_eq!(field_query("Basic", "Front", "a_b: \"*\""), "\"note:Basic\" \"Front:a\\_b\\: \\\"\\*\\\"\"");
    }
}
