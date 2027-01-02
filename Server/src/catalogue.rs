//! Popular titles of AniList, VNDB, and Jiten for Browse and the recommendations. They are in a
//! file of their own, because the database keeps only logged titles. You can delete the file: the
//! app fills it again in the background.
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::cache_file;
use crate::languages;
use crate::sources::{anilist, jiten, Failure, Sources};
use crate::store::media_type;
use crate::taste::Features;

/// A file with another version starts empty. Change it when the format of an entry changes.
const VERSION: i64 = 3;
/// Its entries still work, but it has no adult titles of AniList.
const VERSION_WITHOUT_ADULT: i64 = 2;
const SCHEMA: &str = "
DROP TABLE IF EXISTS titles;
DROP TABLE IF EXISTS refreshes;
CREATE TABLE titles (key TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT;
CREATE TABLE refreshes (source TEXT PRIMARY KEY, at INTEGER NOT NULL) STRICT;
";
/// The difficulties of all titles that Browse searches, also the ones that are not popular. An older file gets this table too.
const DIFFICULTIES: &str = "CREATE TABLE IF NOT EXISTS difficulties (kind TEXT NOT NULL, id TEXT NOT NULL, difficulty REAL NOT NULL, place INTEGER, PRIMARY KEY (kind, id)) STRICT";
/// A week in milliseconds.
const REFRESH_AFTER: i64 = 7 * 24 * 60 * 60 * 1000;
/// AniList allows 30 requests in a minute. The search needs a part of them.
const ANILIST_PAUSE: Duration = Duration::from_secs(4);
/// VNDB allows 200 requests in 5 minutes, and one batch needs at least three.
const VNDB_PAUSE: Duration = Duration::from_secs(5);
/// The languages of the VN lists, with their number of pages. Fewer VNs are Chinese.
const VNDB_LANGUAGES: [(&str, usize); 2] = [("ja", 10), ("zh", 4)];
const VNDB_BATCH: usize = 25;
/// Jiten allows 120 requests in a minute.
const JITEN_PAUSE: Duration = Duration::from_secs(1);
const JITEN_PAGES: usize = 10;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Source {
    Anilist,
    Vndb,
    Jiten,
}

impl Source {
    /// The key of the last refresh. A new type in the lists of Jiten changes it, so an older file reads Jiten again.
    fn refresh_key(self) -> String {
        match self {
            Source::Jiten => format!("{}:{}", self.name(), jiten::LISTED.join(",")),
            _ => self.name().into(),
        }
    }

    fn name(self) -> &'static str {
        match self {
            Source::Anilist => "anilist",
            Source::Vndb => "vndb",
            Source::Jiten => "jiten",
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Entry {
    pub source: Source,
    pub media: Value,
    /// Sorts the titles of one source and type. Two sources count different things.
    pub votes: Option<i64>,
    /// The average of the source, from 0 to 100.
    pub rating: Option<f64>,
    /// The place in the trending list of the source. 0 is the first.
    pub trending: Option<i64>,
    pub features: Option<Features>,
    /// The languages in which the title exists, such as the languages of the releases of a VN.
    /// Entries from before this field are Japanese.
    #[serde(default = "japanese")]
    pub languages: Vec<String>,
    /// The best voicing of the releases of a VN, from 1 (not voiced) to 4 (fully voiced).
    #[serde(default)]
    pub voiced: Option<i64>,
}

fn japanese() -> Vec<String> {
    vec![languages::JAPANESE.into()]
}

fn key(kind: &str, id: &str) -> String {
    format!("{kind}:{id}")
}

impl Entry {
    pub fn id(&self) -> &str {
        self.media["contentId"].as_str().unwrap_or_default()
    }

    fn key(&self) -> String {
        key(media_type(&self.media), self.id())
    }

    /// Whether the title is from the adult lists of AniList. Only Browse shows these, when the user asks
    /// for adult titles.
    pub fn is_adult_extra(&self) -> bool {
        self.source == Source::Anilist && self.media["isAdult"] == true
    }

    /// Whether the title exists in one of the languages.
    pub fn is_in(&self, wanted: &[String]) -> bool {
        self.languages.iter().any(|code| wanted.contains(code))
    }
}

/// The source, the type, and whether the titles are adult extras. The popularity compares titles of one group.
type Group<'a> = (Source, &'a str, bool);

/// The titles at one moment. A refresh makes a new snapshot, so readers need no lock.
#[derive(Default)]
pub struct Snapshot {
    titles: HashMap<String, Arc<Entry>>,
    popularity: HashMap<String, f64>,
}

impl Snapshot {
    fn new(titles: HashMap<String, Arc<Entry>>) -> Self {
        let mut groups: HashMap<Group, Vec<(&String, i64)>> = HashMap::new();
        for (key, entry) in &titles {
            let group = groups.entry((entry.source, media_type(&entry.media), entry.is_adult_extra())).or_default();
            group.push((key, entry.votes.unwrap_or(0)));
        }
        let mut popularity = HashMap::new();
        for group in groups.values_mut() {
            group.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(b.0)));
            let size = group.len() as f64;
            let ranked = group.iter().enumerate();
            popularity.extend(ranked.map(|(index, (key, _))| ((*key).clone(), 1.0 - index as f64 / size)));
        }
        Self { titles, popularity }
    }

    pub fn get(&self, kind: &str, id: &str) -> Option<&Entry> {
        self.titles.get(&key(kind, id)).map(Arc::as_ref)
    }

    /// The titles of some types, in no order, without the adult lists of AniList.
    pub fn of<'a>(&'a self, kinds: &'a [&'a str]) -> impl Iterator<Item = &'a Entry> {
        self.with_adult(kinds).filter(|entry| !entry.is_adult_extra())
    }

    pub fn with_adult<'a>(&'a self, kinds: &'a [&'a str]) -> impl Iterator<Item = &'a Entry> {
        self.titles.values().map(Arc::as_ref).filter(|entry| kinds.contains(&media_type(&entry.media)))
    }

    /// The place of a title in its source and type, from 0 to 1. Unknown titles have 0.
    pub fn popularity(&self, kind: &str, id: &str) -> f64 {
        self.popularity.get(&key(kind, id)).copied().unwrap_or(0.0)
    }
}

/// The difficulty of each title of a type that Jiten has, and its place in the trending list, by its ID.
pub type Difficulties = HashMap<String, (f64, Option<i64>)>;
/// The difficulties by type.
type AllDifficulties = HashMap<String, Arc<Difficulties>>;

pub struct Catalogue {
    /// `None` when the file does not work. The titles then stay in memory until the server stops.
    db: Mutex<Option<Connection>>,
    refreshed: Mutex<HashMap<Source, i64>>,
    snapshot: Mutex<Arc<Snapshot>>,
    difficulties: Mutex<AllDifficulties>,
}

fn lock<T>(value: &Mutex<T>) -> MutexGuard<'_, T> {
    value.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

type Saved = (Connection, Vec<String>, HashMap<Source, i64>, AllDifficulties);

fn read(path: &Path) -> rusqlite::Result<Saved> {
    let db = Connection::open(path)?;
    db.pragma_update(None, "journal_mode", "WAL")?;
    db.pragma_update(None, "synchronous", "NORMAL")?;
    let version: i64 = db.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version == VERSION_WITHOUT_ADULT {
        db.execute("DELETE FROM refreshes WHERE source = ?1", [Source::Anilist.refresh_key()])?;
        db.pragma_update(None, "user_version", VERSION)?;
    } else if version != VERSION {
        db.execute_batch(SCHEMA)?;
        db.pragma_update(None, "user_version", VERSION)?;
    }
    db.execute_batch(DIFFICULTIES)?;
    let mut rows = db.prepare("SELECT kind, id, difficulty, place FROM difficulties")?;
    let saved = rows.query_map([], |row| Ok((row.get(0)?, row.get(1)?, (row.get(2)?, row.get(3)?))))?;
    let mut difficulties: HashMap<String, Difficulties> = HashMap::new();
    for row in saved {
        let (kind, id, known): (String, String, (f64, Option<i64>)) = row?;
        difficulties.entry(kind).or_default().insert(id, known);
    }
    let difficulties = difficulties.into_iter().map(|(kind, known)| (kind, Arc::new(known))).collect();
    drop(rows);
    let mut rows = db.prepare("SELECT body FROM titles")?;
    let bodies = rows.query_map([], |row| row.get(0))?.collect::<rusqlite::Result<_>>()?;
    drop(rows);
    let mut refreshed = HashMap::new();
    for source in [Source::Anilist, Source::Vndb, Source::Jiten] {
        let query = "SELECT coalesce(max(at), 0) FROM refreshes WHERE source = ?1";
        refreshed.insert(source, db.query_row(query, [source.refresh_key()], |row| row.get(0))?);
    }
    Ok((db, bodies, refreshed, difficulties))
}

impl Catalogue {
    pub fn in_memory() -> Self {
        Self { db: Mutex::default(), refreshed: Mutex::default(), snapshot: Mutex::default(), difficulties: Mutex::default() }
    }

    pub fn open(path: &Path) -> Self {
        let Ok((db, bodies, refreshed, difficulties)) = cache_file::read_or_replace(path, "catalogue", read) else {
            return Self::in_memory();
        };
        let entries = bodies.iter().filter_map(|body| serde_json::from_str::<Entry>(body).ok());
        let titles = entries.map(|entry| (entry.key(), Arc::new(entry))).collect();
        Self {
            db: Mutex::new(Some(db)),
            refreshed: Mutex::new(refreshed),
            snapshot: Mutex::new(Arc::new(Snapshot::new(titles))),
            difficulties: Mutex::new(difficulties),
        }
    }

    pub fn difficulties(&self, kind: &str) -> Arc<Difficulties> {
        lock(&self.difficulties).get(kind).cloned().unwrap_or_default()
    }

    fn set_difficulties(&self, kind: &str, new: Difficulties) {
        // An empty list is more probably an error than the end of all titles.
        if new.is_empty() {
            return;
        }
        self.write(|db| {
            db.execute("DELETE FROM difficulties WHERE kind = ?1", [kind])?;
            let mut insert = db.prepare("INSERT INTO difficulties (kind, id, difficulty, place) VALUES (?1, ?2, ?3, ?4)")?;
            for (id, (difficulty, place)) in &new {
                insert.execute(params![kind, id, difficulty, place])?;
            }
            Ok(())
        });
        lock(&self.difficulties).insert(kind.into(), Arc::new(new));
    }

    pub fn snapshot(&self) -> Arc<Snapshot> {
        lock(&self.snapshot).clone()
    }

    /// Writes to the file. The app works without it, so an error only prints a message.
    fn write(&self, change: impl FnOnce(&Connection) -> rusqlite::Result<()>) {
        let mut db = lock(&self.db);
        let Some(db) = db.as_mut() else { return };
        let result = db.transaction().and_then(|tx| {
            change(&tx)?;
            tx.commit()
        });
        if let Err(error) = result {
            crate::problems::report(format!("Could not write the catalogue: {error}"));
        }
    }

    pub fn add(&self, mut added: Vec<Entry>) {
        let mut titles = self.snapshot().titles.clone();
        for entry in &mut added {
            let Some(old) = titles.get(&entry.key()) else { continue };
            // The old difficulty stays until Jiten answers.
            let difficulty = &old.media["jitenDifficulty"];
            if !difficulty.is_null() && entry.media["jitenDifficulty"].is_null() {
                entry.media["jitenDifficulty"] = difficulty.clone();
            }
            // The lists of two languages can have the same VN.
            if old.source == entry.source {
                for code in &old.languages {
                    if !entry.languages.contains(code) {
                        entry.languages.push(code.clone());
                    }
                }
            }
        }
        self.write(|db| {
            let mut insert = db.prepare("INSERT OR REPLACE INTO titles (key, body) VALUES (?1, ?2)")?;
            for entry in &added {
                insert.execute(params![entry.key(), serde_json::to_string(entry).unwrap_or_default()])?;
            }
            Ok(())
        });
        titles.extend(added.into_iter().map(|entry| (entry.key(), Arc::new(entry))));
        *lock(&self.snapshot) = Arc::new(Snapshot::new(titles));
    }

    /// Ends a refresh. Titles that the source did not give again are not popular anymore.
    fn finish(&self, source: Source, current: &HashSet<String>) {
        let mut titles = self.snapshot().titles.clone();
        let is_old = |key: &String, entry: &Entry| entry.source == source && !current.contains(key);
        let old: Vec<String> = titles.iter().filter(|(key, entry)| is_old(key, entry)).map(|(key, _)| key.clone()).collect();
        old.iter().for_each(|key| {
            titles.remove(key);
        });
        let now = Utc::now().timestamp_millis();
        self.write(|db| {
            for key in &old {
                db.execute("DELETE FROM titles WHERE key = ?1", [key])?;
            }
            db.execute("INSERT OR REPLACE INTO refreshes (source, at) VALUES (?1, ?2)", params![source.refresh_key(), now])?;
            Ok(())
        });
        *lock(&self.snapshot) = Arc::new(Snapshot::new(titles));
        lock(&self.refreshed).insert(source, now);
    }

    fn is_due(&self, source: Source) -> bool {
        let refreshed = lock(&self.refreshed);
        let last = |source| refreshed.get(&source).copied().unwrap_or(0);
        // New titles of the other sources need a difficulty.
        let is_behind = source == Source::Jiten && last(source) < last(Source::Anilist).max(last(Source::Vndb));
        is_behind || Utc::now().timestamp_millis() - last(source) >= REFRESH_AFTER
    }

    /// Reads the sources that are older than a week. A source that fails waits for the next call.
    pub async fn refresh(&self, sources: &Sources) {
        for source in [Source::Anilist, Source::Vndb, Source::Jiten] {
            if !self.is_due(source) {
                continue;
            }
            let mut added = HashSet::new();
            let result = match source {
                Source::Anilist => self.read_anilist(sources, &mut added).await,
                Source::Vndb => self.read_vndb(sources, &mut added).await,
                Source::Jiten => self.read_jiten(sources, &mut added).await,
            };
            match result {
                // An empty answer is more probably an error than the end of all popular titles.
                Ok(()) if added.is_empty() => crate::problems::report(format!("The catalogue got no titles from {}", source.name())),
                Ok(()) => self.finish(source, &added),
                Err(error) => crate::problems::report(format!("The catalogue could not read {}: {error}", source.name())),
            }
        }
    }

    fn collect(&self, entries: Vec<Entry>, added: &mut HashSet<String>) {
        added.extend(entries.iter().map(Entry::key));
        self.add(entries);
    }

    async fn read_anilist(&self, sources: &Sources, added: &mut HashSet<String>) -> Result<(), Failure> {
        for list in &anilist::LISTS {
            let mut trending: HashMap<i64, i64> = HashMap::new();
            // The trending titles come first, so the pages of popular titles know their place.
            let pages = std::iter::once(("TRENDING_DESC", 1)).chain((1..=list.pages).map(|page| ("POPULARITY_DESC", page)));
            for (sort, page) in pages {
                let (found, has_more) = sources.patiently(|| sources.anilist_page(list, sort, page)).await?;
                if sort == "TRENDING_DESC" {
                    trending.extend(found.iter().zip(0..).filter_map(|(media, place)| Some((media["id"].as_i64()?, place))));
                }
                let named = found.iter().filter(|media| media["title"]["native"].is_string());
                let entry = |media: &Value| {
                    let place = media["id"].as_i64().and_then(|id| trending.get(&id).copied());
                    anilist::entry(media, list, place)
                };
                self.collect(named.map(entry).collect(), added);
                sources.pause(ANILIST_PAUSE).await;
                if !has_more && sort == "POPULARITY_DESC" {
                    break;
                }
            }
        }
        Ok(())
    }

    async fn read_vndb(&self, sources: &Sources, added: &mut HashSet<String>) -> Result<(), Failure> {
        for (language, pages) in VNDB_LANGUAGES {
            for page in 1..=pages {
                let (ids, has_more) = sources.patiently(|| sources.popular_vns(page, language)).await?;
                let ids: Vec<&str> = ids.iter().map(String::as_str).collect();
                let voicing = sources.patiently(|| sources.voicing(&ids)).await?;
                sources.pause(VNDB_PAUSE).await;
                for ids in ids.chunks(VNDB_BATCH) {
                    let mut entries = sources.patiently(|| sources.vn_entries(ids)).await?;
                    for entry in &mut entries {
                        entry.languages = vec![language.into()];
                        entry.voiced = voicing.get(entry.id()).copied();
                    }
                    self.collect(entries, added);
                    sources.pause(VNDB_PAUSE).await;
                }
                if !has_more {
                    break;
                }
            }
        }
        Ok(())
    }

    async fn read_jiten(&self, sources: &Sources, added: &mut HashSet<String>) -> Result<(), Failure> {
        let index = sources.patiently(|| sources.jiten_index()).await?;
        for kind in jiten::LISTED {
            self.set_difficulties(kind, index.all(kind));
        }
        self.apply_jiten(&index);
        for (kind, numbers) in jiten::TYPES {
            for number in numbers {
                for page in 0..JITEN_PAGES {
                    let (entries, has_more) = sources.patiently(|| sources.popular_decks(kind, *number, page)).await?;
                    self.collect(entries, added);
                    sources.pause(JITEN_PAUSE).await;
                    if !has_more {
                        break;
                    }
                }
            }
        }
        Ok(())
    }

    /// Gives the titles of AniList and VNDB their difficulty, and VNs their place in the trending
    /// list. AniList has its own trending list, and VNDB has none.
    fn apply_jiten(&self, index: &jiten::Index) {
        let snapshot = self.snapshot();
        let mut changed = Vec::new();
        for entry in snapshot.titles.values().filter(|entry| entry.source != Source::Jiten) {
            let kind = media_type(&entry.media);
            let mut new = Entry::clone(entry);
            new.media["jitenDifficulty"] = json!(index.difficulty(kind, entry.id()));
            if kind == "vn" {
                new.trending = index.trending(kind, entry.id());
            }
            if new.media != entry.media || new.trending != entry.trending {
                changed.push(new);
            }
        }
        // `add` keeps an old difficulty, so a title that Jiten removed keeps its last one.
        self.add(changed);
    }
}
