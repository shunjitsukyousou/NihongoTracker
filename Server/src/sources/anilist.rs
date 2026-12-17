//! Anime, anime movies, manga, and light novels from AniList.
use chrono::{DateTime, Days, Duration, Months, NaiveDate, Utc};
use serde_json::{json, Value};

use super::{description, items, text, title, Sources};
use crate::error::Result;
use crate::log::date_text;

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

impl Sources {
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
