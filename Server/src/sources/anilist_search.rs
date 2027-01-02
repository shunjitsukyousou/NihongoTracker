//! The search of Browse for anime, manga, and light novels. AniList checks most filters. The server checks all of
//! them again, because AniList has no filter for a studio or an author, and its filters for a list do not say if
//! each value must match.
use serde_json::{json, Map, Value};

use super::anilist::{linked, plain_role, staff_id, studio_id, CARD, PAGE_SIZE};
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
/// The names of the numbers of volumes. AniList has the number only for a finished title.
pub const VOLUMES: [(&str, i64, i64); 3] = [("short", 1, 10), ("middle", 11, 30), ("long", 31, i64::MAX)];
/// The second list has the newer names, as in `SOURCES`.
pub const STATUSES: [(&str, &str, &[&str]); 3] = [
    ("finished", "FINISHED", &["FINISHED"]),
    ("ongoing", "RELEASING", &["RELEASING", "HIATUS"]),
    ("cancelled", "CANCELLED", &["CANCELLED"]),
];
/// The roles of the people that a page calls an author.
const AUTHORS: [&str; 5] = ["Story & Art", "Story", "Art", "Original Creator", "Original Story"];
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
/// The works of a maker come in small pages, so one request asks for more than one.
const MAKER_PAGES: usize = 2;
const MAKER_PAGE_SIZE: usize = 25;
const FIELDS: &str = "...card episodes volumes status averageScore popularity season source(version: 3) startDate { year } genres
  tags { name rank isMediaSpoiler isGeneralSpoiler } studios(isMain: true) { nodes { id } }";
/// Most searches need no staff, and its lists are long.
const STAFF: &str = " staff(perPage: 25, sort: [RELEVANCE, ID]) { edges { role node { id } } }";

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

/// A maker that the owner chooses by name.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Maker {
    Studio(u32),
    Author(u32),
}

#[derive(Clone, Default, Debug)]
pub struct Wanted {
    /// `anime`, `manga`, or `light-novel`.
    pub kind: &'static str,
    /// A title must match one of these. Empty means no search. Chinese has a text for each kind of characters.
    pub texts: Vec<String>,
    /// Genres and tags. Each one must match, or must not match when the flag is false.
    pub tags: Vec<(String, bool)>,
    /// Main studios and authors, with the same rule.
    pub makers: Vec<(Maker, bool)>,
    /// Names of `FORMATS`, `EPISODES`, `VOLUMES`, `STATUSES`, and `SOURCES`. One of each list is enough.
    pub formats: Vec<&'static str>,
    pub episodes: Vec<&'static str>,
    pub volumes: Vec<&'static str>,
    pub statuses: Vec<&'static str>,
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

fn ranges<'a>(known: &'a [(&str, i64, i64)], chosen: &'a [&str]) -> impl Iterator<Item = (i64, i64)> + 'a {
    known.iter().filter(|(name, ..)| chosen.contains(name)).map(|(_, low, high)| (*low, *high))
}

/// The names of AniList for the chosen values.
fn codes(known: &[(&str, &'static str, &[&str])], chosen: &[&str]) -> Vec<&'static str> {
    known.iter().filter(|(name, ..)| chosen.contains(name)).map(|(_, code, _)| *code).collect()
}

impl Wanted {
    fn formats(&self) -> Vec<&'static str> {
        match self.kind {
            "manga" => return vec!["MANGA", "ONE_SHOT"],
            "light-novel" => return vec!["NOVEL"],
            _ => {}
        }
        let chosen = FORMATS.iter().filter(|(name, _)| self.formats.is_empty() || self.formats.contains(name));
        chosen.flat_map(|(_, formats)| formats.iter().copied()).collect()
    }

    fn named(&self, is_genres: bool, is_wanted: bool) -> Vec<&str> {
        let chosen = self.tags.iter().filter(|(name, flag)| *flag == is_wanted && is_genre(name) == is_genres);
        chosen.map(|(name, _)| name.as_str()).collect()
    }

    /// A maker that a title must have. AniList can list the titles of one maker.
    fn maker(&self) -> Option<Maker> {
        self.makers.iter().find(|(_, is_wanted)| *is_wanted).map(|(maker, _)| *maker)
    }

    pub fn has_maker(&self) -> bool {
        self.maker().is_some()
    }

    fn fields(&self) -> String {
        let needs_staff = self.makers.iter().any(|(maker, _)| matches!(maker, Maker::Author(_)));
        format!("{FIELDS}{}", if needs_staff { STAFF } else { "" })
    }

    fn arguments(&self, order: Order, ids: Option<&[&str]>) -> Arguments {
        let mut all = Arguments::default();
        all.add("type", "MediaType", json!(if self.kind == "anime" { "ANIME" } else { "MANGA" }));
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
        all.add_list("source_in", "[MediaSource]", codes(&SOURCES, &self.sources));
        all.add_list("status_in", "[MediaStatus]", codes(&STATUSES, &self.statuses));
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
        for (name, known, chosen) in [("episodes", &EPISODES, &self.episodes), ("volumes", &VOLUMES, &self.volumes)] {
            if let Some(low) = ranges(known, chosen).map(|(low, _)| low).min() {
                all.add(&format!("{name}_greater"), "Int", json!(low - 1));
            }
            if let Some(high) = ranges(known, chosen).map(|(_, high)| high).max().filter(|high| *high < i64::MAX) {
                all.add(&format!("{name}_lesser"), "Int", json!(high + 1));
            }
        }
        if order == Order::Rated {
            all.add("popularity_greater", "Int", json!(MIN_USERS));
        }
        if let Some(ids) = ids {
            all.add("id_in", "[Int]", json!(ids.iter().filter_map(|id| id.parse().ok()).collect::<Vec<u32>>()));
        }
        all
    }

    /// Checks a title of AniList. `with_text` is for the titles of a maker, because AniList did not compare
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
        let has_maker = |maker: Maker| match maker {
            Maker::Studio(id) => items(&media["studios"]["nodes"]).any(|studio| studio["id"] == id),
            Maker::Author(id) => items(&media["staff"]["edges"]).any(|edge| {
                let role = plain_role(edge["role"].as_str().unwrap_or_default());
                edge["node"]["id"] == id && AUTHORS.contains(&role.as_str())
            }),
        };
        let has_count = |field: &str, known: &[(&str, i64, i64)], chosen: &[&str]| {
            let count = number(&media[field]);
            chosen.is_empty() || ranges(known, chosen).any(|(low, high)| count.is_some_and(|count| (low..=high).contains(&count)))
        };
        let has_code = |field: &str, known: &[(&str, &str, &[&str])], chosen: &[&str]| {
            let code = media[field].as_str().unwrap_or_default();
            chosen.is_empty() || known.iter().any(|(name, _, codes)| chosen.contains(name) && codes.contains(&code))
        };
        let year = number(&media["startDate"]["year"]);
        let title = linked(media);
        let language = text(&title, "originalLanguage").and_then(languages::parse);
        let is_named = || self.texts.iter().any(|text| match_score(&title_match::Wanted::new(text), &title) > 0.0);
        media["format"].as_str().is_some_and(|format| self.formats().contains(&format))
            && (media["isAdult"] == true) == self.is_adult
            && language.is_some_and(|language| self.languages.contains(&language))
            && self.tags.iter().all(|(name, is_wanted)| has_tag(name, *is_wanted) == *is_wanted)
            && self.makers.iter().all(|(maker, is_wanted)| has_maker(*maker) == *is_wanted)
            && has_count("episodes", &EPISODES, &self.episodes)
            && has_count("volumes", &VOLUMES, &self.volumes)
            && has_code("source", &SOURCES, &self.sources)
            && has_code("status", &STATUSES, &self.statuses)
            && self.season.is_none_or(|season| media["season"].as_str().is_some_and(|known| known.eq_ignore_ascii_case(season)))
            && self.from_year.is_none_or(|from| year.is_some_and(|year| year >= from))
            && self.to_year.is_none_or(|to| year.is_some_and(|year| year <= to))
            && (!with_text || self.texts.is_empty() || is_named())
    }
}

/// A title as the cards of Browse show it. The server adds the difficulty.
fn item(media: &Value) -> Value {
    let mut item = card(&linked(media));
    item["year"] = media["startDate"]["year"].clone();
    // AniList uses 0 for a title without a score.
    item["rating"] = json!(media["averageScore"].as_f64().filter(|score| *score > 0.0));
    item["episodes"] = media["episodes"].clone();
    item["volumes"] = media["volumes"].clone();
    item["isOngoing"] = json!(media["status"] == "RELEASING");
    item["genres"] = items(&media["genres"]).take(3).cloned().collect();
    item
}

impl Sources {
    /// One page of titles, and whether more pages follow. With `ids`, only these titles count, and they have one
    /// page. AniList allows few requests in a minute, so a page is always one request.
    pub async fn find_on_anilist(
        &self,
        wanted: &Wanted,
        order: Order,
        page: usize,
        ids: Option<&[&str]>,
    ) -> std::result::Result<(Vec<Value>, bool), Failure> {
        if let Some(maker) = wanted.maker() {
            return self.find_works(wanted, maker, order, page).await;
        }
        let fields = wanted.fields();
        let mut all = wanted.arguments(order, ids);
        all.types.push("$page: Int".into());
        all.values.insert("page".into(), json!(page));
        let uses = all.uses.join(", ");
        let one = |name: &str, search: &str| {
            format!(
                "{name}: Page(page: $page, perPage: {PAGE_SIZE}) {{ pageInfo {{ hasNextPage }}
  media({uses}{search}, sort: [{}, ID_DESC]) {{ {fields} }} }}",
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

    async fn find_works(
        &self,
        wanted: &Wanted,
        maker: Maker,
        order: Order,
        page: usize,
    ) -> std::result::Result<(Vec<Value>, bool), Failure> {
        // The list of a maker has no text, so it has no relevance.
        let sort = if order == Order::Relevance { Order::Popular } else { order }.code();
        let (name, id, list) = match maker {
            Maker::Studio(id) => ("Studio", id, "media(isMain: true, "),
            Maker::Author(id) => ("Staff", id, "staffMedia(type: MANGA, "),
        };
        let fields = wanted.fields();
        let first = (page - 1) * MAKER_PAGES + 1;
        let pages: Vec<String> = (first..first + MAKER_PAGES)
            .map(|page| {
                format!(
                    "page{page}: {list}sort: [{sort}, ID_DESC], page: {page}, perPage: {MAKER_PAGE_SIZE}) {{
  pageInfo {{ hasNextPage }} nodes {{ {fields} }} }}"
                )
            })
            .collect();
        let query = format!("query ($id: Int) {{ {name}(id: $id) {{ {} }} }}{CARD}", pages.join(" "));
        let data = match self.graphql(&query, json!({ "id": id })).await {
            Err(failure) if failure.is(reqwest::StatusCode::NOT_FOUND) => return Ok((Vec::new(), false)),
            answer => answer?,
        };
        let pages: Vec<&Value> = (first..first + MAKER_PAGES).map(|page| &data[name][format!("page{page}")]).collect();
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

    /// People by name. The name in the original letters comes first, as for titles.
    pub async fn anilist_authors(&self, query: &str) -> std::result::Result<Vec<Value>, Failure> {
        let search = "query ($search: String) { Page(perPage: 20) { staff(search: $search, sort: SEARCH_MATCH) { id name { full native } } } }";
        let data = self.graphql(search, json!({ "search": query })).await?;
        Ok(items(&data["Page"]["staff"]).map(author).collect())
    }

    /// The names of authors, in the order of the IDs.
    pub async fn anilist_author_names(&self, ids: &[&str]) -> std::result::Result<Vec<Value>, Failure> {
        let numbers: Vec<u32> = ids.iter().filter_map(|id| id.strip_prefix("as")?.parse().ok()).collect();
        if numbers.is_empty() {
            return Ok(Vec::new());
        }
        let query = "query ($ids: [Int]) { Page(perPage: 50) { staff(id_in: $ids) { id name { full native } } } }";
        let data = self.graphql(query, json!({ "ids": numbers })).await?;
        let mut found: Vec<Value> = items(&data["Page"]["staff"]).map(author).collect();
        found.sort_by_key(|author| ids.iter().position(|id| author["id"] == *id));
        Ok(found)
    }
}

fn author(person: &Value) -> Value {
    let name = text(&person["name"], "native").or_else(|| text(&person["name"], "full")).map(str::trim);
    json!({ "id": staff_id(person), "name": name, "group": null })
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
