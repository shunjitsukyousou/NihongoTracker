//! The status of a title in the immersion list. Logs start a title and can complete it.
//! A repeat (a rewatch or a reread) is a new pass of the title, and each log keeps its pass.
use std::collections::{BTreeSet, HashMap, HashSet};

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::languages;
use crate::log::{date_text, new_id, parse_date, Log};
use crate::store::{Change, Kind, Store};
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

pub fn current_pass(store: &Store, kind: &str, media_id: &str) -> i64 {
    pass_of(store.document(Kind::MediaStatus, &key(kind, media_id)))
}

/// The pass that a title had on a date.
pub fn pass_on(status: Option<&Value>, date: DateTime<Utc>) -> i64 {
    let Some(status) = status else { return 1 };
    let earlier = status["finished"].as_array().into_iter().flatten();
    let starts = earlier.chain([status]).map(|pass| pass["startedAt"].as_str().and_then(parse_date));
    let started = starts.enumerate().filter(|(_, start)| start.is_some_and(|start| start <= date));
    started.last().map_or(1, |(index, _)| index as i64 + 1)
}

/// The titles in a later pass, to select the logs of the current pass of many titles.
pub struct Passes<'a>(HashMap<(&'a str, &'a str), i64>);

impl<'a> Passes<'a> {
    pub fn read(store: &'a Store) -> Self {
        let later = store.documents(Kind::MediaStatus).filter(|status| pass_of(Some(status)) > 1);
        Self(later.filter_map(|status| {
            Some(((status["type"].as_str()?, status["mediaId"].as_str()?), pass_of(Some(status))))
        }).collect())
    }

    pub fn has_current(&self, log: &Log) -> bool {
        let title = (log.kind.as_str(), log.media_id.as_deref().unwrap_or_default());
        self.0.get(&title).is_none_or(|pass| log.pass() >= *pass)
    }
}

/// The dates on which the user finished a title, oldest first.
pub fn finishes(status: &Value) -> Vec<DateTime<Utc>> {
    let earlier = status["finished"].as_array().into_iter().flatten();
    let current = Some(status).filter(|status| status["completed"] == true);
    earlier.chain(current).filter_map(|pass| pass["completedAt"].as_str().and_then(parse_date)).collect()
}

/// A title with the dates on which the user finished it.
pub struct Finished<'a> {
    pub kind: &'a str,
    pub id: &'a str,
    pub dates: Vec<DateTime<Utc>>,
    /// The number of passes that the user finished without a known date.
    pub undated: usize,
}

/// All titles with a status. A finished title has no language of its own, so its logs give it when
/// the store shows only one language.
pub fn finished_titles(store: &Store) -> impl Iterator<Item = Finished<'_>> {
    store.documents(Kind::MediaStatus).filter_map(|status| {
        let kind = status["type"].as_str().unwrap_or_default();
        let id = status["mediaId"].as_str().unwrap_or_default();
        let dates = finishes(status);
        let passes = earlier_passes(status) as usize + usize::from(status["completed"] == true);
        let is_of_title = |log: &Log| log.kind == kind && log.media_id.as_deref() == Some(id);
        let is_shown = passes > 0 && (store.scope().is_none() || store.logs().any(is_of_title));
        is_shown.then(|| Finished { kind, id, undated: passes.saturating_sub(dates.len()), dates })
    })
}

/// The types and the IDs of the titles with a log in a language.
pub fn titles_in<'a>(store: &'a Store, language: &str) -> HashSet<(&'a str, &'a str)> {
    let logs = store.logs().filter(|log| languages::of_log(log) == language);
    logs.filter_map(|log| Some((log.kind.as_str(), log.media_id.as_deref()?))).collect()
}

fn earlier_passes(status: &Value) -> i64 {
    status["finished"].as_array().map_or(0, |finished| finished.len() as i64)
}

/// The repeats that this app saw. A repeat counts when the user finishes it.
fn tracked_repeats(status: &Value) -> i64 {
    (earlier_passes(status) + i64::from(status["completed"] == true) - 1).max(0)
}

/// Adds the pass and the repeats of a title to an answer.
pub fn add_repeats(body: &mut Value, status: &Value) {
    let untracked = status["untrackedRepeats"].as_i64().unwrap_or(0);
    body["pass"] = json!(pass_of(Some(status)));
    body["repeatCount"] = json!(tracked_repeats(status) + untracked);
    body["trackedRepeats"] = json!(tracked_repeats(status));
    body["finishDates"] = json!(finishes(status).iter().map(date_text).collect::<Vec<_>>());
}

pub fn is_completed(store: &Store, log: &Log) -> bool {
    let id = log.media_id.as_deref().unwrap_or_default();
    store.document(Kind::MediaStatus, &key(&log.kind, id)).is_some_and(|status| status["completed"] == true)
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
fn evaluate(mut status: Value, before: Finish, finished: Finish) -> Value {
    let manual = status["autoCompleteSuppressed"] == true;
    let kept = manual && status["status"].as_str().is_some_and(|status| status != "in_progress");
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

/// The finish that the saved logs of a pass and the saved length give.
fn saved_finish<'a>(store: &'a Store, kind: &str, id: &str, pass: i64) -> Finish<'a> {
    let logs = store.logs().filter(|log| log.kind == kind && log.media_id.as_deref() == Some(id) && log.pass() >= pass);
    finish(kind, store.media(id, kind), logs)
}

fn new_status(user: &str, kind: &str, media_id: &str) -> Value {
    json!({
        "_id": new_id(), "user": user, "mediaId": media_id, "type": kind, "status": null,
        "completed": false, "completedAt": null, "autoCompleteSuppressed": false,
        "createdAt": date_text(&Utc::now()),
    })
}

/// Starts or completes a title. All logs must be of this title.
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
    status["hiddenFromList"] = json!(false);
    // A YouTube channel has no status. Its record only keeps it in the list.
    if kind != "video" && (status["status"].is_null() || status["status"] == "planning") && status["completed"] != true {
        status["status"] = json!("in_progress");
    }
    let pass = pass_of(Some(&status));
    let before = saved_finish(store, kind, id, pass);
    let logs = store.logs().filter(|other| other.kind == kind && other.media_id.as_deref() == Some(id));
    let logs = logs.chain(new).filter(|log| log.pass() >= pass);
    let status = evaluate(status, before, finish(kind, media, logs));
    Some(Change::Put(Kind::MediaStatus, key, status))
}

/// The status of a title after its deleted logs come back. `kept` has its statuses from before the
/// deletes, the newest first. All logs must be of this title. A log can also replace a changed one.
pub fn after_restore(store: &Store, back: &[Log], media: Option<&Value>, kept: &[&Value]) -> Option<Change> {
    let log = back.first()?;
    let id = log.media_id.as_deref()?;
    let key = key(&log.kind, id);
    let current = store.document(Kind::MediaStatus, &key);
    let Some(before) = current.or(kept.first().copied()) else { return after_new_logs(store, back, media) };
    let pass = pass_of(Some(before));
    let ids: BTreeSet<&str> = back.iter().map(|log| log.id.as_str()).collect();
    let logs = store.logs().filter(|other| other.kind == log.kind && other.media_id.as_deref() == Some(id));
    let logs = logs.filter(|other| !ids.contains(other.id.as_str())).chain(back).filter(|log| log.pass() >= pass);
    let mut status = evaluate(before.clone(), saved_finish(store, &log.kind, id, pass), finish(&log.kind, media, logs));
    // The title was finished on the old day, not on the day of the restore.
    let finished = kept.iter().find(|kept| kept["completed"] == true && pass_of(Some(kept)) == pass);
    if let Some(finished) = finished.filter(|_| status["completed"] == true && before["completed"] != true) {
        status["completedAt"] = finished["completedAt"].clone();
    }
    (current != Some(&status)).then(|| Change::Put(Kind::MediaStatus, key, status))
}

/// Checks the statuses again after an edit or a deletion.
pub fn after_change(store: &Store, before: &[Log], after: &[Log]) -> Vec<Change> {
    let changed: BTreeSet<&str> = before.iter().map(|log| log.id.as_str()).collect();
    let titles: BTreeSet<(&str, &str)> = before
        .iter()
        .chain(after)
        .filter_map(|log| Some((log.kind.as_str(), log.media_id.as_deref()?)))
        .collect();
    let check = |(kind, id): (&str, &str)| {
        let key = key(kind, id);
        let status = store.document(Kind::MediaStatus, &key)?;
        let logs = store.logs().filter(|log| !changed.contains(log.id.as_str())).chain(after);
        let pass = pass_of(Some(status));
        let is_current = |log: &&Log| log.kind == kind && log.media_id.as_deref() == Some(id) && log.pass() >= pass;
        let logs = logs.filter(is_current);
        let result = evaluate(status.clone(), saved_finish(store, kind, id, pass), finish(kind, store.media(id, kind), logs));
        (result != *status).then(|| Change::Put(Kind::MediaStatus, key, result))
    };
    titles.into_iter().filter_map(check).collect()
}

/// Checks the status of a title whose length changes. `media` has the new length.
pub fn after_new_length(store: &Store, kind: &str, id: &str, media: &Value) -> Option<Change> {
    let key = key(kind, id);
    let status = store.document(Kind::MediaStatus, &key)?;
    let pass = pass_of(Some(status));
    let logs = store.logs().filter(|log| log.kind == kind && log.media_id.as_deref() == Some(id) && log.pass() >= pass);
    let result = evaluate(status.clone(), saved_finish(store, kind, id, pass), finish(kind, Some(media), logs));
    (result != *status).then(|| Change::Put(Kind::MediaStatus, key, result))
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
                && status["score"].is_null()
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

/// The record of a title after the user chose its status. `date` is for a completed title.
/// `autoCompleteSuppressed` marks a status that the logs do not change.
fn chosen(store: &Store, kind: &str, media_id: &str, wanted: Option<&str>, date: DateTime<Utc>) -> Value {
    let completed = wanted == Some("completed");
    let saved = store.document(Kind::MediaStatus, &key(kind, media_id)).cloned();
    let mut status = saved.unwrap_or_else(|| new_status(&owner_id(store), kind, media_id));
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
pub fn keep(store: &mut Store, kind: &str, media_id: &str) -> Result<Value> {
    let mut status = saved(store, kind, media_id)?;
    status["keptAt"] = json!(date_text(&Utc::now()));
    store.apply(vec![Change::Put(Kind::MediaStatus, key(kind, media_id), status.clone())])?;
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
    let key = key(&kind, &id);
    let was_finished = store.document(Kind::MediaStatus, &key).is_some_and(|status| status["completed"] == true);
    let mut status = chosen(store, &kind, &id, wanted, date);
    if is_auto {
        status["autoCompleteSuppressed"] = json!(false);
    }
    store.apply(vec![Change::Put(Kind::MediaStatus, key, status.clone())])?;
    let mut body = answer(&status);
    body["justFinished"] = json!(!was_finished && status["completed"] == true);
    Ok(body)
}

fn answer(status: &Value) -> Value {
    let mut body = json!({
        "mediaId": status["mediaId"], "type": status["type"], "status": status["status"],
        "isCompleted": status["completed"] == true, "completedAt": status["completedAt"],
        "autoCompleteSuppressed": status["autoCompleteSuppressed"], "score": status["score"], "newAchievements": [],
    });
    add_repeats(&mut body, status);
    body
}

fn saved(store: &Store, kind: &str, media_id: &str) -> Result<Value> {
    let missing = || ApiError::new("immersionList.mediaNotFound", 404, "Media not found in your immersion list");
    store.document(Kind::MediaStatus, &key(kind, media_id)).cloned().ok_or_else(missing)
}

/// Starts a finished title again. Its logs stay, and new logs belong to the new pass.
pub fn start_again(store: &mut Store, kind: &str, media_id: &str) -> Result<Value> {
    let mut status = saved(store, kind, media_id)?;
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
    store.apply(vec![Change::Put(Kind::MediaStatus, key(kind, media_id), status.clone())])?;
    Ok(answer(&status))
}

/// Goes back to the finished pass before an open one. The logs of the open pass move to it.
pub fn cancel_repeat(store: &mut Store, kind: &str, media_id: &str) -> Result<Value> {
    let mut status = saved(store, kind, media_id)?;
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
    let mut changes = vec![Change::Put(Kind::MediaStatus, key(kind, media_id), status.clone())];
    let is_open = |log: &&Log| log.kind == kind && log.media_id.as_deref() == Some(media_id) && log.pass() >= pass;
    changes.extend(store.logs().filter(is_open).map(|log| {
        let mut log = log.clone();
        log.set_pass(pass - 1);
        log.updated_at = now;
        Change::PutLog(Box::new(log))
    }));
    changes.extend(crate::forecasts::move_to_pass(store, media_id, kind, pass, pass - 1));
    store.apply(changes)?;
    Ok(answer(&status))
}

/// Sets the repeats of a title, with the ones from before the user had this app.
pub fn set_repeats(store: &mut Store, kind: &str, media_id: &str, count: &Value) -> Result<Value> {
    let mut status = saved(store, kind, media_id)?;
    if earlier_passes(&status) == 0 && status["completed"] != true {
        return Err(ApiError::new("immersionList.notCompleted", 409, "Only a completed title can have repeats"));
    }
    let tracked = tracked_repeats(&status);
    let Some(count) = count.as_i64().filter(|count| (tracked..=MAX_REPEATS).contains(count)) else {
        let message = format!("Enter a whole number from {tracked} to {MAX_REPEATS}");
        return Err(ApiError::new("immersionList.invalidRepeatCount", 400, message));
    };
    status["untrackedRepeats"] = json!(count - tracked);
    store.apply(vec![Change::Put(Kind::MediaStatus, key(kind, media_id), status.clone())])?;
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
    let mut status = saved(store, kind, media_id)?;
    status["score"] = score.clone();
    store.apply(vec![Change::Put(Kind::MediaStatus, key(kind, media_id), status.clone())])?;
    Ok(answer(&status))
}

/// Takes a title off the immersion list. `None` means that the list does not have it.
/// A title with logs stays hidden until the next log, because its logs and their XP stay.
pub fn unlist(store: &Store, kind: &str, media_id: &str, has_logs: bool) -> Option<Change> {
    let key = key(kind, media_id);
    let saved = store.document(Kind::MediaStatus, &key).cloned();
    if !has_logs {
        return saved.map(|_| Change::Delete(Kind::MediaStatus, key));
    }
    let mut status = saved.unwrap_or_else(|| new_status(&owner_id(store), kind, media_id));
    status["hiddenFromList"] = json!(true);
    status["status"] = Value::Null;
    status["completed"] = json!(false);
    status["completedAt"] = Value::Null;
    Some(Change::Put(Kind::MediaStatus, key, status))
}
