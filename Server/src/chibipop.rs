//! Starts chibipop, the dictionary for the text of a game, together with a linked program.
//! Its path stays on this computer. The app never closes chibipop, because the owner can use it elsewhere.
use std::path::Path;

use serde_json::json;

use crate::error::{ApiError, Result};
use crate::foreground;
use crate::programs;
use crate::store::Store;

const PATH: &str = "chibipopPath";

pub fn path(store: &Store) -> Option<String> {
    store.sync_info(PATH)
}

/// Keeps the path. An empty text removes it.
pub fn set_path(store: &mut Store, path: &str) -> Result<()> {
    let path = path.trim().trim_matches('"');
    if path.is_empty() {
        return store.set_sync_info(&[(PATH, None)]);
    }
    if !Path::new(path).is_absolute() || !Path::new(path).is_file() {
        let message = format!("{path} does not exist");
        return Err(ApiError::new("programs.missing", 404, message).params(json!({ "path": path })));
    }
    store.set_sync_info(&[(PATH, Some(path))])
}

/// Starts chibipop when it does not run. Gives the reason when it did not start.
pub fn start(path: Option<&str>) -> Option<String> {
    let Some(path) = path else {
        return Some("Its path is not set. Choose it in the settings of this computer.".into());
    };
    if foreground::is_running(programs::file_name(path), "") {
        return None;
    }
    programs::start_file(path, "").err().map(|error| error.message)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn says_why_it_did_not_start() {
        assert!(start(None).unwrap().contains("not set"));
        let lost = std::env::temp_dir().join("nihongotracker-no-chibipop.exe").display().to_string();
        assert!(start(Some(&lost)).unwrap().contains("does not exist"));
    }

    #[test]
    #[cfg(windows)]
    fn does_not_start_a_second_one() {
        let own = std::env::current_exe().unwrap().file_name().unwrap().to_string_lossy().to_uppercase();
        assert!(foreground::is_running(&own, ""), "the case of the name does not matter");
        assert!(!foreground::is_running("no-such-program.exe", ""));
        assert!(!foreground::is_running(&own, "C:\\other\\folder.exe"));
        // The folder is not there, so a start would give an error.
        assert_eq!(start(Some(&format!("C:\\no-such-folder\\{own}"))), None);
    }
}
