//! TV shows from TVmaze. Its license requires a link to TVmaze, which the media page shows.
use std::collections::HashSet;

use serde_json::{json, Value};

use super::{description, items, text, title, year, Sources};
use crate::languages;
use crate::error::Result;

const ID_PREFIX: &str = "tvmaze-";

fn is_japanese(text: &str) -> bool {
    text.chars().any(|letter| matches!(letter, '\u{3040}'..='\u{30ff}' | '\u{3400}'..='\u{9fff}'))
}

fn plain_text(html: &str) -> String {
    let mut text = String::with_capacity(html.len());
    let mut rest = html;
    while let Some(start) = rest.find('<') {
        let Some(length) = rest[start..].find('>') else { break };
        text.push_str(&rest[..start]);
        rest = &rest[start + length + 1..];
    }
    text.push_str(rest);
    let entities =
        [("&quot;", "\""), ("&#39;", "'"), ("&#039;", "'"), ("&lt;", "<"), ("&gt;", ">"), ("&amp;", "&")];
    let text = entities.iter().fold(text, |text, (entity, letter)| text.replace(entity, letter));
    text.trim().to_string()
}

pub fn convert(show: &Value) -> Value {
    let name = show["name"].as_str().unwrap_or_default();
    let akas: Vec<&Value> = items(&show["_embedded"]["akas"]).collect();
    let episodes: Vec<&Value> = items(&show["_embedded"]["episodes"]).collect();
    let native = akas.iter().filter_map(|aka| aka["name"].as_str()).find(|name| is_japanese(name));
    let english = akas.iter().find(|aka| matches!(aka["country"]["code"].as_str(), Some("US" | "GB")));
    let seasons: HashSet<Option<i64>> = episodes.iter().map(|episode| episode["season"].as_i64()).collect();
    let first = |values: [&Value; 2]| values.into_iter().find(|value| !value.is_null()).cloned();
    title(json!({
        "contentId": format!("{ID_PREFIX}{}", show["id"]),
        "type": "tv show",
        "title": {
            "contentTitleNative": native.unwrap_or(name),
            "contentTitleRomaji": native.map(|_| name),
            "contentTitleEnglish": english.map(|aka| &aka["name"]),
        },
        "contentImage": first([&show["image"]["original"], &show["image"]["medium"]]),
        "description": description(text(show, "summary").map(plain_text).as_deref(), "eng"),
        "genres": items(&show["genres"]).collect::<Vec<_>>(),
        "releaseYear": year(text(show, "premiered")),
        "synonyms": akas.iter().filter_map(|aka| aka["name"].as_str()).filter(|aka| *aka != name).collect::<Vec<_>>(),
        "episodeDuration": first([&show["averageRuntime"], &show["runtime"]]),
        "episodes": (!episodes.is_empty()).then_some(episodes.len()),
        "seasons": (!episodes.is_empty()).then_some(seasons.len()),
        "isAdult": false,
        "originalLanguage": text(show, "language").and_then(languages::of_english_name),
    }))
}

/// The ID of a show at TVmaze.
pub fn show_id(content_id: &str) -> Option<u64> {
    content_id.strip_prefix(ID_PREFIX)?.parse().ok()
}

impl Sources {
    /// Searches shows in one of the languages. Other shows are not immersion in them.
    pub async fn search_tvmaze(&self, query: &str, wanted: &[String]) -> Result<Vec<Value>> {
        let url = format!("{}/search/shows", self.config.tvmaze);
        let found = self.get(&url, &[("q", query)]).await?.unwrap_or_default();
        let is_wanted = |show: &&Value| {
            wanted.iter().any(|code| {
                let names = languages::english_names(code);
                names.is_empty() || names.iter().any(|name| show["language"] == *name)
            })
        };
        Ok(items(&found).map(|item| &item["show"]).filter(is_wanted).map(convert).collect())
    }

    pub async fn tvmaze_show(&self, content_id: &str) -> Result<Option<Value>> {
        let Some(id) = show_id(content_id) else { return Ok(None) };
        let url = format!("{}/shows/{id}", self.config.tvmaze);
        let show = self.get(&url, &[("embed[]", "akas"), ("embed[]", "episodes")]).await?;
        Ok(show.as_ref().map(convert))
    }

    /// The numbers of the seasons, with the day of the first episode. A show that is gone has none.
    pub async fn tvmaze_seasons(&self, content_id: &str) -> Result<Vec<(i64, Option<String>)>> {
        let Some(id) = show_id(content_id) else { return Ok(Vec::new()) };
        let found = self.get(&format!("{}/shows/{id}/seasons", self.config.tvmaze), &[]).await?.unwrap_or_default();
        let season = |season: &Value| Some((season["number"].as_i64()?, text(season, "premiereDate").map(String::from)));
        Ok(items(&found).filter_map(season).collect())
    }
}
