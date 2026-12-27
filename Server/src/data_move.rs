//! Moves the data to another folder. The databases are open while the app runs, so the settings page only
//! writes a note, and the next start copies the data before anything opens it. `DATA_PATH` names the new
//! folder only after the whole copy is there. The old data stays in the old folder, in a folder of its own.
use std::path::{Path, PathBuf};
use std::{fs, io};

use chrono::Local;
use rusqlite::Connection;

use crate::backup::{version_of, BEFORE_RESTORE, STEM_BEFORE_RESTORE};
use crate::error::{ApiError, Result};
use crate::paths;
use crate::settings_file::{SettingsFile, DATA_PATH};

/// A folder with this file has data.
const DATABASE: &str = "nihongotracker.db";
/// The database with the logs comes last, so a folder that has it has all data.
const FILES: [&str; 4] = [STEM_BEFORE_RESTORE, BEFORE_RESTORE, "stem.db", DATABASE];
const FOLDERS: [&str; 5] = ["uploads", "backups", "cache", crate::game_saves::FOLDER, crate::game_pictures::FOLDER];
/// The folder of the app in a folder with other files.
const OWN_FOLDER: &str = "NihongoTracker";
/// The note with the new folder, beside `settings.txt`.
const NOTE: &str = "move-data.txt";
/// A copy that is not complete yet.
const PART: &str = "nihongotracker-moving";

/// What the choice of a folder means.
#[derive(Debug, PartialEq)]
pub enum Choice {
    /// The next start copies the data to this folder.
    Move(PathBuf),
    /// This folder has data of its own. The app can use it, and the data of now then stays where it is.
    HasData(PathBuf),
}

fn has_entry(folder: &Path) -> bool {
    FILES.iter().chain(&FOLDERS).any(|name| folder.join(name).exists())
}

fn is_same(a: &Path, b: &Path) -> bool {
    a == b || a.canonicalize().is_ok_and(|a| b.canonicalize().is_ok_and(|b| a == b))
}

/// Checks a folder that the owner chose. A folder with other files gets a folder for the app.
pub fn choose(current: &Path, default: &Path, text: &str) -> Result<Choice> {
    let fail = |code, message: &str| Err(ApiError::new(code, 400, message));
    let chosen = PathBuf::from(text.trim());
    let is_default = is_same(&chosen, default);
    if !chosen.is_absolute() || !(chosen.is_dir() || is_default) {
        return fail("dataFolder.notFound", "This folder does not exist");
    }
    if is_same(&chosen, current) {
        return fail("dataFolder.same", "The data is already in this folder");
    }
    if chosen.join(DATABASE).exists() {
        return Ok(Choice::HasData(chosen));
    }
    let is_empty = fs::read_dir(&chosen).is_ok_and(|mut entries| entries.next().is_none());
    let folder = if is_default || is_empty || chosen.join(PART).exists() { chosen } else { chosen.join(OWN_FOLDER) };
    if is_same(&folder, current) {
        return fail("dataFolder.same", "The data is already in this folder");
    }
    if folder.join(DATABASE).exists() {
        return Ok(Choice::HasData(folder));
    }
    let real = folder.parent().and_then(|parent| parent.canonicalize().ok());
    if !is_default && real.zip(current.canonicalize().ok()).is_some_and(|(real, current)| real.starts_with(current)) {
        return fail("dataFolder.inside", "Choose a folder outside the data folder");
    }
    if has_entry(&folder) && !folder.join(PART).exists() {
        return fail("dataFolder.notEmpty", "This folder has a folder or a file with a name that the app needs");
    }
    // A folder that the app cannot write to must fail now, not at the next start.
    let test = folder.join("nihongotracker-test");
    let written = fs::create_dir_all(&folder).and_then(|()| fs::write(&test, "")).and_then(|()| fs::remove_file(&test));
    written.map_err(|error| {
        let message = format!("The app cannot write to {}: {error}", folder.display());
        ApiError::new("dataFolder.notWritable", 400, message)
    })?;
    Ok(Choice::Move(folder))
}

/// Writes the note for the next start.
pub fn plan(file: &SettingsFile, folder: &Path) -> Result<()> {
    cancel(file)?;
    fs::create_dir_all(file.folder()).map_err(failed)?;
    fs::write(file.folder().join(NOTE), folder.to_string_lossy().as_bytes()).map_err(failed)
}

/// Uses the data of another folder from the next start on, without a copy.
pub fn switch(file: &SettingsFile, folder: &Path) -> Result<()> {
    cancel(file)?;
    save_folder(file, folder)
}

/// Keeps the folder of now for the next start.
pub fn stay(file: &SettingsFile, current: &Path) -> Result<()> {
    cancel(file)?;
    save_folder(file, current)
}

fn cancel(file: &SettingsFile) -> Result<()> {
    *file.move_problem.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = None;
    match fs::remove_file(file.folder().join(NOTE)) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(failed(error)),
        _ => Ok(()),
    }
}

fn save_folder(file: &SettingsFile, folder: &Path) -> Result<()> {
    let path = Some(folder).filter(|folder| !is_same(folder, &paths::default_folder()));
    file.write_all(&[(DATA_PATH, path.map(|folder| folder.to_string_lossy().into_owned()))])
}

fn failed(error: io::Error) -> ApiError {
    ApiError::new("dataFolder.failed", 500, format!("The choice was not saved: {error}"))
}

/// The folder of the note, and with it the folder that the next start uses after a copy.
pub fn planned(file: &SettingsFile) -> Option<PathBuf> {
    let text = fs::read_to_string(file.folder().join(NOTE)).ok()?;
    Some(PathBuf::from(text.trim())).filter(|folder| folder.is_absolute())
}

/// Does the move of the note, and returns the folder with the data. Call it before the databases open.
/// When it fails, the app uses the old folder, and the next start tries again.
pub fn run(file: &SettingsFile, current: PathBuf) -> PathBuf {
    // The last start could not remove it.
    let _ = fs::remove_dir_all(current.join(PART));
    let Some(target) = planned(file).filter(|_| !file.is_fixed(DATA_PATH)) else { return current };
    let clean = |target: &Path| {
        let _ = fs::remove_dir_all(target.join(PART));
        cancel(file)
    };
    // The app stopped after the last step of a move.
    if is_same(&target, &current) {
        if let Err(error) = clean(&target) {
            crate::problems::report(format!("Could not remove the note about the data folder: {error}"));
        }
        return current;
    }
    let moved = copy_all(&current, &target).map_err(|error| error.to_string());
    let moved = moved.and_then(|()| save_folder(file, &target).map_err(|error| error.to_string()));
    if let Err(problem) = moved {
        crate::problems::report(format!("The data did not move to {}: {problem}", target.display()));
        if !has_entry(&target) {
            let _ = fs::remove_dir_all(target.join(PART));
        }
        *file.move_problem.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(problem);
        return current;
    }
    paths::use_folder(target.clone());
    let done = clean(&target).map_err(|error| error.to_string());
    if let Err(problem) = done.and_then(|()| put_away(&current).map_err(|error| error.to_string())) {
        crate::problems::report(format!("The old data stays in {}: {problem}", current.display()));
    }
    target
}

type Outcome = std::result::Result<(), Box<dyn std::error::Error>>;

fn copy_all(from: &Path, to: &Path) -> Outcome {
    let part = to.join(PART);
    if part.exists() {
        // An earlier copy stopped. A move deletes no database, also not one that is only a copy.
        fs::remove_dir_all(&part)?;
        if has_entry(to) {
            put_away(to)?;
        }
    } else if has_entry(to) {
        return Err("the new folder has other data now".into());
    }
    fs::create_dir_all(&part)?;
    for name in FOLDERS.iter().filter(|name| from.join(name).is_dir()) {
        copy_folder(&from.join(name), &part.join(name))?;
    }
    for name in FILES.iter().filter(|name| from.join(name).is_file()) {
        copy_database(&from.join(name), &part.join(name))?;
    }
    for name in FOLDERS.iter().chain(&FILES).filter(|name| part.join(name).exists()) {
        fs::rename(part.join(name), to.join(name))?;
    }
    Ok(())
}

fn copy_folder(from: &Path, to: &Path) -> io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let (path, copy) = (entry.path(), to.join(entry.file_name()));
        if entry.file_type()?.is_dir() {
            copy_folder(&path, &copy)?;
        } else if fs::copy(&path, &copy)? != entry.metadata()?.len() {
            return Err(io::Error::other(format!("{} has another size than its copy", path.display())));
        }
    }
    Ok(())
}

/// SQLite makes the copy, so it also has the changes that are still in the database log after a crash.
fn copy_database(from: &Path, to: &Path) -> Outcome {
    let version = version_of(from)?;
    Connection::open(from)?.execute("VACUUM INTO ?1", [to.to_string_lossy()])?;
    let answer: String = Connection::open(to)?.query_row("PRAGMA quick_check", [], |row| row.get(0))?;
    if answer != "ok" || version_of(to)? != version {
        return Err(format!("the copy of {} is not good: {answer}", from.display()).into());
    }
    // Windows flushes only a file that is open for writing.
    fs::OpenOptions::new().write(true).open(to)?.sync_all()?;
    Ok(())
}

/// Puts the old data in a folder of its own, so the app never opens it by accident and the data can move back.
fn put_away(old: &Path) -> io::Result<()> {
    let away = old.join(format!("moved-data-{}", Local::now().format("%Y-%m-%d-%H%M%S")));
    fs::create_dir_all(&away)?;
    let logs = FILES.iter().flat_map(|name| [format!("{name}-wal"), format!("{name}-shm")]);
    let names = FILES.iter().rev().chain(&FOLDERS).map(|name| name.to_string()).chain(logs);
    for name in names.filter(|name| old.join(name).exists()) {
        fs::rename(old.join(&name), away.join(&name))?;
    }
    Ok(())
}
