//! Finds titles in the live sources. Answers stay in memory for a short time, so typing in a
//! search field and opening a result do not ask a source twice. Nothing in here stores a title.
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use std::time::Duration;

use futures_util::future::{join, join_all};
use serde_json::Value;

use crate::languages;
use crate::catalogue::Catalogue;
use crate::error::{ApiError, Result};
use crate::expiring::Expiring;
use crate::media::names;
use crate::sources::{anilist, jiten, open_library, vndb, Config, Sources};
use crate::store::media_type;
use crate::taste::{self, Features};
use crate::title_match::{normalize, score};

pub const SEARCHABLE: [&str; 8] = ["anime", "manga", "light-novel", "vn", "movie", "game", "book", "tv show"];

const KEEP: Duration = Duration::from_secs(10 * 60);
const KEEP_DETAILS: Duration = Duration::from_secs(24 * 60 * 60);
/// A source that failed gets a new request after this time.
const RETRY: Duration = Duration::from_secs(30);
const MAX_ENTRIES: usize = 1000;
/// A live result can match a title that the app does not see, so it still gets a score.
const LIVE_SCORE: f64 = 0.3;
/// Titles of the user come before live results with an equal match.
const OWN_BONUS: f64 = 0.05;
/// Requests to one service at the same time.
const PARALLEL: usize = 4;
/// VNDB refuses large answers, and the features of a VN are large.
const FEATURES_AT_ONCE: usize = 25;

/// The answer of the source of one type.
#[derive(Clone, Default)]
struct Found {
    media: Arc<Vec<Value>>,
    /// The source did not answer, so `media` says nothing.
    failed: bool,
}

/// A source of books that the owner chose for a search.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum BookSource {
    OpenLibrary,
    GoogleBooks,
}

impl BookSource {
    pub fn parse(text: &str) -> Option<Self> {
        match text {
            "open-library" => Some(Self::OpenLibrary),
            "google-books" => Some(Self::GoogleBooks),
            _ => None,
        }
    }
}

/// The titles of a search.
pub struct Results {
    /// Each title with its score. The best match comes first.
    pub titles: Vec<(f64, Value)>,
    /// A source did not answer, so titles can be missing.
    pub incomplete: bool,
}

/// The type and the ID of a title.
pub type Ref = (String, String);

pub struct Library {
    pub sources: Sources,
    pub catalogue: Catalogue,
    searches: Expiring<Found>,
    titles: Expiring<Value>,
    /// Titles that no source has, or that failed a moment ago.
    missing: Expiring<()>,
    details: Expiring<Option<Arc<Value>>>,
    characters: Expiring<Arc<Vec<Value>>>,
    /// The features of logged titles that are not in the catalogue. `None` means that the source has none.
    features: Expiring<Option<Features>>,
    /// Only one request at a time reads the lost titles again.
    pub restoring: tokio::sync::Mutex<()>,
}

fn key(kind: &str, id: &str) -> String {
    format!("{kind}:{id}")
}

pub fn match_score(query: &str, media: &Value) -> f64 {
    score(query, names(media))
}

/// Finds the same work under the ID of another source, such as a TV show of Jiten and of TVmaze.
/// Two IDs would split the logs of one work. One of the two must come from Jiten, because one book
/// has many editions on Google Books.
#[derive(Default)]
pub struct Twins(HashMap<String, Vec<(String, Option<i64>)>>);

impl Twins {
    fn key(media: &Value) -> String {
        let title = normalize(media["title"]["contentTitleNative"].as_str().unwrap_or_default());
        key(media_type(media), &title.replace(' ', ""))
    }

    pub fn add(&mut self, media: &Value) {
        let id = media["contentId"].as_str().unwrap_or_default().to_string();
        self.0.entry(Self::key(media)).or_default().push((id, media["releaseYear"].as_i64()));
    }

    pub fn contains(&self, media: &Value) -> bool {
        let id = media["contentId"].as_str().unwrap_or_default();
        let year = media["releaseYear"].as_i64();
        self.0.get(&Self::key(media)).into_iter().flatten().any(|(other, other_year)| {
            other != id
                && (jiten::deck_id(id).is_some() || jiten::deck_id(other).is_some())
                // A remake has the same title but another year.
                && year.zip(*other_year).is_none_or(|(a, b)| (a - b).abs() <= 1)
        })
    }
}

/// Joins two sources. One source can fail, but not both.
fn either(a: Result<Vec<Value>>, b: Result<Vec<Value>>) -> Result<Vec<Value>> {
    match (a, b) {
        (Ok(mut a), Ok(b)) => {
            a.extend(b);
            Ok(a)
        }
        (Ok(found), Err(_)) | (Err(_), Ok(found)) => Ok(found),
        (Err(error), Err(_)) => Err(error),
    }
}

impl Library {
    pub fn new(config: Config, catalogue: Catalogue) -> Self {
        Self {
            sources: Sources::new(config),
            catalogue,
            searches: Expiring::new(MAX_ENTRIES),
            titles: Expiring::new(MAX_ENTRIES),
            missing: Expiring::new(MAX_ENTRIES),
            details: Expiring::new(MAX_ENTRIES),
            characters: Expiring::new(MAX_ENTRIES),
            features: Expiring::new(MAX_ENTRIES),
            restoring: tokio::sync::Mutex::default(),
        }
    }

    /// Jiten has only Japanese titles, so it answers only a search with Japanese.
    async fn jiten_search(&self, kind: &str, query: &str, wanted: &[String]) -> Result<Vec<Value>> {
        if !wanted.iter().any(|code| code == languages::JAPANESE) {
            return Ok(Vec::new());
        }
        self.sources.search_jiten(kind, query).await
    }

    /// Google Books takes one language in each request.
    async fn google_books(&self, query: &str, wanted: &[String]) -> Result<Vec<Value>> {
        let found = join_all(wanted.iter().map(|code| self.sources.search_google_books(query, code))).await;
        let mut books = Vec::new();
        let mut failure = None;
        for result in found {
            match result {
                Ok(found) => books.extend(found),
                Err(error) => failure = Some(error),
            }
        }
        match failure {
            Some(error) if books.is_empty() => Err(error),
            _ => Ok(books),
        }
    }

    /// Asks a second source when the first one fails or has no book. Without a key, Google Books
    /// refuses most requests, so it comes last then. A chosen source answers alone.
    async fn books(&self, query: &str, wanted: &[String], source: Option<BookSource>) -> Result<Vec<Value>> {
        match source {
            Some(BookSource::OpenLibrary) => return self.sources.search_open_library(query, wanted).await,
            Some(BookSource::GoogleBooks) => return self.google_books(query, wanted).await,
            None => {}
        }
        let has_key = self.sources.has_google_books_key();
        let google = self.google_books(query, wanted);
        let open_library = self.sources.search_open_library(query, wanted);
        let (first, second) = if has_key {
            let first = google.await;
            if first.as_ref().is_ok_and(|found| !found.is_empty()) {
                return first;
            }
            (first, open_library.await)
        } else {
            let first = open_library.await;
            if first.as_ref().is_ok_and(|found| !found.is_empty()) {
                return first;
            }
            (first, google.await)
        };
        either(first, second)
    }

    async fn ask(&self, kind: &str, query: &str, wanted: &[String], source: Option<BookSource>) -> Result<Vec<Value>> {
        let sources = &self.sources;
        match kind {
            // AniList has titles from all countries, and a title can be watched in another language.
            "anime" | "manga" | "light-novel" => sources.search_anilist(kind, query).await,
            "vn" => sources.search_vndb(query, wanted).await,
            "book" => self.books(query, wanted, source).await,
            "movie" => {
                let (a, b) = join(sources.search_anilist(kind, query), self.jiten_search(kind, query, wanted)).await;
                either(a, b)
            }
            "tv show" => {
                let (a, b) = join(self.jiten_search(kind, query, wanted), sources.search_tvmaze(query, wanted)).await;
                either(a, b)
            }
            "game" if sources.config.igdb_keys.is_some() => {
                let (a, b) = join(self.jiten_search(kind, query, wanted), sources.search_igdb(query, wanted)).await;
                either(a, b)
            }
            "game" => self.jiten_search(kind, query, wanted).await,
            _ => Ok(Vec::new()),
        }
    }

    /// Searches the source of one type. A source that fails gives no results.
    async fn search_type(&self, kind: &str, query: &str, wanted: &[String], source: Option<BookSource>) -> Found {
        let key = key(kind, &format!("{source:?}:{}:{}", wanted.join(","), query.to_lowercase()));
        if let Some(found) = self.searches.get(&key) {
            return found;
        }
        let (found, keep) = match self.ask(kind, query, wanted, source).await {
            Ok(found) => (Found { media: Arc::new(found), failed: false }, KEEP),
            Err(error) => {
                crate::problems::report(format!("The {kind} search failed: {error}"));
                (Found { failed: true, ..Found::default() }, RETRY)
            }
        };
        // A search on TVmaze gives no episodes, so the page of a show reads them.
        for media in found.media.iter().filter(|media| media_type(media) != "tv show") {
            self.remember(media);
        }
        self.searches.set(key, found.clone(), keep);
        found
    }

    fn remember(&self, media: &Value) {
        let id = media["contentId"].as_str().unwrap_or_default();
        self.titles.set(key(media_type(media), id), media.clone(), KEEP);
    }

    /// Adds live results and the catalogue to the titles of the user. The best match comes first.
    /// The catalogue also finds popular titles while a source does not answer.
    /// `wanted` are the languages of the search. Sources that know languages keep only titles in
    /// them. `source` limits only a search for books.
    pub async fn search(
        &self,
        own: Vec<Value>,
        kinds: &[&str],
        query: &str,
        wanted: &[String],
        source: Option<BookSource>,
    ) -> Results {
        let query = query.trim();
        let live = join_all(kinds.iter().map(|kind| self.search_type(kind, query, wanted, source))).await;
        let mut seen = HashSet::new();
        let mut twins = Twins::default();
        let mut results: Vec<(f64, Value)> = Vec::new();
        for media in own {
            let score = match_score(query, &media);
            if score > 0.0 && seen.insert(key(media_type(&media), media["contentId"].as_str().unwrap_or_default())) {
                twins.add(&media);
                results.push((score + OWN_BONUS, media));
            }
        }
        let catalogue = self.catalogue.snapshot();
        // The catalogue has popular Japanese titles.
        let has_japanese = wanted.iter().any(|code| code == languages::JAPANESE);
        let popular: Vec<&Value> = catalogue
            .of(kinds)
            .map(|entry| &entry.media)
            .filter(|media| has_japanese && match_score(query, media) > 0.0)
            .collect();
        let is_jiten = |media: &&&Value| jiten::deck_id(media["contentId"].as_str().unwrap_or_default()).is_some();
        // Browse shows the titles of the catalogue, so a search prefers their IDs.
        let jiten_titles = popular.iter().filter(is_jiten).copied();
        for media in jiten_titles.chain(live.iter().flat_map(|found| found.media.iter())).chain(popular.iter().copied()) {
            let key = key(media_type(media), media["contentId"].as_str().unwrap_or_default());
            if seen.contains(&key) || twins.contains(media) {
                continue;
            }
            seen.insert(key);
            twins.add(media);
            results.push((match_score(query, media).max(LIVE_SCORE), media.clone()));
        }
        results.sort_by(|(a, _), (b, _)| b.total_cmp(a));
        Results { titles: results, incomplete: live.iter().any(|found| found.failed) }
    }

    async fn fetch(&self, kind: &str, id: &str) -> Result<Option<Value>> {
        let sources = &self.sources;
        if jiten::deck_id(id).is_some() {
            return sources.jiten_title(kind, id).await;
        }
        match kind {
            "anime" | "movie" | "manga" | "light-novel" => {
                Ok(sources.anilist_titles(kind, &[id]).await?.into_iter().next())
            }
            "vn" => Ok(sources.vndb_titles(&[id]).await?.into_iter().next()),
            "game" => sources.igdb_game(id).await,
            "tv show" => sources.tvmaze_show(id).await,
            "book" if open_library::work_id(id).is_some() => sources.open_library_book(id).await,
            "book" => sources.google_book(id).await,
            "video" => sources.youtube_channel(id).await,
            _ => Ok(None),
        }
    }

    /// Reads one title from its source.
    pub async fn title(&self, kind: &str, id: &str) -> Result<Option<Value>> {
        let key = key(kind, id);
        if let Some(media) = self.titles.get(&key) {
            return Ok(Some(media));
        }
        if self.missing.get(&key).is_some() {
            return Ok(None);
        }
        let media = match self.fetch(kind, id).await {
            Err(error) => {
                let catalogue = self.catalogue.snapshot();
                return catalogue.get(kind, id).map(|entry| Some(entry.media.clone())).ok_or(error);
            }
            Ok(media) => media,
        };
        match &media {
            Some(media) => self.titles.set(key, media.clone(), KEEP),
            None => self.missing.set(key, (), KEEP),
        }
        Ok(media)
    }

    /// Reads many titles with few requests. Titles that no source gives are not in the result.
    pub async fn many(&self, refs: &[Ref]) -> Vec<Value> {
        let mut found = Vec::new();
        let mut batches: HashMap<&str, Vec<&str>> = HashMap::new();
        let mut single = Vec::new();
        for (kind, id) in refs {
            let key = key(kind, id);
            if let Some(media) = self.titles.get(&key) {
                found.push(media);
            } else if self.missing.get(&key).is_some() {
                continue;
            } else if kind == "vn" && vndb::is_vn_id(id)
                || matches!(kind.as_str(), "anime" | "movie" | "manga" | "light-novel") && id.parse::<u32>().is_ok()
            {
                batches.entry(kind).or_default().push(id);
            } else {
                single.push((kind.as_str(), id.as_str()));
            }
        }
        for (kind, ids) in batches {
            let size = if kind == "vn" { vndb::PAGE_SIZE } else { anilist::PAGE_SIZE };
            for ids in ids.chunks(size) {
                let answer = if kind == "vn" {
                    self.sources.vndb_titles(ids).await.map_err(ApiError::from)
                } else {
                    self.sources.anilist_titles(kind, ids).await
                };
                let keep = if answer.is_ok() { KEEP } else { RETRY };
                let titles = answer.unwrap_or_else(|error| {
                    crate::problems::report(format!("Could not read saved titles: {error}"));
                    Vec::new()
                });
                for id in ids.iter().filter(|id| !titles.iter().any(|media| media["contentId"] == **id)) {
                    self.missing.set(key(kind, id), (), keep);
                }
                titles.iter().for_each(|media| self.remember(media));
                found.extend(titles);
            }
        }
        for part in single.chunks(PARALLEL) {
            let answers = join_all(part.iter().map(|(kind, id)| self.title(kind, id))).await;
            for ((kind, id), answer) in part.iter().zip(answers) {
                match answer {
                    Ok(media) => found.extend(media),
                    Err(error) => {
                        crate::problems::report(format!("Could not read a saved title: {error}"));
                        self.missing.set(key(kind, id), (), RETRY);
                    }
                }
            }
        }
        found
    }

    /// The Jiten details of a title. A failure only hides them.
    pub async fn jiten(&self, kind: &str, id: &str, media: &Value) -> Option<Arc<Value>> {
        let key = format!("{kind}:{id}:{}", media["jitenDeckId"]);
        if let Some(detail) = self.details.get(&key) {
            return detail;
        }
        let (detail, keep) = match self.sources.jiten_detail(kind, id, media).await {
            Ok(Some(detail)) => (Some(Arc::new(detail)), KEEP_DETAILS),
            Ok(None) => (None, KEEP),
            Err(error) => {
                crate::problems::report(format!("Jiten failed: {error}"));
                (None, RETRY)
            }
        };
        self.details.set(key, detail.clone(), keep);
        detail
    }

    /// The features of logged titles by ID. Titles that no source answers for are not in the result.
    pub async fn features(&self, kind: &str, ids: &[&str]) -> HashMap<String, Features> {
        let catalogue = self.catalogue.snapshot();
        let mut found = HashMap::new();
        let mut missing = Vec::new();
        for id in ids {
            let entry = taste::family(kind).iter().find_map(|kind| catalogue.get(kind, id)?.features.clone());
            if let Some(features) = entry {
                found.insert(id.to_string(), features);
            } else if let Some(features) = self.features.get(id) {
                found.extend(features.map(|features| (id.to_string(), features)));
            } else if if kind == "vn" { vndb::is_vn_id(id) } else { id.parse::<u32>().is_ok() } {
                missing.push(*id);
            }
        }
        for ids in missing.chunks(FEATURES_AT_ONCE) {
            let answer = if kind == "vn" {
                let entries = self.sources.vn_entries(ids).await;
                entries.map(|entries| {
                    entries.into_iter().filter_map(|entry| Some((entry.id().to_string(), entry.features?))).collect::<Vec<_>>()
                })
            } else {
                self.sources.anilist_features(ids).await
            };
            let keep = if answer.is_ok() { KEEP_DETAILS } else { RETRY };
            let answer: HashMap<String, Features> = match answer {
                Ok(answer) => answer.into_iter().collect(),
                Err(error) => {
                    crate::problems::report(format!("Could not read the features of logged titles: {error}"));
                    HashMap::new()
                }
            };
            ids.iter().for_each(|id| self.features.set(id.to_string(), answer.get(*id).cloned(), keep));
            found.extend(answer);
        }
        found
    }

    pub async fn characters(&self, vn_id: &str) -> Result<Arc<Vec<Value>>> {
        if let Some(characters) = self.characters.get(vn_id) {
            return Ok(characters);
        }
        let characters = Arc::new(self.sources.vndb_characters(vn_id).await?);
        self.characters.set(vn_id.to_string(), characters.clone(), KEEP_DETAILS);
        Ok(characters)
    }
}
