//! Lists that fill themselves. Such a list keeps a filter in place of titles, and the app finds the titles of the
//! owner that match each time. It has no order by hand and no notes.
use std::collections::{BTreeMap, BTreeSet, HashMap};

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::immersion_list;
use crate::log::{category, positive, Category};
use crate::media::{names, preview};
use crate::status::{key, LISTED, STATUSES};
use crate::store::{media_type, Kind, Store};
use crate::title_match::Wanted;
use crate::xp::round;
use crate::{genres, languages, nicknames};

/// The speed for an owner with too few reading logs. Keep these two equal to the ones in
/// `Frontend/src/utils/immersionListStats.ts`.
const READING_SPEED: f64 = 9450.0;
const EPISODE_MINUTES: f64 = 24.0;
/// A title without a status has this one in a filter.
const NO_STATUS: &str = "unset";
const MAX_SEARCH: usize = 100;
const MAX_CHOICES: usize = 50;
const MAX_HOURS: f64 = 10000.0;

fn invalid() -> ApiError {
    ApiError::new("mediaList.invalidFilter", 400, "The filter of the list is not valid")
}

/// Reads the filter of a form. A field without a limit is empty.
pub fn read_filter(body: &Value) -> Result<Value> {
    let choices = |field: &str, is_valid: &dyn Fn(&str) -> bool| -> Result<BTreeSet<String>> {
        let items = match &body[field] {
            Value::Null => return Ok(BTreeSet::new()),
            items => items.as_array().filter(|items| items.len() <= MAX_CHOICES).ok_or_else(invalid)?,
        };
        items.iter().map(|item| item.as_str().filter(|text| is_valid(text)).map(String::from).ok_or_else(invalid)).collect()
    };
    let hours = |field: &str| match &body[field] {
        Value::Null => Ok(None),
        value => value.as_f64().filter(|hours| (0.0..=MAX_HOURS).contains(hours)).map(Some).ok_or_else(invalid),
    };
    let search = body["search"].as_str().unwrap_or_default().trim();
    let (min, max) = (hours("minHours")?, hours("maxHours")?);
    if search.chars().count() > MAX_SEARCH || min.zip(max).is_some_and(|(min, max)| min > max) {
        return Err(invalid());
    }
    Ok(json!({
        "search": search,
        "types": choices("types", &|kind| LISTED.contains(&kind))?,
        "statuses": choices("statuses", &|status| status == NO_STATUS || STATUSES.contains(&status))?,
        "languages": choices("languages", &|code| languages::parse(code).is_some())?,
        "genres": choices("genres", &|genre| !genre.is_empty() && genre.len() <= MAX_SEARCH)?,
        "minHours": min,
        "maxHours": max,
    }))
}

pub fn has_filter(list: &Value) -> bool {
    list["filter"].is_object()
}

fn has_length_limit(filter: &Value) -> bool {
    filter["minHours"].is_number() || filter["maxHours"].is_number()
}

/// The characters of titles by `type:id`.
pub type Lengths = HashMap<String, i64>;

fn key_of(media: &Value) -> String {
    key(media_type(media), media["contentId"].as_str().unwrap_or_default())
}

/// The titles of a list that fills itself.
#[derive(Default)]
pub struct Filled {
    /// The entries as `lists.rs` shows them, with the estimated `hours`.
    pub entries: Vec<Value>,
    /// Titles that match the rest of the filter, but whose length no source knows.
    pub unknown: Vec<Value>,
}

/// The titles of the owner for all lists of one request.
pub struct Titles {
    all: Vec<Value>,
    chars_per_hour: f64,
}

impl Titles {
    pub fn read(store: &Store, now: DateTime<Utc>) -> Self {
        let mut listed = immersion_list::list(store, "all");
        let all = LISTED.iter().flat_map(|kind| listed[*kind].as_array_mut().map(std::mem::take).unwrap_or_default());
        let speed = immersion_list::stats(store, Value::Null, now)["readingSpeed"]["charsPerHour"].as_f64();
        Self { all: all.collect(), chars_per_hour: positive(speed).unwrap_or(READING_SPEED) }
    }

    /// The names of the genres, for the form. The ones with the most titles come first.
    pub fn genres(&self) -> Vec<&str> {
        let mut counts: BTreeMap<&str, usize> = BTreeMap::new();
        self.all.iter().flat_map(genres::of).for_each(|genre| *counts.entry(genre).or_default() += 1);
        let mut names: Vec<_> = counts.into_iter().collect();
        names.sort_by_key(|(_, count)| std::cmp::Reverse(*count));
        names.into_iter().map(|(name, _)| name).collect()
    }

    /// The titles that match a filter without its length.
    fn matching<'a>(&'a self, store: &Store, filter: &Value) -> Vec<&'a Value> {
        let wanted = Wanted::new(filter["search"].as_str().unwrap_or_default());
        let has_search = filter["search"].as_str().is_some_and(|text| !text.is_empty());
        let allows = |field: &str, values: &[&str]| {
            let chosen = filter[field].as_array().map(Vec::as_slice).unwrap_or_default();
            chosen.is_empty() || chosen.iter().any(|choice| values.iter().any(|value| choice == value))
        };
        let is_match = |media: &&Value| {
            let status = match media["mediaStatus"].as_str() {
                Some(status) => status,
                None if media["isCompleted"] == true => "completed",
                None => NO_STATUS,
            };
            let genres: Vec<&str> = genres::of(media).into_iter().collect();
            let id = media["contentId"].as_str().unwrap_or_default();
            allows("types", &[media_type(media)])
                && allows("statuses", &[status])
                && allows("languages", &[media["originalLanguage"].as_str().unwrap_or_default()])
                && allows("genres", &genres)
                && (!has_search
                    || names(media).chain(nicknames::of(store, media_type(media), id)).any(|name| wanted.is_in(name)))
        };
        self.all.iter().filter(is_match).collect()
    }

    /// The full length of a title in hours, not the part that is left.
    fn hours(&self, media: &Value, lengths: &Lengths) -> Option<f64> {
        let amount = |field: &str| positive(media[field].as_f64());
        let hours = match media_type(media) {
            "movie" => amount("runtime")? / 60.0,
            "anime" | "tv show" => amount("episodes")? * amount("episodeDuration").unwrap_or(EPISODE_MINUTES) / 60.0,
            kind if category(kind) == Some(Category::Reading) => {
                amount("characters").or_else(|| lengths.get(&key_of(media)).map(|count| *count as f64))? / self.chars_per_hour
            }
            _ => return None,
        };
        Some(round(hours, 10.0))
    }

    /// The reading titles whose length only Jiten can know, for the lists with a limit of the length.
    pub fn without_length(&self, store: &Store, lists: &[&Value]) -> Vec<Value> {
        let mut found: BTreeMap<String, Value> = BTreeMap::new();
        for list in lists.iter().filter(|list| has_length_limit(&list["filter"])) {
            let missing = self.matching(store, &list["filter"]).into_iter().filter(|media| {
                category(media_type(media)) == Some(Category::Reading) && positive(media["characters"].as_f64()).is_none()
            });
            found.extend(missing.map(|media| (key_of(media), media.clone())));
        }
        found.into_values().collect()
    }

    /// With a limit of the length, the shortest title comes first. The other lists follow the names.
    pub fn fill(&self, store: &Store, filter: &Value, lengths: &Lengths) -> Filled {
        let is_limited = has_length_limit(filter);
        let limit = |field: &str| filter[field].as_f64();
        let mut shown: Vec<(Option<f64>, &Value)> = Vec::new();
        let mut unknown = Vec::new();
        for media in self.matching(store, filter) {
            match self.hours(media, lengths) {
                None if is_limited => unknown.push((None, media)),
                Some(hours) if limit("minHours").is_some_and(|min| hours < min) || limit("maxHours").is_some_and(|max| hours > max) => {}
                hours => shown.push((hours, media)),
            }
        }
        if is_limited {
            shown.sort_by(|(a, _), (b, _)| a.unwrap_or_default().total_cmp(&b.unwrap_or_default()));
        }
        let entries = |titles: Vec<(Option<f64>, &Value)>| -> Vec<Value> {
            let entry = |(order, (hours, media)): (usize, (Option<f64>, &Value))| {
                let saved = store.known(media["contentId"].as_str().unwrap_or_default(), media_type(media)).unwrap_or(media);
                json!({
                    "mediaId": media["contentId"], "mediaType": media["type"], "order": order, "hours": hours,
                    "media": preview(store, saved),
                })
            };
            titles.into_iter().enumerate().map(entry).collect()
        };
        Filled { entries: entries(shown), unknown: entries(unknown) }
    }
}

/// The titles of the lists that fill themselves, by the ID of the list.
pub type FilledLists = HashMap<String, Filled>;

/// The lists with a filter: the one with an ID, or all.
pub fn with_filter<'a>(store: &'a Store, id: Option<&str>) -> Vec<&'a Value> {
    let lists = store.documents(Kind::MediaList).filter(|list| has_filter(list));
    lists.filter(|list| id.is_none_or(|id| list["_id"] == id)).collect()
}

pub fn fill_all(store: &Store, titles: &Titles, lists: &[&Value], lengths: &Lengths) -> FilledLists {
    let fill = |list: &&Value| (list["_id"].as_str().unwrap_or_default().to_string(), titles.fill(store, &list["filter"], lengths));
    lists.iter().map(fill).collect()
}
