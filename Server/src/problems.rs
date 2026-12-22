//! The file `errors.log` in the data folder. The desktop app has no console, so without this file the
//! owner cannot see why something failed.
use std::fmt::Display;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};

use chrono::Local;

const NAME: &str = "errors.log";
const OLD_NAME: &str = "errors.old.log";
/// A larger file becomes `errors.old.log`, and a new one starts.
const MAX_BYTES: u64 = 1024 * 1024;
/// A web address in a message can contain these keys.
const SECRETS: [&str; 3] = ["key=", "token=", "client_secret="];

struct File {
    folder: PathBuf,
    /// A sync without internet fails each minute, so an equal message is written only once.
    last: String,
}

static FILE: Mutex<Option<File>> = Mutex::new(None);

/// Writes the later problems to the file in `folder`. Without this, they go only to the console.
pub fn keep_in(folder: &Path) {
    let mut file = FILE.lock().unwrap_or_else(PoisonError::into_inner);
    if file.as_ref().is_none_or(|file| file.folder != folder) {
        *file = Some(File { folder: folder.into(), last: String::new() });
    }
}

pub fn report(message: impl Display) {
    let message = without_secrets(&message.to_string());
    eprintln!("{message}");
    let mut file = FILE.lock().unwrap_or_else(PoisonError::into_inner);
    let Some(file) = file.as_mut().filter(|file| file.last != message) else { return };
    // Nothing can report that this file does not work.
    let _ = write(&file.folder, &message);
    file.last = message;
}

fn write(folder: &Path, message: &str) -> std::io::Result<()> {
    let path = folder.join(NAME);
    if fs::metadata(&path).is_ok_and(|data| data.len() > MAX_BYTES) {
        fs::rename(&path, folder.join(OLD_NAME))?;
    }
    let mut file = OpenOptions::new().create(true).append(true).open(path)?;
    writeln!(file, "{} {message}", Local::now().format("%Y-%m-%d %H:%M:%S"))
}

fn without_secrets(message: &str) -> String {
    let mut text = message.to_string();
    for name in SECRETS {
        let mut from = 0;
        while let Some(found) = text[from..].find(name) {
            let start = from + found + name.len();
            let length = text[start..].find(|char: char| char == '&' || char == ')' || char.is_whitespace());
            text.replace_range(start..length.map_or(text.len(), |length| start + length), "...");
            from = start + 3;
        }
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hides_keys_in_addresses() {
        let text = "error for url (https://example.com/v3?key=abc&part=x) and token=t";
        assert_eq!(without_secrets(text), "error for url (https://example.com/v3?key=...&part=x) and token=...");
    }

    #[test]
    fn starts_a_new_file_when_the_old_one_is_large() {
        let folder = std::env::temp_dir().join(format!("nihongotracker-log-test-{}", crate::log::new_id()));
        fs::create_dir_all(&folder).unwrap();
        fs::write(folder.join(NAME), vec![b'a'; MAX_BYTES as usize + 1]).unwrap();
        write(&folder, "日本語 failed").unwrap();
        assert!(fs::read_to_string(folder.join(NAME)).unwrap().ends_with(" 日本語 failed\n"));
        assert!(folder.join(OLD_NAME).exists());
        fs::remove_dir_all(folder).unwrap();
    }
}
