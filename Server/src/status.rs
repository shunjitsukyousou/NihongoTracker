//! The status of a title in the immersion list. Logs start a title and can complete it.
//! A repeat (a rewatch or a reread) is a new pass of the title, and each log keeps its pass.
//! Each language of a title has a track of its own (`tracks.rs`), with its own status and passes.
use std::collections::{BTreeSet, HashMap, HashSet};

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::languages;
use crate::log::{date_text, new_id, parse_date, Log};
use crate::store::{Change, Kind, Store};
use crate::tracks;
use crate::user::owner_id;

pub const LISTED: [&str; 10] =
    ["anime", "manga", "light-novel", "vn", "game", "video", "movie", "tv show", "book", "reading"];
pub const STATUSES: [&str; 5] = ["completed", "dropped", "paused", "planning", "in_progress"];
const MAX_REPEATS: i64 = 999;
const MAX_SCORE: i64 = 10;

pub fn key(kind: &str, media_id: &str) -> String {
    format!("{kind}:{media_id}")
}

/// The current pass of a title: 1 for the first watch or read, 2 for the first repeat.
pub fn pass_of(status: Option<&Value>) -> i64 {
    status.and_then(|status| status["pass"].as_i64()).unwrap_or(1).max(1)
}

/// The pass of a new log. The first log in a language starts a track of its own.
pub fn current_pass(store: &Store, kind: &str, media_id: &str, language: &str) -> i64 {
    let Some(status) = tracks::read(store, kind, media_id) else { return 1 };
    if let Some(track) = tracks::of_language(&status, language) {
        return pass_of(Some(&track));
    }
    // Logs from before the tracks can be in a finished pass, so the new pass comes after them.
    let logs = tracks::logs_of(store, kind, media_id);
    logs.iter().filter(|log| languages::of_log(log) == language).map(|log| log.pass() + 1).max().unwrap_or(1)
}

/// The status of a title in a language, with that track at the top level.
pub fn track(store: &Store, kind: &str, media_id: &str, language: &str) -> Option<Value> {
    tracks::of_language(&tracks::read(store, kind, media_id)?, language)
}

/// The pass that a track had on a date.
pub fn pass_on(status: Option<&Value>, date: DateTime<Utc>) -> i64 {
    let Some(status) = status else { return 1 };
    // A track that began with a later pass has no record of the ones before it.
    let first = (pass_of(Some(status)) - earlier_passes(status)).max(1);
    let earlier = status["finished"].as_array().into_iter().flatten();
    let starts = earlier.chain([status]).map(|pass| pass["startedAt"].as_str().and_then(parse_date));
    let started = starts.enumerate().filter(|(_, start)| start.is_some_and(|start| start <= date));
    started.last().map_or(first, |(index, _)| index as i64 + first)
}

/// The statuses of the titles with a later pass or with more than one language, to select the logs of the
/// current passes of many titles.
pub struct Passes<'a> {
    store: &'a Store,
    titles: HashMap<(&'a str, &'a str), Value>,
}

/// The log belongs to a finished pass from before the tracks.
struct IsEarlier;

impl<'a> Passes<'a> {
    pub fn read(store: &'a Store) -> Self {
        let mut logs: HashMap<(&str, &str), Vec<&Log>> = HashMap::new();
        for log in store.logs().filter(|log| log.kind != "video") {
            if let Some(id) = log.media_id.as_deref() {
                logs.entry((&log.kind, id)).or_default().push(log);
            }
        }
        let titles = logs.into_iter().filter_map(|(title, logs)| {
            let status = store.document(Kind::MediaStatus, &key(title.0, title.1))?;
            let is_one = logs.iter().all(|log| languages::of_log(log) == languages::of_log(logs[0]));
            let is_plain = is_one && pass_of(Some(status)) == 1 && tracks::language(status).is_none();
            (!is_plain).then(|| (title, tracks::open(status, &logs)))
        });
        Self { store, titles: titles.collect() }
    }

    fn track(&self, log: &Log) -> std::result::Result<Option<Value>, IsEarlier> {
        let title = (log.kind.as_str(), log.media_id.as_deref().unwrap_or_default());
        match self.titles.get(&title) {
            Some(status) => tracks::of_language(status, languages::of_log(log)).map(Some).ok_or(IsEarlier),
            None => Ok(self.store.document(Kind::MediaStatus, &key(title.0, title.1)).cloned()),
        }
    }

    /// The log counts toward the progress of its title in its language.
    pub fn has_current(&self, log: &Log) -> bool {
        self.track(log).is_ok_and(|status| log.pass() >= pass_of(status.as_ref()))
    }

    /// The status of the title of a log, in the language of the log.
    pub fn status(&self, log: &Log) -> Option<Value> {
        self.track(log).ok().flatten()
    }

    /// The owner finished the title of a log, in the language of the log.
    pub fn is_completed(&self, log: &Log) -> bool {
        self.track(log).map_or(true, |status| status.is_some_and(|status| status["completed"] == true))
    }
}

/// The dates on which the user finished the track at the top level, oldest first.
fn finishes_of_track(status: &Value) -> Vec<DateTime<Utc>> {
    let earlier = status["finished"].as_array().into_iter().flatten();
    let current = Some(status).filter(|status| status["completed"] == true);
    earlier.chain(current).filter_map(|pass| pass["completedAt"].as_str().and_then(parse_date)).collect()
}

fn finished_passes(status: &Value) -> i64 {
    earlier_passes(status) + i64::from(status["completed"] == true)
}

/// The dates on which the user finished a title, oldest first, and the number of finished passes. With a
/// language, only its track counts, and the title must have a log in it.
pub fn finishes(status: &Value, language: Option<&str>) -> (Vec<DateTime<Utc>>, i64) {
    let mut counted = tracks::each(status);
    if let Some(language) = language.filter(|_| tracks::language(status).is_some()) {
        match tracks::of_language(status, language) {
            Some(track) => counted = vec![track],
            // The logs are older than the tracks, so they belong to the passes before the current ones.
            None => counted.iter_mut().for_each(|track| track["completed"] = json!(false)),
        }
    }
    let mut dates: Vec<_> = counted.iter().flat_map(finishes_of_track).collect();
    dates.sort();
    (dates, counted.iter().map(finished_passes).sum())
}

/// The finished track of a record, in the language that the store shows. With all languages, it is the one
/// with the newest finish, also while the owner still watches or reads the title in another language.
pub fn finished_track(store: &Store, status: &Value) -> Option<Value> {
    let tracks = match store.scope() {
        // A record without a language belongs to the only language of its logs.
        Some(code) if tracks::language(status).is_some() => tracks::of_language(status, code).into_iter().collect(),
        _ => tracks::each(status),
    };
    let done = tracks.into_iter().filter(|track| track["completed"] == true);
    done.max_by_key(|track| track["completedAt"].as_str().and_then(parse_date))
}

/// A title with the dates on which the user finished it.
pub struct Finished<'a> {
    pub kind: &'a str,
    pub id: &'a str,
    pub dates: Vec<DateTime<Utc>>,
    /// The number of passes that the user finished without a known date.
    pub undated: usize,
}

/// All finished titles, in the language that the store shows.
pub fn finished_titles(store: &Store) -> impl Iterator<Item = Finished<'_>> {
    finished_titles_in(store, store.scope())
}

/// The finished titles with a log in a language. `None` means all languages, also without a log.
pub fn finished_titles_in<'a>(store: &'a Store, language: Option<&'a str>) -> impl Iterator<Item = Finished<'a>> {
    let titles = language.map(|language| titles_in(store, language));
    store.documents(Kind::MediaStatus).filter_map(move |status| {
        let kind = status["type"].as_str().unwrap_or_default();
        let id = status["mediaId"].as_str().unwrap_or_default();
        if titles.as_ref().is_some_and(|titles| !titles.contains(&(kind, id))) {
            return None;
        }
        let (dates, passes) = finishes(status, language);
        (passes > 0).then(|| Finished { kind, id, undated: (passes as usize).saturating_sub(dates.len()), dates })
    })
}

/// The types and the IDs of the titles with a log in a language.
fn titles_in<'a>(store: &'a Store, language: &str) -> HashSet<(&'a str, &'a str)> {
    let logs = store.logs().filter(|log| languages::of_log(log) == language);
    logs.filter_map(|log| Some((log.kind.as_str(), log.media_id.as_deref()?))).collect()
}

fn earlier_passes(status: &Value) -> i64 {
    status["finished"].as_array().map_or(0, |finished| finished.len() as i64)
}

/// The repeats that this app saw. A repeat counts when the user finishes it.
fn tracked_repeats(status: &Value) -> i64 {
    (finished_passes(status) - 1).max(0)
}

/// Adds the pass and the repeats of the active track to an answer. A title with more languages also gets
/// all its tracks.
pub fn add_repeats(body: &mut Value, status: &Value) {
    add_passes(body, status);
    body["trackLanguage"] = json!(tracks::language(status));
    let all = tracks::each(status);
    if all.len() > 1 {
        let view = |track: &Value| {
            let mut view = json!({
                "language": tracks::language(track), "mediaStatus": track["status"], "isCompleted": track["completed"] == true,
                "completedAt": track["completedAt"], "autoCompleteSuppressed": track["autoCompleteSuppressed"] == true,
            });
            add_passes(&mut view, track);
            view
        };
        body["tracks"] = all.iter().map(view).collect();
    }
}

fn add_passes(body: &mut Value, status: &Value) {
    let untracked = status["untrackedRepeats"].as_i64().unwrap_or(0);
    body["pass"] = json!(pass_of(Some(status)));
    body["repeatCount"] = json!(tracked_repeats(status) + untracked);
    body["trackedRepeats"] = json!(tracked_repeats(status));
    body["finishDates"] = json!(finishes_of_track(status).iter().map(date_text).collect::<Vec<_>>());
}

/// The owner finished the title of a log, in the language of the log.
pub fn is_completed(store: &Store, log: &Log) -> bool {
    let id = log.media_id.as_deref().unwrap_or_default();
    track(store, &log.kind, id, languages::of_log(log)).is_some_and(|status| status["completed"] == true)
}

/// The log that reached the length of a title. `None` means that the length is unknown, and
/// `Some(None)` that the logs do not reach it.
type Finish<'a> = Option<Option<&'a Log>>;

/// Compares the logs with the length of the title. The logs without a known date count first, because
/// the other ones can say more about the day of the finish.
fn finish<'a>(kind: &str, media: Option<&Value>, logs: impl Iterator<Item = &'a Log>) -> Finish<'a> {
    let (length, sum): (&str, fn(&Log) -> Option<f64>) = match kind {
        "anime" | "tv show" => ("episodes", |log| log.episodes),
        "vn" | "game" | "light-novel" | "manga" | "book" => ("characters", |log| log.chars),
        _ => return None,
    };
    let length = media?[length].as_f64().filter(|length| *length > 0.0)?;
    let mut logs: Vec<&Log> = logs.collect();
    logs.sort_by_key(|log| (!log.unknown_date, log.date));
    let mut done = 0.0;
    Some(logs.into_iter().find(|log| {
        done += sum(log).unwrap_or(0.0);
        done >= length
    }))
}

/// The date of a finish. It is the one of the log, because the owner can save an old log today.
fn finish_date(log: &Log) -> Value {
    json!((!log.unknown_date).then(|| date_text(&log.date)))
}

/// Completes a title or opens it again. `before` says if the logs finished it before the change. When
/// they did not, the owner completed it by hand, so a later change of a log leaves it completed.
/// When the log that finished the title gets another date, the finish moves with it.
///
/// The owner can also open a finished title again by hand. Its logs already reach the end then, so another
/// log does not complete it.
fn evaluate(mut status: Value, before: Finish, finished: Finish) -> Value {
    let manual = status["autoCompleteSuppressed"] == true;
    let is_open_again = status["status"] == "in_progress" && before.flatten().is_some();
    let kept = manual && (is_open_again || status["status"].as_str().is_some_and(|status| status != "in_progress"));
    match finished {
        Some(Some(last)) if !kept && status["completed"] != true => {
            status["status"] = json!("completed");
            status["completed"] = json!(true);
            status["completedAt"] = finish_date(last);
            status["autoCompleteSuppressed"] = json!(false);
        }
        Some(Some(last)) if !manual && status["completed"] == true => {
            let is_same = |old: &Log| old.id == last.id && status["completedAt"] == finish_date(old);
            if before.flatten().is_some_and(is_same) {
                status["completedAt"] = finish_date(last);
            }
        }
        Some(None) if !manual && before.flatten().is_some() && status["completed"] == true => {
            status["status"] = json!("in_progress");
            status["completed"] = json!(false);
            status["completedAt"] = Value::Null;
        }
        _ => {}
    }
    status
}

fn new_status(user: &str, kind: &str, media_id: &str) -> Value {
    json!({
        "_id": new_id(), "user": user, "mediaId": media_id, "type": kind, "status": null,
        "completed": false, "completedAt": null, "autoCompleteSuppressed": false,
        "createdAt": date_text(&Utc::now()),
    })
}

/// The logs of a title before and after a change. `changed` has the ones that are new or different after it.
struct LogChange<'a> {
    before: Vec<&'a Log>,
    after: Vec<&'a Log>,
    changed: Vec<&'a Log>,
    /// The title before the change. The change can also give it another length.
    saved_media: Option<&'a Value>,
}

/// Checks the tracks whose logs a change touches. `are_new` starts the title in the languages of the logs.
fn check(saved: &Value, media: Option<&Value>, change: &LogChange, are_new: bool) -> Value {
    let LogChange { before, after, changed, saved_media } = change;
    let kind = saved["type"].as_str().unwrap_or_default();
    // A YouTube channel has no status. Its record only keeps it in the list.
    if kind == "video" {
        return saved.clone();
    }
    let has = |logs: &[&Log], code: &str| logs.iter().any(|log| languages::of_log(log) == code);
    let mut status = tracks::open(saved, before);
    // When all logs of a title with one language get another one, the status goes with them.
    let has_left = tracks::language(&status).is_some_and(|code| !has(after, code));
    if tracks::language(saved).is_none() && has_left && !after.is_empty() {
        status = tracks::open(saved, after);
    }
    // The language that a changed log had before.
    let old_language = |log: &Log| before.iter().find(|old| old.id == log.id).map(|old| languages::of_log(old));
    let corrected = |log: &&&Log| old_language(log).is_some_and(|old| old != languages::of_log(log));
    for log in changed.iter().filter(corrected) {
        if let Some(old) = old_language(log).filter(|old| !has(after, old)) {
            tracks::hand_over(&mut status, old, languages::of_log(log));
        }
    }
    let same: BTreeSet<&str> = after.iter().map(|log| log.id.as_str()).collect();
    let edited: BTreeSet<&str> = changed.iter().map(|log| log.id.as_str()).collect();
    let is_touched = |log: &&&Log| !same.contains(log.id.as_str()) || edited.contains(log.id.as_str());
    let touched: BTreeSet<&str> = before.iter().filter(is_touched).chain(changed).map(|log| languages::of_log(log)).collect();
    for code in touched {
        let is_left = !has(after, code);
        if is_left && tracks::remove(&mut status, code) {
            continue;
        }
        if !tracks::turn(&mut status, code) {
            // The logs of a finished pass from before the tracks start no track.
            if is_left || (!are_new && has(before, code)) {
                continue;
            }
            let mut own = changed.iter().filter(|log| languages::of_log(log) == code);
            let mut track = tracks::new_track(own.clone().map(|log| log.pass()).min().unwrap_or(1));
            if let Some(old) = own.find(corrected).and_then(|log| old_language(log)) {
                track[tracks::SPLIT_FROM] = json!(old);
            }
            tracks::add(&mut status, code, track);
            tracks::turn(&mut status, code);
        }
        if are_new && (status["status"].is_null() || status["status"] == "planning") && status["completed"] != true {
            status["status"] = json!("in_progress");
        }
        let was_finished = finish_of_track(&status, *saved_media, before);
        let finished = finish_of_track(&status, media, after);
        status = evaluate(status, was_finished, finished);
    }
    tracks::close(status, after)
}

/// Compares the current pass of the track at the top level with the length of the title.
fn finish_of_track<'a>(status: &Value, media: Option<&Value>, logs: &[&'a Log]) -> Finish<'a> {
    let pass = pass_of(Some(status));
    let is_counted = |log: &&Log| {
        log.pass() >= pass && tracks::language(status).is_none_or(|code| languages::of_log(log) == code)
    };
    finish(status["type"].as_str()?, media, logs.iter().copied().filter(is_counted))
}

/// Starts or completes a title. All logs must be of this title. Gives nothing when the status stays the same,
/// because a save would replace a newer status of another computer that did not sync yet.
pub fn after_new_logs(store: &Store, new: &[Log], media: Option<&Value>) -> Option<Change> {
    let log = new.first()?;
    let id = log.media_id.as_deref()?;
    let kind = log.kind.as_str();
    if !LISTED.contains(&kind) {
        return None;
    }
    let key = key(kind, id);
    let saved = store.document(Kind::MediaStatus, &key).cloned();
    let mut status = saved.unwrap_or_else(|| new_status(&log.user, kind, id));
    if status["hiddenFromList"] == true {
        status["hiddenFromList"] = json!(false);
    }
    let before = tracks::logs_of(store, kind, id);
    let after = before.iter().copied().chain(new).collect();
    let change = LogChange { before, after, changed: new.iter().collect(), saved_media: store.media(id, kind) };
    let status = check(&status, media, &change, true);
    (store.document(Kind::MediaStatus, &key) != Some(&status)).then(|| Change::Put(Kind::MediaStatus, key, status))
}

/// The status of a title after its deleted logs come back. `kept` has its statuses from before the
/// deletes, the newest first. All logs must be of this title. A log can also replace a changed one.
pub fn after_restore(store: &Store, back: &[Log], media: Option<&Value>, kept: &[&Value]) -> Option<Change> {
    let log = back.first()?;
    let id = log.media_id.as_deref()?;
    let key = key(&log.kind, id);
    let current = store.document(Kind::MediaStatus, &key);
    let Some(saved) = current.or(kept.first().copied()) else { return after_new_logs(store, back, media) };
    let ids: BTreeSet<&str> = back.iter().map(|log| log.id.as_str()).collect();
    let before = tracks::logs_of(store, &log.kind, id);
    let after: Vec<&Log> = before.iter().copied().filter(|other| !ids.contains(other.id.as_str())).chain(back).collect();
    let kept: Vec<Value> = kept.iter().map(|kept| tracks::open(kept, &after)).collect();
    let kept_tracks = |code: &str| kept.iter().filter_map(|kept| tracks::of_language(kept, code)).collect::<Vec<_>>();

    let mut start = tracks::open(saved, if current.is_some() { &before } else { &after });
    let codes: BTreeSet<&str> = back.iter().map(languages::of_log).filter(|_| log.kind != "video").collect();
    for code in &codes {
        // The delete of the last log in a language also removed its track.
        let is_gone = !before.iter().any(|log| languages::of_log(log) == *code) && !tracks::turn(&mut start, code);
        if let Some(old) = kept_tracks(code).first().filter(|_| is_gone) {
            tracks::add(&mut start, code, tracks::active(old));
        }
    }
    let change = LogChange { before, after, changed: back.iter().collect(), saved_media: store.media(id, &log.kind) };
    let mut status = check(&start, media, &change, false);
    // The title was finished on the old day, not on the day of the restore.
    for code in codes {
        let was_completed = tracks::of_language(&start, code).is_some_and(|track| track["completed"] == true);
        let Some(mut track) = tracks::of_language(&status, code).filter(|_| !was_completed) else { continue };
        let is_same = |old: &Value| old["completed"] == true && pass_of(Some(old)) == pass_of(Some(&track));
        let finished = kept_tracks(code).into_iter().find(is_same);
        if let Some(finished) = finished.filter(|_| track["completed"] == true) {
            track["completedAt"] = finished["completedAt"].clone();
            status = tracks::close(track, &change.after);
        }
    }
    (current != Some(&status)).then(|| Change::Put(Kind::MediaStatus, key, status))
}

/// Checks the statuses again after an edit or a deletion.
pub fn after_change(store: &Store, before: &[Log], after: &[Log]) -> Vec<Change> {
    let edited: BTreeSet<&str> = before.iter().map(|log| log.id.as_str()).collect();
    let titles: BTreeSet<(&str, &str)> = before
        .iter()
        .chain(after)
        .filter_map(|log| Some((log.kind.as_str(), log.media_id.as_deref()?)))
        .collect();
    let recheck = |(kind, id): (&str, &str)| {
        let key = key(kind, id);
        let status = store.document(Kind::MediaStatus, &key)?;
        let old = tracks::logs_of(store, kind, id);
        let changed: Vec<&Log> = after.iter().filter(|log| log.kind == kind && log.media_id.as_deref() == Some(id)).collect();
        let kept = old.iter().copied().filter(|log| !edited.contains(log.id.as_str()));
        let media = store.media(id, kind);
        let after = kept.chain(changed.iter().copied()).collect();
        let change = LogChange { after, before: old, changed, saved_media: media };
        let result = check(status, media, &change, false);
        (result != *status).then(|| Change::Put(Kind::MediaStatus, key, result))
    };
    titles.into_iter().filter_map(recheck).collect()
}

/// The number of tracks that are completed now.
fn completed_tracks(status: &Value) -> usize {
    let tracks = tracks::languages_of(status).into_iter().filter_map(|code| tracks::of_language(status, &code));
    tracks.filter(|track| track["completed"] == true).count().max(usize::from(status["completed"] == true))
}

/// Completes the titles whose logs reach the end only together with the ones of another computer.
pub fn after_sync(store: &Store) -> Vec<Change> {
    let recheck = |status: &Value| {
        let (kind, id) = (status["type"].as_str()?, status["mediaId"].as_str()?);
        let change = after_new_length(store, kind, id, store.media(id, kind)?)?;
        // An older record can also get a new form here, which is no news for the other computers.
        let is_completed = matches!(&change, Change::Put(_, _, new) if completed_tracks(new) > completed_tracks(status));
        is_completed.then_some(change)
    };
    store.documents(Kind::MediaStatus).filter(|status| status["type"] != "video").filter_map(recheck).collect()
}

/// Checks the status of a title whose length changes. `media` has the new length.
pub fn after_new_length(store: &Store, kind: &str, id: &str, media: &Value) -> Option<Change> {
    let key = key(kind, id);
    let saved = store.document(Kind::MediaStatus, &key)?;
    let logs = tracks::logs_of(store, kind, id);
    let mut status = tracks::open(saved, &logs);
    // A title without a log has no language.
    let codes = tracks::languages_of(&status).into_iter().map(Some);
    let codes = if codes.len() == 0 { vec![None] } else { codes.collect() };
    for code in codes {
        code.map(|code| tracks::turn(&mut status, &code));
        let was_finished = finish_of_track(&status, store.media(id, kind), &logs);
        let finished = finish_of_track(&status, Some(media), &logs);
        status = evaluate(status, was_finished, finished);
    }
    let status = tracks::close(status, &logs);
    (status != *saved).then(|| Change::Put(Kind::MediaStatus, key, status))
}

/// Checks the titles that logs left for another title. Only a log started a title that the owner never
/// gave a status or a score, so it leaves the list with its last log.
pub fn after_leaving(store: &Store, left: &[Log]) -> Vec<Change> {
    let mut changes = after_change(store, left, &[]);
    let ids: BTreeSet<&str> = left.iter().map(|log| log.id.as_str()).collect();
    let titles: BTreeSet<(&str, &str)> =
        left.iter().filter_map(|log| Some((log.kind.as_str(), log.media_id.as_deref()?))).collect();
    for (kind, id) in titles {
        let is_here = |log: &Log| log.kind == kind && log.media_id.as_deref() == Some(id) && !ids.contains(log.id.as_str());
        let title = key(kind, id);
        let found = changes.iter().position(|change| matches!(change, Change::Put(_, key, _) if *key == title));
        let status = match found.map(|index| &changes[index]) {
            Some(Change::Put(_, _, status)) => Some(status),
            _ => store.document(Kind::MediaStatus, &title),
        };
        let is_automatic = status.is_some_and(|status| {
            status["status"] == "in_progress" && status["autoCompleteSuppressed"] != true && earlier_passes(status) == 0
                && status["score"].is_null() && status["tracks"].is_null()
        });
        if is_automatic && !store.logs().any(is_here) {
            found.map(|index| changes.remove(index));
            changes.push(Change::Delete(Kind::MediaStatus, title));
        }
    }
    changes
}

/// The title of a request that changes the immersion list.
pub fn read_title(kind: &Value, media_id: &Value) -> Result<(String, String)> {
    let id = media_id.as_str().map(String::from).or_else(|| media_id.as_i64().map(|id| id.to_string()));
    let (Some(kind), Some(id)) = (kind.as_str(), id.filter(|id| !id.is_empty())) else {
        return Err(ApiError::new("immersionList.mediaIdAndTypeRequired", 400, "Media ID and type are required"));
    };
    let kind = kind.to_lowercase();
    if !LISTED.contains(&kind.as_str()) {
        return Err(ApiError::new("immersionList.invalidMediaType", 400, "Invalid media type"));
    }
    Ok((kind, id))
}

/// The change that saves a status with one track at its top level.
fn put(store: &Store, kind: &str, media_id: &str, status: &Value) -> Change {
    let status = tracks::close(status.clone(), &tracks::logs_of(store, kind, media_id));
    Change::Put(Kind::MediaStatus, key(kind, media_id), status)
}

/// The record after the user chose the status of the track at its top level. `date` is for a completed title.
/// `autoCompleteSuppressed` marks a status that the logs do not change.
fn chosen(mut status: Value, wanted: Option<&str>, date: DateTime<Utc>) -> Value {
    let completed = wanted == Some("completed");
    if wanted == Some("planning") && status["status"] != "planning" {
        status["plannedAt"] = json!(date_text(&Utc::now()));
    }
    status["status"] = json!(wanted);
    status["completed"] = json!(completed);
    status["completedAt"] = json!(completed.then(|| date_text(&date)));
    status["autoCompleteSuppressed"] = json!(true);
    status["hiddenFromList"] = json!(false);
    if wanted == Some("in_progress") {
        status["keptAt"] = json!(date_text(&Utc::now()));
    }
    status
}

/// The moment since when nothing happened with a title in progress: its last log, its start, or the last
/// time that the owner said to continue it.
pub fn quiet_since(status: &Value, last_log: Option<DateTime<Utc>>) -> Option<DateTime<Utc>> {
    if status["status"] != "in_progress" {
        return None;
    }
    let moments = ["keptAt", "startedAt"].map(|field| status[field].as_str().and_then(parse_date));
    let known = moments.into_iter().flatten().chain(last_log).max();
    known.or_else(|| status["createdAt"].as_str().and_then(parse_date))
}

/// The owner continues a quiet title, so the list does not ask about it for some time. The status stays
/// as it is, so later logs can still complete the title.
pub fn keep(store: &mut Store, kind: &str, media_id: &str, language: Option<&str>) -> Result<Value> {
    let mut status = saved(store, kind, media_id, language)?;
    status["keptAt"] = json!(date_text(&Utc::now()));
    store.apply(vec![put(store, kind, media_id, &status)])?;
    Ok(answer(&status))
}

/// Sets the status that the user chose. The source `auto` means that the page saw the last log of
/// a title, so later logs can change the status again.
pub fn set(store: &mut Store, body: &Value) -> Result<Value> {
    let (kind, id) = read_title(&body["type"], &body["mediaId"])?;
    let invalid = |code, message: &str| Err(ApiError::new(code, 400, message));
    if kind == "video" {
        return invalid("immersionList.invalidMediaType", "A channel has no status");
    }
    let is_auto = match body["source"].as_str().unwrap_or("manual") {
        "auto" => true,
        "manual" => false,
        _ => return invalid("immersionList.invalidSource", "Invalid source"),
    };
    let wanted = match &body["status"] {
        _ if is_auto => Some("completed"),
        // Older clients send only `completed`.
        Value::Null => (body["completed"] != false).then_some("completed"),
        status => match status.as_str().filter(|status| STATUSES.contains(status)) {
            Some(status) => Some(status),
            None => return invalid("immersionList.invalidStatus", "Invalid status value"),
        },
    };
    let date = body["completedAt"].as_str().and_then(parse_date).unwrap_or_else(Utc::now);
    let language = languages::read(body)?;
    let status = match language {
        Some(language) => saved(store, &kind, &id, Some(&language))?,
        None => tracks::read(store, &kind, &id).unwrap_or_else(|| new_status(&owner_id(store), &kind, &id)),
    };
    let was_finished = status["completed"] == true;
    let mut status = chosen(status, wanted, date);
    if is_auto {
        status["autoCompleteSuppressed"] = json!(false);
    }
    store.apply(vec![put(store, &kind, &id, &status)])?;
    let mut body = answer(&status);
    body["justFinished"] = json!(!was_finished && status["completed"] == true);
    Ok(body)
}

fn answer(status: &Value) -> Value {
    let mut body = json!({
        "mediaId": status["mediaId"], "type": status["type"], "status": status["status"],
        "isCompleted": status["completed"] == true, "completedAt": status["completedAt"],
        "autoCompleteSuppressed": status["autoCompleteSuppressed"], "score": status["score"],
    });
    add_repeats(&mut body, status);
    body
}

/// The status of a title with the track of a language at its top level, or else with the active one.
fn saved(store: &Store, kind: &str, media_id: &str, language: Option<&str>) -> Result<Value> {
    let missing = || ApiError::new("immersionList.mediaNotFound", 404, "Media not found in your immersion list");
    let mut status = tracks::read(store, kind, media_id).ok_or_else(missing)?;
    if language.is_some_and(|language| !tracks::turn(&mut status, language)) {
        return Err(missing());
    }
    Ok(status)
}

/// Starts a finished title again. Its logs stay, and new logs belong to the new pass.
pub fn start_again(store: &mut Store, kind: &str, media_id: &str, language: Option<&str>) -> Result<Value> {
    let mut status = saved(store, kind, media_id, language)?;
    if status["completed"] != true {
        return Err(ApiError::new("immersionList.notCompleted", 409, "Only a completed title can start again"));
    }
    let pass = pass_of(Some(&status));
    let mut finished = status["finished"].as_array().cloned().unwrap_or_default();
    finished.push(json!({
        "startedAt": status["startedAt"], "completedAt": status["completedAt"],
        "autoCompleteSuppressed": status["autoCompleteSuppressed"] == true,
    }));
    status["finished"] = json!(finished);
    status["pass"] = json!(pass + 1);
    status["startedAt"] = json!(date_text(&Utc::now()));
    status["status"] = json!("in_progress");
    status["completed"] = json!(false);
    status["completedAt"] = Value::Null;
    status["autoCompleteSuppressed"] = json!(false);
    status["hiddenFromList"] = json!(false);
    store.apply(vec![put(store, kind, media_id, &status)])?;
    Ok(answer(&status))
}

/// Goes back to the finished pass before an open one. The logs of the open pass move to it.
pub fn cancel_repeat(store: &mut Store, kind: &str, media_id: &str, language: Option<&str>) -> Result<Value> {
    let mut status = saved(store, kind, media_id, language)?;
    let mut finished = status["finished"].as_array().cloned().unwrap_or_default();
    let before = finished.pop().filter(|_| status["completed"] != true);
    let Some(before) = before else {
        return Err(ApiError::new("immersionList.noRepeat", 409, "This title has no open repeat"));
    };
    let pass = pass_of(Some(&status));
    status["pass"] = json!(pass - 1);
    status["finished"] = json!(finished);
    status["startedAt"] = before["startedAt"].clone();
    status["status"] = json!("completed");
    status["completed"] = json!(true);
    status["completedAt"] = before["completedAt"].clone();
    status["autoCompleteSuppressed"] = json!(before["autoCompleteSuppressed"] == true);
    status["hiddenFromList"] = json!(false);

    let now = Utc::now();
    let mut changes = vec![put(store, kind, media_id, &status)];
    let code = tracks::language(&status);
    let is_open = |log: &&Log| log.pass() >= pass && code.is_none_or(|code| languages::of_log(log) == code);
    changes.extend(tracks::logs_of(store, kind, media_id).into_iter().filter(is_open).map(|log| {
        let mut log = log.clone();
        log.set_pass(pass - 1);
        log.updated_at = now;
        Change::PutLog(Box::new(log))
    }));
    changes.extend(crate::forecasts::move_to_pass(store, media_id, kind, code, pass, pass - 1));
    store.apply(changes)?;
    Ok(answer(&status))
}

/// Sets the repeats of a title, with the ones from before the user had this app.
pub fn set_repeats(store: &mut Store, kind: &str, media_id: &str, language: Option<&str>, count: &Value) -> Result<Value> {
    let mut status = saved(store, kind, media_id, language)?;
    if earlier_passes(&status) == 0 && status["completed"] != true {
        return Err(ApiError::new("immersionList.notCompleted", 409, "Only a completed title can have repeats"));
    }
    let tracked = tracked_repeats(&status);
    let Some(count) = count.as_i64().filter(|count| (tracked..=MAX_REPEATS).contains(count)) else {
        let message = format!("Enter a whole number from {tracked} to {MAX_REPEATS}");
        return Err(ApiError::new("immersionList.invalidRepeatCount", 400, message));
    };
    status["untrackedRepeats"] = json!(count - tracked);
    store.apply(vec![put(store, kind, media_id, &status)])?;
    Ok(answer(&status))
}

/// Sets the score of the owner for a title, from 1 to 10. Null takes it away.
pub fn set_score(store: &mut Store, kind: &str, media_id: &str, score: &Value) -> Result<Value> {
    if kind == "video" {
        return Err(ApiError::new("immersionList.invalidMediaType", 400, "A channel has no score"));
    }
    if !score.is_null() && !score.as_i64().is_some_and(|score| (1..=MAX_SCORE).contains(&score)) {
        let message = format!("A score is a whole number from 1 to {MAX_SCORE}");
        return Err(ApiError::new("immersionList.invalidScore", 400, message));
    }
    let mut status = saved(store, kind, media_id, None)?;
    status["score"] = score.clone();
    store.apply(vec![put(store, kind, media_id, &status)])?;
    Ok(answer(&status))
}

/// Takes a title off the immersion list. `None` means that the list does not have it.
/// A title with logs stays hidden until the next log, because its logs and their XP stay.
pub fn unlist(store: &Store, kind: &str, media_id: &str, has_logs: bool) -> Option<Change> {
    let key = key(kind, media_id);
    if !has_logs {
        return store.document(Kind::MediaStatus, &key).map(|_| Change::Delete(Kind::MediaStatus, key));
    }
    let clear = |track: &mut Value| {
        track["status"] = Value::Null;
        track["completed"] = json!(false);
        track["completedAt"] = Value::Null;
    };
    let mut status = tracks::read(store, kind, media_id).unwrap_or_else(|| new_status(&owner_id(store), kind, media_id));
    status["hiddenFromList"] = json!(true);
    clear(&mut status);
    status["tracks"].as_object_mut().into_iter().flat_map(|tracks| tracks.values_mut()).for_each(clear);
    Some(put(store, kind, media_id, &status))
}
