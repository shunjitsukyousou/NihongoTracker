//! Anime, anime movies, manga, and light novels from AniList.
use chrono::{DateTime, Days, Duration, Months, NaiveDate, Utc};
use reqwest::header;
use serde_json::{json, Value};

use super::{description, items, request, text, title, Failure, Sources};
use crate::catalogue::{Entry, Source};
use crate::error::Result;
use crate::log::date_text;
use crate::taste::{Feature, Features, MAX_TAGS};
use crate::xp::round;

const QUERY: &str = "
query ($search: String, $ids: [Int], $type: MediaType, $format: MediaFormat, $perPage: Int) {
  Page(perPage: $perPage) {
    media(id_in: $ids, search: $search, type: $type, format: $format, sort: SEARCH_MATCH) {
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
      bannerImage
      description
      startDate { year month day }
      endDate { year month day }
    }
  }
}";
pub const PAGE_SIZE: usize = 50;

const TASTE_FIELDS: &str = "
  id
  popularity
  averageScore
  genres
  tags { id name rank category isMediaSpoiler isGeneralSpoiler isAdult }
  staff(perPage: 25, sort: [RELEVANCE, ID]) { edges { role node { id name { full } } } }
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
  startDate { year month day }
  endDate { year month day }";
const VIEWER_QUERY: &str = "query { Viewer { id name avatar { large } } }";
const ACTIVITY_QUERY: &str = "
query ($userId: Int, $page: Int, $perPage: Int, $createdAtGreater: Int) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { hasNextPage }
    activities(userId: $userId, type: ANIME_LIST, createdAt_greater: $createdAtGreater, sort: ID_DESC) {
      ... on ListActivity { id status progress createdAt media { id type } }
    }
  }
}";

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
    });
    if is_video {
        result["episodes"] = media["episodes"].clone();
        result["episodeDuration"] = media["duration"].clone();
        result["airingStartDate"] = json!(fuzzy_date(&media["startDate"], false));
        result["airingEndDate"] = json!(fuzzy_date(&media["endDate"], true));
    } else {
        result["chapters"] = media["chapters"].clone();
        result["volumes"] = media["volumes"].clone();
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

/// Removes the notes of a role, such as the episodes in `Script (eps 1-3)`.
fn plain_role(role: &str) -> String {
    let mut plain = String::new();
    let mut rest = role;
    while let Some((before, (_, after))) = rest.split_once('(').and_then(|(before, note)| Some((before, note.split_once(')')?))) {
        plain.push_str(before.trim_end());
        rest = after;
    }
    plain.push_str(rest);
    plain.trim().to_string()
}

/// The features of a title for the recommendations. Spoiler tags are not in it, because the app
/// shows features as reasons. AniList gives no voice actors in lists. The IDs start with `a`, so
/// they never match the IDs of VNDB.
pub fn features(media: &Value) -> Features {
    let name = |value: &Value| value["name"].as_str().unwrap_or_default().to_string();
    let people = |roles: &[&str]| {
        let mut found: Vec<Feature> = Vec::new();
        for edge in items(&media["staff"]["edges"]) {
            let Some(full) = text(&edge["node"]["name"], "full") else { continue };
            let id = format!("as{}", edge["node"]["id"]);
            let has_role = edge["role"].as_str().is_some_and(|role| roles.contains(&plain_role(role).as_str()));
            if has_role && !found.iter().any(|person| person.id == id) {
                found.push(Feature { id, name: full.into(), w: 1.0 });
            }
        }
        found
    };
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
        writers: people(&WRITERS),
        directors: people(&DIRECTORS),
        seiyuu: Vec::new(),
        developers: studios.map(|studio| Feature { id: format!("ast{}", studio["id"]), name: name(studio), w: 1.0 }).collect(),
    }
}

pub fn entry(media: &Value, list: &List, trending: Option<i64>) -> Entry {
    Entry {
        source: Source::Anilist,
        languages: vec![list.language.into()],
        media: as_kind(convert(media), list.kind),
        votes: media["popularity"].as_i64(),
        // AniList uses 0 for a title without a score.
        rating: media["averageScore"].as_f64().filter(|score| *score > 0.0),
        trending,
        features: Some(features(media)),
    }
}

/// One page of the list activity of a user, with the newest first.
pub struct Activities {
    pub items: Vec<Value>,
    pub has_more: bool,
}

impl Sources {
    /// Sends a query and gives its data.
    async fn graphql(&self, query: &str, variables: Value, token: Option<&str>) -> std::result::Result<Value, Failure> {
        let mut builder = self.http.post(&self.config.anilist).header(header::ACCEPT, "application/json");
        if let Some(token) = token {
            builder = builder.bearer_auth(token);
        }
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
        let variables = json!({ "page": page, "type": list.kind_there, "formats": list.formats, "country": list.country });
        let mut data = self.graphql(&query, variables, None).await?;
        let has_more = data["Page"]["pageInfo"]["hasNextPage"] == true;
        let Value::Array(media) = data["Page"]["media"].take() else { return Ok((Vec::new(), false)) };
        Ok((media, has_more))
    }

    /// The features of titles by ID. One request can have at most `PAGE_SIZE` IDs.
    pub async fn anilist_features(&self, ids: &[&str]) -> std::result::Result<Vec<(String, Features)>, Failure> {
        let ids: Vec<u32> = ids.iter().filter_map(|id| id.parse().ok()).collect();
        let query = format!("query ($ids: [Int]) {{ Page(perPage: {PAGE_SIZE}) {{ media(id_in: $ids) {{ {TASTE_FIELDS} }} }} }}");
        let data = self.graphql(&query, json!({ "ids": ids }), None).await?;
        Ok(items(&data["Page"]["media"]).map(|media| (media["id"].to_string(), features(media))).collect())
    }

    /// The address of the AniList page that asks for the permission of the user. `None` means that
    /// the server has no keys.
    pub fn anilist_permission_url(&self, redirect: &str, state: &str) -> Option<String> {
        let (id, _) = self.config.anilist_keys.as_ref()?;
        let mut query = form_urlencoded::Serializer::new(String::new());
        query.append_pair("client_id", id).append_pair("redirect_uri", redirect);
        query.append_pair("response_type", "code").append_pair("state", state);
        Some(format!("{}/authorize?{}", self.config.anilist_sign_in, query.finish()))
    }

    /// Exchanges the code of the permission page for `access_token` and `expires_in`.
    pub async fn anilist_token(&self, code: &str, redirect: &str) -> std::result::Result<Value, Failure> {
        let (id, secret) = self.config.anilist_keys.as_ref().ok_or_else(|| Failure::Other("no AniList keys".into()))?;
        let body = json!({
            "grant_type": "authorization_code", "client_id": id, "client_secret": secret, "redirect_uri": redirect, "code": code,
        });
        let url = format!("{}/token", self.config.anilist_sign_in);
        request(self.http.post(url).header(header::ACCEPT, "application/json").json(&body)).await
    }

    /// The account of an access token.
    pub async fn anilist_viewer(&self, token: &str) -> std::result::Result<Value, Failure> {
        Ok(self.graphql(VIEWER_QUERY, json!({}), Some(token)).await?["Viewer"].take())
    }

    /// `since` is a time in seconds.
    pub async fn anilist_activities(
        &self,
        user: i64,
        page: usize,
        since: Option<i64>,
        token: Option<&str>,
    ) -> std::result::Result<Activities, Failure> {
        let mut variables = json!({ "userId": user, "page": page, "perPage": PAGE_SIZE });
        if let Some(since) = since {
            variables["createdAtGreater"] = json!(since);
        }
        let mut data = self.graphql(ACTIVITY_QUERY, variables, token).await?;
        let has_more = data["Page"]["pageInfo"]["hasNextPage"] == true;
        let items = data["Page"]["activities"].as_array_mut().map(std::mem::take).unwrap_or_default();
        Ok(Activities { items, has_more })
    }

    async fn anilist(&self, variables: Value) -> Result<Vec<Value>> {
        let body = json!({ "query": QUERY, "variables": variables });
        let answer = self.post(&self.config.anilist, &body).await?;
        Ok(items(&answer["data"]["Page"]["media"]).map(convert).collect())
    }

    pub async fn search_anilist(&self, kind: &str, query: &str) -> Result<Vec<Value>> {
        let mut variables = variables(kind);
        variables["search"] = json!(query);
        let found = self.anilist(variables).await?;
        // The manga search also finds novels.
        let found = found.into_iter().filter(|media| kind != "manga" || media["type"] == "manga");
        Ok(found.map(|media| as_kind(media, kind)).collect())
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
        Ok(self.anilist(variables).await?.into_iter().map(|media| as_kind(media, kind)).collect())
    }
}
