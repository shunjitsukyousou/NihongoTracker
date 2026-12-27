//! Copies of the saves of linked games, in `game-saves/<program>/<time>/` of the data folder.
//! A copy comes after the game closed, because a copy during a save can be broken. Nothing here deletes a
//! file of the game. A restore only writes the files of a copy.
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::{Path, PathBuf};
use std::time::SystemTime;
use std::{fs, io};

use chrono::{DateTime, NaiveDateTime, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::foreground::Focus;
use crate::game_folders::is_inside;
use crate::log::date_text;
use crate::programs;
use crate::store::{Kind, Store};
use crate::title_match::normalize;

pub const FOLDER: &str = "game-saves";
/// The newest copies of a game that stay.
const COPIES: usize = 10;
pub const TIME: &str = "%Y-%m-%d-%H%M%S-%3f";
/// A folder of saves is small. More than this means that the owner chose a folder of something else.
const MAX_BYTES: u64 = 500 * 1024 * 1024;
const MAX_FILES: usize = 5000;
/// A copy that is not complete yet.
const PART: &str = "copying";
/// The source of a copy, beside its files.
const SOURCE: &str = "folder.txt";
const FILES: &str = "files";

/// The files of a folder by their path in it, with the size and the time of the last change.
type Files = BTreeMap<PathBuf, (u64, Option<SystemTime>)>;

fn failed(error: io::Error) -> ApiError {
    ApiError::new("saves.failed", 500, format!("The saves were not copied: {error}")).params(json!({ "error": error.to_string() }))
}

fn files(folder: &Path) -> Result<Files> {
    let mut found = Files::new();
    let mut bytes = 0;
    let mut open = vec![folder.to_path_buf()];
    while let Some(current) = open.pop() {
        for entry in fs::read_dir(&current).map_err(failed)? {
            let entry = entry.map_err(failed)?;
            let data = entry.metadata().map_err(failed)?;
            if data.is_dir() {
                open.push(entry.path());
            } else if data.is_file() {
                bytes += data.len();
                let path = entry.path().strip_prefix(folder).unwrap_or(&entry.path()).to_path_buf();
                found.insert(path, (data.len(), data.modified().ok()));
            }
            if bytes > MAX_BYTES || found.len() + open.len() > MAX_FILES {
                let message = "The folder has more than 500 MB or 5000 files. Choose the folder that has only the saves.";
                return Err(ApiError::new("saves.tooLarge", 400, message));
            }
        }
    }
    Ok(found)
}

fn is_same(a: &Path, a_files: &Files, b: &Path) -> bool {
    let Ok(b_files) = files(b) else { return false };
    a_files.len() == b_files.len()
        && a_files.iter().zip(&b_files).all(|((a_path, a_data), (b_path, b_data))| {
            // Some games write their files again at each start, so another time alone is no change.
            let has_same_bytes = || fs::read(a.join(a_path)).ok().is_some_and(|bytes| fs::read(b.join(b_path)).ok() == Some(bytes));
            a_path == b_path && a_data.0 == b_data.0 && (a_data.1 == b_data.1 || has_same_bytes())
        })
}

fn copy_files(from: &Path, files: &Files, to: &Path) -> io::Result<()> {
    files.keys().try_for_each(|path| {
        let target = to.join(path);
        fs::create_dir_all(target.parent().unwrap_or(to))?;
        fs::copy(from.join(path), target).map(drop)
    })
}

/// The folder of a program or a title. Its ID has a colon, which a folder cannot have.
pub fn folder_name(id: &str) -> String {
    id.chars().map(|c| if c.is_ascii_alphanumeric() || "-_".contains(c) { c } else { '-' }).collect()
}

fn copies_of(data: &Path, program: &str) -> PathBuf {
    data.join(FOLDER).join(folder_name(program))
}

pub fn moment(name: &str) -> Option<DateTime<Utc>> {
    NaiveDateTime::parse_from_str(name, TIME).ok().map(|time| time.and_utc())
}

/// The names of the complete copies, oldest first.
fn names(folder: &Path) -> BTreeSet<String> {
    let entries = fs::read_dir(folder).into_iter().flatten().flatten();
    entries.filter_map(|entry| entry.file_name().into_string().ok()).filter(|name| moment(name).is_some()).collect()
}

/// Copies the saves when they changed since the newest copy. Gives the name of the new copy.
pub fn copy(data: &Path, program: &str, folder: &str, now: DateTime<Utc>) -> Result<Option<String>> {
    let source = Path::new(folder);
    let (own, chosen) = (data.display().to_string(), folder.trim_end_matches(['\\', '/']));
    if own.eq_ignore_ascii_case(chosen) || is_inside(&own, folder) || is_inside(folder, &own) {
        return Err(ApiError::new("saves.ownFolder", 400, "Choose a folder without the data of this app"));
    }
    // A game that is not installed now has no saves to copy.
    if !source.is_dir() {
        return Ok(None);
    }
    let found = files(source)?;
    let copies = copies_of(data, program);
    let old = names(&copies);
    if found.is_empty() || old.last().is_some_and(|newest| is_same(source, &found, &copies.join(newest).join(FILES))) {
        return Ok(None);
    }
    let part = copies.join(PART);
    if part.exists() {
        fs::remove_dir_all(&part).map_err(failed)?;
    }
    fs::create_dir_all(part.join(FILES)).map_err(failed)?;
    copy_files(source, &found, &part.join(FILES)).map_err(failed)?;
    fs::write(part.join(SOURCE), folder).map_err(failed)?;
    if files(source)? != found {
        return Err(ApiError::new("saves.changing", 409, "The game changed its saves during the copy. Try again."));
    }
    // Two copies can come in one millisecond, and each one needs a name of its own.
    let mut time = now;
    while old.contains(&time.format(TIME).to_string()) {
        time += chrono::Duration::milliseconds(1);
    }
    let name = time.format(TIME).to_string();
    fs::rename(&part, copies.join(&name)).map_err(failed)?;
    for old in old.iter().rev().skip(COPIES - 1) {
        fs::remove_dir_all(copies.join(old)).map_err(failed)?;
    }
    Ok(Some(name))
}

/// The copies of a program, newest first.
pub fn list(data: &Path, program: &str) -> Vec<Value> {
    let copies = copies_of(data, program);
    let view = |name: &String| {
        let found = files(&copies.join(name).join(FILES)).unwrap_or_default();
        json!({
            "name": name,
            "at": moment(name).map(|time| date_text(&time)),
            "files": found.len(),
            "bytes": found.values().map(|(size, _)| size).sum::<u64>(),
            "folder": fs::read_to_string(copies.join(name).join(SOURCE)).ok(),
        })
    };
    names(&copies).iter().rev().map(view).collect()
}

/// Writes the files of a copy into the folder of the saves. The saves of now get a copy first. Files that
/// the copy does not have stay in the folder.
pub fn restore(data: &Path, program: &str, name: &str, folder: &str, now: DateTime<Utc>) -> Result<()> {
    let copies = copies_of(data, program);
    if !names(&copies).contains(name) {
        return Err(ApiError::new("saves.notFound", 404, "This copy is not there"));
    }
    let from = copies.join(name).join(FILES);
    // The copy of now can push out the oldest one, so this one waits under another name.
    let kept = copies.join("restoring");
    if kept.exists() {
        fs::remove_dir_all(&kept).map_err(failed)?;
    }
    let found = files(&from)?;
    copy_files(&from, &found, &kept).map_err(failed)?;
    let restored = copy(data, program, folder, now)
        .and_then(|_| copy_files(&kept, &found, Path::new(folder)).map_err(not_restored));
    let cleaned = fs::remove_dir_all(&kept).map_err(failed);
    restored.and(cleaned)
}

fn not_restored(error: io::Error) -> ApiError {
    let error = error.to_string();
    let message = format!("Not all files came back: {error}. The saves of before are in the newest copy.");
    ApiError::new("saves.notRestored", 500, message).params(json!({ "error": error }))
}

/// Puts the copies that the other drive does not have there, and removes the ones that this computer
/// removed. A program without copies here changes nothing there.
pub fn copy_to_drive(data: &Path, drive: &Path) -> io::Result<()> {
    let own = data.join(FOLDER);
    for program in fs::read_dir(&own).into_iter().flatten().flatten().filter(|entry| entry.path().is_dir()) {
        let there = drive.join(FOLDER).join(program.file_name());
        let (here, old) = (names(&program.path()), names(&there));
        for name in here.difference(&old) {
            let part = there.join(PART);
            if part.exists() {
                fs::remove_dir_all(&part)?;
            }
            fs::create_dir_all(&part)?;
            let from = program.path().join(name);
            let found = files(&from).map_err(|error| io::Error::other(error.message))?;
            copy_files(&from, &found, &part)?;
            fs::rename(&part, there.join(name))?;
        }
        if !here.is_empty() {
            old.difference(&here).try_for_each(|name| fs::remove_dir_all(there.join(name)))?;
        }
    }
    Ok(())
}

/// Folders that can have the saves of a game: the ones with a known name beside the program, and the ones
/// with the name of the game where games keep their saves.
pub fn suggest(path: &str, title: &str) -> Vec<String> {
    const NAMES: [&str; 8] = ["save", "saves", "savedata", "save data", "savegame", "userdata", "セーブ", "セーブデータ"];
    let mut found = Vec::new();
    let folders = |folder: &Path| -> Vec<PathBuf> {
        let entries = fs::read_dir(folder).into_iter().flatten().flatten().take(MAX_FILES);
        entries.map(|entry| entry.path()).filter(|path| path.is_dir()).collect()
    };
    let name_of = |path: &Path| path.file_name().unwrap_or_default().to_string_lossy().to_string();
    let program = Some(Path::new(path)).filter(|path| path.is_absolute() && path.is_file());
    let mut games = BTreeSet::from([normalize(title)]);
    if let Some(program) = program {
        let folder = program.parent().unwrap_or(program);
        found.extend(folders(folder).into_iter().filter(|path| NAMES.contains(&name_of(path).to_lowercase().as_str())));
        games.insert(normalize(&name_of(folder)));
        games.insert(normalize(&program.file_stem().unwrap_or_default().to_string_lossy()));
    }
    // A short name or a name such as "game" would find a folder of another program.
    games.retain(|name| name.chars().count() > 2 && !["game", "launcher", "start", "bin"].contains(&name.as_str()));
    let home = |variable: &str, rest: &str| std::env::var_os(variable).map(|folder| PathBuf::from(folder).join(rest));
    let roots = [
        home("APPDATA", ""), home("LOCALAPPDATA", ""), home("USERPROFILE", "AppData\\LocalLow"),
        home("USERPROFILE", "Documents"), home("OneDrive", "Documents"), home("USERPROFILE", "Saved Games"),
    ];
    for folder in roots.iter().flatten().flat_map(|root| folders(root)) {
        // Many brands have a folder of their own with one for each game.
        let inner = folders(&folder).into_iter().filter(|inner| games.contains(&normalize(&name_of(inner))));
        found.extend(inner);
        if games.contains(&normalize(&name_of(&folder))) {
            found.push(folder);
        }
    }
    found.truncate(6);
    found.into_iter().map(|path| path.display().to_string()).collect()
}

/// A program whose saves need a look after it closed.
#[derive(Clone)]
struct Watched {
    process: String,
    /// Empty when only the file name is known.
    path: String,
}

/// The games that ran, and the problems of the last copies.
#[derive(Default)]
pub struct Watch {
    watched: HashMap<String, Watched>,
    problems: HashMap<String, ApiError>,
}

impl Watch {
    /// Looks at all games once. The app was perhaps closed when a game ended.
    pub fn add_all(&mut self, store: &Store) {
        for program in store.documents(Kind::Program).filter(|program| program["savesFolder"].is_string()) {
            let focus = programs::tracked_file(program);
            self.watched.insert(key_of(program), Watched { process: focus.process, path: focus.path });
        }
    }

    /// Remembers the game that has the focus.
    pub fn see(&mut self, store: &Store, focus: &Focus) {
        let Some(program) = programs::program_of(store, focus).filter(|program| program["savesFolder"].is_string()) else {
            return;
        };
        self.watched.insert(key_of(program), Watched { process: focus.process.clone(), path: focus.path.clone() });
    }

    /// Takes the games that do not run anymore.
    pub fn take_closed(&mut self, is_running: impl Fn(&str, &str) -> bool) -> Vec<String> {
        let closed: Vec<String> = self
            .watched
            .iter()
            .filter(|(_, game)| game.process.is_empty() || !is_running(&game.process, &game.path))
            .map(|(key, _)| key.clone())
            .collect();
        closed.iter().for_each(|key| drop(self.watched.remove(key)));
        closed
    }

    /// Looks at a game again after a copy that came too early.
    pub fn again(&mut self, program: &Value) {
        let focus = programs::tracked_file(program);
        self.watched.insert(key_of(program), Watched { process: focus.process, path: focus.path });
    }

    pub fn note(&mut self, program: &str, error: Option<ApiError>) {
        match error {
            Some(error) => self.problems.insert(program.into(), error),
            None => self.problems.remove(program),
        };
    }

    pub fn problem(&self, program: &str) -> Option<&ApiError> {
        self.problems.get(program)
    }

    pub fn has_problems(&self) -> bool {
        !self.problems.is_empty()
    }
}

fn key_of(program: &Value) -> String {
    program["_id"].as_str().unwrap_or_default().to_string()
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::time::Duration;

    use super::*;

    fn at(second: i64) -> DateTime<Utc> {
        DateTime::from_timestamp(1_800_000_000 + second, 0).unwrap()
    }

    /// Writes a file with a time of its own. Two writes in one tick of the clock can share their time.
    fn save(path: impl AsRef<Path>, text: impl AsRef<[u8]>) {
        static WRITES: AtomicU64 = AtomicU64::new(1_800_000_000);
        let time = SystemTime::UNIX_EPOCH + Duration::from_secs(WRITES.fetch_add(1, Ordering::Relaxed));
        fs::write(&path, text).unwrap();
        fs::File::options().write(true).open(path).unwrap().set_modified(time).unwrap();
    }

    struct Folders(PathBuf);

    impl Folders {
        fn new() -> (Self, PathBuf, PathBuf) {
            let root = std::env::temp_dir().join(format!("nihongotracker-saves-{}", crate::log::new_id()));
            let (data, saves) = (root.join("data"), root.join("game").join("save"));
            fs::create_dir_all(&data).unwrap();
            fs::create_dir_all(saves.join("slots")).unwrap();
            save(saves.join("slots").join("1.sav"), "first");
            (Self(root), data, saves)
        }
    }

    impl Drop for Folders {
        fn drop(&mut self) {
            drop(fs::remove_dir_all(&self.0));
        }
    }

    #[test]
    fn copies_only_a_change_and_keeps_the_newest() {
        let (_root, data, saves) = Folders::new();
        let folder = saves.display().to_string();
        let copy = |second| copy(&data, "vn:v1", &folder, at(second)).unwrap();
        assert!(copy(0).is_some());
        assert!(copy(1).is_none());
        save(saves.join("slots").join("1.sav"), "first");
        assert!(copy(2).is_none(), "the same bytes with a new time are no change");
        for second in 3..18 {
            save(saves.join("slots").join("1.sav"), format!("save {second}"));
            assert!(copy(second).is_some());
        }
        let list = list(&data, "vn:v1");
        assert_eq!((list.len(), &list[0]["files"], &list[0]["bytes"]), (COPIES, &json!(1), &json!(7)));
        assert_eq!(list[0]["folder"], json!(folder));

        save(saves.join("slots").join("1.sav"), "same moment");
        assert!(copy(17).is_some_and(|name| name != list[0]["name"]), "two copies of one moment stay apart");

        fs::remove_file(saves.join("slots").join("1.sav")).unwrap();
        assert!(copy(20).is_none(), "an empty folder does not push out the good copies");
        fs::remove_dir_all(&saves).unwrap();
        assert!(copy(21).is_none());
    }

    #[test]
    fn restores_the_oldest_copy_and_deletes_nothing() {
        let (_root, data, saves) = Folders::new();
        let folder = saves.display().to_string();
        let slot = saves.join("slots").join("1.sav");
        for second in 0..COPIES as i64 {
            save(&slot, format!("save {second}"));
            copy(&data, "vn:v1", &folder, at(second)).unwrap();
        }
        save(&slot, "now");
        save(saves.join("slots").join("2.sav"), "other");
        let oldest = names(&copies_of(&data, "vn:v1")).first().unwrap().clone();
        restore(&data, "vn:v1", &oldest, &folder, at(100)).unwrap();
        assert_eq!(fs::read_to_string(&slot).unwrap(), "save 0");
        assert_eq!(fs::read_to_string(saves.join("slots").join("2.sav")).unwrap(), "other");
        let newest = names(&copies_of(&data, "vn:v1")).last().unwrap().clone();
        assert_eq!(fs::read_to_string(copies_of(&data, "vn:v1").join(newest).join(FILES).join("slots").join("1.sav")).unwrap(), "now");
        assert_eq!(restore(&data, "vn:v1", "..", &folder, at(101)).unwrap_err().code, "saves.notFound");
    }

    #[test]
    fn refuses_the_data_of_the_app() {
        let (root, data, _) = Folders::new();
        for folder in [&root.0, &data, &data.join("uploads")] {
            assert_eq!(copy(&data, "vn:v1", &folder.display().to_string(), at(0)).unwrap_err().code, "saves.ownFolder");
        }
    }

    #[test]
    fn copies_to_another_drive_and_follows_the_removals() {
        let (root, data, saves) = Folders::new();
        let drive = root.0.join("drive");
        let folder = saves.display().to_string();
        for second in 0..12 {
            save(saves.join("a.sav"), format!("save {second}"));
            copy(&data, "vn:v1", &folder, at(second)).unwrap();
            copy_to_drive(&data, &drive).unwrap();
        }
        let there = copies_of(&drive, "vn:v1");
        assert_eq!(names(&there), names(&copies_of(&data, "vn:v1")));
        fs::remove_dir_all(data.join(FOLDER)).unwrap();
        copy_to_drive(&data, &drive).unwrap();
        assert_eq!(names(&there).len(), COPIES, "lost data here does not delete the copies there");
    }

    #[test]
    fn suggests_the_folder_beside_the_program() {
        let (root, _, saves) = Folders::new();
        let program = root.0.join("game").join("game.exe");
        fs::write(&program, "").unwrap();
        assert_eq!(suggest(&program.display().to_string(), "")[0], saves.display().to_string());
        assert!(suggest("steam://rungameid/1", "").is_empty());
    }

    #[test]
    fn takes_a_game_only_after_it_closed() {
        let mut watch = Watch::default();
        watch.watched.insert("vn:v1".into(), Watched { process: "game.exe".into(), path: "C:\\A\\game.exe".into() });
        assert!(watch.take_closed(|name, path| name == "game.exe" && path == "C:\\A\\game.exe").is_empty());
        assert_eq!(watch.take_closed(|_, _| false), ["vn:v1"]);
        assert!(watch.take_closed(|_, _| false).is_empty());
    }
}
