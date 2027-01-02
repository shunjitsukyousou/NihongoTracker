//! The STEM database. SQLite keeps the data, and memory holds a copy. Each change goes to SQLite
//! first, so a failed write leaves the copy as it was.
//!
//! The store also keeps what the sync needs. Each record has a stamp of its newest change, also a
//! deleted record. The newest stamp wins, so all computers get the same data in any order.
use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::Path;

use chrono::{DateTime, Duration, Utc};
use rusqlite::{params, Connection, Transaction};
use serde_json::{json, Value};

use crate::error::{Error, Result};
use crate::model::{new_id, Attempt, DeletedLog, Exercise, Goal, KnownMark, Log, Photo, Problem, Resource, Section, Settings, SkillLink, Target, Topic, TopicNote};
use crate::seeds;

/// Raise this for each new kind of record, so the server makes a backup before the update. Raise it
/// for new topics in `seeds.rs` too, or a database that exists does not get them.
pub const SCHEMA_VERSION: i64 = 10;
const SCHEMA: &str = "
CREATE TABLE documents (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (kind, id)
) STRICT;
CREATE TABLE logs (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  body TEXT NOT NULL
) STRICT;
CREATE TABLE attempts (
  id TEXT PRIMARY KEY,
  exercise_id TEXT NOT NULL,
  date TEXT NOT NULL,
  body TEXT NOT NULL
) STRICT;
CREATE TABLE sync_stamps (
  key TEXT PRIMARY KEY,
  stamp TEXT NOT NULL
) STRICT;
CREATE TABLE sync_out (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL
) STRICT;
CREATE TABLE sync_info (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;
";
/// The deleted logs. They are not records, because the sync does not send them.
const DELETED_SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS deleted_logs (
  id TEXT PRIMARY KEY,
  body TEXT NOT NULL
) STRICT;
";
const KEEP_DAYS: i64 = 30;
/// The value of `applied:<file>` in `sync_info` when this version could not read all records of the
/// file. The next start of the program reads the file again. The stamps make a second read safe.
const SKIPPED: &str = "skipped";
/// The key in `sync_info` of the path of the last file that this computer sent.
const LAST_SENT: &str = "lastSent";
/// The field of a topic note with the time of the last edit of each computer.
const EDITS: &str = "edits";

/// A text of a topic note that a newer one of another computer replaced. The newer one never had it.
pub struct ReplacedNote {
    pub topic: String,
    pub text: String,
    pub stamp: String,
}

/// The stamp of a topic that the user never changed. Any change of any computer is newer.
const SEED_STAMP: &str = "0000000000000000-seed";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Topic,
    Resource,
    Section,
    Exercise,
    Log,
    Attempt,
    Settings,
    Goal,
    Photo,
    Problem,
    SkillLink,
    KnownMark,
    Target,
    TopicNote,
}

impl Kind {
    const ALL: [Kind; 14] = [
        Kind::Topic, Kind::Resource, Kind::Section, Kind::Exercise, Kind::Log, Kind::Attempt, Kind::Settings, Kind::Goal,
        Kind::Photo, Kind::Problem, Kind::SkillLink, Kind::KnownMark, Kind::Target, Kind::TopicNote,
    ];

    fn name(self) -> &'static str {
        match self {
            Kind::Topic => "topic",
            Kind::Resource => "resource",
            Kind::Section => "section",
            Kind::Exercise => "exercise",
            Kind::Log => "log",
            Kind::Attempt => "attempt",
            Kind::Settings => "settings",
            Kind::Goal => "goal",
            Kind::Photo => "photo",
            Kind::Problem => "problem",
            Kind::SkillLink => "skillLink",
            Kind::KnownMark => "knownMark",
            Kind::Target => "target",
            Kind::TopicNote => "topicNote",
        }
    }

    fn from_name(name: &str) -> Option<Kind> {
        Kind::ALL.into_iter().find(|kind| kind.name() == name)
    }

    fn key(self, id: &str) -> String {
        format!("{}/{id}", self.name())
    }
}

#[derive(Clone, Debug, PartialEq)]
pub enum Record {
    Topic(Topic),
    Resource(Resource),
    Section(Section),
    Exercise(Exercise),
    Log(Log),
    Attempt(Attempt),
    Settings(Settings),
    Goal(Goal),
    Photo(Photo),
    Problem(Problem),
    SkillLink(SkillLink),
    KnownMark(KnownMark),
    Target(Target),
    TopicNote(TopicNote),
}

impl Record {
    fn read(kind: Kind, body: Value) -> serde_json::Result<Self> {
        Ok(match kind {
            Kind::Topic => Self::Topic(serde_json::from_value(body)?),
            Kind::Resource => Self::Resource(serde_json::from_value(body)?),
            Kind::Section => Self::Section(serde_json::from_value(body)?),
            Kind::Exercise => Self::Exercise(serde_json::from_value(body)?),
            Kind::Log => Self::Log(serde_json::from_value(body)?),
            Kind::Attempt => Self::Attempt(serde_json::from_value(body)?),
            Kind::Settings => Self::Settings(serde_json::from_value(body)?),
            Kind::Goal => Self::Goal(serde_json::from_value(body)?),
            Kind::Photo => Self::Photo(serde_json::from_value(body)?),
            Kind::Problem => Self::Problem(serde_json::from_value(body)?),
            Kind::SkillLink => Self::SkillLink(serde_json::from_value(body)?),
            Kind::KnownMark => Self::KnownMark(serde_json::from_value(body)?),
            Kind::Target => Self::Target(serde_json::from_value(body)?),
            Kind::TopicNote => Self::TopicNote(serde_json::from_value(body)?),
        })
    }

    fn body(&self) -> serde_json::Result<Value> {
        match self {
            Self::Topic(record) => serde_json::to_value(record),
            Self::Resource(record) => serde_json::to_value(record),
            Self::Section(record) => serde_json::to_value(record),
            Self::Exercise(record) => serde_json::to_value(record),
            Self::Log(record) => serde_json::to_value(record),
            Self::Attempt(record) => serde_json::to_value(record),
            Self::Settings(record) => serde_json::to_value(record),
            Self::Goal(record) => serde_json::to_value(record),
            Self::Photo(record) => serde_json::to_value(record),
            Self::Problem(record) => serde_json::to_value(record),
            Self::SkillLink(record) => serde_json::to_value(record),
            Self::KnownMark(record) => serde_json::to_value(record),
            Self::Target(record) => serde_json::to_value(record),
            Self::TopicNote(record) => serde_json::to_value(record),
        }
    }

    /// The milliseconds of the last change that the record itself knows.
    fn changed_at(&self, logs: &BTreeMap<String, Log>) -> Option<u64> {
        let time = match self {
            Self::Resource(record) => record.updated_at,
            Self::Log(record) => record.updated_at,
            // A change of a log also saves its tries.
            Self::Attempt(record) => logs.get(record.log_id.as_ref()?)?.updated_at,
            Self::Goal(record) => record.created_at,
            Self::Photo(record) => record.created_at,
            Self::Target(record) => record.created_at,
            Self::TopicNote(record) => {
                return record.other.get(EDITS)?.as_object()?.values().filter_map(Value::as_u64).max();
            }
            _ => return None,
        };
        u64::try_from(time.timestamp_millis()).ok()
    }

    fn name(&self) -> (Kind, &str) {
        match self {
            Self::Topic(record) => (Kind::Topic, &record.id),
            Self::Resource(record) => (Kind::Resource, &record.id),
            Self::Section(record) => (Kind::Section, &record.id),
            Self::Exercise(record) => (Kind::Exercise, &record.id),
            Self::Log(record) => (Kind::Log, &record.id),
            Self::Attempt(record) => (Kind::Attempt, &record.id),
            Self::Settings(record) => (Kind::Settings, &record.id),
            Self::Goal(record) => (Kind::Goal, &record.id),
            Self::Photo(record) => (Kind::Photo, &record.id),
            Self::Problem(record) => (Kind::Problem, &record.id),
            Self::SkillLink(record) => (Kind::SkillLink, &record.id),
            Self::KnownMark(record) => (Kind::KnownMark, &record.id),
            Self::Target(record) => (Kind::Target, &record.id),
            Self::TopicNote(record) => (Kind::TopicNote, &record.id),
        }
    }
}

macro_rules! records {
    ($($kind:ident),*) => {
        $(impl From<$kind> for Record {
            fn from(record: $kind) -> Self {
                Self::$kind(record)
            }
        })*
    };
}
records!(Topic, Resource, Section, Exercise, Log, Attempt, Settings, Goal, Photo, Problem, SkillLink, KnownMark, Target, TopicNote);

#[derive(Clone, Debug)]
pub enum Change {
    Put(Box<Record>),
    Delete(Kind, String),
}

impl Change {
    pub fn put(record: impl Into<Record>) -> Self {
        Self::Put(Box::new(record.into()))
    }

    fn key(&self) -> String {
        match self {
            Change::Put(record) => {
                let (kind, id) = record.name();
                kind.key(id)
            }
            Change::Delete(kind, id) => kind.key(id),
        }
    }
}

/// A change of the deleted logs of this computer.
#[derive(Clone, Debug)]
pub enum Trash {
    Keep(Box<DeletedLog>),
    Forget(String),
}

/// Writes one change into the tables of its kind.
fn write(tx: &Transaction, change: &Change) -> Result<()> {
    match change {
        Change::Put(record) => {
            let body = record.body()?;
            let text = body.to_string();
            match record.as_ref() {
                Record::Log(log) => tx
                    .prepare_cached("INSERT OR REPLACE INTO logs (id, date, body) VALUES (?1, ?2, ?3)")?
                    .execute(params![log.id, body["date"].as_str(), text])?,
                Record::Attempt(attempt) => tx
                    .prepare_cached("INSERT OR REPLACE INTO attempts (id, exercise_id, date, body) VALUES (?1, ?2, ?3, ?4)")?
                    .execute(params![attempt.id, attempt.exercise_id, body["date"].as_str(), text])?,
                _ => {
                    let (kind, id) = record.name();
                    tx.prepare_cached("INSERT OR REPLACE INTO documents (kind, id, body) VALUES (?1, ?2, ?3)")?
                        .execute(params![kind.name(), id, text])?
                }
            };
        }
        Change::Delete(Kind::Log, id) => {
            tx.execute("DELETE FROM logs WHERE id = ?1", [id])?;
        }
        Change::Delete(Kind::Attempt, id) => {
            tx.execute("DELETE FROM attempts WHERE id = ?1", [id])?;
        }
        Change::Delete(kind, id) => {
            tx.execute("DELETE FROM documents WHERE kind = ?1 AND id = ?2", [kind.name(), id])?;
        }
    }
    Ok(())
}

fn write_stamp(tx: &Transaction, key: &str, stamp: &str) -> Result<()> {
    tx.prepare_cached("INSERT OR REPLACE INTO sync_stamps (key, stamp) VALUES (?1, ?2)")?.execute([key, stamp])?;
    Ok(())
}

fn write_info(tx: &Connection, key: &str, value: &str) -> Result<()> {
    tx.execute("INSERT OR REPLACE INTO sync_info (key, value) VALUES (?1, ?2)", [key, value])?;
    Ok(())
}

/// Adds the first topics that the database does not have. A topic with a stamp was here before, so the
/// change of another computer stays.
fn add_seeds(tx: &Transaction) -> Result<()> {
    for topic in seeds::topics() {
        let change = Change::put(topic);
        let key = change.key();
        let sql = "SELECT EXISTS (SELECT 1 FROM documents WHERE kind = 'topic' AND id = substr(?1, 7))
                   OR EXISTS (SELECT 1 FROM sync_stamps WHERE key = ?1)";
        let is_known: bool = tx.prepare_cached(sql)?.query_row([&key], |row| row.get(0))?;
        if !is_known {
            write(tx, &change)?;
            write_stamp(tx, &key, SEED_STAMP)?;
        }
    }
    Ok(())
}

fn is_old(deleted: &DeletedLog, now: DateTime<Utc>) -> bool {
    now - deleted.deleted_at > Duration::days(KEEP_DAYS)
}

fn stamp_time(stamp: &str) -> u64 {
    stamp.split('-').next().and_then(|time| time.parse().ok()).unwrap_or_default()
}

pub struct Store {
    db: Connection,
    topics: BTreeMap<String, Topic>,
    resources: BTreeMap<String, Resource>,
    sections: BTreeMap<String, Section>,
    exercises: BTreeMap<String, Exercise>,
    logs: BTreeMap<String, Log>,
    attempts: BTreeMap<String, Attempt>,
    settings: BTreeMap<String, Settings>,
    goals: BTreeMap<String, Goal>,
    photos: BTreeMap<String, Photo>,
    problems: BTreeMap<String, Problem>,
    skill_links: BTreeMap<String, SkillLink>,
    known_marks: BTreeMap<String, KnownMark>,
    targets: BTreeMap<String, Target>,
    topic_notes: BTreeMap<String, TopicNote>,
    /// The replaced notes that the host did not take yet.
    replaced: Vec<ReplacedNote>,
    deleted_logs: BTreeMap<String, DeletedLog>,
    /// Names this database in the sync. It is not the device ID of the language database, because a
    /// new `stem.db` must not write to the files of the one before it.
    device: String,
    /// The time of the newest known stamp. A new stamp is always larger, also when the clock of
    /// another computer is ahead.
    last_stamp: u64,
    /// Tells that the sync sent all records once, so new changes must wait in `sync_out`.
    sending: bool,
}

impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        Self::load(Connection::open(path)?)
    }

    pub fn in_memory() -> Result<Self> {
        Self::load(Connection::open_in_memory()?)
    }

    fn load(mut db: Connection) -> Result<Self> {
        db.pragma_update(None, "journal_mode", "WAL")?;
        db.pragma_update(None, "synchronous", "FULL")?;
        let version: i64 = db.query_row("PRAGMA user_version", [], |row| row.get(0))?;
        if version > SCHEMA_VERSION {
            let message = "A newer version of NihongoTracker made this STEM database. Install the newer version.";
            return Err(Error::internal(message));
        }
        if version < 1 {
            let tx = db.transaction()?;
            tx.execute_batch(SCHEMA)?;
            tx.execute_batch(DELETED_SCHEMA)?;
            add_seeds(&tx)?;
            tx.pragma_update(None, "user_version", SCHEMA_VERSION)?;
            tx.commit()?;
        } else if version < SCHEMA_VERSION {
            let tx = db.transaction()?;
            if version < 4 {
                // Version 2 added the settings, version 3 the goals, and version 4 the moments of a log. This reads the files of the other computers again.
                tx.execute("DELETE FROM sync_info WHERE substr(key, 1, 8) = 'applied:'", [])?;
            }
            tx.execute_batch(DELETED_SCHEMA)?;
            add_seeds(&tx)?;
            tx.pragma_update(None, "user_version", SCHEMA_VERSION)?;
            tx.commit()?;
        }
        // An update starts the program again, so this version may know the records that the last one skipped.
        db.execute("DELETE FROM sync_info WHERE substr(key, 1, 8) = 'applied:' AND value = ?1", [SKIPPED])?;
        let mut store = Self {
            db,
            topics: BTreeMap::new(),
            resources: BTreeMap::new(),
            sections: BTreeMap::new(),
            exercises: BTreeMap::new(),
            logs: BTreeMap::new(),
            attempts: BTreeMap::new(),
            settings: BTreeMap::new(),
            goals: BTreeMap::new(),
            photos: BTreeMap::new(),
            problems: BTreeMap::new(),
            skill_links: BTreeMap::new(),
            known_marks: BTreeMap::new(),
            targets: BTreeMap::new(),
            topic_notes: BTreeMap::new(),
            replaced: Vec::new(),
            deleted_logs: BTreeMap::new(),
            device: String::new(),
            last_stamp: 0,
            sending: false,
        };
        store.read_all()?;
        store.read_sync_state()?;
        Ok(store)
    }

    fn read_all(&mut self) -> Result<()> {
        let mut records = Vec::new();
        {
            let sql = "SELECT kind, body FROM documents UNION ALL SELECT 'log', body FROM logs
                       UNION ALL SELECT 'attempt', body FROM attempts";
            let mut rows = self.db.prepare(sql)?;
            for row in rows.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))? {
                let (kind, body) = row?;
                let kind = Kind::from_name(&kind).ok_or_else(|| Error::internal("Unknown kind of STEM record"))?;
                records.push(Record::read(kind, serde_json::from_str(&body)?)?);
            }
        }
        records.into_iter().for_each(|record| self.remember(Change::put(record)));
        let mut rows = self.db.prepare("SELECT id, body FROM deleted_logs")?;
        for row in rows.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))? {
            let (id, body) = row?;
            self.deleted_logs.insert(id, serde_json::from_str(&body)?);
        }
        Ok(())
    }

    /// Reads the device ID and the newest stamp. A copy from a backup has no values of the sync, so
    /// it gets a new device ID, and its records get stamps.
    fn read_sync_state(&mut self) -> Result<()> {
        let newest: Option<String> = self.db.query_row("SELECT max(stamp) FROM sync_stamps", [], |row| row.get(0))?;
        self.last_stamp = newest.as_deref().map_or(0, stamp_time);
        self.sending = self.info("sending").is_some();
        if let Some(device) = self.info("device") {
            self.device = device;
            return Ok(());
        }
        self.device = new_id();
        let known = self.stamps()?;
        let keys = self.records().map(|record| (self.old_stamp(Some(&record), &self.logs), Change::put(record).key()));
        let fresh: Vec<(String, String)> = keys.filter(|(_, key)| !known.contains_key(key)).collect();
        let tx = self.db.transaction()?;
        for (stamp, key) in &fresh {
            write_stamp(&tx, key, stamp)?;
        }
        write_info(&tx, "device", &self.device)?;
        tx.commit()?;
        Ok(())
    }

    fn info(&self, key: &str) -> Option<String> {
        self.db.query_row("SELECT value FROM sync_info WHERE key = ?1", [key], |row| row.get(0)).ok()
    }

    fn next_stamp(&mut self) -> String {
        let now = u64::try_from(chrono::Utc::now().timestamp_millis()).unwrap_or_default();
        self.last_stamp = now.max(self.last_stamp + 1);
        format!("{:016}-{}", self.last_stamp, self.device)
    }

    /// The stamp of a record that comes from a copy. Nobody changed it now, so the version of another computer
    /// with a later change must win. A record without a moment gets a stamp that is older than each change.
    fn old_stamp(&self, record: Option<&Record>, logs: &BTreeMap<String, Log>) -> String {
        let now = u64::try_from(Utc::now().timestamp_millis()).unwrap_or_default();
        let time = record.and_then(|record| record.changed_at(logs)).unwrap_or_default().clamp(1, now);
        format!("{time:016}-{}", self.device)
    }

    /// Saves all changes or none of them.
    pub fn apply(&mut self, changes: Vec<Change>) -> Result<()> {
        self.apply_with_trash(changes, Vec::new())
    }

    /// Saves changes together with changes of the deleted logs.
    pub fn apply_with_trash(&mut self, changes: Vec<Change>, trash: Vec<Trash>) -> Result<()> {
        let stamped: Vec<(Change, String)> =
            changes.into_iter().map(|change| (change, self.next_stamp())).collect();
        self.save(stamped, trash, self.sending, None)
    }

    /// The deleted logs that can still come back.
    pub fn deleted_logs(&self, now: DateTime<Utc>) -> impl Iterator<Item = &DeletedLog> {
        self.deleted_logs.values().filter(move |deleted| !is_old(deleted, now))
    }

    pub fn forget_deleted_logs(&mut self, now: DateTime<Utc>) -> Result<()> {
        let old = self.deleted_logs.iter().filter(|(_, deleted)| is_old(deleted, now));
        let trash: Vec<Trash> = old.map(|(id, _)| Trash::Forget(id.clone())).collect();
        if trash.is_empty() { Ok(()) } else { self.apply_with_trash(Vec::new(), trash) }
    }

    /// Saves changes with their stamps. `send` adds them to the changes for the other computers.
    /// `file` is the file of another computer that has these changes, with its state.
    fn save(&mut self, changes: Vec<(Change, String)>, trash: Vec<Trash>, send: bool, file: Option<(&str, &str)>) -> Result<()> {
        let tx = self.db.transaction()?;
        for (change, stamp) in &changes {
            let key = change.key();
            write(&tx, change)?;
            write_stamp(&tx, &key, stamp)?;
            if send {
                tx.prepare_cached("INSERT INTO sync_out (key) VALUES (?1)")?.execute([key])?;
            }
        }
        if let Some((file, state)) = file {
            write_info(&tx, &format!("applied:{file}"), state)?;
        }
        for change in &trash {
            match change {
                Trash::Keep(deleted) => tx
                    .prepare_cached("INSERT OR REPLACE INTO deleted_logs (id, body) VALUES (?1, ?2)")?
                    .execute([&deleted.log.id, &serde_json::to_string(deleted)?])?,
                Trash::Forget(id) => tx.execute("DELETE FROM deleted_logs WHERE id = ?1", [id])?,
            };
        }
        tx.commit()?;
        changes.into_iter().for_each(|(change, _)| self.remember(change));
        for change in trash {
            match change {
                Trash::Keep(deleted) => drop(self.deleted_logs.insert(deleted.log.id.clone(), *deleted)),
                Trash::Forget(id) => drop(self.deleted_logs.remove(&id)),
            }
        }
        Ok(())
    }

    fn remember(&mut self, change: Change) {
        match change {
            Change::Put(record) => match *record {
                Record::Topic(record) => drop(self.topics.insert(record.id.clone(), record)),
                Record::Resource(record) => drop(self.resources.insert(record.id.clone(), record)),
                Record::Section(record) => drop(self.sections.insert(record.id.clone(), record)),
                Record::Exercise(record) => drop(self.exercises.insert(record.id.clone(), record)),
                Record::Log(record) => drop(self.logs.insert(record.id.clone(), record)),
                Record::Attempt(record) => drop(self.attempts.insert(record.id.clone(), record)),
                Record::Settings(record) => drop(self.settings.insert(record.id.clone(), record)),
                Record::Goal(record) => drop(self.goals.insert(record.id.clone(), record)),
                Record::Photo(record) => drop(self.photos.insert(record.id.clone(), record)),
                Record::Problem(record) => drop(self.problems.insert(record.id.clone(), record)),
                Record::SkillLink(record) => drop(self.skill_links.insert(record.id.clone(), record)),
                Record::KnownMark(record) => drop(self.known_marks.insert(record.id.clone(), record)),
                Record::Target(record) => drop(self.targets.insert(record.id.clone(), record)),
                Record::TopicNote(record) => drop(self.topic_notes.insert(record.id.clone(), record)),
            },
            Change::Delete(kind, id) => match kind {
                Kind::Topic => drop(self.topics.remove(&id)),
                Kind::Resource => drop(self.resources.remove(&id)),
                Kind::Section => drop(self.sections.remove(&id)),
                Kind::Exercise => drop(self.exercises.remove(&id)),
                Kind::Log => drop(self.logs.remove(&id)),
                Kind::Attempt => drop(self.attempts.remove(&id)),
                Kind::Settings => drop(self.settings.remove(&id)),
                Kind::Goal => drop(self.goals.remove(&id)),
                Kind::Photo => drop(self.photos.remove(&id)),
                Kind::Problem => drop(self.problems.remove(&id)),
                Kind::SkillLink => drop(self.skill_links.remove(&id)),
                Kind::KnownMark => drop(self.known_marks.remove(&id)),
                Kind::Target => drop(self.targets.remove(&id)),
                Kind::TopicNote => drop(self.topic_notes.remove(&id)),
            },
        }
    }

    pub fn topics(&self) -> &BTreeMap<String, Topic> {
        &self.topics
    }

    pub fn resources(&self) -> &BTreeMap<String, Resource> {
        &self.resources
    }

    pub fn sections(&self) -> &BTreeMap<String, Section> {
        &self.sections
    }

    pub fn exercises(&self) -> &BTreeMap<String, Exercise> {
        &self.exercises
    }

    pub fn logs(&self) -> &BTreeMap<String, Log> {
        &self.logs
    }

    pub fn attempts(&self) -> &BTreeMap<String, Attempt> {
        &self.attempts
    }

    pub fn settings(&self) -> &BTreeMap<String, Settings> {
        &self.settings
    }

    pub fn goals(&self) -> &BTreeMap<String, Goal> {
        &self.goals
    }

    pub fn photos(&self) -> &BTreeMap<String, Photo> {
        &self.photos
    }

    pub fn problems(&self) -> &BTreeMap<String, Problem> {
        &self.problems
    }

    pub fn skill_links(&self) -> &BTreeMap<String, SkillLink> {
        &self.skill_links
    }

    pub fn known_marks(&self) -> &BTreeMap<String, KnownMark> {
        &self.known_marks
    }

    pub fn targets(&self) -> &BTreeMap<String, Target> {
        &self.targets
    }

    pub fn topic_notes(&self) -> &BTreeMap<String, TopicNote> {
        &self.topic_notes
    }

    /// A new text for the note of a topic, with the mark of this computer. An empty text stays as a record,
    /// because a deleted record would lose the edits that it knew.
    pub fn new_topic_note(&self, id: &str, text: String) -> TopicNote {
        let mut other = self.topic_notes.get(id).map(|note| note.other.clone()).unwrap_or_default();
        let mut edits = other.get(EDITS).and_then(Value::as_object).cloned().unwrap_or_default();
        let now = u64::try_from(Utc::now().timestamp_millis()).unwrap_or_default();
        let last = edits.get(&self.device).and_then(Value::as_u64).map_or(0, |last| last + 1);
        edits.insert(self.device.clone(), json!(now.max(last)));
        other.insert(EDITS.into(), Value::Object(edits));
        TopicNote { id: id.into(), text, other }
    }

    /// Gives the texts that the last sync replaced, once.
    pub fn take_replaced(&mut self) -> Vec<ReplacedNote> {
        std::mem::take(&mut self.replaced)
    }

    /// Keeps the older one of two notes when the newer one never had its text.
    fn note_replaced(&mut self, entry: &Value, stamp: &str) {
        let Ok(theirs) = serde_json::from_value::<TopicNote>(entry["b"].clone()) else { return };
        let Some(own) = self.topic_notes.get(&theirs.id).cloned() else { return };
        let own_stamp = self.stamp(&Kind::TopicNote.key(&own.id)).unwrap_or_default();
        let (newer, older, stamp) = if stamp > own_stamp.as_str() { (theirs, own, own_stamp) } else { (own, theirs, stamp.into()) };
        let text = older.text.trim();
        if !text.is_empty() && !newer.text.contains(text) && !covers(&newer, &older) {
            self.replaced.push(ReplacedNote { topic: older.id.clone(), text: text.into(), stamp });
        }
    }

    fn record(&self, kind: Kind, id: &str) -> Option<Record> {
        match kind {
            Kind::Topic => self.topics.get(id).cloned().map(Record::Topic),
            Kind::Resource => self.resources.get(id).cloned().map(Record::Resource),
            Kind::Section => self.sections.get(id).cloned().map(Record::Section),
            Kind::Exercise => self.exercises.get(id).cloned().map(Record::Exercise),
            Kind::Log => self.logs.get(id).cloned().map(Record::Log),
            Kind::Attempt => self.attempts.get(id).cloned().map(Record::Attempt),
            Kind::Settings => self.settings.get(id).cloned().map(Record::Settings),
            Kind::Goal => self.goals.get(id).cloned().map(Record::Goal),
            Kind::Photo => self.photos.get(id).cloned().map(Record::Photo),
            Kind::Problem => self.problems.get(id).cloned().map(Record::Problem),
            Kind::SkillLink => self.skill_links.get(id).cloned().map(Record::SkillLink),
            Kind::KnownMark => self.known_marks.get(id).cloned().map(Record::KnownMark),
            Kind::Target => self.targets.get(id).cloned().map(Record::Target),
            Kind::TopicNote => self.topic_notes.get(id).cloned().map(Record::TopicNote),
        }
    }

    fn records(&self) -> impl Iterator<Item = Record> + '_ {
        let documents = self.topics.values().cloned().map(Record::Topic);
        documents
            .chain(self.resources.values().cloned().map(Record::Resource))
            .chain(self.sections.values().cloned().map(Record::Section))
            .chain(self.exercises.values().cloned().map(Record::Exercise))
            .chain(self.logs.values().cloned().map(Record::Log))
            .chain(self.attempts.values().cloned().map(Record::Attempt))
            .chain(self.settings.values().cloned().map(Record::Settings))
            .chain(self.goals.values().cloned().map(Record::Goal))
            .chain(self.photos.values().cloned().map(Record::Photo))
            .chain(self.problems.values().cloned().map(Record::Problem))
            .chain(self.skill_links.values().cloned().map(Record::SkillLink))
            .chain(self.known_marks.values().cloned().map(Record::KnownMark))
            .chain(self.targets.values().cloned().map(Record::Target))
            .chain(self.topic_notes.values().cloned().map(Record::TopicNote))
    }
}

/// The database file: closing it, and backups.
impl Store {
    /// Moves the write-ahead log into the database file, so a copy of the file alone is complete.
    pub fn checkpoint(&self) {
        let _ = self.db.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |_| Ok(()));
    }

    /// Writes a compact copy of the data to a new file. The copy has no values of the sync, because
    /// they belong to this computer.
    pub fn copy_to(&self, path: &Path) -> Result<()> {
        self.db.execute("VACUUM INTO ?1", [path.to_string_lossy()])?;
        let copy = Connection::open(path)?;
        copy.execute_batch("DELETE FROM sync_info; DELETE FROM sync_out; DELETE FROM sync_stamps;")?;
        Ok(())
    }

    /// Replaces all data with the data of a copy. A failure keeps the data as it was. With the sync, the other
    /// computers get the changed records, and lose the records that the copy does not have. Without the sync,
    /// a repository that this computer joins later can have newer versions, and these must win.
    pub fn replace_with(&mut self, copy: &Store) -> Result<()> {
        let mut changes: Vec<Change> = Vec::new();
        for record in copy.records() {
            let (kind, id) = record.name();
            if self.record(kind, id).as_ref() != Some(&record) {
                changes.push(Change::put(record));
            }
        }
        for record in self.records() {
            let (kind, id) = record.name();
            if copy.record(kind, id).is_none() {
                changes.push(Change::Delete(kind, id.into()));
            }
        }
        if self.sending {
            return self.apply(changes);
        }
        let with_stamp = |change| {
            let record = match &change {
                Change::Put(record) => Some(&**record),
                Change::Delete(..) => None,
            };
            let stamp = self.old_stamp(record, &copy.logs);
            (change, stamp)
        };
        let changes = changes.into_iter().map(with_stamp).collect();
        self.save(changes, Vec::new(), false, None)
    }
}

/// The sync. `Server/` sends and reads the files.
impl Store {
    pub fn device(&self) -> &str {
        &self.device
    }

    fn stamps(&self) -> Result<HashMap<String, String>> {
        let mut rows = self.db.prepare("SELECT key, stamp FROM sync_stamps")?;
        let found = rows.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?;
        Ok(found.collect::<rusqlite::Result<_>>()?)
    }

    fn stamp(&self, key: &str) -> Option<String> {
        let mut row = self.db.prepare_cached("SELECT stamp FROM sync_stamps WHERE key = ?1").ok()?;
        row.query_row([key], |row| row.get(0)).ok()
    }

    /// Prepares all records for a repository that has none of them. Each record keeps the stamp of
    /// its last change, so a computer that connects later does not replace newer changes. Does
    /// nothing after the first time.
    pub fn start_sending(&mut self) -> Result<()> {
        if self.sending {
            return Ok(());
        }
        let tx = self.db.transaction()?;
        tx.execute("DELETE FROM sync_out", [])?;
        // The order of `Kind::ALL` puts a topic before the records that name it.
        for kind in Kind::ALL {
            let sql = "INSERT INTO sync_out (key) SELECT key FROM sync_stamps WHERE substr(key, 1, length(?1)) = ?1 ORDER BY key";
            tx.execute(sql, [kind.key("")])?;
        }
        write_info(&tx, "sending", "yes")?;
        tx.commit()?;
        self.sending = true;
        Ok(())
    }

    /// Forgets the repository. The next one gets all records, and this computer reads all its files.
    pub fn forget_repository(&mut self) -> Result<()> {
        self.db.execute("DELETE FROM sync_info WHERE key IN ('sending', 'lastSent') OR substr(key, 1, 8) = 'applied:'", [])?;
        self.sending = false;
        Ok(())
    }

    /// Gives this database a new device ID, because a copy of it on another computer has the same one. The
    /// repository gets all records again, and this computer reads all its files.
    pub fn take_new_device(&mut self) -> Result<()> {
        self.device = new_id();
        write_info(&self.db, "device", &self.device)?;
        self.forget_repository()
    }

    /// The changes that the repository does not have yet, oldest first.
    pub fn pending(&self, limit: usize) -> Result<Vec<(i64, String)>> {
        let mut rows = self.db.prepare(
            "SELECT seq, sync_out.key, stamp FROM sync_out JOIN sync_stamps ON sync_stamps.key = sync_out.key
             ORDER BY seq LIMIT ?1",
        )?;
        let found = rows.query_map([limit as i64], |row| {
            Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?))
        })?;
        let mut entries = Vec::new();
        for row in found {
            let (seq, key, stamp) = row?;
            let Some((name, id)) = key.split_once('/') else { continue };
            let Some(kind) = Kind::from_name(name) else { continue };
            let body = self.record(kind, id).map(|record| record.body()).transpose()?;
            entries.push((seq, json!({ "kind": name, "id": id, "s": stamp, "b": body }).to_string()));
        }
        Ok(entries)
    }

    pub fn pending_count(&self) -> i64 {
        self.db.query_row("SELECT count(*) FROM sync_out", [], |row| row.get(0)).unwrap_or_default()
    }

    /// Forgets the changes up to `seq`, because the repository has them.
    /// `path` is their file.
    pub fn sent(&mut self, seq: i64, path: &str) -> Result<()> {
        let tx = self.db.transaction()?;
        tx.execute("DELETE FROM sync_out WHERE seq <= ?1", [seq])?;
        write_info(&tx, LAST_SENT, path)?;
        tx.commit()?;
        Ok(())
    }

    /// The path of the last file that this computer sent.
    pub fn last_sent(&self) -> Option<String> {
        self.info(LAST_SENT)
    }

    /// Tells that the first sync prepared all records.
    pub fn is_sending(&self) -> bool {
        self.sending
    }

    /// The files of the other computers that this computer read before.
    pub fn applied(&self) -> Result<HashSet<String>> {
        let mut rows = self.db.prepare("SELECT substr(key, 9) FROM sync_info WHERE substr(key, 1, 8) = 'applied:'")?;
        let found = rows.query_map([], |row| row.get(0))?;
        Ok(found.collect::<rusqlite::Result<_>>()?)
    }

    /// Applies the entries of a file of another computer. For each record, the newest stamp wins.
    /// Returns the number of applied entries.
    pub fn apply_file(&mut self, file: &str, entries: &[Value]) -> Result<usize> {
        let mut newest: BTreeMap<String, (Change, String)> = BTreeMap::new();
        for entry in entries {
            let Some((kind, id, stamp)) = entry_name(entry) else { continue };
            self.last_stamp = self.last_stamp.max(stamp_time(stamp));
            if kind == Kind::TopicNote {
                self.note_replaced(entry, stamp);
            }
            let key = kind.key(id);
            let older = |other: Option<&String>| other.is_some_and(|other| other.as_str() >= stamp);
            if older(self.stamp(&key).as_ref()) || older(newest.get(&key).map(|(_, stamp)| stamp)) {
                continue;
            }
            let change = if entry["b"].is_null() {
                Change::Delete(kind, id.into())
            } else {
                // The ID of the entry and the ID of the record must be the same.
                match Record::read(kind, entry["b"].clone()) {
                    Ok(record) if record.name() == (kind, id) => Change::put(record),
                    _ => continue,
                }
            };
            newest.insert(key, (change, stamp.into()));
        }
        let applied = newest.len();
        let state = if entries.iter().all(is_known) { "yes" } else { SKIPPED };
        self.save(newest.into_values().collect(), Vec::new(), false, Some((file, state)))?;
        Ok(applied)
    }
}

/// Tells if a version of a note has all edits of an older one. `edits` has the time of the last edit of each
/// computer. `note_copies.rs` in `Server/` has the same rule for the notes there.
fn covers(newer: &TopicNote, older: &TopicNote) -> bool {
    let edits = |note: &TopicNote| note.other.get(EDITS).and_then(Value::as_object).cloned().unwrap_or_default();
    let known = edits(newer);
    edits(older).iter().all(|(device, time)| known.get(device).and_then(Value::as_u64) >= time.as_u64())
}

/// Tells whether this version can read an entry of another computer.
fn is_known(entry: &Value) -> bool {
    entry_name(entry).is_some_and(|(kind, _, _)| entry["b"].is_null() || Record::read(kind, entry["b"].clone()).is_ok())
}

fn entry_name(entry: &Value) -> Option<(Kind, &str, &str)> {
    let kind = Kind::from_name(entry["kind"].as_str()?)?;
    Some((kind, entry["id"].as_str()?, entry["s"].as_str()?))
}
