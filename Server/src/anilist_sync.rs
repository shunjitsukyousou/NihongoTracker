//! Makes anime logs from the activity of a linked AniList account. Each entry of the activity
//! makes one log with its ID, so a repeated sync never counts an episode twice. Manga entries
//! count chapters, and no unit of a manga log fits them, so the sync skips them.
use std::collections::{BTreeMap, BTreeSet, HashSet};

use chrono::{DateTime, Duration, TimeZone, Utc};
use serde_json::{json, Value};

use crate::api::logs::remove_changes;
use crate::error::{ApiError, Result};
use crate::languages;
use crate::log::{date_text, new_id, parse_date, Log};
use crate::media::latin_name;
use crate::status;
use crate::store::{Change, Kind, Store};
use crate::user::owner_id;
use crate::xp::{self, Amounts};

const KEY: &str = "anilist";
const MAX_RANGE: i64 = 500;
pub const MAX_PAGES: usize = 10;
pub const MAX_PAGES_OF_FULL_SYNC: usize = 60;
const SYNC_MINUTES: i64 = 30;
const COOLDOWN_SECONDS: i64 = 60;
/// AniList tokens are valid for a year, and nobody can renew them.
const TOKEN_SECONDS: i64 = 365 * 24 * 60 * 60;
const MAX_ERROR: usize = 300;

/// The saved link with the access token. Do not send it to the client.
pub fn link(store: &Store) -> Option<&Value> {
    store.document(Kind::Anilist, KEY)
}

pub fn linked(store: &Store) -> Result<&Value> {
    link(store).ok_or_else(|| ApiError::new("anilist.notLinked", 400, "No AniList account is linked"))
}

fn date(link: &Value, field: &str) -> Option<DateTime<Utc>> {
    link[field].as_str().and_then(parse_date)
}

/// The token, or `None` after its end. AniList also gives public activity without a token.
pub fn token(link: &Value) -> Option<&str> {
    let is_valid = date(link, "tokenExpiry").is_none_or(|end| end > Utc::now());
    link["accessToken"].as_str().filter(|_| is_valid)
}

/// The link without the access token.
pub fn report(store: &Store) -> Value {
    let Some(link) = link(store) else { return json!({ "linked": false }) };
    let mut report = json!({ "linked": true });
    for field in [
        "anilistId", "anilistUsername", "anilistAvatar", "autoSync", "excludedMedia", "linkedAt", "lastSyncedAt",
        "lastSyncStatus", "lastSyncError", "syncedLogCount", "fullSyncIncludeExistingMedia", "lastActivityId", "syncFrom",
        "tokenExpiry",
    ] {
        report[field] = link[field].clone();
    }
    report["language"] = json!(link["language"].as_str().unwrap_or(languages::JAPANESE));
    report["hasCompletedFullSync"] = json!(link["fullSyncCompletedAt"].is_string());
    report["tokenExpired"] = json!(date(link, "tokenExpiry").is_some_and(|end| end <= Utc::now()));
    report
}

fn save(store: &mut Store, link: Value) -> Result<()> {
    store.apply(vec![Change::Put(Kind::Anilist, KEY.into(), link)])
}

/// Links an account. The same account keeps its place in the activity, and another one starts now.
pub fn set_link(store: &mut Store, viewer: &Value, token: &Value) -> Result<()> {
    let now = Utc::now();
    let before = link(store);
    let mut link = before.filter(|link| link["anilistId"] == viewer["id"]).cloned().unwrap_or_else(|| {
        json!({
            "autoSync": before.is_none_or(|link| link["autoSync"] != false), "excludedMedia": [], "lastActivityId": 0,
            "syncFrom": date_text(&now), "linkedAt": date_text(&now), "syncedLogCount": 0,
            "fullSyncIncludeExistingMedia": false, "fullSyncCompletedAt": null, "lastSyncedAt": null,
        })
    });
    let seconds = token["expires_in"].as_i64().filter(|seconds| (1..=10 * TOKEN_SECONDS).contains(seconds)).unwrap_or(TOKEN_SECONDS);
    link["anilistId"] = viewer["id"].clone();
    link["anilistUsername"] = viewer["name"].clone();
    link["anilistAvatar"] = viewer["avatar"]["large"].clone();
    link["accessToken"] = token["access_token"].clone();
    link["tokenExpiry"] = json!(date_text(&(now + Duration::seconds(seconds))));
    (link["lastSyncStatus"], link["lastSyncError"]) = (Value::Null, Value::Null);
    save(store, link)
}

/// Removes the link. The logs stay, because they are real immersion.
pub fn unlink(store: &mut Store) -> Result<()> {
    store.apply(vec![Change::Delete(Kind::Anilist, KEY.into())])
}

pub fn update_settings(store: &mut Store, body: &Value) -> Result<Value> {
    let mut link = linked(store)?.clone();
    if body["autoSync"].is_boolean() {
        link["autoSync"] = body["autoSync"].clone();
    }
    // AniList lists anime, so new synced logs are Japanese until the user chooses another language.
    if body.get("language").is_some() {
        link["language"] = json!(languages::read(body)?.unwrap_or_else(|| languages::JAPANESE.into()));
    }
    if let Some(shows) = body["excludedMedia"].as_array() {
        let mut seen = HashSet::new();
        let shows = shows.iter().filter_map(|show| {
            let id = show["anilistId"].as_i64().filter(|id| seen.insert(*id))?;
            Some(json!({ "anilistId": id, "title": show["title"].as_str().unwrap_or_default(), "image": show["image"].as_str() }))
        });
        link["excludedMedia"] = shows.collect();
    }
    save(store, link)?;
    Ok(report(store))
}

pub fn check_cooldown(store: &Store) -> Result<()> {
    let last = date(linked(store)?, "lastSyncedAt");
    if last.is_some_and(|last| Utc::now() - last < Duration::seconds(COOLDOWN_SECONDS)) {
        return Err(ApiError::new("anilist.syncCooldown", 429, "Please wait a moment before syncing again"));
    }
    Ok(())
}

/// Whether the background work must sync now.
pub fn is_due(store: &Store) -> bool {
    link(store).is_some_and(|link| {
        let last = date(link, "lastSyncedAt");
        link["autoSync"] != false && last.is_none_or(|last| Utc::now() - last >= Duration::minutes(SYNC_MINUTES))
    })
}

/// The episodes of an activity entry, with the first and the last one. `None` means that the entry
/// has no episodes, such as a new status. AniList writes `5`, or `12 - 14` for more episodes.
pub fn episodes(status: Option<&str>, progress: Option<&str>) -> Option<(i64, i64)> {
    // This also finds "rewatched episode". A second time is still immersion.
    if !status?.to_lowercase().contains("watched episode") {
        return None;
    }
    let number = |part: &str| {
        let part = part.trim_start();
        let end = part.find(|letter: char| !letter.is_ascii_digit()).unwrap_or(part.len());
        part[..end].parse::<i64>().ok()
    };
    let mut numbers = progress?.split('-').filter_map(number);
    let first = numbers.next()?;
    let last = numbers.next().unwrap_or(first);
    // A reversed or very long range is wrong data.
    Some((first, if (first..first + MAX_RANGE).contains(&last) { last } else { first }))
}

/// One activity entry with episodes.
#[derive(Clone, Debug)]
pub struct Watched {
    id: i64,
    pub media_id: i64,
    first: i64,
    last: i64,
    is_rewatch: bool,
    date: DateTime<Utc>,
}

fn read_entry(entry: &Value) -> Option<Watched> {
    if entry["media"]["type"] != "ANIME" {
        return None;
    }
    let status = entry["status"].as_str();
    let (first, last) = episodes(status, entry["progress"].as_str())?;
    Some(Watched {
        id: entry["id"].as_i64()?,
        media_id: entry["media"]["id"].as_i64()?,
        first,
        last,
        is_rewatch: status.is_some_and(|status| status.to_lowercase().contains("rewatched")),
        date: Utc.timestamp_opt(entry["createdAt"].as_i64()?, 0).single()?,
    })
}

#[derive(Clone, Copy)]
pub struct Options {
    /// Reads all activity, not only the new entries.
    pub is_full: bool,
    /// For a full sync: also logs episodes of titles that have a log.
    pub with_logged_titles: bool,
}

/// Where a sync starts: after an entry, or at a time in seconds when there is no entry yet. The
/// time of the link stops the first sync from logging years of activity.
pub fn start(link: &Value, options: Options) -> (i64, Option<i64>) {
    if options.is_full {
        return (0, None);
    }
    let last = link["lastActivityId"].as_i64().unwrap_or(0);
    (last, date(link, "syncFrom").filter(|_| last == 0).map(|date| date.timestamp()))
}

pub fn is_new(entry: &Value, (last, since): (i64, Option<i64>)) -> bool {
    entry["id"].as_i64().is_some_and(|id| id > last)
        && since.is_none_or(|since| entry["createdAt"].as_i64().is_some_and(|date| date > since))
}

fn logged_entries(store: &Store) -> HashSet<i64> {
    store.logs().filter_map(|log| log.anilist_activity_id).collect()
}

/// The entries that need a log, the number of entries that the sync skips, and how many of them
/// are skipped because their title has a log.
pub fn pending(store: &Store, link: &Value, entries: &[Value], options: Options) -> (Vec<Watched>, usize, usize) {
    let excluded: HashSet<i64> =
        link["excludedMedia"].as_array().into_iter().flatten().filter_map(|show| show["anilistId"].as_i64()).collect();
    let mut watched: Vec<Watched> = entries.iter().filter_map(read_entry).collect();
    watched.retain(|entry| !excluded.contains(&entry.media_id));
    let mut existing = 0;
    if options.is_full && !options.with_logged_titles {
        let logged: HashSet<&str> =
            store.logs().filter(|log| log.kind == "anime").filter_map(|log| log.media_id.as_deref()).collect();
        let before = watched.len();
        watched.retain(|entry| !logged.contains(entry.media_id.to_string().as_str()));
        existing = before - watched.len();
    }
    let skipped = entries.len() - watched.len();
    let mut seen = logged_entries(store);
    watched.retain(|entry| seen.insert(entry.id));
    (watched, skipped, existing)
}

#[derive(Default)]
pub struct Counts {
    pub created: usize,
    pub updated: usize,
    pub media: usize,
}

fn fill(log: &mut Log, entry: &Watched, media: Option<&Value>, store: &Store) {
    let count = (entry.last - entry.first + 1) as f64;
    let minutes = media.and_then(|media| media["episodeDuration"].as_f64()).filter(|minutes| *minutes > 0.0);
    log.kind = "anime".into();
    log.media_id = Some(entry.media_id.to_string());
    log.anilist_activity_id = Some(entry.id);
    (log.anilist_progress_start, log.anilist_progress_end) = (Some(entry.first), Some(entry.last));
    log.anilist_rewatch = entry.is_rewatch;
    (log.episodes, log.time) = (Some(count), minutes.map(|minutes| count * minutes));
    if log.description.is_empty() {
        log.description = media.and_then(latin_name).unwrap_or("AniList entry").into();
    }
    log.is_adult = media.is_some_and(|media| media["isAdult"] == true);
    log.date = entry.date;
    log.updated_at = Utc::now();
    let difficulty = xp::normalize_jiten(media.and_then(|media| media["jitenDifficulty"].as_f64()));
    let (xp, breakdown) = xp::for_new_log(store, &Amounts::from(&*log), languages::of_log(log), difficulty);
    (log.xp, log.xp_breakdown) = (xp, Some(breakdown));
}

/// Finds the logs that an entry replaces. AniList joins updates of one title that are close in
/// time: it deletes their entries and makes a new one for the complete range. An entry that the
/// activity still has (`alive`) was not joined, and a second time never replaces the first one.
fn replaced(store: &Store, entry: &Watched, alive: &HashSet<i64>) -> Vec<Log> {
    let media_id = entry.media_id.to_string();
    let is_inside = |log: &&Log| {
        log.kind == "anime"
            && log.media_id.as_deref() == Some(media_id.as_str())
            && log.anilist_rewatch == entry.is_rewatch
            && log.anilist_activity_id.is_some_and(|id| id < entry.id && !alive.contains(&id))
            && log.anilist_progress_start.is_some_and(|first| first >= entry.first)
            && log.anilist_progress_end.is_some_and(|last| last <= entry.last)
    };
    let mut logs: Vec<Log> = store.logs().filter(is_inside).cloned().collect();
    logs.sort_by_key(|log| log.anilist_activity_id);
    logs
}

/// Saves the logs of new entries. `found` has titles that the database does not have, by ID. All
/// XP of a sync uses the level before it.
pub fn save_logs(store: &mut Store, new: &[Watched], entries: &[Value], found: &BTreeMap<String, Value>) -> Result<Counts> {
    let mut counts = Counts::default();
    // A second sync can have saved some entries while this one asked AniList.
    let logged = logged_entries(store);
    let new: Vec<&Watched> = new.iter().filter(|entry| !logged.contains(&entry.id)).collect();
    let alive: HashSet<i64> = entries.iter().filter_map(|entry| entry["id"].as_i64()).collect();
    let now = Utc::now();
    let mut titles: BTreeMap<String, Value> = BTreeMap::new();
    for id in new.iter().map(|entry| entry.media_id.to_string()).collect::<BTreeSet<_>>() {
        let known = store.title(&id, "anime").cloned();
        let is_known = known.is_some();
        if let Some(mut title) = known.or_else(|| found.get(&id).cloned()) {
            if !is_known {
                title["_id"] = json!(new_id());
                counts.media += 1;
            }
            titles.insert(id, title);
        }
    }

    let mut used: HashSet<String> = HashSet::new();
    let (mut before, mut after, mut deleted, mut created) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
    for entry in new {
        let media = titles.get(&entry.media_id.to_string());
        let mut old = replaced(store, entry, &alive);
        old.retain(|log| used.insert(log.id.clone()));
        if old.is_empty() {
            // A joined entry keeps the language of its first log, which the user can change.
            let language = link(store).and_then(|link| link["language"].as_str()).and_then(languages::parse);
            let language = language.and_then(languages::stored);
            let mut log = Log { id: new_id(), user: owner_id(store), created_at: now, language, ..Log::default() };
            fill(&mut log, entry, media, store);
            created.push(log);
            continue;
        }
        // The first log keeps its ID, its comments, and its tags.
        let first = old.remove(0);
        let mut log = first.clone();
        fill(&mut log, entry, media, store);
        before.push(first);
        after.push(log);
        deleted.extend(old);
    }
    (counts.created, counts.updated) = (created.len(), after.len());

    let is_missing = |(id, _): &(&String, &Value)| store.title(id, "anime").is_none();
    let mut changes: Vec<Change> =
        titles.iter().filter(is_missing).map(|(_, title)| Change::PutMedia(title.clone())).collect();
    changes.extend(after.iter().map(|log| Change::PutLog(Box::new(log.clone()))));
    before.extend(deleted.iter().cloned());
    changes.extend(remove_changes(store, &deleted));
    changes.extend(status::after_change(store, &before, &after));
    store.apply(changes)?;

    let mut of_title: BTreeMap<String, Vec<Log>> = BTreeMap::new();
    for log in &created {
        of_title.entry(log.media_id.clone().unwrap_or_default()).or_default().push(log.clone());
    }
    let mut changes: Vec<Change> = created.into_iter().map(|log| Change::PutLog(Box::new(log))).collect();
    changes.extend(of_title.iter().filter_map(|(id, logs)| status::after_new_logs(store, logs, titles.get(id))));
    store.apply(changes)?;
    Ok(counts)
}

/// Saves the place in the activity after a sync.
pub fn finish(store: &mut Store, entries: &[Value], created: usize, options: Options) -> Result<()> {
    let mut link = linked(store)?.clone();
    let newest = entries.iter().filter_map(|entry| entry["id"].as_i64()).max().unwrap_or(0);
    let now = json!(date_text(&Utc::now()));
    link["lastActivityId"] = json!(link["lastActivityId"].as_i64().unwrap_or(0).max(newest));
    link["lastSyncedAt"] = now.clone();
    (link["lastSyncStatus"], link["lastSyncError"]) = (json!("ok"), Value::Null);
    link["syncedLogCount"] = json!(link["syncedLogCount"].as_u64().unwrap_or(0) + created as u64);
    if options.is_full {
        link["fullSyncCompletedAt"] = now;
        link["fullSyncIncludeExistingMedia"] = json!(options.with_logged_titles);
        link["syncFrom"] = Value::Null;
    }
    save(store, link)
}

pub fn finish_with_error(store: &mut Store, message: &str) {
    let Some(mut link) = link(store).cloned() else { return };
    link["lastSyncedAt"] = json!(date_text(&Utc::now()));
    link["lastSyncStatus"] = json!("error");
    link["lastSyncError"] = json!(message.chars().take(MAX_ERROR).collect::<String>());
    if let Err(error) = save(store, link) {
        eprintln!("Could not save the state of the AniList sync: {error}");
    }
}
