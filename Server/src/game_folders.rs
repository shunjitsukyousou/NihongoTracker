//! Finds the games in the folder that the owner chose, so many of them can be linked on one page. It only
//! reads names and sizes. The page searches the titles and links what the owner confirms.
use std::fs;
use std::path::{Path, PathBuf};

use serde_json::{json, Value};

use crate::detection;
use crate::error::{ApiError, Result};
use crate::programs;
use crate::store::Store;
use crate::title_match::normalize;

/// The value of the sync with the folder of the games. These values stay on this computer.
const FOLDER: &str = "gamesFolder";
/// A program is at most this many folders below the folder of its game.
const MAX_DEPTH: usize = 3;
/// The most files and folders to read for one game. The programs of a game come early.
const MAX_ENTRIES: usize = 5000;
const MAX_GAMES: usize = 2000;
/// The most programs of one game to choose from.
const MAX_PROGRAMS: usize = 20;
/// Parts of the names of programs that come with a game but do not start it.
const HELPERS: [&str; 24] = [
    "setup", "install", "unins", "config", "setting", "option", "update", "patch", "crash", "vcredist", "vc_redist",
    "dxweb", "dxsetup", "directx", "dotnet", "readme", "manual", "tool", "helper", "report", "register", "設定", "環境", "インストール",
];

pub fn folder(store: &Store) -> Option<String> {
    store.sync_info(FOLDER)
}

/// Sets the folder of the games. `None` forgets it.
pub fn set_folder(store: &mut Store, folder: Option<&str>) -> Result<()> {
    if folder.is_some_and(|folder| !Path::new(folder).is_absolute() || !Path::new(folder).is_dir()) {
        return Err(ApiError::new("programs.folderNotFound", 400, "This folder does not exist"));
    }
    store.set_sync_info(&[(FOLDER, folder)])
}

struct Program {
    path: PathBuf,
    size: u64,
    depth: usize,
}

impl Program {
    fn stem(&self) -> String {
        self.path.file_stem().unwrap_or_default().to_string_lossy().to_string()
    }

    /// The best program of a game has the highest value.
    fn rank(&self, game: &str) -> (bool, bool, bool, std::cmp::Reverse<usize>, u64) {
        let stem = self.stem();
        let (name, game) = (normalize(&stem).replace(' ', ""), normalize(game).replace(' ', ""));
        // Unity keeps the data of `game.exe` in `game_Data`.
        let has_data = self.path.with_file_name(format!("{stem}_Data")).is_dir();
        let same_name = !name.is_empty() && (name == game || (name.chars().count() > 3 && game.contains(&name)));
        (!self.is_helper(), has_data, same_name, std::cmp::Reverse(self.depth), self.size)
    }

    fn is_helper(&self) -> bool {
        let name = self.stem().to_lowercase();
        HELPERS.iter().any(|helper| name.contains(helper))
    }
}

/// The folders in a folder, by name. Links to other places do not count, so nothing goes in circles.
fn folders(path: &Path) -> Vec<PathBuf> {
    let entries = fs::read_dir(path).into_iter().flatten().flatten();
    let mut found: Vec<PathBuf> =
        entries.filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir())).map(|entry| entry.path()).collect();
    found.sort();
    found
}

fn programs_in(game: &Path) -> Vec<Program> {
    let mut found = Vec::new();
    let mut left = MAX_ENTRIES;
    // The folders near the top come first, because the program of a game is usually there.
    let mut open = std::collections::VecDeque::from([(game.to_path_buf(), 0)]);
    while let Some((folder, depth)) = open.pop_front() {
        for entry in fs::read_dir(&folder).into_iter().flatten().flatten() {
            if left == 0 {
                return found;
            }
            left -= 1;
            let Ok(kind) = entry.file_type() else { continue };
            let path = entry.path();
            if kind.is_dir() && depth < MAX_DEPTH {
                open.push_back((path, depth + 1));
            } else if kind.is_file() && path.extension().is_some_and(|extension| extension.eq_ignore_ascii_case("exe")) {
                let size = entry.metadata().map_or(0, |data| data.len());
                found.push(Program { path, size, depth });
            }
        }
    }
    found
}

fn has_program(folder: &Path) -> bool {
    let mut entries = fs::read_dir(folder).into_iter().flatten().flatten().take(MAX_ENTRIES);
    entries.any(|entry| entry.path().extension().is_some_and(|extension| extension.eq_ignore_ascii_case("exe")))
}

/// The folder of a game, or the folders of the games of a brand. A brand has no program of its own and two
/// or more folders with one.
fn games_in(folder: PathBuf) -> Vec<PathBuf> {
    if has_program(&folder) {
        return vec![folder];
    }
    let inner: Vec<PathBuf> = folders(&folder).into_iter().filter(|inner| has_program(inner)).collect();
    if inner.len() > 1 { inner } else { vec![folder] }
}

/// A game on the disk with its programs, the best one first.
pub struct Game {
    folder: PathBuf,
    name: String,
    programs: Vec<Program>,
}

/// Reads the folder. It can take some seconds, so call it without the store.
pub fn scan(folder: &Path) -> Vec<Game> {
    let games = folders(folder).into_iter().flat_map(games_in).take(MAX_GAMES);
    games
        .filter_map(|folder| {
            let name = folder.file_name()?.to_string_lossy().to_string();
            let mut programs = programs_in(&folder);
            programs.sort_by_cached_key(|program| std::cmp::Reverse(program.rank(&name)));
            programs.truncate(MAX_PROGRAMS);
            (!programs.is_empty()).then_some(Game { folder, name, programs })
        })
        .collect()
}

/// Whether a path is in a folder. Windows does not care about the case.
pub fn is_inside(path: &str, folder: &str) -> bool {
    let clean = |text: &str| text.replace('/', "\\").trim_end_matches('\\').to_lowercase();
    clean(path).strip_prefix(&clean(folder)).is_some_and(|rest| rest.starts_with('\\'))
}

/// The games for the page. `linked` has the ID of a program that is already in the folder of the game.
pub fn view(store: &Store, games: Vec<Game>) -> Vec<Value> {
    let linked = programs::list(store);
    games
        .into_iter()
        .map(|game| {
            let folder = game.folder.display().to_string();
            let program = linked.iter().find(|program| is_inside(program["path"].as_str().unwrap_or_default(), &folder));
            json!({
                "folder": folder,
                "name": game.name,
                "query": detection::folder_search_text(&game.name),
                "programs": game.programs.iter().map(|program| program.path.display().to_string()).collect::<Vec<_>>(),
                "linked": program.map(|program| program["_id"].clone()),
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::log::new_id;

    struct Folder(PathBuf);

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn disk(files: &[(&str, usize)]) -> Folder {
        let root = std::env::temp_dir().join(format!("nihongotracker-games-{}", new_id()));
        for (file, size) in files {
            let path = root.join(file);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, vec![0; *size]).unwrap();
        }
        Folder(root)
    }

    fn chosen(folder: &Folder) -> Vec<(String, String)> {
        let name = |program: &Program| program.path.file_name().unwrap().to_string_lossy().to_string();
        scan(&folder.0).iter().map(|game| (game.name.clone(), name(&game.programs[0]))).collect()
    }

    #[test]
    fn chooses_the_program_of_each_game() {
        let folder = disk(&[
            ("Clannad/setup.exe", 900), ("Clannad/RealLive.exe", 50), ("Clannad/unins000.exe", 99),
            ("Sakura/bin/engine.exe", 500), ("Sakura/sakura.exe", 10),
            ("Unity/tiny.exe", 5), ("Unity/tiny_Data/a.assets", 1), ("Unity/big.exe", 700),
            ("Only/設定.exe", 5),
            ("Empty/readme.txt", 5),
            ("loose.exe", 5),
        ]);
        let expected = [("Clannad", "RealLive.exe"), ("Only", "設定.exe"), ("Sakura", "sakura.exe"), ("Unity", "tiny.exe")];
        assert_eq!(chosen(&folder), expected.map(|(game, program)| (game.to_string(), program.to_string())));
        assert_eq!(scan(&folder.0)[0].programs.len(), 3, "the owner can choose another program");
    }

    #[test]
    fn looks_into_the_folder_of_a_brand() {
        let folder = disk(&[("Key/Kanon/kanon.exe", 5), ("Key/Air/air.exe", 5), ("One/data/one.exe", 5)]);
        let names: Vec<String> = chosen(&folder).into_iter().map(|(name, _)| name).collect();
        assert_eq!(names, ["Air", "Kanon", "One"]);
        assert!(scan(Path::new("/no/such/folder")).is_empty());
    }

    #[test]
    fn compares_the_folders_of_paths() {
        assert!(is_inside("D:\\Games\\Air\\air.exe", "d:/games/air/"));
        assert!(!is_inside("D:\\Games\\Air 2\\air.exe", "D:\\Games\\Air"));
        assert!(!is_inside("steam://rungameid/1", "D:\\Games\\Air"));
    }
}
