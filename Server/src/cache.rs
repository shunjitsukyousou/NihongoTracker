//! Titles that the user saved but did not log, such as the titles of a list. They are in a file
//! of their own, because the database keeps only logged titles. The file is only a cache: the app
//! reads lost titles again from their sources, so an error in here must not stop a change.
use std::collections::HashMap;
use std::fs;
use std::path::Path;

use rusqlite::{params, Connection};
use serde_json::Value;

use crate::store::media_type;

const SCHEMA: &str = "CREATE TABLE IF NOT EXISTS titles (
  type TEXT NOT NULL,
  content_id TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (type, content_id)
) STRICT";

pub struct Cache {
    /// `None` when the file does not work. The titles then stay in memory until the server stops.
    db: Option<Connection>,
    titles: HashMap<(String, String), Value>,
}

fn read(path: &Path) -> rusqlite::Result<(Connection, Vec<String>)> {
    let db = Connection::open(path)?;
    db.execute_batch(SCHEMA)?;
    let mut rows = db.prepare("SELECT body FROM titles")?;
    let bodies = rows.query_map([], |row| row.get(0))?.collect::<rusqlite::Result<_>>()?;
    drop(rows);
    Ok((db, bodies))
}

impl Cache {
    pub fn in_memory() -> Self {
        Self { db: None, titles: HashMap::new() }
    }

    pub fn open(path: &Path) -> Self {
        if let Some(folder) = path.parent() {
            let _ = fs::create_dir_all(folder);
        }
        let opened = read(path).or_else(|error| {
            crate::problems::report(format!("The title cache is damaged, so it starts empty: {error}"));
            let _ = fs::remove_file(path);
            read(path)
        });
        let (db, bodies) = match opened {
            Ok((db, bodies)) => (Some(db), bodies),
            Err(_) => (None, Vec::new()),
        };
        let mut cache = Self { db: None, titles: HashMap::new() };
        bodies.iter().filter_map(|body| serde_json::from_str(body).ok()).for_each(|title| cache.put(title));
        cache.db = db;
        cache
    }

    pub fn get(&self, id: &str, kind: &str) -> Option<&Value> {
        self.titles.get(&(kind.to_string(), id.to_string()))
    }

    pub fn get_mut(&mut self, id: &str, kind: &str) -> Option<&mut Value> {
        self.titles.get_mut(&(kind.to_string(), id.to_string()))
    }

    pub fn all_mut(&mut self) -> impl Iterator<Item = &mut Value> {
        self.titles.values_mut()
    }

    pub fn all(&self) -> impl Iterator<Item = &Value> {
        self.titles.values()
    }

    pub fn put(&mut self, title: Value) {
        let Some(id) = title["contentId"].as_str() else { return };
        let key = (media_type(&title).to_string(), id.to_string());
        if let Some(db) = &self.db {
            let query = "INSERT OR REPLACE INTO titles (type, content_id, body) VALUES (?1, ?2, ?3)";
            if let Err(error) = db.execute(query, params![key.0, key.1, title.to_string()]) {
                crate::problems::report(format!("Could not write the title cache: {error}"));
            }
        }
        self.titles.insert(key, title);
    }
}
