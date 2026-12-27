//! The time of each genre. A title gives its full time to each of its genres, so the parts do not
//! add up to the total.
use std::collections::{BTreeMap, BTreeSet, HashMap};

use chrono::{DateTime, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::log::Log;
use crate::sources::vndb;
use crate::statistics::{self, Query};
use crate::stats::{minutes, number};
use crate::store::{media_type, Store};
use crate::wrapped::title_report;

const TOP_TITLES: usize = 6;

/// One name for a genre that the sources call differently.
pub fn plain_name(genre: &str) -> &str {
    match genre {
        "Science Fiction" | "Science-Fiction" | "Science fiction" => "Sci-Fi",
        genre => genre,
    }
}

/// The genres of a title, each one time.
pub fn of(media: &Value) -> BTreeSet<&str> {
    media["genres"].as_array().into_iter().flatten().filter_map(Value::as_str).map(plain_name).collect()
}

/// Whether the app did not read the genres of a title yet. VNDB gives them only through its tags, so
/// a VN gets them after it is saved (`api/repairs.rs`).
pub fn is_waiting(media: &Value) -> bool {
    media_type(media) == "vn" && media["genres"].is_null() && media["contentId"].as_str().is_some_and(vndb::is_vn_id)
}

#[derive(Default)]
struct Genre<'a> {
    minutes: f64,
    days: BTreeMap<NaiveDate, f64>,
    titles: HashMap<(&'a str, &'a str), f64>,
}

pub fn report(store: &Store, query: &Query, now: DateTime<Utc>) -> Value {
    let logs: Vec<&Log> = statistics::logs(store, query, now);
    let mut genres: BTreeMap<&str, Genre> = BTreeMap::new();
    let (mut with, mut without) = (0.0, 0.0);
    let mut waiting = BTreeSet::new();
    for log in logs {
        let time = minutes(log);
        let id = log.media_id.as_deref().unwrap_or_default();
        let media = store.title(id, &log.kind);
        if media.is_some_and(is_waiting) {
            waiting.insert(id);
        }
        let own = media.map(of).unwrap_or_default();
        if own.is_empty() {
            without += time;
            continue;
        }
        with += time;
        for name in own {
            let genre = genres.entry(name).or_default();
            genre.minutes += time;
            *genre.titles.entry((&log.kind, id)).or_default() += time;
            if !log.unknown_date {
                *genre.days.entry(query.rule.day_of(log.date)).or_default() += time;
            }
        }
    }
    let mut genres: Vec<(&str, Genre)> = genres.into_iter().filter(|(_, genre)| genre.minutes > 0.0).collect();
    genres.sort_by(|(_, a), (_, b)| b.minutes.total_cmp(&a.minutes));
    let genres = genres.into_iter().map(|(name, genre)| {
        let mut titles: Vec<_> = genre.titles.iter().collect();
        titles.sort_by(|a, b| b.1.total_cmp(a.1).then(a.0.cmp(b.0)));
        let top = titles.iter().take(TOP_TITLES).filter_map(|((kind, id), time)| {
            let mut title = title_report(store, kind, store.title(id, kind)?);
            title["time"] = number(**time);
            Some(title)
        });
        json!({
            "name": name,
            "minutes": number(genre.minutes),
            "titleCount": titles.len(),
            "top": top.collect::<Vec<_>>(),
            "days": genre.days.iter().map(|(day, time)| json!({ "day": day.to_string(), "minutes": number(*time) })).collect::<Vec<_>>(),
        })
    });
    json!({ "genres": genres.collect::<Vec<_>>(), "minutes": number(with), "minutesWithout": number(without), "waiting": waiting.len() })
}
