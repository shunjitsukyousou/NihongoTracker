//! Keeps what Jiten, AniList, and VNDB say about the titles with a log or a status, so their pages open
//! at once and without internet. The file is only a cache, and the backups and the sync skip it.
use std::collections::{BTreeSet, HashSet};
use std::fs;
use std::path::Path;

use chrono::{DateTime, Duration, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;

use crate::covers;
use crate::library::Ref;
use crate::log::{date_text, parse_date};
use crate::status;
use crate::store::{media_type, Kind, Store};

const SCHEMA: &str = "CREATE TABLE IF NOT EXISTS answers (
  part TEXT NOT NULL,
  title TEXT NOT NULL,
  read_at TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (part, title)
) STRICT";
/// The page shows an older answer too, and the app then reads it again in the background.
const KEEP_HOURS: i64 = 24;

/// A part of the page of a title that comes from a source.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Part {
    /// The details of Jiten. Null means that Jiten does not have the title.
    Jiten,
    /// The relations, the recommendations, and the facts.
    Related,
}

pub const PARTS: [Part; 2] = [Part::Jiten, Part::Related];

impl Part {
    fn name(self) -> &'static str {
        match self {
            Self::Jiten => "jiten",
            Self::Related => "related",
        }
    }
}

pub struct Kept {
    pub body: Value,
    pub is_old: bool,
}

pub struct KeptAnswers {
    db: Connection,
    /// The titles that the app reads now, so two requests for one page ask the sources once.
    reading: HashSet<Ref>,
}

fn connect(path: &Path) -> rusqlite::Result<Connection> {
    let db = Connection::open(path)?;
    db.execute_batch(SCHEMA)?;
    Ok(db)
}

fn report<T>(result: rusqlite::Result<T>) -> Option<T> {
    result.map_err(|error| crate::problems::report(format!("The cache of title details failed: {error}"))).ok()
}

impl KeptAnswers {
    pub fn in_memory() -> Self {
        let db = connect(Path::new(":memory:")).expect("SQLite can open a database in memory");
        Self { db, reading: HashSet::new() }
    }

    pub fn open(path: &Path) -> Self {
        if let Some(folder) = path.parent() {
            let _ = fs::create_dir_all(folder);
        }
        let opened = connect(path).or_else(|_| {
            let _ = fs::remove_file(path);
            connect(path)
        });
        report(opened).map_or_else(Self::in_memory, |db| Self { db, reading: HashSet::new() })
    }

    pub fn get(&self, part: Part, (kind, id): &Ref, now: DateTime<Utc>) -> Option<Kept> {
        let query = "SELECT read_at, body FROM answers WHERE part = ?1 AND title = ?2";
        let row = self.db.query_row(query, params![part.name(), status::key(kind, id)], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        });
        let (read_at, body) = report(row.optional())??;
        let is_old = parse_date(&read_at).is_none_or(|read| now - read >= Duration::hours(KEEP_HOURS));
        Some(Kept { body: serde_json::from_str(&body).ok()?, is_old })
    }

    pub fn put(&self, part: Part, (kind, id): &Ref, body: &Value, now: DateTime<Utc>) {
        let query = "INSERT OR REPLACE INTO answers (part, title, read_at, body) VALUES (?1, ?2, ?3, ?4)";
        let row = params![part.name(), status::key(kind, id), date_text(&now), body.to_string()];
        report(self.db.execute(query, row));
    }

    /// Removes the answers of the titles that are not wanted, and gives the wanted titles without an answer.
    pub fn clean(&self, wanted: &BTreeSet<Ref>) -> Vec<Ref> {
        let read = || -> rusqlite::Result<HashSet<(String, String)>> {
            let mut rows = self.db.prepare("SELECT part, title FROM answers")?;
            let rows = rows.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?;
            rows.collect()
        };
        let Some(kept) = report(read()) else { return Vec::new() };
        let keys: HashSet<String> = wanted.iter().map(|(kind, id)| status::key(kind, id)).collect();
        for title in kept.iter().map(|(_, title)| title).filter(|title| !keys.contains(*title)).collect::<HashSet<_>>() {
            report(self.db.execute("DELETE FROM answers WHERE title = ?1", [title]));
        }
        let is_missing = |title: &&Ref| {
            PARTS.iter().any(|part| !kept.contains(&(part.name().to_string(), status::key(&title.0, &title.1))))
        };
        wanted.iter().filter(is_missing).cloned().collect()
    }

    /// Returns `false` when the app reads this title already.
    pub fn start_reading(&mut self, title: &Ref) -> bool {
        self.reading.insert(title.clone())
    }

    pub fn end_reading(&mut self, title: &Ref) {
        self.reading.remove(title);
    }
}

pub fn is_wanted(store: &Store, kind: &str, id: &str) -> bool {
    store.title(id, kind).is_some() || store.document(Kind::MediaStatus, &status::key(kind, id)).is_some()
}

/// The titles with a log or a status.
pub fn wanted(store: &Store) -> BTreeSet<Ref> {
    let logged = store.all_media().filter_map(|media| {
        Some((media_type(media).to_string(), media["contentId"].as_str()?.to_string()))
    });
    logged.chain(store.documents(Kind::MediaStatus).filter_map(covers::title_of)).collect()
}
