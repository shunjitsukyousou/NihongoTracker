//! A backup is one SQLite file: a compact copy of the database, with the uploaded images in the
//! table `backup_files` and the format in `backup_info`. A restore replaces all data with it.
use std::fs;
use std::path::{Path, PathBuf};

use chrono::Utc;
use rusqlite::{params, Connection, OpenFlags};

use crate::error::{ApiError, Result};
use crate::log::{date_text, new_id};
use crate::store::{Store, SCHEMA_VERSION};
use crate::uploads;

/// The format of the backup tables. Change it when they change.
const FORMAT: i64 = 1;
/// The largest backup that a restore reads.
pub const MAX_BYTES: usize = 1024 * 1024 * 1024;
/// The copy of the data before the last restore, in the data folder.
pub const BEFORE_RESTORE: &str = "nihongotracker-before-restore.db";

fn invalid() -> ApiError {
    ApiError::new("backup.invalidFile", 400, "This file is not a NihongoTracker backup")
}

fn internal(error: impl std::fmt::Display) -> ApiError {
    ApiError::new("common.internal", 500, format!("Backup failed: {error}"))
}

/// A file in the temporary folder that is deleted when it goes out of scope.
struct TempFile(PathBuf);

impl TempFile {
    fn new() -> Self {
        Self(std::env::temp_dir().join(format!("nihongotracker-{}.db", new_id())))
    }
}

impl Drop for TempFile {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

/// The uploaded files by their key, such as `avatars/avatar-1-abc.png`.
fn upload_files(folder: &Path) -> Vec<(String, PathBuf)> {
    let mut found = Vec::new();
    let mut folders = vec![(String::new(), folder.to_path_buf())];
    while let Some((prefix, path)) = folders.pop() {
        let Ok(entries) = fs::read_dir(&path) else { continue };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            let key = if prefix.is_empty() { name } else { format!("{prefix}/{name}") };
            match entry.file_type() {
                Ok(kind) if kind.is_dir() => folders.push((key, entry.path())),
                Ok(kind) if kind.is_file() => found.push((key, entry.path())),
                _ => {}
            }
        }
    }
    found
}

/// Makes a backup of the store and the upload folder and returns its bytes.
pub fn create(store: &Store, uploads: &Path) -> Result<Vec<u8>> {
    let file = TempFile::new();
    store.copy_to(&file.0)?;
    let db = Connection::open(&file.0)?;
    // The sync values contain the GitHub token, and they belong to this computer.
    db.execute_batch("DELETE FROM sync_info; DELETE FROM sync_out; DELETE FROM sync_stamps;")?;
    db.execute_batch(
        "CREATE TABLE backup_info (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
         CREATE TABLE backup_files (key TEXT PRIMARY KEY, bytes BLOB NOT NULL) STRICT;",
    )?;
    db.execute("INSERT INTO backup_info VALUES ('format', ?1), ('createdAt', ?2)", params![FORMAT.to_string(), date_text(&Utc::now())])?;
    for (key, path) in upload_files(uploads) {
        let bytes = fs::read(&path).map_err(internal)?;
        db.execute("INSERT INTO backup_files VALUES (?1, ?2)", params![key, bytes])?;
    }
    drop(db);
    fs::read(&file.0).map_err(internal)
}

/// Checks that a file is a backup that this version can read.
fn check(path: &Path) -> Result<()> {
    let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(|_| invalid())?;
    let format: Option<String> =
        db.query_row("SELECT value FROM backup_info WHERE key = 'format'", [], |row| row.get(0)).map_err(|_| invalid())?;
    let version: i64 = db.query_row("PRAGMA user_version", [], |row| row.get(0)).map_err(|_| invalid())?;
    let tables: i64 = db
        .query_row(
            "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name IN ('logs', 'media', 'documents')",
            [],
            |row| row.get(0),
        )
        .map_err(|_| invalid())?;
    if tables != 3 || format.and_then(|format| format.parse::<i64>().ok()).is_none_or(|format| format > FORMAT) {
        return Err(invalid());
    }
    if version > SCHEMA_VERSION {
        let message = "A newer version of NihongoTracker made this backup. Install the newer version.";
        return Err(ApiError::new("backup.tooNew", 400, message));
    }
    Ok(())
}

/// Writes the images of a backup into the upload folder. Files that exist stay as they are, because
/// each upload has a new name.
fn restore_files(path: &Path, uploads: &Path) -> Result<usize> {
    let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let mut rows = db.prepare("SELECT key, bytes FROM backup_files")?;
    let mut written = 0;
    for row in rows.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, Vec<u8>>(1)?)))? {
        let (key, bytes) = row?;
        let Some(target) = uploads::path_of(uploads, &format!("{}/{key}", uploads::URL)) else { continue };
        if target.exists() {
            continue;
        }
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).map_err(internal)?;
        }
        fs::write(&target, bytes).map_err(internal)?;
        written += 1;
    }
    Ok(written)
}

/// Replaces all data with a backup. The data of before stays in `BEFORE_RESTORE` in `data_folder`.
pub fn restore(store: &mut Store, bytes: &[u8], data_folder: &Path, uploads: &Path) -> Result<()> {
    let file = TempFile::new();
    fs::write(&file.0, bytes).map_err(internal)?;
    check(&file.0)?;
    let before = data_folder.join(BEFORE_RESTORE);
    let _ = fs::remove_file(&before);
    store.copy_to(&before)?;
    store.replace_with(&file.0)?;
    restore_files(&file.0, uploads)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::{Change, Kind};
    use serde_json::json;

    fn folder() -> PathBuf {
        let folder = std::env::temp_dir().join(format!("nihongotracker-backup-test-{}", new_id()));
        fs::create_dir_all(folder.join("uploads/avatars")).unwrap();
        folder
    }

    #[test]
    fn restores_the_data_and_the_images() {
        let (from, to) = (folder(), folder());
        fs::write(from.join("uploads/avatars/a.png"), b"image").unwrap();
        let mut store = Store::in_memory().unwrap();
        store.apply(vec![Change::Put(Kind::Tag, "t1".into(), json!({ "_id": "t1", "name": "fun" }))]).unwrap();
        let backup = create(&store, &from.join("uploads")).unwrap();

        let mut other = Store::in_memory().unwrap();
        other.apply(vec![Change::Put(Kind::Tag, "t2".into(), json!({ "_id": "t2", "name": "old" }))]).unwrap();
        restore(&mut other, &backup, &to, &to.join("uploads")).unwrap();
        assert!(other.document(Kind::Tag, "t1").is_some());
        assert!(other.document(Kind::Tag, "t2").is_none(), "a restore replaces the data");
        assert_eq!(fs::read(to.join("uploads/avatars/a.png")).unwrap(), b"image");

        let before = Connection::open(to.join(BEFORE_RESTORE)).unwrap();
        let kept: String = before.query_row("SELECT id FROM documents WHERE kind = 'tag'", [], |row| row.get(0)).unwrap();
        assert_eq!(kept, "t2", "the data of before stays in a copy");
    }

    #[test]
    fn a_restore_keeps_the_shared_owner_id() {
        let to = folder();
        let mut store = Store::in_memory().unwrap();
        crate::user::ensure_owner(&mut store, None).unwrap();
        let backup = create(&store, &to.join("uploads")).unwrap();

        let mut synced = Store::in_memory().unwrap();
        crate::user::ensure_owner(&mut synced, None).unwrap();
        let shared = crate::user::owner_id(&synced);
        synced.set_sync_info(&[("owner", Some(&shared))]).unwrap();
        restore(&mut synced, &backup, &to, &to.join("uploads")).unwrap();
        assert_eq!(crate::user::owner_id(&synced), shared);
        assert_eq!(synced.documents(Kind::User).count(), 1);
    }

    #[test]
    fn refuses_other_files() {
        let to = folder();
        let mut store = Store::in_memory().unwrap();
        assert_eq!(restore(&mut store, b"not a database", &to, &to).unwrap_err().code, "backup.invalidFile");
        let plain = TempFile::new();
        Connection::open(&plain.0).unwrap().execute_batch("CREATE TABLE logs (id TEXT)").unwrap();
        let bytes = fs::read(&plain.0).unwrap();
        assert_eq!(restore(&mut store, &bytes, &to, &to).unwrap_err().code, "backup.invalidFile");
    }
}
