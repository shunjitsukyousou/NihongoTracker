//! Finds titles in the live sources. Answers stay in memory for a short time, so typing in a
//! search field and opening a result do not ask a source twice. Nothing in here stores a title.
use std::collections::{BTreeSet, HashMap, HashSet};
use std::sync::Arc;
use std::time::Duration;

use futures_util::future::{join, join_all};
use serde_json::{json, Value};

use crate::catalogue::Catalogue;
use crate::chinese;
use crate::error::{ApiError, Result};
use crate::expiring::Expiring;
use crate::{languages, makers};
use crate::media::{card, names, release_year};
use crate::own_titles::is_own;
use crate::series::{Node, Nodes};
use crate::sources::vndb::BrowseFilter;
use crate::sources::{anilist, jiten, open_library, vndb, Config, Related, Sources, Works};
use crate::store::media_type;
use crate::taste::{self, Features};
use crate::title_match::{normalize, Wanted};

pub const SEARCHABLE: [&str; 8] = ["anime", "manga", "light-novel", "vn", "movie", "game", "book", "tv show"];

const KEEP: Duration = Duration::from_secs(10 * 60);
const KEEP_DETAILS: Duration = Duration::from_secs(24 * 60 * 60);
/// A source that failed gets a new request after this time.
const RETRY: Duration = Duration::from_secs(30);
const MAX_ENTRIES: usize = 1000;
/// One series can have many titles.
const MAX_NODES: usize = 5000;
/// A live result can match a title that the app does not see, so it still gets a score.
const LIVE_SCORE: f64 = 0.3;
/// Titles of the user come before live results with an equal match.
const OWN_BONUS: f64 = 0.05;
/// Requests to one service at the same time.
const PARALLEL: usize = 4;
/// VNDB refuses large answers, and the features of a VN are large.
pub const FEATURES_AT_ONCE: usize = 25;

/// The answer of the source of one type.
#[derive(Clone, Default)]
struct Found {
    media: Arc<Vec<Value>>,
    /// The names of the sources that did not answer, so titles can be missing.
    failed: Vec<&'static str>,
}

/// The titles of one type, and the names of the sources that did not answer.
type Answer = (Vec<Value>, Vec<&'static str>);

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

/// Limits of a search for some types.
#[derive(Clone, Copy, Default, Debug)]
pub struct Limits {
    /// The only source for books.
    pub books: Option<BookSource>,
    /// The VNs of Browse. The log form also finds translations, so it has none.
    pub vns: Option<BrowseFilter>,
    /// AniList then gives only adult titles, and the catalogue adds its adult lists.
    pub only_adult: bool,
}

/// The titles of a search.
pub struct Results {
    /// Each title with its score. The best match comes first.
    pub titles: Vec<(f64, Value)>,
    /// The IDs of the VNs that VNDB gave for the limits of the search.
    pub vns: HashSet<String>,
    /// A source did not answer, so titles can be missing.
    pub incomplete: bool,
    /// The names of these sources.
    pub failed: Vec<&'static str>,
}

/// The type and the ID of a title.
pub type Ref = (String, String);

pub struct Library {
    pub sources: Sources,
    pub catalogue: Catalogue,
    searches: Expiring<Found>,
    titles: Expiring<Value>,
    /// The answers that the owner sees before the update of a title.
    updates: Expiring<Value>,
    /// Titles that no source has, or that failed a moment ago.
    missing: Expiring<()>,
    details: Expiring<Option<Arc<Value>>>,
    /// The keys of `details` for which Jiten did not answer.
    unanswered: Expiring<()>,
    characters: Expiring<Arc<Vec<Value>>>,
    related: Expiring<Related>,
    /// The pages of the works of a maker.
    works: Expiring<Arc<Works>>,
    /// The makers of VNs that the owner did not log.
    makers: Expiring<Arc<Vec<Value>>>,
    /// The titles of series. `None` means that the source does not know the title.
    nodes: Expiring<Option<Arc<Node>>>,
    /// The features of logged titles that are not in the catalogue. `None` means that the source has none.
    /// The pages and the options of the searches of Browse.
    pub browse_answers: Expiring<Arc<Value>>,
    features: Expiring<Option<Features>>,
    /// Only one request at a time reads the lost titles again.
    pub restoring: tokio::sync::Mutex<()>,
}

fn key(kind: &str, id: &str) -> String {
    format!("{kind}:{id}")
}

/// Whether the source of a title gives its original language.
pub fn has_language(kind: &str, id: &str) -> bool {
    match kind {
        _ if is_own(id) => false,
        "anime" | "movie" | "manga" | "light-novel" | "vn" | "tv show" => true,
        "book" => open_library::work_id(id).is_none(),
        _ => jiten::deck_id(id).is_some(),
    }
}

pub fn match_score(wanted: &Wanted, media: &Value) -> f64 {
    wanted.score(names(media))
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

/// Joins sources, each with one answer or more. A source that fails does not hide the titles of the
/// others.
fn joined(answers: impl IntoIterator<Item = (&'static str, Vec<Result<Vec<Value>>>)>) -> Answer {
    let (mut media, mut failed) = (Vec::new(), Vec::new());
    for (name, answer) in answers.into_iter().flat_map(|(name, found)| found.into_iter().map(move |answer| (name, answer))) {
        match answer {
            Ok(found) => media.extend(found),
            Err(error) => {
                crate::problems::report(format!("The search of {name} failed: {error}"));
                failed.push(name);
            }
        }
    }
    (media, failed)
}

/// Joins the answers of one source of books. A failure counts only when there is no book.
fn any_found(answers: Vec<Result<Vec<Value>>>) -> Result<Vec<Value>> {
    let mut books = Vec::new();
    let mut failure = None;
    for answer in answers {
        match answer {
            Ok(found) => books.extend(found),
            Err(error) => failure = Some(error),
        }
    }
    match failure {
        Some(error) if books.is_empty() => Err(error),
        _ => Ok(books),
    }
}

/// The texts for the sources. The sources do not know that simplified and traditional characters
/// are the same, so a Chinese text goes to them in both.
pub fn texts_to_ask(query: &str, wanted: &[String]) -> Vec<String> {
    let has_chinese = wanted.iter().any(|code| languages::CHINESE.contains(&code.as_str()));
    let other = chinese::other_kind(query).filter(|_| has_chinese);
    std::iter::once(query.to_string()).chain(other).collect()
}

impl Library {
    pub fn new(config: Config, catalogue: Catalogue) -> Self {
        Self {
            sources: Sources::new(config),
            catalogue,
            searches: Expiring::new(MAX_ENTRIES),
            titles: Expiring::new(MAX_ENTRIES),
            updates: Expiring::new(MAX_ENTRIES),
            missing: Expiring::new(MAX_ENTRIES),
            details: Expiring::new(MAX_ENTRIES),
            unanswered: Expiring::new(MAX_ENTRIES),
            characters: Expiring::new(MAX_ENTRIES),
            related: Expiring::new(MAX_ENTRIES),
            works: Expiring::new(MAX_ENTRIES),
            makers: Expiring::new(MAX_ENTRIES),
            nodes: Expiring::new(MAX_NODES),
            browse_answers: Expiring::new(MAX_ENTRIES),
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
    async fn google_books(&self, texts: &[String], wanted: &[String]) -> Result<Vec<Value>> {
        let (query, other) = (&texts[0], texts.get(1));
        let first = wanted.iter().map(|code| (query, code));
        let others = other.into_iter().flat_map(|other| {
            wanted.iter().filter(|code| languages::CHINESE.contains(&code.as_str())).map(move |code| (other, code))
        });
        let requests = first.chain(others).map(|(text, code)| self.sources.search_google_books(text, code));
        any_found(join_all(requests).await)
    }

    async fn open_library(&self, texts: &[String], wanted: &[String]) -> Result<Vec<Value>> {
        any_found(join_all(texts.iter().map(|text| self.sources.search_open_library(text, wanted))).await)
    }

    /// Asks a second source when the first one fails or has no book. Without a key, Google Books
    /// refuses most requests, so it comes last then. A chosen source answers alone.
    async fn books(&self, texts: &[String], wanted: &[String], source: Option<BookSource>) -> Answer {
        const OPEN_LIBRARY: &str = "Open Library";
        const GOOGLE_BOOKS: &str = "Google Books";
        match source {
            Some(BookSource::OpenLibrary) => {
                return joined([(OPEN_LIBRARY, vec![self.open_library(texts, wanted).await])]);
            }
            Some(BookSource::GoogleBooks) => {
                return joined([(GOOGLE_BOOKS, vec![self.google_books(texts, wanted).await])]);
            }
            None => {}
        }
        let has_key = self.sources.has_google_books_key();
        let google = self.google_books(texts, wanted);
        let open_library = self.open_library(texts, wanted);
        if has_key {
            let first = google.await;
            if first.as_ref().is_ok_and(|found| !found.is_empty()) {
                return joined([(GOOGLE_BOOKS, vec![first])]);
            }
            return joined([(GOOGLE_BOOKS, vec![first]), (OPEN_LIBRARY, vec![open_library.await])]);
        }
        let first = open_library.await;
        if first.as_ref().is_ok_and(|found| !found.is_empty()) {
            return joined([(OPEN_LIBRARY, vec![first])]);
        }
        let is_missing = first.is_err();
        let (media, mut failed) = joined([(OPEN_LIBRARY, vec![first]), (GOOGLE_BOOKS, vec![google.await])]);
        if !is_missing {
            // Google Books often refuses a search without a key, and Open Library answered.
            failed.clear();
        }
        (media, failed)
    }

    async fn ask(&self, kind: &str, query: &str, wanted: &[String], limits: Limits) -> Answer {
        let sources = &self.sources;
        let texts = &texts_to_ask(query, wanted);
        let anilist = async || ("AniList", vec![sources.search_anilist(kind, texts, limits.only_adult).await]);
        let jiten = async || ("Jiten", vec![self.jiten_search(kind, query, wanted).await]);
        match kind {
            // AniList has titles from all countries, and a title can be watched in another language.
            "anime" | "manga" | "light-novel" => joined([anilist().await]),
            "vn" => joined([("VNDB", join_all(texts.iter().map(|text| sources.search_vndb(text, wanted, limits.vns))).await)]),
            "book" => self.books(texts, wanted, limits.books).await,
            "movie" => joined(<[_; 2]>::from(join(anilist(), jiten()).await)),
            "tv show" => {
                let shows = join_all(texts.iter().map(|text| sources.search_tvmaze(text, wanted)));
                let (jiten, shows) = join(jiten(), shows).await;
                joined([jiten, ("TVmaze", shows)])
            }
            "game" if sources.config.igdb_keys.is_some() => {
                let games = join_all(texts.iter().map(|text| sources.search_igdb(text, wanted)));
                let (jiten, games) = join(jiten(), games).await;
                joined([jiten, ("IGDB", games)])
            }
            "game" => joined([jiten().await]),
            _ => Answer::default(),
        }
    }

    /// Searches the sources of one type.
    async fn search_type(&self, kind: &str, query: &str, wanted: &[String], limits: Limits) -> Found {
        let key = key(kind, &format!("{limits:?}:{}:{}", wanted.join(","), query.to_lowercase()));
        if let Some(found) = self.searches.get(&key) {
            return found;
        }
        let (media, failed) = self.ask(kind, query, wanted, limits).await;
        let keep = if failed.is_empty() { KEEP } else { RETRY };
        let found = Found { media: Arc::new(media), failed };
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
    /// them.
    pub async fn search(
        &self,
        own: Vec<Value>,
        kinds: &[&str],
        query: &str,
        wanted: &[String],
        limits: Limits,
    ) -> Results {
        let (query, text) = (query.trim(), &Wanted::new(query));
        let live = join_all(kinds.iter().map(|kind| self.search_type(kind, query, wanted, limits))).await;
        let mut seen = HashSet::new();
        let mut twins = Twins::default();
        let mut results: Vec<(f64, Value)> = Vec::new();
        for media in own {
            let score = match_score(text, &media);
            if score > 0.0 && seen.insert(key(media_type(&media), media["contentId"].as_str().unwrap_or_default())) {
                // The owner moves the logs of an own title when a source has the work, so the search shows both.
                if !is_own(media["contentId"].as_str().unwrap_or_default()) {
                    twins.add(&media);
                }
                results.push((score + OWN_BONUS, media));
            }
        }
        let catalogue = self.catalogue.snapshot();
        // The catalogue has popular Japanese titles.
        let has_japanese = wanted.iter().any(|code| code == languages::JAPANESE);
        let popular: Vec<&Value> = catalogue
            .with_adult(kinds)
            .filter(|entry| limits.only_adult || !entry.is_adult_extra())
            .map(|entry| &entry.media)
            .filter(|media| has_japanese && match_score(text, media) > 0.0)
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
            results.push((match_score(text, media).max(LIVE_SCORE), media.clone()));
        }
        results.sort_by(|(a, _), (b, _)| b.total_cmp(a));
        let live_vns = live.iter().flat_map(|found| found.media.iter()).filter(|media| media_type(media) == "vn");
        let vns = live_vns.filter_map(|media| media["contentId"].as_str().map(String::from)).collect();
        let mut failed: Vec<&str> = live.iter().flat_map(|found| found.failed.iter().copied()).collect();
        failed.sort_unstable();
        failed.dedup();
        Results { titles: results, vns, incomplete: !failed.is_empty(), failed }
    }

    async fn fetch(&self, kind: &str, id: &str) -> Result<Option<Value>> {
        let sources = &self.sources;
        if jiten::deck_id(id).is_some() {
            return sources.jiten_title(kind, id).await;
        }
        match kind {
            _ if is_own(id) => Ok(None),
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

    /// Asks the source of a title again, also when an answer is in memory. An error stays an error, because
    /// the catalogue can be older than the saved title.
    pub async fn read_again(&self, kind: &str, id: &str) -> Result<Option<Value>> {
        // Without its key, IGDB gives nothing, which looks like a title that it does not have.
        if id.starts_with("igdb-") && self.sources.config.igdb_keys.is_none() {
            return Err(ApiError::new("media.igdbKey", 502, "IGDB needs a key"));
        }
        let mut media = self.fetch(kind, id).await?;
        if let Some(media) = media.as_mut().filter(|_| kind == "vn") {
            // The other request for a VN has no tags. Without an answer, the saved genres stay.
            if let Some(entry) = self.sources.vn_entries(&[id]).await.ok().and_then(|mut found| found.pop()) {
                media["genres"] = entry.media["genres"].clone();
            }
        }
        if let Some(media) = &media {
            self.titles.set(key(kind, id), media.clone(), KEEP);
            self.updates.set(key(kind, id), media.clone(), KEEP);
        }
        Ok(media)
    }

    /// The last answer of `read_again`, so the owner saves exactly what the page showed.
    pub fn update_of(&self, kind: &str, id: &str) -> Option<Value> {
        self.updates.get(&key(kind, id))
    }

    /// Reads the details of Jiten again. Gives the old and the new number of characters, or `None` when
    /// they are equal or Jiten did not answer.
    pub async fn characters_again(&self, kind: &str, id: &str, media: &Value) -> Option<(Option<i64>, Option<i64>)> {
        let count = |detail: &Value| detail["mainDeck"]["characterCount"].as_i64().filter(|count| *count > 0);
        let key = format!("{kind}:{id}:{}", media["jitenDeckId"]);
        let old = self.details.get(&key)?;
        let new = self.sources.jiten_detail(kind, id, media).await.ok()?.map(Arc::new);
        self.details.set(key, new.clone(), if new.is_some() { KEEP_DETAILS } else { KEEP });
        let counts = (old.as_deref().and_then(count), new.as_deref().and_then(count));
        (counts.0 != counts.1).then_some(counts)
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

    fn jiten_key(kind: &str, id: &str, media: &Value) -> String {
        format!("{kind}:{id}:{}", media["jitenDeckId"])
    }

    /// The Jiten details of an answer from before. `None` means that the app must ask.
    pub fn known_jiten(&self, kind: &str, id: &str, media: &Value) -> Option<Option<Arc<Value>>> {
        if is_own(id) { Some(None) } else { self.details.get(&Self::jiten_key(kind, id, media)) }
    }

    /// The Jiten details of a title. A failure only hides them.
    pub async fn jiten(&self, kind: &str, id: &str, media: &Value) -> Option<Arc<Value>> {
        self.jiten_answer(kind, id, media).await.unwrap_or_default()
    }

    /// The same details, or an error when Jiten did not answer.
    pub async fn jiten_answer(&self, kind: &str, id: &str, media: &Value) -> Result<Option<Arc<Value>>> {
        if is_own(id) {
            return Ok(None);
        }
        let no_answer = || ApiError::new("media.sourceUnavailable", 502, "Jiten did not answer");
        let key = Self::jiten_key(kind, id, media);
        if let Some(detail) = self.details.get(&key) {
            return if detail.is_none() && self.unanswered.get(&key).is_some() { Err(no_answer()) } else { Ok(detail) };
        }
        let (detail, keep) = match self.sources.jiten_detail(kind, id, media).await {
            Ok(Some(detail)) => (Some(Arc::new(detail)), KEEP_DETAILS),
            Ok(None) => (None, KEEP),
            Err(error) => {
                crate::problems::report(format!("Jiten failed: {error}"));
                self.unanswered.set(key.clone(), (), RETRY);
                self.details.set(key, None, RETRY);
                return Err(no_answer());
            }
        };
        self.details.set(key, detail.clone(), keep);
        Ok(detail)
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

    /// The relations and recommendations of a title. Only AniList and VNDB have them.
    pub async fn related(&self, kind: &str, id: &str) -> Result<Related> {
        let key = key(kind, id);
        if let Some(related) = self.related.get(&key) {
            return Ok(related);
        }
        let related = match kind {
            "vn" if vndb::is_vn_id(id) => self.sources.vndb_related(id).await?,
            "anime" | "movie" | "manga" | "light-novel" => match id.parse() {
                Ok(id) => self.sources.anilist_related(id).await?,
                Err(_) => return Ok(Related::default()),
            },
            _ => return Ok(Related::default()),
        };
        self.related.set(key, related.clone(), KEEP_DETAILS);
        Ok(related)
    }

    /// One page of the titles of a maker. `None` means that no source knows the ID. Only books need the languages.
    pub async fn works(&self, id: &str, page: usize, languages: &[String]) -> Result<Option<Arc<Works>>> {
        let Some(maker) = makers::Id::parse(id) else { return Ok(None) };
        let key = format!("{id}:{page}:{}", if matches!(maker, makers::Id::Author(_)) { languages.join(",") } else { String::new() });
        if let Some(works) = self.works.get(&key) {
            return Ok(Some(works));
        }
        let found = match maker {
            makers::Id::AnilistStaff(id) => self.sources.anilist_staff_works(id, page).await?,
            makers::Id::AnilistStudio(id) => self.sources.anilist_studio_works(id, page).await?,
            makers::Id::Vndb(id) => self.sources.vndb_works(id, page).await?,
            makers::Id::Author(name) => Some(self.books_of(name, languages).await?),
        };
        let works = found.map(Arc::new);
        if let Some(works) = &works {
            self.works.set(key, works.clone(), KEEP_DETAILS);
        }
        Ok(works)
    }

    /// The books of an author. As in a search, the second source helps when the first one fails or has no book.
    async fn books_of(&self, author: &str, languages: &[String]) -> Result<Works> {
        let asked = [format!("inauthor:\"{}\"", author.replace('"', " "))];
        let google = self.google_books(&asked, languages);
        let open_library = self.sources.open_library_author(author, languages);
        let books = if self.sources.has_google_books_key() {
            match google.await {
                Ok(books) if !books.is_empty() => Ok(books),
                first => open_library.await.or(first),
            }
        } else {
            match open_library.await {
                Ok(books) if !books.is_empty() => Ok(books),
                first => google.await.or(first),
            }
        }?;
        let title = |book: &Value| {
            self.remember(book);
            let mut item = card(book);
            item["year"] = json!(release_year(book));
            item["roles"] = json!([]);
            item
        };
        Ok(Works { name: author.into(), titles: books.iter().map(title).collect(), ..Works::default() })
    }

    /// Reads titles with their relations for the page of a series, and adds them to `nodes`. Says if a source
    /// did not answer.
    pub async fn series_titles(&self, places: &BTreeSet<String>, nodes: &mut Nodes) -> bool {
        let mut asked: [Vec<&str>; 2] = Default::default();
        for place in places {
            if let Some(node) = self.nodes.get(place) {
                nodes.insert(place.clone(), node);
            } else if vndb::is_vn_id(place) {
                asked[0].push(place);
            } else if place.parse::<u32>().is_ok() {
                asked[1].push(place);
            } else {
                nodes.insert(place.clone(), None);
            }
        }
        let [vns, others] = asked;
        let mut has_failed = false;
        for (is_vn, ids) in vns.chunks(vndb::PAGE_SIZE).map(|ids| (true, ids)).chain(others.chunks(anilist::PAGE_SIZE).map(|ids| (false, ids))) {
            let answer = if is_vn { self.sources.vn_series(ids).await } else { self.sources.anilist_series(ids).await };
            let mut found: HashMap<String, Node> = match answer {
                Ok(found) => found.into_iter().collect(),
                Err(error) => {
                    crate::problems::report(format!("Could not read the titles of a series: {error}"));
                    has_failed = true;
                    continue;
                }
            };
            for id in ids {
                let node = found.remove(*id).map(Arc::new);
                self.nodes.set(id.to_string(), node.clone(), KEEP_DETAILS);
                nodes.insert(id.to_string(), node);
            }
        }
        has_failed
    }

    /// The makers of a VN, or the voice actors of an anime. This function does not store them.
    pub async fn with_voices(&self, kind: &str, id: &str) -> Result<Arc<Vec<Value>>> {
        let number = id.parse().ok().filter(|_| makers::has_cast(kind, id));
        if number.is_none() && !(kind == "vn" && vndb::is_vn_id(id)) {
            return Ok(Arc::default());
        }
        if let Some(makers) = self.makers.get(id) {
            return Ok(makers);
        }
        match number {
            Some(number) => Ok(self.anilist_cast(number).await?.1),
            None => self.vn_makers(id).await,
        }
    }

    async fn vn_makers(&self, vn_id: &str) -> Result<Arc<Vec<Value>>> {
        let found = self.sources.vn_makers(&[vn_id]).await?.pop();
        let makers = Arc::new(found.map(|(_, makers)| makers).unwrap_or_default());
        self.makers.set(vn_id.to_string(), makers.clone(), KEEP_DETAILS);
        Ok(makers)
    }

    /// The characters of a title. Only VNDB and AniList have them.
    pub async fn characters_of(&self, kind: &str, id: &str) -> Result<Arc<Vec<Value>>> {
        if kind == "vn" {
            return self.characters(id).await;
        }
        let number = id.parse().ok().filter(|_| ["anime", "movie", "manga", "light-novel"].contains(&kind));
        let Some(number) = number else { return Ok(Arc::default()) };
        // AniList has one series of IDs for all its types, and an ID of VNDB starts with a letter.
        if let Some(characters) = self.characters.get(id) {
            return Ok(characters);
        }
        Ok(self.anilist_cast(number).await?.0)
    }

    /// The characters and the voice actors of a title of AniList. One request gives both.
    async fn anilist_cast(&self, id: u32) -> Result<(Arc<Vec<Value>>, Arc<Vec<Value>>)> {
        let (characters, voices) = self.sources.anilist_cast(id).await?;
        let (characters, voices) = (Arc::new(characters), Arc::new(voices));
        self.characters.set(id.to_string(), characters.clone(), KEEP_DETAILS);
        self.makers.set(id.to_string(), voices.clone(), KEEP_DETAILS);
        Ok((characters, voices))
    }

    pub async fn characters(&self, vn_id: &str) -> Result<Arc<Vec<Value>>> {
        if is_own(vn_id) {
            return Ok(Arc::default());
        }
        if let Some(characters) = self.characters.get(vn_id) {
            return Ok(characters);
        }
        let characters = Arc::new(self.sources.vndb_characters(vn_id).await?);
        self.characters.set(vn_id.to_string(), characters.clone(), KEEP_DETAILS);
        Ok(characters)
    }
}
