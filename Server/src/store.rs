//! The database. SQLite keeps the data, and memory holds a copy for fast statistics. Each change
//! goes to SQLite first, so a failed write leaves the copy as it was.
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::path::Path;

use rusqlite::{params, Connection};
use serde::Deserialize;
use serde_json::Value;

use crate::cache::Cache;
use crate::covers;
use crate::error::Result;
use crate::languages;
use crate::library::Ref;
use crate::library_entries;
use crate::log::{date_text, parse_date, Log, ANKI};
use crate::media;
use crate::note_copies::{self, Replaced};
use crate::own_titles;
use crate::parts;
use crate::xp::normalize_jiten;

/// Raise this when the tables or the saved records change, or when a version removes data. The server
/// makes a backup before it opens a database with a lower version (`backup::before_update`).
pub const SCHEMA_VERSION: i64 = 12;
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

/// The tables of the sync (`sync.rs`). `sync_out` keeps the changes that this computer did not send
/// yet. `sync_stamps` keeps the stamp of the newest change of each record, also of deleted records.
const SYNC_SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS sync_out (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  entry TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS sync_stamps (
  key TEXT PRIMARY KEY,
  stamp TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS sync_info (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;
";

/// The value of `applied:<file>` in `sync_info` when the file has records that this version skipped.
const SKIPPED: &str = "skipped";

/// The key in `sync_info` of the path of the last file that this computer sent.
pub const LAST_SENT: &str = "lastSent";

/// The key in `sync_info` that exists while a joining computer reads the files of the remote.
const JOINING: &str = "joining";

/// The parts of the owner that the sync joins field by field. The other fields are at the top.
const OWNER_PARTS: [&str; 2] = ["/settings", "/settings/insightsDigest"];

/// Kinds of documents that older versions kept. `anilist` held the AniList link with its access
/// token. The others held likes, comments, ignored programs, reviews, and API keys.
const RETIRED_KINDS: [&str; 7] = ["anilist", "reaction", "comment", "listComment", "ignoredProgram", "review", "apiKey"];

/// Removes the data of removed features, so the app and its backups do not keep it. `read_all`
/// reads only known kinds, so without this step the rows stay in the file. Only a migration and a
/// restore call it, because both keep a copy of the data first. To remove more data, raise
/// `SCHEMA_VERSION` and call it again in the new step.
fn remove_retired(db: &Connection) -> Result<()> {
    for kind in RETIRED_KINDS {
        db.execute("DELETE FROM documents WHERE kind = ?1", [kind])?;
        db.execute("DELETE FROM sync_stamps WHERE substr(key, 1, length(?1)) = ?1", [format!("doc/{kind}/")])?;
    }
    db.execute(
        "DELETE FROM sync_out WHERE json_extract(entry, '$.t') = 'doc'
         AND json_extract(entry, '$.kind') IN ('reaction', 'comment', 'listComment', 'ignoredProgram', 'review')",
        [],
    )?;
    // Past immersion totals, the social privacy settings, and the alert of the match page.
    let fields = ["$.manualImmersion", "$.settings.socialPrivacy", "$.settings.hideUnmatchedLogsAlert"];
    for field in fields {
        db.execute(
            "UPDATE documents SET body = json_remove(body, ?1) WHERE kind = 'user' AND json_type(body, ?1) IS NOT NULL",
            [field],
        )?;
    }
    // The likes of lists.
    db.execute(
        "UPDATE documents SET body = json_remove(body, '$.liked')
         WHERE kind = 'mediaList' AND json_type(body, '$.liked') IS NOT NULL",
        [],
    )?;
    Ok(())
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Kind {
    User,
    Tag,
    DailyGoal,
    LongTermGoal,
    /// A goal for the time of the languages and of STEM together.
    StudyGoal,
    MediaStatus,
    MediaList,
    /// The nicknames of a title. Its ID is `<type>:<contentId>`.
    Nicknames,
    /// The own cover of a title. Its ID is `<type>:<contentId>`. See `covers.rs`.
    Cover,
    /// A title that the owner added by hand. Its ID is the one of the title. See `own_titles.rs`.
    OwnTitle,
    /// A title that the recommendations must not show.
    HiddenRecommendation,
    /// A texthooker session without its lines. Its ID is the one of the title, or `session-...`.
    TextSession,
    /// A paired phone, with the hash of its token.
    Phone,
    /// Tells that phones can connect. It exists only while the user allows this.
    PhoneAccess,
    /// A program on this computer that opens a title. Its ID is `<type>:<contentId>`.
    Program,
    /// The time that a program had the focus, before the user logs it or discards it.
    PlaySession,
    /// The time of a game that no program links yet. Its ID is the path of the game.
    DetectedGame,
    /// A plan to finish a title by a date.
    Forecast,
    Notification,
    /// A route of a visual novel, which the owner adds by hand.
    VnRoute,
    VnEnding,
    /// An Anki deck that counts toward a language.
    AnkiDeck,
    /// A log that the owner deleted on this computer. See `deleted_logs.rs`.
    DeletedLog,
    /// The cards of a quiz. See `quizzes.rs`.
    QuizDeck,
    /// The answers of one finished quiz.
    QuizReport,
    /// A real paper of an exam, which the owner imports. See `quiz_papers.rs`.
    QuizPaper,
    /// A line that the owner likes, on a title. See `saved_lines.rs`.
    SavedLine,
    /// The studios, writers, directors, and voice actors of a logged title. Its ID is `<type>:<contentId>`.
    /// See `makers.rs`.
    TitleMakers,
    /// A title that the owner put into a series or took out of one. Its ID is `<type>:<contentId>`. See
    /// `series.rs`.
    SeriesTitle,
    /// What the owner knows about the releases after a finished title. Its ID is `<type>:<contentId>`. See
    /// `release_alerts.rs`.
    ReleaseWatch,
    /// A page of the notebook of a title or of STEM. See `note_pages.rs`.
    NotePage,
    /// The switch and the categories of the story notes of a title. Its ID is `<type>:<contentId>`. See
    /// `notebooks.rs`.
    Notebook,
    /// The note for the next log of a title. Its ID is `<type>:<contentId>`.
    NoteDraft,
    /// Two titles whose notes the owner connected. Its ID has both titles.
    NoteConnection,
    /// The text of a note that a newer version replaced. See `note_copies.rs`.
    NoteCopy,
    /// A moment that the owner wrote into the story. See `story_moments.rs`.
    StoryMoment,
    /// A game or another program in the library, without the data of one computer. Its ID is
    /// `<type>:<contentId>`. See `library_entries.rs`.
    LibraryEntry,
    /// The name of a computer with the entries of the library that it has. Its ID is the one of the device.
    LibraryComputer,
}

impl Kind {
    const ALL: [Kind; 38] = [
        Kind::User, Kind::Tag, Kind::DailyGoal, Kind::LongTermGoal, Kind::StudyGoal, Kind::MediaStatus, Kind::MediaList,
        Kind::Nicknames, Kind::Cover, Kind::OwnTitle, Kind::HiddenRecommendation, Kind::TextSession, Kind::Phone, Kind::PhoneAccess, Kind::Program,
        Kind::PlaySession, Kind::DetectedGame, Kind::Forecast, Kind::Notification, Kind::VnRoute, Kind::VnEnding, Kind::AnkiDeck,
        Kind::DeletedLog, Kind::QuizDeck, Kind::QuizReport, Kind::QuizPaper, Kind::SavedLine, Kind::TitleMakers, Kind::SeriesTitle, Kind::ReleaseWatch,
        Kind::NotePage, Kind::Notebook, Kind::NoteDraft, Kind::NoteConnection, Kind::NoteCopy, Kind::StoryMoment, Kind::LibraryEntry, Kind::LibraryComputer,
    ];

    /// Tells whether the sync sends this kind to the other computers. Phones, programs, play
    /// sessions, texthooker sessions, notifications, and deleted logs belong to one computer. Each computer
    /// reads the makers of the titles itself, and tells about releases itself.
    pub fn syncs(self) -> bool {
        !matches!(
            self,
            Kind::TextSession
                | Kind::Phone
                | Kind::PhoneAccess
                | Kind::Program
                | Kind::PlaySession
                | Kind::DetectedGame
                | Kind::Notification
                | Kind::DeletedLog
                | Kind::TitleMakers
                | Kind::ReleaseWatch
        )
    }

    pub fn from_name(name: &str) -> Option<Kind> {
        Kind::ALL.into_iter().find(|kind| kind.name() == name)
    }

    fn name(self) -> &'static str {
        match self {
            Kind::User => "user",
            Kind::Tag => "tag",
            Kind::DailyGoal => "dailyGoal",
            Kind::LongTermGoal => "longTermGoal",
            Kind::StudyGoal => "studyGoal",
            Kind::MediaStatus => "mediaStatus",
            Kind::MediaList => "mediaList",
            Kind::Nicknames => "nicknames",
            Kind::Cover => "cover",
            Kind::OwnTitle => "ownTitle",
            Kind::HiddenRecommendation => "hiddenRecommendation",
            Kind::TextSession => "textSession",
            Kind::Phone => "phone",
            Kind::PhoneAccess => "phoneAccess",
            Kind::Program => "program",
            Kind::PlaySession => "playSession",
            Kind::DetectedGame => "detectedGame",
            Kind::Forecast => "forecast",
            Kind::Notification => "notification",
            Kind::VnRoute => "vnRoute",
            Kind::VnEnding => "vnEnding",
            Kind::AnkiDeck => "ankiDeck",
            Kind::DeletedLog => "deletedLog",
            Kind::QuizDeck => "quizDeck",
            Kind::QuizReport => "quizReport",
            Kind::QuizPaper => "quizPaper",
            Kind::SavedLine => "savedLine",
            Kind::TitleMakers => "titleMakers",
            Kind::SeriesTitle => "seriesTitle",
            Kind::ReleaseWatch => "releaseWatch",
            Kind::NotePage => "notePage",
            Kind::Notebook => "notebook",
            Kind::NoteDraft => "noteDraft",
            Kind::NoteConnection => "noteConnection",
            Kind::NoteCopy => "noteCopy",
            Kind::StoryMoment => "storyMoment",
            Kind::LibraryEntry => "libraryEntry",
            Kind::LibraryComputer => "libraryComputer",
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

/// Makes the stamps of the changes of this computer. A stamp is the time in milliseconds and the
/// device ID. A stamp is always larger than all stamps that this computer knows, also when the
/// clock of another computer is ahead.
struct Journal {
    device: String,
    last: u64,
}

impl Journal {
    fn next(&mut self) -> String {
        let now = u64::try_from(chrono::Utc::now().timestamp_millis()).unwrap_or_default();
        self.last = now.max(self.last + 1);
        stamp_text(self.last, &self.device)
    }

    fn see(&mut self, stamp: &str) {
        self.last = self.last.max(stamp_time(stamp));
    }
}

fn stamp_text(time: u64, device: &str) -> String {
    format!("{time:016}-{device}")
}

fn stamp_time(stamp: &str) -> u64 {
    stamp.split('-').next().and_then(|time| time.parse().ok()).unwrap_or_default()
}

/// The mark of a stamp of a computer that joins a remote with data. See `Store::journal_joined`.
const JOINED: char = '+';

/// The stamp of a record that is older than each change, also than the ones of the other computers.
fn first_stamp(device: &str) -> String {
    format!("{}{JOINED}{device}", stamp_text(0, device))
}

/// The moment of the last change of a record: the one that it keeps, or else the newest moment in it.
fn changed_at(body: &Value) -> Option<chrono::DateTime<chrono::Utc>> {
    fn newest(body: &Value) -> Option<chrono::DateTime<chrono::Utc>> {
        match body {
            Value::Object(fields) => fields
                .iter()
                .filter_map(|(name, value)| match value {
                    Value::String(text) if name.ends_with("At") => parse_date(text),
                    value => newest(value),
                })
                .max(),
            Value::Array(items) => items.iter().filter_map(newest).max(),
            _ => None,
        }
    }
    body["updatedAt"].as_str().and_then(parse_date).or_else(|| newest(body))
}

/// A row of `sync_stamps`, and the entry for `sync_out` when the change is one of this computer.
struct Stamp {
    key: String,
    stamp: String,
    entry: Option<String>,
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
    /// Set while the sync records the changes of this computer.
    journal: Option<Journal>,
}

pub fn media_type(media: &Value) -> &str {
    media["type"].as_str().unwrap_or_default()
}

impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        let cache = path.with_file_name("cache").join("titles.db");
        Self::load(Connection::open(path)?, Cache::open(&cache))
    }

    /// Opens the copy of a backup. It has no cache of titles, because its folder has other files too.
    pub fn open_copy(path: &Path) -> Result<Self> {
        Self::load(Connection::open(path)?, Cache::in_memory())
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
        remove_retired(&self.db)?;
        self.logs.clear();
        self.media.clear();
        self.documents.clear();
        self.lines.clear();
        self.read_all()?;
        // A backup from before the first sync has another owner ID. The other computers ignore it.
        if let Some(shared) = self.sync_info("owner") {
            let local = crate::user::owner_id(self);
            if !local.is_empty() {
                self.rename_owner(&local, &shared)?;
            }
        }
        // The backup can be from before the Anki type, and from before the library.
        self.convert_anki_logs()?;
        self.convert_programs()?;
        // The other computers must get the data of the backup, and lose the records that it does not have.
        if self.journal.is_some() {
            self.journal_all(true)?;
        }
        Ok(())
    }

    /// Older versions saved the time of Anki decks as `other` logs, which give no XP. Their description
    /// starts with "Anki:". This gives them the Anki type and its XP.
    fn convert_anki_logs(&mut self) -> Result<()> {
        let old = self.logs.values().filter(|log| log.kind == "other" && log.description.starts_with("Anki:"));
        let changes = old
            .map(|before| {
                let mut log = Log { kind: ANKI.into(), updated_at: chrono::Utc::now(), ..before.clone() };
                let (xp, breakdown) = crate::xp::for_edited_log(self, before, &log);
                log.xp = xp;
                log.xp_breakdown = Some(breakdown);
                Change::PutLog(Box::new(log))
            })
            .collect();
        self.apply(changes)
    }

    /// Tells that no other computer knows an entry of the library from here yet, as after the update that made it
    /// for a program. Who deleted the entry there did not know this program.
    fn is_first_entry(&self, key: &str, id: &str) -> bool {
        let is_old = self.stamp_of(key).is_some_and(|stamp| stamp_time(&stamp) == 0);
        let waits = || {
            let text = "SELECT 1 FROM sync_out WHERE json_extract(entry, '$.kind') = 'libraryEntry' AND json_extract(entry, '$.id') = ?1";
            self.db.query_row(text, [id], |_| Ok(())).is_ok()
        };
        is_old && library_entries::programs_of(self, id).next().is_some() && waits()
    }

    /// Gives the programs of an older version their entries in the library. Such an entry says nothing that the
    /// owner did now, so its stamp is older than all others. An entry that another computer has changed wins.
    pub(crate) fn convert_programs(&mut self) -> Result<()> {
        let changes = library_entries::convert(self);
        let Some(device) = self.journal.as_ref().map(|journal| journal.device.clone()) else { return self.save(changes, Vec::new()) };
        let entries = changes.iter().filter_map(|change| self.entry(change, &[]));
        let stamps = entries.map(|(key, mut entry)| {
            let stamp = first_stamp(&device);
            entry["s"] = Value::String(stamp.clone());
            Stamp { key, stamp, entry: Some(entry.to_string()) }
        });
        let stamps = stamps.collect();
        self.save(changes, stamps)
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
            if version < 2 {
                tx.execute_batch(LINES_SCHEMA)?;
            }
            if version < 3 {
                tx.execute_batch(SYNC_SCHEMA)?;
            }
            if version < 4 {
                // Older versions marked files as read when they skipped records of newer versions.
                // The stamps make a second read safe.
                tx.execute("DELETE FROM sync_info WHERE substr(key, 1, 8) = 'applied:'", [])?;
            }
            if version < 8 {
                remove_retired(&tx)?;
            }
            // The step to 7 needs the whole store, so the last version comes after it.
            tx.pragma_update(None, "user_version", version.max(6))?;
            tx.commit()?;
        }
        // An update starts the program again, so this version may know the records that the last
        // one skipped.
        db.execute("DELETE FROM sync_info WHERE substr(key, 1, 8) = 'applied:' AND value = ?1", [SKIPPED])?;
        let mut store = Self {
            db,
            logs: HashMap::new(),
            media: HashMap::new(),
            documents: BTreeMap::new(),
            lines: HashMap::new(),
            cache,
            scope: None,
            journal: None,
        };
        store.read_all()?;
        if let Some(device) = store.sync_info("device").filter(|_| store.sync_info("journal").is_some()) {
            let newest: Option<String> = store.db.query_row("SELECT max(stamp) FROM sync_stamps", [], |row| row.get(0))?;
            store.journal = Some(Journal { device, last: newest.as_deref().map_or(0, stamp_time) });
        }
        if version < 7 {
            store.convert_anki_logs()?;
        }
        if version < 12 {
            store.convert_programs()?;
        }
        if version < SCHEMA_VERSION {
            store.db.pragma_update(None, "user_version", SCHEMA_VERSION)?;
        }
        Ok(store)
    }

    fn read_all(&mut self) -> Result<()> {
        self.read_tables()?;
        let own: Vec<String> = self.document_ids(Kind::OwnTitle).map(String::from).collect();
        own.iter().for_each(|id| self.show_own_title(id));
        // The cache can still show the covers of the data before a restore.
        self.media.values_mut().flatten().chain(self.cache.all_mut()).for_each(covers::remove);
        let titles: Vec<Ref> = self.documents(Kind::Cover).filter_map(covers::title_of).collect();
        titles.iter().for_each(|(kind, id)| self.show_cover(kind, id));
        Ok(())
    }

    fn read_tables(&mut self) -> Result<()> {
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

    /// Shows the right cover on a title in the memory: the one of the owner, or the one of its source.
    fn show_cover(&mut self, kind: &str, id: &str) {
        let record = self.documents.get(&(Kind::Cover, covers::key(kind, id)));
        let stored = self.media.get_mut(id).into_iter().flatten().filter(|media| media_type(media) == kind);
        for media in stored.chain(self.cache.get_mut(id, kind)) {
            match record {
                Some(record) => covers::show(media, record),
                None => covers::remove(media),
            }
        }
    }

    /// Puts a title of the owner between the logged titles, or takes a deleted one away.
    fn show_own_title(&mut self, id: &str) {
        match self.document(Kind::OwnTitle, id).cloned() {
            Some(title) => self.media.insert(id.into(), vec![title]),
            None => self.media.remove(id),
        };
    }

    /// Saves all changes or none of them.
    pub fn apply(&mut self, changes: Vec<Change>) -> Result<()> {
        // A log that comes back brings its title, and a title of the owner is a record of its own.
        let changes = changes.into_iter().map(|change| match change {
            Change::PutMedia(media) => match media["contentId"].as_str().filter(|id| own_titles::is_own(id)).map(String::from) {
                Some(id) if self.document(Kind::OwnTitle, &id).is_none() => {
                    Change::Put(Kind::OwnTitle, id, covers::without(media))
                }
                _ => Change::PutMedia(media),
            },
            other => other,
        });
        let mut changes: Vec<Change> = changes.collect();
        if let Some(journal) = &self.journal {
            for change in &mut changes {
                if let Change::Put(kind, id, body) = change {
                    if note_copies::keeps_text(*kind) {
                        note_copies::mark_edit(body, self.document(*kind, id), &journal.device);
                    }
                }
            }
        }
        let stamps = self.journal_entries(&changes, false);
        self.save(changes, stamps)
    }

    fn save(&mut self, mut changes: Vec<Change>, stamps: Vec<Stamp>) -> Result<()> {
        // The record of an own title is the title, so it needs no copy.
        changes.retain(|change| match change {
            Change::PutMedia(media) => media["contentId"].as_str().is_none_or(|id| self.document(Kind::OwnTitle, id).is_none()),
            _ => true,
        });
        let (mut shown, mut own) = (Vec::new(), Vec::new());
        for change in &mut changes {
            match change {
                Change::Put(Kind::OwnTitle, id, _) | Change::Delete(Kind::OwnTitle, id) => own.push(id.clone()),
                Change::DeleteMedia(id) if own_titles::is_own(id) => own.push(id.clone()),
                Change::PutMedia(media) => {
                    covers::remove(media);
                    shown.extend(media["contentId"].as_str().map(|id| (media_type(media).to_string(), id.to_string())));
                }
                Change::Put(Kind::Cover, key, _) | Change::Delete(Kind::Cover, key) => {
                    shown.extend(key.split_once(':').map(|(kind, id)| (kind.to_string(), id.to_string())));
                }
                _ => {}
            }
        }
        let tx = self.db.transaction()?;
        for stamp in &stamps {
            tx.prepare_cached("INSERT OR REPLACE INTO sync_stamps (key, stamp) VALUES (?1, ?2)")?
                .execute([&stamp.key, &stamp.stamp])?;
            if let Some(entry) = &stamp.entry {
                tx.prepare_cached("INSERT INTO sync_out (entry) VALUES (?1)")?.execute([entry])?;
            }
        }
        for change in &changes {
            let gone = match change {
                Change::DeleteLog(id) => Some(log_key(id)),
                Change::Delete(kind, id) => Some(document_key(*kind, id)),
                _ => None,
            };
            // A record that comes back is a new one, so its parts have its stamp.
            if let Some(key) = gone.filter(|key| parts::has_parts(key)) {
                let (first, end) = (format!("{}{key}/", parts::PREFIX), format!("{}{key}0", parts::PREFIX));
                tx.prepare_cached("DELETE FROM sync_stamps WHERE key >= ?1 AND key < ?2")?.execute([first, end])?;
            }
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
        for id in own {
            self.show_own_title(&id);
            removed.retain(|title: &Value| title["contentId"] != id.as_str());
            shown.extend(self.media.get(&id).into_iter().flatten().map(|title| (media_type(title).to_string(), id.clone())));
        }
        if !removed.is_empty() {
            let saved = media::saved(self);
            let is_saved = |title: &Value| {
                let id = title["contentId"].as_str().unwrap_or_default();
                saved.contains(&(media_type(title).to_string(), id.to_string()))
            };
            for title in removed.into_iter().filter(is_saved) {
                shown.extend(title["contentId"].as_str().map(|id| (media_type(&title).to_string(), id.to_string())));
                self.cache.put(covers::without(title));
            }
        }
        shown.iter().for_each(|(kind, id)| self.show_cover(kind, id));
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
        let (kind, id) = (media_type(&title).to_string(), title["contentId"].as_str().unwrap_or_default().to_string());
        if self.title(&id, &kind).is_none() {
            self.cache.put(covers::without(title));
            self.show_cover(&kind, &id);
        }
    }

    pub fn all_media(&self) -> impl Iterator<Item = &Value> {
        self.media.values().flatten()
    }

    /// The difficulty of a title on the scale of the XP formula, from 0 to 100.
    pub fn difficulty(&self, media_id: &str) -> Option<f64> {
        normalize_jiten(self.jiten_difficulty(media_id))
    }

    /// The same difficulty on the scale of Jiten, from 0 to 5.
    pub fn jiten_difficulty(&self, media_id: &str) -> Option<f64> {
        let difficulty = self.media.get(media_id)?.iter().find_map(|item| item["jitenDifficulty"].as_f64());
        difficulty.filter(|difficulty| *difficulty >= 0.0)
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

/// The key of a record in `sync_stamps`.
fn log_key(id: &str) -> String {
    format!("log/{id}")
}

fn media_key(kind: &str, id: &str) -> String {
    format!("media/{kind}/{id}")
}

fn document_key(kind: Kind, id: &str) -> String {
    format!("doc/{}/{id}", kind.name())
}

/// The key of the stamp of one field of the owner. The database has only one owner.
fn field_key(path: &str) -> String {
    format!("field{path}")
}

/// The paths of the fields of the owner that sync on their own.
fn owner_fields(owner: &Value) -> Vec<String> {
    let mut found = Vec::new();
    for part in std::iter::once("").chain(OWNER_PARTS) {
        let fields = owner.pointer(part).and_then(Value::as_object).into_iter().flat_map(|fields| fields.keys());
        // The ID is the same on all computers.
        let paths = fields.map(|name| format!("{part}/{name}")).filter(|path| path != "/_id");
        found.extend(paths.filter(|path| !(OWNER_PARTS.contains(&path.as_str()) && owner.pointer(path).is_some_and(Value::is_object))));
    }
    found
}

/// Sets a field of the owner, or removes it.
fn set_field(owner: &mut Value, path: &str, value: Option<&Value>) {
    let Some((part, name)) = path.rsplit_once('/') else { return };
    let mut parent = owner;
    for step in part.split('/').filter(|step| !step.is_empty()) {
        if !parent[step].is_object() {
            parent[step] = serde_json::json!({});
        }
        parent = &mut parent[step];
    }
    match (value, parent.as_object_mut()) {
        (Some(value), _) => parent[name] = value.clone(),
        (None, Some(fields)) => drop(fields.shift_remove(name)),
        (None, None) => {}
    }
}

/// The sync. `sync.rs` sends and reads the entries, and this part keeps them.
impl Store {
    pub fn sync_info(&self, key: &str) -> Option<String> {
        self.db.query_row("SELECT value FROM sync_info WHERE key = ?1", [key], |row| row.get(0)).ok()
    }

    /// Sets values of the sync. `None` removes a value.
    pub fn set_sync_info(&mut self, values: &[(&str, Option<&str>)]) -> Result<()> {
        let tx = self.db.transaction()?;
        for (key, value) in values {
            match value {
                Some(value) => tx.execute("INSERT OR REPLACE INTO sync_info (key, value) VALUES (?1, ?2)", [key, value])?,
                None => tx.execute("DELETE FROM sync_info WHERE key = ?1", [key])?,
            };
        }
        tx.commit()?;
        Ok(())
    }

    /// Removes the values of the sync whose key starts with `prefix`.
    pub fn clear_sync_info(&mut self, prefix: &str) -> Result<()> {
        self.db.execute("DELETE FROM sync_info WHERE substr(key, 1, length(?1)) = ?1", [prefix])?;
        Ok(())
    }

    pub fn sync_info_keys(&self, prefix: &str) -> Result<HashSet<String>> {
        let mut rows = self.db.prepare("SELECT key FROM sync_info WHERE substr(key, 1, length(?1)) = ?1")?;
        let keys = rows.query_map([prefix], |row| row.get::<_, String>(0))?.collect::<rusqlite::Result<_>>()?;
        Ok(keys)
    }

    pub fn is_journaling(&self) -> bool {
        self.journal.is_some()
    }

    /// Starts to record the changes of this computer with the stamps of `device`.
    pub fn start_journal(&mut self, device: &str) -> Result<()> {
        self.set_sync_info(&[("device", Some(device)), ("journal", Some("on"))])?;
        let newest: Option<String> = self.db.query_row("SELECT max(stamp) FROM sync_stamps", [], |row| row.get(0))?;
        self.journal = Some(Journal { device: device.into(), last: newest.as_deref().map_or(0, stamp_time) });
        Ok(())
    }

    /// The entries of the changes that the other computers must get, with new stamps. With
    /// `is_whole`, all parts of each record get a new stamp, not only the changed ones.
    fn journal_entries(&mut self, changes: &[Change], is_whole: bool) -> Vec<Stamp> {
        if self.journal.is_none() {
            return Vec::new();
        }
        let found: Vec<(String, Value)> = changes.iter().filter_map(|change| self.entry(change, changes)).collect();
        let mut stamps = Vec::new();
        for (key, mut entry) in found {
            let stamp = self.journal.as_mut().expect("the journal is on").next();
            entry["s"] = Value::String(stamp.clone());
            if entry["kind"] == Kind::User.name() && entry["b"].is_object() {
                let fields = self.changed_fields(&key, &entry, &stamp, is_whole);
                entry["f"] = serde_json::json!(fields);
                stamps.extend(fields.into_iter().map(|(path, stamp)| Stamp { key: field_key(&path), stamp, entry: None }));
            }
            // A restore gives all records a new stamp, and `journal_all` removed the ones of the parts.
            if let Some(old) = self.body_of(&key).filter(|_| !is_whole && parts::has_parts(&key) && entry["b"].is_object()) {
                let changed = parts::names(&key).into_iter().map(|part| {
                    let kept = parts::is_same(&key, part, &old, &entry["b"]).then(|| self.part_stamp(&key, part)).flatten();
                    (part, kept.unwrap_or_else(|| stamp.clone()))
                });
                let changed: BTreeMap<&str, String> = changed.collect();
                entry["f"] = serde_json::json!(changed);
                stamps.extend(changed.into_iter().map(|(part, stamp)| Stamp { key: parts::stamp_key(&key, part), stamp, entry: None }));
            }
            stamps.push(Stamp { key, stamp, entry: Some(entry.to_string()) });
        }
        stamps
    }

    /// The stamp of the last change of a part of a record.
    fn part_stamp(&self, key: &str, part: &str) -> Option<String> {
        self.stamp_of(&parts::stamp_key(key, part)).or_else(|| self.stamp_of(key))
    }

    /// The stamps of all parts of a record for an entry with the old stamp of the record.
    fn known_parts(&self, key: &str) -> Value {
        let has_own = |part: &&str| self.stamp_of(&parts::stamp_key(key, part)).is_some();
        if !parts::has_parts(key) || !parts::names(key).iter().any(has_own) {
            return Value::Null;
        }
        parts::names(key).into_iter().filter_map(|part| Some((part.to_string(), Value::String(self.part_stamp(key, part)?)))).collect()
    }

    /// Joins a record of another computer with the one of this computer. For each part, the newest change wins.
    /// Gives the joined record and the new stamps of its parts, or nothing when the newest record wins as a whole.
    fn join_parts(&self, key: &str, entry: &Value) -> Option<(Value, Vec<Stamp>)> {
        if !parts::has_parts(key) || !entry["b"].is_object() {
            return None;
        }
        let own = self.body_of(key);
        // A new record brings the stamps of its parts, because another computer can have a newer one of them.
        if entry["f"].is_null() && (own.is_none() || self.known_parts(key).is_null()) {
            return None;
        }
        let (mut stamps, mut theirs) = (Vec::new(), Vec::new());
        for part in parts::names(key) {
            // An older version sends no stamps of parts, so all parts have the stamp of the entry.
            let new = entry["f"][part].as_str().or(entry["s"].as_str()).unwrap_or_default();
            let known = own.as_ref().and_then(|_| self.part_stamp(key, part)).unwrap_or_default();
            if known.as_str() < new {
                theirs.push(part);
            }
            stamps.push(Stamp { key: parts::stamp_key(key, part), stamp: known.max(new.into()), entry: None });
        }
        let own = own.unwrap_or_else(|| entry["b"].clone());
        Some((parts::join(key, &own, &entry["b"], |part| theirs.contains(&part)), stamps))
    }

    /// Joins two logs of one operation, this computer's log `own` and the log `theirs` of `entry`. The one with the
    /// lower ID stays, and it gets each part that is newer in the other one. For example, two computers can log
    /// the same Anki reviews, and the later log has more of them. All computers compute the same stamps, so they
    /// need no order. Gives nothing when the log that stays has the newest parts.
    fn join_twins(&self, own: &str, theirs: &str, entry: &Value) -> Option<(Change, Vec<Stamp>)> {
        let own_key = log_key(own);
        let of_own = |part: &str| self.part_stamp(&own_key, part).unwrap_or_default();
        let of_theirs = |part: &str| entry["f"][part].as_str().or(entry["s"].as_str()).unwrap_or_default().to_string();
        let own_body = self.body_of(&own_key)?;
        let is_own_kept = own < theirs;
        let (kept, other) = if is_own_kept { (&own_body, &entry["b"]) } else { (&entry["b"], &own_body) };
        let id = own.min(theirs);
        let key = log_key(id);
        let is_newer = |part: &str| if is_own_kept { of_theirs(part) > of_own(part) } else { of_own(part) > of_theirs(part) };
        let mut joined = parts::join(&key, kept, other, is_newer);
        joined["_id"] = id.into();
        joined["createdAt"] = kept["createdAt"].clone();
        if joined == *kept {
            return None;
        }
        let log: Log = serde_json::from_value(joined).ok()?;
        let change = Change::PutLog(Box::new(log));
        let stamps: BTreeMap<&str, String> = parts::names(&key).into_iter().map(|part| (part, of_own(part).max(of_theirs(part)))).collect();
        let newest = stamps.values().max()?.clone().max(self.stamp_of(&own_key)?).max(entry["s"].as_str()?.into());
        let (_, mut sent) = self.entry(&change, &[])?;
        sent["s"] = Value::String(newest.clone());
        sent["f"] = serde_json::json!(stamps);
        let mut found: Vec<Stamp> =
            stamps.into_iter().map(|(part, stamp)| Stamp { key: parts::stamp_key(&key, part), stamp, entry: None }).collect();
        found.push(Stamp { key, stamp: newest, entry: Some(sent.to_string()) });
        Some((change, found))
    }

    /// The stamps of all fields of a changed owner. A field that did not change keeps its stamp, so it
    /// does not replace a change of another computer.
    fn changed_fields(&self, key: &str, entry: &Value, stamp: &str, whole: bool) -> BTreeMap<String, String> {
        let old = entry["id"].as_str().and_then(|id| self.document(Kind::User, id));
        let before = self.stamp_of(key);
        let paths = owner_fields(&entry["b"]).into_iter().chain(old.into_iter().flat_map(owner_fields));
        paths
            .map(|path| {
                let is_same = !whole && old.is_some_and(|old| old.pointer(&path) == entry["b"].pointer(&path));
                let kept = is_same.then(|| self.stamp_of(&field_key(&path)).or_else(|| before.clone())).flatten();
                (path, kept.unwrap_or_else(|| stamp.to_string()))
            })
            .collect()
    }

    /// Joins the owner of another computer with the one of this computer. For each field, the newest
    /// change wins. Gives the joined owner and the new stamps of its fields.
    fn join_owner(&self, key: &str, id: &str, entry: &Value) -> (Value, Vec<Stamp>) {
        let (stamp, theirs) = (entry["s"].as_str().unwrap_or_default(), &entry["b"]);
        let before = self.stamp_of(key);
        let mut joined = self.document(Kind::User, id).cloned().unwrap_or_else(|| serde_json::json!({}));
        let mut stamps = Vec::new();
        let paths: BTreeSet<String> = owner_fields(theirs).into_iter().chain(owner_fields(&joined)).collect();
        for path in paths {
            // An older version sends no stamps of fields, so all fields have the stamp of the entry.
            let new = entry["f"][&path].as_str().or_else(|| entry["f"].is_null().then_some(stamp));
            let own = self.stamp_of(&field_key(&path)).or_else(|| before.clone());
            if let Some(new) = new.filter(|new| own.as_deref().is_none_or(|own| own < *new)) {
                set_field(&mut joined, &path, theirs.pointer(&path));
                stamps.push(Stamp { key: field_key(&path), stamp: new.into(), entry: None });
            } else if let Some(own) = own {
                // The stamp of the whole owner can change now, so the field needs its own.
                stamps.push(Stamp { key: field_key(&path), stamp: own, entry: None });
            }
        }
        (joined, stamps)
    }

    /// The key and the entry of a change, without the stamp. Deleted titles have no entry, because
    /// each computer removes a title when it has no log. A log entry contains its title, so a
    /// computer that removed the title can add it again.
    fn entry(&self, change: &Change, all: &[Change]) -> Option<(String, Value)> {
        let entry = match change {
            Change::PutLog(log) => {
                let title = log.media_id.as_deref().and_then(|id| {
                    let same = |media: &Value| media["contentId"].as_str() == Some(id);
                    let added = all.iter().rev().find_map(|change| match change {
                        Change::PutMedia(media) if same(media) => Some(media),
                        _ => None,
                    });
                    added.or_else(|| self.media(id, &log.kind)).cloned().map(covers::without)
                });
                let body = serde_json::to_value(log).ok()?;
                (log_key(&log.id), serde_json::json!({ "t": "log", "id": log.id, "b": body, "m": title }))
            }
            Change::DeleteLog(id) => (log_key(id), serde_json::json!({ "t": "log", "id": id, "b": null })),
            Change::PutMedia(media) => {
                let (kind, id) = (media_type(media), media["contentId"].as_str().filter(|id| !own_titles::is_own(id))?);
                (media_key(kind, id), serde_json::json!({ "t": "media", "type": kind, "id": id, "b": covers::without(media.clone()) }))
            }
            Change::Put(kind, id, body) if kind.syncs() => (
                document_key(*kind, id),
                serde_json::json!({ "t": "doc", "kind": kind.name(), "id": id, "b": body }),
            ),
            Change::Delete(kind, id) if kind.syncs() => (
                document_key(*kind, id),
                // A deletion tells which edits of a note it knew.
                serde_json::json!({
                    "t": "doc", "kind": kind.name(), "id": id, "b": null,
                    "v": self.document(*kind, id).filter(|_| note_copies::keeps_text(*kind)).map(|note| &note["edits"]),
                }),
            ),
            _ => return None,
        };
        Some(entry)
    }

    /// Records all data that the sync sends, with new stamps. Records that the store knew before
    /// and does not have now are recorded as deleted. Without `with_owner`, the owner is not
    /// recorded, so the owner of the other computers stays.
    pub fn journal_all(&mut self, with_owner: bool) -> Result<usize> {
        let changes = self.all_changes(with_owner)?;
        self.db.execute("DELETE FROM sync_stamps WHERE substr(key, 1, length(?1)) = ?1", [parts::PREFIX])?;
        let stamps = self.journal_entries(&changes, true);
        let count = stamps.iter().filter(|stamp| stamp.entry.is_some()).count();
        // Deletions of records that the store does not have change nothing in the tables.
        let changes = changes.into_iter().filter(|change| !matches!(change, Change::DeleteLog(_) | Change::Delete(..))).collect();
        self.save(changes, stamps)?;
        Ok(count)
    }

    /// Records all data of a computer that joins a remote with data, except the owner. Its data can be an
    /// older copy of that data, for example from a backup. So a record without a stamp gets one that is older
    /// than all others, and `apply_remote` compares the moments in both versions until `end_join`.
    pub fn journal_joined(&mut self) -> Result<()> {
        let Some(device) = self.journal.as_ref().map(|journal| journal.device.clone()) else { return Ok(()) };
        let changes = self.all_changes(false)?;
        let mut stamps = Vec::new();
        for (key, mut entry) in changes.iter().filter_map(|change| self.entry(change, &changes)) {
            let stamp = self.stamp_of(&key).unwrap_or_else(|| first_stamp(&device));
            entry["s"] = Value::String(stamp.clone());
            stamps.push(Stamp { key, stamp, entry: Some(entry.to_string()) });
        }
        self.save(Vec::new(), stamps)?;
        self.set_sync_info(&[(JOINING, Some("yes"))])
    }

    /// The joining computer has read all files of the remote.
    pub fn end_join(&mut self) -> Result<()> {
        self.set_sync_info(&[(JOINING, None)])
    }

    /// Prepares all records for a remote that lost its files. Each record keeps its stamp, so old data
    /// of this computer does not replace newer data of another one.
    pub fn resend_all(&mut self) -> Result<()> {
        let changes = self.all_changes(true)?;
        let mut stamps = Vec::new();
        for (key, mut entry) in changes.iter().filter_map(|change| self.entry(change, &changes)) {
            // Only a record that this computer never sent and never received has no stamp.
            let Some(stamp) = self.stamp_of(&key) else { continue };
            entry["s"] = Value::String(stamp.clone());
            if entry["kind"] == Kind::User.name() && entry["b"].is_object() {
                entry["f"] = serde_json::json!(self.changed_fields(&key, &entry, &stamp, false));
            } else if entry["b"].is_object() {
                entry["f"] = self.known_parts(&key);
            }
            stamps.push(Stamp { key, stamp, entry: Some(entry.to_string()) });
        }
        self.clear_sync_pending()?;
        self.clear_sync_info("applied:")?;
        self.save(Vec::new(), stamps)
    }

    /// All records that the sync sends, with the deletions of records that the store knew before.
    fn all_changes(&self, with_owner: bool) -> Result<Vec<Change>> {
        let mut changes: Vec<Change> = self.logs.values().map(|log| Change::PutLog(Box::new(log.clone()))).collect();
        changes.extend(self.all_media().cloned().map(Change::PutMedia));
        changes.extend(
            self.documents
                .iter()
                .filter(|((kind, _), _)| kind.syncs() && (with_owner || *kind != Kind::User))
                .map(|((kind, id), body)| Change::Put(*kind, id.clone(), body.clone())),
        );
        let mut known = self.db.prepare("SELECT key FROM sync_stamps WHERE key NOT LIKE 'media/%'")?;
        let keys: Vec<String> = known.query_map([], |row| row.get(0))?.collect::<rusqlite::Result<_>>()?;
        drop(known);
        for key in keys {
            if let Some(id) = key.strip_prefix("log/") {
                if !self.logs.contains_key(id) {
                    changes.push(Change::DeleteLog(id.into()));
                }
            } else if let Some((kind, id)) = key.strip_prefix("doc/").and_then(|rest| rest.split_once('/')) {
                let kind = Kind::from_name(kind).filter(|kind| kind.syncs());
                if let Some(kind) = kind.filter(|kind| self.document(*kind, id).is_none()) {
                    changes.push(Change::Delete(kind, id.into()));
                }
            }
        }
        Ok(changes)
    }

    /// The entries that this computer did not send yet, oldest first.
    pub fn sync_pending(&self, limit: usize) -> Result<Vec<(i64, String)>> {
        let mut rows = self.db.prepare("SELECT seq, entry FROM sync_out ORDER BY seq LIMIT ?1")?;
        let found = rows.query_map([limit as i64], |row| Ok((row.get(0)?, row.get(1)?)))?;
        Ok(found.collect::<rusqlite::Result<_>>()?)
    }

    pub fn sync_pending_count(&self) -> i64 {
        self.db.query_row("SELECT count(*) FROM sync_out", [], |row| row.get(0)).unwrap_or_default()
    }

    /// Forgets the entries up to `seq`, because the file at `path` of the remote has them.
    pub fn sync_sent(&mut self, seq: i64, path: &str) -> Result<()> {
        let tx = self.db.transaction()?;
        tx.execute("DELETE FROM sync_out WHERE seq <= ?1", [seq])?;
        tx.execute("INSERT OR REPLACE INTO sync_info (key, value) VALUES (?1, ?2)", [LAST_SENT, path])?;
        tx.commit()?;
        Ok(())
    }

    /// Removes all entries that wait, so a new remote gets the data again from `journal_all`.
    pub fn clear_sync_pending(&mut self) -> Result<()> {
        self.db.execute("DELETE FROM sync_out", [])?;
        Ok(())
    }

    fn stamp_of(&self, key: &str) -> Option<String> {
        self.db.query_row("SELECT stamp FROM sync_stamps WHERE key = ?1", [key], |row| row.get(0)).ok()
    }

    /// Applies a file of another computer and remembers it. A file with records of a newer version
    /// gets the value `SKIPPED`, so the next start of the program reads it again.
    pub fn apply_file(&mut self, path: &str, entries: &[Value]) -> Result<usize> {
        let applied = self.apply_remote(entries)?;
        let state = if entries.iter().all(is_known) { "yes" } else { SKIPPED };
        self.set_sync_info(&[(&format!("applied:{path}"), Some(state))])?;
        Ok(applied)
    }

    /// Applies the entries of another computer. For each record, the entry with the newest stamp
    /// wins, so the order of the entries does not matter. Returns the number of applied entries.
    pub fn apply_remote(&mut self, entries: &[Value]) -> Result<usize> {
        let mut newest: HashMap<String, &Value> = HashMap::new();
        for entry in entries {
            let Some(key) = remote_key(entry) else { continue };
            let stamp = entry["s"].as_str().unwrap_or_default();
            if newest.get(&key).is_none_or(|known| known["s"].as_str().unwrap_or_default() < stamp) {
                newest.insert(key, entry);
            }
        }
        let kept = self.newer_than_remote(&newest, entries);
        let replaced: Vec<Replaced> =
            newest.iter().filter_map(|(key, entry)| self.replaced_by(key, entry, kept.iter().any(|stamp| stamp.key == *key))).collect();
        newest.retain(|key, _| !kept.iter().any(|stamp| stamp.key == *key));
        let (copies, mut copy_stamps) = self.copies(replaced, |key| newest.contains_key(key));
        copy_stamps.extend(kept);
        let owner = self.documents(Kind::User).next().and_then(|user| user["_id"].as_str()).map(String::from);
        let mut fresh: Vec<(String, &Value)> = newest
            .into_iter()
            .filter(|(key, entry)| {
                // An older change of the owner can still have the newest change of one field.
                if entry["kind"] == Kind::User.name() && entry["f"].is_object() {
                    return true;
                }
                let stamp = entry["s"].as_str().unwrap_or_default();
                let is_older = self.stamp_of(key).is_some_and(|known| known.as_str() >= stamp);
                // An older change of a record can also have the newest change of one part.
                !is_older || (self.body_of(key).is_some() && self.join_parts(key, entry).is_some())
            })
            .collect();
        // A log brings its title as it was then, so the newest entry with the title must come last.
        fresh.sort_by_key(|(_, entry)| entry["s"].as_str().unwrap_or_default());
        let deleted: HashSet<&str> = fresh
            .iter()
            .filter(|(_, entry)| entry["t"].as_str() == Some("log") && entry["b"].is_null())
            .filter_map(|(_, entry)| entry["id"].as_str())
            .collect();
        let (mut changes, mut stamps, mut titles) = (Vec::new(), Vec::new(), HashSet::new());
        let (mut duplicates, mut returning) = (Vec::new(), Vec::new());
        let (mut twins, mut twin_stamps) = (Vec::new(), Vec::new());
        let (mut field_stamps, mut applied_fields) = (Vec::new(), 0);
        for (key, entry) in fresh {
            let stamp = entry["s"].as_str().unwrap_or_default().to_string();
            let id = entry["id"].as_str().unwrap_or_default();
            let (body, part_stamps) = self.join_parts(&key, entry).unwrap_or_else(|| (entry["b"].clone(), Vec::new()));
            let body = &body;
            let is_older = !part_stamps.is_empty() && self.stamp_of(&key).is_some_and(|known| known >= stamp);
            if is_older && self.body_of(&key).as_ref() == Some(body) {
                field_stamps.extend(part_stamps);
                continue;
            }
            match entry["t"].as_str() {
                Some("log") if body.is_null() => {
                    if let Some(log) = self.logs.get(id) {
                        titles.extend(log.media_id.clone());
                        changes.push(Change::DeleteLog(id.into()));
                    }
                }
                Some("log") => {
                    let Ok(log) = serde_json::from_value::<Log>(body.clone()) else { continue };
                    // Two computers can have the same log with different IDs, for example after
                    // the same import on both. All computers keep the log with the lower ID.
                    let twin = log.client_operation_id.as_deref().and_then(|key| {
                        self.logs.values().find(|other| {
                            other.id != log.id
                                && other.client_operation_id.as_deref() == Some(key)
                                && !deleted.contains(other.id.as_str())
                        })
                    });
                    if let Some(twin) = twin {
                        if let Some((joined, parts)) = self.join_twins(&twin.id, &log.id, entry) {
                            twins.push(joined);
                            twin_stamps.extend(parts);
                        }
                        if twin.id < log.id {
                            if let Some(journal) = self.journal.as_mut() {
                                journal.see(&stamp);
                            }
                            stamps.push(Stamp { key, stamp, entry: None });
                            continue;
                        }
                        titles.extend(twin.media_id.clone());
                        duplicates.push(Change::DeleteLog(twin.id.clone()));
                    }
                    let title = &entry["m"];
                    let content = title["contentId"].as_str();
                    if let Some(content) = content.filter(|content| !self.media.contains_key(*content)) {
                        changes.push(Change::PutMedia(title.clone()));
                        titles.insert(content.to_string());
                    }
                    if let Some(old) = self.logs.get(id) {
                        titles.extend(old.media_id.clone());
                    }
                    changes.push(Change::PutLog(Box::new(log)));
                }
                Some("media") if body.is_object() => {
                    titles.insert(id.to_string());
                    changes.push(Change::PutMedia(body.clone()));
                }
                Some("doc") => {
                    let Some(kind) = entry["kind"].as_str().and_then(Kind::from_name).filter(|kind| kind.syncs()) else {
                        continue;
                    };
                    // Only one owner exists. `sync.rs` gives all computers the same owner ID first.
                    if kind == Kind::User && owner.as_deref() != Some(id) {
                        continue;
                    }
                    if body.is_null() {
                        // Only a restored backup without the entry does this, and it cannot know the program here.
                        if kind == Kind::LibraryEntry && library_entries::programs_of(self, id).next().is_some() {
                            returning.extend(self.document(kind, id).map(|own| Change::Put(kind, id.into(), own.clone())));
                        } else if self.document(kind, id).is_some() {
                            changes.push(Change::Delete(kind, id.into()));
                        }
                    } else if kind == Kind::User && body.is_object() {
                        let (joined, fields) = self.join_owner(&key, id, entry);
                        let is_same = self.document(kind, id) == Some(&joined);
                        if !is_same {
                            changes.push(Change::Put(kind, id.into(), joined));
                        }
                        field_stamps.extend(fields);
                        if self.stamp_of(&key).is_some_and(|known| known >= stamp) {
                            applied_fields += usize::from(!is_same);
                            continue;
                        }
                    } else if body.is_object() {
                        if kind == Kind::LibraryEntry && !body["deletedAt"].is_null() && self.is_first_entry(&key, id) {
                            returning.extend(self.document(kind, id).map(|own| Change::Put(kind, id.into(), own.clone())));
                        } else {
                            if kind == Kind::LibraryEntry {
                                changes.extend(library_entries::after_remote(self, id, body));
                            }
                            changes.push(Change::Put(kind, id.into(), body.clone()));
                        }
                    }
                }
                _ => continue,
            }
            if let Some(journal) = self.journal.as_mut() {
                journal.see(&stamp);
            }
            field_stamps.extend(part_stamps);
            if is_older {
                applied_fields += 1;
            } else {
                stamps.push(Stamp { key, stamp, entry: None });
            }
        }
        let applied = stamps.len() + applied_fields;
        stamps.extend(field_stamps);
        changes.extend(copies);
        stamps.extend(copy_stamps);
        // The other computers must also lose the duplicates, so these deletions go to the journal.
        stamps.extend(self.journal_entries(&duplicates, false));
        // The other computers must also get the entries back that stay here.
        stamps.extend(self.journal_entries(&returning, true));
        // A deleted log can have the same operation ID as a new log. Delete first, because the
        // operation ID is unique.
        let (mut ordered, others): (Vec<Change>, Vec<Change>) =
            changes.into_iter().partition(|change| matches!(change, Change::DeleteLog(_)));
        ordered.extend(duplicates);
        ordered.extend(others);
        ordered.extend(twins);
        stamps.extend(twin_stamps);
        self.save(ordered, stamps)?;
        self.remove_unlogged(titles)?;
        Ok(applied)
    }

    /// The record of a key as an entry has it.
    fn body_of(&self, key: &str) -> Option<Value> {
        if let Some(id) = key.strip_prefix("log/") {
            return serde_json::to_value(self.logs.get(id)?).ok();
        }
        let (kind, id) = key.strip_prefix("doc/")?.split_once('/')?;
        self.document(Kind::from_name(kind)?, id).cloned()
    }

    /// The stamp of this computer when its record is still the one from before it joined the remote.
    fn joined_stamp(&self, key: &str) -> Option<String> {
        let device = &self.journal.as_ref()?.device;
        self.stamp_of(key).filter(|stamp| stamp.strip_suffix(device.as_str()).is_some_and(|rest| rest.ends_with(JOINED)))
    }

    /// The records of a joining computer that changed after the version of the remote. Each one gets a stamp
    /// between this version and the next one, because a later file can have a still newer version.
    fn newer_than_remote(&self, newest: &HashMap<String, &Value>, entries: &[Value]) -> Vec<Stamp> {
        let device = match &self.journal {
            Some(journal) if self.sync_info(JOINING).is_some() => &journal.device,
            _ => return Vec::new(),
        };
        let is_newer = |key: &str, entry: &Value, own: &Value| {
            let theirs = &entry["b"];
            if theirs.is_null() {
                let deleted = entry["s"].as_str().map_or(0, stamp_time);
                return changed_at(own).is_some_and(|own| own.timestamp_millis() > deleted as i64);
            }
            // The remote has this version too, and then changed it.
            let is_known = entries.iter().any(|entry| entry["b"] == *own && remote_key(entry).as_deref() == Some(key));
            !is_known && changed_at(own) > changed_at(theirs)
        };
        let keep = |(key, entry): (&String, &&Value)| {
            self.joined_stamp(key)?;
            let own = self.body_of(key)?;
            if !is_newer(key, entry, &own) {
                return None;
            }
            let stamp = format!("{}{JOINED}{device}", entry["s"].as_str()?);
            let change = match key.strip_prefix("log/") {
                Some(id) => Change::PutLog(Box::new(self.logs.get(id)?.clone())),
                None => {
                    let (kind, id) = key.strip_prefix("doc/")?.split_once('/')?;
                    Change::Put(Kind::from_name(kind)?, id.into(), own)
                }
            };
            let (_, mut sent) = self.entry(&change, &[])?;
            sent["s"] = Value::String(stamp.clone());
            Some(Stamp { key: key.clone(), stamp, entry: Some(sent.to_string()) })
        };
        newest.iter().filter_map(keep).collect()
    }

    /// The older one of two versions of a note: the one of this computer, or the one of `entry`. Gives
    /// nothing when the newer one knew it. `is_own_newer` is for the note of a joining computer.
    fn replaced_by(&self, key: &str, entry: &Value, is_own_newer: bool) -> Option<Replaced> {
        let kind = entry["kind"].as_str().and_then(Kind::from_name).filter(|kind| note_copies::keeps_text(*kind))?;
        let (id, stamp, theirs) = (entry["id"].as_str()?, entry["s"].as_str()?, &entry["b"]);
        let own = self.document(kind, id)?;
        let own_stamp = self.stamp_of(key).unwrap_or_default();
        let (older, older_stamp, newer, known) = if !is_own_newer && stamp > own_stamp.as_str() {
            (own, own_stamp.as_str(), theirs, if theirs.is_null() { &entry["v"] } else { &theirs["edits"] })
        } else {
            (theirs, stamp, own, &own["edits"])
        };
        // Without the sync, an edit left no mark, so nothing tells if the newer text knew it.
        if older["edits"].is_null() && self.sync_info(JOINING).is_some() && self.joined_stamp(key).is_some() {
            return Replaced::of_join(kind, id, older, older_stamp, newer);
        }
        Replaced::new(kind, id, older, older_stamp, newer, known)
    }

    /// The changes that keep replaced texts. A copy has the ID and the stamp of its text, so all computers
    /// make the same one. A copy that the owner deleted has a newer stamp, so it never comes back.
    fn copies(&self, replaced: Vec<Replaced>, is_coming: impl Fn(&str) -> bool) -> (Vec<Change>, Vec<Stamp>) {
        let (mut changes, mut stamps) = (Vec::new(), Vec::new());
        for Replaced { id, stamp, copy } in replaced {
            let change = Change::Put(Kind::NoteCopy, id, copy);
            let Some((key, mut entry)) = self.entry(&change, &[]) else { continue };
            if is_coming(&key) || self.stamp_of(&key).is_some() {
                continue;
            }
            entry["s"] = Value::String(stamp.clone());
            stamps.push(Stamp { key, stamp, entry: Some(entry.to_string()) });
            changes.push(change);
        }
        (changes, stamps)
    }

    /// Keeps the texts that the sync of STEM replaced.
    pub fn keep_replaced(&mut self, replaced: Vec<Replaced>) -> Result<()> {
        let (changes, stamps) = self.copies(replaced, |_| false);
        if changes.is_empty() { Ok(()) } else { self.save(changes, stamps) }
    }

    /// Removes the titles that have no log, as the log routes do.
    fn remove_unlogged(&mut self, titles: HashSet<String>) -> Result<()> {
        let used: HashSet<&str> = self.logs.values().filter_map(|log| log.media_id.as_deref()).collect();
        let unused: Vec<Change> = titles
            .into_iter()
            .filter(|id| !used.contains(id.as_str()) && self.media.contains_key(id))
            .map(Change::DeleteMedia)
            .collect();
        if unused.is_empty() {
            return Ok(());
        }
        self.save(unused, Vec::new())
    }

    /// Gives the owner another ID, in the owner and in all records that contain the old ID.
    pub fn rename_owner(&mut self, old: &str, new: &str) -> Result<()> {
        if old == new {
            return Ok(());
        }
        let mut changes = Vec::new();
        for log in self.logs.values().filter(|log| log.user == old) {
            changes.push(Change::PutLog(Box::new(Log { user: new.into(), ..log.clone() })));
        }
        for ((kind, id), body) in &self.documents {
            let text = body.to_string();
            if !text.contains(old) {
                continue;
            }
            let body: Value = serde_json::from_str(&text.replace(old, new))?;
            if *kind == Kind::User && id == old {
                changes.push(Change::Delete(Kind::User, old.into()));
                changes.push(Change::Put(Kind::User, new.into(), body));
            } else {
                changes.push(Change::Put(*kind, id.clone(), body));
            }
        }
        self.apply(changes)
    }
}

fn remote_key(entry: &Value) -> Option<String> {
    let id = entry["id"].as_str()?;
    entry["s"].as_str()?;
    match entry["t"].as_str()? {
        "log" => Some(log_key(id)),
        "media" => Some(media_key(entry["type"].as_str()?, id)),
        "doc" => Some(document_key(Kind::from_name(entry["kind"].as_str()?)?, id)),
        _ => None,
    }
}

/// Tells whether this version can read an entry of another computer.
fn is_known(entry: &Value) -> bool {
    match entry["t"].as_str() {
        Some("log") => entry["b"].is_null() || Log::deserialize(&entry["b"]).is_ok(),
        Some("media") => true,
        Some("doc") => {
            let kind = entry["kind"].as_str().unwrap_or_default();
            Kind::from_name(kind).is_some() || RETIRED_KINDS.contains(&kind)
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn removes_the_data_of_removed_features() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(&format!("{SCHEMA}{LINES_SCHEMA}{SYNC_SCHEMA}")).unwrap();
        db.pragma_update(None, "user_version", 3).unwrap();
        let log = r#"{"_id":"a","user":"u","type":"audio","mediaId":null,"xp":5,"time":10,"private":true,
            "matchDismissed":true,"date":"2026-01-01T00:00:00.000Z","createdAt":"2026-01-01T00:00:00.000Z",
            "updatedAt":"2026-01-01T00:00:00.000Z"}"#;
        db.execute("INSERT INTO logs (id, date, body) VALUES ('a', '2026-01-01', ?1)", [log]).unwrap();
        let user = r#"{"_id":"u","manualImmersion":{"time":60},"settings":{"timezone":"Asia/Tokyo",
            "socialPrivacy":{"immersionPresence":false},"hideUnmatchedLogsAlert":true}}"#;
        let rows = [("user", "u", user), ("tag", "t", "{}"), ("reaction", "a", "{}"), ("comment", "c", "{}"),
            ("listComment", "l", "{}"), ("ignoredProgram", "p", "{}"), ("review", "r", r#"{"liked":true}"#)];
        for (kind, id, body) in rows {
            db.execute("INSERT INTO documents (kind, id, body) VALUES (?1, ?2, ?3)", [kind, id, body]).unwrap();
        }
        db.execute("INSERT INTO sync_stamps (key, stamp) VALUES ('doc/reaction/a', '1-d')", []).unwrap();
        for entry in [r#"{"t":"doc","kind":"comment","id":"c"}"#, r#"{"t":"doc","kind":"tag","id":"t"}"#] {
            db.execute("INSERT INTO sync_out (entry) VALUES (?1)", [entry]).unwrap();
        }

        let mut store = Store::load(db, Cache::in_memory()).unwrap();
        let log = store.log("a").unwrap();
        assert_eq!((log.time, log.xp), (Some(10.0), 5), "an old private log loads and counts");
        let count = |sql: &str| store.db.query_row(sql, [], |row| row.get::<_, i64>(0)).unwrap();
        assert_eq!(count("SELECT count(*) FROM documents"), 2);
        assert_eq!(count("SELECT count(*) FROM documents WHERE kind = 'review'"), 0, "reviews are gone");
        assert_eq!(count("SELECT count(*) FROM sync_stamps"), 0);
        assert_eq!(store.sync_pending_count(), 1);
        let user = crate::user::owner(&store);
        assert_eq!(user, &serde_json::json!({ "_id": "u", "settings": { "timezone": "Asia/Tokyo" } }));

        let entry = serde_json::json!({ "t": "doc", "kind": "reaction", "id": "b", "s": "2-d", "b": {} });
        assert_eq!(store.apply_remote(&[entry]).unwrap(), 0, "an older computer can still send likes");
        assert!(store.db.query_row("SELECT 1 FROM documents WHERE kind = 'reaction'", [], |_| Ok(())).is_err());
    }

    #[test]
    fn removes_the_api_keys_of_the_last_version() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(&format!("{SCHEMA}{LINES_SCHEMA}{SYNC_SCHEMA}")).unwrap();
        db.pragma_update(None, "user_version", 7).unwrap();
        db.execute("INSERT INTO documents (kind, id, body) VALUES ('apiKey', 'k', '{}'), ('tag', 't', '{}')", []).unwrap();
        db.execute("INSERT INTO sync_info VALUES ('applied:x', 'yes')", []).unwrap();
        let store = Store::load(db, Cache::in_memory()).unwrap();
        let kinds: String = store.db.query_row("SELECT group_concat(kind) FROM documents", [], |row| row.get(0)).unwrap();
        assert_eq!(kinds, "tag");
        assert!(store.sync_info("applied:x").is_some(), "the sync does not read all files again");
        let version: i64 = store.db.query_row("PRAGMA user_version", [], |row| row.get(0)).unwrap();
        assert_eq!(version, SCHEMA_VERSION);
    }

    #[test]
    fn gives_old_anki_logs_their_type_and_xp() {
        let folder = std::env::temp_dir().join(format!("nihongotracker-anki-test-{}", crate::log::new_id()));
        std::fs::create_dir_all(&folder).unwrap();
        let (path, backup) = (folder.join("nihongotracker.db"), folder.join("backup.db"));
        let log = |id: &str, kind: &str, description: &str| {
            let log = Log { id: id.into(), kind: kind.into(), description: description.into(), time: Some(60.0), ..Log::default() };
            Change::PutLog(Box::new(log))
        };
        let found = |store: &Store, id: &str| store.log(id).map(|log| (log.kind.clone(), log.xp)).unwrap();
        {
            let mut store = Store::open(&path).unwrap();
            store.start_journal("d").unwrap();
            store.apply(vec![log("a", "other", "Anki: Mining"), log("b", "other", "Class"), log("c", "audio", "Anki: talk")]).unwrap();
            store.db.pragma_update(None, "user_version", 6).unwrap();
            store.copy_to(&backup).unwrap();
        }
        let mut store = Store::open(&path).unwrap();
        assert_eq!(found(&store, "a"), ("anki".into(), 135));
        assert_eq!(found(&store, "b"), ("other".into(), 0));
        assert_eq!(found(&store, "c"), ("audio".into(), 0));
        assert_eq!(store.sync_pending_count(), 4, "the other computers get only the changed log");

        let Change::PutLog(own) = log("d", "other", "Anki: by choice") else { unreachable!() };
        store.apply(vec![Change::PutLog(own)]).unwrap();
        drop(store);
        let mut store = Store::open(&path).unwrap();
        assert_eq!(found(&store, "d").0, "other", "the update runs once");
        store.replace_with(&backup).unwrap();
        assert_eq!(found(&store, "a"), ("anki".into(), 135), "a restore of an old backup converts too");
        drop(store);
        let _ = std::fs::remove_dir_all(&folder);
    }

    #[test]
    fn gives_old_programs_their_entries_once() {
        let folder = std::env::temp_dir().join(format!("nihongotracker-library-test-{}", crate::log::new_id()));
        std::fs::create_dir_all(&folder).unwrap();
        let (path, backup) = (folder.join("nihongotracker.db"), folder.join("backup.db"));
        let program = serde_json::json!({
            "_id": "vn:v1", "mediaId": "v1", "type": "vn", "path": "C:\\a.exe", "media": { "title": {} }, "meikipop": false,
        });
        {
            let mut store = Store::open(&path).unwrap();
            store.start_journal("d").unwrap();
            store.apply(vec![Change::Put(Kind::Program, "vn:v1".into(), program)]).unwrap();
            store.db.pragma_update(None, "user_version", 11).unwrap();
            store.copy_to(&backup).unwrap();
        }
        let mut store = Store::open(&path).unwrap();
        let meikipop = |store: &Store| store.document(Kind::Program, "vn:v1").unwrap()["meikipop"] == true;
        assert!(meikipop(&store), "the update turns it on");
        assert_eq!(store.document(Kind::Program, "vn:v1").unwrap()["path"], "C:\\a.exe");
        assert!(store.document(Kind::LibraryEntry, "vn:v1").is_some());
        assert_eq!(store.sync_pending_count(), 1, "the other computers get the entry, and not the program");

        let body = serde_json::json!({ "_id": "vn:v1", "mediaId": "v1", "type": "vn", "link": "https://a.b/", "media": { "title": {} } });
        let stamp = stamp_text(1, "a");
        let entry = serde_json::json!({ "t": "doc", "id": "vn:v1", "kind": "libraryEntry", "s": stamp, "b": body });
        store.apply_remote(&[entry]).unwrap();
        let link = |store: &Store| store.document(Kind::LibraryEntry, "vn:v1").unwrap()["link"].clone();
        assert_eq!(link(&store), "https://a.b/", "each change on another computer wins over the update");

        crate::programs::set_meikipop(&mut store, "vn", "v1", false).unwrap();
        drop(store);
        let mut store = Store::open(&path).unwrap();
        assert!(!meikipop(&store), "the update runs once");
        store.replace_with(&backup).unwrap();
        assert!(store.document(Kind::LibraryEntry, "vn:v1").is_some(), "a restore of an old backup converts too");
        drop(store);
        let _ = std::fs::remove_dir_all(&folder);
    }

    #[test]
    fn keeps_the_fields_of_a_newer_version() {
        let mut store = Store::in_memory().unwrap();
        store.start_journal("d").unwrap();
        let body = serde_json::json!({
            "_id": "a", "user": "u", "type": "audio", "xp": 5, "time": 10, "mood": "calm", "private": true,
            "xpBreakdown": { "baseXp": 5, "timeCreditedMin": 10, "difficulty": null, "categoryLevelAt": 1,
                "multiplier": 1, "version": 3, "source": "new" },
            "date": "2026-01-01T00:00:00.000Z", "createdAt": "2026-01-01T00:00:00.000Z",
            "updatedAt": "2026-01-01T00:00:00.000Z",
        });
        let entry = serde_json::json!({ "t": "log", "id": "a", "s": "1-x", "b": body, "m": null });
        assert_eq!(store.apply_remote(&[entry]).unwrap(), 1);

        let edited = Log { description: "edited here".into(), ..store.log("a").unwrap().clone() };
        store.apply(vec![Change::PutLog(Box::new(edited))]).unwrap();
        let sent: Value = serde_json::from_str(&store.sync_pending(1).unwrap()[0].1).unwrap();
        assert_eq!(sent["b"]["description"], "edited here");
        assert_eq!(sent["b"]["mood"], "calm");
        assert_eq!(sent["b"]["xpBreakdown"]["source"], "new");
        assert!(sent["b"].get("private").is_none(), "a removed field does not come back");
    }

    #[test]
    fn reads_a_file_again_when_it_skipped_a_record() {
        let folder = std::env::temp_dir().join(format!("nihongotracker-store-test-{}", crate::log::new_id()));
        std::fs::create_dir_all(&folder).unwrap();
        let path = folder.join("nihongotracker.db");
        let tag = serde_json::json!({ "t": "doc", "kind": "tag", "id": "t", "s": "1-x", "b": { "_id": "t" } });
        let new = serde_json::json!({ "t": "doc", "kind": "newKind", "id": "n", "s": "2-x", "b": {} });
        let old = serde_json::json!({ "t": "doc", "kind": "reaction", "id": "r", "s": "3-x", "b": {} });
        let applied = |store: &Store| store.sync_info_keys("applied:").unwrap();
        {
            let mut store = Store::open(&path).unwrap();
            assert_eq!(store.apply_file("known", &[tag.clone(), old]).unwrap(), 1);
            assert_eq!(store.apply_file("newer", &[tag, new]).unwrap(), 0);
            assert_eq!(applied(&store).len(), 2, "the same program does not read a file again each minute");
        }
        let store = Store::open(&path).unwrap();
        assert_eq!(applied(&store), HashSet::from(["applied:known".to_string()]));
        assert!(store.document(Kind::Tag, "t").is_some());
        drop(store);
        let _ = std::fs::remove_dir_all(&folder);
    }

    #[test]
    fn the_update_reads_all_files_again() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(&format!("{SCHEMA}{LINES_SCHEMA}{SYNC_SCHEMA}")).unwrap();
        db.execute("INSERT INTO sync_info VALUES ('applied:x', 'yes'), ('device', 'd')", []).unwrap();
        db.pragma_update(None, "user_version", 3).unwrap();
        let store = Store::load(db, Cache::in_memory()).unwrap();
        assert!(store.sync_info("applied:x").is_none());
        assert_eq!(store.sync_info("device").as_deref(), Some("d"));
    }
}
