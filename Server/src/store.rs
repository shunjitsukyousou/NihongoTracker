//! The database. SQLite keeps the data, and memory holds a copy for fast statistics. Each change
//! goes to SQLite first, so a failed write leaves the copy as it was.
use std::collections::{BTreeMap, HashMap};
use std::path::Path;

use rusqlite::{params, Connection};
use serde_json::Value;

use crate::error::Result;
use crate::log::{date_text, Log};
use crate::xp::normalize_jiten;

const SCHEMA_VERSION: i64 = 1;
const SCHEMA: &str = "
CREATE TABLE logs (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  operation_id TEXT UNIQUE,
  body TEXT NOT NULL
) STRICT;
CREATE TABLE media (
  content_id TEXT NOT NULL,
  type TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (content_id, type)
) STRICT;
CREATE TABLE documents (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (kind, id)
) STRICT;
";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Kind {
    User,
    Tag,
    DailyGoal,
    LongTermGoal,
    MediaStatus,
}

impl Kind {
    const ALL: [Kind; 5] = [Kind::User, Kind::Tag, Kind::DailyGoal, Kind::LongTermGoal, Kind::MediaStatus];

    fn name(self) -> &'static str {
        match self {
            Kind::User => "user",
            Kind::Tag => "tag",
            Kind::DailyGoal => "dailyGoal",
            Kind::LongTermGoal => "longTermGoal",
            Kind::MediaStatus => "mediaStatus",
        }
    }
}

pub enum Change {
    PutLog(Box<Log>),
    DeleteLog(String),
    PutMedia(Value),
    DeleteMedia(String),
    Put(Kind, String, Value),
    Delete(Kind, String),
}

pub struct Store {
    db: Connection,
    logs: HashMap<String, Log>,
    media: HashMap<String, Vec<Value>>,
    documents: BTreeMap<(Kind, String), Value>,
}

pub fn media_type(media: &Value) -> &str {
    media["type"].as_str().unwrap_or_default()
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
            return Err(crate::error::ApiError::new(
                "common.internal",
                500,
                "A newer version of NihongoTracker made this database. Install the newer version.",
            ));
        }
        if version == 0 {
            let tx = db.transaction()?;
            tx.execute_batch(SCHEMA)?;
            tx.pragma_update(None, "user_version", SCHEMA_VERSION)?;
            tx.commit()?;
        }
        let mut store = Self { db, logs: HashMap::new(), media: HashMap::new(), documents: BTreeMap::new() };
        store.read_all()?;
        Ok(store)
    }

    fn read_all(&mut self) -> Result<()> {
        let mut rows = self.db.prepare("SELECT body FROM logs")?;
        for body in rows.query_map([], |row| row.get::<_, String>(0))? {
            let log: Log = serde_json::from_str(&body?)?;
            self.logs.insert(log.id.clone(), log);
        }
        let mut rows = self.db.prepare("SELECT content_id, body FROM media")?;
        for row in rows.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))? {
            let (id, body) = row?;
            self.media.entry(id).or_default().push(serde_json::from_str(&body)?);
        }
        let mut rows = self.db.prepare("SELECT id, body FROM documents WHERE kind = ?1")?;
        for kind in Kind::ALL {
            let found = rows.query_map([kind.name()], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))?;
            for row in found {
                let (id, body) = row?;
                self.documents.insert((kind, id), serde_json::from_str(&body)?);
            }
        }
        Ok(())
    }

    /// Saves all changes or none of them.
    pub fn apply(&mut self, changes: Vec<Change>) -> Result<()> {
        let tx = self.db.transaction()?;
        for change in &changes {
            match change {
                Change::PutLog(log) => tx.execute(
                    "INSERT INTO logs (id, date, operation_id, body) VALUES (?1, ?2, ?3, ?4)
                     ON CONFLICT (id) DO UPDATE SET date = ?2, operation_id = ?3, body = ?4",
                    params![log.id, date_text(&log.date), log.client_operation_id, serde_json::to_string(log)?],
                )?,
                Change::DeleteLog(id) => tx.execute("DELETE FROM logs WHERE id = ?1", [id])?,
                Change::PutMedia(media) => tx.execute(
                    "INSERT OR REPLACE INTO media (content_id, type, body) VALUES (?1, ?2, ?3)",
                    params![media["contentId"].as_str(), media_type(media), media.to_string()],
                )?,
                Change::DeleteMedia(id) => tx.execute("DELETE FROM media WHERE content_id = ?1", [id])?,
                Change::Put(kind, id, body) => tx.execute(
                    "INSERT OR REPLACE INTO documents (kind, id, body) VALUES (?1, ?2, ?3)",
                    params![kind.name(), id, body.to_string()],
                )?,
                Change::Delete(kind, id) => {
                    tx.execute("DELETE FROM documents WHERE kind = ?1 AND id = ?2", params![kind.name(), id])?
                }
            };
        }
        tx.commit()?;
        for change in changes {
            self.remember(change);
        }
        Ok(())
    }

    fn remember(&mut self, change: Change) {
        match change {
            Change::PutLog(log) => {
                self.logs.insert(log.id.clone(), *log);
            }
            Change::DeleteLog(id) => {
                self.logs.remove(&id);
            }
            Change::PutMedia(media) => {
                let items = self.media.entry(media["contentId"].as_str().unwrap_or_default().into()).or_default();
                items.retain(|item| media_type(item) != media_type(&media));
                items.push(media);
            }
            Change::DeleteMedia(id) => {
                self.media.remove(&id);
            }
            Change::Put(kind, id, body) => {
                self.documents.insert((kind, id), body);
            }
            Change::Delete(kind, id) => {
                self.documents.remove(&(kind, id));
            }
        }
    }

    pub fn logs(&self) -> impl Iterator<Item = &Log> {
        self.logs.values()
    }

    pub fn log(&self, id: &str) -> Option<&Log> {
        self.logs.get(id)
    }

    pub fn log_of_operation(&self, key: &str) -> Option<&Log> {
        self.logs.values().find(|log| log.client_operation_id.as_deref() == Some(key))
    }

    /// Finds a title. With the same ID in two types, the type of the log wins.
    pub fn media(&self, id: &str, kind: &str) -> Option<&Value> {
        let items = self.media.get(id)?;
        items.iter().find(|item| media_type(item) == kind).or_else(|| items.first())
    }

    /// Finds a title only when its type is also the same.
    pub fn title(&self, id: &str, kind: &str) -> Option<&Value> {
        self.media(id, kind).filter(|media| media_type(media) == kind)
    }

    pub fn all_media(&self) -> impl Iterator<Item = &Value> {
        self.media.values().flatten()
    }

    pub fn difficulty(&self, media_id: &str) -> Option<f64> {
        let items = self.media.get(media_id)?;
        normalize_jiten(items.iter().find_map(|item| item["jitenDifficulty"].as_f64()))
    }

    pub fn document(&self, kind: Kind, id: &str) -> Option<&Value> {
        self.documents.get(&(kind, id.to_string()))
    }

    pub fn document_ids(&self, kind: Kind) -> impl Iterator<Item = &str> {
        self.documents.range((kind, String::new())..).take_while(move |((found, _), _)| *found == kind).map(|((_, id), _)| id.as_str())
    }

    pub fn documents(&self, kind: Kind) -> impl Iterator<Item = &Value> {
        self.documents.range((kind, String::new())..).take_while(move |((found, _), _)| *found == kind).map(|(_, body)| body)
    }
}
