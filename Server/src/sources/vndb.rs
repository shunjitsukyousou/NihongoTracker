//! Visual novels and their characters from the VNDB Kana API.
use std::collections::HashSet;

use serde_json::{json, Value};

use super::{description, items, text, title, year, Sources};
use crate::error::Result;

const FIELDS: &str = "olang,titles.lang,titles.title,titles.latin,aliases,released,description,image.url,image.sexual,\
    screenshots.url,screenshots.thumbnail,screenshots.dims,screenshots.sexual,screenshots.violence,screenshots.votecount";
const CHARACTER_FIELDS: &str = "name,original,image.url,image.sexual,image.votecount,description,age,height,birthday,\
    blood_type,vns.id,vns.role,vns.spoiler";
const SEARCH_RESULTS: usize = 20;
pub const PAGE_SIZE: usize = 50;
const CHARACTER_PAGE_SIZE: usize = 100;
const CHARACTER_PAGES: usize = 5;
const MAX_SCREENSHOTS: usize = 12;
const MAX_CHARACTER_DESCRIPTION: usize = 5000;
const ROLES: [&str; 4] = ["main", "primary", "side", "appears"];

pub fn is_vn_id(id: &str) -> bool {
    id.strip_prefix('v').is_some_and(|id| !id.is_empty() && id.bytes().all(|byte| byte.is_ascii_digit()))
}

/// VNDB rates images from 0 to 2. An image without votes counts as adult.
fn is_adult_image(image: &Value) -> bool {
    image["votecount"].as_i64().unwrap_or(0) == 0 || image["sexual"].as_f64().unwrap_or(2.0) >= 1.0
}

fn screenshots(vn: &Value) -> Vec<Value> {
    let shots = items(&vn["screenshots"]).take(MAX_SCREENSHOTS);
    let convert = |shot: &Value| {
        json!({
            "url": shot["url"],
            "thumbnailUrl": shot["thumbnail"],
            "width": shot["dims"][0],
            "height": shot["dims"][1],
            "isAdult": is_adult_image(shot) || shot["violence"].as_f64().unwrap_or(0.0) >= 1.5,
        })
    };
    shots.map(convert).collect()
}

/// The first safe screenshot, preferably a wide one.
fn banner(screenshots: &[Value]) -> Option<&Value> {
    let size = |shot: &Value, side: &str| shot[side].as_i64().unwrap_or(0);
    let mut safe = screenshots.iter().filter(|shot| shot["isAdult"] == false);
    let wide = safe.clone().find(|shot| size(shot, "width") >= 640.max(size(shot, "height")));
    wide.or_else(|| safe.next()).map(|shot| &shot["url"])
}

pub fn convert(vn: &Value, is_adult: bool) -> Value {
    let name = |language: &Value| items(&vn["titles"]).find(|title| title["lang"] == *language);
    let original = name(&vn["olang"]);
    let english = name(&json!("en"));
    let shots = screenshots(vn);
    title(json!({
        "contentId": vn["id"],
        "type": "vn",
        "title": {
            "contentTitleNative": original.or(english).map_or(&vn["id"], |title| &title["title"]),
            "contentTitleRomaji": original.map(|title| &title["latin"]),
            "contentTitleEnglish": english.map(|title| &title["title"]),
        },
        "contentImage": vn["image"]["url"],
        "coverImage": banner(&shots),
        "screenshots": shots,
        "description": description(text(vn, "description"), "eng"),
        "synonyms": items(&vn["aliases"]).collect::<Vec<_>>(),
        "isAdult": is_adult,
        "isAdultImage": vn["image"]["sexual"].as_f64().unwrap_or(0.0) >= 1.0,
        "releaseYear": year(text(vn, "released")),
    }))
}

/// Removes the formatting. The `[spoiler]` tags stay, so the page can hide these parts.
fn plain_text(raw: &str) -> String {
    const TAGS: [&str; 8] = ["b", "i", "u", "s", "quote", "raw", "code", "url"];
    let mut text = String::with_capacity(raw.len());
    let mut rest = raw;
    while let Some(start) = rest.find('[') {
        text.push_str(&rest[..start]);
        rest = &rest[start..];
        let Some(end) = rest.find(']') else { break };
        let tag = rest[1..end].to_ascii_lowercase();
        let is_link = tag.starts_with("url=") && rest[end..].to_ascii_lowercase().contains("[/url]");
        if is_link || TAGS.contains(&tag.strip_prefix('/').unwrap_or(&tag)) {
            rest = &rest[end + 1..];
        } else {
            text.push('[');
            rest = &rest[1..];
        }
    }
    text.push_str(rest);
    while text.contains("\n\n\n") {
        text = text.replace("\n\n\n", "\n\n");
    }
    text.trim().chars().take(MAX_CHARACTER_DESCRIPTION).collect()
}

/// A character as the page of one VN shows it. `None` means that it is not in this VN.
pub fn convert_character(character: &Value, vn_id: &str) -> Option<Value> {
    // VNDB repeats a link for each release. The most important role and the lowest spoiler count.
    let links = || items(&character["vns"]).filter(|link| link["id"] == vn_id);
    let role = links().filter_map(|link| ROLES.iter().position(|role| link["role"] == *role)).min()?;
    let spoiler = links().filter_map(|link| link["spoiler"].as_i64()).min().unwrap_or(2);
    let image = &character["image"];
    let about = text(character, "description").map(plain_text).filter(|text| !text.is_empty());
    Some(json!({
        "characterId": character["id"],
        "name": character["name"],
        "original": character["original"],
        "image": image["url"],
        "isAdultImage": image.is_object() && is_adult_image(image),
        "role": ROLES[role],
        "spoiler": spoiler,
        "description": about,
        "age": character["age"],
        "height": character["height"],
        "birthMonth": character["birthday"][0],
        "birthDay": character["birthday"][1],
        "bloodType": text(character, "blood_type").map(str::to_uppercase),
    }))
}

fn any_id(ids: &[&str]) -> Value {
    let mut filters: Vec<Value> = ids.iter().map(|id| json!(["id", "=", id])).collect();
    if filters.len() == 1 {
        return filters.remove(0);
    }
    filters.insert(0, json!("or"));
    json!(filters)
}

impl Sources {
    async fn vndb(&self, path: &str, body: &Value) -> Result<Value> {
        self.post(&format!("{}/{path}", self.config.vndb), body).await
    }

    async fn vns(&self, body: Value) -> Result<Vec<Value>> {
        let found = self.vndb("vn", &body).await?;
        let vns: Vec<&Value> = items(&found["results"]).collect();
        let ids: Vec<&str> = vns.iter().filter_map(|vn| vn["id"].as_str()).collect();
        if ids.is_empty() {
            return Ok(Vec::new());
        }
        // A VN is adult when one of its releases is adult. Only a filter can tell this.
        let is_adult = json!(["release", "=", ["or", ["has_ero", "=", 1], ["minage", ">=", 18]]]);
        let filters = json!(["and", any_id(&ids), is_adult]);
        let adult = self.vndb("vn", &json!({ "filters": filters, "results": ids.len() })).await?;
        let adult: HashSet<&str> = items(&adult["results"]).filter_map(|vn| vn["id"].as_str()).collect();
        Ok(vns.iter().map(|vn| convert(vn, vn["id"].as_str().is_some_and(|id| adult.contains(id)))).collect())
    }

    /// Searches visual novels with a Japanese release.
    pub async fn search_vndb(&self, query: &str) -> Result<Vec<Value>> {
        let filters = json!(["and", ["search", "=", query], ["release", "=", ["lang", "=", "ja"]]]);
        self.vns(json!({ "filters": filters, "fields": FIELDS, "sort": "searchrank", "results": SEARCH_RESULTS })).await
    }

    /// Reads visual novels by ID. One request can have at most `PAGE_SIZE` IDs.
    pub async fn vndb_titles(&self, ids: &[&str]) -> Result<Vec<Value>> {
        let ids: Vec<&str> = ids.iter().copied().filter(|id| is_vn_id(id)).collect();
        if ids.is_empty() {
            return Ok(Vec::new());
        }
        self.vns(json!({ "filters": any_id(&ids), "fields": FIELDS, "results": ids.len() })).await
    }

    /// The characters of a VN. The main ones come first.
    pub async fn vndb_characters(&self, vn_id: &str) -> Result<Vec<Value>> {
        let mut characters = Vec::new();
        for page in 1..=CHARACTER_PAGES {
            let body = json!({
                "filters": ["vn", "=", ["id", "=", vn_id]],
                "fields": CHARACTER_FIELDS,
                "results": CHARACTER_PAGE_SIZE,
                "page": page,
            });
            let found = self.vndb("character", &body).await?;
            characters.extend(items(&found["results"]).filter_map(|item| convert_character(item, vn_id)));
            if found["more"] != true {
                break;
            }
        }
        characters.sort_by_key(|character| {
            let number = character["characterId"].as_str().and_then(|id| id.get(1..)?.parse::<u64>().ok());
            let role = ROLES.iter().position(|role| character["role"] == *role);
            (role, character["spoiler"].as_i64(), number)
        });
        Ok(characters)
    }
}
