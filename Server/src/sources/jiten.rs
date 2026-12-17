//! Jiten gives the difficulty of titles, and it knows books, TV shows, games, and live-action
//! movies that no other free source has. Its data has the license CC BY-SA 4.0.
use futures_util::future::try_join_all;
use serde_json::{json, Value};

use super::{description, items, text, title, year, Sources};
use crate::error::Result;

const ID_PREFIX: &str = "jiten-";
/// The Jiten numbers of the types. Novels, non-fiction, and web novels are books here.
const TYPES: [(&str, &[i64]); 4] = [("book", &[4, 5, 8]), ("tv show", &[2]), ("game", &[6]), ("movie", &[3])];
const LINK_ANILIST: i64 = 4;
const LINK_GOOGLE_BOOKS: i64 = 6;
const GENRE_ADULT_ONLY: i64 = 18;
const GENRES: [&str; 17] = [
    "Action", "Adventure", "Comedy", "Drama", "Ecchi", "Fantasy", "Horror", "Mecha", "Music", "Mystery",
    "Psychological", "Romance", "Sci-Fi", "Slice of Life", "Sports", "Supernatural", "Thriller",
];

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
fn compact(text: &str) -> String {
    const MARKS: &str = "!！?？。、,.:：;；「」『』（）()【】[]〈〉《》~〜・_-—–";
    text.to_lowercase().chars().filter(|letter| !letter.is_whitespace() && !MARKS.contains(*letter)).collect()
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

    /// The details of a deck: `parentDeck`, `mainDeck`, and `subDecks`.
    pub async fn jiten_deck(&self, id: u64) -> Result<Option<Value>> {
        let url = format!("{}/media-deck/{id}/detail", self.config.jiten);
        let detail = self.get(&url, &[]).await?;
        Ok(detail.map(|mut detail| detail["data"].take()).filter(|data| data["mainDeck"]["deckId"] == id))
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
