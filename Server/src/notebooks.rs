//! What belongs to a notebook: the categories and the note for the next log, and for a title also the switch
//! and the connected titles. `note_pages.rs` has the pages. STEM has one notebook, which is always on.
use std::collections::BTreeSet;

use chrono::Utc;
use serde::Serialize;
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::library::Ref;
use crate::log::{date_text, new_id};
use crate::note_copies;
use crate::note_pages::{self, title, Notebook};
use crate::quizzes::read_text;
use crate::status::key;
use crate::store::{Change, Kind, Store};

/// A category with the color of its mentions. `Frontend/src/constants/noteColors.ts` has the same colors.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Category {
    pub id: String,
    pub name: String,
    pub color: String,
}

/// The category for the characters of a source.
pub const CHARACTER: &str = "character";
/// The category whose pages have a state. A new name keeps its ID, so it keeps the states too.
pub const THEORY: &str = "theory";
/// The color of a page without a category.
pub const NO_COLOR: &str = "neutral";
const COLORS: [&str; 8] = ["primary", "info", "warning", "error", "accent", "secondary", "success", NO_COLOR];

/// The categories of a new notebook. Pages keep these IDs, so never change one.
const OF_TITLE: [(&str, &str, &str); 6] = [
    (CHARACTER, "Characters", "primary"),
    ("place", "Places", "info"),
    ("term", "Glossary", "warning"),
    ("event", "Events", "error"),
    (THEORY, "Theories", "accent"),
    ("note", "Notes", NO_COLOR),
];
const OF_STEM: [(&str, &str, &str); 4] = [
    ("theorem", "Theorems", "primary"),
    ("method", "Methods", "accent"),
    ("mistake", "Mistakes", "error"),
    ("question", "Questions", "warning"),
];

const MAX_CATEGORIES: usize = 30;
const MAX_NAME: usize = 60;
const MAX_DRAFT: usize = 20_000;

fn category(&(id, name, color): &(&str, &str, &str)) -> Category {
    Category { id: id.into(), name: name.into(), color: color.into() }
}

/// The category of the STEM topics. Nobody makes a page of it.
pub fn topic() -> Category {
    category(&("topic", "Topic", "info"))
}

/// The ID of the records of a notebook.
fn key_of(notebook: &Notebook) -> String {
    notebook.title().map_or_else(|| note_pages::STEM.into(), |(kind, id)| key(&kind, &id))
}

/// A new record with the notebook that it belongs to. STEM has no `mediaId`.
fn record_of(notebook: &Notebook) -> Value {
    notebook.title().map_or_else(|| json!({ "type": note_pages::STEM }), |(kind, id)| json!({ "type": kind, "mediaId": id }))
}

fn saved<'a>(store: &'a Store, notebook: &Notebook) -> Option<&'a Value> {
    store.document(Kind::Notebook, &key_of(notebook))
}

pub fn categories(store: &Store, notebook: &Notebook) -> Vec<Category> {
    let first: &[_] = if *notebook == Notebook::Stem { &OF_STEM } else { &OF_TITLE };
    let Some(own) = saved(store, notebook).and_then(|saved| saved["categories"].as_array()) else {
        return first.iter().map(category).collect();
    };
    let text = |value: &Value, field: &str| value[field].as_str().unwrap_or_default().to_string();
    own.iter().map(|item| Category { id: text(item, "id"), name: text(item, "name"), color: text(item, "color") }).collect()
}

/// A title with pages from before the switch has its notes on.
pub fn is_on(store: &Store, notebook: &Notebook) -> bool {
    let Some((kind, id)) = notebook.title() else { return true };
    let choice = saved(store, notebook).and_then(|saved| saved["isOn"].as_bool());
    choice.unwrap_or_else(|| note_pages::of_title(store, &kind, &id).next().is_some())
}

fn read_categories(items: &Value) -> Result<Vec<Category>> {
    let invalid = || ApiError::invalid("Invalid categories");
    let items = items.as_array().filter(|items| items.len() <= MAX_CATEGORIES).ok_or_else(invalid)?;
    let mut ids = BTreeSet::new();
    let mut found = Vec::new();
    for item in items {
        let name = read_text(&item["name"], MAX_NAME).filter(|name| !name.is_empty());
        let name = name.ok_or_else(|| {
            let message = format!("Give each category a name with at most {MAX_NAME} characters");
            ApiError::new("notebook.categoryName", 400, message).params(json!({ "max": MAX_NAME.to_string() }))
        })?;
        let id = item["id"].as_str().filter(|id| !id.is_empty()).map_or_else(new_id, String::from);
        let color = item["color"].as_str().filter(|color| COLORS.contains(color)).ok_or_else(invalid)?;
        if !ids.insert(id.clone()) {
            return Err(invalid());
        }
        found.push(Category { id, name, color: color.into() });
    }
    Ok(found)
}

/// Changes the switch or the categories. A missing field stays, and STEM has no switch.
pub fn update(store: &mut Store, notebook: &Notebook, body: &Value) -> Result<()> {
    let mut record = saved(store, notebook).cloned().unwrap_or_else(|| record_of(notebook));
    if let Some(is_on) = body["isOn"].as_bool().filter(|_| *notebook != Notebook::Stem) {
        record["isOn"] = json!(is_on);
    }
    if !body["categories"].is_null() {
        record["categories"] = json!(read_categories(&body["categories"])?);
    }
    store.apply(vec![Change::Put(Kind::Notebook, key_of(notebook), record)])
}

fn draft(store: &Store, notebook: &Notebook) -> String {
    store.document(Kind::NoteDraft, &key_of(notebook)).and_then(|record| record["text"].as_str()).unwrap_or_default().into()
}

/// Keeps the note for the next log. `shown` is the text that the page had before, or null. It is a record of its own, so a change of the categories on another
/// computer does not replace it. An empty text stays as a record, because it knows the edits that it took away.
pub fn save_draft(store: &mut Store, notebook: &Notebook, text: &Value, shown: &Value) -> Result<()> {
    let text = text.as_str().ok_or_else(|| ApiError::invalid("Invalid note"))?;
    if text.chars().count() > MAX_DRAFT {
        return Err(note_pages::too_long(MAX_DRAFT));
    }
    let key = key_of(notebook);
    let text = if text.trim().is_empty() { "" } else { text };
    if draft(store, notebook) == text {
        return Ok(());
    }
    let mut record = record_of(notebook);
    (record["text"], record["updatedAt"]) = (json!(text), json!(date_text(&Utc::now())));
    let unseen = store.document(Kind::NoteDraft, &key).and_then(|saved| note_copies::unseen(Kind::NoteDraft, &key, saved, shown, text));
    store.apply(unseen.into_iter().chain([Change::Put(Kind::NoteDraft, key, record)]).collect())
}

/// Removes the note that a log took. A page can save its last letters after the log form read the note, and
/// then the newer text stays.
pub fn take_draft(store: &mut Store, notebook: &Notebook, taken: &str) -> Result<()> {
    if draft(store, notebook) == taken { save_draft(store, notebook, &json!(""), &Value::Null) } else { Ok(()) }
}

fn ends(connection: &Value) -> Option<[Ref; 2]> {
    let end = |index: usize| {
        let title = &connection["titles"][index];
        Some((title["type"].as_str()?.to_string(), title["mediaId"].as_str()?.to_string()))
    };
    Some([end(0)?, end(1)?])
}

/// The titles that the owner connected with this one. A connection works in both directions.
pub fn connected(store: &Store, notebook: &Notebook) -> Vec<Ref> {
    let Some(own) = notebook.title() else { return Vec::new() };
    let other = |[one, two]: [Ref; 2]| if one == own { Some(two) } else { (two == own).then_some(one) };
    store.documents(Kind::NoteConnection).filter_map(ends).filter_map(other).collect()
}

/// Both titles in one order, so all computers change the same record.
pub fn connect(store: &mut Store, notebook: &Notebook, other: &Notebook, is_connected: bool) -> Result<()> {
    let (Some(one), Some(two)) = (notebook.title(), other.title()) else { return Err(ApiError::invalid("Invalid notebook")) };
    if one == two {
        return Err(ApiError::invalid("A title has no connection with itself"));
    }
    let (first, second) = if one < two { (one, two) } else { (two, one) };
    let id = format!("{}|{}", key(&first.0, &first.1), key(&second.0, &second.1));
    let is_saved = store.document(Kind::NoteConnection, &id).is_some();
    if is_saved == is_connected {
        return Ok(());
    }
    if !is_connected {
        return store.apply(vec![Change::Delete(Kind::NoteConnection, id)]);
    }
    let title = |(kind, id): &Ref| json!({ "type": kind, "mediaId": id });
    let record = json!({ "_id": id, "titles": [title(&first), title(&second)] });
    store.apply(vec![Change::Put(Kind::NoteConnection, id, record)])
}

/// Takes the connections and the replaced texts of a title away, before the title goes.
pub fn leave(store: &Store, kind: &str, id: &str) -> Vec<Change> {
    let has = |record: &&Value| ends(record).is_some_and(|ends| ends.iter().any(|(other, other_id)| other == kind && other_id == id));
    let ids = store.documents(Kind::NoteConnection).filter(has).filter_map(|record| record["_id"].as_str());
    ids.map(|id| Change::Delete(Kind::NoteConnection, id.into())).chain(note_copies::of_title(store, kind, id)).collect()
}

/// The titles whose notes must keep their names without a log.
pub fn titles(store: &Store) -> Vec<Ref> {
    let records = store.documents(Kind::Notebook).filter(|record| record["isOn"] == true).chain(store.documents(Kind::NoteDraft).filter(|draft| draft["text"] != ""));
    let own = records.filter_map(|record| Some((record["type"].as_str()?.to_string(), record["mediaId"].as_str()?.to_string())));
    own.chain(store.documents(Kind::NoteConnection).filter_map(ends).flatten()).chain(note_copies::titles(store)).collect()
}

/// A notebook with its connected titles. `in_series` are the other titles of its series with pages.
pub fn view(store: &Store, notebook: &Notebook, in_series: &[Ref]) -> Value {
    let own = connected(store, notebook);
    let series = in_series.iter().filter(|title| !own.contains(title)).map(|title| (title, true));
    let titles = own.iter().map(|title| (title, false)).chain(series).map(|((kind, id), is_series)| {
        let pages = note_pages::of_title(store, kind, id).count();
        json!({
            "type": kind, "mediaId": id, "media": title(store, Some((kind.clone(), id.clone()))), "isSeries": is_series,
            "pages": pages,
        })
    });
    json!({
        "isOn": is_on(store, notebook),
        "categories": categories(store, notebook),
        "connected": titles.collect::<Vec<_>>(),
        "draft": draft(store, notebook),
    })
}
