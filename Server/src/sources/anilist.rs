//! Anime, anime movies, manga, and light novels from AniList.
use std::collections::HashSet;

use chrono::{DateTime, Days, Duration, Months, NaiveDate, Utc};
use reqwest::{header, StatusCode};
use serde_json::{json, Value};

use super::{description, facts, items, named, request, text, title, with_originals, vndb::MAX_CHARACTER_DESCRIPTION, Failure, Related, Sources, Works};
use crate::catalogue::{Entry, Source};
use crate::error::Result;
use crate::log::date_text;
use crate::makers;
use crate::media::{card, pick};
use crate::series::Node;
use crate::taste::{Feature, Features, MAX_TAGS};
use crate::xp::round;

const QUERY: &str = "
query ($search: String, $ids: [Int], $type: MediaType, $format: MediaFormat, $perPage: Int) {
  Page(perPage: $perPage) {
    media(id_in: $ids, search: $search, type: $type, format: $format, sort: SEARCH_MATCH) { ...found }
  }
}";
/// One request with two texts, because AniList allows few requests in a minute.
const QUERY_OF_TWO: &str = "
query ($search: String, $other: String, $type: MediaType, $format: MediaFormat) {
  Page { media(search: $search, type: $type, format: $format, sort: SEARCH_MATCH) { ...found } }
  other: Page { media(search: $other, type: $type, format: $format, sort: SEARCH_MATCH) { ...found } }
}";
const FOUND: &str = "
fragment found on Media {
  id
  title { romaji english native }
  type
  format
  coverImage { large }
  episodes
  duration
  chapters
  volumes
  synonyms
  genres
  isAdult
  countryOfOrigin
  bannerImage
  description
  startDate { year month day }
  endDate { year month day }
}";
pub const PAGE_SIZE: usize = 50;

/// A page of titles gives no error for an unknown ID, but one title does. The fields of `taste` are
/// in the same request, because AniList allows few requests in a minute.
const RELATED_QUERY: &str = "
query ($ids: [Int]) {
  Page(perPage: 1) {
    media(id_in: $ids) {
      ...taste
      staff(perPage: 25, sort: [RELEVANCE, ID]) { edges { node { name { native } } } }
      format
      status
      season
      seasonYear
      source(version: 3)
      startDate { year }
      relations { edges { relationType(version: 2) node { ...card } } }
      recommendations(perPage: 25, sort: [RATING_DESC, ID]) { nodes { rating mediaRecommendation { ...card } } }
    }
  }
}";
pub(super) const CARD: &str = "
fragment card on Media {
  id
  type
  format
  title { romaji english native }
  coverImage { large }
  bannerImage
  isAdult
  countryOfOrigin
}";

/// The most titles in one page of a person or a studio.
const WORKS: usize = 25;

/// The titles that a voice actor has a character in. AniList keeps them apart from the work of the staff.
const VOICED_WORKS: &str = "
  characterMedia(sort: [POPULARITY_DESC, ID], page: $page, perPage: 25) {
    pageInfo { hasNextPage }
    edges { characters { name { full native } } node { ...card popularity startDate { year } } }
  }";

/// One list has at most 25 characters, so the request asks for some pages of it.
const CHARACTER_PAGES: usize = 4;
const CHARACTER_FIELDS: &str = "
fragment found on CharacterConnection {
  edges {
    role
    voiceActors(sort: [RELEVANCE, ID]) { id name { full native } languageV2 }
    node {
      id
      name { full native }
      image { large }
      description(asHtml: false)
      age
      bloodType
      dateOfBirth { month day }
    }
  }
}";
const TASTE_FIELDS: &str = "
  id
  popularity
  averageScore
  genres
  tags { id name rank category isMediaSpoiler isGeneralSpoiler isAdult }
  staff(perPage: 25, sort: [RELEVANCE, ID]) { edges { role node { id name { full } } } }
  studios(isMain: true) { nodes { id name isAnimationStudio } }";
const MAKER_FIELDS: &str = "
  id
  staff(perPage: 25, sort: [RELEVANCE, ID]) { edges { role node { id name { full native } } } }
  studios(isMain: true) { nodes { id name isAnimationStudio } }";
const MEDIA_FIELDS: &str = "
  type
  format
  title { romaji english native }
  coverImage { large }
  bannerImage
  description
  episodes
  duration
  chapters
  volumes
  synonyms
  isAdult
  countryOfOrigin
  startDate { year month day }
  endDate { year month day }";
/// A list of popular titles for the catalogue.
pub struct List {
    pub kind: &'static str,
    kind_there: &'static str,
    formats: &'static [&'static str],
    pub pages: usize,
    /// The country of the titles, and the language that the catalogue gives them.
    country: &'static str,
    pub language: &'static str,
}

const SERIES: &[&str] = &["TV", "TV_SHORT", "ONA", "OVA", "SPECIAL"];

pub const LISTS: [List; 7] = [
    List { kind: "anime", kind_there: "ANIME", formats: SERIES, pages: 12, country: "JP", language: "ja" },
    List { kind: "manga", kind_there: "MANGA", formats: &["MANGA", "ONE_SHOT"], pages: 10, country: "JP", language: "ja" },
    List { kind: "light-novel", kind_there: "MANGA", formats: &["NOVEL"], pages: 6, country: "JP", language: "ja" },
    List { kind: "movie", kind_there: "ANIME", formats: &["MOVIE"], pages: 4, country: "JP", language: "ja" },
    // Donghua, manhua, and Chinese web novels. AniList has fewer of them.
    List { kind: "anime", kind_there: "ANIME", formats: SERIES, pages: 4, country: "CN", language: "zh" },
    List { kind: "manga", kind_there: "MANGA", formats: &["MANGA", "ONE_SHOT"], pages: 3, country: "CN", language: "zh" },
    List { kind: "light-novel", kind_there: "MANGA", formats: &["NOVEL"], pages: 2, country: "CN", language: "zh" },
];

/// A tag needs this rank to describe a title.
const MIN_TAG_RANK: f64 = 60.0;
/// Genres are broad, so they count less than a tag with a high rank.
const GENRE_WEIGHT: f64 = 0.6;
const WRITERS: [&str; 6] = ["Original Creator", "Original Story", "Story", "Story & Art", "Series Composition", "Script"];
const DIRECTORS: [&str; 2] = ["Director", "Chief Director"];
const CHARACTER_DESIGNERS: [&str; 2] = ["Original Character Design", "Character Design"];
/// "Story & Art" is not here, because the page already shows this person as the author.
const ARTISTS: [&str; 2] = ["Art", "Illustration"];
const SINGERS: [&str; 2] = ["Theme Song Performance", "Insert Song Performance"];

fn start_of(year: i32, month: Option<u32>, day: Option<u32>) -> Option<DateTime<Utc>> {
    Some(NaiveDate::from_ymd_opt(year, month.unwrap_or(1), day.unwrap_or(1))?.and_hms_opt(0, 0, 0)?.and_utc())
}

/// AniList dates can have a year only. A start is the first moment of the known period, and an
/// end is its last moment.
fn fuzzy_date(date: &Value, is_end: bool) -> Option<String> {
    let part = |name: &str| date[name].as_u64().map(|value| value as u32).filter(|value| *value > 0);
    let (year, month, day) = (part("year")? as i32, part("month"), part("day"));
    if !is_end {
        return Some(date_text(&start_of(year, month, day)?));
    }
    let next = match (month, day) {
        (Some(_), Some(_)) => start_of(year, month, day)? + Days::new(1),
        (Some(_), None) => start_of(year, month, None)? + Months::new(1),
        _ => start_of(year + 1, None, None)?,
    };
    Some(date_text(&(next - Duration::milliseconds(1))))
}

/// The start of a title with the parts that AniList knows, such as `2006-01`.
fn released(date: &Value) -> Option<String> {
    let year = date["year"].as_u64()?;
    let parts = ["month", "day"].into_iter().map_while(|part| date[part].as_u64());
    Some(parts.fold(format!("{year:04}"), |date, part| format!("{date}-{part:02}")))
}

/// AniList gives the country of a title, and not its language.
fn original_language(media: &Value) -> Option<&'static str> {
    match media["countryOfOrigin"].as_str()? {
        "JP" => Some("ja"),
        "CN" | "TW" | "HK" => Some("zh"),
        "KR" => Some("ko"),
        _ => None,
    }
}

pub fn convert(media: &Value) -> Value {
    let is_video = matches!(media["type"].as_str(), Some("ANIME" | "MUSIC"));
    let kind = match media["format"].as_str() {
        _ if is_video => "anime",
        Some("MANGA" | "ONE_SHOT") => "manga",
        _ => "light-novel",
    };
    let synonyms: Vec<&str> = items(&media["synonyms"]).filter_map(Value::as_str).map(str::trim).collect();
    let mut result = json!({
        "contentId": media["id"].to_string(),
        "title": {
            "contentTitleNative": media["title"]["native"],
            "contentTitleRomaji": media["title"]["romaji"],
            "contentTitleEnglish": media["title"]["english"],
        },
        "contentImage": media["coverImage"]["large"],
        "coverImage": media["bannerImage"],
        "description": description(text(media, "description"), "eng"),
        "type": kind,
        "genres": items(&media["genres"]).collect::<Vec<_>>(),
        "synonyms": synonyms,
        "isAdult": media["isAdult"] == true,
        "originalLanguage": original_language(media),
    });
    if is_video {
        result["episodes"] = media["episodes"].clone();
        result["episodeDuration"] = media["duration"].clone();
        result["airingStartDate"] = json!(fuzzy_date(&media["startDate"], false));
        result["airingEndDate"] = json!(fuzzy_date(&media["endDate"], true));
    } else {
        result["chapters"] = media["chapters"].clone();
        result["volumes"] = media["volumes"].clone();
        result["releaseYear"] = media["startDate"]["year"].clone();
    }
    title(result)
}

/// The search of AniList for a type of the app.
fn variables(kind: &str) -> Value {
    match kind {
        "anime" => json!({ "type": "ANIME" }),
        "movie" => json!({ "type": "ANIME", "format": "MOVIE" }),
        "light-novel" => json!({ "type": "MANGA", "format": "NOVEL" }),
        _ => json!({ "type": "MANGA" }),
    }
}

/// AniList calls a movie an anime. The app keeps movies as their own type.
fn as_kind(mut media: Value, kind: &str) -> Value {
    if kind == "movie" {
        media["runtime"] = media["episodeDuration"].clone();
    }
    media["type"] = json!(kind);
    title(media)
}

/// A title that another title refers to. Browse has movies as their own type, so this has them too.
pub(super) fn linked(node: &Value) -> Value {
    let media = convert(node);
    card(&if node["format"] == "MOVIE" { as_kind(media, "movie") } else { media })
}

/// The genres have a field of their own, so the tags leave them out.
fn facts_of(media: &Value) -> Value {
    let mut features = features(media);
    features.tags.retain(|tag| !tag.id.starts_with("ag:"));
    let code = |field: &str| media[field].as_str().map(str::to_lowercase);
    let people = items(&media["staff"]["edges"]).map(|edge| &edge["node"]);
    let people = people.map(|person| (staff_id(person), text(&person["name"], "native").map(str::trim)));
    let facts = facts(features, json!({
        "genres": items(&media["genres"]).collect::<Vec<_>>(),
        // AniList uses 0 for a title without a score.
        "score": media["averageScore"].as_f64().filter(|score| *score > 0.0),
        "votes": null,
        "format": code("format"),
        "status": code("status"),
        "season": code("season"),
        "year": media["seasonYear"].as_i64().or(media["startDate"]["year"].as_i64()),
        "source": code("source"),
        "minutes": null,
        "characterDesigners": named(self::people(media, &CHARACTER_DESIGNERS)),
        "artists": named(self::people(media, &ARTISTS)),
    }));
    with_originals(facts, people)
}

/// The related titles of a title, the recommendations of the AniList users with their votes, and its facts.
pub fn related(media: &Value) -> Related {
    let relations = items(&media["relations"]["edges"]).filter(|edge| edge["node"].is_object()).map(|edge| {
        let mut item = linked(&edge["node"]);
        item["relation"] = json!(edge["relationType"].as_str().unwrap_or("OTHER").to_lowercase());
        item
    });
    let is_liked = |node: &&Value| node["mediaRecommendation"].is_object() && node["rating"].as_i64().unwrap_or(0) > 0;
    let recommendations = items(&media["recommendations"]["nodes"]).filter(is_liked).map(|node| {
        let mut item = linked(&node["mediaRecommendation"]);
        item["votes"] = node["rating"].clone();
        item
    });
    let facts = if media.is_object() { facts_of(media) } else { Value::Null };
    Related::new(relations.collect(), recommendations.collect(), facts)
}

/// The titles of a person or a studio, from the field `list`, and the ones with a character of a voice actor.
/// Music videos are no titles of the app.
fn works(maker: &Value, list: &str) -> Works {
    let voiced = &maker["characterMedia"];
    let mut edges: Vec<&Value> = items(&maker[list]["edges"]).chain(items(&voiced["edges"])).collect();
    // Each list has its most popular titles first.
    if items(&voiced["edges"]).next().is_some() {
        edges.sort_by_key(|edge| std::cmp::Reverse(edge["node"]["popularity"].as_i64()));
    }
    let titles = edges.into_iter().filter(|edge| edge["node"].is_object() && edge["node"]["format"] != "MUSIC");
    let title = |edge: &Value| {
        let mut item = linked(&edge["node"]);
        item["year"] = edge["node"]["startDate"]["year"].clone();
        let characters: Vec<&str> = items(&edge["characters"])
            .filter_map(|character| text(&character["name"], "native").or(text(&character["name"], "full")))
            .map(str::trim)
            .collect();
        let role = if edge["characters"].is_array() { Some("Voice actor") } else { text(edge, "staffRole") };
        item["roles"] = role.into_iter().collect();
        item["characters"] = json!(characters);
        item
    };
    // The name of a studio is a text, and a person has several names.
    let name = maker["name"].as_str().or(text(&maker["name"], "full")).unwrap_or_default().to_string();
    Works {
        original: text(&maker["name"], "native").map(str::trim).filter(|original| *original != name).map(String::from),
        name,
        titles: titles.map(title).collect(),
        has_more: [&maker[list], voiced].iter().any(|list| list["pageInfo"]["hasNextPage"] == true),
    }
}

/// The name that the app gives a role of AniList.
pub fn role_name(role: &str) -> Option<&'static str> {
    let role = plain_role(role);
    let has = |roles: &[&str]| roles.contains(&role.as_str());
    let names = [
        ("Writer", has(&WRITERS)), ("Director", has(&DIRECTORS)), ("Character design", has(&CHARACTER_DESIGNERS)),
        ("Artist", has(&ARTISTS)), ("Music", role == "Music"), ("Vocals", has(&SINGERS)),
    ];
    names.into_iter().find(|(_, is_it)| *is_it).map(|(name, _)| name)
}

/// Removes the notes of a role, such as the episodes in `Script (eps 1-3)`.
pub(super) fn plain_role(role: &str) -> String {
    let mut plain = String::new();
    let mut rest = role;
    while let Some((before, (_, after))) = rest.split_once('(').and_then(|(before, note)| Some((before, note.split_once(')')?))) {
        plain.push_str(before.trim_end());
        rest = after;
    }
    plain.push_str(rest);
    plain.trim().to_string()
}

/// Removes the formatting. The spoilers get the tags of VNDB, so one part of the page hides both.
fn about(raw: &str) -> String {
    let text = raw.replace("~!", "[spoiler]").replace("!~", "[/spoiler]").replace("__", "").replace("**", "");
    let mut plain = String::with_capacity(text.len());
    let mut rest = text.as_str();
    // A link is `[text](address)`.
    while let Some((before, link)) = rest.split_once("](") {
        let start = before.rfind('[').filter(|_| link.contains(')'));
        let Some(start) = start else {
            plain.push_str(before);
            plain.push_str("](");
            rest = link;
            continue;
        };
        plain.push_str(&before[..start]);
        plain.push_str(&before[start + 1..]);
        rest = link.split_once(')').map_or("", |(_, after)| after);
    }
    plain.push_str(rest);
    plain.trim().chars().take(MAX_CHARACTER_DESCRIPTION).collect()
}

/// The characters of a title with their role.
fn character_edges(media: &Value) -> impl Iterator<Item = &Value> {
    let pages = (1..=CHARACTER_PAGES).flat_map(|page| items(&media[format!("page{page}")]["edges"]));
    pages.filter(|edge| edge["node"].is_object())
}

/// A character of a title, as `vndb::convert_character` gives it. AniList marks no character as a
/// spoiler, and it rates only the titles and not the images.
fn character(media: &Value, edge: &Value) -> Value {
    let node = &edge["node"];
    json!({
        "characterId": format!("ac{}", node["id"]),
        "name": text(&node["name"], "full").or(text(&node["name"], "native")).map(str::trim),
        "original": text(&node["name"], "native").map(str::trim),
        "image": node["image"]["large"],
        "isAdultImage": media["isAdult"] == true,
        "role": match edge["role"].as_str() {
            Some("MAIN") => "primary",
            Some("SUPPORTING") => "side",
            _ => "appears",
        },
        "spoiler": 0,
        "description": text(node, "description").map(about).filter(|about| !about.is_empty()),
        "age": text(node, "age").map(|age| age.trim_end_matches('-')),
        "height": null,
        "birthMonth": node["dateOfBirth"]["month"],
        "birthDay": node["dateOfBirth"]["day"],
        "bloodType": node["bloodType"],
    })
}

pub fn characters(media: &Value) -> Vec<Value> {
    let mut seen = HashSet::new();
    let found = character_edges(media).map(|edge| character(media, edge));
    found.filter(|character| seen.insert(character["characterId"].to_string())).collect()
}

/// The voice actors of a title in its original language, with their characters. AniList also has the ones
/// of the dubs.
pub fn voices(media: &Value) -> Vec<Value> {
    let language = match original_language(media) {
        Some("zh") => "Chinese",
        Some("ko") => "Korean",
        _ => "Japanese",
    };
    let mut found = Vec::new();
    for edge in character_edges(media) {
        for actor in items(&edge["voiceActors"]).filter(|actor| actor["languageV2"] == language) {
            let names = &actor["name"];
            let name = text(names, "full").or(text(names, "native")).unwrap_or_default();
            let mut voice = makers::maker("voice", &staff_id(actor), name, text(names, "native").map(str::trim));
            voice["characters"] = json!([pick(&character(media, edge), &makers::OF_CHARACTER)]);
            makers::add(&mut found, voice);
        }
    }
    found
}

/// The IDs start with `a`, so they never match the IDs of VNDB.
pub(super) fn staff_id(node: &Value) -> String {
    format!("as{}", node["id"])
}

pub(super) fn studio_id(node: &Value) -> String {
    format!("ast{}", node["id"])
}

/// The makers of a title for its record. AniList gives no voice actors in lists, so `voices` reads them.
pub fn makers(media: &Value) -> Vec<Value> {
    let mut found = Vec::new();
    for studio in items(&media["studios"]["nodes"]).filter(|studio| studio["isAnimationStudio"] == true) {
        makers::add(&mut found, makers::maker("studio", &studio_id(studio), text(studio, "name").unwrap_or_default(), None));
    }
    for edge in items(&media["staff"]["edges"]) {
        let role = plain_role(edge["role"].as_str().unwrap_or_default());
        let (node, names) = (&edge["node"], &edge["node"]["name"]);
        for (own, roles) in [("writer", &WRITERS[..]), ("director", &DIRECTORS[..])] {
            if roles.contains(&role.as_str()) {
                let name = text(names, "full").unwrap_or_default();
                makers::add(&mut found, makers::maker(own, &staff_id(node), name, text(names, "native").map(str::trim)));
            }
        }
    }
    found
}

/// The people with one of the roles in a title.
fn people(media: &Value, roles: &[&str]) -> Vec<Feature> {
    let mut found: Vec<Feature> = Vec::new();
    for edge in items(&media["staff"]["edges"]) {
        let Some(full) = text(&edge["node"]["name"], "full") else { continue };
        let id = staff_id(&edge["node"]);
        let has_role = edge["role"].as_str().is_some_and(|role| roles.contains(&plain_role(role).as_str()));
        if has_role && !found.iter().any(|person| person.id == id) {
            found.push(Feature { id, name: full.into(), w: 1.0 });
        }
    }
    found
}

/// The features of a title for the recommendations. Spoiler tags are not in it, because the app
/// shows features as reasons. AniList gives no voice actors in lists.
pub fn features(media: &Value) -> Features {
    let name = |value: &Value| value["name"].as_str().unwrap_or_default().to_string();
    let is_taste = |tag: &&Value| {
        tag["rank"].as_f64().unwrap_or(0.0) >= MIN_TAG_RANK
            && ["isMediaSpoiler", "isGeneralSpoiler", "isAdult"].iter().all(|field| tag[*field] != true)
            && tag["category"] != "Sexual Content"
    };
    let tag = |tag: &Value| {
        let rank = round(tag["rank"].as_f64().unwrap_or(0.0), 1.0);
        Feature { id: format!("at{}", tag["id"]), name: name(tag), w: rank / 100.0 }
    };
    let mut tags: Vec<Feature> = items(&media["tags"]).filter(is_taste).map(tag).collect();
    tags.sort_by(|a, b| b.w.total_cmp(&a.w).then_with(|| a.id.cmp(&b.id)));
    tags.truncate(MAX_TAGS);
    let genres = items(&media["genres"]).filter_map(Value::as_str).filter(|genre| *genre != "Hentai");
    tags.extend(genres.map(|genre| Feature { id: format!("ag:{genre}"), name: genre.into(), w: GENRE_WEIGHT }));
    let studios = items(&media["studios"]["nodes"]).filter(|studio| studio["isAnimationStudio"] == true);
    Features {
        tags,
        writers: people(media, &WRITERS),
        directors: people(media, &DIRECTORS),
        seiyuu: Vec::new(),
        developers: studios.map(|studio| Feature { id: studio_id(studio), name: name(studio), w: 1.0 }).collect(),
    }
}

pub fn entry(media: &Value, list: &List, trending: Option<i64>) -> Entry {
    Entry {
        source: Source::Anilist,
        languages: vec![list.language.into()],
        voiced: None,
        media: as_kind(convert(media), list.kind),
        votes: media["popularity"].as_i64(),
        // AniList uses 0 for a title without a score.
        rating: media["averageScore"].as_f64().filter(|score| *score > 0.0),
        trending,
        features: Some(features(media)),
    }
}

impl Sources {
    /// Sends a query and gives its data.
    pub(super) async fn graphql(&self, query: &str, variables: Value) -> std::result::Result<Value, Failure> {
        let builder = self.http.post(&self.config.anilist).header(header::ACCEPT, "application/json");
        let mut answer: Value = request(builder.json(&json!({ "query": query, "variables": variables }))).await?;
        if answer["data"].is_null() {
            let reason = answer["errors"][0]["message"].as_str().unwrap_or("no data");
            return Err(Failure::Other(format!("AniList: {reason}")));
        }
        Ok(answer["data"].take())
    }

    /// One page of popular titles of the country of the list, and whether more pages follow.
    pub async fn anilist_page(&self, list: &List, sort: &str, page: usize) -> std::result::Result<(Vec<Value>, bool), Failure> {
        let query = format!(
            "query ($page: Int, $type: MediaType, $formats: [MediaFormat], $country: CountryCode) {{
  Page(page: $page, perPage: {PAGE_SIZE}) {{
    pageInfo {{ hasNextPage }}
    media(type: $type, format_in: $formats, countryOfOrigin: $country, isAdult: false, sort: {sort}) {{
      {TASTE_FIELDS}
      {MEDIA_FIELDS}
    }}
  }}
}}"
        );
        let variables = json!({
            "page": page, "type": list.kind_there, "formats": list.formats, "country": list.country,
        });
        let mut data = self.graphql(&query, variables).await?;
        let has_more = data["Page"]["pageInfo"]["hasNextPage"] == true;
        let Value::Array(media) = data["Page"]["media"].take() else { return Ok((Vec::new(), false)) };
        Ok((media, has_more))
    }

    /// The features of titles by ID. One request can have at most `PAGE_SIZE` IDs.
    pub async fn anilist_features(&self, ids: &[&str]) -> std::result::Result<Vec<(String, Features)>, Failure> {
        let ids: Vec<u32> = ids.iter().filter_map(|id| id.parse().ok()).collect();
        let query = format!("query ($ids: [Int]) {{ Page(perPage: {PAGE_SIZE}) {{ media(id_in: $ids) {{ {TASTE_FIELDS} }} }} }}");
        let data = self.graphql(&query, json!({ "ids": ids })).await?;
        Ok(items(&data["Page"]["media"]).map(|media| (media["id"].to_string(), features(media))).collect())
    }

    /// The makers of titles by ID. One request can have at most `PAGE_SIZE` IDs.
    pub async fn anilist_makers(&self, ids: &[&str]) -> std::result::Result<Vec<(String, Vec<Value>)>, Failure> {
        let ids: Vec<u32> = ids.iter().filter_map(|id| id.parse().ok()).collect();
        let query = format!("query ($ids: [Int]) {{ Page(perPage: {PAGE_SIZE}) {{ media(id_in: $ids) {{ {MAKER_FIELDS} }} }} }}");
        let data = self.graphql(&query, json!({ "ids": ids })).await?;
        Ok(items(&data["Page"]["media"]).map(|media| (media["id"].to_string(), makers(media))).collect())
    }

    /// The characters of a title, and its voice actors. AniList gives voice actors only when a request asks
    /// for one title by its ID. It answers with the status 404 for an unknown one.
    pub async fn anilist_cast(&self, id: u32) -> std::result::Result<(Vec<Value>, Vec<Value>), Failure> {
        let page = |page| format!("page{page}: characters(page: {page}, perPage: 25, sort: [ROLE, RELEVANCE, ID]) {{ ...found }}");
        let pages: Vec<String> = (1..=CHARACTER_PAGES).map(page).collect();
        let query = format!(
            "query ($id: Int) {{ Media(id: $id) {{ isAdult countryOfOrigin {} }} }}{CHARACTER_FIELDS}",
            pages.join(" ")
        );
        let media = match self.graphql(&query, json!({ "id": id })).await {
            Err(failure) if failure.is(StatusCode::NOT_FOUND) => Value::Null,
            answer => answer?["Media"].take(),
        };
        Ok((characters(&media), voices(&media)))
    }

    /// Titles with their relations for the page of a series. Music videos are no titles of the app.
    pub async fn anilist_series(&self, ids: &[&str]) -> std::result::Result<Vec<(String, Node)>, Failure> {
        let ids: Vec<u32> = ids.iter().filter_map(|id| id.parse().ok()).collect();
        let query = format!(
            "query ($ids: [Int]) {{ Page(perPage: {PAGE_SIZE}) {{ media(id_in: $ids) {{ ...card startDate {{ year month day }}
  relations {{ edges {{ relationType(version: 2) node {{ id format }} }} }} }} }} }}{CARD}"
        );
        let data = self.graphql(&query, json!({ "ids": ids })).await?;
        let node = |media: &Value| {
            let titles = items(&media["relations"]["edges"]).filter(|edge| edge["node"].is_object() && edge["node"]["format"] != "MUSIC");
            let relations = titles.map(|edge| {
                let relation = edge["relationType"].as_str().unwrap_or("OTHER").to_lowercase();
                (relation, edge["node"]["id"].to_string())
            });
            Node::new(linked(media), released(&media["startDate"]), relations)
        };
        Ok(items(&data["Page"]["media"]).map(|media| (media["id"].to_string(), node(media))).collect())
    }

    pub async fn anilist_related(&self, id: u32) -> std::result::Result<Related, Failure> {
        let query = format!("{RELATED_QUERY}{CARD}\nfragment taste on Media {{{TASTE_FIELDS}\n}}");
        let data = self.graphql(&query, json!({ "ids": [id] })).await?;
        Ok(related(&data["Page"]["media"][0]))
    }

    /// The titles that a person worked on. `None` means that AniList does not know the ID.
    pub async fn anilist_staff_works(&self, id: u32, page: usize) -> std::result::Result<Option<Works>, Failure> {
        self.anilist_works("Staff", "name { full native }", "staffMedia", "", "staffRole", id, page).await
    }

    /// The titles that a studio made as the main one.
    pub async fn anilist_studio_works(&self, id: u32, page: usize) -> std::result::Result<Option<Works>, Failure> {
        self.anilist_works("Studio", "name", "media", "isMain: true, ", "", id, page).await
    }

    #[allow(clippy::too_many_arguments)]
    async fn anilist_works(
        &self,
        maker: &str,
        name: &str,
        list: &str,
        filter: &str,
        role: &str,
        id: u32,
        page: usize,
    ) -> std::result::Result<Option<Works>, Failure> {
        let voiced = if maker == "Staff" { VOICED_WORKS } else { "" };
        let query = format!(
            "query ($id: Int, $page: Int) {{ {maker}(id: $id) {{ {name}
  {list}({filter}sort: [POPULARITY_DESC, ID], page: $page, perPage: {WORKS}) {{
    pageInfo {{ hasNextPage }} edges {{ {role} node {{ ...card popularity startDate {{ year }} }} }} }} {voiced} }} }}{CARD}"
        );
        let found = match self.graphql(&query, json!({ "id": id, "page": page })).await {
            Err(failure) if failure.is(StatusCode::NOT_FOUND) => Value::Null,
            answer => answer?[maker].take(),
        };
        Ok(found.is_object().then(|| works(&found, list)))
    }

    async fn anilist(&self, query: &str, variables: Value) -> Result<Vec<Value>> {
        let body = json!({ "query": format!("{query}{FOUND}"), "variables": variables });
        let answer = self.post(&self.config.anilist, &body).await?;
        let pages = ["Page", "other"].into_iter().flat_map(|page| items(&answer["data"][page]["media"]));
        Ok(pages.map(convert).collect())
    }

    /// `texts` has one text, or the same text in two kinds of characters.
    pub async fn search_anilist(&self, kind: &str, texts: &[String]) -> Result<Vec<Value>> {
        let mut variables = variables(kind);
        variables["search"] = json!(texts[0]);
        let mut query = QUERY;
        if let Some(other) = texts.get(1) {
            variables["other"] = json!(other);
            query = QUERY_OF_TWO;
        }
        let found = self.anilist(query, variables).await?;
        // The manga search also finds novels.
        let found = found.into_iter().filter(|media| kind != "manga" || media["type"] == "manga");
        Ok(found.map(|media| as_kind(media, kind)).collect())
    }

    /// The type of a title in the app. `None` means that AniList does not have the title.
    pub async fn anilist_kind(&self, id: u32) -> std::result::Result<Option<&'static str>, Failure> {
        let query = "query ($id: Int) { Media(id: $id) { type format } }";
        let media = match self.graphql(query, json!({ "id": id })).await {
            Err(failure) if failure.is(StatusCode::NOT_FOUND) => return Ok(None),
            answer => answer?["Media"].take(),
        };
        Ok(Some(match (media["type"].as_str(), media["format"].as_str()) {
            (Some("ANIME"), Some("MOVIE")) => "movie",
            (Some("ANIME"), _) => "anime",
            (_, Some("MANGA" | "ONE_SHOT")) => "manga",
            _ => "light-novel",
        }))
    }

    /// Reads titles by ID. One request can have at most `PAGE_SIZE` IDs.
    pub async fn anilist_titles(&self, kind: &str, ids: &[&str]) -> Result<Vec<Value>> {
        let ids: Vec<u32> = ids.iter().filter_map(|id| id.parse().ok()).collect();
        if ids.is_empty() {
            return Ok(Vec::new());
        }
        let mut variables = variables(kind);
        // A light novel can have another format than NOVEL, so the ID decides.
        if kind == "light-novel" {
            variables = json!({ "type": "MANGA" });
        }
        variables["perPage"] = json!(PAGE_SIZE);
        variables["ids"] = json!(ids);
        Ok(self.anilist(QUERY, variables).await?.into_iter().map(|media| as_kind(media, kind)).collect())
    }
}
