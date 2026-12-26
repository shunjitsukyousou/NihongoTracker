//! `settings.txt`, the settings of one computer. The program reads the file at its start and copies it into the
//! environment, so a change needs a restart. The keys stay in this file, out of the database, the
//! backups, and the sync.
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::{env, fs, io};

use reqwest::Url;
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::paths;

pub const DATA_PATH: &str = "DATA_PATH";
/// The names that this program copied from the file. A restart gives the environment to the new program, which
/// must read the file again.
const FROM_FILE: &str = "NIHONGOTRACKER_FROM_FILE";
/// The port of the app itself.
const APP_PORT: u16 = 3000;
const MAX_LENGTH: usize = 500;

const TEMPLATE: &str = "# NihongoTracker settings. You can also change them in the app: Settings, This computer.
# Remove the # at the start of a line to use it. Save this file and open the app again to apply changes.

# More results in game search: https://api-docs.igdb.com/#account-creation
# IGDB_CLIENT_ID=
# IGDB_CLIENT_SECRET=

# Optional. YouTube links work without a key. The key is a last fallback when YouTube does not answer.
# https://console.cloud.google.com/apis/library/youtube.googleapis.com
# YOUTUBE_API_KEY=

# Adds Google Books to the book search. Without a key, the search uses Open Library.
# https://console.cloud.google.com/apis/library/books.googleapis.com
# GOOGLE_BOOKS_API_KEY=
";

#[derive(Clone, Copy, PartialEq)]
enum Kind {
    /// The server never sends its value to a page.
    Key,
    Address,
    Port,
    Switch,
}

struct Setting {
    name: &'static str,
    kind: Kind,
    default: &'static str,
}

const fn setting(name: &'static str, kind: Kind, default: &'static str) -> Setting {
    Setting { name, kind, default }
}

/// The settings that the page can change. `DATA_PATH` is not one of them, because the data must move with it.
const SETTINGS: [Setting; 10] = [
    setting("IGDB_CLIENT_ID", Kind::Key, ""),
    setting("IGDB_CLIENT_SECRET", Kind::Key, ""),
    setting("YOUTUBE_API_KEY", Kind::Key, ""),
    setting("GOOGLE_BOOKS_API_KEY", Kind::Key, ""),
    setting("ANKICONNECT_KEY", Kind::Key, ""),
    setting("ANKICONNECT_URL", Kind::Address, crate::anki::DEFAULT_URL),
    setting("PHONE_PORT", Kind::Port, "3001"),
    setting("MEDIA_CACHE_ENABLED", Kind::Switch, "true"),
    setting("JITEN_API_URL", Kind::Address, "https://api.jiten.moe/api"),
    setting("GITHUB_API_URL", Kind::Address, "https://api.github.com"),
];

/// The names and the values of a file. The first value of a name wins.
fn parse(text: &str) -> Vec<(String, String)> {
    let mut found: Vec<(String, String)> = Vec::new();
    for (name, value) in text.lines().filter_map(active) {
        if !value.is_empty() && !found.iter().any(|(other, _)| other == name) {
            found.push((name.into(), value.into()));
        }
    }
    found
}

/// The name and the value of a line that is not a comment.
fn active(line: &str) -> Option<(&str, &str)> {
    // Some editors write a mark at the start of the file.
    let line = line.trim_start_matches('\u{feff}').trim();
    let (name, value) = line.split_once('=').filter(|_| !line.starts_with('#'))?;
    let name = name.trim();
    (!name.is_empty()).then(|| (name, value.trim().trim_matches('"')))
}

/// Changes one value and keeps all other lines. Without a value, the line becomes an empty comment, so
/// an old key does not stay in the file.
fn change(text: &str, name: &str, value: Option<&str>) -> String {
    let end = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let place = |line: &str| active(line).is_some_and(|(other, _)| other == name);
    let empty = |line: &str| {
        let comment = line.trim().strip_prefix('#').and_then(|line| line.split_once('='));
        comment.is_some_and(|(other, value)| other.trim() == name && value.trim().is_empty())
    };
    let mut lines: Vec<String> = text.lines().map(String::from).collect();
    let used = lines.iter().position(|line| place(line)).or_else(|| lines.iter().position(|line| empty(line)));
    let new = value.map_or_else(|| format!("# {name}="), |value| format!("{name}={value}"));
    match (used, value) {
        (Some(index), _) => lines[index] = new,
        (None, Some(_)) => lines.push(new),
        (None, None) => {}
    }
    let mut index = 0;
    lines.retain(|line| {
        index += 1;
        Some(index - 1) == used || !place(line) || used.is_none()
    });
    lines.iter().map(|line| format!("{line}{end}")).collect()
}

/// Checks a value of the page. An empty one removes the setting.
fn check(setting: &Setting, value: &str) -> Result<Option<String>> {
    let value = value.trim();
    if value.is_empty() {
        return Ok(None);
    }
    let fail = |code, message: &str| Err(ApiError::new(code, 400, message));
    // The file has one line for each value.
    if value.len() > MAX_LENGTH || value.contains(|char: char| char.is_whitespace() || char.is_control() || char == '"') {
        return fail("settingsFile.invalidValue", "This text has a space or another character that a setting cannot have");
    }
    let is_valid = match setting.kind {
        Kind::Key => true,
        Kind::Address => Url::parse(value).is_ok_and(|url| matches!(url.scheme(), "http" | "https") && url.has_host()),
        Kind::Port => value.parse::<u16>().is_ok_and(|port| port >= 1024 && port != APP_PORT),
        Kind::Switch => matches!(value, "true" | "false"),
    };
    match setting.kind {
        _ if is_valid => Ok(Some(value.into())),
        Kind::Port => fail("settingsFile.invalidPort", "Use a port from 1024 to 65535 that is not 3000"),
        Kind::Address => fail("settingsFile.invalidAddress", "Write a whole address that starts with http:// or https://"),
        _ => fail("settingsFile.invalidValue", "This value is not valid"),
    }
}

pub struct SettingsFile {
    path: PathBuf,
    /// The values that the program started with, from the environment or the file.
    started: HashMap<String, String>,
    /// The names that the environment sets. The file cannot change them.
    fixed: Vec<String>,
    /// Only one change of the file runs at a time.
    writing: Mutex<()>,
    /// Why the data did not move at the start.
    pub(crate) move_problem: Mutex<Option<String>>,
}

impl SettingsFile {
    /// Reads the file, but does not copy it into the environment.
    pub fn open(path: PathBuf, environment: HashMap<String, String>) -> Self {
        // A file that nobody can read counts as empty here. A change then fails, so the file stays as it is.
        let mut started: HashMap<String, String> = parse(&fs::read_to_string(&path).unwrap_or_default()).into_iter().collect();
        let fixed: Vec<String> = environment.keys().cloned().collect();
        started.extend(environment);
        Self { path, started, fixed, writing: Mutex::default(), move_problem: Mutex::default() }
    }

    /// Reads the file of the desktop app and copies it into the environment. Values that the environment
    /// already has win. Call it before other threads run.
    pub fn load() -> Self {
        forget_copied();
        Self::load_from(paths::data_folder().join("settings.txt"))
    }

    pub fn load_from(path: PathBuf) -> Self {
        forget_copied();
        let known = SETTINGS.iter().map(|setting| setting.name).chain([DATA_PATH]);
        let environment = known.filter_map(|name| Some((name.to_string(), env::var(name).ok()?))).collect();
        let file = Self::open(path, environment);
        let copied: Vec<&str> = file.started.keys().map(String::as_str).filter(|name| env::var_os(name).is_none()).collect();
        for name in &copied {
            env::set_var(name, &file.started[*name]);
        }
        env::set_var(FROM_FILE, copied.join(","));
        file
    }

    /// Makes the file with its explanations when it does not exist, and returns its path.
    pub fn make(&self) -> io::Result<&Path> {
        if !self.path.exists() {
            write(&self.path, &template())?;
        }
        Ok(&self.path)
    }

    /// The folder of the file, where a move of the data also keeps its note.
    pub(crate) fn folder(&self) -> &Path {
        self.path.parent().unwrap_or(Path::new("."))
    }

    fn read(&self) -> Result<String> {
        match fs::read_to_string(&self.path) {
            Ok(text) => Ok(text),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(template()),
            Err(error) => Err(failed(&error)),
        }
    }

    fn lock(&self) -> MutexGuard<'_, ()> {
        self.writing.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn is_fixed(&self, name: &str) -> bool {
        self.fixed.iter().any(|fixed| fixed == name)
    }

    /// The value for the next start.
    pub fn next(&self, name: &str) -> Option<String> {
        if self.is_fixed(name) {
            return self.started.get(name).cloned().filter(|value| !value.trim().is_empty());
        }
        let text = self.read().unwrap_or_default();
        parse(&text).into_iter().find(|(other, _)| other == name).map(|(_, value)| value)
    }

    /// The next start uses another value than this one.
    pub(crate) fn is_changed(&self, name: &str) -> bool {
        !self.is_fixed(name) && self.next(name).as_ref() != self.started.get(name)
    }

    /// The settings for the page. A key shows only if it is set.
    pub fn list(&self) -> Value {
        let show = |setting: &Setting| {
            let value = self.next(setting.name);
            json!({
                "name": setting.name,
                "isSet": value.is_some(),
                "isFixed": self.is_fixed(setting.name),
                "value": value.filter(|_| setting.kind != Kind::Key),
                "default": setting.default,
            })
        };
        SETTINGS.iter().map(show).collect()
    }

    pub fn needs_restart(&self) -> bool {
        SETTINGS.iter().any(|setting| self.is_changed(setting.name))
    }

    /// Checks texts of the page by their names. Fixed settings and other names are errors.
    fn check_all(&self, changes: &Value) -> Result<Vec<(&'static str, Option<String>)>> {
        let changes = changes.as_object().ok_or_else(|| ApiError::invalid("The settings must be an object"))?;
        changes
            .iter()
            .map(|(name, value)| {
                let setting = SETTINGS.iter().find(|setting| setting.name == name);
                let setting = setting.ok_or_else(|| ApiError::invalid(format!("Unknown setting: {name}")))?;
                if self.is_fixed(name) {
                    let message = format!("The environment of this computer sets {name}, so the app cannot change it");
                    return Err(ApiError::new("settingsFile.fixed", 409, message).params(json!({ "name": name })));
                }
                let value = check(setting, value.as_str().unwrap_or_default());
                Ok((setting.name, value.map_err(|error| error.params(json!({ "name": name })))?))
            })
            .collect()
    }

    /// Saves all changes or none. Null or an empty text removes a setting.
    pub fn save(&self, changes: &Value) -> Result<()> {
        let changes = self.check_all(changes)?;
        self.write_all(&changes)
    }

    pub(crate) fn write_all(&self, changes: &[(&str, Option<String>)]) -> Result<()> {
        let _one = self.lock();
        let text = self.read()?;
        let new = changes.iter().fold(text.clone(), |text, (name, value)| change(&text, name, value.as_deref()));
        if new == text {
            return Ok(());
        }
        write(&self.path, &new).map_err(|error| failed(&error))
    }

    /// The value for a test: the text that the user typed, or else the saved one. An empty text means none.
    pub fn typed_or_saved(&self, typed: &Value) -> Result<impl Fn(&str) -> Option<String> + '_> {
        let typed = self.check_all(typed)?;
        Ok(move |name: &str| match typed.iter().find(|(other, _)| *other == name) {
            Some((_, value)) => value.clone(),
            None => self.next(name),
        })
    }
}

/// Removes the values that the program before a restart copied from the file.
fn forget_copied() {
    let copied = env::var(FROM_FILE).unwrap_or_default();
    copied.split(',').filter(|name| !name.is_empty()).for_each(|name| env::remove_var(name));
    env::remove_var(FROM_FILE);
}

fn template() -> String {
    if cfg!(windows) { TEMPLATE.replace('\n', "\r\n") } else { TEMPLATE.into() }
}

fn failed(error: &io::Error) -> ApiError {
    ApiError::new("settingsFile.failed", 500, format!("The settings file did not work: {error}"))
        .params(json!({ "problem": error.to_string() }))
}

/// Replaces a file in one step, so a full disk does not leave half of it.
fn write(path: &Path, text: &str) -> io::Result<()> {
    if let Some(folder) = path.parent() {
        fs::create_dir_all(folder)?;
    }
    let part = path.with_extension("part");
    fs::write(&part, text)?;
    fs::rename(&part, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_first_value_of_a_name() {
        let text = "\u{feff}A=1\r\n# B=2\r\n B = \"3\" \r\nA=4\r\nC=\r\nC=5\r\nno value\r\n";
        let pair = |name: &str, value: &str| (name.to_string(), value.to_string());
        assert_eq!(parse(text), [pair("A", "1"), pair("B", "3"), pair("C", "5")]);
    }

    #[test]
    fn changes_one_line() {
        let text = "# Note: A=9\r\n# A=\r\n# B=old\r\nB=1\r\nB=2\r\nC=3";
        assert_eq!(change(text, "A", Some("x")), "# Note: A=9\r\nA=x\r\n# B=old\r\nB=1\r\nB=2\r\nC=3\r\n");
        assert_eq!(change(text, "B", Some("x")), "# Note: A=9\r\n# A=\r\n# B=old\r\nB=x\r\nC=3\r\n");
        assert_eq!(change(text, "B", None), "# Note: A=9\r\n# A=\r\n# B=old\r\n# B=\r\nC=3\r\n");
        assert_eq!(change("A=1\n", "B", Some("2")), "A=1\nB=2\n");
        assert_eq!(change("A=1\n", "B", None), "A=1\n");
        assert_eq!(change("", "A", Some("1")), "A=1\n");
    }

    #[test]
    fn the_template_has_each_key_and_changes_in_place() {
        assert_eq!(parse(TEMPLATE), []);
        let new = change(TEMPLATE, "YOUTUBE_API_KEY", Some("k"));
        assert_eq!(parse(&new), [("YOUTUBE_API_KEY".to_string(), "k".to_string())]);
        assert_eq!(new.lines().count(), TEMPLATE.lines().count());
    }

    #[test]
    fn checks_the_values() {
        let valid = |name: &str, value: &str| {
            let setting = SETTINGS.iter().find(|setting| setting.name == name).unwrap();
            check(setting, value).map_err(|error| error.code)
        };
        assert_eq!(valid("YOUTUBE_API_KEY", " abc "), Ok(Some("abc".into())));
        assert_eq!(valid("YOUTUBE_API_KEY", "  "), Ok(None));
        for value in ["a b", "a\nPHONE_PORT=1", "\"a\""] {
            assert_eq!(valid("YOUTUBE_API_KEY", value), Err("settingsFile.invalidValue"), "{value}");
        }
        assert_eq!(valid("PHONE_PORT", "3005"), Ok(Some("3005".into())));
        for value in ["80", "3000", "70000", "x"] {
            assert_eq!(valid("PHONE_PORT", value), Err("settingsFile.invalidPort"), "{value}");
        }
        assert_eq!(valid("JITEN_API_URL", "https://jiten.test/api"), Ok(Some("https://jiten.test/api".into())));
        for value in ["jiten.moe", "file:///x", "http://"] {
            assert_eq!(valid("JITEN_API_URL", value), Err("settingsFile.invalidAddress"), "{value}");
        }
        assert_eq!(valid("MEDIA_CACHE_ENABLED", "yes"), Err("settingsFile.invalidValue"));
    }
}
