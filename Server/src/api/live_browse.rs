//! The parts that the searches of Browse share. A source answers each search, and the difficulty comes from
//! the last list of Jiten on this computer, so no request waits for Jiten.
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use chrono::{Datelike, Utc};
use serde_json::{json, Value};

use super::discover::{list, with_covers, MAX_QUERY};
use super::params::Params;
use super::App;
use crate::browse::{readers, POPULAR_DAYS};
use crate::catalogue::{Difficulties, Snapshot};
use crate::error::Result;
use crate::media::release_year;
use crate::sources::Failure;
use crate::xp::round;

/// VNDB and AniList both give 50 titles in one page.
pub const PAGE_SIZE: usize = 50;
pub const KEEP: Duration = Duration::from_secs(10 * 60);
const MAX_VALUES: usize = 20;
const MAX_PAGE: usize = 100;
/// The server takes titles out of these pages, so some have no title. This limit stops a long row of them.
const MAX_FILTERED_PAGE: usize = 5;
const FIRST_YEAR: i64 = 1900;
/// The names of the levels, with the lowest and the highest difficulty.
const LEVELS: [(&str, f64, f64); 4] =
    [("beginner", 0.0, 2.0), ("intermediate", 2.0, 3.0), ("advanced", 3.0, 4.0), ("expert", 4.0, 5.0)];

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Sort {
    /// Only for a search with a text.
    Relevance,
    Popular,
    Rated,
    Newest,
    Trending,
    Easiest,
    Hardest,
}

impl Sort {
    pub fn read(params: &Params) -> Self {
        match params.one("sort") {
            Some("popular") => Self::Popular,
            Some("rated") => Self::Rated,
            Some("newest") => Self::Newest,
            Some("trending") => Self::Trending,
            Some("easiest") => Self::Easiest,
            Some("hardest") => Self::Hardest,
            _ if text_of(params).is_empty() => Self::Popular,
            _ => Self::Relevance,
        }
    }

    fn is_by_difficulty(self) -> bool {
        matches!(self, Self::Easiest | Self::Hardest)
    }
}

pub fn text_of(params: &Params) -> String {
    params.one("q").map(str::trim).unwrap_or_default().chars().take(MAX_QUERY).collect()
}

/// The first and the last year of the release.
pub fn years_of(params: &Params) -> (Option<i64>, Option<i64>) {
    let years = FIRST_YEAR..=i64::from(Utc::now().year()) + 10;
    let year = |name| params.one(name).and_then(|year| year.parse().ok()).filter(|year| years.contains(year));
    match (year("from"), year("to")) {
        (Some(from), Some(to)) if from > to => (Some(to), Some(from)),
        years => years,
    }
}

/// The values of a filter, which can have a comma in their name.
pub fn values<'a>(params: &'a Params, name: &'a str) -> impl Iterator<Item = &'a str> {
    let values = params.one(name).unwrap_or_default().split('|').map(str::trim);
    values.filter(|value| !value.is_empty()).take(MAX_VALUES)
}

fn levels_of(params: &Params) -> Vec<(f64, f64)> {
    let chosen = list(params, "levels");
    LEVELS.iter().filter(|(name, ..)| chosen.contains(name)).map(|(_, low, high)| (*low, *high)).collect()
}

/// The titles with a difficulty in one of the levels, in the order of the sort. A source cannot sort them, so
/// the votes, ratings, and years come from the catalogue. Titles that it does not have come last.
fn known<'a>(
    kind: &str,
    difficulties: &'a Difficulties,
    catalogue: &Snapshot,
    sort: Sort,
    levels: &[(f64, f64)],
) -> Vec<&'a str> {
    let fits = |difficulty: f64| levels.is_empty() || levels.iter().any(|(low, high)| (*low..=*high).contains(&difficulty));
    let mut known: Vec<(f64, f64, u64, &str)> = Vec::new();
    for (id, (difficulty, place)) in difficulties.iter().filter(|(_, (difficulty, _))| fits(*difficulty)) {
        let entry = catalogue.get(kind, id);
        let first = match sort {
            Sort::Trending => match place.or(entry.and_then(|entry| entry.trending)) {
                Some(place) => place as f64,
                None if kind == "vn" => continue,
                None => f64::MAX,
            },
            Sort::Easiest => *difficulty,
            Sort::Hardest => -*difficulty,
            Sort::Rated => -entry.and_then(|entry| entry.rating).unwrap_or(0.0),
            Sort::Newest => -entry.and_then(|entry| release_year(&entry.media)).unwrap_or(0) as f64,
            Sort::Relevance | Sort::Popular => 0.0,
        };
        let number = id.trim_start_matches('v').parse().unwrap_or(u64::MAX);
        known.push((first, -catalogue.popularity(kind, id), number, id));
    }
    known.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.total_cmp(&b.1)).then(a.2.cmp(&b.2)));
    known.into_iter().map(|(.., id)| id).collect()
}

/// A search of one type.
pub struct Search<'a> {
    pub kind: &'a str,
    pub params: &'a Params,
    /// All choices that change the answer of the source.
    pub key: String,
    /// The source looks only at some titles, such as the ones with a text, so the server filters its pages by
    /// the difficulty. Else the server asks the source about the titles with the difficulty.
    pub is_narrow: bool,
    /// The source has an order for trending titles. Else the one of Jiten counts.
    pub can_trend: bool,
}

impl Search<'_> {
    /// Gives one page of the titles. `find` asks the source for a page, or only for the titles with some IDs.
    pub async fn run(
        self,
        app: &App,
        find: impl AsyncFnOnce(Sort, usize, Option<&[&str]>) -> std::result::Result<(Vec<Value>, bool), Failure>,
    ) -> Result<Json<Value>> {
        let (sort, levels) = (Sort::read(self.params), levels_of(self.params));
        let page = self.params.count("page", 1).clamp(1, MAX_PAGE);
        let catalogue = &app.library.catalogue;
        let difficulties = catalogue.difficulties(self.kind);
        let needs_jiten = !levels.is_empty() || sort.is_by_difficulty() || (sort == Sort::Trending && !self.can_trend);
        let known = if needs_jiten { known(self.kind, &difficulties, &catalogue.snapshot(), sort, &levels) } else { Vec::new() };
        let start = (page - 1) * PAGE_SIZE;
        let chunk: Vec<&str> = known.iter().skip(start).take(PAGE_SIZE).copied().collect();
        let ids = (needs_jiten && !self.is_narrow).then_some(chunk.as_slice());
        if ids.is_some_and(<[&str]>::is_empty) {
            return Ok(Json(json!({ "page": page, "hasMore": false, "items": [] })));
        }

        let asked = if ids.is_some() { 1 } else { page };
        let key = format!("{}:{}:{sort:?}:{asked}:{ids:?}", self.kind, self.key);
        let answers = &app.library.browse_answers;
        let answer = match answers.get(&key) {
            Some(answer) => answer,
            None => {
                let (found, more) = find(sort, asked, ids).await?;
                let answer = Arc::new(json!({ "items": found, "more": more }));
                answers.set(key, answer.clone(), KEEP);
                answer
            }
        };
        let mut found = answer["items"].as_array().cloned().unwrap_or_default();
        let id_of = |item: &Value| item["contentId"].as_str().unwrap_or_default().to_string();
        if needs_jiten {
            let places: HashMap<&str, usize> = known.iter().enumerate().map(|(place, id)| (*id, place)).collect();
            found.retain(|item| places.contains_key(id_of(item).as_str()));
            if sort.is_by_difficulty() || (sort == Sort::Trending && !self.can_trend) {
                found.sort_by_key(|item| places.get(id_of(item).as_str()).copied());
            }
        }
        let has_more = match ids {
            Some(_) => known.len() > start + PAGE_SIZE,
            None => answer["more"] == true && page < if needs_jiten { MAX_FILTERED_PAGE } else { MAX_PAGE },
        };
        let store = app.store();
        let since = Utc::now() - chrono::Duration::days(POPULAR_DAYS);
        for item in &mut found {
            let id = id_of(item);
            item["jitenDifficulty"] = json!(difficulties.get(&id).map(|(difficulty, _)| difficulty));
            item["readers"] = json!(readers(&store, &id, since));
            // The page shows five stars, and the sources give up to 100.
            item["rating"] = json!(item["rating"].as_f64().map(|rating| round(rating / 20.0, 10.0)));
        }
        Ok(with_covers(&store, json!({ "page": page, "hasMore": has_more, "items": found })))
    }
}
