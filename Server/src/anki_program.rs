//! Opens Anki when it is closed at the end of the day (`anki_log.rs`). The path and the choice stay on
//! this computer. The app never closes Anki, because the owner can use it.
use std::env;
use std::path::PathBuf;

use serde_json::{json, Value};

use crate::error::Result;
use crate::foreground;
use crate::programs;
use crate::store::Store;

const PATH: &str = "ankiPath";
const OPENS: &str = "opensAnki";
const OFF: &str = "false";

/// The file that the owner chose, or else the one of a usual installation.
pub fn path(store: &Store) -> Option<String> {
    store.sync_info(PATH).or_else(|| usual_places().into_iter().find(|path| path.is_file()).map(|path| path.display().to_string()))
}

/// The folders of the installer for one user, and of the older one for all users.
#[cfg(windows)]
fn usual_places() -> Vec<PathBuf> {
    let place = |(name, folder): (&str, &str)| Some(PathBuf::from(env::var_os(name)?).join(folder).join("anki.exe"));
    [("LOCALAPPDATA", "Programs\\Anki"), ("ProgramFiles", "Anki"), ("ProgramFiles(x86)", "Anki")]
        .into_iter()
        .filter_map(place)
        .collect()
}

/// Linux has no usual folder, so the search uses the folders of the commands.
#[cfg(not(windows))]
fn usual_places() -> Vec<PathBuf> {
    env::var_os("PATH").map(|folders| env::split_paths(&folders).map(|folder| folder.join("anki")).collect()).unwrap_or_default()
}

pub fn opens(store: &Store) -> bool {
    store.sync_info(OPENS).as_deref() != Some(OFF)
}

/// Saves what the request has: `opens`, `path`, or both.
pub fn change(store: &mut Store, body: &Value) -> Result<()> {
    if let Some(path) = body["path"].as_str() {
        programs::set_path(store, PATH, path)?;
    }
    if let Some(opens) = body["opens"].as_bool() {
        store.set_sync_info(&[(OPENS, (!opens).then_some(OFF))])?;
    }
    Ok(())
}

pub fn view(store: &Store) -> Value {
    json!({ "opens": opens(store), "path": path(store) })
}

/// Whether Anki runs. Only Windows can tell. On other systems, a second Anki only shows the first one.
pub fn is_running(path: &str) -> bool {
    foreground::is_running(programs::file_name(path), "")
}

pub fn start(path: &str) -> Result<()> {
    programs::start_file(path, "")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_choices_of_this_computer() {
        let mut store = Store::in_memory().unwrap();
        assert!(opens(&store), "the owner asked for it, so it is on");
        let own = env::current_exe().unwrap().display().to_string();
        change(&mut store, &json!({ "opens": false, "path": own })).unwrap();
        assert_eq!(view(&store), json!({ "opens": false, "path": own }));
        change(&mut store, &json!({ "opens": true })).unwrap();
        assert_eq!(view(&store), json!({ "opens": true, "path": own }), "the path stays");
        assert_eq!(change(&mut store, &json!({ "path": "/no/such/anki" })).unwrap_err().code, "programs.missing");
        change(&mut store, &json!({ "path": "" })).unwrap();
        assert_ne!(path(&store), Some(own));
    }
}
