//! The pages of the notebook: characters, places, and terms of a title, or theorems and mistakes of STEM.
//! A text of the owner mentions a page with `[[note:<id>|<text>]]` and a STEM topic with
//! `[[topic:<id>|<text>]]`. The ID stays after a new name, and the text stays readable when the page is gone.
//!
//! No record keeps the links. This module reads them from the texts on each request, so a link is never wrong.
use std::collections::BTreeSet;

use chrono::Utc;
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::languages;
use crate::library::Ref;
use crate::log::{date_text, new_id};
use crate::media::{self, parse_type, preview};
use crate::nicknames;
use crate::note_copies;
use crate::notebooks::{self, Category};
use crate::quizzes::read_text;
use crate::stem::{Stem, TopicCard};
use crate::store::{Change, Kind, Store};
use crate::title_match::normalize;

/// The value of `type` for the notebook of STEM, which has one for all subjects.
pub const STEM: &str = "stem";

/// The states of a theory. The first one is the state of a new theory.
const STATES: [&str; 3] = ["open", "confirmed", "wrong"];

const MAX_NAME: usize = 200;
const MAX_NAMES: usize = 20;
const MAX_TEXT: usize = 20_000;
const MAX_EXCERPT: usize = 300;
const FOUND_PAGES: usize = 6;
const FOUND_TOPICS: usize = 6;
const FOUND_IN_OTHERS: usize = 4;
const FOUND_TITLES: usize = 4;

fn not_found() -> ApiError {
    ApiError::new("notePage.notFound", 404, "This page is gone")
}

/// The notebook that a page belongs to.
#[derive(Clone, Debug, PartialEq)]
pub enum Notebook {
    Title(&'static str, String),
    Stem,
}

impl Notebook {
    /// Reads `type` and `mediaId`.
    pub fn read(kind: Option<&str>, id: Option<&str>) -> Result<Self> {
        match (kind, id) {
            (Some(STEM), _) => Ok(Self::Stem),
            (Some(kind), Some(id)) if !id.trim().is_empty() => Ok(Self::Title(parse_type(kind)?, id.into())),
            _ => Err(ApiError::invalid("Invalid notebook")),
        }
    }

    pub fn of((kind, id): &Ref) -> Option<Self> {
        Some(Self::Title(parse_type(kind).ok()?, id.clone()))
    }

    pub fn has(&self, page: &Value) -> bool {
        match self {
            Self::Title(kind, id) => page["type"] == *kind && page["mediaId"] == *id,
            Self::Stem => page["type"] == STEM,
        }
    }

    pub fn title(&self) -> Option<Ref> {
        match self {
            Self::Title(kind, id) => Some((kind.to_string(), id.clone())),
            Self::Stem => None,
        }
    }
}

/// The title of a page. A page of STEM has none.
pub fn title_of(page: &Value) -> Option<Ref> {
    let kind = page["type"].as_str().filter(|kind| *kind != STEM)?;
    Some((kind.into(), page["mediaId"].as_str()?.into()))
}

pub fn of_title<'a>(store: &'a Store, kind: &'a str, id: &'a str) -> impl Iterator<Item = &'a Value> {
    store.documents(Kind::NotePage).filter(move |page| page["type"] == kind && page["mediaId"] == id)
}

/// The pictures of the characters, for the copies on this computer.
pub fn images(store: &Store) -> impl Iterator<Item = &str> {
    store.documents(Kind::NotePage).filter_map(|page| page["image"].as_str())
}

/// The titles that have a page.
pub fn titles(store: &Store) -> BTreeSet<Ref> {
    store.documents(Kind::NotePage).filter_map(title_of).collect()
}

/// A mention in a text, with the bytes that it takes.
struct Mention<'a> {
    start: usize,
    end: usize,
    kind: &'a str,
    id: &'a str,
    label: &'a str,
}

/// The mentions of a text in their order, also the ones of titles, such as `[[vn:v11|Name]]`.
fn mentions(text: &str) -> impl Iterator<Item = Mention<'_>> {
    let mut from = 0;
    std::iter::from_fn(move || loop {
        let start = from + text[from..].find("[[")?;
        from = start + 2;
        let length = text[from..].find("]]")?;
        let inside = &text[from..from + length];
        // `[[a [[note:1|b]]` has its mention at the second opening.
        if inside.contains("[[") || inside.contains('\n') {
            continue;
        }
        let end = from + length + 2;
        let (target, label) = inside.split_once('|').unwrap_or((inside, ""));
        let Some((kind, id)) = target.split_once(':') else { continue };
        if id.is_empty() || id.contains(char::is_whitespace) {
            continue;
        }
        from = end;
        return Some(Mention { start, end, kind, id, label });
    })
}

/// A text with the words of its mentions in place of their codes.
fn plain(text: &str) -> String {
    let (mut plain, mut from) = (String::with_capacity(text.len()), 0);
    for mention in mentions(text) {
        plain.push_str(&text[from..mention.start]);
        plain.push_str(if mention.label.is_empty() { mention.id } else { mention.label });
        from = mention.end;
    }
    plain + &text[from..]
}

/// What a text can mention: a page or a topic.
pub struct Target {
    kind: &'static str,
    /// A topic can have more than one, because topics can be merged.
    ids: BTreeSet<String>,
}

impl Target {
    /// Finds the target of an address. A target that does not exist is an error.
    fn read(store: &Store, stem: &Stem, kind: &str, id: &str) -> Result<Self> {
        let (kind, ids) = match kind {
            "note" if store.document(Kind::NotePage, id).is_some() => ("note", BTreeSet::from([id.to_string()])),
            "topic" => ("topic", stem.ids_of_topic(id)),
            _ => return Err(not_found()),
        };
        if ids.is_empty() { Err(not_found()) } else { Ok(Self { kind, ids }) }
    }

    fn is_in(&self, text: &str) -> bool {
        mentions(text).any(|mention| mention.kind == self.kind && self.ids.contains(mention.id))
    }
}

/// The title of a page or a log as a card shows it. Null when no source has it.
pub fn title(store: &Store, place: Option<Ref>) -> Value {
    json!(place.and_then(|(kind, id)| store.known(&id, &kind)).map(|title| preview(store, title)))
}

/// The category of a page. A page keeps the ID of a deleted category, and then it has none.
fn category_of(store: &Store, page: &Value) -> Option<Category> {
    let notebook = Notebook::read(page["type"].as_str(), page["mediaId"].as_str()).ok()?;
    notebooks::categories(store, &notebook).into_iter().find(|category| page["category"] == category.id)
}

/// Puts the category of a page on its view, and the state of a theory. A page that leaves the theories keeps
/// its state in its record, and the view then has none.
fn classify(store: &Store, page: &Value, view: &mut Value) {
    let category = category_of(store, page);
    let is_theory = category.as_ref().is_some_and(|category| category.id == notebooks::THEORY);
    view["state"] = if is_theory { json!(page["state"].as_str().unwrap_or(STATES[0])) } else { Value::Null };
    view["category"] = json!(category);
}

fn view(store: &Store, page: &Value) -> Value {
    let mut view = page.clone();
    classify(store, page, &mut view);
    if let Some(fields) = view.as_object_mut() {
        fields.remove("edits");
    }
    view["media"] = title(store, title_of(page));
    view
}

/// The short form of a page, for the suggestions and the lists.
fn page_card(store: &Store, page: &Value) -> Value {
    let mut card = media::pick(page, &["type", "mediaId", "name", "names", "image", "isAdultImage"]);
    (card["kind"], card["id"]) = (json!("note"), page["_id"].clone());
    classify(store, page, &mut card);
    card["media"] = title(store, title_of(page));
    card
}

fn topic_card(topic: TopicCard) -> Value {
    let TopicCard { id, name, path, names } = topic;
    json!({ "kind": "topic", "id": id, "type": STEM, "category": notebooks::topic(), "name": name, "names": names, "path": path })
}

/// The records of a notebook, the last changed first.
fn saved<'a>(store: &'a Store, notebook: &Notebook) -> Vec<&'a Value> {
    let mut pages: Vec<&Value> = store.documents(Kind::NotePage).filter(|page| notebook.has(page)).collect();
    pages.sort_by(|a, b| b["updatedAt"].as_str().cmp(&a["updatedAt"].as_str()));
    pages
}

pub fn list(store: &Store, notebook: &Notebook) -> Vec<Value> {
    saved(store, notebook).into_iter().map(|page| view(store, page)).collect()
}

/// The color of each page by its ID. A text needs it for its mentions, and to see which pages are gone.
pub fn colors(store: &Store) -> Value {
    let color = |page: &Value| category_of(store, page).map_or_else(|| notebooks::NO_COLOR.to_string(), |category| category.color);
    let pages = store.documents(Kind::NotePage).filter_map(|page| Some((page["_id"].as_str()?.to_string(), json!(color(page)))));
    Value::Object(pages.collect())
}

pub fn read(store: &Store, id: &str) -> Result<Value> {
    store.document(Kind::NotePage, id).map(|page| view(store, page)).ok_or_else(not_found)
}

pub fn too_long(max: usize) -> ApiError {
    ApiError::new("notePage.tooLong", 400, format!("Use {max} characters or fewer")).params(json!({ "max": max.to_string() }))
}

/// A name must fit in a mention, so it has no brackets and no bars.
fn read_name(value: &Value) -> Result<String> {
    let name = value.as_str().ok_or_else(|| ApiError::invalid("Invalid page"))?;
    if name.chars().count() > MAX_NAME {
        return Err(too_long(MAX_NAME));
    }
    let clear = name.replace(['[', ']', '|'], " ");
    Ok(clear.split_whitespace().collect::<Vec<_>>().join(" "))
}

/// Puts the fields of a request on a page. A missing field stays.
fn change(store: &Store, page: &mut Value, body: &Value, notebook: &Notebook) -> Result<()> {
    if !body["name"].is_null() {
        page["name"] = json!(read_name(&body["name"])?);
    }
    if page["name"].as_str().is_none_or(str::is_empty) {
        return Err(ApiError::new("notePage.nameRequired", 400, "Give the page a name"));
    }
    if let Some(names) = body["names"].as_array() {
        let mut found: Vec<String> = Vec::new();
        for name in names {
            let name = read_name(name)?;
            if !name.is_empty() && page["name"] != name && !found.contains(&name) {
                found.push(name);
            }
        }
        if found.len() > MAX_NAMES {
            let error = ApiError::new("notePage.tooManyNames", 400, format!("A page can have {MAX_NAMES} other names"));
            return Err(error.params(json!({ "max": MAX_NAMES.to_string() })));
        }
        page["names"] = json!(found);
    }
    if let Some(category) = body["category"].as_str() {
        let is_known = notebooks::categories(store, notebook).iter().any(|known| known.id == category);
        if !is_known && !category.is_empty() {
            return Err(ApiError::invalid("Invalid category"));
        }
        page["category"] = if category.is_empty() { Value::Null } else { json!(category) };
    }
    if let Some(state) = body["state"].as_str() {
        if !STATES.contains(&state) {
            return Err(ApiError::invalid("Invalid state"));
        }
        if page["state"].as_str().unwrap_or(STATES[0]) != state {
            page["state"] = json!(state);
            page["settledAt"] = if state == STATES[0] { Value::Null } else { json!(date_text(&Utc::now())) };
        }
    }
    if !body["text"].is_null() {
        page["text"] = json!(read_text(&body["text"], MAX_TEXT).ok_or_else(|| too_long(MAX_TEXT))?);
    }
    page["updatedAt"] = json!(date_text(&Utc::now()));
    Ok(())
}

pub fn add(store: &mut Store, notebook: &Notebook, body: &Value) -> Result<Value> {
    let (kind, media_id) = match notebook {
        Notebook::Title(kind, id) => (*kind, Some(id)),
        Notebook::Stem => (STEM, None),
    };
    let id = new_id();
    let mut page = json!({
        "_id": id, "type": kind, "mediaId": media_id, "category": null, "name": "", "names": [], "text": "",
        "createdAt": date_text(&Utc::now()),
    });
    change(store, &mut page, body, notebook)?;
    store.apply(vec![Change::Put(Kind::NotePage, id, page.clone())])?;
    Ok(view(store, &page))
}

pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<Value> {
    let mut page = store.document(Kind::NotePage, id).ok_or_else(not_found)?.clone();
    let notebook = Notebook::read(page["type"].as_str(), page["mediaId"].as_str())?;
    let before = page.clone();
    change(store, &mut page, body, &notebook)?;
    let mut changes = vec![Change::Put(Kind::NotePage, id.into(), page.clone())];
    changes.extend(note_copies::unseen(Kind::NotePage, id, &before, &body["textBefore"], page["text"].as_str().unwrap_or_default()));
    store.apply(changes)?;
    Ok(view(store, &page))
}

/// Deletes a page. The texts that mention it do not change, and show the words of the mention.
pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    store.document(Kind::NotePage, id).ok_or_else(not_found)?;
    store.apply(vec![Change::Delete(Kind::NotePage, id.into())])
}

/// Makes the page of a character of a source, or gives the one that exists. It takes the name and the picture,
/// and never the description, because that can be a spoiler.
pub fn of_character(store: &mut Store, notebook: &Notebook, character: &Value) -> Result<Value> {
    let id = &character["characterId"];
    if let Some(page) = store.documents(Kind::NotePage).find(|page| notebook.has(page) && page["characterId"] == *id) {
        return Ok(view(store, page));
    }
    let own = ["original", "name"].into_iter().filter_map(|field| character[field].as_str()).filter(|name| !name.trim().is_empty());
    let names: Vec<&str> = own.collect();
    let category = notebooks::categories(store, notebook).into_iter().find(|category| category.id == notebooks::CHARACTER);
    let category = category.map(|category| category.id).unwrap_or_default();
    let page = add(store, notebook, &json!({ "name": names.first(), "names": names.get(1..), "category": category }))?;
    let page_id = page["_id"].as_str().unwrap_or_default().to_string();
    let mut page = store.document(Kind::NotePage, &page_id).ok_or_else(not_found)?.clone();
    for field in ["characterId", "image", "isAdultImage"] {
        page[field] = character[field].clone();
    }
    store.apply(vec![Change::Put(Kind::NotePage, page_id, page.clone())])?;
    Ok(view(store, &page))
}

/// The pages of a notebook with a text in one of their names. An empty text gives the last changed ones.
fn matching(store: &Store, notebook: &Notebook, wanted: &str, limit: usize) -> Vec<Value> {
    let rank = |page: &Value| {
        let others = page["names"].as_array().into_iter().flatten().filter_map(Value::as_str);
        let names = page["name"].as_str().into_iter().chain(others).map(normalize);
        names.filter(|name| name.contains(wanted)).map(|name| !name.starts_with(wanted)).min()
    };
    let mut pages: Vec<_> = saved(store, notebook).into_iter().filter_map(|page| Some((rank(page)?, page))).collect();
    pages.sort_by_key(|(rank, _)| *rank);
    pages.iter().take(limit).map(|(_, page)| page_card(store, page)).collect()
}

/// The other titles with pages that have a text in one of their names. An equal name comes first.
fn titles_named(store: &Store, notebook: &Notebook, name: &str) -> Vec<Ref> {
    let wanted = normalize(name);
    if wanted.is_empty() {
        return Vec::new();
    }
    let rank = |(kind, id): &Ref| {
        let names = nicknames::all_names(store, store.known(id, kind)?).map(normalize);
        names.filter(|name| name.contains(&wanted)).map(|name| (name != wanted, !name.starts_with(&wanted))).min()
    };
    let own = notebook.title();
    let others = titles(store).into_iter().filter(|title| Some(title) != own.as_ref());
    let mut found: Vec<_> = others.filter_map(|title| Some((rank(&title)?, title))).collect();
    found.sort();
    found.into_iter().map(|(_, title)| title).take(FOUND_TITLES).collect()
}

/// Suggests what a text can mention: the pages of its notebook, then the ones of `connected` titles, and the
/// topics for STEM. Pages of any other title show only after its name and a slash, because all stories have a
/// name such as "teacher". `titles` has the titles that the owner can name so.
pub fn find(store: &Store, stem: &Stem, notebook: &Notebook, connected: &[Ref], search: &str) -> Value {
    let wanted = normalize(search);
    let is_empty = search.trim().is_empty();
    let mut pages = Vec::new();
    if let Some((title, name)) = search.rsplit_once(['/', '／']) {
        let of_title = titles_named(store, notebook, title).into_iter().filter_map(|title| Notebook::of(&title));
        pages.extend(of_title.flat_map(|other| matching(store, &other, &normalize(name), FOUND_PAGES)).take(FOUND_PAGES));
    }
    if is_empty || !wanted.is_empty() {
        pages.extend(matching(store, notebook, &wanted, FOUND_PAGES));
    }
    if !wanted.is_empty() {
        let others = connected.iter().filter_map(Notebook::of);
        pages.extend(others.flat_map(|other| matching(store, &other, &wanted, FOUND_IN_OTHERS)).take(FOUND_IN_OTHERS));
        if *notebook == Notebook::Stem {
            pages.extend(stem.find_topics(search, FOUND_TOPICS).into_iter().map(topic_card));
        }
    }
    let mut seen = BTreeSet::new();
    pages.retain(|page| seen.insert(page["id"].as_str().unwrap_or_default().to_string()));
    let titles = titles_named(store, notebook, search).into_iter().map(|found| title(store, Some(found)));
    json!({ "pages": pages, "titles": titles.collect::<Vec<_>>() })
}

fn excerpt(text: &str) -> String {
    let text = plain(text);
    match text.char_indices().nth(MAX_EXCERPT) {
        Some((end, _)) => format!("{}…", text[..end].trim_end()),
        None => text,
    }
}

/// What a mention shows under the pointer.
pub fn card(store: &Store, stem: &Stem, kind: &str, id: &str) -> Result<Value> {
    let target = Target::read(store, stem, kind, id)?;
    let (mut card, text) = if target.kind == "note" {
        let page = store.document(Kind::NotePage, id).ok_or_else(not_found)?;
        (page_card(store, page), page["text"].as_str().unwrap_or_default().to_string())
    } else {
        let (topic, note) = stem.topic_card(id).ok_or_else(not_found)?;
        (topic_card(topic), note)
    };
    let places = places(store, stem, &target);
    card["text"] = json!(excerpt(&text));
    card["mentions"] = json!(places.dated.len() + places.pages.len());
    Ok(card)
}

struct Places {
    /// Logs, saved lines, and exercises, from the oldest to the newest.
    dated: Vec<Value>,
    pages: Vec<Value>,
}

fn places(store: &Store, stem: &Stem, target: &Target) -> Places {
    let mut dated: Vec<Value> = Vec::new();
    for log in store.logs().filter(|log| target.is_in(&log.description)) {
        let place = log.media_id.clone().map(|id| (log.kind.clone(), id));
        dated.push(json!({
            "source": "log", "id": log.id, "type": log.kind, "date": date_text(&log.date), "unknownDate": log.unknown_date,
            "name": log.media_title, "media": title(store, place), "text": log.description, "language": languages::of_log(log),
        }));
    }
    for line in store.documents(Kind::SavedLine).filter(|line| line["note"].as_str().is_some_and(|note| target.is_in(note))) {
        let place = line["type"].as_str().zip(line["mediaId"].as_str()).map(|(kind, id)| (kind.into(), id.into()));
        dated.push(json!({
            "source": "savedLine", "id": line["_id"], "type": line["type"], "date": line["createdAt"], "name": null,
            "media": title(store, place), "text": line["note"], "line": line["text"], "language": line["language"],
        }));
    }
    let own = |page: &&Value| page["text"].as_str().is_some_and(|text| target.is_in(text)) && !target.ids.contains(page["_id"].as_str().unwrap_or_default());
    let mut pages: Vec<Value> = store.documents(Kind::NotePage).filter(own).map(|page| page_card(store, page)).collect();
    for noted in stem.texts(|text| target.is_in(text)) {
        if let Some(date) = noted.date {
            dated.push(json!({ "source": noted.source, "id": noted.id, "date": date_text(&date), "name": noted.name, "text": noted.text }));
        } else if noted.source == "topic" && !target.ids.contains(&noted.id) {
            pages.extend(stem.topic_card(&noted.id).map(|(topic, _)| topic_card(topic)));
        }
    }
    dated.sort_by(|a, b| a["date"].as_str().cmp(&b["date"].as_str()));
    pages.sort_by(|a, b| a["name"].as_str().cmp(&b["name"].as_str()));
    Places { dated, pages }
}

/// Where the texts of the owner mention a page or a topic, on both sides and in all titles.
pub fn mentioned_in(store: &Store, stem: &Stem, kind: &str, id: &str) -> Result<Value> {
    let Places { dated, pages } = places(store, stem, &Target::read(store, stem, kind, id)?);
    Ok(json!({ "dated": dated, "pages": pages }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_mentions_of_a_text() {
        let text = "a [[note:1|凪]] b [[vn:v11]] [[no]] [[x [[topic:t|T]] [[note: 2]] [[note:3|open";
        let found: Vec<_> = mentions(text).map(|mention| (mention.kind, mention.id, mention.label)).collect();
        assert_eq!(found, [("note", "1", "凪"), ("vn", "v11", ""), ("topic", "t", "T")]);
        assert_eq!(plain(text), "a 凪 b v11 [[no]] [[x T [[note: 2]] [[note:3|open");
        assert_eq!(plain("[["), "[[");
    }
}
