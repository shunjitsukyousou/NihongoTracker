//! Games from IGDB. It needs the keys of a Twitch app.
use std::sync::Mutex;
use std::time::{Duration, Instant};

use chrono::{DateTime, Datelike};
use serde_json::{json, Value};

use super::{description, items, send, text, title, Sources};
use crate::languages;
use crate::error::Result;

const ID_PREFIX: &str = "igdb-";
const FIELDS: &str = "name, url, game_type, category, cover.image_id, alternative_names.name, alternative_names.comment, \
    summary, platforms.name, genres.name, screenshots.image_id, language_supports.language.locale, \
    language_supports.language.name, first_release_date, release_dates.region, release_dates.release_region.region";
/// Main game, standalone expansion, remake, remaster, expanded game, and port.
const GAME_TYPES: [i64; 6] = [0, 4, 8, 9, 10, 11];
const JAPAN: i64 = 5;
const CHINA: i64 = 6;
const KOREA: i64 = 9;

/// The sign-in of Twitch, with the time when it ends.
#[derive(Default)]
pub struct Token(Mutex<Option<(String, Instant)>>);

/// Finds Japanese letters, or a word that marks the language of a title.
fn is_japanese(text: &Value) -> bool {
    let Some(text) = text.as_str() else { return false };
    let is_letter = |letter| matches!(letter, '\u{3040}'..='\u{30ff}' | '\u{4e00}'..='\u{9fff}');
    let lower = text.to_lowercase();
    text.chars().any(is_letter)
        || ["japanese", "jpn", "nihongo"].iter().any(|word| lower.contains(word))
        || lower.split(|letter: char| !letter.is_ascii_alphanumeric()).any(|word| word == "ja")
}

fn is_for_japan(game: &Value) -> bool {
    // Some games have no Japanese title or language, and the release is the only sign.
    let in_japan = |release: &Value| {
        let name = release["release_region"]["region"].as_str();
        release["region"] == JAPAN || name.is_some_and(|name| name.trim().eq_ignore_ascii_case("japan"))
    };
    if items(&game["release_dates"]).any(in_japan) {
        return true;
    }
    let languages: Vec<&Value> = items(&game["language_supports"]).map(|support| &support["language"]).collect();
    if !languages.is_empty() {
        return languages.iter().any(|language| is_japanese(&language["locale"]) || is_japanese(&language["name"]));
    }
    is_japanese(&game["name"]) || items(&game["alternative_names"]).any(has_japanese_name)
}

fn has_japanese_name(other: &Value) -> bool {
    is_japanese(&other["name"]) || is_japanese(&other["comment"])
}

/// Whether a game has a release or the text in another language than Japanese.
fn is_for(game: &Value, code: &str) -> bool {
    if code == languages::JAPANESE {
        return is_for_japan(game);
    }
    let region = match code {
        "zh" | "yue" => Some(CHINA),
        "ko" => Some(KOREA),
        _ => None,
    };
    let released = |release: &Value| region.is_some_and(|region| release["region"] == region);
    let names = languages::english_names(code);
    let supports = |language: &Value| {
        let locale = language["locale"].as_str().unwrap_or_default().to_lowercase();
        let name = language["name"].as_str().unwrap_or_default();
        locale.split(['-', '_']).next() == Some(code) || names.iter().any(|wanted| name.contains(wanted))
    };
    items(&game["release_dates"]).any(released)
        || items(&game["language_supports"]).any(|support| supports(&support["language"]))
}

/// `None` means that the game is not a game of its own in one of the languages. No language
/// accepts all games, for a title that the user already chose.
pub fn convert_for(game: &Value, wanted: &[String]) -> Option<Value> {
    let game_type = game["game_type"].as_i64().or_else(|| game["category"].as_i64())?;
    let is_wanted = wanted.is_empty() || wanted.iter().any(|code| is_for(game, code));
    if !GAME_TYPES.contains(&game_type) || !is_wanted {
        return None;
    }
    let image = |image: &Value, size: &str| {
        let id = image["image_id"].as_str()?;
        Some(format!("https://images.igdb.com/igdb/image/upload/t_{size}/{id}.jpg"))
    };
    let first_release = game["first_release_date"].as_i64().and_then(|seconds| DateTime::from_timestamp(seconds, 0));
    let names = |list: &Value| items(list).map(|item| item["name"].clone()).collect::<Vec<_>>();
    let japanese = items(&game["alternative_names"]).find(|other| has_japanese_name(other));
    Some(title(json!({
        "contentId": format!("{ID_PREFIX}{}", game["id"]),
        "title": {
            "contentTitleNative": japanese.map_or(&game["name"], |other| &other["name"]),
            "contentTitleEnglish": game["name"],
        },
        "contentImage": image(&game["cover"], "cover_big"),
        "coverImage": image(&game["screenshots"][0], "720p"),
        "description": description(text(game, "summary"), "eng"),
        "type": "game",
        "igdbUrl": text(game, "url"),
        "platforms": names(&game["platforms"]),
        "genres": names(&game["genres"]),
        "synonyms": names(&game["alternative_names"]),
        "isAdult": false,
        "releaseYear": first_release.map(|date| date.year()),
    })))
}

impl Sources {
    async fn igdb_token(&self, id: &str, secret: &str) -> Result<String> {
        let saved = || self.igdb_token.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some((token, _)) = saved().as_ref().filter(|(_, end)| *end > Instant::now()) {
            return Ok(token.clone());
        }
        let form = [("client_id", id), ("client_secret", secret), ("grant_type", "client_credentials")];
        let answer = send(self.http.post(&self.config.twitch).form(&form)).await?.unwrap_or_default();
        let token = answer["access_token"].as_str().unwrap_or_default().to_string();
        let keep = answer["expires_in"].as_u64().unwrap_or(0).saturating_sub(60);
        *saved() = Some((token.clone(), Instant::now() + Duration::from_secs(keep)));
        Ok(token)
    }

    async fn igdb(&self, query: String, wanted: &[String]) -> Result<Vec<Value>> {
        let Some((id, secret)) = &self.config.igdb_keys else { return Ok(Vec::new()) };
        let token = self.igdb_token(id, secret).await?;
        let request = self.http.post(format!("{}/games", self.config.igdb)).header("Client-ID", id).bearer_auth(token);
        let found = send(request.body(format!("{query}\nfields {FIELDS};"))).await?.unwrap_or_default();
        Ok(items(&found).filter_map(|game| convert_for(game, wanted)).collect())
    }

    pub async fn search_igdb(&self, query: &str, wanted: &[String]) -> Result<Vec<Value>> {
        let query = query.replace('\\', "\\\\").replace('"', "\\\"");
        self.igdb(format!("search \"{query}\";\nlimit 50;"), wanted).await
    }

    pub async fn igdb_game(&self, content_id: &str) -> Result<Option<Value>> {
        let id = content_id.strip_prefix(ID_PREFIX).and_then(|id| id.parse::<u64>().ok());
        let Some(id) = id else { return Ok(None) };
        Ok(self.igdb(format!("where id = {id};\nlimit 1;"), &[]).await?.into_iter().next())
    }

    /// Finds a game by the name in its address. The name can have only letters, digits, and hyphens.
    pub async fn igdb_game_by_name(&self, name: &str) -> Result<Option<Value>> {
        Ok(self.igdb(format!("where slug = \"{name}\";\nlimit 1;"), &[]).await?.into_iter().next())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_address_and_the_year_of_a_game() {
        let url = "https://www.igdb.com/games/shin-megami-tensei-persona-4";
        let game = json!({ "id": 9, "name": "Persona 4", "game_type": 0, "url": url, "first_release_date": 1215648000 });
        let found = convert_for(&game, &[]).unwrap();
        assert_eq!((&found["igdbUrl"], &found["releaseYear"]), (&json!(url), &json!(2008)));
    }

    #[test]
    fn keeps_games_of_the_wanted_language() {
        let chinese = json!({ "id": 1, "name": "Game", "game_type": 0,
            "language_supports": [{ "language": { "locale": "zh-CN", "name": "Chinese (Simplified)" } }] });
        let japanese = json!({ "id": 2, "name": "Game", "game_type": 0, "release_dates": [{ "region": JAPAN }] });
        let in_china = json!({ "id": 3, "name": "Game", "game_type": 0, "release_dates": [{ "region": CHINA }] });
        let (ja, zh) = (["ja".to_string()], ["zh".to_string()]);
        assert!(convert_for(&chinese, &zh).is_some());
        assert!(convert_for(&in_china, &zh).is_some());
        assert!(convert_for(&japanese, &zh).is_none());
        assert!(convert_for(&chinese, &ja).is_none());
        assert!(convert_for(&japanese, &ja).is_some());
        assert!(convert_for(&chinese, &[]).is_some(), "a chosen title has no language check");
    }
}
