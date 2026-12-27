//! Estimates how much of the words of a title the owner knows. The known words come from Anki, and the words of
//! a title come from Jiten. Both stay in a file of their own, which is only a cache.
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;

use chrono::{DateTime, Duration, NaiveDate, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};

use crate::immersion_list;
use crate::log::{date_text, parse_date};
use crate::store::{Kind, Store};

const SCHEMA: &str = "CREATE TABLE IF NOT EXISTS known (word TEXT PRIMARY KEY) STRICT;
CREATE TABLE IF NOT EXISTS state (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS titles (key TEXT PRIMARY KEY, day TEXT NOT NULL, words TEXT) STRICT;";
const READ_AT: &str = "readAt";
/// The owner adds cards each day.
const KEEP_KNOWN: i64 = 24;
/// Jiten can add a title or the next volume of it later.
const KEEP_WORDS_DAYS: i64 = 180;
const KEEP_NONE_DAYS: i64 = 30;
/// The types that have words at Jiten.
const TYPES: [&str; 8] = ["vn", "manga", "light-novel", "book", "anime", "tv show", "movie", "game"];

pub fn has_kanji(word: &str) -> bool {
    word.chars().any(|letter| matches!(letter, '\u{3400}'..='\u{4DBF}' | '\u{4E00}'..='\u{9FFF}' | '\u{F900}'..='\u{FAFF}'))
}

pub struct KnownWords {
    db: Connection,
    known: HashSet<String>,
    /// The part of the words of each title that the owner knows, from 0 to 1.
    shares: HashMap<String, f64>,
}

fn connect(path: &Path) -> rusqlite::Result<Connection> {
    let db = Connection::open(path)?;
    db.execute_batch(SCHEMA)?;
    Ok(db)
}

fn report<T>(result: rusqlite::Result<T>) -> Option<T> {
    result.map_err(|error| crate::problems::report(format!("The cache of known words failed: {error}"))).ok()
}

impl KnownWords {
    pub fn in_memory() -> Self {
        let db = connect(Path::new(":memory:")).expect("SQLite can open a database in memory");
        Self { db, known: HashSet::new(), shares: HashMap::new() }
    }

    pub fn open(path: &Path) -> Self {
        if let Some(folder) = path.parent() {
            let _ = fs::create_dir_all(folder);
        }
        let opened = connect(path).or_else(|_| {
            let _ = fs::remove_file(path);
            connect(path)
        });
        let Some(db) = report(opened) else { return Self::in_memory() };
        let known = db.prepare("SELECT word FROM known").and_then(|mut rows| rows.query_map([], |row| row.get(0))?.collect());
        let mut words = Self { known: report(known).unwrap_or_default(), db, shares: HashMap::new() };
        words.count_all();
        words
    }

    pub fn known(&self) -> usize {
        self.known.len()
    }

    pub fn read_at(&self) -> Option<DateTime<Utc>> {
        let read = self.db.query_row("SELECT value FROM state WHERE name = ?1", [READ_AT], |row| row.get::<_, String>(0));
        parse_date(&report(read.optional())??)
    }

    pub fn is_old(&self, now: DateTime<Utc>) -> bool {
        self.read_at().is_none_or(|read| now - read >= Duration::hours(KEEP_KNOWN))
    }

    /// Replaces the known words, and counts all titles again.
    pub fn set_known(&mut self, known: HashSet<String>, now: DateTime<Utc>) {
        self.known = known;
        let save = || {
            let change = self.db.unchecked_transaction()?;
            change.execute("DELETE FROM known", [])?;
            let mut add = change.prepare("INSERT INTO known (word) VALUES (?1)")?;
            for word in &self.known {
                add.execute([word])?;
            }
            drop(add);
            change.execute("INSERT OR REPLACE INTO state (name, value) VALUES (?1, ?2)", [READ_AT, &date_text(&now)])?;
            change.commit()
        };
        report(save());
        self.count_all();
    }

    fn count_all(&mut self) {
        self.shares.clear();
        if self.known.is_empty() {
            return;
        }
        let count = || -> rusqlite::Result<HashMap<String, f64>> {
            let mut rows = self.db.prepare("SELECT key, words FROM titles WHERE words IS NOT NULL")?;
            let mut rows = rows.query([])?;
            let mut shares = HashMap::new();
            while let Some(row) = rows.next()? {
                if let Some(share) = share(&self.known, row.get_ref(1)?.as_str()?) {
                    shares.insert(row.get(0)?, share);
                }
            }
            Ok(shares)
        };
        self.shares = report(count()).unwrap_or_default();
    }

    /// Saves the words of a title with their number in it. `None` means that Jiten does not have the title.
    pub fn put_title(&mut self, key: &str, words: Option<&[(String, u64)]>, today: NaiveDate) {
        let text = words.map(|words| words.iter().map(|(word, count)| format!("{count} {word}\n")).collect::<String>());
        let query = "INSERT OR REPLACE INTO titles (key, day, words) VALUES (?1, ?2, ?3)";
        report(self.db.execute(query, params![key, today.to_string(), text]));
        match text.and_then(|text| share(&self.known, &text)) {
            Some(share) => self.shares.insert(key.into(), share),
            None => self.shares.remove(key),
        };
    }

    fn is_due(&self, key: &str, today: NaiveDate) -> bool {
        let row = self.db.query_row("SELECT day, words IS NULL FROM titles WHERE key = ?1", [key], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, bool>(1)?))
        });
        let Some(Some((day, is_none))) = report(row.optional()) else { return true };
        let keep = Duration::days(if is_none { KEEP_NONE_DAYS } else { KEEP_WORDS_DAYS });
        day.parse::<NaiveDate>().is_ok_and(|day| today - day >= keep)
    }

    /// The percentage of the words that the owner knows.
    pub fn percent(&self, kind: &str, id: &str) -> Option<i64> {
        // An estimate of 100% would say that no word is new.
        self.shares.get(&format!("{kind}:{id}")).map(|share| (share * 100.0).floor() as i64)
    }
}

/// Counts each word as often as it is in the title.
fn share(known: &HashSet<String>, words: &str) -> Option<f64> {
    if known.is_empty() {
        return None;
    }
    let (mut all, mut found) = (0u64, 0u64);
    for (count, word) in words.lines().filter_map(|line| line.split_once(' ')) {
        let count = count.parse::<u64>().unwrap_or(0);
        all += count;
        found += if known.contains(word) { count } else { 0 };
    }
    (all > 0).then_some(found as f64 / all as f64)
}

/// The Japanese titles that the owner can still read or watch, with the planned ones first.
pub fn wanted(store: &Store) -> Vec<(String, Value)> {
    let list = immersion_list::list(store, "all");
    let mut titles: Vec<(usize, String, Value)> = Vec::new();
    for kind in TYPES {
        for title in list[kind].as_array().into_iter().flatten() {
            let is_open = title["isCompleted"] != true && title["mediaStatus"] != "dropped";
            let is_japanese = title["originalLanguage"].as_str().is_none_or(|language| language == crate::languages::JAPANESE);
            if let Some(id) = title["contentId"].as_str().filter(|_| is_open && is_japanese) {
                let place = usize::from(title["mediaStatus"] != "planning");
                titles.push((place, format!("{kind}:{id}"), title.clone()));
            }
        }
    }
    titles.sort_by(|a, b| (a.0, &a.1).cmp(&(b.0, &b.1)));
    titles.into_iter().map(|(_, key, title)| (key, title)).collect()
}

/// The wanted titles whose words the app does not have, or has from long ago.
pub fn due(store: &Store, words: &KnownWords, today: NaiveDate) -> Vec<(String, Value)> {
    wanted(store).into_iter().filter(|(key, _)| words.is_due(key, today)).collect()
}

/// Whether the owner chose the field of the words for a Japanese deck.
pub fn is_on(store: &Store) -> bool {
    store.documents(Kind::AnkiDeck).any(crate::anki::has_words)
}

/// The numbers for the Anki page and the check-up page.
pub fn status(store: &Store, words: &KnownWords, today: NaiveDate) -> Value {
    let wanted = wanted(store);
    json!({
        "isOn": is_on(store),
        "words": words.known(),
        "readAt": words.read_at().as_ref().map(date_text),
        "titles": wanted.iter().filter(|(key, _)| words.shares.contains_key(key)).count(),
        "waiting": wanted.iter().filter(|(key, _)| words.is_due(key, today)).count(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_the_known_part_and_keeps_it_in_the_file() {
        let folder = std::env::temp_dir().join("nihongotracker-tests").join(crate::log::new_id());
        let path = folder.join("words.db");
        let today = "2026-05-01".parse().unwrap();
        let mut words = KnownWords::open(&path);
        words.put_title("vn:v1", Some(&[("猫".into(), 3), ("食べる".into(), 1)]), today);
        assert_eq!(words.percent("vn", "v1"), None, "without known words, there is no estimate");
        words.set_known(HashSet::from(["猫".to_string()]), Utc::now());
        assert_eq!(words.percent("vn", "v1"), Some(75));
        words.put_title("vn:v2", None, today);
        words.put_title("vn:v3", Some(&[("犬".into(), 2)]), today);
        drop(words);

        let words = KnownWords::open(&path);
        assert_eq!((words.known(), words.is_old(Utc::now())), (1, false));
        assert_eq!([words.percent("vn", "v1"), words.percent("vn", "v2"), words.percent("vn", "v3")], [Some(75), None, Some(0)]);
        let later = today + Duration::days(40);
        assert_eq!(["vn:v1", "vn:v2", "vn:v4"].map(|key| words.is_due(key, later)), [false, true, true]);
        drop(words);
        fs::remove_dir_all(folder).unwrap();
    }
}
