//! The database. SQLite keeps the data, and memory holds a copy for fast statistics. Each change
//! goes to SQLite first, so a failed write leaves the copy as it was.
use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::Path;

use rusqlite::{params, Connection};
use serde_json::Value;

use crate::cache::Cache;
use crate::error::Result;
use crate::languages;
use crate::log::{date_text, Log};
use crate::media;
use crate::xp::normalize_jiten;

pub const SCHEMA_VERSION: i64 = 2;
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
/// The lines of the texthooker sessions. A session can have thousands, so each line is a row.
const LINES_SCHEMA: &str = "
CREATE TABLE lines (
  session TEXT NOT NULL,
  id TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (session, id)
) STRICT;
";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Kind {
    User,
    Tag,
    DailyGoal,
    LongTermGoal,
    MediaStatus,
    Review,
    MediaList,
    ListComment,
    /// The like of a feed entry. Its ID is the one of the entry.
    Reaction,
    Comment,
    /// A title that the recommendations must not show.
    HiddenRecommendation,
    /// The link to the AniList account. It holds the access token, so no answer can contain it.
    Anilist,
    /// A texthooker session without its lines. Its ID is the one of the title, or `session-...`.
    TextSession,
    /// A paired phone, with the hash of its token.
    Phone,
    /// Tells that phones can connect. It exists only while the user allows this.
    PhoneAccess,
    /// A key for other programs, with the hash of the key.
    ApiKey,
    /// A program on this computer that opens a title. Its ID is `<type>:<contentId>`.
    Program,
    /// The time that a program had the focus, before the user logs it or discards it.
    PlaySession,
    /// A program that the user marked as not a game. Its ID is the lowercase path of the file.
    IgnoredProgram,
    /// A plan to finish a title by a date.
    Forecast,
    Notification,
    /// A route of a visual novel, which the owner adds by hand.
    VnRoute,
    VnEnding,
}

impl Kind {
    const ALL: [Kind; 23] = [
        Kind::User, Kind::Tag, Kind::DailyGoal, Kind::LongTermGoal, Kind::MediaStatus, Kind::Review, Kind::MediaList,
        Kind::ListComment, Kind::Reaction, Kind::Comment, Kind::HiddenRecommendation, Kind::Anilist,
        Kind::TextSession, Kind::Phone, Kind::PhoneAccess, Kind::ApiKey, Kind::Program, Kind::PlaySession,
        Kind::IgnoredProgram, Kind::Forecast, Kind::Notification, Kind::VnRoute,
        Kind::VnEnding,
    ];

    fn name(self) -> &'static str {
        match self {
            Kind::User => "user",
            Kind::Tag => "tag",
            Kind::DailyGoal => "dailyGoal",
            Kind::LongTermGoal => "longTermGoal",
            Kind::MediaStatus => "mediaStatus",
            Kind::Review => "review",
            Kind::MediaList => "mediaList",
            Kind::ListComment => "listComment",
            Kind::Reaction => "reaction",
            Kind::Comment => "comment",
            Kind::HiddenRecommendation => "hiddenRecommendation",
            Kind::Anilist => "anilist",
            Kind::TextSession => "textSession",
            Kind::Phone => "phone",
            Kind::PhoneAccess => "phoneAccess",
            Kind::ApiKey => "apiKey",
            Kind::Program => "program",
            Kind::PlaySession => "playSession",
            Kind::IgnoredProgram => "ignoredProgram",
            Kind::Forecast => "forecast",
            Kind::Notification => "notification",
            Kind::VnRoute => "vnRoute",
            Kind::VnEnding => "vnEnding",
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
    /// Adds a line to the end of a texthooker session.
    AddLine(String, Value),
    DeleteLine(String, String),
    DeleteLines(String),
}

pub struct Store {
    db: Connection,
    logs: HashMap<String, Log>,
    media: HashMap<String, Vec<Value>>,
    documents: BTreeMap<(Kind, String), Value>,
    lines: HashMap<String, Vec<Value>>,
    /// Titles without a log.
    cache: Cache,
    /// The only language that `logs` returns. Statistics of one language set it with
    /// `api::Scoped`, which gives no write access.
    scope: Option<String>,
}

pub fn media_type(media: &Value) -> &str {
    media["type"].as_str().unwrap_or_default()
}

impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        let cache = path.with_file_name("cache").join("titles.db");
        Self::load(Connection::open(path)?, Cache::open(&cache))
    }

    /// Moves the write-ahead log into the database file, so a copy of the file alone is complete.
    pub fn checkpoint(&self) {
        let _ = self.db.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |_| Ok(()));
    }

    /// Writes a compact copy of the database to a new file.
    pub fn copy_to(&self, path: &Path) -> Result<()> {
        self.db.execute("VACUUM INTO ?1", [path.to_string_lossy()])?;
        Ok(())
    }

    /// Replaces all data with the data of another database file, then reads it again. The tables
    /// change in one transaction, so a failure keeps the data as it was.
    pub fn replace_with(&mut self, path: &Path) -> Result<()> {
        self.db.execute("ATTACH DATABASE ?1 AS backup", [path.to_string_lossy()])?;
        let copied = self.copy_tables();
        self.db.execute("DETACH DATABASE backup", [])?;
        copied?;
        self.logs.clear();
        self.media.clear();
        self.documents.clear();
        self.lines.clear();
        self.read_all()
    }

    fn copy_tables(&mut self) -> Result<()> {
        let has_lines: bool = self.db.query_row(
            "SELECT count(*) FROM backup.sqlite_master WHERE type = 'table' AND name = 'lines'",
            [],
            |row| row.get::<_, i64>(0).map(|count| count > 0),
        )?;
        let tx = self.db.transaction()?;
        for table in ["logs", "media", "documents", "lines"] {
            tx.execute(&format!("DELETE FROM main.{table}"), [])?;
            if table != "lines" || has_lines {
                tx.execute(&format!("INSERT INTO main.{table} SELECT * FROM backup.{table}"), [])?;
            }
        }
        tx.commit()?;
        Ok(())
    }

    pub fn in_memory() -> Result<Self> {
        Self::load(Connection::open_in_memory()?, Cache::in_memory())
    }

    fn load(mut db: Connection, cache: Cache) -> Result<Self> {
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
        if version < SCHEMA_VERSION {
            let tx = db.transaction()?;
            if version < 1 {
                tx.execute_batch(SCHEMA)?;
            }
            tx.execute_batch(LINES_SCHEMA)?;
            tx.pragma_update(None, "user_version", SCHEMA_VERSION)?;
            tx.commit()?;
        }
        let mut store = Self {
            db,
            logs: HashMap::new(),
            media: HashMap::new(),
            documents: BTreeMap::new(),
            lines: HashMap::new(),
            cache,
            scope: None,
        };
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
        let mut rows = self.db.prepare("SELECT session, body FROM lines ORDER BY rowid")?;
        for row in rows.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))? {
            let (session, body) = row?;
            self.lines.entry(session).or_default().push(serde_json::from_str(&body)?);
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
                Change::AddLine(session, line) => tx
                    .prepare_cached("INSERT INTO lines (session, id, body) VALUES (?1, ?2, ?3)")?
                    .execute(params![session, line["id"].as_str(), line.to_string()])?,
                Change::DeleteLine(session, id) => {
                    tx.prepare_cached("DELETE FROM lines WHERE session = ?1 AND id = ?2")?.execute([session, id])?
                }
                Change::DeleteLines(session) => tx.execute("DELETE FROM lines WHERE session = ?1", [session])?,
            };
        }
        tx.commit()?;
        let mut removed = Vec::new();
        let mut removed_lines: HashMap<String, HashSet<String>> = HashMap::new();
        for change in changes {
            if let Change::DeleteLine(session, id) = change {
                removed_lines.entry(session).or_default().insert(id);
                continue;
            }
            if let Change::DeleteMedia(id) = &change {
                removed.extend(self.media.remove(id).unwrap_or_default());
            }
            self.remember(change);
        }
        for (session, ids) in removed_lines {
            if let Some(lines) = self.lines.get_mut(&session) {
                lines.retain(|line| !line["id"].as_str().is_some_and(|id| ids.contains(id)));
            }
        }
        if !removed.is_empty() {
            let saved = media::saved(self);
            let is_saved = |title: &Value| {
                let id = title["contentId"].as_str().unwrap_or_default();
                saved.contains(&(media_type(title).to_string(), id.to_string()))
            };
            removed.into_iter().filter(is_saved).for_each(|title| self.cache.put(title));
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
            Change::AddLine(session, line) => self.lines.entry(session).or_default().push(line),
            Change::DeleteLines(session) => {
                self.lines.remove(&session);
            }
            // `apply` removes these together, because one request can delete thousands.
            Change::DeleteLine(..) => {}
        }
    }

    pub fn logs(&self) -> impl Iterator<Item = &Log> {
        let scope = self.scope.as_deref();
        self.logs.values().filter(move |log| scope.is_none_or(|language| languages::of_log(log) == language))
    }

    pub fn scope(&self) -> Option<&str> {
        self.scope.as_deref()
    }

    pub fn set_scope(&mut self, language: Option<String>) {
        self.scope = language;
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

    /// Finds a title that the user logged or saved.
    pub fn known(&self, id: &str, kind: &str) -> Option<&Value> {
        self.title(id, kind).or_else(|| self.cache.get(id, kind))
    }

    /// Logged titles first, then saved ones. A title can be in both places.
    pub fn all_known(&self) -> impl Iterator<Item = &Value> {
        self.all_media().chain(self.cache.all())
    }

    /// Keeps a title that has no log in the cache.
    pub fn keep(&mut self, title: Value) {
        if self.title(title["contentId"].as_str().unwrap_or_default(), media_type(&title)).is_none() {
            self.cache.put(title);
        }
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

    /// The lines of a texthooker session in the order that they arrived.
    pub fn lines(&self, session: &str) -> &[Value] {
        self.lines.get(session).map_or(&[], Vec::as_slice)
    }
}
