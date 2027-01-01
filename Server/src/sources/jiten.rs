//! Jiten gives the difficulty of titles, and it knows books, TV shows, games, and live-action
//! movies that no other free source has. Its data has the license CC BY-SA 4.0.
use std::collections::HashMap;
use std::time::Duration;

use futures_util::future::try_join_all;
use reqwest::StatusCode;
use serde::Deserialize;
use serde_json::{json, Value};

use super::vndb::is_vn_id;
use super::{description, items, request, request_text, text, title, year, Failure, Sources};
use crate::catalogue::{Entry, Source};
use crate::error::Result;
use crate::known_words::has_kanji;
use crate::languages;

const ID_PREFIX: &str = "jiten-";
/// The Jiten numbers of the types. Novels, non-fiction, and web novels are books here.
pub const TYPES: [(&str, &[i64]); 4] = [("book", &[4, 5, 8]), ("tv show", &[2]), ("game", &[6]), ("movie", &[3])];
const LINK_ANILIST: i64 = 4;
const LINK_GOOGLE_BOOKS: i64 = 6;
const GENRE_ADULT_ONLY: i64 = 18;
const GENRES: [&str; 17] = [
    "Action", "Adventure", "Comedy", "Drama", "Ecchi", "Fantasy", "Horror", "Mecha", "Music", "Mystery",
    "Psychological", "Romance", "Sci-Fi", "Slice of Life", "Sports", "Supernatural", "Thriller",
];

const PAGE_SIZE: usize = 50;
/// The complete list of a type has some megabytes.
const LIST_TIMEOUT: Duration = Duration::from_secs(120);
const ALL_TYPES: std::ops::RangeInclusive<i64> = 1..=10;

/// The fields of the complete lists that the app needs.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Deck {
    difficulty_raw: Option<f64>,
    links: Option<Vec<Link>>,
    is_trending: Option<bool>,
    popularity_rank: Option<i64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Link {
    link_type: i64,
    url: Option<String>,
}

/// The types whose complete list of difficulties the catalogue keeps.
pub const LISTED: [&str; 4] = ["vn", "anime", "manga", "light-novel"];
/// The Jiten numbers of novels and web novels, which AniList has as light novels.
const NOVELS: [i64; 2] = [4, 8];

/// The difficulty and the place in the trending list of titles, by their ID on another service. The second part
/// has the types of the IDs of AniList, because AniList has one kind of ID for all types.
#[derive(Default)]
pub struct Index(HashMap<(i64, String), (f64, Option<i64>)>, HashMap<String, &'static str>);

impl Index {
    /// Adds the list of a type with its Jiten number.
    pub fn add(&mut self, number: i64, decks: Vec<Deck>) {
        for deck in decks {
            let Some(difficulty) = deck.difficulty_raw.filter(|difficulty| *difficulty >= 0.0) else { continue };
            let place = (deck.is_trending == Some(true)).then(|| deck.popularity_rank.unwrap_or(i64::MAX));
            for link in deck.links.unwrap_or_default() {
                let url = link.url.unwrap_or_default();
                let path = url.split(['?', '#']).next().unwrap_or_default().trim_end_matches('/');
                let Some(id) = path.rsplit('/').next().filter(|id| !id.is_empty()) else { continue };
                if link.link_type == LINK_ANILIST {
                    let is_anime = path.contains("/anime/");
                    let kind = if is_anime { "anime" } else if NOVELS.contains(&number) { "light-novel" } else { "manga" };
                    self.1.insert(id.to_string(), kind);
                }
                let known = self.0.entry((link.link_type, id.to_string())).or_insert((difficulty, None));
                known.1 = place.or(known.1);
            }
        }
    }

    /// The difficulty and the trending place of all titles of a type of `LISTED`, by their ID on its source.
    pub fn all(&self, kind: &str) -> HashMap<String, (f64, Option<i64>)> {
        let is_kind = |id: &String| if kind == "vn" { is_vn_id(id) } else { self.1.get(id) == Some(&kind) };
        let titles = self.0.iter().filter(|((link, id), _)| Some(*link) == link_type(kind) && is_kind(id));
        titles.map(|((_, id), known)| (id.clone(), *known)).collect()
    }

    fn get(&self, kind: &str, id: &str) -> Option<&(f64, Option<i64>)> {
        self.0.get(&(link_type(kind)?, id.to_string()))
    }

    pub fn difficulty(&self, kind: &str, id: &str) -> Option<f64> {
        self.get(kind, id).map(|(difficulty, _)| *difficulty)
    }

    pub fn trending(&self, kind: &str, id: &str) -> Option<i64> {
        self.get(kind, id)?.1
    }
}

pub fn deck_id(content_id: &str) -> Option<u64> {
    content_id.strip_prefix(ID_PREFIX)?.parse().ok()
}

fn numbers(kind: &str) -> &'static [i64] {
    TYPES.iter().find(|(name, _)| *name == kind).map_or(&[], |(_, numbers)| numbers)
}

/// The number of the other service in the links of Jiten.
fn link_type(kind: &str) -> Option<i64> {
    match kind {
        "vn" => Some(2),
        "anime" | "manga" | "light-novel" | "movie" => Some(LINK_ANILIST),
        "book" => Some(LINK_GOOGLE_BOOKS),
        _ => None,
    }
}

pub fn type_of(deck: &Value) -> Option<&'static str> {
    // AniList has this title as a light novel, an anime, or an anime movie.
    if items(&deck["links"]).any(|link| link["linkType"] == LINK_ANILIST) {
        return None;
    }
    let number = deck["mediaType"].as_i64()?;
    TYPES.iter().find(|(_, numbers)| numbers.contains(&number)).map(|(name, _)| *name)
}

/// Books keep their Google Books ID, so a search finds the same title.
fn content_id(deck: &Value, kind: &str) -> String {
    let is_volume = |id: &&str| id.len() == 12 && id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-');
    let volume = |link: &Value| {
        let url = link["url"].as_str()?;
        let (path, query) = url.split_once('?').unwrap_or((url, ""));
        let query = query.split('#').next().unwrap_or_default();
        let from_query = query.split('&').find_map(|part| part.strip_prefix("id="));
        let from_path = path.split('#').next().unwrap_or_default().trim_end_matches('/').rsplit('/').next();
        from_query.or(from_path).filter(is_volume).map(|id| format!("gbooks-{id}"))
    };
    let mut links = items(&deck["links"]).filter(|link| kind == "book" && link["linkType"] == LINK_GOOGLE_BOOKS);
    links.find_map(volume).unwrap_or_else(|| format!("{ID_PREFIX}{}", deck["deckId"]))
}

fn minutes(seconds: &Value) -> Option<i64> {
    seconds.as_f64().filter(|seconds| *seconds > 0.0).map(|seconds| (seconds / 60.0).round() as i64)
}

/// The difficulty from 0 to 5, with the votes of the users. Jiten uses -1 for an unknown one.
pub fn difficulty(deck: &Value) -> Option<f64> {
    deck["difficultyRaw"].as_f64().filter(|difficulty| *difficulty >= 0.0)
}

pub fn convert(deck: &Value, kind: &str) -> Value {
    let released = text(deck, "releaseDate");
    // Jiten uses the year 1 for an unknown date.
    let release_year = year(released).filter(|year| *year > 1000);
    let genre = |genre: &Value| GENRES.get(usize::try_from(genre.as_i64()? - 1).ok()?).copied();
    let mut result = json!({
        "contentId": content_id(deck, kind),
        "type": kind,
        "title": {
            "contentTitleNative": deck["originalTitle"],
            "contentTitleRomaji": text(deck, "romajiTitle"),
            "contentTitleEnglish": text(deck, "englishTitle"),
        },
        "contentImage": text(deck, "coverName").filter(|url| url.starts_with("https://")),
        "description": description(text(deck, "description"), "eng"),
        "genres": items(&deck["genres"]).filter_map(genre).collect::<Vec<_>>(),
        "synonyms": items(&deck["aliases"]).collect::<Vec<_>>(),
        "isAdult": items(&deck["genres"]).any(|genre| *genre == GENRE_ADULT_ONLY),
        "releaseYear": release_year,
        "jitenDeckId": deck["deckId"],
        "jitenDifficulty": difficulty(deck),
        "originalLanguage": languages::JAPANESE,
    });
    match kind {
        "book" if release_year.is_some() => {
            result["publishedDate"] = json!(released.map(|date| date.get(..10).unwrap_or(date)));
        }
        "tv show" => {
            result["episodes"] = json!(deck["childrenDeckCount"].as_i64().filter(|count| *count > 0));
            result["episodeDuration"] = json!(minutes(&deck["medianChildRuntimeSeconds"]));
        }
        "movie" => result["runtime"] = json!(minutes(&deck["runtimeSeconds"])),
        _ => {}
    }
    title(result)
}

/// Removes spaces and punctuation, because Jiten and Google Books write titles differently.
pub fn compact(text: &str) -> String {
    const MARKS: &str = "!！?？。、,.:：;；「」『』（）()【】[]〈〉《》~〜・_-—–";
    text.to_lowercase().chars().filter(|letter| !letter.is_whitespace() && !MARKS.contains(*letter)).collect()
}

fn read_words(text: &str) -> Result<Vec<(String, u64)>> {
    let failed = || Failure::Other("Jiten gave an unknown word list".into());
    let mut rows = csv::Reader::from_reader(text.as_bytes());
    let names = rows.headers().map_err(|_| failed())?.clone();
    let column = |wanted: &[&str]| names.iter().position(|name| wanted.contains(&name.trim_start_matches('\u{feff}')));
    let word = column(&["Word"]).ok_or_else(failed)?;
    // Jiten writes the name of this column with one R.
    let count = column(&["Occurences", "Occurrences"]).ok_or_else(failed)?;
    let row = |row: csv::StringRecord| Some((row.get(word)?.trim().to_string(), row.get(count)?.parse().ok()?));
    Ok(rows.records().filter_map(|record| row(record.ok()?)).filter(|(word, _)| has_kanji(word)).collect())
}

impl Sources {
    pub async fn search_jiten(&self, kind: &str, query: &str) -> Result<Vec<Value>> {
        let url = format!("{}/media-deck/get-media-decks", self.config.jiten);
        let pages = numbers(kind).iter().map(|number| {
            let url = &url;
            async move {
                let number = number.to_string();
                self.get(url, &[("mediaType", &number), ("titleFilter", query), ("limit", "20")]).await
            }
        });
        let pages = try_join_all(pages).await?;
        let decks = pages.iter().flatten().flat_map(|page| items(&page["data"]));
        Ok(decks.filter(|deck| type_of(deck) == Some(kind)).map(|deck| convert(deck, kind)).collect())
    }

    /// Reads the complete lists of all types. This replaces two requests for each title.
    pub async fn jiten_index(&self) -> std::result::Result<Index, Failure> {
        let mut index = Index::default();
        for number in ALL_TYPES {
            let url = format!("{}/media-deck/get-media-decks-by-type/{number}", self.config.jiten);
            match request(self.http.get(url).timeout(LIST_TIMEOUT)).await {
                Err(failure) if failure.is(StatusCode::NOT_FOUND) => {}
                decks => index.add(number, decks?),
            }
        }
        Ok(index)
    }

    /// One page of the most popular titles of a Jiten type, and whether more pages follow.
    pub async fn popular_decks(
        &self,
        kind: &str,
        number: i64,
        page: usize,
    ) -> std::result::Result<(Vec<Entry>, bool), Failure> {
        let url = format!("{}/media-deck/get-media-decks", self.config.jiten);
        let offset = page * PAGE_SIZE;
        let (number, start, size) = (number.to_string(), offset.to_string(), PAGE_SIZE.to_string());
        let query = [("mediaType", number.as_str()), ("sortBy", "popularity"), ("offset", &start), ("limit", &size)];
        let found: Value = request(self.http.get(url).query(&query)).await?;
        let decks = items(&found["data"]).zip(offset as i64..).filter(|(deck, _)| type_of(deck) == Some(kind));
        let entry = |(deck, place): (&Value, i64)| Entry {
            languages: vec![crate::languages::JAPANESE.into()],
            voiced: None,
            source: Source::Jiten,
            media: convert(deck, kind),
            // Jiten gives the order but no number of votes.
            votes: Some(1_000_000 - place),
            rating: deck["externalRating"].as_f64().filter(|rating| *rating > 0.0),
            trending: (deck["isTrending"] == true).then_some(place),
            features: None,
        };
        let total = found["totalItems"].as_u64().unwrap_or(0) as usize;
        Ok((decks.map(entry).collect(), offset + PAGE_SIZE < total))
    }

    /// The details of a deck: `parentDeck`, `mainDeck`, and `subDecks`.
    pub async fn jiten_deck(&self, id: u64) -> Result<Option<Value>> {
        let url = format!("{}/media-deck/{id}/detail", self.config.jiten);
        let detail = self.get(&url, &[]).await?;
        Ok(detail.map(|mut detail| detail["data"].take()).filter(|data| data["mainDeck"]["deckId"] == id))
    }

    /// The words with kanji of a deck, with their number in the text. `None` means that Jiten does not have the deck.
    pub async fn jiten_words(&self, id: u64) -> Result<Option<Vec<(String, u64)>>> {
        let url = format!("{}/media-deck/{id}/download", self.config.jiten);
        // The complete list as a CSV file, with the most frequent words first.
        let options = json!({
            "format": 2, "downloadType": 1, "order": 3, "excludeKana": true, "excludeExampleSentences": true,
        });
        let request = self.http.post(url).json(&options).timeout(LIST_TIMEOUT);
        match request_text(request).await {
            Err(failure) if failure.is(StatusCode::NOT_FOUND) => Ok(None),
            answer => read_words(&answer?).map(Some),
        }
    }

    pub async fn jiten_title(&self, kind: &str, content_id: &str) -> Result<Option<Value>> {
        let Some(id) = deck_id(content_id) else { return Ok(None) };
        let detail = self.jiten_deck(id).await?;
        let deck = detail.as_ref().map(|detail| &detail["mainDeck"]);
        let deck = deck.filter(|deck| deck["mediaType"].as_i64().is_some_and(|number| numbers(kind).contains(&number)));
        Ok(deck.map(|deck| {
            let mut media = convert(deck, kind);
            media["contentId"] = json!(content_id);
            media
        }))
    }

    /// Finds a book by its title. Many Jiten books have no link to Google Books. Only an equal
    /// title, or one that contains the other, is safe.
    async fn jiten_book(&self, name: &str) -> Result<Option<u64>> {
        let wanted = compact(name);
        let length = wanted.chars().count();
        if length < 3 {
            return Ok(None);
        }
        let url = format!("{}/media-deck/search-suggestions", self.config.jiten);
        let found = self.get(&url, &[("query", name), ("limit", "8")]).await?.unwrap_or_default();
        let mut books = items(&found["suggestions"])
            .filter(|item| item["mediaType"].as_i64().is_some_and(|number| numbers("book").contains(&number)));
        let book = books.find(|item| {
            let other = compact(item["originalTitle"].as_str().unwrap_or_default());
            let contains = other.contains(&wanted) || wanted.contains(&other);
            other == wanted || contains && length.min(other.chars().count()) >= 4
        });
        Ok(book.and_then(|item| item["deckId"].as_u64()))
    }

    /// Finds the Jiten details of a title.
    pub async fn jiten_detail(&self, kind: &str, content_id: &str, media: &Value) -> Result<Option<Value>> {
        if let Some(id) = media["jitenDeckId"].as_u64().or_else(|| deck_id(content_id)) {
            return self.jiten_deck(id).await;
        }
        let Some(link) = link_type(kind) else { return Ok(None) };
        let external = content_id.strip_prefix("gbooks-").unwrap_or(content_id);
        if !external.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-') {
            return Ok(None);
        }
        let url = format!("{}/media-deck/by-link-id/{link}/{external}", self.config.jiten);
        let mut id = self.get(&url, &[]).await?.and_then(|ids| ids[0].as_u64());
        if id.is_none() && kind == "book" {
            id = self.jiten_book(media["title"]["contentTitleNative"].as_str().unwrap_or_default()).await?;
        }
        match id {
            Some(id) => self.jiten_deck(id).await,
            None => Ok(None),
        }
    }
}
