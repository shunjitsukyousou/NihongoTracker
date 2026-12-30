//! The current media widget of the profile: up to three unfinished titles that the owner logged in
//! the last 30 days. A title in two languages is there once for each of them.
use std::collections::HashMap;

use chrono::{DateTime, Duration, Utc};
use serde_json::{json, Value};

use crate::languages;
use crate::log::{date_text, Log};
use crate::stats::number;
use crate::status;
use crate::store::Store;

pub const TYPES: [&str; 8] = ["anime", "manga", "light-novel", "vn", "game", "movie", "tv show", "book"];
const LIMIT: usize = 3;
const RECENT_DAYS: i64 = 30;
/// More candidates than the limit, because finished and paused titles drop out later.
const CANDIDATES: usize = 20;
const INACTIVE: [&str; 4] = ["completed", "dropped", "paused", "planning"];
/// Types whose length is in characters. Jiten gives the count when the title has none.
const CHARACTER_TYPES: [&str; 5] = ["manga", "light-novel", "vn", "game", "book"];

#[derive(Default)]
struct Totals {
    episodes: f64,
    chars: f64,
    pages: f64,
    time: f64,
}

pub struct Candidate {
    kind: String,
    id: String,
    language: String,
    media: Value,
    last: DateTime<Utc>,
    totals: Totals,
    status: Option<Value>,
}

impl Candidate {
    pub fn key(&self) -> String {
        status::key(&self.kind, &self.id)
    }

    /// The title and type that Jiten reads, when the title has no character count.
    pub fn jiten_lookup(&self) -> Option<(&str, &str, &Value)> {
        let missing = positive(&self.media["characters"]).is_none();
        (missing && CHARACTER_TYPES.contains(&self.kind.as_str())).then_some((&self.kind, &self.id, &self.media))
    }
}

fn positive(value: &Value) -> Option<f64> {
    value.as_f64().filter(|value| *value > 0.0)
}

/// The recently logged titles that a status does not take out, newest first.
pub fn candidates(store: &Store, now: DateTime<Utc>) -> Vec<Candidate> {
    let since = now - Duration::days(RECENT_DAYS);
    let mut last: HashMap<(&str, &str, &str), &Log> = HashMap::new();
    let mut totals: HashMap<(&str, &str, &str), Totals> = HashMap::new();
    let passes = status::Passes::read(store);
    for log in store.logs().filter(|log| TYPES.contains(&log.kind.as_str())) {
        let Some(id) = log.media_id.as_deref().filter(|id| !id.is_empty()) else { continue };
        let key = (log.kind.as_str(), id, languages::of_log(log));
        if let Some(date) = log.known_date().filter(|date| (since..=now).contains(date)) {
            let newest = last.entry(key).or_insert(log);
            if date > newest.date {
                *newest = log;
            }
        }
        if !passes.has_current(log) {
            continue;
        }
        let sum = totals.entry(key).or_default();
        sum.episodes += log.episodes.unwrap_or(0.0);
        sum.chars += log.chars.unwrap_or(0.0);
        sum.pages += log.pages.unwrap_or(0.0);
        sum.time += log.time.unwrap_or(0.0);
    }
    let mut recent: Vec<_> = last.into_iter().collect();
    recent.sort_by(|a, b| b.1.date.cmp(&a.1.date).then_with(|| a.0.cmp(&b.0)));
    recent
        .into_iter()
        .take(CANDIDATES)
        .filter_map(|((kind, id, language), last)| {
            if passes.is_completed(last) {
                return None;
            }
            let status = passes.status(last);
            if let Some(status) = &status {
                let inactive = status["status"].as_str().is_some_and(|name| INACTIVE.contains(&name));
                if status["hiddenFromList"] == true || inactive {
                    return None;
                }
            }
            let mut media = store.title(id, kind)?.clone();
            media["originalLanguage"] = json!(languages::to_show(store, kind, id));
            let totals = totals.remove(&(kind, id, language)).unwrap_or_default();
            let (kind, id, language) = (kind.into(), id.into(), language.into());
            Some(Candidate { kind, id, language, media, last: last.date, totals, status })
        })
        .collect()
}

/// The progress toward the length of the title. `None` when the length is unknown.
fn progress(candidate: &Candidate, characters: Option<f64>) -> Option<(&'static str, f64, f64)> {
    let media = &candidate.media;
    let totals = &candidate.totals;
    let with = |unit, current, total: Option<f64>| total.map(|total| (unit, current, total));
    match candidate.kind.as_str() {
        "anime" | "tv show" => with("episodes", totals.episodes, positive(&media["episodes"])),
        "movie" => with("minutes", totals.time, positive(&media["runtime"])),
        "book" => with("chars", totals.chars, characters).or_else(|| with("pages", totals.pages, positive(&media["pageCount"]))),
        _ => with("chars", totals.chars, characters),
    }
}

/// The items of the widget. `jiten` holds the Jiten character counts by `type:id`.
pub fn items(candidates: Vec<Candidate>, jiten: &HashMap<String, f64>) -> Value {
    let mut items = Vec::new();
    for candidate in candidates {
        let characters = positive(&candidate.media["characters"]).or_else(|| jiten.get(&candidate.key()).copied());
        let progress = progress(&candidate, characters);
        // A title at its full length is finished, unless the user set its status to in progress.
        let status = candidate.status.as_ref();
        let suppressed = status.is_some_and(|status| status["autoCompleteSuppressed"] == true);
        let in_progress = status.is_some_and(|status| status["status"] == "in_progress");
        if progress.is_some_and(|(_, current, total)| current >= total) && (!suppressed || in_progress) {
            continue;
        }
        let media = &candidate.media;
        items.push(json!({
            "mediaId": candidate.id,
            "type": candidate.kind,
            "language": candidate.language,
            "title": media["title"],
            "contentImage": media["contentImage"],
            "coverImage": media["coverImage"],
            "isAdult": media["isAdult"] == true,
            "isAdultImage": media["isAdultImage"] == true,
            "originalLanguage": media["originalLanguage"],
            "lastLogDate": date_text(&candidate.last),
            "progress": progress.map(|(unit, current, total)| json!({ "unit": unit, "current": number(current), "total": number(total) })),
        }));
        if items.len() == LIMIT {
            break;
        }
    }
    json!(items)
}
