//! The people and the studios behind the logged titles, with the hours of the owner. Only titles with a
//! log have a record (`Kind::TitleMakers`), and `api/repairs.rs` reads the records in the background.
//! Each computer reads its own, so they do not sync.
use std::collections::{BTreeMap, BTreeSet, HashMap};

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::library::Ref;
use crate::log::Log;
use crate::sources::vndb;
use crate::statistics::{self, Query};
use crate::stats::{minutes, number};
use crate::status::key;
use crate::store::{media_type, Kind, Store};
use crate::taste::ANILIST_TYPES;
use crate::title_match::normalize;
use crate::wrapped::title_report;

/// A record with another version is read again. Change it when a record needs more data.
pub const VERSION: i64 = 1;
/// The parts of the answer, with the role of their makers in a record.
const GROUPS: [(&str, &str); 4] = [("studios", "studio"), ("writers", "writer"), ("directors", "director"), ("voices", "voice")];
const MAX_MAKERS: usize = 100;
const MAX_TITLES: usize = 30;

/// Someone who made a title, in one role.
pub fn maker(role: &str, id: &str, name: &str, original: Option<&str>) -> Value {
    json!({ "role": role, "id": id, "name": name, "original": original.filter(|text| !text.is_empty()) })
}

/// Puts a maker into the list of a title, one time for each role.
pub fn add(makers: &mut Vec<Value>, maker: Value) {
    let is_same = |other: &Value| other["role"] == maker["role"] && other["id"] == maker["id"];
    if maker["name"].as_str().is_some_and(|name| !name.is_empty()) && !makers.iter().any(is_same) {
        makers.push(maker);
    }
}

pub fn record(kind: &str, id: &str, makers: &[Value]) -> Value {
    json!({ "type": kind, "mediaId": id, "version": VERSION, "makers": makers })
}

/// Whether a source gives the makers of a title. The authors of a book are in the title itself.
pub fn has_source(kind: &str, id: &str) -> bool {
    match kind {
        "vn" => vndb::is_vn_id(id),
        "movie" => id.parse::<u32>().is_ok(),
        kind => ANILIST_TYPES.contains(&kind) && id.parse::<u32>().is_ok(),
    }
}

fn is_read(store: &Store, kind: &str, id: &str) -> bool {
    store.document(Kind::TitleMakers, &key(kind, id)).is_some_and(|record| record["version"] == VERSION)
}

fn logged(store: &Store) -> BTreeSet<Ref> {
    store.logs().filter_map(|log| Some((log.kind.clone(), log.media_id.clone()?))).collect()
}

/// The logged titles without a record.
pub fn missing(store: &Store) -> Vec<Ref> {
    let titles = logged(store).into_iter();
    titles.filter(|(kind, id)| has_source(kind, id) && !is_read(store, kind, id)).collect()
}

/// The keys of the records of titles that lost their last log.
pub fn unused(store: &Store) -> Vec<String> {
    let logged: BTreeSet<String> = logged(store).iter().map(|(kind, id)| key(kind, id)).collect();
    store.document_ids(Kind::TitleMakers).filter(|key| !logged.contains(*key)).map(String::from).collect()
}

/// The makers of a title: its record, and the authors of a book.
fn of_title(store: &Store, media: &Value) -> Vec<Value> {
    let id = media["contentId"].as_str().unwrap_or_default();
    let record = store.document(Kind::TitleMakers, &key(media_type(media), id));
    let mut makers = record.and_then(|record| record["makers"].as_array()).cloned().unwrap_or_default();
    for author in media["authors"].as_array().into_iter().flatten().filter_map(Value::as_str) {
        add(&mut makers, maker("writer", &format!("author:{}", plain(author)), author, None));
    }
    makers
}

fn plain(name: &str) -> String {
    normalize(name).replace(' ', "")
}

/// Finds the makers that are one: the same ID, or the same original name on two sources.
#[derive(Default)]
struct Same {
    groups: Vec<usize>,
    names: HashMap<String, usize>,
}

impl Same {
    fn root(&self, mut group: usize) -> usize {
        while self.groups[group] != group {
            group = self.groups[group];
        }
        group
    }

    fn of(&mut self, name: String) -> usize {
        let next = self.groups.len();
        let group = *self.names.entry(name).or_insert(next);
        if group == next {
            self.groups.push(next);
        }
        self.root(group)
    }

    fn join(&mut self, maker: &Value) -> usize {
        let text = |field: &str| maker[field].as_str().unwrap_or_default();
        let id = self.of(format!("id:{}", text("id")));
        let shown = maker["original"].as_str().unwrap_or(text("name"));
        let name = self.of(format!("name:{}", plain(shown)));
        let (first, other) = (id.min(name), id.max(name));
        self.groups[other] = first;
        first
    }
}

#[derive(Default)]
struct Sum<'a> {
    minutes: f64,
    /// The names with their time, because one person can have several.
    names: HashMap<(String, Option<String>), f64>,
    titles: BTreeMap<(&'a str, &'a str), f64>,
}

impl Sum<'_> {
    fn report(&self, store: &Store, id: usize) -> Value {
        let names = self.names.iter().max_by(|a, b| a.1.total_cmp(b.1).then_with(|| b.0.cmp(a.0)));
        let (name, original) = names.map(|(names, _)| names.clone()).unwrap_or_default();
        let mut titles: Vec<_> = self.titles.iter().collect();
        titles.sort_by(|a, b| b.1.total_cmp(a.1));
        let shown = titles.iter().take(MAX_TITLES).filter_map(|((kind, media), time)| {
            let mut title = title_report(store, kind, store.title(media, kind)?);
            title["time"] = number(**time);
            Some(title)
        });
        json!({
            "id": id, "name": name, "original": original, "minutes": number(self.minutes),
            "titleCount": titles.len(), "titles": shown.collect::<Vec<_>>(),
        })
    }
}

/// The makers with the most time in the logs of a query. A title gives its full time to each one.
pub fn report(store: &Store, query: &Query, now: DateTime<Utc>) -> Value {
    let mut times: BTreeMap<(&str, &str), f64> = BTreeMap::new();
    for log in statistics::logs(store, query, now) {
        let log: &Log = log;
        if let Some(id) = log.media_id.as_deref() {
            *times.entry((&log.kind, id)).or_default() += minutes(log);
        }
    }
    let titles: Vec<_> = times
        .iter()
        .filter_map(|(title, time)| Some((*title, *time, of_title(store, store.title(title.1, title.0)?))))
        .collect();
    let mut same = Same::default();
    titles.iter().flat_map(|(.., makers)| makers).for_each(|maker| {
        same.join(maker);
    });
    let group = |(field, role): (&str, &str), same: &mut Same| {
        let mut sums: HashMap<usize, Sum> = HashMap::new();
        for (title, time, makers) in &titles {
            let mut seen = BTreeSet::new();
            for maker in makers.iter().filter(|maker| maker["role"] == role) {
                let id = same.join(maker);
                let sum = sums.entry(id).or_default();
                let text = |field: &str| maker[field].as_str().map(String::from);
                *sum.names.entry((text("name").unwrap_or_default(), text("original"))).or_default() += time;
                // One person can have two IDs in one title.
                if seen.insert(id) {
                    sum.minutes += time;
                    sum.titles.insert(*title, *time);
                }
            }
        }
        let mut sums: Vec<_> = sums.into_iter().filter(|(_, sum)| sum.minutes > 0.0).collect();
        sums.sort_by(|(a_id, a), (b_id, b)| {
            b.minutes.total_cmp(&a.minutes).then(b.titles.len().cmp(&a.titles.len())).then(a_id.cmp(b_id))
        });
        let makers: Vec<Value> = sums.iter().take(MAX_MAKERS).map(|(id, sum)| sum.report(store, *id)).collect();
        (field.to_string(), json!(makers))
    };
    let mut report: Value = GROUPS.into_iter().map(|names| group(names, &mut same)).collect();
    let waiting = times.keys().filter(|(kind, id)| has_source(kind, id) && !is_read(store, kind, id));
    report["waiting"] = json!(waiting.count());
    report
}
