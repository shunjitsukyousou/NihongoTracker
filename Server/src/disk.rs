//! Which linked programs are still on the disk, and the space of their folders. Nothing here changes or
//! deletes a file.
use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use crate::game_folders::is_inside;
use crate::library_entries;
use crate::programs::{self, folder_of};
use crate::status;
use crate::store::{Kind, Store};

/// A size is counted again after this time.
const KEEP: Duration = Duration::from_secs(10 * 60);
/// Stops a count that would take minutes, for example for a whole drive.
const MAX_ENTRIES: usize = 500_000;

/// The sizes that the app counted since its start.
#[derive(Default)]
pub struct Sizes {
    known: HashMap<String, (Option<u64>, Instant)>,
    pub is_counting: bool,
}

impl Sizes {
    /// The folders without a new size.
    pub fn due(&self, folders: &BTreeSet<String>) -> Vec<String> {
        let is_new = |folder: &&String| self.known.get(*folder).is_some_and(|(_, at)| at.elapsed() < KEEP);
        folders.iter().filter(|folder| !is_new(folder)).cloned().collect()
    }

    pub fn put(&mut self, folder: String, size: Option<u64>) {
        self.known.insert(folder, (size, Instant::now()));
    }

    fn get(&self, folder: &str) -> Option<u64> {
        self.known.get(folder).and_then(|(size, _)| *size)
    }
}

/// Counts the bytes of a folder. `None` when it is not there or has too many files. Links to other places
/// do not count.
pub fn size(folder: &Path) -> Option<u64> {
    if !folder.is_dir() {
        return None;
    }
    let (mut total, mut left) = (0, MAX_ENTRIES);
    let mut open: Vec<PathBuf> = vec![folder.to_path_buf()];
    while let Some(folder) = open.pop() {
        for entry in fs::read_dir(folder).into_iter().flatten().flatten() {
            left = left.checked_sub(1)?;
            let Ok(data) = entry.metadata() else { continue };
            if data.is_dir() {
                open.push(entry.path());
            } else if data.is_file() {
                total += data.len();
            }
        }
    }
    Some(total)
}

/// Whether the file of a program is there. A link has no file, so nobody knows. A drive that is not
/// connected is no lost game.
fn state(path: &str) -> &'static str {
    if programs::is_link(path) {
        return "unknown";
    }
    let path = Path::new(path);
    if path.is_file() {
        "installed"
    } else if path.ancestors().last().is_some_and(Path::exists) {
        "missing"
    } else {
        "away"
    }
}

/// A linked program, as the check needs it.
pub struct Item {
    id: String,
    /// The key of its entry in the library.
    pub entry: String,
    path: String,
    folder: Option<String>,
    is_finished: bool,
}

/// Reads the programs, so the check of the disk does not hold the store.
pub fn items(store: &Store) -> Vec<Item> {
    let read = |program: &Value| {
        let text = |field: &str| program[field].as_str().unwrap_or_default().to_string();
        let status = store.document(Kind::MediaStatus, &status::key(&text("type"), &text("mediaId")));
        Item {
            id: text("_id"),
            entry: library_entries::key_of(program).to_string(),
            path: text("path"),
            folder: folder_of(program),
            is_finished: status.is_some_and(|status| status::finished_track(store, status).is_some()),
        }
    };
    store.documents(Kind::Program).map(read).collect()
}

/// The state of one program. This reads the disk.
pub fn state_of(program: &Value) -> &'static str {
    state(program["path"].as_str().unwrap_or_default())
}

/// The state of each item. This reads the disk, and a network drive can be slow.
pub fn states(items: &[Item]) -> Vec<&'static str> {
    items.iter().map(|item| state(&item.path)).collect()
}

/// The folders to count. The rest of a removed game can still use space, so its state does not matter.
pub fn folders(items: &[Item]) -> BTreeSet<String> {
    items.iter().filter_map(|item| item.folder.clone()).collect()
}

pub fn view(items: &[Item], states: &[&'static str], sizes: &Sizes) -> Value {
    let folders = folders(items);
    // Two programs can share a folder, and a folder can be in another one.
    let own = folders.iter().filter(|folder| !folders.iter().any(|other| other != *folder && is_inside(folder, other)));
    let total: u64 = own.filter_map(|folder| sizes.get(folder)).sum();
    let programs: Vec<Value> = items
        .iter()
        .zip(states)
        .map(|(item, state)| {
            json!({
                "_id": item.id,
                "state": state,
                "folder": item.folder,
                "bytes": item.folder.as_deref().and_then(|folder| sizes.get(folder)),
                "isFinished": item.is_finished,
            })
        })
        .collect();
    json!({ "programs": programs, "totalBytes": total, "isCounting": sizes.is_counting })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(id: &str, folder: Option<&str>) -> Item {
        Item { id: id.into(), entry: id.into(), path: String::new(), folder: folder.map(String::from), is_finished: false }
    }

    #[test]
    fn counts_a_shared_folder_once() {
        let mut sizes = Sizes::default();
        let items = [item("a", Some("D:\\Games\\A")), item("b", Some("D:\\Games\\A")), item("c", Some("D:\\Games\\A\\bin")), item("d", None)];
        assert_eq!(sizes.due(&folders(&items)).len(), 2);
        sizes.put("D:\\Games\\A".into(), Some(100));
        sizes.put("D:\\Games\\A\\bin".into(), Some(30));
        assert!(sizes.due(&folders(&items)).is_empty());
        let view = view(&items, &["installed"; 4], &sizes);
        assert_eq!((&view["totalBytes"], &view["programs"][2]["bytes"]), (&json!(100), &json!(30)));
        assert_eq!(view["programs"][3]["bytes"], Value::Null);
    }

    #[test]
    fn knows_a_link_from_a_lost_file() {
        assert_eq!(state("steam://rungameid/1"), "unknown");
        let lost = std::env::temp_dir().join("nihongotracker-no-game").join("game.exe");
        assert_eq!(state(&lost.display().to_string()), "missing");
        assert_eq!(size(lost.parent().unwrap()), None);
    }
}
