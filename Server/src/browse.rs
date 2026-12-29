//! The Browse page: logged titles and the catalogue with filters, or the results of a search.
use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Duration, Utc};
use serde_json::{json, Value};

use crate::catalogue::{Entry, Snapshot};
use crate::languages;
use crate::library::{Results, Twins};
use crate::media::{card, release_year};
use crate::store::{media_type, Store};
use crate::taste::Feature;
use crate::user::hides_adult;
use crate::xp::round;

pub const MAX_PAGE: usize = 50;
const SHOWN_GENRES: usize = 3;
const MAX_GENRES: usize = 80;
const TRENDING_DAYS: i64 = 7;
const POPULAR_DAYS: i64 = 365;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Sort {
    Relevance,
    Trending,
    Popular,
    Rated,
    Easiest,
    Hardest,
}

pub struct Filters<'a> {
    pub types: Vec<&'a str>,
    /// Each genre must match.
    pub genres: Vec<String>,
    /// Each tag must match. Only the catalogue knows the tags of a title.
    pub tags: Vec<String>,
    pub year: Option<i64>,
    pub min_difficulty: Option<f64>,
    pub max_difficulty: Option<f64>,
    pub sort: Sort,
    pub page: usize,
    pub limit: usize,
    /// Titles in other languages stay hidden.
    pub languages: Vec<String>,
    /// The best voicing of the releases of a VN, from 1 to 4. Other types ignore it.
    pub voiced: Option<i64>,
    /// Shows only adult titles, also when the settings hide them. Else the adult lists of the catalogue
    /// stay hidden.
    pub only_adult: bool,
}

struct Candidate<'a> {
    media: &'a Value,
    /// The match with the search text.
    relevance: f64,
    popularity: f64,
    trending: Option<i64>,
    /// The average of the source, from 0 to 100.
    rating: Option<f64>,
    voiced: Option<i64>,
    tags: &'a [Feature],
}

impl Candidate<'_> {
    fn id(&self) -> &str {
        self.media["contentId"].as_str().unwrap_or_default()
    }

    fn difficulty(&self) -> Option<f64> {
        self.media["jitenDifficulty"].as_f64()
    }
}

fn genres(media: &Value) -> impl Iterator<Item = &str> {
    media["genres"].as_array().into_iter().flatten().filter_map(Value::as_str)
}

/// The titles that the page can show. `found` has the results of a search with their score.
fn candidates<'a>(
    store: &'a Store,
    catalogue: &'a Snapshot,
    types: &'a [&'a str],
    wanted: &'a [String],
    only_adult: bool,
    found: Option<&'a [(f64, Value)]>,
) -> Vec<Candidate<'a>> {
    let is_shown = |entry: &Entry| only_adult || !entry.is_adult_extra();
    let mut twins = Twins::default();
    let mut known: HashMap<(&str, &str), &Value> = HashMap::new();
    let key = |media: &'a Value| (media_type(media), media["contentId"].as_str().unwrap_or_default());
    // A logged title is in the languages of its logs.
    let logged: HashSet<&str> = store
        .logs()
        .filter(|log| wanted.iter().any(|code| code == languages::of_log(log)))
        .filter_map(|log| log.media_id.as_deref())
        .collect();
    let is_logged = |media: &&Value| logged.contains(media["contentId"].as_str().unwrap_or_default());
    for media in store.all_media().filter(|media| types.contains(&media_type(media))).filter(is_logged) {
        twins.add(media);
        known.insert(key(media), media);
    }
    for entry in catalogue.with_adult(types).filter(|entry| is_shown(entry) && entry.is_in(wanted)) {
        if !known.contains_key(&key(&entry.media)) && !twins.contains(&entry.media) {
            known.insert(key(&entry.media), &entry.media);
        }
    }
    let titles: Vec<(f64, &Value)> = match found {
        // Logged titles and the catalogue have more details than a live result.
        Some(found) => found.iter().map(|(score, media)| (*score, known.get(&key(media)).copied().unwrap_or(media))).collect(),
        None => known.into_values().map(|media| (0.0, media)).collect(),
    };
    let candidate = |(relevance, media): (f64, &'a Value)| {
        let (kind, id) = key(media);
        let entry = catalogue.get(kind, id).filter(|entry| is_shown(entry));
        Candidate {
            media,
            relevance,
            popularity: entry.map_or(0.0, |_| catalogue.popularity(kind, id)),
            trending: entry.and_then(|entry| entry.trending),
            rating: entry.and_then(|entry| entry.rating),
            voiced: entry.and_then(|entry| entry.voiced),
            tags: entry.and_then(|entry| entry.features.as_ref()).map_or(&[], |features| &features.tags),
        }
    };
    titles.into_iter().map(candidate).collect()
}

impl Filters<'_> {
    fn matches(&self, media: &Value) -> bool {
        let own: HashSet<&str> = genres(media).collect();
        let needs_difficulty = self.min_difficulty.is_some()
            || self.max_difficulty.is_some()
            || matches!(self.sort, Sort::Easiest | Sort::Hardest);
        let in_range = |difficulty: f64| {
            difficulty >= self.min_difficulty.unwrap_or(0.0) && difficulty <= self.max_difficulty.unwrap_or(f64::INFINITY)
        };
        self.genres.iter().all(|genre| own.contains(genre.as_str()))
            && (self.year.is_none() || self.year == release_year(media))
            && (!needs_difficulty || media["jitenDifficulty"].as_f64().is_some_and(in_range))
    }

    fn sort(&self, titles: &mut [Candidate]) {
        titles.sort_by(|a, b| {
            let difficulty = |title: &Candidate| title.difficulty().unwrap_or(0.0);
            let place = |title: &Candidate| title.trending.unwrap_or(i64::MAX);
            let rating = |title: &Candidate| title.rating.unwrap_or(0.0);
            let order = match self.sort {
                Sort::Relevance => b.relevance.total_cmp(&a.relevance),
                Sort::Trending => place(a).cmp(&place(b)),
                Sort::Popular => std::cmp::Ordering::Equal,
                Sort::Rated => rating(b).total_cmp(&rating(a)),
                Sort::Easiest => difficulty(a).total_cmp(&difficulty(b)),
                Sort::Hardest => difficulty(b).total_cmp(&difficulty(a)),
            };
            order.then_with(|| b.popularity.total_cmp(&a.popularity)).then_with(|| a.id().cmp(b.id()))
        });
    }
}

/// 1 when the user has a log of a title in the last days. The page shows this as the
/// number of readers.
fn readers(store: &Store, media_id: &str, since: DateTime<Utc>) -> i64 {
    let is_reader = store.logs().any(|log| log.known_date() >= Some(since) && log.media_id.as_deref() == Some(media_id));
    i64::from(is_reader)
}

pub fn browse(
    store: &Store,
    catalogue: &Snapshot,
    filters: &Filters,
    found: Option<&Results>,
    now: DateTime<Utc>,
) -> Value {
    let hides_adult = hides_adult(store);
    let found_titles = found.map(|found| found.titles.as_slice());
    let mut titles = candidates(store, catalogue, &filters.types, &filters.languages, filters.only_adult, found_titles);
    titles.retain(|title| {
        // Without a search, these sorts show only titles that have a place or a rating.
        let has_rank = match filters.sort {
            Sort::Trending => found.is_some() || title.trending.is_some(),
            Sort::Rated => found.is_some() || title.rating.is_some(),
            _ => true,
        };
        // VNDB already checked its results, and the catalogue does not have all of them.
        let is_voiced = filters.voiced.is_none()
            || media_type(title.media) != "vn"
            || title.voiced == filters.voiced
            || found.is_some_and(|found| found.vns.contains(title.id()));
        let has_tags = filters.tags.iter().all(|name| title.tags.iter().any(|tag| tag.name == *name));
        let is_adult = title.media["isAdult"] == true;
        let fits_age = if filters.only_adult { is_adult } else { !(hides_adult && is_adult) };
        has_rank && is_voiced && has_tags && fits_age && filters.matches(title.media)
    });
    filters.sort(&mut titles);
    let skip = (filters.page - 1) * filters.limit;
    let item = |title: &Candidate| {
        let mut item = card(title.media);
        // The rating of the source uses five stars.
        let rating = title.rating.map(|rating| rating / 20.0);
        item["jitenDifficulty"] = json!(title.difficulty());
        item["genres"] = genres(title.media).take(SHOWN_GENRES).collect();
        item["year"] = json!(release_year(title.media));
        item["readers"] = json!(readers(store, title.id(), now - Duration::days(POPULAR_DAYS)));
        item["trendingReaders"] = json!(readers(store, title.id(), now - Duration::days(TRENDING_DAYS)));
        item["rating"] = json!(rating.map(|rating| round(rating, 10.0)));
        item
    };
    json!({
        "page": filters.page,
        "hasMore": titles.len() > skip + filters.limit && filters.page < MAX_PAGE,
        "items": titles.iter().skip(skip).take(filters.limit).map(item).collect::<Vec<_>>(),
    })
}

/// The most common genres of the types, by name.
pub fn all_genres(store: &Store, catalogue: &Snapshot, types: &[&str], wanted: &[String], only_adult: bool) -> Vec<String> {
    let mut counts: HashMap<&str, usize> = HashMap::new();
    let titles = candidates(store, catalogue, types, wanted, only_adult, None).into_iter();
    for title in titles.filter(|title| !only_adult || title.media["isAdult"] == true) {
        genres(title.media).for_each(|genre| *counts.entry(genre).or_default() += 1);
    }
    let mut genres: Vec<(&str, usize)> = counts.into_iter().collect();
    genres.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));
    let mut names: Vec<String> = genres.into_iter().take(MAX_GENRES).map(|(genre, _)| genre.to_string()).collect();
    names.sort_by_key(|genre| genre.to_lowercase());
    names
}
