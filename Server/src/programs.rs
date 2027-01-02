//! Programs on this computer that open a title, and the time that they had the focus.
//! A play session is not a log. The user logs it with the log form or discards it.
use std::collections::HashMap;
use std::path::Path;
use std::process::Command;

use chrono::{DateTime, Duration, Utc};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::covers;
use crate::detection;
use crate::error::{ApiError, Result};
use crate::foreground::Focus;
use crate::insights::has_speed;
use crate::languages;
use crate::library_entries;
use crate::log::{date_text, new_id, parse_date, Log, LOG_TYPES};
use crate::media;
use crate::meikipop;
use crate::shortcut;
use crate::store::{Change, Kind, Store};
use crate::xp;

/// A session ends when its program has not had the focus for this time.
pub const SESSION_GAP_MINUTES: i64 = 10;
/// The time without keyboard or mouse input after which the focus does not count.
pub const IDLE_SECONDS: u64 = 5 * 60;
/// A shorter session is deleted when it ends.
const MIN_SESSION_SECONDS: f64 = 60.0;
const SAVE_EVERY_SECONDS: i64 = 30;
/// A detected game shows after this much focus, so a short look at a window shows nothing.
const DETECT_AFTER_SECONDS: f64 = 60.0;
/// A detection that nobody confirms goes away after this time without focus. The user can link a game
/// some days after the first play.
const DETECTION_DAYS: i64 = 3;
const MAX_TEXT: usize = 2048;
/// The most characters that one request can add. A reader needs hours for them.
const MAX_CHARACTERS: u64 = 100_000;

/// The characters of a session are kept for each part of this many seconds with the focus.
pub const PART_SECONDS: f64 = 300.0;
/// The live speed counts this many parts and the one that runs now.
const LIVE_PARTS: usize = 3;
/// The logs of a title that give its usual speed, newest first, and the minutes that they need together.
const USUAL_LOGS: usize = 10;
const USUAL_MINUTES: f64 = 60.0;
/// The tracker steps every second. A program without a step for this time has no focus now.
const COUNTS_NOW_SECONDS: i64 = 3;

/// The type of a program without a title of the database. The user gives its name and log type.
pub const CUSTOM: &str = "custom";
const MAX_NAME: usize = 200;
const MAX_SAVE_FILES: usize = 200;

pub fn key(kind: &str, id: &str) -> String {
    format!("{kind}:{id}")
}

pub(crate) fn text(value: &Value) -> String {
    value.as_str().unwrap_or_default().trim().chars().take(MAX_TEXT).collect()
}

/// A link such as `steam://rungameid/1234`. Other programs open it.
pub fn is_link(path: &str) -> bool {
    path.split_once("://").is_some_and(|(scheme, rest)| {
        !rest.is_empty()
            && scheme.len() > 1
            && scheme.chars().all(|c| c.is_ascii_alphanumeric() || "+-.".contains(c))
            && !scheme.eq_ignore_ascii_case("file")
    })
}

pub fn file_name(path: &str) -> &str {
    path.rsplit(['\\', '/']).next().unwrap_or(path)
}

/// The title fields that the screens show, so a program works when the title is not stored.
pub(crate) fn media_snapshot(kind: &str, id: &str, body: &Value) -> Value {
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
        "isAdultImage": body["media"]["isAdultImage"].as_bool(),
    })
}

pub fn list(store: &Store) -> Vec<Value> {
    let mut programs: Vec<Value> =
        store.documents(Kind::Program).cloned().map(|program| with_language(store, program)).collect();
    programs.sort_by(|a, b| text(&b["launchedAt"]).cmp(&text(&a["launchedAt"])));
    programs
}

pub fn read(store: &Store, kind: &str, id: &str) -> Option<Value> {
    store.document(Kind::Program, &key(kind, id)).cloned()
}

/// Adds the language and the current cover to the title of a program, an entry of the library, or a session.
pub(crate) fn with_language(store: &Store, mut item: Value) -> Value {
    let title = item["type"].as_str().zip(item["mediaId"].as_str());
    let language = title.and_then(|(kind, id)| languages::to_show(store, kind, id));
    let cover = title.map(|(kind, id)| covers::current(store, kind, id, &item["media"]["contentImage"]));
    let own = title.and_then(|(kind, id)| covers::of(store, kind, id)).map(|record| record["isAdult"] == true);
    let known = title.and_then(|(kind, id)| store.known(id, kind)).and_then(|media| media["isAdultImage"].as_bool());
    // An old program has no mark of the cover. The mark of the work then hides it.
    let copy = &item["media"];
    let is_adult_cover = own.or(known).or(copy["isAdultImage"].as_bool()).unwrap_or(copy["isAdult"] == true);
    item["media"]["isAdultImage"] = json!(is_adult_cover);
    item["media"]["originalLanguage"] = json!(language);
    if let Some(cover) = cover {
        item["media"]["contentImage"] = cover;
    }
    // A VN keeps the mark of the work, as in `covers::show`.
    if let Some(own) = own.filter(|_| item["type"] != "vn") {
        item["media"]["isAdult"] = json!(own);
    }
    item
}

/// A custom program has the name that the user gave in place of a title.
pub(crate) fn custom_snapshot(id: &str, body: &Value) -> Result<(Value, String)> {
    let name: String = text(&body["name"]).chars().take(MAX_NAME).collect();
    if name.is_empty() {
        return Err(ApiError::new("programs.nameRequired", 400, "Enter a name for the program"));
    }
    let log_type = body["logType"].as_str().unwrap_or("other");
    if !LOG_TYPES.contains(&log_type) {
        return Err(ApiError::invalid("Invalid log type"));
    }
    let media = json!({
        "contentId": id,
        "type": CUSTOM,
        "title": { "contentTitleNative": name, "contentTitleEnglish": "", "contentTitleRomaji": "" },
        "contentImage": "",
        "isAdult": false,
    });
    Ok((media, log_type.to_string()))
}

/// Adds a program with a name of the user, without a title of the database.
pub fn add_custom(store: &mut Store, body: &Value) -> Result<Value> {
    let (media, _) = custom_snapshot("", body)?;
    let id = library_entries::id_for_name(store, &text(&media["title"]["contentTitleNative"]));
    link(store, CUSTOM, &id, body)
}

/// The save files that the owner chose, each one once.
fn chosen_files(files: &[Value]) -> Result<Vec<String>> {
    let mut chosen: Vec<String> = Vec::new();
    for file in files.iter().map(|file| file.as_str().unwrap_or_default().trim().trim_matches('"')) {
        if file.is_empty() || chosen.iter().any(|old| old.to_lowercase() == file.to_lowercase()) {
            continue;
        }
        let path = Path::new(file);
        if !path.is_absolute() || path.file_name().is_none() || path.is_dir() {
            let message = format!("{file} is not the full path of a file");
            return Err(ApiError::new("programs.invalidSaveFile", 400, message).params(json!({ "path": file })));
        }
        chosen.push(file.into());
    }
    if chosen.len() > MAX_SAVE_FILES {
        let message = format!("Choose {MAX_SAVE_FILES} files or fewer, or the folder of the saves");
        return Err(ApiError::new("programs.tooManySaveFiles", 400, message).params(json!({ "max": MAX_SAVE_FILES })));
    }
    Ok(chosen)
}

/// Links a program to a title or a name, and adds its entry to the library.
pub fn link(store: &mut Store, kind: &str, id: &str, body: &Value) -> Result<Value> {
    if !(media::TYPES.contains(&kind) || kind == CUSTOM) || id.trim().is_empty() {
        return Err(ApiError::invalid("Invalid media"));
    }
    let program_key = key(kind, id);
    let old = read(store, kind, id);
    let entry = old.as_ref().map_or(program_key.as_str(), library_entries::key_of).to_string();
    // The library knows the title of an entry, so a request can have only the program.
    let known = library_entries::active(store, &entry).or(old.as_ref());
    let (media, log_type) = match known {
        Some(known) if body["name"].is_null() && !body["media"].is_object() => (known["media"].clone(), known["logType"].clone()),
        _ if kind == CUSTOM => custom_snapshot(id, body).map(|(media, log_type)| (media, Value::from(log_type)))?,
        _ => (media_snapshot(kind, id, body), Value::Null),
    };
    let program = build(&program_key, &entry, media, log_type, old.as_ref(), body)?;
    let changes = vec![library_entries::after_link(store, &program, old.is_none()), Change::Put(Kind::Program, program_key, program.clone())];
    store.apply(changes)?;
    Ok(program)
}

/// The record of a program from the fields of a request. `entry` is the key of its entry in the library.
pub fn build(program_key: &str, entry: &str, media: Value, log_type: Value, old: Option<&Value>, body: &Value) -> Result<Value> {
    let (kind, id) = program_key.split_once(':').unwrap_or_default();
    let path = text(&body["path"]);
    let path = path.trim_matches('"').to_string();
    let link = is_link(&path);
    if path.is_empty() || (!link && !Path::new(&path).is_absolute()) {
        return Err(ApiError::new("programs.invalidPath", 400, "Enter the full path of the program or a link"));
    }
    let mut process = file_name(&text(&body["processName"])).to_lowercase();
    // A shortcut and a script start another program, and only that program gets the focus.
    if process.is_empty() || shortcut::is_starter(&process) {
        process = match file_name(&path) {
            _ if link => String::new(),
            name if shortcut::is_starter(name) => shortcut::program_of(&path).unwrap_or_default().to_lowercase(),
            name => name.to_lowercase(),
        };
    }
    let track = body["track"].as_bool().unwrap_or(true);
    if track && process.is_empty() {
        let message = "Enter the file name of the program to track it, such as game.exe";
        return Err(ApiError::new("programs.processRequired", 400, message));
    }
    let folder = |field: &str| match body[field].as_str().map(|folder| folder.trim().trim_matches('"')) {
        Some("") => Ok(Some(Value::Null)),
        Some(folder) if !Path::new(folder).is_absolute() => {
            Err(ApiError::new("programs.invalidFolder", 400, "Enter the full path of the folder"))
        }
        Some(folder) => Ok(Some(json!(folder.chars().take(MAX_TEXT).collect::<String>()))),
        None => Ok(None),
    };
    // A request without a folder keeps the old one. The folder of the game goes when the program moved.
    let game_folder = folder("folder")?
        .unwrap_or_else(|| old.filter(|old| old["path"] == path.as_str()).map_or(Value::Null, |old| old["folder"].clone()));
    let saves_folder = folder("savesFolder")?.unwrap_or_else(|| old.map_or(Value::Null, |old| old["savesFolder"].clone()));
    let saves_files = match body["savesFiles"].as_array() {
        Some(files) => json!(chosen_files(files)?),
        None => old.map_or_else(|| json!([]), |old| json!(old["savesFiles"].as_array().cloned().unwrap_or_default())),
    };
    // It is on for each new program, as the owner decided.
    let meikipop = body["meikipop"].as_bool().unwrap_or_else(|| old.is_none_or(|old| old["meikipop"] != false));
    Ok(json!({
        "_id": program_key,
        "mediaId": id,
        "type": kind,
        "entry": entry,
        "path": path,
        "folder": game_folder,
        "savesFolder": saves_folder,
        "savesFiles": saves_files,
        "arguments": text(&body["arguments"]),
        "meikipop": meikipop,
        "processName": process,
        "track": track,
        "media": media,
        "logType": log_type,
        "createdAt": old.map_or_else(|| json!(date_text(&Utc::now())), |old| old["createdAt"].clone()),
        "launchedAt": old.map_or(Value::Null, |old| old["launchedAt"].clone()),
    }))
}

/// Turns the start of meikipop with a program on or off.
pub fn set_meikipop(store: &mut Store, kind: &str, id: &str, is_on: bool) -> Result<Value> {
    let mut program = read(store, kind, id).ok_or_else(not_linked)?;
    program["meikipop"] = json!(is_on);
    store.apply(vec![Change::Put(Kind::Program, key(kind, id), program.clone())])?;
    Ok(program)
}

/// Takes a program off this computer. Its entry stays in the library.
pub fn unlink(store: &mut Store, kind: &str, id: &str) -> Result<()> {
    store.apply(vec![Change::Delete(Kind::Program, key(kind, id))])
}

/// The folder of the game: the one that the owner chose, or else the one of the program. A link has none,
/// and a program directly on a drive does not own the whole drive.
pub fn folder_of(program: &Value) -> Option<String> {
    if let Some(folder) = program["folder"].as_str() {
        return Some(folder.into());
    }
    let path = program["path"].as_str().filter(|path| !is_link(path))?;
    let folder = Path::new(path).parent().filter(|folder| folder.parent().is_some())?;
    Some(folder.display().to_string())
}

/// Shows the folder of a game in the file manager of the system.
pub fn open_folder(program: &Value) -> Result<()> {
    let folder = folder_of(program).unwrap_or_default();
    if !Path::new(&folder).is_dir() {
        let message = format!("{folder} does not exist");
        return Err(ApiError::new("programs.missing", 404, message).params(json!({ "path": folder })));
    }
    show_folder(&folder).map_err(failed)
}

#[cfg(windows)]
fn show_folder(folder: &str) -> std::io::Result<()> {
    use std::os::windows::process::CommandExt;
    // Explorer reads a comma as the end of the path when there are no quotes.
    Command::new("explorer.exe").raw_arg(format!("\"{folder}\"")).spawn().map(drop)
}

#[cfg(not(windows))]
fn show_folder(folder: &str) -> std::io::Result<()> {
    open_link(folder)
}

pub fn not_linked() -> ApiError {
    ApiError::new("programs.notFound", 404, "No program is linked to this title")
}

/// The visible windows of other programs, for the user to pick one. Programs that are linked come last.
pub fn open_windows(store: &Store, windows: Vec<Focus>) -> Vec<Value> {
    let mut list: Vec<(bool, Value)> = windows
        .into_iter()
        .filter(|window| !window.process.eq_ignore_ascii_case("nihongotracker.exe"))
        .map(|window| {
            let linked = program_of(store, &window).map(|program| program["_id"].clone());
            let item = json!({
                "process": window.process,
                "path": window.path,
                "title": window.title,
                "query": detection::search_text(&window.title),
                "linked": linked,
            });
            (linked.is_some(), item)
        })
        .collect();
    list.sort_by_key(|(linked, _)| *linked);
    list.into_iter().map(|(_, item)| item).collect()
}

/// Starts the program and records the time, so the tracker prefers it when programs share a file name.
pub fn launch(store: &mut Store, kind: &str, id: &str) -> Result<Value> {
    let mut program = read(store, kind, id).ok_or_else(not_linked)?;
    check(&text(&program["path"]))?;
    // The game starts last, so it gets the focus.
    // Without the path of meikipop, this computer has none, and that is no problem.
    let problem = meikipop::path(store).filter(|_| program["meikipop"] != false).and_then(|path| meikipop::start(&path));
    start(&program)?;
    program["launchedAt"] = json!(date_text(&Utc::now()));
    store.apply(vec![Change::Put(Kind::Program, key(kind, id), program.clone())])?;
    program["meikipopError"] = json!(problem);
    Ok(program)
}

fn check(path: &str) -> Result<()> {
    if is_link(path) || Path::new(path).is_file() {
        return Ok(());
    }
    let message = format!("{path} does not exist");
    Err(ApiError::new("programs.missing", 404, message).params(json!({ "path": path })))
}

/// Keeps the path of a program that the app starts, as the value `name` of this computer. An empty text removes it.
pub(crate) fn set_path(store: &mut Store, name: &str, path: &str) -> Result<()> {
    let path = path.trim().trim_matches('"');
    if path.is_empty() {
        return store.set_sync_info(&[(name, None)]);
    }
    if !Path::new(path).is_absolute() || !Path::new(path).is_file() {
        let message = format!("{path} does not exist");
        return Err(ApiError::new("programs.missing", 404, message).params(json!({ "path": path })));
    }
    store.set_sync_info(&[(name, Some(path))])
}

fn failed(error: std::io::Error) -> ApiError {
    let error = error.to_string();
    ApiError::new("programs.launchFailed", 500, format!("The program did not start: {error}"))
        .params(json!({ "error": error }))
}

fn start(program: &Value) -> Result<()> {
    let path = text(&program["path"]);
    if is_link(&path) {
        return open_link(&path).map_err(failed);
    }
    start_file(&path, &text(&program["arguments"]))
}

/// Starts a program file in its own folder.
pub fn start_file(path: &str, arguments: &str) -> Result<()> {
    check(path)?;
    let file = Path::new(path);
    let mut command = Command::new(file);
    if let Some(folder) = file.parent() {
        command.current_dir(folder);
    }
    add_arguments(&mut command, arguments);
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

fn same_path(a: &str, b: &str) -> bool {
    a.replace('/', "\\").eq_ignore_ascii_case(&b.replace('/', "\\"))
}

/// Tells whether a program is the focused one. Many engines name their file `game.exe`, so a program
/// that tracks its own file must also have the same path. A launcher or a link tracks another
/// program, so only the file name counts for it.
fn is_focused(program: &Value, focus: &Focus) -> bool {
    let process = text(&program["processName"]);
    if program["track"] == false || !process.eq_ignore_ascii_case(&focus.process) {
        return false;
    }
    let path = text(&program["path"]);
    let tracks_own_file = !is_link(&path) && file_name(&path).eq_ignore_ascii_case(&process);
    !tracks_own_file || focus.path.is_empty() || same_path(&path, &focus.path)
}

/// The file that the tracker looks for. It has a path only when the program tracks its own file.
pub fn tracked_file(program: &Value) -> Focus {
    let (process, path) = (text(&program["processName"]), text(&program["path"]));
    let tracks_own_file = !is_link(&path) && file_name(&path).eq_ignore_ascii_case(&process);
    Focus { process, path: if tracks_own_file { path } else { String::new() }, ..Focus::default() }
}

/// Finds the program of the focused window. When programs match, the last launched one wins.
pub fn program_of<'a>(store: &'a Store, focus: &Focus) -> Option<&'a Value> {
    store
        .documents(Kind::Program)
        .filter(|program| is_focused(program, focus))
        .max_by(|a, b| text(&a["launchedAt"]).cmp(&text(&b["launchedAt"])))
}

/// Tells whether a program is linked to the focused window.
pub fn is_linked(store: &Store, focus: &Focus) -> bool {
    program_of(store, focus).is_some()
}

/// The ID of a detection: the lowercase path, or the file name without a path.
pub fn program_id(focus: &Focus) -> String {
    normal_id(if focus.path.is_empty() { &focus.process } else { &focus.path })
}

fn normal_id(id: &str) -> String {
    id.trim().replace('/', "\\").to_lowercase()
}

/// A focused window that looks like a game and has no linked program.
#[derive(Clone)]
struct Detection {
    focus: Focus,
    engine: Option<&'static str>,
    seconds: f64,
    characters: u64,
    /// None while nobody counts them.
    lookups: Option<u64>,
    /// The user does not want to see it. It then stays saved, and its time does not count.
    ignored: bool,
    first_seen: DateTime<Utc>,
    last_seen: DateTime<Utc>,
}

impl Detection {
    fn json(&self, id: &str) -> Value {
        json!({
            "_id": id,
            "process": self.focus.process,
            "path": self.focus.path,
            "title": self.focus.title,
            "query": detection::search_text(&self.focus.title),
            "engine": self.engine,
            "seconds": self.seconds.floor() as i64,
            "firstSeenAt": date_text(&self.first_seen),
            "lastSeenAt": date_text(&self.last_seen),
        })
    }

    /// The saved form, so a restart of the app keeps the time.
    fn saved(&self) -> Value {
        json!({
            "process": self.focus.process,
            "path": self.focus.path,
            "title": self.focus.title,
            "class": self.focus.class,
            "seconds": self.seconds,
            "characters": self.characters,
            "lookups": self.lookups,
            "ignored": self.ignored,
            "firstSeenAt": date_text(&self.first_seen),
            "lastSeenAt": date_text(&self.last_seen),
        })
    }

    fn read(saved: &Value) -> Option<Self> {
        let date = |field: &str| saved[field].as_str().and_then(parse_date);
        let focus = Focus {
            process: text(&saved["process"]),
            path: text(&saved["path"]),
            title: text(&saved["title"]),
            class: text(&saved["class"]),
            idle_seconds: 0,
        };
        Some(Self {
            engine: detection::engine(&focus),
            focus,
            seconds: seconds(saved),
            characters: saved["characters"].as_u64().unwrap_or(0),
            lookups: saved["lookups"].as_u64(),
            ignored: saved["ignored"] == true,
            first_seen: date("firstSeenAt")?,
            last_seen: date("lastSeenAt")?,
        })
    }
}

/// Counts the time of the focused program. One step comes about every second.
#[derive(Default)]
pub struct Tracker {
    /// The open sessions by program, newer than the saved copies by at most `SAVE_EVERY_SECONDS`.
    open: HashMap<String, Value>,
    saved_at: Option<DateTime<Utc>>,
    loaded: bool,
    /// Games without a program, by `program_id`. The store has the ones that the user can see, older
    /// by at most `SAVE_EVERY_SECONDS`.
    detected: HashMap<String, Detection>,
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

/// The characters of each part of a session. A session of an older version has none.
fn parts(session: &Value) -> Vec<u64> {
    session["parts"].as_array().map_or_else(Vec::new, |parts| parts.iter().map(|part| part.as_u64().unwrap_or(0)).collect())
}

/// Adds characters to the part that runs now.
fn add_to_part(session: &mut Value, characters: u64) {
    let mut parts = parts(session);
    let now = (seconds(session) / PART_SECONDS) as usize;
    if parts.len() <= now {
        parts.resize(now + 1, 0);
    }
    parts[now] += characters;
    session["parts"] = json!(parts);
}

/// The characters per hour of the last 15 to 20 minutes. The parts before the first characters do not
/// count, because the texthooker did not run then. The first minutes give no steady number.
fn live_speed(session: &Value) -> Option<i64> {
    let parts = parts(session);
    let seconds = seconds(session);
    let now = (seconds / PART_SECONDS) as usize;
    let first = parts.iter().position(|part| *part > 0)?.max(now.saturating_sub(LIVE_PARTS));
    let time = seconds - first as f64 * PART_SECONDS;
    if time < PART_SECONDS {
        return None;
    }
    let characters: u64 = parts.iter().skip(first).sum();
    Some((characters as f64 / time * 3600.0).round() as i64)
}

/// The usual characters per hour in the title of a session, and if they come from its own logs. A
/// new title gives the usual speed of its type and language.
fn usual_speed(store: &Store, session: &Value) -> Option<(f64, bool)> {
    let id = session["mediaId"].as_str().unwrap_or_default();
    let is_custom = session["type"] == CUSTOM;
    let mut logs: Vec<&Log> =
        store.logs().filter(|log| !is_custom && log.media_id.as_deref() == Some(id) && has_speed(log)).collect();
    logs.sort_by_key(|log| std::cmp::Reverse(log.date));
    logs.truncate(USUAL_LOGS);
    let minutes: f64 = logs.iter().filter_map(|log| log.time).sum();
    if minutes >= USUAL_MINUTES {
        let characters: f64 = logs.iter().filter_map(|log| log.chars).sum();
        return Some((characters / minutes * 60.0, true));
    }
    let kind = if is_custom { session["logType"].as_str()? } else { session["type"].as_str()? };
    let title = (!is_custom).then_some(id);
    let language = languages::for_new_log(store, title, title.and_then(|id| store.known(id, kind)));
    Some((xp::title_reading_speed(store, kind, &language)?, false))
}

impl Tracker {
    /// Adds `step` seconds to the program of the focused window. `None` means that no window counts,
    /// for example because the user is away.
    pub fn step(&mut self, store: &mut Store, focus: Option<&Focus>, now: DateTime<Utc>, step: f64) -> Result<()> {
        if !self.loaded {
            self.loaded = true;
            for session in store.documents(Kind::PlaySession).filter(|session| session["open"] == true) {
                self.open.insert(text(&session["program"]), session.clone());
            }
            for id in store.document_ids(Kind::DetectedGame) {
                let found = store.document(Kind::DetectedGame, id).and_then(Detection::read);
                self.detected.extend(found.map(|found| (id.to_string(), found)));
            }
        }
        // A discarded or logged session is gone from the store. Its time must not come back.
        self.open.retain(|_, session| store.document(Kind::PlaySession, &text(&session["_id"])).is_some());

        let mut changes = Vec::new();
        // End old sessions first. After a sleep of the computer, the focus must start a new session.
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

        let program = focus.and_then(|focus| program_of(store, focus));
        if let (None, Some(focus)) = (program, focus) {
            self.detect(focus, now, step);
        }
        // A linked program is not ignored anymore, also after the user unlinks it.
        if let (Some(_), Some(focus)) = (program, focus) {
            let id = program_id(focus);
            if self.detected.get(&id).is_some_and(|found| found.ignored) {
                self.detected.remove(&id);
            }
        }
        if let Some(program) = program {
            let program_key = text(&program["_id"]);
            let session = self.open.entry(program_key.clone()).or_insert_with(|| {
                let session = json!({
                    "_id": new_id(),
                    "program": program_key,
                    "mediaId": program["mediaId"],
                    "type": program["type"],
                    "media": program["media"],
                    "logType": program["logType"],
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

        self.detected.retain(|_, found| found.ignored || now - found.last_seen < Duration::days(DETECTION_DAYS));
        let gone = store.document_ids(Kind::DetectedGame).filter(|id| !self.detected.contains_key(*id));
        changes.extend(gone.map(|id| Change::Delete(Kind::DetectedGame, id.to_string())));

        let due = self.saved_at.is_none_or(|saved| now - saved >= Duration::seconds(SAVE_EVERY_SECONDS));
        if due {
            self.saved_at = Some(now);
            changes.extend(self.open.values().map(|session| {
                Change::Put(Kind::PlaySession, text(&session["_id"]), shown(session))
            }));
            changes.extend(self.changed_detections(store));
        }
        if changes.is_empty() {
            return Ok(());
        }
        store.apply(changes)
    }

    /// Takes the time of a log off its session. The time that came after the log form opened stays in a new session.
    pub fn take_logged(&mut self, store: &mut Store, id: &str, logged: &Logged) -> Result<()> {
        let open = self.open.iter().find(|(_, session)| session["_id"] == id).map(|(program, _)| program.clone());
        let session = open.as_ref().and_then(|program| self.open.get(program)).or_else(|| store.document(Kind::PlaySession, id));
        let rest = session.and_then(|session| rest_of(session, logged));
        discard_session(store, id)?;
        let Some(rest) = rest else { return Ok(()) };
        store.apply(vec![Change::Put(Kind::PlaySession, text(&rest["_id"]), shown(&rest))])?;
        if let Some(program) = open {
            self.open.insert(program, rest);
        }
        Ok(())
    }

    /// Tells if the step at `now` counted for a program.
    pub fn counted(&self, now: DateTime<Utc>) -> bool {
        self.open.values().any(|session| session["lastSeenAt"] == date_text(&now))
    }

    /// Saves the open sessions, for example before the server stops.
    pub fn save(&mut self, store: &mut Store) -> Result<()> {
        let mut changes: Vec<Change> = self
            .open
            .values()
            .filter(|session| store.document(Kind::PlaySession, &text(&session["_id"])).is_some())
            .map(|session| Change::Put(Kind::PlaySession, text(&session["_id"]), shown(session)))
            .collect();
        changes.extend(self.changed_detections(store));
        store.apply(changes)
    }

    /// The detections that the user can see and that changed since the last save.
    fn changed_detections(&self, store: &Store) -> Vec<Change> {
        let shown = self.detected.iter().filter(|(_, found)| found.seconds >= DETECT_AFTER_SECONDS);
        let all = shown.map(|(id, found)| (id, found.saved()));
        all.filter(|(id, saved)| store.document(Kind::DetectedGame, id) != Some(saved))
            .map(|(id, saved)| Change::Put(Kind::DetectedGame, id.clone(), saved))
            .collect()
    }

    /// The sessions, newest first, with the current time of the open ones.
    pub fn sessions(&self, store: &Store) -> Vec<Value> {
        let current: HashMap<String, &Value> =
            self.open.values().map(|session| (text(&session["_id"]), session)).collect();
        let mut sessions: Vec<Value> = store
            .documents(Kind::PlaySession)
            .map(|session| shown(current.get(&text(&session["_id"])).copied().unwrap_or(session)))
            .map(|session| with_language(store, session))
            .collect();
        sessions.sort_by(|a, b| text(&b["startedAt"]).cmp(&text(&a["startedAt"])));
        sessions
    }

    /// The open session that had the focus last. `counts` tells if its time runs now, and `speed` is
    /// the reading speed of the last minutes. With a speed comes the usual one of the title.
    pub fn current(&self, store: &Store, now: DateTime<Utc>) -> Option<Value> {
        let open = self.open.values().filter(|session| store.document(Kind::PlaySession, &text(&session["_id"])).is_some());
        Some(view(store, open.max_by_key(|session| last_seen(session))?, now))
    }

    /// The open session of a game that runs. Without one, for example after its log, the time is 0 and the
    /// ID is null.
    pub fn of_game(&self, store: &Store, program: &str, now: DateTime<Utc>) -> Option<Value> {
        let open = self.open.get(program).filter(|session| store.document(Kind::PlaySession, &text(&session["_id"])).is_some());
        if let Some(session) = open {
            return Some(view(store, session, now));
        }
        let program = store.document(Kind::Program, program)?;
        let empty = json!({
            "_id": null,
            "program": program["_id"],
            "mediaId": program["mediaId"],
            "type": program["type"],
            "media": program["media"],
            "logType": program["logType"],
            "seconds": 0,
            "open": false,
        });
        Some(view(store, &empty, now))
    }
}

/// A session with its live numbers.
fn view(store: &Store, session: &Value, now: DateTime<Utc>) -> Value {
    let counts = last_seen(session).is_some_and(|seen| now - seen <= Duration::seconds(COUNTS_NOW_SECONDS));
    let mut current = with_language(store, shown(session));
    current["counts"] = json!(counts);
    let speed = live_speed(session);
    current["speed"] = json!(speed);
    // The usual speed reads all logs, so it waits until there is something to compare.
    if let Some((usual, of_title)) = speed.and_then(|_| usual_speed(store, session)) {
        current["usualSpeed"] = json!({ "speed": usual.round() as i64, "ofTitle": of_title });
    }
    current
}

impl Tracker {
    fn detect(&mut self, focus: &Focus, now: DateTime<Utc>, step: f64) {
        let id = program_id(focus);
        if !detection::looks_like_game(focus) {
            return;
        }
        let found = self.detected.entry(id).or_insert_with(|| Detection {
            focus: focus.clone(),
            engine: detection::engine(focus),
            seconds: 0.0,
            characters: 0,
            lookups: None,
            ignored: false,
            first_seen: now,
            last_seen: now,
        });
        if found.ignored {
            return;
        }
        // The title can change with the chapter. The newest one is the best search text.
        found.focus.title.clone_from(&focus.title);
        found.seconds += step.max(0.0);
        found.last_seen = now;
    }

    /// Adds the characters that a texthooker read in the program at `path`, and the words that the
    /// user looked up when it counts them (`lookups`). They go to the open session or detection of the program. Returns false when there is none. This makes no log.
    pub fn add_characters(&mut self, store: &Store, body: &Value) -> Result<bool> {
        let path = text(&body["path"]);
        let characters = body["characters"].as_u64().unwrap_or(0);
        let lookups = body["lookups"].as_u64();
        let is_empty = characters == 0 && lookups.unwrap_or(0) == 0;
        let is_number = |field: &str| body[field].is_null() || body[field].is_u64();
        let is_wrong = !is_number("characters") || !is_number("lookups");
        if path.is_empty() || is_empty || is_wrong || characters.max(lookups.unwrap_or(0)) > MAX_CHARACTERS {
            return Err(ApiError::invalid("Invalid path or character count"));
        }
        let focus = Focus { process: file_name(&path).into(), path, ..Focus::default() };
        if let Some(program) = program_of(store, &focus) {
            let Some(session) = self.open.get_mut(&text(&program["_id"])) else { return Ok(false) };
            // A logged or discarded session is gone from the store.
            if store.document(Kind::PlaySession, &text(&session["_id"])).is_none() {
                return Ok(false);
            }
            if characters > 0 {
                session["characters"] = json!(session["characters"].as_u64().unwrap_or(0) + characters);
                add_to_part(session, characters);
            }
            if let Some(lookups) = lookups {
                session["lookups"] = json!(session["lookups"].as_u64().unwrap_or(0) + lookups);
            }
            return Ok(true);
        }
        let found = self.detected.get_mut(&program_id(&focus)).filter(|found| !found.ignored);
        let Some(found) = found else { return Ok(false) };
        found.characters += characters;
        found.lookups = lookups.map(|lookups| lookups + found.lookups.unwrap_or(0)).or(found.lookups);
        Ok(true)
    }

    /// The games without a program that had the focus long enough, newest first.
    pub fn detected(&self) -> Vec<Value> {
        self.detections(false)
    }

    /// The games that the user ignored, newest first.
    pub fn ignored(&self) -> Vec<Value> {
        self.detections(true)
    }

    fn detections(&self, ignored: bool) -> Vec<Value> {
        let mut found: Vec<(&String, &Detection)> = self
            .detected
            .iter()
            .filter(|(_, found)| found.seconds >= DETECT_AFTER_SECONDS && found.ignored == ignored)
            .collect();
        found.sort_by_key(|(_, found)| std::cmp::Reverse(found.last_seen));
        found.into_iter().map(|(id, found)| found.json(id)).collect()
    }

    /// Hides a detection, or shows it again. A detection that is gone needs no change.
    pub fn set_ignored(&mut self, store: &mut Store, id: &str, ignored: bool) -> Result<()> {
        let id = normal_id(id);
        let Some(mut found) = self.detected.get(&id).cloned() else {
            return Ok(());
        };
        found.ignored = ignored;
        store.apply(vec![Change::Put(Kind::DetectedGame, id.clone(), found.saved())])?;
        self.detected.insert(id, found);
        Ok(())
    }

    /// Moves the time of a detection to a play session of the program that the user linked to it.
    pub fn adopt(&mut self, store: &mut Store, id: &str, program: &Value, now: DateTime<Utc>) -> Result<()> {
        let id = normal_id(id);
        let Some(found) = self.detected.get(&id).cloned() else {
            return Ok(());
        };
        if found.seconds < MIN_SESSION_SECONDS {
            self.detected.remove(&id);
            return Ok(());
        }
        let program_key = text(&program["_id"]);
        let open = now - found.last_seen <= Duration::minutes(SESSION_GAP_MINUTES) && !self.open.contains_key(&program_key);
        let session = json!({
            "_id": new_id(),
            "program": program_key,
            "mediaId": program["mediaId"],
            "type": program["type"],
            "media": program["media"],
            "logType": program["logType"],
            "startedAt": date_text(&found.first_seen),
            "lastSeenAt": date_text(&found.last_seen),
            "seconds": found.seconds,
            "characters": found.characters,
            "lookups": found.lookups,
            "open": open,
        });
        store.apply(vec![
            Change::Put(Kind::PlaySession, text(&session["_id"]), shown(&session)),
            Change::Delete(Kind::DetectedGame, id.clone()),
        ])?;
        // After the save, so a failure does not lose the time.
        self.detected.remove(&id);
        if open {
            self.open.insert(program_key, session);
        }
        Ok(())
    }
}

/// The part of a session that a log covers. The log form opens with it, and the time can go on until the save.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Logged {
    pub seconds: Option<f64>,
    pub characters: u64,
    pub lookups: u64,
    pub until: Option<String>,
}

/// What a session has after the part that a log covers. It gets an ID of its own, because the ID of a session is
/// the key of its log. Gives nothing when too little is left.
fn rest_of(session: &Value, logged: &Logged) -> Option<Value> {
    let left = seconds(session) - logged.seconds?;
    if left < if session["open"] == true { 1.0 } else { MIN_SESSION_SECONDS } {
        return None;
    }
    let mut rest = session.clone();
    rest["_id"] = json!(new_id());
    rest["seconds"] = json!(left);
    if let Some(until) = logged.until.as_deref().and_then(parse_date) {
        rest["startedAt"] = json!(date_text(&until));
    }
    for (name, taken) in [("characters", logged.characters), ("lookups", logged.lookups)] {
        if let Some(all) = session[name].as_u64() {
            rest[name] = json!(all.saturating_sub(taken));
        }
    }
    let mut taken = logged.characters;
    let mut parts: Vec<u64> = parts(session)
        .into_iter()
        .map(|part| {
            let from_part = part.min(taken);
            taken -= from_part;
            part - from_part
        })
        .collect();
    let whole = (logged.seconds? / PART_SECONDS) as usize;
    parts.drain(..whole.min(parts.len()));
    if session["parts"].is_array() {
        rest["parts"] = json!(parts);
    }
    Some(rest)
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

    /// Windows needs a drive in a full path.
    fn full(path: &str) -> String {
        if cfg!(windows) { format!("C:{path}") } else { path.into() }
    }

    fn window(process: &str) -> Focus {
        Focus { process: process.into(), path: full(&format!("/games/{process}")), ..Focus::default() }
    }

    fn store_with_program(process: &str) -> Store {
        let mut store = Store::in_memory().unwrap();
        let body = json!({ "path": full(&format!("/games/{process}")), "media": { "title": { "contentTitleNative": "ゲーム" } } });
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
            tracker.step(&mut store, Some(&window("GAME.EXE")), start + Duration::seconds(second), 1.0).unwrap();
        }
        tracker.step(&mut store, Some(&window("other.exe")), start + Duration::seconds(90), 1.0).unwrap();
        let sessions = tracker.sessions(&store);
        assert_eq!((sessions.len(), &sessions[0]["seconds"], &sessions[0]["open"]), (1, &json!(90), &json!(true)));
        assert_eq!(sessions[0]["media"]["title"]["contentTitleNative"], "ゲーム");

        let later = start + Duration::minutes(SESSION_GAP_MINUTES + 2);
        tracker.step(&mut store, None, later, 1.0).unwrap();
        let sessions = tracker.sessions(&store);
        assert_eq!((&sessions[0]["seconds"], &sessions[0]["open"]), (&json!(90), &json!(false)));

        // The next focus starts a new session.
        tracker.step(&mut store, Some(&window("game.exe")), later, 1.0).unwrap();
        assert_eq!(tracker.sessions(&store).len(), 2);
    }

    #[test]
    fn gives_the_session_that_had_the_focus_last() {
        let mut store = store_with_program("game.exe");
        link(&mut store, "vn", "v2", &json!({ "path": full("/games/other.exe") })).unwrap();
        let mut tracker = Tracker::default();
        let start = Utc::now();
        assert!(tracker.current(&store, start).is_none());
        tracker.step(&mut store, Some(&window("game.exe")), start, 60.0).unwrap();
        tracker.step(&mut store, Some(&window("other.exe")), start + Duration::seconds(60), 5.0).unwrap();
        let current = tracker.current(&store, start + Duration::seconds(61)).unwrap();
        assert_eq!((&current["mediaId"], &current["seconds"], &current["counts"]), (&json!("v2"), &json!(5), &json!(true)));
        let current = tracker.current(&store, start + Duration::seconds(90)).unwrap();
        assert_eq!(current["counts"], false);
        discard_session(&mut store, current["_id"].as_str().unwrap()).unwrap();
        assert_eq!(tracker.current(&store, start + Duration::seconds(90)).unwrap()["mediaId"], "v1");
    }

    #[test]
    fn a_game_starts_from_zero_after_its_log() {
        let mut store = store_with_program("game.exe");
        link(&mut store, "vn", "v2", &json!({ "path": full("/games/other.exe") })).unwrap();
        let mut tracker = Tracker::default();
        let start = Utc::now();
        tracker.step(&mut store, Some(&window("other.exe")), start, 300.0).unwrap();
        tracker.step(&mut store, Some(&window("game.exe")), start + Duration::seconds(1), 90.0).unwrap();
        let of_game = |tracker: &Tracker, store: &Store, second: i64| {
            let session = tracker.of_game(store, "vn:v1", start + Duration::seconds(second)).unwrap();
            (session["_id"].is_string(), session["seconds"].as_i64().unwrap(), session["counts"] == true)
        };
        assert_eq!(of_game(&tracker, &store, 2), (true, 90, true));
        // The log page deletes the session after the save.
        let id = text(&tracker.sessions(&store)[0]["_id"]);
        discard_session(&mut store, &id).unwrap();
        assert_eq!(of_game(&tracker, &store, 3), (false, 0, false), "not the time of the other game");
        assert_eq!(tracker.of_game(&store, "vn:v1", start).unwrap()["media"]["title"]["contentTitleNative"], "ゲーム");
        tracker.step(&mut store, Some(&window("game.exe")), start + Duration::seconds(5), 1.0).unwrap();
        assert_eq!(of_game(&tracker, &store, 5), (true, 1, true));
        assert!(tracker.of_game(&store, "vn:gone", start).is_none());
    }

    #[test]
    fn starts_a_new_session_after_a_sleep() {
        let mut store = store_with_program("game.exe");
        let mut tracker = Tracker::default();
        let start = Utc::now();
        tracker.step(&mut store, Some(&window("game.exe")), start, 90.0).unwrap();
        // The game has the focus in the first step after the sleep.
        let awake = start + Duration::hours(9);
        tracker.step(&mut store, Some(&window("game.exe")), awake, 0.0).unwrap();
        tracker.step(&mut store, Some(&window("game.exe")), awake + Duration::seconds(1), 1.0).unwrap();
        let sessions = tracker.sessions(&store);
        assert_eq!(sessions.len(), 2);
        let old = sessions.iter().find(|session| session["open"] == false).unwrap();
        assert_eq!((&old["seconds"], &old["lastSeenAt"]), (&json!(90), &json!(date_text(&start))));
        let new = sessions.iter().find(|session| session["open"] == true).unwrap();
        assert_eq!((&new["seconds"], &new["startedAt"]), (&json!(1), &json!(date_text(&awake))));
    }

    #[test]
    fn adds_characters_to_the_session_of_the_program() {
        let mut store = store_with_program("game.exe");
        let mut tracker = Tracker::default();
        let body = json!({ "path": full("/games/game.exe"), "characters": 120 });
        assert!(!tracker.add_characters(&store, &body).unwrap(), "no session is open");
        let start = Utc::now();
        tracker.step(&mut store, Some(&window("game.exe")), start, 90.0).unwrap();
        assert!(tracker.add_characters(&store, &body).unwrap());
        assert!(tracker.add_characters(&store, &body).unwrap());
        let other = json!({ "path": full("/other/game.exe"), "characters": 5 });
        assert!(!tracker.add_characters(&store, &other).unwrap(), "another game has the same file name");
        assert!(tracker.add_characters(&store, &json!({ "path": full("/games/game.exe"), "characters": -1 })).is_err());

        tracker.step(&mut store, None, start + Duration::minutes(SESSION_GAP_MINUTES + 1), 1.0).unwrap();
        let sessions = tracker.sessions(&store);
        assert_eq!((&sessions[0]["characters"], &sessions[0]["open"]), (&json!(240), &json!(false)));
        assert!(!tracker.add_characters(&store, &body).unwrap(), "the session ended");
        assert_eq!(store.logs().count(), 0);
    }

    #[test]
    fn computes_the_speed_of_the_last_minutes() {
        let session = |seconds: f64, parts: &[u64]| json!({ "seconds": seconds, "parts": parts });
        assert_eq!(live_speed(&json!({ "seconds": 4000.0 })), None, "nobody counted characters");
        assert_eq!(live_speed(&session(299.0, &[500])), None, "the first minutes are not steady");
        assert_eq!(live_speed(&session(600.0, &[1000])), Some(6000));
        // The texthooker started late, and its first part is not over.
        assert_eq!(live_speed(&session(1450.0, &[0, 0, 0, 0, 200])), None);
        assert_eq!(live_speed(&session(1800.0, &[0, 0, 0, 0, 500, 500])), Some(6000));
        // The fast start is long ago.
        assert_eq!(live_speed(&session(2100.0, &[9000, 9000, 9000, 9000, 500, 500, 500])), Some(6000));
        // The reader watched a long scene.
        assert_eq!(live_speed(&session(2100.0, &[9000])), Some(0));
    }

    #[test]
    fn compares_with_the_title_and_then_with_its_type() {
        let mut store = store_with_program("game.exe");
        crate::user::ensure_owner(&mut store, None).unwrap();
        let session = json!({ "type": "vn", "mediaId": "v1" });
        assert_eq!(usual_speed(&store, &session), None);
        let mut count = 0;
        let mut add = |store: &mut Store, media: &str, chars: u64, time: u64| {
            count += 1;
            let log: Log = serde_json::from_value(json!({
                "_id": format!("log-{count}"), "user": "me", "type": "vn", "mediaId": media, "chars": chars, "time": time, "xp": 0,
                "date": format!("2026-03-{count:02}T10:00:00.000Z"),
                "createdAt": "2026-03-01T10:00:00.000Z", "updatedAt": "2026-03-01T10:00:00.000Z",
            }))
            .unwrap();
            store.apply(vec![Change::PutLog(Box::new(log))]).unwrap();
        };
        add(&mut store, "v2", 12_000, 60);
        add(&mut store, "v1", 4000, 30);
        assert_eq!(usual_speed(&store, &session), Some((10_000.0, false)), "half an hour of the title says little");
        add(&mut store, "v1", 14_000, 60);
        assert_eq!(usual_speed(&store, &session), Some((12_000.0, true)));
        let custom = json!({ "type": CUSTOM, "logType": "vn", "mediaId": "v1" });
        assert_eq!(usual_speed(&store, &custom), Some((12_000.0, false)));
    }

    #[test]
    fn keeps_the_characters_of_each_part() {
        let mut store = store_with_program("game.exe");
        crate::user::ensure_owner(&mut store, None).unwrap();
        let mut tracker = Tracker::default();
        let start = Utc::now();
        let mut read = |tracker: &mut Tracker, second: i64, characters: u64| {
            tracker.step(&mut store, Some(&window("game.exe")), start + Duration::seconds(second), 200.0).unwrap();
            tracker.add_characters(&store, &json!({ "path": full("/games/game.exe"), "characters": characters })).unwrap();
        };
        read(&mut tracker, 200, 10);
        read(&mut tracker, 400, 20);
        read(&mut tracker, 600, 30);
        tracker.save(&mut store).unwrap();
        let session = store.documents(Kind::PlaySession).next().unwrap();
        assert_eq!((&session["parts"], &session["characters"]), (&json!([10, 20, 30]), &json!(60)));
        let now = start + Duration::seconds(600);
        assert_eq!(tracker.current(&store, now).unwrap()["speed"], 360);
    }

    #[test]
    fn counts_the_lookups_only_when_a_texthooker_sends_them() {
        let mut store = store_with_program("game.exe");
        let mut tracker = Tracker::default();
        tracker.step(&mut store, Some(&window("game.exe")), Utc::now(), 90.0).unwrap();
        let send = |tracker: &mut Tracker, body: Value| {
            let mut body = body;
            body["path"] = json!(full("/games/game.exe"));
            tracker.add_characters(&store, &body)
        };
        send(&mut tracker, json!({ "characters": 100 })).unwrap();
        assert_eq!(tracker.sessions(&store)[0]["lookups"], Value::Null, "an old texthooker counts none");
        send(&mut tracker, json!({ "characters": 100, "lookups": 0 })).unwrap();
        assert_eq!(tracker.sessions(&store)[0]["lookups"], 0);
        send(&mut tracker, json!({ "characters": 0, "lookups": 3 })).unwrap();
        let session = &tracker.sessions(&store)[0];
        assert_eq!((&session["lookups"], &session["characters"]), (&json!(3), &json!(200)));
        for wrong in [json!({}), json!({ "characters": 0, "lookups": 0 }), json!({ "characters": 5, "lookups": -1 })] {
            assert!(send(&mut tracker, wrong).is_err());
        }
    }

    #[test]
    fn keeps_the_characters_of_a_detected_game() {
        let mut store = Store::in_memory().unwrap();
        let mut tracker = Tracker::default();
        let focus = Focus { title: "桜の詩".into(), ..window("sakura.exe") };
        let now = Utc::now();
        tracker.step(&mut store, Some(&focus), now, 90.0).unwrap();
        let body = json!({ "path": full("/games/sakura.exe"), "characters": 50, "lookups": 2 });
        assert!(tracker.add_characters(&store, &body).unwrap());
        let program = link(&mut store, "vn", "v1", &json!({ "path": full("/games/sakura.exe") })).unwrap();
        tracker.adopt(&mut store, &full("/games/sakura.exe"), &program, now).unwrap();
        let session = &tracker.sessions(&store)[0];
        assert_eq!((&session["characters"], &session["lookups"]), (&json!(50), &json!(2)));
    }

    #[test]
    fn a_script_needs_the_name_of_its_program() {
        let mut store = store_with_program("game.exe");
        for name in ["start.bat", "gone.lnk"] {
            let mut body = json!({ "path": full(&format!("/games/{name}")), "processName": name });
            assert_eq!(link(&mut store, "vn", "v3", &body).unwrap_err().code, "programs.processRequired");
            body["processName"] = json!("Sakura.exe");
            assert_eq!(link(&mut store, "vn", "v3", &body).unwrap()["processName"], "sakura.exe");
            body["processName"] = json!("");
            body["track"] = json!(false);
            assert_eq!(link(&mut store, "vn", "v3", &body).unwrap()["processName"], "", "only to launch it");
        }
    }

    /// The game runs while the log form is open.
    #[test]
    fn keeps_the_time_that_came_after_the_log_form_opened() {
        let mut store = store_with_program("game.exe");
        let mut tracker = Tracker::default();
        let start = Utc::now();
        let (opened, saved) = (start + Duration::minutes(6), start + Duration::minutes(15));
        let count = |tracker: &mut Tracker, store: &Store, characters: u64| {
            let body = json!({ "path": full("/games/game.exe"), "characters": characters, "lookups": 1 });
            assert!(tracker.add_characters(store, &body).unwrap());
        };
        tracker.step(&mut store, Some(&window("game.exe")), start, 100.0).unwrap();
        count(&mut tracker, &store, 100);
        tracker.step(&mut store, Some(&window("game.exe")), opened, 300.0).unwrap();
        count(&mut tracker, &store, 200);
        let form = tracker.sessions(&store)[0].clone();
        assert_eq!((&form["seconds"], &form["parts"]), (&json!(400), &json!([100, 200])));

        count(&mut tracker, &store, 50);
        tracker.step(&mut store, Some(&window("game.exe")), saved, 1000.0).unwrap();
        count(&mut tracker, &store, 70);
        let logged = Logged { seconds: Some(400.0), characters: 300, lookups: 2, until: form["lastSeenAt"].as_str().map(String::from) };
        tracker.take_logged(&mut store, form["_id"].as_str().unwrap(), &logged).unwrap();
        let sessions = tracker.sessions(&store);
        let rest = &sessions[0];
        assert_ne!(rest["_id"], form["_id"], "a second log needs another key");
        assert_eq!((sessions.len(), &rest["seconds"], &rest["characters"], &rest["lookups"]), (1, &json!(1000), &json!(120), &json!(2)));
        assert_eq!((&rest["parts"], &rest["startedAt"]), (&json!([50, 0, 0, 70]), &form["lastSeenAt"]));
        tracker.step(&mut store, Some(&window("game.exe")), saved + Duration::seconds(5), 5.0).unwrap();
        assert_eq!(tracker.sessions(&store)[0]["seconds"], 1005, "the time goes on in the same session");

        // A closed session with the time of its log leaves nothing, and neither does a request without the time.
        tracker.step(&mut store, None, saved + Duration::minutes(SESSION_GAP_MINUTES + 1), 1.0).unwrap();
        let closed = tracker.sessions(&store)[0].clone();
        let logged = Logged { seconds: closed["seconds"].as_f64(), ..Logged::default() };
        tracker.take_logged(&mut store, closed["_id"].as_str().unwrap(), &logged).unwrap();
        assert!(tracker.sessions(&store).is_empty());
        tracker.step(&mut store, Some(&window("game.exe")), saved + Duration::hours(2), 90.0).unwrap();
        let id = text(&tracker.sessions(&store)[0]["_id"]);
        tracker.take_logged(&mut store, &id, &Logged::default()).unwrap();
        assert!(tracker.sessions(&store).is_empty());
    }

    #[test]
    fn drops_short_and_discarded_sessions() {
        let mut store = store_with_program("game.exe");
        let mut tracker = Tracker::default();
        let start = Utc::now();
        tracker.step(&mut store, Some(&window("game.exe")), start, 30.0).unwrap();
        tracker.step(&mut store, None, start + Duration::minutes(SESSION_GAP_MINUTES + 1), 1.0).unwrap();
        assert!(tracker.sessions(&store).is_empty(), "a session under a minute is deleted");

        tracker.step(&mut store, Some(&window("game.exe")), start, 120.0).unwrap();
        let id = text(&tracker.sessions(&store)[0]["_id"]);
        discard_session(&mut store, &id).unwrap();
        tracker.step(&mut store, Some(&window("game.exe")), start + Duration::seconds(1), 1.0).unwrap();
        let sessions = tracker.sessions(&store);
        assert_eq!((sessions.len(), &sessions[0]["seconds"]), (1, &json!(1)), "the discarded time does not return");
    }

    #[test]
    fn prefers_the_last_launched_program() {
        let mut store = store_with_program("emulator.exe");
        let body = json!({ "path": full("/games/emulator.exe") });
        link(&mut store, "game", "g2", &body).unwrap();
        let mut program = read(&store, "game", "g2").unwrap();
        program["launchedAt"] = json!(date_text(&Utc::now()));
        store.apply(vec![Change::Put(Kind::Program, key("game", "g2"), program)]).unwrap();
        assert_eq!(program_of(&store, &window("emulator.exe")).unwrap()["mediaId"], "g2");
        link(&mut store, "game", "g2", &json!({ "path": full("/games/emulator.exe"), "track": false })).unwrap();
        assert_eq!(program_of(&store, &window("emulator.exe")).unwrap()["mediaId"], "v1");
    }
    #[test]
    fn detects_games_and_adopts_their_time() {
        let mut store = store_with_program("game.exe");
        let mut tracker = Tracker::default();
        let start = Utc::now();
        // Another game with the same file name in another folder is not the linked one.
        let other = Focus {
            process: "game.exe".into(),
            path: full("/other/game.exe"),
            title: "素晴らしき日々 Ver1.0".into(),
            ..Focus::default()
        };
        for second in 0..59 {
            tracker.step(&mut store, Some(&other), start + Duration::seconds(second), 1.0).unwrap();
        }
        assert!(tracker.detected().is_empty(), "a short look shows nothing");
        tracker.step(&mut store, Some(&other), start + Duration::seconds(59), 1.0).unwrap();
        let found = tracker.detected();
        assert_eq!((found.len(), &found[0]["query"], &found[0]["seconds"]), (1, &json!("素晴らしき日々"), &json!(60)));
        assert!(tracker.sessions(&store).is_empty());

        let body = json!({ "path": full("/other/game.exe"), "media": { "title": { "contentTitleNative": "素晴らしき日々" } } });
        let program = link(&mut store, "vn", "v2", &body).unwrap();
        tracker.adopt(&mut store, &full("/other/game.exe"), &program, start + Duration::seconds(60)).unwrap();
        tracker.step(&mut store, Some(&other), start + Duration::seconds(61), 1.0).unwrap();
        let sessions = tracker.sessions(&store);
        assert_eq!((sessions.len(), &sessions[0]["mediaId"], &sessions[0]["seconds"]), (1, &json!("v2"), &json!(61)));
        assert!(tracker.detected().is_empty());
    }

    #[test]
    fn keeps_detected_games_after_a_restart() {
        let mut store = Store::in_memory().unwrap();
        let focus = Focus { title: "桜の詩".into(), ..window("sakura.exe") };
        let short = Focus { title: "別の詩".into(), ..window("short.exe") };
        let now = Utc::now();
        let mut first = Tracker::default();
        first.step(&mut store, Some(&short), now, 5.0).unwrap();
        first.step(&mut store, Some(&focus), now, 90.0).unwrap();
        first.add_characters(&store, &json!({ "path": full("/games/sakura.exe"), "characters": 50 })).unwrap();
        first.save(&mut store).unwrap();
        assert_eq!(store.documents(Kind::DetectedGame).count(), 1, "a short look is not saved");

        let mut second = Tracker::default();
        let later = now + Duration::days(1);
        second.step(&mut store, Some(&focus), later, 10.0).unwrap();
        assert_eq!(second.detected()[0]["seconds"], 100);
        let program = link(&mut store, "vn", "v1", &json!({ "path": full("/games/sakura.exe") })).unwrap();
        second.adopt(&mut store, &full("/games/sakura.exe"), &program, later).unwrap();
        let session = &second.sessions(&store)[0];
        assert_eq!((&session["seconds"], &session["characters"]), (&json!(100), &json!(50)));
        assert_eq!(store.documents(Kind::DetectedGame).count(), 0);

        let mut store = Store::in_memory().unwrap();
        first.saved_at = None;
        first.step(&mut store, None, now, 1.0).unwrap();
        let old = now + Duration::days(DETECTION_DAYS + 1);
        Tracker::default().step(&mut store, None, old, 1.0).unwrap();
        assert_eq!(store.documents(Kind::DetectedGame).count(), 0, "a game that nobody links goes away");
    }

    #[test]
    fn ignores_a_detected_game() {
        let mut store = Store::in_memory().unwrap();
        let focus = Focus { title: "桜の詩".into(), ..window("sakura.exe") };
        let id = full("/games/sakura.exe");
        let now = Utc::now();
        let mut tracker = Tracker::default();
        tracker.step(&mut store, Some(&focus), now, 90.0).unwrap();
        tracker.set_ignored(&mut store, &id, true).unwrap();
        tracker.step(&mut store, Some(&focus), now, 90.0).unwrap();
        let body = json!({ "path": id, "characters": 50 });
        assert!(!tracker.add_characters(&store, &body).unwrap());
        assert!(tracker.detected().is_empty());
        assert_eq!(tracker.ignored()[0]["seconds"], 90, "the time of an ignored game does not count");

        let mut second = Tracker::default();
        let later = now + Duration::days(DETECTION_DAYS + 1);
        second.step(&mut store, Some(&focus), later, 90.0).unwrap();
        assert_eq!((second.detected().len(), second.ignored().len()), (0, 1), "it stays ignored");

        second.set_ignored(&mut store, &id, false).unwrap();
        second.step(&mut store, Some(&focus), later, 90.0).unwrap();
        assert_eq!((second.detected().len(), second.ignored().len()), (1, 0));

        second.set_ignored(&mut store, &id, true).unwrap();
        link(&mut store, "vn", "v1", &json!({ "path": id })).unwrap();
        second.step(&mut store, Some(&focus), later, 1.0).unwrap();
        assert!(second.ignored().is_empty(), "a linked game is not ignored");
        assert_eq!(second.sessions(&store).len(), 1);
    }

    #[test]
    fn tracks_custom_programs() {
        let mut store = Store::in_memory().unwrap();
        assert!(add_custom(&mut store, &json!({ "path": full("/games/anki.exe") })).is_err(), "a custom program needs a name");
        let bad = add_custom(&mut store, &json!({ "path": full("/games/anki.exe"), "name": "Anki", "logType": "nope" }));
        assert!(bad.is_err());
        let program = add_custom(&mut store, &json!({ "path": full("/games/anki.exe"), "name": "Anki", "logType": "reading" })).unwrap();
        assert_eq!((&program["type"], &program["logType"]), (&json!(CUSTOM), &json!("reading")));
        assert_eq!(program["media"]["title"]["contentTitleNative"], "Anki");

        let mut tracker = Tracker::default();
        tracker.step(&mut store, Some(&window("anki.exe")), Utc::now(), 120.0).unwrap();
        let sessions = tracker.sessions(&store);
        assert_eq!((&sessions[0]["logType"], &sessions[0]["media"]["title"]["contentTitleNative"]), (&json!("reading"), &json!("Anki")));
        let windows = open_windows(&store, vec![window("anki.exe"), window("other.exe"), window("NihongoTracker.exe")]);
        assert_eq!(windows.len(), 2);
        assert_eq!((&windows[0]["process"], &windows[1]["linked"]), (&json!("other.exe"), &program["_id"]));
    }
}
