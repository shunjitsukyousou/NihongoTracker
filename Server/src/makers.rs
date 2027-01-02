//! The people and the studios behind the logged titles, with the hours of the owner. Only titles with a
//! log have a record (`Kind::TitleMakers`), and `api/repairs.rs` reads the records in the background.
//! Each computer reads its own, so they do not sync.
use std::collections::{BTreeMap, BTreeSet, HashMap};

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::library::Ref;
use crate::log::Log;
use crate::media::{pick, preview, release_year};
use crate::sources::vndb;
use crate::statistics::{self, Query};
use crate::stats::{minutes, number};
use crate::status::key;
use crate::store::{media_type, Kind, Store};
use crate::taste::ANILIST_TYPES;
use crate::title_match::normalize;
use crate::wrapped::title_report;

/// A record with another version is read again. Change it when a record needs more data.
pub const VERSION: i64 = 2;
/// The parts of the answer, with the role of their makers in a record.
const GROUPS: [(&str, &str); 4] = [("studios", "studio"), ("writers", "writer"), ("directors", "director"), ("voices", "voice")];
/// AniList gives voice actors for the characters of these types.
const VOICED_THERE: [&str; 2] = ["anime", "movie"];
/// What a voice actor keeps of a character.
pub const OF_CHARACTER: [&str; 6] = ["characterId", "name", "original", "image", "isAdultImage", "spoiler"];
const MAX_MAKERS: usize = 100;
const MAX_TITLES: usize = 30;
const MAX_NAME: usize = 200;

/// Someone who made a title, in one role.
pub fn maker(role: &str, id: &str, name: &str, original: Option<&str>) -> Value {
    json!({ "role": role, "id": id, "name": name, "original": original.filter(|text| !text.is_empty()) })
}

/// A maker whose other works a source can give.
#[derive(Debug, PartialEq, Eq)]
pub enum Id<'a> {
    AnilistStaff(u32),
    AnilistStudio(u32),
    /// A person (`s5`) or a developer (`p5`).
    Vndb(&'a str),
    /// The sources of books give only the names of the authors.
    Author(&'a str),
}

impl<'a> Id<'a> {
    pub fn parse(id: &'a str) -> Option<Self> {
        let number = |prefix: &str| id.strip_prefix(prefix)?.parse().ok();
        if let Some(name) = id.strip_prefix("author:") {
            let name = name.trim();
            return (!name.is_empty() && name.chars().count() <= MAX_NAME).then_some(Self::Author(name));
        }
        let studio = number("ast").map(Self::AnilistStudio);
        let is_vndb = number("s").or(number("p")).is_some();
        studio.or(number("as").map(Self::AnilistStaff)).or(is_vndb.then_some(Self::Vndb(id)))
    }
}

/// Puts a maker into the list of a title, one time for each role. A voice actor can have several
/// `characters`, and all of them stay.
pub fn add(makers: &mut Vec<Value>, mut maker: Value) {
    if maker["name"].as_str().is_none_or(str::is_empty) {
        return;
    }
    let is_same = |other: &&mut Value| other["role"] == maker["role"] && other["id"] == maker["id"];
    let Some(known) = makers.iter_mut().find(is_same) else {
        makers.push(maker);
        return;
    };
    if let (Some(known), Some(new)) = (known["characters"].as_array_mut(), maker["characters"].as_array_mut()) {
        new.retain(|character| !known.iter().any(|other| other["characterId"] == character["characterId"]));
        known.append(new);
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

pub fn has_cast(kind: &str, id: &str) -> bool {
    VOICED_THERE.contains(&kind) && id.parse::<u32>().is_ok()
}

/// Whether the record has everything. The voice actors of AniList come later than the other makers.
fn is_complete(store: &Store, kind: &str, id: &str) -> bool {
    is_read(store, kind, id) && !lacks_cast(store, kind, id)
}

fn lacks_cast(store: &Store, kind: &str, id: &str) -> bool {
    let record = store.document(Kind::TitleMakers, &key(kind, id));
    has_cast(kind, id) && record.is_some_and(|record| record["hasCast"] != true)
}

fn logged(store: &Store) -> BTreeSet<Ref> {
    store.logs().filter_map(|log| Some((log.kind.clone(), log.media_id.clone()?))).collect()
}

/// The logged titles without a record.
pub fn missing(store: &Store) -> Vec<Ref> {
    let titles = logged(store).into_iter();
    titles.filter(|(kind, id)| has_source(kind, id) && !is_read(store, kind, id)).collect()
}

/// The titles whose record waits for the voice actors.
pub fn without_cast(store: &Store) -> Vec<Ref> {
    logged(store).into_iter().filter(|(kind, id)| is_read(store, kind, id) && lacks_cast(store, kind, id)).collect()
}

/// The record of a title with its voice actors. `None` when the title lost its record.
pub fn with_cast(store: &Store, kind: &str, id: &str, cast: &[Value]) -> Option<Value> {
    let mut record = store.document(Kind::TitleMakers, &key(kind, id)).filter(|_| is_read(store, kind, id))?.clone();
    let makers = record["makers"].as_array_mut()?;
    makers.retain(|maker| maker["role"] != "voice");
    makers.extend(cast.iter().cloned());
    record["hasCast"] = json!(true);
    Some(record)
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

/// The titles with a log of a maker (`makerId`, `name`, `original`), as its source gives them. The records have
/// no artists, designers, composers, or singers.
pub fn logged_titles(store: &Store, maker: &Value) -> Vec<Value> {
    let shown = |maker: &Value| plain(maker["original"].as_str().or(maker["name"].as_str()).unwrap_or_default());
    let name = shown(maker);
    let is_same = |other: &&Value| other["id"] == maker["makerId"] || (!name.is_empty() && shown(other) == name);
    let title = |media: &Value| {
        let found = of_title(store, media);
        let credits: Vec<&Value> = found.iter().filter(is_same).collect();
        let role = |credit: &&Value| match credit["role"].as_str() {
            Some("writer") => Some("Writer"),
            Some("director") => Some("Director"),
            Some("voice") => Some("Voice actor"),
            _ => None,
        };
        let characters = credits.iter().filter_map(|credit| credit["characters"].as_array()).flatten();
        let characters = characters.filter(|character| character["spoiler"].as_i64().unwrap_or(0) == 0).map(character_name);
        let mut title = preview(store, media);
        title["year"] = json!(release_year(media));
        title["roles"] = json!(credits.iter().filter_map(role).collect::<Vec<_>>());
        title["characters"] = json!(characters.collect::<Vec<_>>());
        (!credits.is_empty()).then_some(title)
    };
    store.all_media().filter_map(title).collect()
}

/// The name of a character, in its own language when the source has it.
pub fn character_name(character: &Value) -> Value {
    if character["original"].is_string() { character["original"].clone() } else { character["name"].clone() }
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

/// The voice actors in a list of makers, with their characters.
fn voices(makers: &[Value]) -> impl Iterator<Item = (&Value, &Value)> {
    let actors = makers.iter().filter(|maker| maker["role"] == "voice");
    actors.flat_map(|actor| actor["characters"].as_array().into_iter().flatten().map(move |character| (actor, character)))
}

/// The makers of a title when the app has its voice actors.
pub fn with_voices(store: &Store, kind: &str, id: &str) -> Option<Vec<Value>> {
    let record = store.document(Kind::TitleMakers, &key(kind, id)).filter(|_| is_complete(store, kind, id))?;
    record["makers"].as_array().cloned()
}

/// The voice actors in a list of makers, without their characters.
pub fn actors(makers: &[Value]) -> Vec<Value> {
    let actors = makers.iter().filter(|maker| maker["role"] == "voice");
    actors.map(|actor| pick(actor, &["id", "name", "original"])).collect()
}

/// Whether two characters of one actor are one: the same ID, or the same original name on two sources.
fn is_one(a: &Value, b: &Value) -> bool {
    let id = |character: &Value| character["characterId"].as_str().unwrap_or_default().to_string();
    let name = |character: &Value| character["original"].as_str().map(plain).filter(|name| !name.is_empty());
    let is_of_anilist = |character: &Value| id(character).starts_with("ac");
    id(a) == id(b) || (is_of_anilist(a) != is_of_anilist(b) && name(a).is_some() && name(a) == name(b))
}

/// Adds a title to a character. A source can have two records of one character in a title, and then the
/// lower spoiler level counts.
fn add_title(role: &mut Value, title: Value) {
    let Some(titles) = role["titles"].as_array_mut() else { return };
    let is_same = |known: &&mut Value| known["type"] == title["type"] && known["mediaId"] == title["mediaId"];
    match titles.iter_mut().find(is_same) {
        Some(known) if title["spoiler"].as_i64() < known["spoiler"].as_i64() => *known = title,
        Some(_) => {}
        None => titles.push(title),
    }
}

/// The voice actors of each character of a title, with the other characters that the owner heard from them in
/// titles with a log. The page hides the ones whose `spoiler` is above 0.
pub fn heard(store: &Store, kind: &str, id: &str, makers: &[Value]) -> Value {
    let mut times: HashMap<(&str, &str), f64> = HashMap::new();
    for log in store.logs() {
        *times.entry((&log.kind, log.media_id.as_deref().unwrap_or_default())).or_default() += minutes(log);
    }
    let mut titles: Vec<((&str, &str), &[Value])> = store
        .documents(Kind::TitleMakers)
        .filter_map(|record| {
            let title = (record["type"].as_str()?, record["mediaId"].as_str()?);
            Some((title, record["makers"].as_array()?.as_slice()))
        })
        .filter(|(title, _)| *title != (kind, id) && times.contains_key(title))
        .collect();
    titles.sort_by(|(a, _), (b, _)| times[b].total_cmp(&times[a]).then(a.cmp(b)));
    let mut same = Same::default();
    let all = titles.iter().flat_map(|(_, makers)| makers.iter()).chain(makers);
    all.filter(|maker| maker["role"] == "voice").for_each(|actor| {
        same.join(actor);
    });
    // The characters of each actor, in the order of the time of their titles.
    let mut roles: HashMap<usize, Vec<Value>> = HashMap::new();
    for ((kind, id), makers) in titles {
        let Some(media) = store.title(id, kind) else { continue };
        for (actor, character) in voices(makers) {
            let known = roles.entry(same.join(actor)).or_default();
            let mut title = title_report(store, kind, media);
            title["spoiler"] = character["spoiler"].clone();
            match known.iter_mut().find(|role| is_one(role, character)) {
                Some(role) => add_title(role, title),
                None => {
                    let mut role = pick(character, &["characterId", "name", "original", "image", "isAdultImage"]);
                    role["titles"] = json!([title]);
                    known.push(role);
                }
            }
        }
    }
    let mut heard = json!({});
    for (actor, character) in voices(makers) {
        let Some(own) = character["characterId"].as_str() else { continue };
        let others = roles.get(&same.join(actor)).into_iter().flatten();
        let mut voice = pick(actor, &["id", "name", "original"]);
        voice["others"] = others.filter(|role| !is_one(role, character)).cloned().collect();
        match heard[own].as_array_mut() {
            Some(voices) => voices.push(voice),
            None => heard[own] = json!([voice]),
        }
    }
    heard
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
    let waiting = times.keys().filter(|(kind, id)| has_source(kind, id) && !is_complete(store, kind, id));
    report["waiting"] = json!(waiting.count());
    report
}

#[cfg(test)]
mod tests {
    use super::Id;

    #[test]
    fn reads_the_ids_of_makers() {
        assert_eq!(Id::parse("as9"), Some(Id::AnilistStaff(9)));
        assert_eq!(Id::parse("ast5"), Some(Id::AnilistStudio(5)));
        assert_eq!((Id::parse("s2"), Id::parse("p24")), (Some(Id::Vndb("s2")), Some(Id::Vndb("p24"))));
        assert_eq!(Id::parse("author:夏目 漱石"), Some(Id::Author("夏目 漱石")));
        for id in ["", "s", "as", "v1", "s1x", "author: ", "5"] {
            assert_eq!(Id::parse(id), None, "{id}");
        }
    }
}
