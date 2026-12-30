//! Opens the files that are only a cache. The app fills them again, so a damaged one starts empty.
use std::fs;
use std::path::Path;

use rusqlite::{Connection, Result};

/// Opens a file, and makes the tables that it does not have.
pub fn connect(path: &Path, schema: &str) -> Result<Connection> {
    let db = Connection::open(path)?;
    db.execute_batch(schema)?;
    Ok(db)
}

pub fn in_memory(schema: &str) -> Connection {
    connect(Path::new(":memory:"), schema).expect("SQLite can open a database in memory")
}

/// Reads a file, and replaces one that does not work. The error is the one of the new file.
pub fn read_or_replace<T>(path: &Path, name: &str, read: impl Fn(&Path) -> Result<T>) -> Result<T> {
    if let Some(folder) = path.parent() {
        let _ = fs::create_dir_all(folder);
    }
    read(path).or_else(|error| {
        crate::problems::report(format!("The {name} is damaged, so it starts empty: {error}"));
        for end in ["", "-wal", "-shm"] {
            let mut file = path.as_os_str().to_owned();
            file.push(end);
            let _ = fs::remove_file(file);
        }
        read(path)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCHEMA: &str = "CREATE TABLE IF NOT EXISTS words (word TEXT PRIMARY KEY) STRICT";

    fn count(db: &Connection) -> i64 {
        db.query_row("SELECT count(*) FROM words", [], |row| row.get(0)).unwrap()
    }

    #[test]
    fn keeps_a_good_file_and_replaces_a_damaged_one() {
        let folder = std::env::temp_dir().join(format!("nihongotracker-cache-{}", crate::log::new_id()));
        let path = folder.join("new").join("words.db");
        let open = || read_or_replace(&path, "cache of words", |path| connect(path, SCHEMA)).unwrap();
        open().execute("INSERT INTO words VALUES ('猫')", []).unwrap();
        assert_eq!(count(&open()), 1);
        fs::write(&path, "this is not a database, and it is long enough to have a header".repeat(20)).unwrap();
        assert_eq!(count(&open()), 0);
        fs::remove_dir_all(folder).unwrap();
    }
}
