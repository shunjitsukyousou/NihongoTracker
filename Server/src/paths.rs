use std::env;
use std::path::PathBuf;

fn text(name: &str) -> Option<String> {
    env::var(name).ok().map(|value| value.trim().to_string()).filter(|value| !value.is_empty())
}

/// The folder with the database. It stays outside the program, so an update keeps the data.
pub fn data_folder() -> PathBuf {
    if let Some(path) = text("DATA_PATH") {
        return path.into();
    }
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
