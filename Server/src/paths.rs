use std::env;
use std::path::PathBuf;
use std::sync::OnceLock;

/// The folder after a move of the data, which happens after the program read its environment.
static MOVED: OnceLock<PathBuf> = OnceLock::new();

fn text(name: &str) -> Option<String> {
    env::var(name).ok().map(|value| value.trim().to_string()).filter(|value| !value.is_empty())
}

/// The folder with the database. It stays outside the program, so an update keeps the data.
pub fn data_folder() -> PathBuf {
    MOVED.get().cloned().or_else(|| text("DATA_PATH").map(PathBuf::from)).unwrap_or_else(default_folder)
}

/// Uses another folder until the program ends.
pub(crate) fn use_folder(folder: PathBuf) {
    let _ = MOVED.set(folder);
}

/// The data folder of the operating system. `settings.txt` stays here when `DATA_PATH` names another one.
pub fn default_folder() -> PathBuf {
    let home = text(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).unwrap_or_else(|| ".".into());
    let home = PathBuf::from(home);
    if cfg!(windows) {
        text("APPDATA").map_or_else(|| home.join("AppData/Roaming"), PathBuf::from).join("NihongoTracker")
    } else if cfg!(target_os = "macos") {
        home.join("Library/Application Support/NihongoTracker")
    } else {
        text("XDG_DATA_HOME").map_or_else(|| home.join(".local/share"), PathBuf::from).join("nihongotracker")
    }
}
