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
/// Saves are small. More than this means that the owner chose something else.
const MAX_BYTES: u64 = 500 * 1024 * 1024;
const MAX_FILES: usize = 5000;
/// A copy that is not complete yet.
const PART: &str = "copying";
/// The source of a copy, beside its files.
const SOURCE: &str = "folder.txt";
const FILES: &str = "files";
/// The files that the owner chose one by one, in `chosen/<number>/`. Two folders can have files of one name.
const CHOSEN: &str = "chosen";
/// The sources of the chosen files. The place in this list is the number of the folder in `chosen/`.
const CHOSEN_SOURCES: &str = "chosen.json";

/// Where a game keeps its saves: a folder, single files, or both.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Places {
    pub folder: Option<String>,
    pub files: Vec<String>,
}

impl Places {
    /// Gives `None` for a program without a place of its saves.
    pub fn of(program: &Value) -> Option<Self> {
        let files = program["savesFiles"].as_array().into_iter().flatten().filter_map(Value::as_str).map(String::from).collect();
        let places = Self { folder: program["savesFolder"].as_str().map(String::from), files };
        (places != Self::default()).then_some(places)
    }
}

#[derive(Clone, Debug, PartialEq)]
struct File {
    at: PathBuf,
    size: u64,
    changed: Option<SystemTime>,
}

/// Files by their path in a folder or in a copy.
type Files = BTreeMap<PathBuf, File>;

fn failed(error: io::Error) -> ApiError {
    ApiError::new("saves.failed", 500, format!("The saves were not copied: {error}")).params(json!({ "error": error.to_string() }))
}

fn check_size(files: &Files, more: usize) -> Result<()> {
    if files.values().map(|file| file.size).sum::<u64>() > MAX_BYTES || files.len() + more > MAX_FILES {
        let message = "The saves have more than 500 MB or 5000 files. Choose only the saves.";
        return Err(ApiError::new("saves.tooLarge", 400, message));
    }
    Ok(())
}

fn files(folder: &Path) -> Result<Files> {
    let mut found = Files::new();
    let mut open = vec![folder.to_path_buf()];
    while let Some(current) = open.pop() {
        for entry in fs::read_dir(&current).map_err(failed)? {
            let entry = entry.map_err(failed)?;
            let data = entry.metadata().map_err(failed)?;
            let at = entry.path();
            if data.is_dir() {
                open.push(at);
            } else if data.is_file() {
                let path = at.strip_prefix(folder).unwrap_or(&at).to_path_buf();
                found.insert(path, File { at, size: data.len(), changed: data.modified().ok() });
            }
        }
        check_size(&found, open.len())?;
    }
    Ok(found)
}

fn below(part: &str, files: Files) -> impl Iterator<Item = (PathBuf, File)> + use<'_> {
    files.into_iter().map(move |(path, file)| (Path::new(part).join(path), file))
}

/// The saves of now, by the path that they get in a copy. A place that is not there has none, because the
/// game is perhaps not installed now.
fn saves_of(places: &Places) -> Result<Files> {
    let mut found = Files::new();
    if let Some(folder) = places.folder.as_deref().map(Path::new).filter(|folder| folder.is_dir()) {
        found.extend(below(FILES, files(folder)?));
    }
    for (number, file) in places.files.iter().enumerate() {
        let at = PathBuf::from(file);
        let data = match fs::metadata(&at) {
            Ok(data) if data.is_file() => data,
            Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(failed(error)),
            _ => continue,
        };
        let path = Path::new(CHOSEN).join(number.to_string()).join(at.file_name().unwrap_or_default());
        found.insert(path, File { at, size: data.len(), changed: data.modified().ok() });
    }
    check_size(&found, 0)?;
    Ok(found)
}

/// The saves in a complete copy.
fn files_of_copy(copy: &Path) -> Result<Files> {
    let mut found = Files::new();
    for part in [FILES, CHOSEN] {
        if copy.join(part).is_dir() {
            found.extend(below(part, files(&copy.join(part))?));
        }
    }
    Ok(found)
}

fn chosen_sources(copy: &Path) -> Vec<String> {
    fs::read(copy.join(CHOSEN_SOURCES)).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default()
}

fn is_same(a: &Files, b: &Files) -> bool {
    a.len() == b.len()
        && a.iter().zip(b).all(|((a_path, a), (b_path, b))| {
            // Some games write their files again at each start, so another time alone is no change.
            let has_same_bytes = || fs::read(&a.at).ok().is_some_and(|bytes| fs::read(&b.at).ok() == Some(bytes));
            a_path == b_path && a.size == b.size && (a.changed == b.changed || has_same_bytes())
        })
}

fn copy_file(from: &Path, to: &Path) -> io::Result<()> {
    to.parent().map_or(Ok(()), fs::create_dir_all)?;
    fs::copy(from, to).map(drop)
}

fn copy_files(files: &Files, to: &Path) -> io::Result<()> {
    files.iter().try_for_each(|(path, file)| copy_file(&file.at, &to.join(path)))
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
pub fn copy(data: &Path, program: &str, places: &Places, now: DateTime<Utc>) -> Result<Option<String>> {
    let own = data.display().to_string();
    let holds_own = |folder: &String| {
        own.eq_ignore_ascii_case(folder.trim_end_matches(['\\', '/'])) || is_inside(&own, folder) || is_inside(folder, &own)
    };
    if places.folder.as_ref().is_some_and(holds_own) || places.files.iter().any(|file| is_inside(file, &own)) {
        return Err(ApiError::new("saves.ownFolder", 400, "Choose saves without the data of this app"));
    }
    let found = saves_of(places)?;
    let copies = copies_of(data, program);
    let old = names(&copies);
    let is_old = |newest: &String| files_of_copy(&copies.join(newest)).is_ok_and(|newest| is_same(&found, &newest));
    if found.is_empty() || old.last().is_some_and(is_old) {
        return Ok(None);
    }
    let part = copies.join(PART);
    if part.exists() {
        fs::remove_dir_all(&part).map_err(failed)?;
    }
    fs::create_dir_all(&part).map_err(failed)?;
    copy_files(&found, &part).map_err(failed)?;
    if let Some(folder) = &places.folder {
        fs::write(part.join(SOURCE), folder).map_err(failed)?;
    }
    if !places.files.is_empty() {
        fs::write(part.join(CHOSEN_SOURCES), json!(places.files).to_string()).map_err(failed)?;
    }
    if saves_of(places)? != found {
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
        let copy = copies.join(name);
        let found = files_of_copy(&copy).unwrap_or_default();
        json!({
            "name": name,
            "at": moment(name).map(|time| date_text(&time)),
            "files": found.len(),
            "bytes": found.values().map(|file| file.size).sum::<u64>(),
            "folder": fs::read_to_string(copy.join(SOURCE)).ok(),
            "chosen": chosen_sources(&copy),
        })
    };
    names(&copies).iter().rev().map(view).collect()
}

/// The place of each file of a copy in the saves of now. A game can move, so the folder is the one of now,
/// and a chosen file also goes to the one of now with its name. Without a clear place, nothing comes back.
fn targets(found: &Files, sources: &[String], places: &Places) -> Result<BTreeMap<PathBuf, PathBuf>> {
    let no_place = |path: &str| {
        let message = format!("The app does not know where {path} belongs now. Choose its place in Edit program first.");
        ApiError::new("saves.noPlace", 409, message).params(json!({ "path": path }))
    };
    let is_path = |a: &str, b: &str| a.to_lowercase() == b.to_lowercase();
    let mut targets = BTreeMap::new();
    let mut taken = BTreeSet::new();
    for path in found.keys() {
        if let Ok(inner) = path.strip_prefix(FILES) {
            let folder = places.folder.as_ref().ok_or_else(|| no_place(&inner.display().to_string()))?;
            targets.insert(path.clone(), Path::new(folder).join(inner));
            continue;
        }
        let name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
        let number = path.iter().nth(1).and_then(|number| number.to_str()?.parse::<usize>().ok());
        let source = number.and_then(|number| sources.get(number)).ok_or_else(|| no_place(&name))?;
        let same = places.files.iter().find(|file| is_path(file, source));
        let moved = || {
            let has_name = |file: &&String| Path::new(file).file_name().is_some_and(|own| is_path(&own.to_string_lossy(), &name));
            let is_free = |file: &&String| !sources.iter().any(|source| is_path(source, file));
            let mut files = places.files.iter().filter(|file| has_name(file) && is_free(file));
            files.next().filter(|_| files.next().is_none())
        };
        let target = same.or_else(moved).filter(|file| taken.insert(file.to_lowercase())).ok_or_else(|| no_place(source))?;
        targets.insert(path.clone(), target.into());
    }
    Ok(targets)
}

/// Writes the files of a copy to the places of the saves. The saves of now get a copy first. Files that
/// the copy does not have stay as they are.
pub fn restore(data: &Path, program: &str, name: &str, places: &Places, now: DateTime<Utc>) -> Result<()> {
    let copies = copies_of(data, program);
    if !names(&copies).contains(name) {
        return Err(ApiError::new("saves.notFound", 404, "This copy is not there"));
    }
    let from = copies.join(name);
    let found = files_of_copy(&from)?;
    let targets = targets(&found, &chosen_sources(&from), places)?;
    // The copy of now can push out the oldest one, so this one waits under another name.
    let kept = copies.join("restoring");
    if kept.exists() {
        fs::remove_dir_all(&kept).map_err(failed)?;
    }
    copy_files(&found, &kept).map_err(failed)?;
    let write = || targets.iter().try_for_each(|(path, target)| copy_file(&kept.join(path), target));
    let restored = copy(data, program, places, now).and_then(|_| write().map_err(not_restored));
    let cleaned = fs::remove_dir_all(&kept).map_err(failed);
    restored.and(cleaned)
}

fn not_restored(error: io::Error) -> ApiError {
    let error = error.to_string();
    let message = format!("Not all files came back: {error}. The saves of before are in the newest copy.");
    ApiError::new("saves.notRestored", 500, message).params(json!({ "error": error }))
}

/// Puts the copies that the other drive does not have there. Each program keeps the newest `COPIES` there,
/// counting the ones that this computer does not have, because its folder can be new or empty.
pub fn copy_to_drive(data: &Path, drive: &Path) -> io::Result<()> {
    let own = data.join(FOLDER);
    for program in fs::read_dir(&own).into_iter().flatten().flatten().filter(|entry| entry.path().is_dir()) {
        let there = drive.join(FOLDER).join(program.file_name());
        let (here, old) = (names(&program.path()), names(&there));
        let all: Vec<&String> = here.union(&old).collect();
        let (gone, kept) = all.split_at(all.len().saturating_sub(COPIES));
        for name in kept.iter().copied().filter(|name| !old.contains(*name)) {
            let part = there.join(PART);
            if part.exists() {
                fs::remove_dir_all(&part)?;
            }
            fs::create_dir_all(&part)?;
            let from = program.path().join(name);
            let found = files_of_copy(&from).map_err(|error| io::Error::other(error.message))?;
            copy_files(&found, &part)?;
            for source in [SOURCE, CHOSEN_SOURCES].into_iter().filter(|source| from.join(source).is_file()) {
                fs::copy(from.join(source), part.join(source))?;
            }
            fs::rename(&part, there.join(name))?;
        }
        if !here.is_empty() {
            gone.iter().filter(|name| old.contains(**name)).try_for_each(|name| fs::remove_dir_all(there.join(name)))?;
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
        for program in store.documents(Kind::Program).filter(|program| Places::of(program).is_some()) {
            let focus = programs::tracked_file(program);
            self.watched.insert(key_of(program), Watched { process: focus.process, path: focus.path });
        }
    }

    /// Remembers the game that has the focus.
    pub fn see(&mut self, store: &Store, focus: &Focus) {
        let Some(program) = programs::program_of(store, focus).filter(|program| Places::of(program).is_some()) else {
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

    fn in_folder(folder: &Path) -> Places {
        Places { folder: Some(folder.display().to_string()), files: Vec::new() }
    }

    fn files_only(files: &[&Path]) -> Places {
        Places { folder: None, files: files.iter().map(|file| file.display().to_string()).collect() }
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
        let places = in_folder(&saves);
        let copy = |second| copy(&data, "vn:v1", &places, at(second)).unwrap();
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
        let places = in_folder(&saves);
        let slot = saves.join("slots").join("1.sav");
        for second in 0..COPIES as i64 {
            save(&slot, format!("save {second}"));
            copy(&data, "vn:v1", &places, at(second)).unwrap();
        }
        save(&slot, "now");
        save(saves.join("slots").join("2.sav"), "other");
        let oldest = names(&copies_of(&data, "vn:v1")).first().unwrap().clone();
        restore(&data, "vn:v1", &oldest, &places, at(100)).unwrap();
        assert_eq!(fs::read_to_string(&slot).unwrap(), "save 0");
        assert_eq!(fs::read_to_string(saves.join("slots").join("2.sav")).unwrap(), "other");
        let newest = names(&copies_of(&data, "vn:v1")).last().unwrap().clone();
        assert_eq!(fs::read_to_string(copies_of(&data, "vn:v1").join(newest).join(FILES).join("slots").join("1.sav")).unwrap(), "now");
        assert_eq!(restore(&data, "vn:v1", "..", &places, at(101)).unwrap_err().code, "saves.notFound");
    }

    #[test]
    fn refuses_the_data_of_the_app() {
        let (root, data, _) = Folders::new();
        for folder in [&root.0, &data, &data.join("uploads")] {
            assert_eq!(copy(&data, "vn:v1", &in_folder(folder), at(0)).unwrap_err().code, "saves.ownFolder");
        }
        let file = files_only(&[&data.join("nihongotracker.db")]);
        assert_eq!(copy(&data, "vn:v1", &file, at(0)).unwrap_err().code, "saves.ownFolder");
    }

    #[test]
    fn copies_to_another_drive_and_keeps_the_newest_ones_there() {
        let (root, data, saves) = Folders::new();
        let drive = root.0.join("drive");
        let places = in_folder(&saves);
        for second in 0..12 {
            save(saves.join("a.sav"), format!("save {second}"));
            copy(&data, "vn:v1", &places, at(second)).unwrap();
            copy_to_drive(&data, &drive).unwrap();
        }
        let there = copies_of(&drive, "vn:v1");
        assert_eq!(names(&there), names(&copies_of(&data, "vn:v1")));
        fs::remove_dir_all(data.join(FOLDER)).unwrap();
        copy_to_drive(&data, &drive).unwrap();
        assert_eq!(names(&there).len(), COPIES, "lost data here does not delete the copies there");
        // The computer starts again with one copy, and the older ones on the drive stay beside it.
        let before = names(&there);
        save(saves.join("a.sav"), "after the loss");
        copy(&data, "vn:v1", &places, at(20)).unwrap();
        copy_to_drive(&data, &drive).unwrap();
        let after = names(&there);
        assert_eq!((after.len(), after.intersection(&before).count()), (COPIES, COPIES - 1));
    }

    #[test]
    fn copies_and_restores_chosen_files() {
        let (root, data, saves) = Folders::new();
        let game = root.0.join("game");
        let (one, two, other) = (game.join("save.dat"), saves.join("save.dat"), game.join("game.dat"));
        save(&one, "one");
        save(&two, "two");
        save(&other, "game");
        let places = files_only(&[&one, &two, &game.join("not-there.dat")]);
        let name = copy(&data, "vn:v1", &places, at(0)).unwrap().unwrap();
        assert!(copy(&data, "vn:v1", &places, at(1)).unwrap().is_none());
        let list = list(&data, "vn:v1");
        assert_eq!((&list[0]["files"], &list[0]["folder"], &list[0]["chosen"]), (&json!(2), &Value::Null, &json!(places.files)));

        save(&one, "one later");
        save(&two, "two later");
        save(&other, "game later");
        restore(&data, "vn:v1", &name, &places, at(2)).unwrap();
        let read = |path: &Path| fs::read_to_string(path).unwrap();
        assert_eq!((read(&one), read(&two), read(&other)), ("one".into(), "two".into(), "game later".into()));
        assert_eq!(names(&copies_of(&data, "vn:v1")).len(), 2, "the saves of before have a copy");

        let drive = root.0.join("drive");
        copy_to_drive(&data, &drive).unwrap();
        assert_eq!(chosen_sources(&copies_of(&drive, "vn:v1").join(&name)), places.files);
    }

    #[test]
    fn copies_a_folder_and_files_together() {
        let (root, data, saves) = Folders::new();
        let system = root.0.join("game").join("system.dat");
        save(&system, "system");
        let places = Places { files: files_only(&[&system]).files, ..in_folder(&saves) };
        let name = copy(&data, "vn:v1", &places, at(0)).unwrap().unwrap();
        save(&system, "later");
        save(saves.join("slots").join("1.sav"), "later");
        // Without the file, the copy cannot come back in full, so nothing changes.
        assert_eq!(restore(&data, "vn:v1", &name, &in_folder(&saves), at(1)).unwrap_err().code, "saves.noPlace");
        assert_eq!(fs::read_to_string(saves.join("slots").join("1.sav")).unwrap(), "later");
        restore(&data, "vn:v1", &name, &places, at(1)).unwrap();
        assert_eq!(fs::read_to_string(&system).unwrap(), "system");
        assert_eq!(fs::read_to_string(saves.join("slots").join("1.sav")).unwrap(), "first");
    }

    #[test]
    fn restores_a_chosen_file_of_a_game_that_moved() {
        let (root, data, saves) = Folders::new();
        let (old, new) = (root.0.join("game").join("save.dat"), root.0.join("moved").join("save.dat"));
        save(&old, "old");
        let name = copy(&data, "vn:v1", &files_only(&[&old]), at(0)).unwrap().unwrap();
        restore(&data, "vn:v1", &name, &files_only(&[&new]), at(1)).unwrap();
        assert_eq!(fs::read_to_string(&new).unwrap(), "old");

        save(saves.join("save.dat"), "second");
        let both = files_only(&[&old, &saves.join("save.dat")]);
        let name = copy(&data, "vn:v1", &both, at(2)).unwrap().unwrap();
        for places in [files_only(&[&old]), files_only(&[&new])] {
            let error = restore(&data, "vn:v1", &name, &places, at(3)).unwrap_err();
            assert_eq!(error.code, "saves.noPlace", "two files never go to one place");
        }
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
