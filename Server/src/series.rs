//! The titles that belong to one series, with the time of the owner. The relations of AniList and VNDB join
//! the titles, and the owner adds or removes others (`Kind::SeriesTitle`).
use std::collections::{BTreeMap, BTreeSet, HashMap, VecDeque};
use std::sync::Arc;

use chrono::{DateTime, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::covers;
use crate::error::Result;
use crate::library::Ref;
use crate::log::{date_text, new_id, positive, Log};
use crate::media::card;
use crate::sources::vndb;
use crate::stats::minutes;
use crate::status::{finished_track, key};
use crate::store::{Change, Kind, Store};
use crate::taste::ANILIST_TYPES;
use crate::tracks;

/// The relations that stay in a series. The owner wants the anime and the manga of one story as one series.
/// Without `source` and `adaptation`, they are two.
const STAYS: [&str; 13] = [
    "sequel", "prequel", "parent", "side_story", "source", "adaptation", "alternative", "summary", "compilation",
    "contains", "fandisc", "same_series", "original_game",
];
/// A series with more titles shows only a part of them.
pub const MAX_TITLES: usize = 100;

/// A title as its source knows it.
pub struct Node {
    pub card: Value,
    /// Such as `2006-01-07`, or only the year.
    pub released: Option<String>,
    /// Each relation with the place of the other title.
    pub relations: Vec<(String, String)>,
}

impl Node {
    pub fn new(card: Value, released: Option<String>, related: impl Iterator<Item = (String, String)>) -> Self {
        Self { card, released, relations: related.collect() }
    }

    fn says(&self, place: &str) -> Option<&str> {
        self.relations.iter().find(|(_, other)| other == place).map(|(relation, _)| relation.as_str())
    }
}

/// The titles that the app read. `None` means that no source knows the title.
pub type Nodes = HashMap<String, Option<Arc<Node>>>;

/// The name of a title in the walk. AniList has a movie and an anime under one ID, so its places have no type.
pub fn place(kind: &str, id: &str) -> String {
    if has_source(kind, id) { id.into() } else { key(kind, id) }
}

pub fn has_source(kind: &str, id: &str) -> bool {
    match kind {
        "vn" => vndb::is_vn_id(id),
        kind => (kind == "movie" || ANILIST_TYPES.contains(&kind)) && id.parse::<u32>().is_ok(),
    }
}

/// What the owner said about a title.
struct Choice {
    title: Ref,
    /// Titles with the same group are in one series.
    group: Option<String>,
    is_removed: bool,
}

/// What the owner said about all titles, by place.
pub struct Choices(BTreeMap<String, Choice>);

impl Choices {
    pub fn read(store: &Store) -> Self {
        let choices = store.documents(Kind::SeriesTitle).filter_map(|record| {
            let (kind, id) = title_of(record)?;
            let group = record["group"].as_str().map(String::from);
            Some((place(&kind, &id), Choice { title: (kind, id), group, is_removed: record["isRemoved"] == true }))
        });
        Self(choices.collect())
    }

    pub fn is_removed(&self, place: &str) -> bool {
        self.0.get(place).is_some_and(|choice| choice.is_removed)
    }

    fn group(&self, place: &str) -> Option<&str> {
        self.0.get(place)?.group.as_deref()
    }

    /// The other titles that the owner put into one series with a title.
    pub fn mates<'a>(&'a self, place: &str) -> impl Iterator<Item = &'a String> {
        let group = self.group(place).map(String::from);
        self.0.iter().filter(move |(_, choice)| group.is_some() && choice.group == group).map(|(place, _)| place)
    }

    /// The type and the ID of a title that no source knows.
    pub fn title(&self, place: &str) -> Option<&Ref> {
        self.0.get(place).map(|choice| &choice.title)
    }
}

pub fn title_of(record: &Value) -> Option<Ref> {
    Some((record["type"].as_str()?.into(), record["mediaId"].as_str()?.into()))
}

/// The titles that a walk from one title reaches.
#[derive(Default)]
pub struct Found {
    pub places: BTreeSet<String>,
    /// The app must read these before the walk can go on.
    pub missing: BTreeSet<String>,
    pub has_more: bool,
}

/// Follows the relations and the groups. The walk goes on through a removed title, because the titles after
/// it stay in the series.
pub fn walk(start: &str, nodes: &Nodes, choices: &Choices) -> Found {
    let mut found = Found::default();
    // The closest titles come first, so a series over the limit keeps them.
    let mut waiting = VecDeque::from([start.to_string()]);
    while let Some(place) = waiting.pop_front() {
        if found.places.contains(&place) {
            continue;
        }
        if found.places.len() == MAX_TITLES {
            found.has_more = true;
            break;
        }
        found.places.insert(place.clone());
        waiting.extend(choices.mates(&place).cloned());
        if place == start && choices.is_removed(start) {
            continue;
        }
        let Some(node) = nodes.get(&place) else {
            found.missing.insert(place);
            continue;
        };
        for (relation, other) in node.iter().flat_map(|node| &node.relations) {
            if !STAYS.contains(&relation.as_str()) {
                continue;
            }
            match nodes.get(other) {
                None => drop(found.missing.insert(other.clone())),
                // A spin-off names its main story as its parent, but the main story does not name it as a part.
                Some(Some(other_node)) if other_node.says(&place).is_none_or(|back| STAYS.contains(&back)) => {
                    waiting.push_back(other.clone());
                }
                Some(_) => {}
            }
        }
    }
    found
}

/// The type that the owner uses for a title. A movie of AniList can have its logs as an anime.
pub fn own_type(store: &Store, card: &mut Value) {
    let id = card["contentId"].as_str().unwrap_or_default();
    if card["type"] == "movie" && store.known(id, "movie").is_none() && store.known(id, "anime").is_some() {
        card["type"] = json!("anime");
    }
}

#[derive(Default)]
struct Sum<'a> {
    logs: Vec<&'a Log>,
}

impl Sum<'_> {
    fn report(&self) -> Value {
        let total = |amount: fn(&Log) -> Option<f64>| self.logs.iter().filter_map(|log| amount(log)).sum::<f64>() as i64;
        let dates = || self.logs.iter().filter_map(|log| log.known_date());
        json!({
            "logs": self.logs.len(),
            "minutes": self.logs.iter().map(|log| minutes(log)).sum::<f64>().round() as i64,
            "chars": total(|log| log.chars),
            "episodes": total(|log| log.episodes),
            "pages": total(|log| log.pages),
            "firstLogDate": dates().min().map(|date: DateTime<Utc>| date_text(&date)),
            "lastLogDate": dates().max().map(|date: DateTime<Utc>| date_text(&date)),
        })
    }

    /// Characters per hour. A reread is usually faster, so it does not count here.
    fn first_read_speed(&self) -> Option<i64> {
        let counted = self.logs.iter().filter(|log| log.pass() == 1);
        let amounts = counted.filter_map(|log| Some((positive(log.chars)?, positive(log.time)?)));
        let (chars, time) = amounts.fold((0.0, 0.0), |sum, log| (sum.0 + log.0, sum.1 + log.1));
        (time > 0.0).then(|| (chars * 60.0 / time).round() as i64)
    }
}

/// A title of the series before the answer has the numbers of the owner.
pub struct Title {
    pub place: String,
    pub card: Value,
    pub released: Option<String>,
}

/// The answer for the page. The titles come in the order of their release.
pub fn report(store: &Store, start: &str, mut titles: Vec<Title>, choices: &Choices) -> Value {
    for title in &mut titles {
        own_type(store, &mut title.card);
        covers::apply_to_card(store, &mut title.card);
    }
    // A title without a date comes last.
    titles.sort_by_key(|title| (title.released.is_none(), title.released.clone(), title.place.len(), title.place.clone()));
    let id_of = |title: &Title| {
        let text = |field: &str| title.card[field].as_str().unwrap_or_default().to_string();
        (text("type"), text("contentId"))
    };
    let (removed, shown): (Vec<_>, Vec<_>) =
        titles.into_iter().partition(|title| title.place != start && choices.is_removed(&title.place));

    let mut sums: BTreeMap<Ref, Sum> = shown.iter().map(|title| (id_of(title), Sum::default())).collect();
    let mut all = Sum::default();
    for log in store.logs() {
        let title = log.media_id.clone().map(|id| (log.kind.clone(), id));
        if let Some(sum) = title.and_then(|title| sums.get_mut(&title)) {
            sum.logs.push(log);
            all.logs.push(log);
        }
    }
    let rows: Vec<Value> = shown
        .iter()
        .map(|title| {
            let (kind, id) = id_of(title);
            let status = store.document(Kind::MediaStatus, &key(&kind, &id)).unwrap_or(&Value::Null);
            let mut row = title.card.clone();
            row["released"] = json!(title.released);
            row["isCompleted"] = json!(finished_track(store, status).is_some());
            row["mediaStatus"] = status["status"].clone();
            let sum = &sums[&(kind, id)];
            row["total"] = sum.report();
            row["firstReadSpeed"] = json!(sum.first_read_speed());
            row
        })
        .collect();
    let mut total = all.report();
    total["titles"] = json!(rows.len());
    total["finished"] = json!(rows.iter().filter(|row| row["isCompleted"] == true).count());
    json!({
        "titles": rows,
        "removed": removed.into_iter().map(|title| title.card).collect::<Vec<_>>(),
        "total": total,
        "isRemoved": choices.is_removed(start),
    })
}

fn save(store: &mut Store, choices: Vec<Choice>) -> Result<()> {
    let saved = Choices::read(store);
    let changes = choices.into_iter().map(|Choice { title, group, is_removed }| {
        // The record of a movie can have the type anime, and one title has only one record.
        let (kind, id) = saved.title(&place(&title.0, &title.1)).cloned().unwrap_or(title);
        let key = key(&kind, &id);
        if group.is_none() && !is_removed {
            return Change::Delete(Kind::SeriesTitle, key);
        }
        Change::Put(Kind::SeriesTitle, key, json!({ "type": kind, "mediaId": id, "group": group, "isRemoved": is_removed }))
    });
    // A delete of a record that does not exist is no change.
    let known = |change: &Change| !matches!(change, Change::Delete(kind, key) if store.document(*kind, key).is_none());
    let changes: Vec<Change> = changes.filter(known).collect();
    if changes.is_empty() { Ok(()) } else { store.apply(changes) }
}

/// Puts a title back that the owner removed before.
pub fn put_back(store: &mut Store, title: &Ref) -> Result<()> {
    let group = Choices::read(store).group(&place(&title.0, &title.1)).map(String::from);
    save(store, vec![Choice { title: title.clone(), group, is_removed: false }])
}

/// Joins two titles, and with them the groups that they already have.
pub fn join(store: &mut Store, title: &Ref, other: &Ref) -> Result<()> {
    let choices = Choices::read(store);
    let places = [place(&title.0, &title.1), place(&other.0, &other.1)];
    let [first, second] = places.each_ref().map(|place| choices.group(place).map(String::from));
    let group = first.clone().or(second.clone()).unwrap_or_else(new_id);
    let moved: Vec<Choice> = choices
        .0
        .iter()
        .filter(|(place, choice)| !places.contains(place) && choice.group.is_some() && choice.group == second)
        .map(|(_, choice)| Choice { title: choice.title.clone(), group: Some(group.clone()), is_removed: choice.is_removed })
        .collect();
    let title = Choice { title: title.clone(), group: Some(group.clone()), is_removed: choices.is_removed(&places[0]) };
    let other = Choice { title: other.clone(), group: Some(group), is_removed: false };
    save(store, moved.into_iter().chain([title, other]).collect())
}

/// Takes a title out of the group of the owner. A group with one title left is no group.
pub fn leave(store: &mut Store, title: &Ref) -> Result<()> {
    let choices = Choices::read(store);
    let own = place(&title.0, &title.1);
    let mates: Vec<_> = choices.mates(&own).filter(|place| **place != own).filter_map(|place| choices.0.get(place)).collect();
    let mut changed = vec![Choice { title: title.clone(), group: None, is_removed: choices.is_removed(&own) }];
    if let [last] = mates[..] {
        changed.push(Choice { title: last.title.clone(), group: None, is_removed: last.is_removed });
    }
    save(store, changed)
}

/// Hides a title that the relations put into the series.
pub fn remove(store: &mut Store, title: &Ref) -> Result<()> {
    save(store, vec![Choice { title: title.clone(), group: None, is_removed: true }])
}

/// Tells whether a title is out on a day. A date without a day or a month counts when its month or year is over.
pub fn is_out(released: &str, today: NaiveDate) -> bool {
    let today = today.to_string();
    let part = today.get(..released.len()).unwrap_or(&today);
    released < part || (released == part && released.len() == today.len())
}

/// The sequels of a title that the source knows.
pub fn sequels(place: &str, nodes: &Nodes) -> BTreeSet<String> {
    let relations = nodes.get(place).into_iter().flatten().flat_map(|node| &node.relations);
    relations.filter(|(relation, _)| relation == "sequel").map(|(_, other)| other.clone()).collect()
}

/// The titles that the owner can start after a title, the first release first. A title that the owner
/// started, finished, or dropped, or took out of the series, is not one.
pub fn to_start(store: &Store, mut titles: Vec<Title>, choices: &Choices, today: NaiveDate) -> Vec<Value> {
    titles.sort_by_key(|title| (title.released.is_none(), title.released.clone(), title.place.clone()));
    let open = titles.into_iter().filter(|title| !choices.is_removed(&title.place)).filter_map(|mut title| {
        own_type(store, &mut title.card);
        let key = key(title.card["type"].as_str()?, title.card["contentId"].as_str()?);
        let saved = store.document(Kind::MediaStatus, &key).unwrap_or(&Value::Null);
        // The owner can finish a title in one language and plan it in another one.
        let is_open = |track: &Value| ["planning", "paused"].iter().any(|open| track["status"] == *open);
        if !tracks::each(saved).iter().all(|track| track["status"].is_null() || is_open(track)) {
            return None;
        }
        covers::apply_to_card(store, &mut title.card);
        title.card["mediaStatus"] = saved["status"].clone();
        title.card["isOut"] = json!(title.released.as_deref().is_some_and(|released| is_out(released, today)));
        title.card["released"] = json!(title.released);
        Some(title.card)
    });
    open.collect()
}

/// A title that no source of relations has, such as a book.
pub fn plain_title(place: String, media: &Value) -> Title {
    // A moment has the time after its day.
    let date = ["airingStartDate", "publishedDate"].iter().filter_map(|field| media[*field].as_str()).find(|date| !date.is_empty());
    let day = date.map(|date| date.split('T').next().unwrap_or(date).to_string());
    let released = day.or(media["releaseYear"].as_i64().map(|year| year.to_string()));
    Title { place, card: card(media), released }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn nodes(relations: &[(&str, &[(&str, &str)])]) -> Nodes {
        let node = |links: &[(&str, &str)]| {
            Node::new(Value::Null, None, links.iter().map(|(relation, other)| (relation.to_string(), other.to_string())))
        };
        relations.iter().map(|(place, links)| (place.to_string(), Some(Arc::new(node(links))))).collect()
    }

    fn places(found: &Found) -> Vec<&str> {
        found.places.iter().map(String::as_str).collect()
    }

    #[test]
    fn follows_the_relations_of_a_series() {
        let nodes = nodes(&[
            ("1", &[("sequel", "2"), ("character", "9"), ("source", "5")]),
            ("2", &[("prequel", "1"), ("sequel", "3")]),
            ("5", &[("adaptation", "1")]),
        ]);
        let found = walk("1", &nodes, &Choices(BTreeMap::new()));
        assert_eq!(places(&found), ["1", "2", "5"], "9 only has the same characters");
        assert_eq!(found.missing.into_iter().collect::<Vec<_>>(), ["3"]);
    }

    #[test]
    fn a_spin_off_is_a_series_of_its_own() {
        let nodes = nodes(&[
            ("1", &[("spin_off", "2"), ("side_story", "3")]),
            ("2", &[("parent", "1")]),
            ("3", &[("parent", "1")]),
        ]);
        let none = Choices(BTreeMap::new());
        assert_eq!(places(&walk("1", &nodes, &none)), ["1", "3"]);
        assert_eq!(places(&walk("2", &nodes, &none)), ["2"], "the main story does not count for the spin-off");
        assert_eq!(places(&walk("3", &nodes, &none)), ["1", "3"]);
    }

    #[test]
    fn knows_if_a_title_is_out() {
        let today = NaiveDate::from_ymd_opt(2026, 5, 10).unwrap();
        for (released, expected) in [
            ("2026-05-10", true), ("2026-05-11", false), ("2026-04", true), ("2026-05", false), ("2025", true), ("2026", false),
        ] {
            assert_eq!(is_out(released, today), expected, "{released}");
        }
    }

    #[test]
    fn stops_at_the_limit() {
        let names: Vec<String> = (0..=MAX_TITLES + 5).map(|number| number.to_string()).collect();
        let nodes = names.windows(2).map(|pair| {
            let node = Node::new(Value::Null, None, [("sequel".to_string(), pair[1].clone())].into_iter());
            (pair[0].clone(), Some(Arc::new(node)))
        });
        let found = walk("0", &nodes.collect(), &Choices(BTreeMap::new()));
        assert_eq!((found.places.len(), found.has_more), (MAX_TITLES, true));
    }

    #[test]
    fn joins_the_titles_of_the_owner() {
        let mut store = Store::in_memory().unwrap();
        let title = |kind: &str, id: &str| (kind.to_string(), id.to_string());
        let (anime, vn, book, show) = (title("anime", "1"), title("vn", "v1"), title("book", "b1"), title("tv show", "7"));
        let nodes = nodes(&[("1", &[("sequel", "2")]), ("2", &[("prequel", "1"), ("sequel", "3")]), ("3", &[("prequel", "2")]), ("v1", &[])]);
        let nodes: Nodes = nodes.into_iter().chain([("book:b1".into(), None), ("tv show:7".into(), None)]).collect();
        let series = |store: &Store, place: &str| {
            let choices = Choices::read(store);
            walk(place, &nodes, &choices).places.into_iter().filter(|other| other == place || !choices.is_removed(other)).collect::<Vec<_>>()
        };
        join(&mut store, &anime, &vn).unwrap();
        join(&mut store, &book, &show).unwrap();
        assert_eq!(series(&store, "v1"), ["1", "2", "3", "v1"]);
        join(&mut store, &vn, &book).unwrap();
        assert_eq!(series(&store, "tv show:7"), ["1", "2", "3", "book:b1", "tv show:7", "v1"], "two groups are one now");

        // The titles behind a removed title stay.
        remove(&mut store, &title("anime", "2")).unwrap();
        assert_eq!(series(&store, "3"), ["1", "3", "book:b1", "tv show:7", "v1"]);
        assert_eq!(series(&store, "2"), ["2"]);
        put_back(&mut store, &title("anime", "2")).unwrap();
        assert_eq!(series(&store, "2").len(), 6);

        leave(&mut store, &book).unwrap();
        leave(&mut store, &show).unwrap();
        assert_eq!(series(&store, "v1"), ["1", "2", "3", "v1"]);
        leave(&mut store, &vn).unwrap();
        assert_eq!(store.documents(Kind::SeriesTitle).count(), 0, "a group with one title is no group");
    }
}
