//! The file `errors.log` in the data folder. The desktop app has no console, so without this file the
//! owner cannot see why something failed.
use std::fmt::Display;
use std::fs::{self, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock, PoisonError};

use chrono::{Local, NaiveDateTime};

const NAME: &str = "errors.log";
const OLD_NAME: &str = "errors.old.log";
/// A larger file becomes `errors.old.log`, and a new one starts.
const MAX_BYTES: u64 = 1024 * 1024;
const TIME: &str = "%Y-%m-%d %H:%M:%S";
/// The part of the file that a report reads, and the part that it shows.
const READ_BYTES: u64 = 64 * 1024;
const SHOWN_LINES: usize = 60;
/// The longest line in a report. An answer of a source can be a whole web page.
const MAX_LINE: usize = 1000;
/// A web address in a message can contain these keys.
const SECRETS: [&str; 3] = ["key=", "token=", "client_secret="];

struct File {
    folder: PathBuf,
    /// A sync without internet fails each minute, so an equal message is written only once.
    last: String,
}

static FILE: Mutex<Option<File>> = Mutex::new(None);
static VERSION: OnceLock<String> = OnceLock::new();

/// Sets the version of the app. Only the desktop app has one, because a release sets it there.
pub fn set_version(version: &str) {
    let _ = VERSION.set(version.into());
}

pub fn version() -> Option<&'static str> {
    VERSION.get().map(String::as_str)
}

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
    writeln!(file, "{} {message}", Local::now().format(TIME))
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

/// A text about the last problems, for the owner to send to somebody. It has the version, the last
/// problem, and the end of the file, without paths and without the `repository` of the sync.
pub fn text(repository: Option<&str>) -> String {
    let folder = FILE.lock().unwrap_or_else(PoisonError::into_inner).as_ref().map(|file| file.folder.clone());
    let version = version().unwrap_or("without the desktop app");
    let (system, machine) = (std::env::consts::OS, std::env::consts::ARCH);
    let head = format!("NihongoTracker {version} ({system}, {machine})");
    let log = folder.map(|folder| read_end(&folder)).unwrap_or_default();
    let log = Private::new(repository).hide(&log);
    let entries = entries(&log);
    let Some(last) = entries.last() else { return format!("{head}\n\n{NAME} is empty.") };
    let lines: Vec<&str> = log.lines().collect();
    let end = lines[lines.len().saturating_sub(SHOWN_LINES)..].join("\n");
    format!("{head}\n\nLast problem:\n{last}\n\nEnd of {NAME}:\n{end}")
}

/// The end of the file, with the end of the older file before it when the new one is short.
fn read_end(folder: &Path) -> String {
    let new = tail(&folder.join(NAME));
    if new.len() as u64 >= READ_BYTES / 2 { new } else { tail(&folder.join(OLD_NAME)) + &new }
}

fn tail(path: &Path) -> String {
    let read = || -> std::io::Result<String> {
        let mut file = fs::File::open(path)?;
        let start = file.metadata()?.len().saturating_sub(READ_BYTES);
        file.seek(SeekFrom::Start(start))?;
        let mut bytes = Vec::new();
        file.read_to_end(&mut bytes)?;
        let text = String::from_utf8_lossy(&bytes);
        // The read can start inside a line.
        let text = if start == 0 { &text } else { text.split_once('\n').map_or("", |(_, rest)| rest) };
        Ok(text.to_string())
    };
    read().unwrap_or_default()
}

/// The problems of a text. A problem can have more than one line, and only its first one has a time.
fn entries(log: &str) -> Vec<String> {
    let mut found: Vec<String> = Vec::new();
    for line in log.lines() {
        let is_start = line.get(..19).is_some_and(|time| NaiveDateTime::parse_from_str(time, TIME).is_ok());
        match found.last_mut().filter(|_| !is_start) {
            Some(entry) => {
                entry.push('\n');
                entry.push_str(line);
            }
            None => found.push(line.into()),
        }
    }
    found
}

/// What a report must not show.
struct Private {
    /// The texts with their replacements, the longest first.
    texts: Vec<(String, &'static str)>,
    user: Option<String>,
}

impl Private {
    fn new(repository: Option<&str>) -> Self {
        let home = ["USERPROFILE", "HOME"].iter().find_map(|name| std::env::var(name).ok());
        Self::of(home.as_deref(), repository)
    }

    fn of(home: Option<&str>, repository: Option<&str>) -> Self {
        let home = home.map(|home| home.trim_end_matches(['/', '\\'])).filter(|home| home.len() > 1);
        let user = home.and_then(|home| home.rsplit(['/', '\\']).next()).filter(|user| user.chars().count() > 2);
        let repository = repository.filter(|repository| !repository.is_empty());
        let texts = repository.map(|text| (text.to_string(), "<repository>"));
        // Windows paths go in `without_paths`, because their case and their slashes can differ.
        let texts = texts.into_iter().chain(home.filter(|home| home.starts_with('/')).map(|home| (home.to_string(), "<home>")));
        Self { texts: texts.collect(), user: user.map(String::from) }
    }

    fn hide(&self, text: &str) -> String {
        let lines = text.lines().map(|line| {
            let mut line = without_repositories(&without_paths(&without_secrets(line)));
            for (private, shown) in &self.texts {
                line = replace(&line, private, shown, false);
            }
            if let Some(user) = &self.user {
                line = replace(&line, user, "<user>", true);
            }
            match line.char_indices().nth(MAX_LINE) {
                Some((end, _)) => format!("{}...", &line[..end]),
                None => line,
            }
        });
        lines.map(|line| line + "\n").collect()
    }
}

/// Replaces a text without regard to the case of its ASCII letters. With `whole`, it must be a word.
fn replace(line: &str, wanted: &str, shown: &str, whole: bool) -> String {
    let (lower, wanted) = (line.to_ascii_lowercase(), wanted.to_ascii_lowercase());
    let (mut out, mut done) = (String::new(), 0);
    for (start, _) in lower.match_indices(&wanted) {
        let end = start + wanted.len();
        let touches = |char: Option<char>| char.is_some_and(char::is_alphanumeric);
        if whole && (touches(lower[..start].chars().next_back()) || touches(lower[end..].chars().next())) {
            continue;
        }
        out.push_str(&line[done..start]);
        out.push_str(shown);
        done = end;
    }
    out + &line[done..]
}

/// Hides the repository in the address of a request to GitHub. The repository of an old line can be
/// another one than now.
fn without_repositories(line: &str) -> String {
    let mut text = line.to_string();
    for before in ["api.github.com/repos/", "//github.com/"] {
        let mut from = 0;
        while let Some(found) = text[from..].find(before) {
            let start = from + found + before.len();
            let is_end = |char: char| char.is_whitespace() || "?)\"'".contains(char);
            let end = text[start..].find(is_end).map_or(text.len(), |length| start + length);
            let length: usize = text[start..end].split_inclusive('/').take(2).map(str::len).sum();
            let kept = usize::from(text[start..start + length].ends_with('/') && text[start..start + length].matches('/').count() == 2);
            text.replace_range(start..start + length - kept, "<repository>");
            from = start + "<repository>".len();
        }
    }
    text
}

/// Hides Windows paths. A path can have spaces, so all text up to a character that no path can have
/// goes too. The name of a source file stays, because it tells where a crash was.
fn without_paths(line: &str) -> String {
    let mut out = String::new();
    let mut rest = line;
    while let Some(start) = path_start(rest) {
        out.push_str(&rest[..start]);
        let path = &rest[start..];
        let drive = if path.starts_with('\\') { 0 } else { 2 };
        let end = path[drive..].find(|char| ":\"'<>|*?".contains(char)).map_or(path.len(), |end| drive + end);
        let file = path[..end].rsplit(['/', '\\']).next().filter(|name| name.ends_with(".rs") && !name.contains(' '));
        out.push_str("<path>");
        if let Some(file) = file {
            out.push('/');
            out.push_str(file);
        }
        rest = &path[end..];
    }
    out + rest
}

/// The start of a drive, such as `C:\`, or of a network path.
fn path_start(text: &str) -> Option<usize> {
    let bytes = text.as_bytes();
    (0..bytes.len()).find(|&at| {
        let is_new = at == 0 || !bytes[at - 1].is_ascii_alphanumeric();
        let slash = |at: usize| bytes.get(at).is_some_and(|byte| b"\\/".contains(byte));
        let is_drive = bytes[at].is_ascii_alphabetic() && bytes.get(at + 1) == Some(&b':') && slash(at + 2);
        let is_network = bytes[at..].starts_with(b"\\\\") && bytes.get(at + 2).is_some_and(|byte| byte.is_ascii_alphanumeric());
        is_new && (is_drive || is_network)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_report_hides_paths_the_user_and_the_repository() {
        let private = Private::of(Some(r"C:\Users\Hanako"), Some("Hana/my-data"));
        let hide = |text: &str| private.hide(text).trim_end().to_string();
        let cases = [
            (r"Could not delete C:\Users\Hanako\App Data\a.png: Access is denied", "Could not delete <path>: Access is denied"),
            (r#"The copy to "e:/My games (x86)/猫.exe" failed"#, r#"The copy to "<path>" failed"#),
            (r"Crash: panicked at D:\a\Server\src\store.rs:12:5:", "Crash: panicked at <path>/store.rs:12:5:"),
            (r"The copy to \\nas\hanako\backups failed", "The copy to <path>"),
            (r#"Os { path: "C:\\Users\\Hanako\\x" }"#, r#"Os { path: "<path>" }"#),
            ("hanako has no rights, but hanakotoba stays", "<user> has no rights, but hanakotoba stays"),
            ("Sync failed: hana/My-Data is gone", "Sync failed: <repository> is gone"),
            ("(https://api.github.com/repos/old/other/git/trees/main?key=1)", "(https://api.github.com/repos/<repository>/git/trees/main?key=...)"),
            ("see https://github.com/old/other", "see https://github.com/<repository>"),
            ("AniList failed (https://graphql.anilist.co/): 猫 12:30", "AniList failed (https://graphql.anilist.co/): 猫 12:30"),
        ];
        for (text, shown) in cases {
            assert_eq!(hide(text), shown);
        }
        let private = Private::of(Some("/home/hanako"), None);
        assert_eq!(private.hide("Cannot read /home/hanako/data/x.db"), "Cannot read <home>/data/x.db\n");
        assert_eq!(private.hide(&"猫".repeat(MAX_LINE + 1)), format!("{}...\n", "猫".repeat(MAX_LINE)));
    }

    #[test]
    fn a_problem_can_have_many_lines() {
        let log = "cut\n2026-01-01 10:00:00 one\n2026-01-01 10:00:01 Crash: a\n  at b\n";
        assert_eq!(entries(log), ["cut", "2026-01-01 10:00:00 one", "2026-01-01 10:00:01 Crash: a\n  at b"]);
    }

    #[test]
    fn a_report_reads_the_older_file_too() {
        let folder = std::env::temp_dir().join(format!("nihongotracker-log-test-{}", crate::log::new_id()));
        fs::create_dir_all(&folder).unwrap();
        assert_eq!(read_end(&folder), "");
        fs::write(folder.join(OLD_NAME), format!("{}\nold\n", "a".repeat(READ_BYTES as usize))).unwrap();
        fs::write(folder.join(NAME), "new\n").unwrap();
        assert_eq!(read_end(&folder), "old\nnew\n");
        fs::remove_dir_all(folder).unwrap();
    }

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
