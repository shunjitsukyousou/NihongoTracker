//! The search of Browse for anime. AniList checks most filters. The server checks all of them again, because
//! AniList has no filter for a studio, and its filters for a list do not say if each value must match.
use serde_json::{json, Map, Value};

use super::anilist::{linked, studio_id, CARD, PAGE_SIZE};
use super::{items, text, Failure, Sources};
use crate::languages;
use crate::library::match_score;
use crate::media::card;
use crate::title_match;

/// `Hentai` is a genre too, and only a search for adult titles finds it.
pub const GENRES: [&str; 18] = [
    "Action", "Comedy", "Drama", "Romance", "Fantasy", "Slice of Life", "Adventure", "Supernatural", "Sci-Fi", "Mystery",
    "Psychological", "Horror", "Sports", "Music", "Ecchi", "Mecha", "Thriller", "Mahou Shoujo",
];
/// The names in a request of the page, with the formats of AniList. Movies are a type of their own.
pub const FORMATS: [(&str, &[&str]); 4] =
    [("tv", &["TV", "TV_SHORT"]), ("ova", &["OVA"]), ("ona", &["ONA"]), ("special", &["SPECIAL"])];
/// The names of the lengths, with the lowest and the highest number of episodes.
pub const EPISODES: [(&str, i64, i64); 3] = [("short", 1, 13), ("middle", 14, 26), ("long", 27, i64::MAX)];
pub const SEASONS: [&str; 4] = ["winter", "spring", "summer", "fall"];
/// The second list has the newer names, which AniList gives for a title but not in its old filter.
pub const SOURCES: [(&str, &str, &[&str]); 6] = [
    ("manga", "MANGA", &["MANGA"]),
    ("light-novel", "LIGHT_NOVEL", &["LIGHT_NOVEL", "WEB_NOVEL"]),
    ("novel", "NOVEL", &["NOVEL"]),
    ("vn", "VISUAL_NOVEL", &["VISUAL_NOVEL"]),
    ("game", "VIDEO_GAME", &["VIDEO_GAME", "GAME"]),
    ("original", "ORIGINAL", &["ORIGINAL"]),
];
/// AniList does not count a tag below this rank by default.
const MIN_RANK: i64 = 18;
/// Titles with few users can have a very high score.
const MIN_USERS: i64 = 500;
/// The works of a studio come in small pages, so one request asks for more than one.
const STUDIO_PAGES: usize = 2;
const STUDIO_PAGE_SIZE: usize = 25;
const FIELDS: &str = "...card episodes averageScore popularity season source(version: 3) startDate { year } genres
  tags { name rank isMediaSpoiler isGeneralSpoiler } studios(isMain: true) { nodes { id } }";

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Order {
    Relevance,
    Popular,
    Rated,
    Newest,
    Trending,
}

impl Order {
    fn code(self) -> &'static str {
        match self {
            Self::Relevance => "SEARCH_MATCH",
            Self::Popular => "POPULARITY_DESC",
            Self::Rated => "SCORE_DESC",
            Self::Newest => "START_DATE_DESC",
            Self::Trending => "TRENDING_DESC",
        }
    }
}

#[derive(Clone, Default, Debug)]
pub struct Wanted {
    /// A title must match one of these. Empty means no search. Chinese has a text for each kind of characters.
    pub texts: Vec<String>,
    /// Genres and tags. Each one must match, or must not match when the flag is false.
    pub tags: Vec<(String, bool)>,
    /// The IDs of main studios, with the same rule.
    pub studios: Vec<(u32, bool)>,
    /// Names of `FORMATS`, `EPISODES`, and `SOURCES`. One of each list is enough.
    pub formats: Vec<&'static str>,
    pub episodes: Vec<&'static str>,
    pub sources: Vec<&'static str>,
    pub season: Option<&'static str>,
    pub from_year: Option<i64>,
    pub to_year: Option<i64>,
    pub is_adult: bool,
    pub languages: Vec<String>,
}

pub fn is_genre(name: &str) -> bool {
    GENRES.contains(&name) || name == "Hentai"
}

/// The arguments of a query with their types and values. A missing argument must not be in the query, because
/// AniList can read null as a value.
#[derive(Default)]
struct Arguments {
    types: Vec<String>,
    uses: Vec<String>,
    values: Map<String, Value>,
}

impl Arguments {
    fn add(&mut self, name: &str, kind: &str, value: Value) {
        self.types.push(format!("${name}: {kind}"));
        self.uses.push(format!("{name}: ${name}"));
        self.values.insert(name.into(), value);
    }

    fn add_list(&mut self, name: &str, kind: &str, values: Vec<&str>) {
        if !values.is_empty() {
            self.add(name, kind, json!(values));
        }
    }
}

impl Wanted {
    fn formats(&self) -> Vec<&'static str> {
        let chosen = FORMATS.iter().filter(|(name, _)| self.formats.is_empty() || self.formats.contains(name));
        chosen.flat_map(|(_, formats)| formats.iter().copied()).collect()
    }

    fn lengths(&self) -> impl Iterator<Item = (i64, i64)> + '_ {
        EPISODES.iter().filter(|(name, ..)| self.episodes.contains(name)).map(|(_, low, high)| (*low, *high))
    }

    fn named(&self, is_genres: bool, is_wanted: bool) -> Vec<&str> {
        let chosen = self.tags.iter().filter(|(name, flag)| *flag == is_wanted && is_genre(name) == is_genres);
        chosen.map(|(name, _)| name.as_str()).collect()
    }

    /// The studios that a title must have. AniList can list the titles of one of them.
    fn studio(&self) -> Option<u32> {
        self.studios.iter().find(|(_, is_wanted)| *is_wanted).map(|(id, _)| *id)
    }

    pub fn has_studio(&self) -> bool {
        self.studio().is_some()
    }

    fn arguments(&self, order: Order, ids: Option<&[&str]>) -> Arguments {
        let mut all = Arguments::default();
        all.add("type", "MediaType", json!("ANIME"));
        all.add("format_in", "[MediaFormat]", json!(self.formats()));
        all.add("isAdult", "Boolean", json!(self.is_adult));
        if let [language] = self.languages.as_slice() {
            if let Some(country) = [("ja", "JP"), ("zh", "CN")].iter().find(|(code, _)| code == language) {
                all.add("countryOfOrigin", "CountryCode", json!(country.1));
            }
        }
        all.add_list("genre_in", "[String]", self.named(true, true));
        all.add_list("genre_not_in", "[String]", self.named(true, false));
        all.add_list("tag_in", "[String]", self.named(false, true));
        all.add_list("tag_not_in", "[String]", self.named(false, false));
        if self.tags.iter().any(|(name, _)| !is_genre(name)) {
            all.add("minimumTagRank", "Int", json!(MIN_RANK));
        }
        let sources = SOURCES.iter().filter(|(name, ..)| self.sources.contains(name)).map(|(_, code, _)| *code);
        all.add_list("source_in", "[MediaSource]", sources.collect());
        if let Some(season) = self.season {
            all.add("season", "MediaSeason", json!(season.to_uppercase()));
        }
        // A date is a number such as 20100407, with zeros for the parts that AniList does not know.
        if let Some(year) = self.from_year {
            all.add("startDate_greater", "FuzzyDateInt", json!(year * 10_000 - 1));
        }
        let today = chrono::Utc::now().format("%Y%m%d").to_string().parse::<i64>().unwrap_or(i64::MAX);
        let last = self.to_year.map(|year| (year + 1) * 10_000);
        let last = if order == Order::Newest { Some(last.unwrap_or(i64::MAX).min(today + 1)) } else { last };
        if let Some(last) = last {
            all.add("startDate_lesser", "FuzzyDateInt", json!(last));
        }
        if let Some(low) = self.lengths().map(|(low, _)| low).min() {
            all.add("episodes_greater", "Int", json!(low - 1));
        }
        if let Some(high) = self.lengths().map(|(_, high)| high).max().filter(|high| *high < i64::MAX) {
            all.add("episodes_lesser", "Int", json!(high + 1));
        }
        if order == Order::Rated {
            all.add("popularity_greater", "Int", json!(MIN_USERS));
        }
        if let Some(ids) = ids {
            all.add("id_in", "[Int]", json!(ids.iter().filter_map(|id| id.parse().ok()).collect::<Vec<u32>>()));
        }
        all
    }

    /// Checks a title of AniList. `with_text` is for the titles of a studio, because AniList did not compare
    /// them with the text.
    fn fits(&self, media: &Value, with_text: bool) -> bool {
        let number = |value: &Value| value.as_i64();
        let has_tag = |name: &str, is_wanted: bool| {
            if is_genre(name) {
                return items(&media["genres"]).any(|genre| genre == name);
            }
            items(&media["tags"]).any(|tag| {
                let is_spoiler = tag["isMediaSpoiler"] == true || tag["isGeneralSpoiler"] == true;
                tag["name"] == name && number(&tag["rank"]).unwrap_or(0) >= MIN_RANK && !(is_wanted && is_spoiler)
            })
        };
        let has_studio = |id: u32| items(&media["studios"]["nodes"]).any(|studio| studio["id"] == id);
        let year = number(&media["startDate"]["year"]);
        let episodes = number(&media["episodes"]);
        let source = media["source"].as_str().unwrap_or_default();
        let title = linked(media);
        let language = text(&title, "originalLanguage").and_then(languages::parse);
        let is_named = || self.texts.iter().any(|text| match_score(&title_match::Wanted::new(text), &title) > 0.0);
        media["format"].as_str().is_some_and(|format| self.formats().contains(&format))
            && (media["isAdult"] == true) == self.is_adult
            && language.is_some_and(|language| self.languages.contains(&language))
            && self.tags.iter().all(|(name, is_wanted)| has_tag(name, *is_wanted) == *is_wanted)
            && self.studios.iter().all(|(id, is_wanted)| has_studio(*id) == *is_wanted)
            && (self.episodes.is_empty()
                || self.lengths().any(|(low, high)| episodes.is_some_and(|count| (low..=high).contains(&count))))
            && (self.sources.is_empty()
                || SOURCES.iter().any(|(name, _, codes)| self.sources.contains(name) && codes.contains(&source)))
            && self.season.is_none_or(|season| media["season"].as_str().is_some_and(|known| known.eq_ignore_ascii_case(season)))
            && self.from_year.is_none_or(|from| year.is_some_and(|year| year >= from))
            && self.to_year.is_none_or(|to| year.is_some_and(|year| year <= to))
            && (!with_text || self.texts.is_empty() || is_named())
    }
}

/// An anime as the cards of Browse show it. The server adds the difficulty.
fn item(media: &Value) -> Value {
    let mut item = card(&linked(media));
    item["year"] = media["startDate"]["year"].clone();
    // AniList uses 0 for a title without a score.
    item["rating"] = json!(media["averageScore"].as_f64().filter(|score| *score > 0.0));
    item["episodes"] = media["episodes"].clone();
    item["genres"] = items(&media["genres"]).take(3).cloned().collect();
    item
}

impl Sources {
    /// One page of anime, and whether more pages follow. With `ids`, only these titles count, and they have one
    /// page. AniList allows few requests in a minute, so a page is always one request.
    pub async fn find_anime(
        &self,
        wanted: &Wanted,
        order: Order,
        page: usize,
        ids: Option<&[&str]>,
    ) -> std::result::Result<(Vec<Value>, bool), Failure> {
        if let Some(studio) = wanted.studio() {
            return self.find_anime_of_studio(wanted, studio, order, page).await;
        }
        let mut all = wanted.arguments(order, ids);
        all.types.push("$page: Int".into());
        all.values.insert("page".into(), json!(page));
        let uses = all.uses.join(", ");
        let one = |name: &str, search: &str| {
            format!(
                "{name}: Page(page: $page, perPage: {PAGE_SIZE}) {{ pageInfo {{ hasNextPage }}
  media({uses}{search}, sort: [{}, ID_DESC]) {{ {FIELDS} }} }}",
                order.code()
            )
        };
        let mut parts = Vec::new();
        for (place, text) in wanted.texts.iter().enumerate() {
            all.types.push(format!("$search{place}: String"));
            all.values.insert(format!("search{place}"), json!(text));
            parts.push(one(&format!("page{place}"), &format!(", search: $search{place}")));
        }
        if parts.is_empty() {
            parts.push(one("page0", ""));
        }
        let query = format!("query ({}) {{ {} }}{CARD}", all.types.join(", "), parts.join(" "));
        let data = self.graphql(&query, Value::Object(all.values)).await?;
        let pages: Vec<&Value> = (0..parts.len()).map(|place| &data[format!("page{place}")]).collect();
        let found = pages.iter().flat_map(|page| items(&page["media"])).filter(|media| wanted.fits(media, false));
        Ok((different(found), pages.iter().any(|page| page["pageInfo"]["hasNextPage"] == true)))
    }

    async fn find_anime_of_studio(
        &self,
        wanted: &Wanted,
        studio: u32,
        order: Order,
        page: usize,
    ) -> std::result::Result<(Vec<Value>, bool), Failure> {
        // The list of a studio has no text, so it has no relevance.
        let sort = if order == Order::Relevance { Order::Popular } else { order }.code();
        let first = (page - 1) * STUDIO_PAGES + 1;
        let pages: Vec<String> = (first..first + STUDIO_PAGES)
            .map(|page| {
                format!(
                    "page{page}: media(isMain: true, sort: [{sort}, ID_DESC], page: {page}, perPage: {STUDIO_PAGE_SIZE}) {{
  pageInfo {{ hasNextPage }} nodes {{ {FIELDS} }} }}"
                )
            })
            .collect();
        let query = format!("query ($id: Int) {{ Studio(id: $id) {{ {} }} }}{CARD}", pages.join(" "));
        let data = match self.graphql(&query, json!({ "id": studio })).await {
            Err(failure) if failure.is(reqwest::StatusCode::NOT_FOUND) => return Ok((Vec::new(), false)),
            answer => answer?,
        };
        let pages: Vec<&Value> = (first..first + STUDIO_PAGES).map(|page| &data["Studio"][format!("page{page}")]).collect();
        let found = pages.iter().flat_map(|page| items(&page["nodes"])).filter(|media| wanted.fits(media, true));
        let has_more = pages.last().is_some_and(|page| page["pageInfo"]["hasNextPage"] == true);
        Ok((different(found), has_more))
    }

    /// All tags of AniList by name, and whether each one is for adults.
    pub async fn anilist_tags(&self) -> std::result::Result<Vec<(String, bool)>, Failure> {
        let data = self.graphql("query { MediaTagCollection { name isAdult } }", json!({})).await?;
        let tags = items(&data["MediaTagCollection"]);
        Ok(tags.filter_map(|tag| Some((tag["name"].as_str()?.to_string(), tag["isAdult"] == true))).collect())
    }

    pub async fn anilist_studios(&self, query: &str) -> std::result::Result<Vec<Value>, Failure> {
        let search = "query ($search: String) { Page(perPage: 20) { studios(search: $search, sort: SEARCH_MATCH) { id name isAnimationStudio } } }";
        let data = self.graphql(search, json!({ "search": query })).await?;
        let studios = items(&data["Page"]["studios"]).filter(|studio| studio["isAnimationStudio"] == true);
        Ok(studios.map(|studio| json!({ "id": studio_id(studio), "name": studio["name"], "group": null })).collect())
    }
}

/// The cards of titles, each one once.
fn different<'a>(found: impl Iterator<Item = &'a Value>) -> Vec<Value> {
    let mut cards: Vec<Value> = Vec::new();
    for media in found {
        let card = item(media);
        if !cards.iter().any(|known| known["contentId"] == card["contentId"]) {
            cards.push(card);
        }
    }
    cards
}
