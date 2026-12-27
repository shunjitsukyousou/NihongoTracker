//! A backup is one SQLite file: a compact copy of the database, with the uploaded images in the
//! table `backup_files` and the format in `backup_info`. The table `backup_databases` holds a copy of
//! `stem.db`. Versions without STEM ignore this table. A restore replaces all data with the backup.
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use chrono::{DateTime, NaiveDate, NaiveDateTime, Utc};
use rusqlite::{params, Connection, OpenFlags, OptionalExtension};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::{date_text, new_id};
use crate::notifications;
use crate::stem::{Copy as StemCopy, Stem};
use crate::store::{Kind, Store, SCHEMA_VERSION};
use crate::uploads;
use crate::user::day_rule;

/// The format of the backup tables. Change it when they change.
const FORMAT: i64 = 1;
/// The largest backup that a restore reads.
pub const MAX_BYTES: usize = 1024 * 1024 * 1024;
/// The copy of the data before the last restore, in the data folder.
pub const BEFORE_RESTORE: &str = "nihongotracker-before-restore.db";
/// The same copy of the STEM data.
pub const STEM_BEFORE_RESTORE: &str = "stem-before-restore.db";
const STEM_KEY: &str = "stem.db";
/// The folder in the data folder with the backups that the server makes by itself.
pub const UPDATE_FOLDER: &str = "backups";
const UPDATE_PREFIX: &str = "before-update-";
/// The number of these backups that stay.
const UPDATE_BACKUPS: usize = 5;
const WEEKLY_PREFIX: &str = "weekly-";
const CHANGE_PREFIX: &str = "before-change-";
/// The number of backups from before a change of many logs that stay.
const CHANGE_BACKUPS: usize = 5;
/// A change of more logs than this makes a backup first.
const MANY_LOGS: usize = 20;
/// The time in the name of a backup, in UTC.
const TIME: &str = "%Y-%m-%d-%H%M%S-%3f";
/// The value of the sync with the folder for copies. These values stay on this computer, and a restore
/// keeps them.
const COPY_FOLDER: &str = "backupFolder";
/// The name of the last weekly backup in that folder.
const COPIED: &str = "backupCopied";
const WEEKLY_BACKUPS: usize = 4;
const WEEK: i64 = 7;
const EXTENSION: &str = ".ntbackup";

pub(crate) fn invalid() -> ApiError {
    ApiError::new("backup.invalidFile", 400, "This file is not a NihongoTracker backup")
}

pub(crate) fn too_new() -> ApiError {
    let message = "A newer version of NihongoTracker made this backup. Install the newer version.";
    ApiError::new("backup.tooNew", 400, message)
}

pub(crate) fn internal(error: impl std::fmt::Display) -> ApiError {
    ApiError::new("common.internal", 500, format!("Backup failed: {error}"))
}

/// A file in the temporary folder that is deleted when it goes out of scope.
pub(crate) struct TempFile(pub PathBuf);

impl TempFile {
    pub fn new() -> Self {
        Self(std::env::temp_dir().join(format!("nihongotracker-{}.db", new_id())))
    }
}

impl Drop for TempFile {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

/// The uploaded files by their key, such as `avatars/avatar-1-abc.png`. The audio of the quizzes is left
/// out, because it can be large and each automatic backup would have a copy of it.
fn upload_files(folder: &Path) -> Vec<(String, PathBuf)> {
    let mut found = Vec::new();
    let mut folders = vec![(String::new(), folder.to_path_buf())];
    while let Some((prefix, path)) = folders.pop() {
        let Ok(entries) = fs::read_dir(&path) else { continue };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            let key = if prefix.is_empty() { name } else { format!("{prefix}/{name}") };
            match entry.file_type() {
                Ok(kind) if kind.is_dir() && key == uploads::QUIZ_AUDIO => {}
                Ok(kind) if kind.is_dir() => folders.push((key, entry.path())),
                Ok(kind) if kind.is_file() => found.push((key, entry.path())),
                _ => {}
            }
        }
    }
    found
}

/// Writes a backup of both databases without the images to a new file, and returns the open file.
fn copy_open(store: &Store, stem: &Stem, to: &Path) -> Result<Connection> {
    store.copy_to(to)?;
    let db = Connection::open(to)?;
    // The sync values contain the GitHub token, and they belong to this computer. Without `VACUUM`,
    // the free pages of the file still contain the token.
    db.execute_batch("DELETE FROM sync_info; DELETE FROM sync_out; DELETE FROM sync_stamps; VACUUM;")?;
    add_tables(&db)?;
    if let Some(bytes) = stem.backup()? {
        db.execute("INSERT INTO backup_databases VALUES (?1, ?2)", params![STEM_KEY, bytes])?;
    }
    Ok(db)
}

/// Makes a backup of both databases and the upload folder and returns its bytes.
pub fn create(store: &Store, stem: &Stem, uploads: &Path) -> Result<Vec<u8>> {
    let file = TempFile::new();
    write(store, stem, uploads, &file.0)?;
    fs::read(&file.0).map_err(internal)
}

/// Makes the same backup in a new file. The photos can be large, so this does not read all of them into
/// the memory.
fn write(store: &Store, stem: &Stem, uploads: &Path, to: &Path) -> Result<()> {
    let db = copy_open(store, stem, to)?;
    for (key, path) in upload_files(uploads) {
        let bytes = fs::read(&path).map_err(internal)?;
        db.execute("INSERT INTO backup_files VALUES (?1, ?2)", params![key, bytes])?;
    }
    db.close().map_err(|(_, error)| internal(error))
}

/// Makes a backup before a change of many logs. It has no images, because such a change keeps them.
/// An error means that the change must not start.
pub fn before_change(store: &Store, stem: &Stem, folder: &Path, logs: usize) -> Result<Option<PathBuf>> {
    if logs <= MANY_LOGS {
        return Ok(None);
    }
    let made = write_before_change(store, stem, &folder.join(UPDATE_FOLDER));
    made.map(Some).map_err(|error| {
        let message = format!("Could not make the safety backup, so nothing changed. {}", error.message);
        ApiError::new("backup.beforeChange", 500, message)
    })
}

fn write_before_change(store: &Store, stem: &Stem, backups: &Path) -> Result<PathBuf> {
    fs::create_dir_all(backups).map_err(internal)?;
    let part = backups.join("before-change.part");
    let _ = fs::remove_file(&part);
    copy_open(store, stem, &part)?.close().map_err(|(_, error)| internal(error))?;
    let done = backups.join(format!("{CHANGE_PREFIX}{}{EXTENSION}", Utc::now().format(TIME)));
    fs::rename(&part, &done).map_err(internal)?;
    let found = saved(backups, CHANGE_PREFIX);
    let old = found.iter().filter(|path| **path != done).rev().skip(CHANGE_BACKUPS - 1);
    old.for_each(|path| drop(fs::remove_file(path)));
    Ok(done)
}

/// Adds the tables that make a copy of the database a backup.
fn add_tables(db: &Connection) -> Result<()> {
    db.execute_batch(
        "CREATE TABLE backup_info (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
         CREATE TABLE backup_files (key TEXT PRIMARY KEY, bytes BLOB NOT NULL) STRICT;
         CREATE TABLE backup_databases (key TEXT PRIMARY KEY, bytes BLOB NOT NULL) STRICT;",
    )?;
    db.execute("INSERT INTO backup_info VALUES ('format', ?1), ('createdAt', ?2)", params![FORMAT.to_string(), date_text(&Utc::now())])?;
    Ok(())
}

/// The version of a database file. `None` means that no database with data exists.
pub(crate) fn version_of(path: &Path) -> Result<Option<i64>> {
    if !path.exists() {
        return Ok(None);
    }
    let version: i64 = Connection::open(path)?.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    Ok((version > 0).then_some(version))
}

/// Writes a compact copy of a database that no store has open, without the values of the sync.
/// Old versions have no tables for the sync.
pub(crate) fn copy_closed(from: &Path, to: &Path) -> Result<()> {
    Connection::open(from)?.execute("VACUUM INTO ?1", [to.to_string_lossy()])?;
    let copy = Connection::open(to)?;
    for table in ["sync_info", "sync_out", "sync_stamps"] {
        let sql = "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = ?1";
        if copy.query_row(sql, [table], |row| row.get::<_, i64>(0))? > 0 {
            copy.execute(&format!("DELETE FROM {table}"), [])?;
        }
    }
    // Without this step, the free pages of the file still contain the GitHub token.
    copy.execute_batch("VACUUM")?;
    Ok(())
}

/// Makes a backup when this version will change one of the databases. Call it before the stores open.
/// The backup has both databases. It has no images, because an update does not change them.
pub fn before_update(folder: &Path) -> Result<Option<PathBuf>> {
    let database = folder.join("nihongotracker.db");
    let Some(version) = version_of(&database)? else { return Ok(None) };
    // The store refuses a database of a newer version, so nothing changes it.
    if version > SCHEMA_VERSION || (version == SCHEMA_VERSION && !Stem::is_older(folder)?) {
        return Ok(None);
    }
    let stem_version = version_of(&folder.join(STEM_KEY))?.unwrap_or_default();
    let backups = folder.join(UPDATE_FOLDER);
    fs::create_dir_all(&backups).map_err(internal)?;
    // A backup that stops before its end keeps this name, so it never counts as a backup.
    let part = backups.join("before-update.part");
    let _ = fs::remove_file(&part);
    copy_closed(&database, &part)?;
    let db = Connection::open(&part)?;
    add_tables(&db)?;
    if let Some(bytes) = Stem::closed_backup(folder)? {
        db.execute("INSERT INTO backup_databases VALUES (?1, ?2)", params![STEM_KEY, bytes])?;
    }
    db.close().map_err(|(_, error)| internal(error))?;
    let versions = format!("-v{version}-{stem_version}.ntbackup");
    let done = backups.join(format!("{UPDATE_PREFIX}{}{versions}", Utc::now().format(TIME)));
    fs::rename(&part, &done).map_err(internal)?;
    remove_old(&backups, &versions);
    Ok(Some(done))
}

/// The files of the backup folder with a prefix, oldest first. Their names sort by date.
fn saved(backups: &Path, prefix: &str) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(backups) else { return Vec::new() };
    let is_ours = |path: &PathBuf| {
        let name = path.file_name().and_then(|name| name.to_str()).unwrap_or_default();
        name.starts_with(prefix) && name.ends_with(EXTENSION)
    };
    let mut found: Vec<PathBuf> = entries.flatten().map(|entry| entry.path()).filter(is_ours).collect();
    found.sort();
    found
}

/// The day in the name of a backup that the server made.
fn day_of(path: &Path, prefix: &str) -> Option<NaiveDate> {
    path.file_name()?.to_str()?.strip_prefix(prefix)?.get(..10)?.parse().ok()
}

/// The moment in the name of a backup. A weekly backup has only a day.
fn moment_of(path: &Path, prefix: &str) -> Option<DateTime<Utc>> {
    let text = path.file_name()?.to_str()?.strip_prefix(prefix)?.get(..21)?;
    NaiveDateTime::parse_from_str(text, TIME).ok().map(|moment| moment.and_utc())
}

/// Makes a backup with the images when the newest weekly one is a week old. Data without logs makes
/// none, so an accident that empties the app does not replace the good backups.
pub fn weekly(store: &Store, stem: &Stem, uploads: &Path, folder: &Path, today: NaiveDate) -> Result<Option<PathBuf>> {
    let backups = folder.join(UPDATE_FOLDER);
    let newest = newest_weekly(folder);
    // The clock can have been wrong, so a day in the future does not stop the backups.
    if newest.is_some_and(|day| (today - day).num_days().abs() < WEEK) {
        return Ok(None);
    }
    if store.logs().next().is_none() && stem.study(day_rule(store)).is_empty() {
        return Ok(None);
    }
    fs::create_dir_all(&backups).map_err(internal)?;
    let part = backups.join("weekly.part");
    let _ = fs::remove_file(&part);
    write(store, stem, uploads, &part)?;
    let done = backups.join(format!("{WEEKLY_PREFIX}{today}{EXTENSION}"));
    fs::rename(&part, &done).map_err(internal)?;
    keep_newest_weeks(&backups, &done);
    Ok(Some(done))
}

/// The day of the newest weekly backup.
pub fn newest_weekly(folder: &Path) -> Option<NaiveDate> {
    saved(&folder.join(UPDATE_FOLDER), WEEKLY_PREFIX).pop().and_then(|path| day_of(&path, WEEKLY_PREFIX))
}

/// The folder for the copies of the weekly backups.
pub fn copy_folder(store: &Store) -> Option<String> {
    store.sync_info(COPY_FOLDER)
}

/// The day of the last weekly backup in the folder for copies.
pub fn newest_copy(store: &Store) -> Option<NaiveDate> {
    day_of(Path::new(&store.sync_info(COPIED)?), WEEKLY_PREFIX)
}

/// Checks a folder for copies. A folder in the data folder does not help when the disk fails.
pub fn check_copy_folder(data: &Path, folder: &str) -> Result<()> {
    let path = Path::new(folder);
    let real = path.canonicalize().ok().filter(|real| path.is_absolute() && real.is_dir());
    let real = real.ok_or_else(|| ApiError::new("backup.folderNotFound", 400, "This folder does not exist"))?;
    if data.canonicalize().is_ok_and(|data| real.starts_with(data)) {
        return Err(ApiError::new("backup.folderInData", 400, "Choose a folder outside the data folder"));
    }
    Ok(())
}

/// Sets the folder for copies. `None` stops them, and the copies stay where they are.
pub fn set_copy_folder(store: &mut Store, folder: Option<&str>) -> Result<()> {
    store.set_sync_info(&[(COPY_FOLDER, folder), (COPIED, None)])
}

/// The newest weekly backup and the folder for its copy, when the folder does not have it yet.
pub fn missing_copy(store: &Store, data: &Path) -> Option<(PathBuf, String)> {
    let folder = copy_folder(store)?;
    let newest = saved(&data.join(UPDATE_FOLDER), WEEKLY_PREFIX).pop()?;
    let is_new = store.sync_info(COPIED).as_deref() != newest.file_name()?.to_str();
    is_new.then_some((newest, folder))
}

/// Two computers can use the same folder, so each one has a folder of its own in it.
pub fn computer_folder() -> String {
    let name = ["COMPUTERNAME", "HOSTNAME"].iter().find_map(|name| std::env::var(name).ok()).unwrap_or_default();
    let name: String = name.chars().filter(|char| char.is_alphanumeric() || "-_".contains(*char)).collect();
    if name.is_empty() { "NihongoTracker".into() } else { format!("NihongoTracker-{name}") }
}

/// Copies a weekly backup to the folder of the owner, and keeps the newest four there. A drive can
/// answer slowly, so do not hold the store.
pub fn copy_to_folder(backup: &Path, folder: &str) -> Result<()> {
    let failed = |error: std::io::Error| ApiError::new("common.internal", 500, format!("The copy to {folder} failed: {error}"));
    // A missing drive must not become a new folder on another one.
    if !Path::new(folder).is_dir() {
        return Err(ApiError::new("backup.folderNotFound", 400, format!("The folder {folder} is not there")));
    }
    let folder = Path::new(folder).join(computer_folder());
    fs::create_dir_all(&folder).map_err(failed)?;
    let part = folder.join("weekly.part");
    fs::copy(backup, &part).map_err(failed)?;
    let done = folder.join(backup.file_name().unwrap_or_default());
    fs::rename(&part, &done).map_err(failed)?;
    keep_newest_weeks(&folder, &done);
    Ok(())
}

/// Remembers a finished copy, if the owner did not change the folder during it.
pub fn note_copy(store: &mut Store, backup: &Path, folder: &str) -> Result<()> {
    if copy_folder(store).as_deref() != Some(folder) {
        return Ok(());
    }
    store.set_sync_info(&[(COPIED, backup.file_name().and_then(|name| name.to_str()))])
}

fn keep_newest_weeks(backups: &Path, done: &Path) {
    let found = saved(backups, WEEKLY_PREFIX);
    let old = found.iter().filter(|path| *path != done).rev().skip(WEEKLY_BACKUPS - 1);
    old.for_each(|path| drop(fs::remove_file(path)));
}

/// A part of the backups that can fail by itself.
pub struct Job {
    title: &'static str,
    /// The entity type of the notification about a failure.
    failure: &'static str,
}

impl Job {
    fn link(&self) -> &'static str {
        if self.failure == SAVES.failure { "/programs" } else { "/check-up" }
    }
}

pub const WEEKLY: Job = Job { title: "The weekly backup failed", failure: "backup_failure" };
pub const SAVES: Job = Job { title: "The saves of a game were not copied", failure: "game_saves_failure" };
pub const COPY: Job = Job { title: "The copy of the weekly backup failed", failure: "backup_copy_failure" };

/// Tells the owner that a backup failed. It is due again each hour, so one that the owner
/// did not delete yet stays the only one.
pub fn note_failure(store: &mut Store, job: &Job, error: &ApiError, now: DateTime<Utc>) -> Result<()> {
    if store.documents(Kind::Notification).any(|item| item["entityType"] == job.failure) {
        return Ok(());
    }
    let new = notifications::New {
        kind: "system",
        title: job.title.into(),
        title_key: None,
        body: Some(error.message.clone()),
        body_key: None,
        link: Some(job.link().into()),
        entity_type: Some(job.failure),
        entity_id: None,
        meta: serde_json::Map::new(),
        expire_at: None,
    };
    store.apply(vec![notifications::create(new, now)])
}

/// Removes the notification of a failure, because the backup works again.
pub fn forget_failure(store: &mut Store, job: &Job) -> Result<()> {
    notifications::delete_of(store, job.failure)
}

/// The backups that the server made by itself, newest first.
pub fn list(folder: &Path) -> Value {
    let backups = folder.join(UPDATE_FOLDER);
    let of = |kind: &'static str, prefix: &'static str| {
        saved(&backups, prefix).into_iter().filter_map(move |path| {
            let day = day_of(&path, prefix)?;
            let bytes = fs::metadata(&path).ok()?.len();
            let at = moment_of(&path, prefix);
            let backup = json!({
                "name": path.file_name()?.to_str()?, "kind": kind, "day": day.to_string(),
                "at": at.as_ref().map(date_text), "bytes": bytes,
            });
            Some(((day, at), backup))
        })
    };
    let found = of("weekly", WEEKLY_PREFIX).chain(of("update", UPDATE_PREFIX)).chain(of("change", CHANGE_PREFIX));
    let mut found: Vec<_> = found.collect();
    found.sort_by_key(|(time, _)| std::cmp::Reverse(*time));
    found.into_iter().map(|(_, backup)| backup).collect()
}

/// Reads one of the backups in `list`. Another name gives an error, so a request cannot reach other files.
pub fn read_saved(folder: &Path, name: &str) -> Result<Vec<u8>> {
    fs::read(saved_path(folder, name)?).map_err(internal)
}

pub fn delete_saved(folder: &Path, name: &str) -> Result<()> {
    let path = saved_path(folder, name)?;
    fs::remove_file(path).map_err(|error| ApiError::new("common.internal", 500, format!("Could not delete the backup: {error}")))
}

fn saved_path(folder: &Path, name: &str) -> Result<PathBuf> {
    let backups = folder.join(UPDATE_FOLDER);
    let found = [WEEKLY_PREFIX, UPDATE_PREFIX, CHANGE_PREFIX].iter().flat_map(|prefix| saved(&backups, prefix));
    let path = found.into_iter().find(|path| path.file_name().is_some_and(|own| own == name));
    path.ok_or_else(|| ApiError::new("backup.notFound", 404, "This backup does not exist anymore"))
}

/// The data of a backup, to read single items from it. The databases must close before their file goes.
pub struct Opened {
    pub store: Store,
    pub(crate) stem: Option<StemCopy>,
    file: TempFile,
}

impl Opened {
    /// Writes the pictures of `urls` that the backup has and the app does not have.
    pub fn restore_pictures(&self, uploads: &Path, urls: &BTreeSet<String>) -> Result<()> {
        restore_files(&self.file.0, uploads, |url| urls.contains(url))
    }
}

/// Opens a copy of one of the backups in `list`, because an older backup changes when it opens.
pub fn open_saved(stem: &Stem, folder: &Path, name: &str) -> Result<Opened> {
    let path = saved_path(folder, name)?;
    let file = TempFile::new();
    fs::copy(path, &file.0).map_err(internal)?;
    check(&file.0)?;
    let stem = stem_bytes(&file.0)?.map(|bytes| stem.read_backup(&bytes)).transpose()?;
    Ok(Opened { store: Store::open_copy(&file.0)?, stem, file })
}

/// Keeps the newest backups of `before_update`. Of the backups with the same
/// `versions`, only the newest stays, so an update that fails on each start does not remove the others.
fn remove_old(backups: &Path, versions: &str) {
    let found = saved(backups, UPDATE_PREFIX);
    let (mut kept, mut repeated) = (0, false);
    for path in found.iter().rev() {
        let same = path.to_string_lossy().ends_with(versions);
        if kept == UPDATE_BACKUPS || (same && repeated) {
            let _ = fs::remove_file(path);
        } else {
            kept += 1;
            repeated |= same;
        }
    }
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
        return Err(too_new());
    }
    Ok(())
}

/// Writes the images of a backup into the upload folder. Files that exist stay as they are, because
/// each upload has a new name. `is_wanted` gets the address of each one.
fn restore_files(path: &Path, uploads: &Path, is_wanted: impl Fn(&str) -> bool) -> Result<()> {
    let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let mut rows = db.prepare("SELECT key, bytes FROM backup_files")?;
    for row in rows.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, Vec<u8>>(1)?)))? {
        let (key, bytes) = row?;
        let url = format!("{}/{key}", uploads::URL);
        let target = uploads::path_of(uploads, &url).filter(|target| is_wanted(&url) && !target.exists());
        if let Some(target) = target {
            uploads::write(&target, &bytes).map_err(internal)?;
        }
    }
    Ok(())
}

/// The copy of `stem.db` in a backup. A backup from before STEM has none.
fn stem_bytes(path: &Path) -> Result<Option<Vec<u8>>> {
    let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let sql = "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = 'backup_databases'";
    if db.query_row(sql, [], |row| row.get::<_, i64>(0))? == 0 {
        return Ok(None);
    }
    let sql = "SELECT bytes FROM backup_databases WHERE key = ?1";
    Ok(db.query_row(sql, [STEM_KEY], |row| row.get(0)).optional()?)
}

/// Replaces all data with a backup. The data of before stays in `BEFORE_RESTORE` and
/// `STEM_BEFORE_RESTORE` in `data_folder`. A backup without STEM data does not change the STEM data.
pub fn restore(store: &mut Store, stem: &Stem, bytes: &[u8], data_folder: &Path, uploads: &Path) -> Result<()> {
    let file = TempFile::new();
    fs::write(&file.0, bytes).map_err(internal)?;
    check(&file.0)?;
    let stem_copy = stem_bytes(&file.0)?.map(|bytes| stem.read_backup(&bytes)).transpose()?;
    // A full disk stops the restore here, before the data changes.
    restore_files(&file.0, uploads, |_| true)?;
    let before = data_folder.join(BEFORE_RESTORE);
    let _ = fs::remove_file(&before);
    store.copy_to(&before)?;
    if let Some(copy) = stem_copy {
        stem.restore(copy, &data_folder.join(STEM_BEFORE_RESTORE))?;
    }
    store.replace_with(&file.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::{Change, Kind};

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
        let backup = create(&store, &Stem::in_memory(), &from.join("uploads")).unwrap();

        let mut other = Store::in_memory().unwrap();
        other.apply(vec![Change::Put(Kind::Tag, "t2".into(), json!({ "_id": "t2", "name": "old" }))]).unwrap();
        restore(&mut other, &Stem::in_memory(), &backup, &to, &to.join("uploads")).unwrap();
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
        let backup = create(&store, &Stem::in_memory(), &to.join("uploads")).unwrap();

        let mut synced = Store::in_memory().unwrap();
        crate::user::ensure_owner(&mut synced, None).unwrap();
        let shared = crate::user::owner_id(&synced);
        synced.set_sync_info(&[("owner", Some(&shared))]).unwrap();
        restore(&mut synced, &Stem::in_memory(), &backup, &to, &to.join("uploads")).unwrap();
        assert_eq!(crate::user::owner_id(&synced), shared);
        assert_eq!(synced.documents(Kind::User).count(), 1);
    }

    /// Writes the databases of an older version.
    fn old_data(folder: &Path) {
        let mut store = Store::open(&folder.join("nihongotracker.db")).unwrap();
        store.apply(vec![Change::Put(Kind::Tag, "t1".into(), json!({ "_id": "t1" }))]).unwrap();
        store.set_sync_info(&[("token", Some("secret-token"))]).unwrap();
        drop(store);
        let _ = Stem::open(folder).unwrap();
        let db = Connection::open(folder.join("nihongotracker.db")).unwrap();
        db.execute("INSERT INTO documents VALUES ('review', 'r', '{}')", []).unwrap();
        db.pragma_update(None, "user_version", 3).unwrap();
    }

    #[test]
    fn makes_a_backup_before_an_update() {
        let data = folder();
        assert!(before_update(&data).unwrap().is_none(), "a new folder has no data");
        old_data(&data);
        let path = before_update(&data).unwrap().expect("the database is older");
        let bytes = fs::read(&path).unwrap();
        assert!(!bytes.windows(12).any(|part| part == b"secret-token"), "the token stays out");
        let copy = Connection::open(&path).unwrap();
        let reviews: i64 = copy.query_row("SELECT count(*) FROM documents WHERE kind = 'review'", [], |row| row.get(0)).unwrap();
        assert_eq!(reviews, 1, "the backup has the data that the update removes");
        drop(copy);
        #[cfg(feature = "stem")]
        assert!(stem_bytes(&path).unwrap().is_some());

        let store = Store::open(&data.join("nihongotracker.db")).unwrap();
        assert_eq!(store.sync_info("token").as_deref(), Some("secret-token"));
        drop(store);
        assert!(before_update(&data).unwrap().is_none(), "an update makes one backup");

        let mut other = Store::in_memory().unwrap();
        let to = folder();
        restore(&mut other, &Stem::in_memory(), &bytes, &to, &to.join("uploads")).unwrap();
        assert!(other.document(Kind::Tag, "t1").is_some(), "the settings can restore it");
    }

    #[test]
    fn keeps_the_newest_update_backups() {
        let data = folder();
        let backups = data.join(UPDATE_FOLDER);
        fs::create_dir_all(&backups).unwrap();
        for year in 2001..=2007 {
            fs::write(backups.join(format!("{UPDATE_PREFIX}{year}.ntbackup")), b"").unwrap();
        }
        fs::write(backups.join("mine.ntbackup"), b"").unwrap();
        old_data(&data);
        let newest = before_update(&data).unwrap().unwrap();
        let mut names: Vec<String> =
            fs::read_dir(&backups).unwrap().map(|entry| entry.unwrap().file_name().to_string_lossy().to_string()).collect();
        names.sort();
        assert_eq!(names.len(), UPDATE_BACKUPS + 1);
        assert!(names.contains(&"mine.ntbackup".into()), "other files stay");
        assert!(!names.contains(&format!("{UPDATE_PREFIX}2003.ntbackup")));
        assert!(newest.exists());
        let again = before_update(&data).unwrap().unwrap();
        assert!(again.exists() && !newest.exists(), "an update that starts again replaces its backup");
        assert!(backups.join(format!("{UPDATE_PREFIX}2004.ntbackup")).exists(), "the older backups stay");
    }

    #[test]
    fn makes_a_backup_each_week() {
        let data = folder();
        let uploads = data.join("uploads");
        let day = |text: &str| text.parse::<NaiveDate>().unwrap();
        let names = || -> Vec<String> {
            list(&data).as_array().unwrap().iter().map(|backup| backup["name"].as_str().unwrap().into()).collect()
        };
        let mut store = Store::in_memory().unwrap();
        crate::user::ensure_owner(&mut store, None).unwrap();
        let stem = Stem::in_memory();
        assert!(weekly(&store, &stem, &uploads, &data, day("2026-01-01")).unwrap().is_none(), "no logs");
        let log = crate::log::Log { id: "l1".into(), kind: "audio".into(), time: Some(5.0), date: Utc::now(), ..Default::default() };
        store.apply(vec![Change::PutLog(Box::new(log))]).unwrap();
        let made = |today: &str| weekly(&store, &stem, &uploads, &data, day(today)).unwrap().is_some();
        assert_eq!([made("2026-01-01"), made("2026-01-07"), made("2026-01-08")], [true, false, true]);
        fs::write(data.join(UPDATE_FOLDER).join("before-update-2026-01-05-100000-000-v3-1.ntbackup"), b"x").unwrap();
        fs::write(data.join(UPDATE_FOLDER).join("mine.ntbackup"), b"x").unwrap();
        for today in ["2026-01-20", "2026-01-27", "2026-02-10"] {
            assert!(made(today));
        }
        let weeks = ["2026-02-10", "2026-01-27", "2026-01-20", "2026-01-08"].map(|day| format!("weekly-{day}.ntbackup"));
        assert_eq!(names()[..4], weeks, "the newest four stay");
        assert_eq!(names()[4], "before-update-2026-01-05-100000-000-v3-1.ntbackup");
        assert_eq!(names().len(), 5, "other files are not in the list");

        let bytes = read_saved(&data, &weeks[0]).unwrap();
        let mut other = Store::in_memory().unwrap();
        restore(&mut other, &stem, &bytes, &data, &uploads).unwrap();
        assert_eq!(other.logs().count(), 1);
        for wrong in ["mine.ntbackup", "../nihongotracker.db", "weekly-2026-01-01.ntbackup"] {
            assert_eq!(read_saved(&data, wrong).unwrap_err().code, "backup.notFound");
            assert_eq!(delete_saved(&data, wrong).unwrap_err().code, "backup.notFound");
        }
        assert!(data.join(UPDATE_FOLDER).join("mine.ntbackup").exists());
        for name in [weeks[1].as_str(), "before-update-2026-01-05-100000-000-v3-1.ntbackup"] {
            delete_saved(&data, name).unwrap();
        }
        assert_eq!(names(), [&weeks[0], &weeks[2], &weeks[3]].map(String::as_str));
    }

    #[test]
    fn makes_a_backup_before_a_change_of_many_logs() {
        let data = folder();
        let backups = data.join(UPDATE_FOLDER);
        let mut store = Store::in_memory().unwrap();
        store.set_sync_info(&[("token", Some("secret-token"))]).unwrap();
        let stem = Stem::in_memory();
        let made = |logs| before_change(&store, &stem, &data, logs);
        assert!(made(MANY_LOGS).unwrap().is_none(), "a small change makes none");

        fs::create_dir_all(&backups).unwrap();
        for year in 2001..=2007 {
            fs::write(backups.join(format!("{CHANGE_PREFIX}{year}-01-01-100000-000{EXTENSION}")), b"x").unwrap();
        }
        fs::write(backups.join("weekly-2001-01-01.ntbackup"), b"x").unwrap();
        fs::write(backups.join("before-update-2001-01-01-100000-000-v3-1.ntbackup"), b"x").unwrap();
        let path = made(MANY_LOGS + 1).unwrap().unwrap();
        assert!(!fs::read(&path).unwrap().windows(12).any(|part| part == b"secret-token"), "the token stays out");
        check(&path).unwrap();
        let list = list(&data);
        let of = |kind: &str| list.as_array().unwrap().iter().filter(|backup| backup["kind"] == kind).count();
        assert_eq!((of("change"), of("weekly"), of("update")), (CHANGE_BACKUPS, 1, 1), "the kinds do not remove each other");
        assert_eq!(list[0]["name"], path.file_name().unwrap().to_str().unwrap(), "the newest is first");
        assert_eq!(list[1]["at"], "2007-01-01T10:00:00.000Z");

        fs::remove_dir_all(&backups).unwrap();
        fs::write(&backups, b"").unwrap();
        assert_eq!(made(MANY_LOGS + 1).unwrap_err().code, "backup.beforeChange");
    }

    #[test]
    fn refuses_other_files() {
        let to = folder();
        let mut store = Store::in_memory().unwrap();
        assert_eq!(restore(&mut store, &Stem::in_memory(), b"not a database", &to, &to).unwrap_err().code, "backup.invalidFile");
        let plain = TempFile::new();
        Connection::open(&plain.0).unwrap().execute_batch("CREATE TABLE logs (id TEXT)").unwrap();
        let bytes = fs::read(&plain.0).unwrap();
        assert_eq!(restore(&mut store, &Stem::in_memory(), &bytes, &to, &to).unwrap_err().code, "backup.invalidFile");
    }
}
