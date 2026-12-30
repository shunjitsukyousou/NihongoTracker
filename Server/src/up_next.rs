//! The planned titles in the order of the owner, and the title to start after a finished one.
use chrono::{DateTime, Duration, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::{date_text, parse_date};
use crate::media::card;
use crate::status::{self, key, Passes};
use crate::store::{Kind, Store};
use crate::{languages, settings, tracks, user};

/// Home does not suggest a title after an older finish.
const SUGGEST_DAYS: i64 = 14;

fn moment(value: &Value) -> Option<DateTime<Utc>> {
    value.as_str().and_then(parse_date)
}

fn key_of(status: &Value) -> Option<String> {
    Some(key(status["type"].as_str()?, status["mediaId"].as_str()?))
}

fn card_of(store: &Store, status: &Value) -> Option<Value> {
    store.known(status["mediaId"].as_str()?, status["type"].as_str()?).map(card)
}

/// The planned titles. The ones that the owner did not place yet come last, the oldest plan first.
pub fn titles(store: &Store) -> Vec<Value> {
    let saved = &user::owner(store)["settings"]["upNext"];
    let places: Vec<&str> = saved["titles"].as_array().into_iter().flatten().filter_map(Value::as_str).collect();
    let saved_at = moment(&saved["savedAt"]);
    let planned = store.documents(Kind::MediaStatus).filter(|status| status["status"] == "planning" && status["hiddenFromList"] != true);
    let mut planned: Vec<_> = planned
        .filter_map(|status| {
            let key = key_of(status)?;
            // A title that left the plan and came back does not get its old place.
            let is_placed = moment(&status["plannedAt"]).is_none_or(|planned| saved_at.is_some_and(|saved| planned <= saved));
            let place = places.iter().position(|place| *place == key).filter(|_| is_placed).unwrap_or(usize::MAX);
            let since = moment(&status["plannedAt"]).or_else(|| moment(&status["createdAt"]));
            Some(((place, since, key), card_of(store, status)?))
        })
        .collect();
    planned.sort_by(|a, b| a.0.cmp(&b.0));
    planned.into_iter().map(|(_, card)| card).collect()
}

/// Saves the order. A title that is not planned can be in the request, because another window can be older.
pub fn save(store: &mut Store, body: &Value) -> Result<Vec<Value>> {
    let Some(wanted) = body["titles"].as_array() else {
        return Err(ApiError::invalid("The titles are required"));
    };
    let mut keys: Vec<String> = Vec::new();
    for title in wanted {
        let (kind, id) = status::read_title(&title["type"], &title["mediaId"])?;
        let key = key(&kind, &id);
        let is_planned = store.document(Kind::MediaStatus, &key).is_some_and(|status| status["status"] == "planning");
        if is_planned && !keys.contains(&key) {
            keys.push(key);
        }
    }
    settings::set(store, "upNext", json!({ "titles": keys, "savedAt": date_text(&Utc::now()) }))?;
    Ok(titles(store))
}

/// The newest finished title, while the owner did not start another one after it.
fn finished(store: &Store, now: DateTime<Utc>) -> Option<(DateTime<Utc>, Value)> {
    // Each language of a title counts, because the owner can finish one while another one is open.
    let tracks = || store.documents(Kind::MediaStatus).flat_map(tracks::each);
    let done = tracks().filter(|status| status["completed"] == true);
    let (date, title) = done.filter_map(|status| Some((moment(&status["completedAt"])?, status))).max_by_key(|(date, _)| *date)?;
    if date < now - Duration::days(SUGGEST_DAYS) {
        return None;
    }
    let passes = Passes::read(store);
    let has_started = |status: &Value| {
        let chosen = ["keptAt", "startedAt"].iter().filter_map(|field| moment(&status[*field])).any(|start| start >= date);
        let is_own = |log: &&crate::log::Log| {
            status["type"] == log.kind.as_str() && status["mediaId"].as_str() == log.media_id.as_deref() && passes.has_current(log)
                && tracks::language(status).is_none_or(|code| languages::of_log(log) == code)
        };
        chosen || store.logs().filter(is_own).filter_map(|log| log.known_date()).min().is_some_and(|first| first > date)
    };
    let is_other_started = tracks().filter(|status| status["status"] == "in_progress").any(|status| has_started(&status));
    (!is_other_started).then_some((date, title))
}

/// What to start next. `finished` is null when Home has nothing to suggest.
pub fn report(store: &Store, now: DateTime<Utc>) -> Value {
    let skipped = moment(&user::owner(store)["settings"]["upNextSkippedAt"]);
    let finished = finished(store, now).filter(|(date, _)| skipped.is_none_or(|skipped| *date > skipped));
    json!({ "titles": titles(store), "finished": finished.and_then(|(_, status)| card_of(store, &status)) })
}

/// Home stops to suggest a title after the newest finished one.
pub fn skip(store: &mut Store, now: DateTime<Utc>) -> Result<()> {
    let Some((date, _)) = finished(store, now) else { return Ok(()) };
    settings::set(store, "upNextSkippedAt", json!(date_text(&date)))
}
