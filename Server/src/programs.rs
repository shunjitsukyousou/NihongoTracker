//! Programs on this computer that open a title, and the time that they had the focus.
//! A play session is not a log. The user logs it with the log form or discards it.
use std::collections::HashMap;
use std::path::Path;
use std::process::Command;

use chrono::{DateTime, Duration, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::{date_text, new_id, parse_date};
use crate::media;
use crate::store::{Change, Kind, Store};

/// A session ends when its program has not had the focus for this time.
pub const SESSION_GAP_MINUTES: i64 = 10;
/// The time without keyboard or mouse input after which the focus does not count.
pub const IDLE_SECONDS: u64 = 5 * 60;
/// A shorter session is deleted when it ends.
const MIN_SESSION_SECONDS: f64 = 60.0;
const SAVE_EVERY_SECONDS: i64 = 30;
const MAX_TEXT: usize = 2048;

pub fn key(kind: &str, id: &str) -> String {
    format!("{kind}:{id}")
}

fn text(value: &Value) -> String {
    value.as_str().unwrap_or_default().trim().chars().take(MAX_TEXT).collect()
}

/// A link such as `steam://rungameid/1234`. Other programs open it.
fn is_link(path: &str) -> bool {
    path.split_once("://").is_some_and(|(scheme, rest)| {
        !rest.is_empty()
            && scheme.len() > 1
            && scheme.chars().all(|c| c.is_ascii_alphanumeric() || "+-.".contains(c))
            && !scheme.eq_ignore_ascii_case("file")
    })
}

fn file_name(path: &str) -> &str {
    path.rsplit(['\\', '/']).next().unwrap_or(path)
}

/// The title fields that the screens show, so a program works when the title is not stored.
fn media_snapshot(kind: &str, id: &str, body: &Value) -> Value {
    let title = &body["media"]["title"];
    json!({
        "contentId": id,
        "type": kind,
        "title": {
            "contentTitleNative": text(&title["contentTitleNative"]),
            "contentTitleEnglish": text(&title["contentTitleEnglish"]),
            "contentTitleRomaji": text(&title["contentTitleRomaji"]),
        },
        "contentImage": text(&body["media"]["contentImage"]),
        "isAdult": body["media"]["isAdult"].as_bool().unwrap_or(false),
    })
}

pub fn list(store: &Store) -> Vec<Value> {
    let mut programs: Vec<Value> = store.documents(Kind::Program).cloned().collect();
    programs.sort_by(|a, b| text(&b["launchedAt"]).cmp(&text(&a["launchedAt"])));
    programs
}

pub fn read(store: &Store, kind: &str, id: &str) -> Option<Value> {
    store.document(Kind::Program, &key(kind, id)).cloned()
}

pub fn link(store: &mut Store, kind: &str, id: &str, body: &Value) -> Result<Value> {
    if !media::TYPES.contains(&kind) || id.trim().is_empty() {
        return Err(ApiError::invalid("Invalid media"));
    }
    let path = text(&body["path"]);
    let path = path.trim_matches('"').to_string();
    let link = is_link(&path);
    if path.is_empty() || (!link && !Path::new(&path).is_absolute()) {
        return Err(ApiError::new("programs.invalidPath", 400, "Enter the full path of the program or a link"));
    }
    let mut process = file_name(&text(&body["processName"])).to_lowercase();
    if process.is_empty() && !link {
        process = file_name(&path).to_lowercase();
    }
    let track = body["track"].as_bool().unwrap_or(true);
    if track && process.is_empty() {
        let message = "A link needs the file name of the program to track it, such as game.exe";
        return Err(ApiError::new("programs.processRequired", 400, message));
    }
    let program_key = key(kind, id);
    let old = store.document(Kind::Program, &program_key);
    let program = json!({
        "_id": program_key,
        "mediaId": id,
        "type": kind,
        "path": path,
        "arguments": text(&body["arguments"]),
        "processName": process,
        "track": track,
        "media": media_snapshot(kind, id, body),
        "createdAt": old.map_or_else(|| json!(date_text(&Utc::now())), |old| old["createdAt"].clone()),
        "launchedAt": old.map_or(Value::Null, |old| old["launchedAt"].clone()),
    });
    store.apply(vec![Change::Put(Kind::Program, program_key, program.clone())])?;
    Ok(program)
}

pub fn unlink(store: &mut Store, kind: &str, id: &str) -> Result<()> {
    store.apply(vec![Change::Delete(Kind::Program, key(kind, id))])
}

fn not_linked() -> ApiError {
    ApiError::new("programs.notFound", 404, "No program is linked to this title")
}

/// Starts the program and records the time, so the tracker prefers it when programs share a file name.
pub fn launch(store: &mut Store, kind: &str, id: &str) -> Result<Value> {
    let mut program = read(store, kind, id).ok_or_else(not_linked)?;
    start(&program)?;
    program["launchedAt"] = json!(date_text(&Utc::now()));
    store.apply(vec![Change::Put(Kind::Program, key(kind, id), program.clone())])?;
    Ok(program)
}

fn start(program: &Value) -> Result<()> {
    let path = text(&program["path"]);
    let arguments = text(&program["arguments"]);
    let failed = |error: std::io::Error| {
        let error = error.to_string();
        ApiError::new("programs.launchFailed", 500, format!("The program did not start: {error}"))
            .params(json!({ "error": error }))
    };
    if is_link(&path) {
        return open_link(&path).map_err(failed);
    }
    let file = Path::new(&path);
    if !file.is_file() {
        let message = format!("{path} does not exist");
        return Err(ApiError::new("programs.missing", 404, message).params(json!({ "path": path })));
    }
    let mut command = Command::new(file);
    if let Some(folder) = file.parent() {
        command.current_dir(folder);
    }
    add_arguments(&mut command, &arguments);
    // The program continues after the server stops, so nothing waits for it.
    command.spawn().map(drop).map_err(failed)
}

#[cfg(windows)]
fn add_arguments(command: &mut Command, arguments: &str) {
    use std::os::windows::process::CommandExt;
    // Windows programs read their own command line, so the text goes to them as it is.
    if !arguments.is_empty() {
        command.raw_arg(arguments);
    }
}

#[cfg(not(windows))]
fn add_arguments(command: &mut Command, arguments: &str) {
    command.args(arguments.split_whitespace());
}

#[cfg(windows)]
fn open_link(link: &str) -> std::io::Result<()> {
    Command::new("explorer.exe").arg(link).spawn().map(drop)
}

#[cfg(target_os = "macos")]
fn open_link(link: &str) -> std::io::Result<()> {
    Command::new("open").arg(link).spawn().map(drop)
}

#[cfg(not(any(windows, target_os = "macos")))]
fn open_link(link: &str) -> std::io::Result<()> {
    Command::new("xdg-open").arg(link).spawn().map(drop)
}

/// Finds the program of a focused file name. When programs share a file name, the last launched one wins.
fn program_of<'a>(store: &'a Store, process: &str) -> Option<&'a Value> {
    store
        .documents(Kind::Program)
        .filter(|program| program["track"] != false)
        .filter(|program| program["processName"].as_str().is_some_and(|name| name.eq_ignore_ascii_case(process)))
        .max_by(|a, b| text(&a["launchedAt"]).cmp(&text(&b["launchedAt"])))
}

/// Counts the time of the focused program. One step comes about every second.
#[derive(Default)]
pub struct Tracker {
    /// The open sessions by program, newer than the saved copies by at most `SAVE_EVERY_SECONDS`.
    open: HashMap<String, Value>,
    saved_at: Option<DateTime<Utc>>,
    loaded: bool,
}

fn seconds(session: &Value) -> f64 {
    session["seconds"].as_f64().unwrap_or(0.0)
}

fn last_seen(session: &Value) -> Option<DateTime<Utc>> {
    session["lastSeenAt"].as_str().and_then(parse_date)
}

/// The value that the API sends. It has whole seconds.
fn shown(session: &Value) -> Value {
    let mut session = session.clone();
    session["seconds"] = json!(seconds(&session).floor() as i64);
    session
}

impl Tracker {
    /// Adds `step` seconds to the program of `process`. `None` means that no linked program has the focus.
    pub fn step(&mut self, store: &mut Store, process: Option<&str>, now: DateTime<Utc>, step: f64) -> Result<()> {
        if !self.loaded {
            self.loaded = true;
            for session in store.documents(Kind::PlaySession).filter(|session| session["open"] == true) {
                self.open.insert(text(&session["program"]), session.clone());
            }
        }
        // A discarded or logged session is gone from the store. Its time must not come back.
        self.open.retain(|_, session| store.document(Kind::PlaySession, &text(&session["_id"])).is_some());

        let mut changes = Vec::new();
        if let Some(program) = process.and_then(|process| program_of(store, process)) {
            let program_key = text(&program["_id"]);
            let session = self.open.entry(program_key.clone()).or_insert_with(|| {
                let session = json!({
                    "_id": new_id(),
                    "program": program_key,
                    "mediaId": program["mediaId"],
                    "type": program["type"],
                    "media": program["media"],
                    "startedAt": date_text(&now),
                    "lastSeenAt": date_text(&now),
                    "seconds": 0.0,
                    "open": true,
                });
                changes.push(Change::Put(Kind::PlaySession, text(&session["_id"]), session.clone()));
                session
            });
            session["seconds"] = json!(seconds(session) + step.max(0.0));
            session["lastSeenAt"] = json!(date_text(&now));
        }

        let gap = Duration::minutes(SESSION_GAP_MINUTES);
        let ended: Vec<String> = self
            .open
            .iter()
            .filter(|(_, session)| last_seen(session).is_none_or(|seen| now - seen > gap))
            .map(|(program, _)| program.clone())
            .collect();
        for program in ended {
            let Some(mut session) = self.open.remove(&program) else { continue };
            let id = text(&session["_id"]);
            if seconds(&session) < MIN_SESSION_SECONDS {
                changes.push(Change::Delete(Kind::PlaySession, id));
            } else {
                session["open"] = json!(false);
                changes.push(Change::Put(Kind::PlaySession, id, shown(&session)));
            }
        }

        let due = self.saved_at.is_none_or(|saved| now - saved >= Duration::seconds(SAVE_EVERY_SECONDS));
        if due {
            self.saved_at = Some(now);
            changes.extend(self.open.values().map(|session| {
                Change::Put(Kind::PlaySession, text(&session["_id"]), shown(session))
            }));
        }
        if changes.is_empty() {
            return Ok(());
        }
        store.apply(changes)
    }

    /// Saves the open sessions, for example before the server stops.
    pub fn save(&mut self, store: &mut Store) -> Result<()> {
        let changes = self
            .open
            .values()
            .filter(|session| store.document(Kind::PlaySession, &text(&session["_id"])).is_some())
            .map(|session| Change::Put(Kind::PlaySession, text(&session["_id"]), shown(session)))
            .collect();
        store.apply(changes)
    }

    /// The sessions, newest first, with the current time of the open ones.
    pub fn sessions(&self, store: &Store) -> Vec<Value> {
        let current: HashMap<String, &Value> =
            self.open.values().map(|session| (text(&session["_id"]), session)).collect();
        let mut sessions: Vec<Value> = store
            .documents(Kind::PlaySession)
            .map(|session| shown(current.get(&text(&session["_id"])).copied().unwrap_or(session)))
            .collect();
        sessions.sort_by(|a, b| text(&b["startedAt"]).cmp(&text(&a["startedAt"])));
        sessions
    }
}

pub fn discard_session(store: &mut Store, id: &str) -> Result<()> {
    if store.document(Kind::PlaySession, id).is_none() {
        return Err(ApiError::new("programs.sessionNotFound", 404, "Session not found"));
    }
    store.apply(vec![Change::Delete(Kind::PlaySession, id.to_string())])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store_with_program(process: &str) -> Store {
        let mut store = Store::in_memory().unwrap();
        let body = json!({ "path": format!("/games/{process}"), "media": { "title": { "contentTitleNative": "ゲーム" } } });
        link(&mut store, "vn", "v1", &body).unwrap();
        store
    }

    #[test]
    fn reads_links_and_file_names() {
        assert!(is_link("steam://rungameid/123"));
        assert!(!is_link("file:///C:/game.exe") && !is_link("C:\\games\\game.exe"));
        assert_eq!(file_name("C:\\Games\\Game.exe"), "Game.exe");
        let mut store = Store::in_memory().unwrap();
        let relative = link(&mut store, "vn", "v1", &json!({ "path": "game.exe" }));
        assert!(relative.is_err());
        let without_name = link(&mut store, "game", "1", &json!({ "path": "steam://rungameid/1" }));
        assert!(without_name.is_err(), "a tracked link needs a file name");
        let program = link(&mut store, "game", "1", &json!({ "path": "steam://rungameid/1", "processName": "C:\\x\\Game.EXE" }));
        assert_eq!(program.unwrap()["processName"], "game.exe");
    }

    #[test]
    fn counts_focus_and_ends_sessions() {
        let mut store = store_with_program("game.exe");
        let mut tracker = Tracker::default();
        let start = Utc::now();
        for second in 0..90 {
            tracker.step(&mut store, Some("GAME.EXE"), start + Duration::seconds(second), 1.0).unwrap();
        }
        tracker.step(&mut store, Some("other.exe"), start + Duration::seconds(90), 1.0).unwrap();
        let sessions = tracker.sessions(&store);
        assert_eq!((sessions.len(), &sessions[0]["seconds"], &sessions[0]["open"]), (1, &json!(90), &json!(true)));
        assert_eq!(sessions[0]["media"]["title"]["contentTitleNative"], "ゲーム");

        let later = start + Duration::minutes(SESSION_GAP_MINUTES + 2);
        tracker.step(&mut store, None, later, 1.0).unwrap();
        let sessions = tracker.sessions(&store);
        assert_eq!((&sessions[0]["seconds"], &sessions[0]["open"]), (&json!(90), &json!(false)));

        // The next focus starts a new session.
        tracker.step(&mut store, Some("game.exe"), later, 1.0).unwrap();
        assert_eq!(tracker.sessions(&store).len(), 2);
    }

    #[test]
    fn drops_short_and_discarded_sessions() {
        let mut store = store_with_program("game.exe");
        let mut tracker = Tracker::default();
        let start = Utc::now();
        tracker.step(&mut store, Some("game.exe"), start, 30.0).unwrap();
        tracker.step(&mut store, None, start + Duration::minutes(SESSION_GAP_MINUTES + 1), 1.0).unwrap();
        assert!(tracker.sessions(&store).is_empty(), "a session under a minute is deleted");

        tracker.step(&mut store, Some("game.exe"), start, 120.0).unwrap();
        let id = text(&tracker.sessions(&store)[0]["_id"]);
        discard_session(&mut store, &id).unwrap();
        tracker.step(&mut store, Some("game.exe"), start + Duration::seconds(1), 1.0).unwrap();
        let sessions = tracker.sessions(&store);
        assert_eq!((sessions.len(), &sessions[0]["seconds"]), (1, &json!(1)), "the discarded time does not return");
    }

    #[test]
    fn prefers_the_last_launched_program() {
        let mut store = store_with_program("emulator.exe");
        let body = json!({ "path": "/games/emulator.exe" });
        link(&mut store, "game", "g2", &body).unwrap();
        let mut program = read(&store, "game", "g2").unwrap();
        program["launchedAt"] = json!(date_text(&Utc::now()));
        store.apply(vec![Change::Put(Kind::Program, key("game", "g2"), program)]).unwrap();
        assert_eq!(program_of(&store, "emulator.exe").unwrap()["mediaId"], "g2");
        link(&mut store, "game", "g2", &json!({ "path": "/games/emulator.exe", "track": false })).unwrap();
        assert_eq!(program_of(&store, "emulator.exe").unwrap()["mediaId"], "v1");
    }
}
