//! The "For you" recommendations: titles that share tags, staff, studios, and voice actors with
//! the titles that the user logged. VNs use VNDB data. Anime, manga, and light novels use AniList
//! data and share one profile, because they share tags and staff.
use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::catalogue::{Entry, Snapshot};
use crate::media::card;
use crate::store::{Kind as Document, Store};
use crate::user::hides_adult;
use crate::xp::round;

pub const ANILIST_TYPES: [&str; 3] = ["anime", "manga", "light-novel"];
pub const MAX_TAGS: usize = 25;
/// VNDB has no genres. These tags work as genres. The most common tags are character traits.
pub const VN_GENRES: [&str; 29] = [
    "Action", "Comedy", "Crime", "Cyberpunk", "Dark Fantasy", "Drama", "Dystopia", "Fantasy", "High Fantasy", "Horror",
    "Magic", "Mecha", "Military", "Murder Mystery", "Mystery", "Nakige", "Otome Game", "Philosophy",
    "Psychological Horror", "Romance", "Science Fiction", "Slice of Life", "Sports", "Superpowers", "Suspense",
    "Thriller", "Time Travel", "Utsuge", "War",
];
/// Titles with fewer votes have too little data.
pub const MIN_VN_VOTES: i64 = 30;
const MIN_ANILIST_VOTES: i64 = 500;
/// The titles of the profile: the ones with the most logged time.
const MAX_HISTORY: usize = 200;
/// Other sorts change the order of this many best matches, so each title still fits the taste.
const SORT_CANDIDATES: usize = 100;
const MAX_REASONS: usize = 3;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Feature {
    pub id: String,
    pub name: String,
    /// Strength from 0 to 1. Tags use their votes. People and studios use 1.
    pub w: f64,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Features {
    pub tags: Vec<Feature>,
    pub writers: Vec<Feature>,
    pub directors: Vec<Feature>,
    pub seiyuu: Vec<Feature>,
    pub developers: Vec<Feature>,
}

/// The kind of a feature and its ID.
type Key<'a> = (&'static str, &'a str);

impl Features {
    /// All features with the weight of their kind. A shared writer says more than a shared tag.
    fn all(&self) -> impl Iterator<Item = (Key<'_>, f64, &Feature)> {
        let kinds = [
            ("tag", 1.0, &self.tags),
            ("writer", 2.5, &self.writers),
            ("director", 2.0, &self.directors),
            ("seiyuu", 0.5, &self.seiyuu),
            ("developer", 1.5, &self.developers),
        ];
        kinds.into_iter().flat_map(|(kind, weight, list)| list.iter().map(move |item| ((kind, item.id.as_str()), weight, item)))
    }

    /// AniList genres have an `ag:` ID, and no other feature has one.
    pub fn genres<'a>(&'a self, kind: &str) -> impl Iterator<Item = &'a str> {
        let is_vn = kind == "vn";
        let is_genre = move |tag: &&Feature| if is_vn { VN_GENRES.contains(&tag.name.as_str()) } else { tag.id.starts_with("ag:") };
        self.tags.iter().filter(is_genre).map(|tag| tag.name.as_str())
    }
}

/// How rare each feature is. A rare tag says more than a tag that most titles have.
pub struct Rarity<'a> {
    weights: HashMap<Key<'a>, f64>,
    /// For a feature that no title of the pool has.
    highest: f64,
}

impl<'a> Rarity<'a> {
    pub fn new(pool: impl Iterator<Item = &'a Features>) -> Self {
        let mut counts: HashMap<Key, f64> = HashMap::new();
        let mut size = 0.0;
        for features in pool {
            size += 1.0;
            features.all().for_each(|(key, ..)| *counts.entry(key).or_default() += 1.0);
        }
        let weight = |count: f64| ((size + 1.0) / (count + 1.0)).ln() + 0.5;
        let weights = counts.into_iter().map(|(key, count)| (key, weight(count))).collect();
        Self { weights, highest: weight(0.0) }
    }

    fn of(&self, key: &Key) -> f64 {
        self.weights.get(key).copied().unwrap_or(self.highest)
    }
}

/// The strength of each feature in the history of the user.
pub struct Profile<'a>(HashMap<Key<'a>, f64>);

impl<'a> Profile<'a> {
    /// `history` has the features and the logged minutes of each title.
    pub fn new(history: impl Iterator<Item = (&'a Features, f64)>, rarity: &Rarity) -> Self {
        let mut weights: HashMap<Key, f64> = HashMap::new();
        for (features, minutes) in history {
            // More hours count more, but not in proportion.
            let hours = (minutes.max(0.0) / 60.0).ln_1p().max(0.5);
            for (key, weight, feature) in features.all() {
                *weights.entry(key).or_default() += hours * feature.w * rarity.of(&key) * weight;
            }
        }
        Self(weights)
    }

    /// Scores a title. The norm stops a title from winning only because it has many tags. The
    /// reasons are the features that add most.
    pub fn score<'b>(&self, title: &'b Features, rarity: &Rarity) -> (f64, Vec<(&'static str, &'b str)>) {
        let (mut sum, mut norm) = (0.0, 0.0);
        let mut parts = Vec::new();
        for (key, weight, feature) in title.all() {
            let strength = feature.w * rarity.of(&key) * weight;
            norm += strength * strength;
            if let Some(liked) = self.0.get(&key) {
                sum += liked * strength;
                parts.push((liked * strength, (key.0, feature.name.as_str())));
            }
        }
        if sum == 0.0 || norm == 0.0 {
            return (0.0, Vec::new());
        }
        parts.sort_by(|(a, _), (b, _)| b.total_cmp(a));
        (sum / norm.sqrt(), parts.into_iter().take(MAX_REASONS).map(|(_, reason)| reason).collect())
    }
}

/// A small preference for known titles when two match equally.
pub fn popularity_factor(votes: Option<i64>) -> f64 {
    1.0 + 0.04 * (votes.unwrap_or(0).max(0) as f64).ln_1p()
}

/// The types that share a profile with a type.
pub fn family(kind: &str) -> &'static [&'static str] {
    if kind == "vn" { &["vn"] } else { &ANILIST_TYPES }
}

/// The IDs and the logged minutes of the titles with the most time.
pub fn history(store: &Store, kind: &str) -> Vec<(String, f64)> {
    let mut minutes: HashMap<&str, f64> = HashMap::new();
    for log in store.logs().filter(|log| family(kind).contains(&log.kind.as_str())) {
        if let Some(id) = log.media_id.as_deref().filter(|id| !id.is_empty()) {
            *minutes.entry(id).or_default() += log.time.unwrap_or(0.0);
        }
    }
    let mut history: Vec<(String, f64)> = minutes.into_iter().map(|(id, minutes)| (id.to_string(), minutes)).collect();
    history.sort_by(|a, b| b.1.total_cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    history.truncate(MAX_HISTORY);
    history
}

#[derive(Clone, Copy, Default, PartialEq, Eq)]
pub enum Sort {
    #[default]
    Match,
    Rating,
    Popularity,
}

#[derive(Default)]
pub struct Filters {
    /// Each genre must match.
    pub genres: Vec<String>,
    /// The lowest average, from 0 to 100.
    pub min_rating: f64,
    pub sort: Sort,
    /// Leaves out the titles of the immersion list.
    pub hide_listed: bool,
    pub limit: usize,
    /// Titles in other languages stay out.
    pub languages: Vec<String>,
}

/// `liked` has the features of the titles in the history.
pub fn recommend(
    store: &Store,
    catalogue: &Snapshot,
    kind: &str,
    history: &[(String, f64)],
    liked: &HashMap<String, Features>,
    filters: &Filters,
) -> Value {
    if history.is_empty() {
        return json!({ "basedOn": 0, "items": [], "availableGenres": [] });
    }
    let least = if kind == "vn" { MIN_VN_VOTES } else { MIN_ANILIST_VOTES };
    let has_votes = |entry: &&Entry| entry.votes.unwrap_or(0) >= least;
    let pool = catalogue.of(std::slice::from_ref(&kind)).filter(has_votes).filter(|entry| entry.is_in(&filters.languages));
    let pool: Vec<(&Entry, &Features)> = pool.filter_map(|entry| Some((entry, entry.features.as_ref()?))).collect();
    let mut counts: HashMap<&str, usize> = HashMap::new();
    pool.iter().flat_map(|(_, features)| features.genres(kind)).for_each(|genre| *counts.entry(genre).or_default() += 1);
    let mut genres: Vec<(&str, usize)> = counts.into_iter().collect();
    genres.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));
    let genres: Vec<&str> = genres.into_iter().map(|(genre, _)| genre).collect();
    if liked.is_empty() {
        return json!({ "basedOn": 0, "items": [], "availableGenres": genres });
    }

    let rarity = Rarity::new(pool.iter().map(|(_, features)| *features));
    let profile = Profile::new(history.iter().filter_map(|(id, minutes)| Some((liked.get(id)?, *minutes))), &rarity);
    let hides_adult = hides_adult(store);
    let logged: HashSet<&str> = store.logs().filter_map(|log| log.media_id.as_deref()).collect();
    let is_hidden = |id: &str| {
        let key = format!("{kind}:{id}");
        let status = store.document(Document::MediaStatus, &key).filter(|_| filters.hide_listed);
        store.document(Document::HiddenRecommendation, &key).is_some()
            || status.is_some_and(|status| status["status"].is_string() || status["completed"] == true)
    };
    let mut scored = Vec::new();
    for (entry, features) in &pool {
        let fits = || {
            let own: HashSet<&str> = features.genres(kind).collect();
            filters.genres.iter().all(|genre| own.contains(genre.as_str()))
        };
        let is_rated = filters.min_rating <= 0.0 || entry.rating.unwrap_or(0.0) >= filters.min_rating;
        if logged.contains(entry.id()) || !is_rated || is_hidden(entry.id()) || !fits() {
            continue;
        }
        let (score, reasons) = profile.score(features, &rarity);
        if !reasons.is_empty() {
            scored.push((score * popularity_factor(entry.votes), *entry, reasons));
        }
    }
    scored.sort_by(|a, b| b.0.total_cmp(&a.0).then_with(|| a.1.id().cmp(b.1.id())));
    let best = scored.first().map_or(1.0, |(score, ..)| *score);
    if filters.sort != Sort::Match {
        scored.truncate(SORT_CANDIDATES);
        let key = |entry: &Entry| match filters.sort {
            Sort::Rating => entry.rating.unwrap_or(-1.0),
            _ => entry.votes.unwrap_or(-1) as f64,
        };
        scored.sort_by(|a, b| key(b.1).total_cmp(&key(a.1)).then_with(|| b.0.total_cmp(&a.0)));
    }
    let shown = scored.into_iter().filter(|(_, entry, _)| !hides_adult || entry.media["isAdult"] != true);
    let items = shown.take(filters.limit).map(|(score, entry, reasons)| {
        let mut item = card(&entry.media);
        item["votes"] = json!(entry.votes);
        item["rating"] = json!(entry.rating);
        item["match"] = json!((round(score / best * 100.0, 1.0) as i64).max(1));
        item["reasons"] = reasons.into_iter().map(|(kind, name)| json!({ "kind": kind, "name": name })).collect();
        item
    });
    json!({ "basedOn": liked.len(), "items": items.collect::<Vec<_>>(), "availableGenres": genres })
}
