//! The texts of notes that a newer version replaced. The sync keeps only the newest version of a record. When
//! two computers change one note before a sync, the older text stays here until the owner decides.
//!
//! Each note has `edits`: the time of the last edit of each computer that the text knows. `Store::apply` sets
//! it while the sync is on. A text is replaced without a look only when the newer one misses one of its edits.
//! `Stem/src/store.rs` has the same rule for the notes of topics.
use chrono::{DateTime, Utc};
use form_urlencoded::byte_serialize;
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::{date_text, new_id};
use crate::note_pages::{self, title, title_of, Notebook};
use crate::notifications::{self, New};
use crate::stem::{ReplacedNote, Stem};
use crate::store::{Change, Kind, Store};

const PAGE: &str = "page";
const DRAFT: &str = "draft";
const TOPIC: &str = "topic";

/// The notes whose replaced texts stay.
pub fn keeps_text(kind: Kind) -> bool {
    matches!(kind, Kind::NotePage | Kind::NoteDraft)
}

/// Marks an edit of this computer. The new text knows all edits of the saved one.
pub fn mark_edit(note: &mut Value, saved: Option<&Value>, device: &str) {
    let mut edits = saved.and_then(|saved| saved["edits"].as_object()).cloned().unwrap_or_default();
    let now = u64::try_from(Utc::now().timestamp_millis()).unwrap_or_default();
    let last = edits.get(device).and_then(Value::as_u64).map_or(0, |last| last + 1);
    edits.insert(device.into(), json!(now.max(last)));
    note["edits"] = Value::Object(edits);
}

fn covers(newer: &Value, older: &Value) -> bool {
    older.as_object().into_iter().flatten().all(|(device, time)| newer[device].as_u64() >= time.as_u64())
}

/// A text that goes away, with the stamp of its version.
pub struct Replaced {
    pub id: String,
    pub stamp: String,
    pub copy: Value,
}

fn copy_of(source: &str, target: &str, note: &Value, written: DateTime<Utc>) -> Value {
    let mut record = note.clone();
    if let Some(fields) = record.as_object_mut() {
        fields.retain(|field, _| field != "edits" && field != "text");
    }
    json!({
        "source": source, "targetId": target, "type": note["type"], "mediaId": note["mediaId"],
        "text": note["text"], "writtenAt": date_text(&written), "record": record,
    })
}

/// The moment of a stamp, which starts with its milliseconds.
fn moment(stamp: &str) -> DateTime<Utc> {
    let time = stamp.split('-').next().and_then(|time| time.parse().ok());
    time.and_then(DateTime::from_timestamp_millis).unwrap_or_default()
}

fn text(note: &Value) -> &str {
    note["text"].as_str().unwrap_or_default().trim()
}

impl Replaced {
    /// Gives nothing when the newer version knew the older one or still has its text.
    pub fn new(kind: Kind, id: &str, older: &Value, stamp: &str, newer: &Value, known: &Value) -> Option<Self> {
        if covers(known, &older["edits"]) { None } else { Self::of_join(kind, id, older, stamp, newer) }
    }

    /// The older text of a computer that joins, where nothing tells if the newer version knew it. Gives
    /// nothing when the newer one still has it.
    pub fn of_join(kind: Kind, id: &str, older: &Value, stamp: &str, newer: &Value) -> Option<Self> {
        let old = text(older);
        if old.is_empty() || text(newer).contains(old) {
            return None;
        }
        let source = if kind == Kind::NoteDraft { DRAFT } else { PAGE };
        Some(Self::at(source, id, older, stamp))
    }

    fn at(source: &str, target: &str, note: &Value, stamp: &str) -> Self {
        let id = format!("{source}:{target}@{stamp}");
        let mut copy = copy_of(source, target, note, moment(stamp));
        copy["_id"] = json!(id);
        Self { id, stamp: stamp.into(), copy }
    }

    pub fn of_topic(note: ReplacedNote) -> Self {
        let record = json!({ "type": note_pages::STEM, "text": note.text });
        Self::at(TOPIC, &note.topic, &record, &note.stamp)
    }
}

fn not_found() -> ApiError {
    ApiError::new("noteCopy.notFound", 404, "This text is gone")
}

/// Keeps the saved text when a form replaces one that it never showed. A form can be open while the sync or
/// the phone changes the note. `shown` is the text that the form had before.
pub fn unseen(kind: Kind, id: &str, saved: &Value, shown: &Value, new: &str) -> Option<Change> {
    let now = text(saved);
    let is_unseen = shown.as_str().is_some_and(|shown| shown.trim() != now);
    let source = if kind == Kind::NoteDraft { DRAFT } else { PAGE };
    (is_unseen && !now.is_empty() && !new.contains(now)).then(|| keep_now(source, id, saved))
}

fn keep_now(source: &str, target: &str, note: &Value) -> Change {
    let id = new_id();
    let mut copy = copy_of(source, target, note, Utc::now());
    if let Some(written) = note["updatedAt"].as_str() {
        copy["writtenAt"] = json!(written);
    }
    copy["_id"] = json!(id);
    Change::Put(Kind::NoteCopy, id, copy)
}

/// The titles of the copies. A page can be gone, and its copy still needs the name of the title.
pub fn titles(store: &Store) -> impl Iterator<Item = crate::library::Ref> + '_ {
    store.documents(Kind::NoteCopy).filter_map(title_of)
}

pub fn of_title<'a>(store: &'a Store, kind: &'a str, id: &'a str) -> impl Iterator<Item = Change> + 'a {
    let own = store.documents(Kind::NoteCopy).filter(move |copy| copy["type"] == kind && copy["mediaId"] == id);
    own.filter_map(|copy| Some(Change::Delete(Kind::NoteCopy, copy["_id"].as_str()?.into())))
}

fn view(store: &Store, stem: &Stem, copy: &Value) -> Value {
    let target = copy["targetId"].as_str().unwrap_or_default();
    let (name, is_gone) = match copy["source"].as_str() {
        Some(TOPIC) => stem.topic_card(target).map_or((Value::Null, true), |(topic, _)| (json!(topic.name), false)),
        Some(DRAFT) => (Value::Null, false),
        _ => store.document(Kind::NotePage, target).map_or((copy["record"]["name"].clone(), true), |page| (page["name"].clone(), false)),
    };
    json!({
        "_id": copy["_id"], "source": copy["source"], "targetId": target, "name": name, "isGone": is_gone,
        "text": copy["text"], "writtenAt": copy["writtenAt"],
    })
}

/// The replaced texts of a notebook, the newest first.
pub fn list(store: &Store, stem: &Stem, notebook: &Notebook) -> Vec<Value> {
    let mut copies: Vec<&Value> = store.documents(Kind::NoteCopy).filter(|copy| notebook.has(copy)).collect();
    copies.sort_by(|a, b| b["writtenAt"].as_str().cmp(&a["writtenAt"].as_str()));
    copies.into_iter().map(|copy| view(store, stem, copy)).collect()
}

/// Puts a text back. The text of now takes its place in the list, so a wrong press loses nothing. A deleted
/// page comes back with its ID, so the mentions of it work again.
pub fn restore(store: &mut Store, stem: &Stem, id: &str) -> Result<()> {
    let copy = store.document(Kind::NoteCopy, id).ok_or_else(not_found)?.clone();
    let target = copy["targetId"].as_str().unwrap_or_default();
    let mut changes = vec![Change::Delete(Kind::NoteCopy, id.into())];
    let is_kept = |now: &Value| !text(now).is_empty() && !text(&copy).contains(text(now));
    if copy["source"] == TOPIC {
        let (topic, now) = stem.topic_card(target).ok_or_else(|| ApiError::new("noteCopy.topicGone", 404, "This topic is gone"))?;
        let now = json!({ "type": note_pages::STEM, "text": now });
        if is_kept(&now) {
            changes.push(keep_now(TOPIC, &topic.id, &now));
        }
        stem.write_note(&topic.id, copy["text"].as_str().unwrap_or_default())?;
        return store.apply(changes);
    }
    let (kind, source) = if copy["source"] == DRAFT { (Kind::NoteDraft, DRAFT) } else { (Kind::NotePage, PAGE) };
    let now = store.document(kind, target).cloned();
    if let Some(now) = now.as_ref().filter(|now| is_kept(now)) {
        changes.push(keep_now(source, target, now));
    }
    let mut note = now.unwrap_or_else(|| copy["record"].clone());
    (note["text"], note["updatedAt"]) = (copy["text"].clone(), json!(date_text(&Utc::now())));
    changes.push(Change::Put(kind, target.into(), note));
    store.apply(changes)
}

pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    store.document(Kind::NoteCopy, id).ok_or_else(not_found)?;
    store.apply(vec![Change::Delete(Kind::NoteCopy, id.into())])
}

pub fn ids(store: &Store) -> Vec<String> {
    store.documents(Kind::NoteCopy).filter_map(|copy| copy["_id"].as_str().map(String::from)).collect()
}

/// The place in the app where the owner finds a copy.
fn link(copy: &Value, is_gone: bool) -> String {
    let part = |field: &str| byte_serialize(copy[field].as_str().unwrap_or_default().as_bytes()).collect::<String>().replace('+', "%20");
    match copy["source"].as_str() {
        Some(TOPIC) if !is_gone => format!("/stem/topics/{}", part("targetId")),
        Some(PAGE) if !is_gone => format!("/notes/{}", part("targetId")),
        _ if copy["type"] == note_pages::STEM => "/stem/notes".into(),
        _ => format!("/{}/{}/notes", part("type"), part("mediaId")),
    }
}

/// Tells about the texts that a sync replaced, with one notification for all.
pub fn tell(store: &mut Store, stem: &Stem, before: &[String], now: DateTime<Utc>) -> Result<()> {
    let fresh: Vec<&Value> = store.documents(Kind::NoteCopy).filter(|copy| !before.iter().any(|id| copy["_id"] == *id)).collect();
    let Some(first) = fresh.first() else { return Ok(()) };
    let seen = view(store, stem, first);
    let name = seen["name"].as_str().map(String::from).unwrap_or_else(|| {
        let of = title(store, title_of(first));
        let name = crate::media::name(Some(&of)).unwrap_or("STEM");
        format!("the note for the next log of {name}")
    });
    let more = match fresh.len() - 1 {
        0 => String::new(),
        1 => " and 1 more note".into(),
        count => format!(" and {count} more notes"),
    };
    let new = New {
        kind: "system",
        title: "Two computers changed the same note".into(),
        title_key: None,
        body: Some(format!("The newer text is in the app now. The older text of {name}{more} waits for you.")),
        body_key: None,
        link: Some(link(first, seen["isGone"] == true)),
        entity_type: Some("noteCopy"),
        entity_id: None,
        meta: serde_json::Map::new(),
        expire_at: None,
    };
    store.apply(vec![notifications::create(new, now)])
}
