//! Visual novels and their characters from the VNDB Kana API.
use std::collections::{HashMap, HashSet};

use futures_util::future::try_join;
use reqwest::StatusCode;
use serde_json::{json, Value};

use super::{description, facts, items, named, request, text, title, with_originals, year, Failure, Related, Sources, Works};
use crate::languages;
use crate::makers;
use crate::catalogue::{Entry, Source};
use crate::error::Result;
use crate::media::{card, pick};
use crate::series::Node;
use crate::taste::{Feature, Features, MAX_TAGS, MIN_VN_VOTES};
use crate::xp::round;

const FIELDS: &str = "olang,titles.lang,titles.title,titles.latin,aliases,released,description,image.url,image.sexual,\
    screenshots.url,screenshots.thumbnail,screenshots.dims,screenshots.sexual,screenshots.violence,screenshots.votecount";
const CHARACTER_FIELDS: &str = "name,original,image.url,image.sexual,image.votecount,description,age,height,birthday,\
    blood_type,vns.id,vns.role,vns.spoiler";
const CATALOGUE_FIELDS: &str = "olang,titles.lang,titles.title,titles.latin,aliases,released,description,image.url,\
    image.sexual,votecount,rating,tags.id,tags.name,tags.category,tags.rating,tags.spoiler,tags.lie,developers.id,\
    developers.name,staff.id,staff.name,staff.role";
const CAST_FIELDS: &str = "va.staff.id,va.staff.name,va.character.vns.id,va.character.vns.role";
const MAKER_FIELDS: &str = "staff.id,staff.name,staff.original,staff.role,developers.id,developers.name,\
    developers.original,va.staff.id,va.staff.name,va.staff.original,va.character.id,va.character.name,\
    va.character.original,va.character.image.url,va.character.image.sexual,va.character.image.votecount,\
    va.character.vns.id,va.character.vns.role,va.character.vns.spoiler";
const RELATION_FIELDS: &str = "relations.id,relations.relation,relations.relation_official,relations.olang,\
    relations.titles.lang,relations.titles.title,relations.titles.latin,relations.image.url,relations.image.sexual";
const FACT_FIELDS: &str = "released,devstatus,length_minutes,votecount,rating,tags.id,tags.name,tags.category,tags.rating,\
    tags.spoiler,tags.lie,developers.id,developers.name,developers.original,staff.id,staff.name,staff.original,\
    staff.role,va.staff.id,va.staff.name,va.staff.original,va.character.vns.id,va.character.vns.role";
const SERIES_FIELDS: &str = "olang,released,titles.lang,titles.title,titles.latin,image.url,image.sexual,\
    relations.id,relations.relation,relations.relation_official";
const WORK_FIELDS: &str = "olang,released,titles.lang,titles.title,titles.latin,image.url,image.sexual,staff.id,staff.role,\
    staff.name,staff.original,va.staff.id,va.staff.name,va.staff.original,va.character.id,va.character.name,\
    va.character.original,va.character.vns.id,va.character.vns.role,va.character.vns.spoiler";
/// The most titles in one page of a person or a developer.
const WORKS: usize = 24;
const SEARCH_RESULTS: usize = 20;
pub const PAGE_SIZE: usize = 50;
const CHARACTER_PAGE_SIZE: usize = 100;
const CHARACTER_PAGES: usize = 5;
const MAX_SCREENSHOTS: usize = 12;
pub const MAX_CHARACTER_DESCRIPTION: usize = 5000;
/// Browse shows VNs of these languages only when they are the original language. Many Japanese VNs
/// have a Chinese translation, and they would hide the Chinese VNs.
const ORIGINAL_ONLY: [&str; 1] = ["zh"];
/// Few Chinese VNs have many votes.
const MIN_ORIGINAL_VOTES: i64 = 10;
/// The highest `voiced` of a release, which means fully voiced. The lowest is 1, not voiced.
pub const FULLY_VOICED: i64 = 4;
/// Votes on a tag go from -3 to 3.
const MIN_TAG_SCORE: f64 = 1.2;
const MAX_TAG_SCORE: f64 = 3.0;
const MAX_SEIYUU: usize = 12;
/// Tags that almost each VN has, or that describe the format. They say nothing about taste.
const NOT_A_TASTE: [&str; 21] = [
    "adv", "nvl", "kinetic novel", "multiple endings", "branching plot", "male protagonist", "female protagonist",
    "protagonist with a face", "protagonist with voice", "voiced heroines", "no sexual content", "sexual content",
    "only adult heroines", "high school student protagonist", "student protagonist", "pantsu", "mosaic censorship",
    "no censorship", "japanese", "heroine with sexual experience", "multiple heroines",
];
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

/// The titles of a VN. `id` is for a VN without a title.
pub fn names(vn: &Value, id: &Value) -> Value {
    let name = |language: &Value| items(&vn["titles"]).find(|title| title["lang"] == *language);
    let original = name(&vn["olang"]);
    let english = name(&json!("en"));
    json!({
        "contentTitleNative": original.or(english).map_or(id, |title| &title["title"]),
        "contentTitleRomaji": original.map(|title| &title["latin"]),
        "contentTitleEnglish": english.map(|title| &title["title"]),
    })
}

pub fn convert(vn: &Value, is_adult: bool) -> Value {
    let shots = screenshots(vn);
    title(json!({
        "contentId": vn["id"],
        "type": "vn",
        "title": names(vn, &vn["id"]),
        "contentImage": vn["image"]["url"],
        "coverImage": banner(&shots),
        "screenshots": shots,
        "description": description(text(vn, "description"), "eng"),
        "synonyms": items(&vn["aliases"]).collect::<Vec<_>>(),
        "isAdult": is_adult,
        "isAdultImage": vn["image"]["sexual"].as_f64().unwrap_or(0.0) >= 1.0,
        "releaseYear": year(text(vn, "released")),
        "originalLanguage": text(vn, "olang").and_then(languages::parse),
    }))
}

/// The names of the relations, equal to the ones of AniList where both have the same relation.
fn relation(code: &str) -> &'static str {
    match code {
        "seq" => "sequel",
        "preq" => "prequel",
        "set" => "same_setting",
        "alt" => "alternative",
        "char" => "character",
        "side" => "side_story",
        "par" => "parent",
        "ser" => "same_series",
        "fan" => "fandisc",
        "orig" => "original_game",
        _ => "other",
    }
}

/// A page shows the tags without a warning, so this leaves out small spoilers too.
fn facts_of(vn: &Value) -> Value {
    let mut vn = vn.clone();
    if let Some(tags) = vn["tags"].as_array_mut() {
        tags.retain(|tag| tag["spoiler"].as_f64().unwrap_or(0.0) == 0.0);
    }
    let mut features = features(&vn, Vec::new());
    let genres: Vec<String> = features.genres("vn").map(String::from).collect();
    features.tags.retain(|tag| !genres.contains(&tag.name));
    let status = match vn["devstatus"].as_i64() {
        Some(0) => Some("finished"),
        Some(1) => Some("in_development"),
        Some(2) => Some("cancelled"),
        _ => None,
    };
    let people = items(&vn["staff"]).chain(items(&vn["developers"])).chain(items(&vn["va"]).map(|voice| &voice["staff"]));
    let people = people.filter_map(|person| Some((text(person, "id")?.to_string(), text(person, "original"))));
    let facts = facts(features, json!({
        "genres": genres,
        "score": vn["rating"],
        "votes": vn["votecount"],
        "format": null,
        "status": status,
        "season": null,
        "year": year(vn["released"].as_str()),
        "source": null,
        "minutes": vn["length_minutes"],
        "characterDesigners": named(staff(&vn, "chardesign")),
        "artists": named(staff(&vn, "art")),
        "musicians": named(staff(&vn, "music")),
        "singers": named(staff(&vn, "songs")),
        "voices": named(actors(&vn)),
    }));
    with_originals(facts, people)
}

/// The related VNs of a VN, and its facts. VNDB has no recommendations of its users.
pub fn related(vn: &Value) -> Related {
    let relations = items(&vn["relations"]).map(|other| {
        let mut item = card(&convert(other, false));
        item["relation"] = json!(relation(other["relation"].as_str().unwrap_or_default()));
        item["isUnofficial"] = json!(other["relation_official"] == false);
        item
    });
    let facts = if vn.is_object() { facts_of(vn) } else { Value::Null };
    Related::new(relations.collect(), Vec::new(), facts)
}

/// The name of a role in the staff of a VN. The app calls the scenario writer a writer.
fn staff_role(code: &str) -> &str {
    match code {
        "scenario" => "Writer",
        "director" => "Director",
        "chardesign" => "Character design",
        "art" => "Art",
        "music" => "Music",
        "songs" => "Vocals",
        "translator" => "Translator",
        "editor" => "Editor",
        "qa" => "Quality assurance",
        other => other,
    }
}

fn credits<'a>(vn: &'a Value, person: &'a str) -> impl Iterator<Item = &'a Value> {
    items(&vn["staff"]).filter(move |member| member["id"] == person)
}

fn voiced<'a>(vn: &'a Value, person: &'a str) -> impl Iterator<Item = &'a Value> {
    items(&vn["va"]).filter(move |voice| voice["staff"]["id"] == person)
}

/// The characters that a person voices in a VN, without the ones that are a spoiler.
fn characters_of(vn: &Value, person: &str) -> Vec<Value> {
    let id = vn["id"].as_str().unwrap_or_default();
    let found = voiced(vn, person).filter_map(|voice| convert_character(&voice["character"], id));
    let mut names: Vec<Value> = Vec::new();
    for name in found.filter(|character| character["spoiler"] == 0).map(|character| makers::character_name(&character)) {
        if !names.contains(&name) {
            names.push(name);
        }
    }
    names
}

/// The different roles of a person in a VN. `staff` is any other work, so it shows only alone.
fn roles_of(vn: &Value, person: &str) -> Vec<String> {
    let mut roles: Vec<String> = Vec::new();
    for role in credits(vn, person).filter_map(|credit| credit["role"].as_str()).filter(|role| *role != "staff") {
        if !roles.iter().any(|known| known == staff_role(role)) {
            roles.push(staff_role(role).into());
        }
    }
    if voiced(vn, person).next().is_some() {
        roles.push("Voice actor".into());
    }
    if roles.is_empty() && credits(vn, person).next().is_some() {
        roles.push("Staff".into());
    }
    roles
}

/// The name that most VNs give a person. The main name of VNDB can be the real name behind a pen name.
fn usual_name<'a>(vns: &[&'a Value], person: &'a str) -> Option<&'a Value> {
    let mut names: Vec<(&Value, usize)> = Vec::new();
    for credit in vns.iter().filter_map(|vn| credits(vn, person).next().or(voiced(vn, person).next().map(|voice| &voice["staff"]))) {
        match names.iter_mut().find(|(known, _)| known["name"] == credit["name"]) {
            Some((_, count)) => *count += 1,
            None => names.push((credit, 1)),
        }
    }
    // The first name wins when two have the same number of VNs.
    names.into_iter().rev().max_by_key(|(_, count)| *count).map(|(credit, _)| credit)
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

fn person(value: &Value) -> Feature {
    let field = |name: &str| value[name].as_str().unwrap_or_default().to_string();
    Feature { id: field("id"), name: field("name"), w: 1.0 }
}

/// The makers of a VN for its record.
pub fn makers(vn: &Value) -> Vec<Value> {
    let mut found = Vec::new();
    let maker = |role: &str, value: &Value| {
        let field = |name: &str| value[name].as_str().unwrap_or_default();
        makers::maker(role, field("id"), field("name"), value["original"].as_str())
    };
    let mut add = |role: &str, value: &Value| makers::add(&mut found, maker(role, value));
    items(&vn["developers"]).for_each(|studio| add("studio", studio));
    for member in items(&vn["staff"]) {
        match member["role"].as_str() {
            Some("scenario") => add("writer", member),
            Some("director") => add("director", member),
            _ => {}
        }
    }
    for voice in items(&vn["va"]) {
        let mut actor = maker("voice", &voice["staff"]);
        let character = convert_character(&voice["character"], vn["id"].as_str().unwrap_or_default());
        let character = character.map(|character| pick(&character, &makers::OF_CHARACTER));
        actor["characters"] = character.into_iter().collect();
        makers::add(&mut found, actor);
    }
    found
}

/// The voice actors with the most important characters of a VN.
pub fn cast(vn: &Value) -> Vec<Feature> {
    let mut actors = actors(vn);
    actors.truncate(MAX_SEIYUU);
    actors
}

/// The voice actors of a VN. The ones of the main characters come first.
fn actors(vn: &Value) -> Vec<Feature> {
    let mut actors: Vec<(usize, Feature)> = Vec::new();
    for voice in items(&vn["va"]) {
        let links = items(&voice["character"]["vns"]).filter(|link| link["id"] == vn["id"]);
        let rank = links.filter_map(|link| ROLES.iter().position(|role| link["role"] == *role)).min().unwrap_or(ROLES.len());
        let actor = person(&voice["staff"]);
        match actors.iter_mut().find(|(_, known)| known.id == actor.id) {
            Some(known) => known.0 = known.0.min(rank),
            None => actors.push((rank, actor)),
        }
    }
    actors.sort_by_key(|(rank, _)| *rank);
    actors.into_iter().map(|(_, actor)| actor).collect()
}

/// The people with a role in a VN. VNDB repeats a person for each credit.
fn staff(vn: &Value, role: &str) -> Vec<Feature> {
    let mut found: Vec<Feature> = Vec::new();
    for member in items(&vn["staff"]).filter(|member| member["role"] == role).map(person) {
        if !found.iter().any(|known| known.id == member.id) {
            found.push(member);
        }
    }
    found
}

/// The features of a VN for the recommendations. Spoiler tags are not in it, because the app shows
/// features as reasons.
pub fn features(vn: &Value, seiyuu: Vec<Feature>) -> Features {
    let is_taste = |tag: &&Value| {
        matches!(tag["category"].as_str(), Some("cont" | "tech"))
            && !NOT_A_TASTE.contains(&tag["name"].as_str().unwrap_or_default().trim().to_lowercase().as_str())
            && tag["rating"].as_f64().unwrap_or(0.0) >= MIN_TAG_SCORE
            && tag["spoiler"].as_f64().unwrap_or(0.0) < 2.0
            && tag["lie"] != true
    };
    let tag = |tag: &Value| {
        let score = tag["rating"].as_f64().unwrap_or(0.0).min(MAX_TAG_SCORE);
        Feature { w: round(score / MAX_TAG_SCORE, 100.0), ..person(tag) }
    };
    let mut tags: Vec<Feature> = items(&vn["tags"]).filter(is_taste).map(tag).collect();
    tags.sort_by(|a, b| b.w.total_cmp(&a.w).then_with(|| a.id.cmp(&b.id)));
    tags.truncate(MAX_TAGS);
    Features {
        tags,
        writers: staff(vn, "scenario"),
        directors: staff(vn, "director"),
        seiyuu,
        developers: items(&vn["developers"]).map(person).collect(),
    }
}

/// VNs with a release in one of the languages.
fn released_in(languages: &[&str]) -> Value {
    let codes = languages.iter().flat_map(|code| languages::vndb_codes(code));
    json!(["release", "=", any(codes.map(|code| json!(["lang", "=", code])).collect())])
}

/// VNs that Browse shows for one of the languages.
pub(super) fn browsed_in(languages: &[&str]) -> Value {
    let (original, released): (Vec<&str>, Vec<&str>) = languages.iter().partition(|code| ORIGINAL_ONLY.contains(code));
    let codes = original.iter().flat_map(|code| languages::vndb_codes(code));
    let mut filters: Vec<Value> = codes.map(|code| json!(["olang", "=", code])).collect();
    if !released.is_empty() {
        filters.push(released_in(&released));
    }
    any(filters)
}

pub(super) fn has_voiced(level: i64) -> Value {
    json!(["release", "=", ["voiced", "=", level]])
}

/// A VN with a release for adults, or a VN without one.
pub(super) fn is_adult_release(is_adult: bool) -> Value {
    json!(["release", if is_adult { "=" } else { "!=" }, ["or", ["has_ero", "=", 1], ["minage", ">=", 18]]])
}

pub(super) fn any_id(ids: &[&str]) -> Value {
    any(ids.iter().map(|id| json!(["id", "=", id])).collect())
}

/// A filter with one condition needs no `or`.
pub(super) fn any(mut filters: Vec<Value>) -> Value {
    if filters.len() == 1 {
        return filters.remove(0);
    }
    filters.insert(0, json!("or"));
    json!(filters)
}

impl Sources {
    async fn vns(&self, body: Value) -> std::result::Result<Vec<Value>, Failure> {
        let found = self.vndb_query("vn", &body).await?;
        let vns: Vec<&Value> = items(&found["results"]).collect();
        let ids: Vec<&str> = vns.iter().filter_map(|vn| vn["id"].as_str()).collect();
        if ids.is_empty() {
            return Ok(Vec::new());
        }
        let adult = self.adult_vns(&ids).await?;
        Ok(vns.iter().map(|vn| convert(vn, vn["id"].as_str().is_some_and(|id| adult.contains(id)))).collect())
    }

    /// A VN is adult when one of its releases is adult. Only a filter can tell this.
    pub(super) async fn adult_vns(&self, ids: &[&str]) -> std::result::Result<HashSet<String>, Failure> {
        let filters = json!(["and", any_id(ids), is_adult_release(true)]);
        let adult = self.vndb_query("vn", &json!({ "filters": filters, "results": ids.len() })).await?;
        Ok(items(&adult["results"]).filter_map(|vn| vn["id"].as_str().map(String::from)).collect())
    }

    pub(super) async fn vndb_query(&self, path: &str, body: &Value) -> std::result::Result<Value, Failure> {
        request(self.http.post(format!("{}/{path}", self.config.vndb)).json(body)).await
    }

    /// Reads many VNs. VNDB refuses a request when its answer is too large, so two smaller requests
    /// then replace it.
    async fn vns_in_parts(&self, ids: &[&str], fields: &str) -> std::result::Result<Vec<Value>, Failure> {
        let mut parts = vec![ids];
        let mut found = Vec::new();
        while let Some(part) = parts.pop().filter(|part| !part.is_empty()) {
            let body = json!({ "filters": any_id(part), "fields": fields, "results": part.len() });
            match self.vndb_query("vn", &body).await {
                Err(failure) if failure.is(StatusCode::BAD_REQUEST) && part.len() > 1 => {
                    let (first, second) = part.split_at(part.len().div_ceil(2));
                    parts.extend([second, first]);
                }
                answer => found.extend(answer?["results"].as_array_mut().map(std::mem::take).unwrap_or_default()),
            }
        }
        Ok(found)
    }

    /// The makers of VNs by ID. VNs that VNDB does not know are not in the result.
    pub async fn vn_makers(&self, ids: &[&str]) -> std::result::Result<Vec<(String, Vec<Value>)>, Failure> {
        let vns = self.vns_in_parts(ids, MAKER_FIELDS).await?;
        Ok(vns.iter().filter_map(|vn| Some((vn["id"].as_str()?.to_string(), makers(vn)))).collect())
    }

    /// The best voicing of the releases of some VNs. A VN without this information is not in it.
    /// One request can have at most 100 IDs.
    pub async fn voicing(&self, ids: &[&str]) -> std::result::Result<HashMap<String, i64>, Failure> {
        let mut found = HashMap::new();
        let mut unknown = ids.to_vec();
        for level in (1..=FULLY_VOICED).rev() {
            if unknown.is_empty() {
                break;
            }
            let body = json!({ "filters": ["and", any_id(&unknown), has_voiced(level)], "results": unknown.len() });
            let answer = self.vndb_query("vn", &body).await?;
            found.extend(items(&answer["results"]).filter_map(|vn| Some((vn["id"].as_str()?.to_string(), level))));
            unknown.retain(|id| !found.contains_key(*id));
        }
        Ok(found)
    }

    /// The IDs of one page of VNs that Browse shows for a language, the most voted first, and
    /// whether more pages follow.
    pub async fn popular_vns(&self, page: usize, language: &str) -> std::result::Result<(Vec<String>, bool), Failure> {
        let votes = if ORIGINAL_ONLY.contains(&language) { MIN_ORIGINAL_VOTES } else { MIN_VN_VOTES };
        let body = json!({
            "filters": ["and", browsed_in(&[language]), ["votecount", ">=", votes]],
            "sort": "votecount", "reverse": true, "results": 100, "page": page,
        });
        let found = self.vndb_query("vn", &body).await?;
        let ids = items(&found["results"]).filter_map(|vn| vn["id"].as_str().map(String::from));
        Ok((ids.collect(), found["more"] == true))
    }

    /// Titles for the catalogue. They have no screenshots, because the page of a VN reads them.
    pub async fn vn_entries(&self, ids: &[&str]) -> std::result::Result<Vec<Entry>, Failure> {
        let ids: Vec<&str> = ids.iter().copied().filter(|id| is_vn_id(id)).collect();
        if ids.is_empty() {
            return Ok(Vec::new());
        }
        let vns = self.vns_in_parts(&ids, CATALOGUE_FIELDS).await?;
        let adult = self.adult_vns(&ids).await?;
        let casts = self.vns_in_parts(&ids, CAST_FIELDS).await?;
        let entry = |vn: &Value| {
            let cast = casts.iter().find(|other| other["id"] == vn["id"]).map(cast).unwrap_or_default();
            let features = features(vn, cast);
            let mut media = convert(vn, vn["id"].as_str().is_some_and(|id| adult.contains(id)));
            media["genres"] = features.genres("vn").collect();
            Entry {
                source: Source::Vndb,
                media,
                votes: vn["votecount"].as_i64(),
                rating: vn["rating"].as_f64(),
                trending: None,
                features: Some(features),
                languages: vec![languages::JAPANESE.into()],
                voiced: None,
            }
        };
        Ok(vns.iter().map(entry).collect())
    }

    /// Searches visual novels with a release in one of the languages.
    pub async fn search_vndb(&self, query: &str, languages: &[String]) -> Result<Vec<Value>> {
        let languages: Vec<&str> = languages.iter().map(String::as_str).collect();
        let filters = json!(["and", ["search", "=", query], released_in(&languages)]);
        self.vns(json!({ "filters": filters, "fields": FIELDS, "sort": "searchrank", "results": SEARCH_RESULTS })).await.map_err(Into::into)
    }

    /// Reads visual novels by ID. One request can have at most `PAGE_SIZE` IDs.
    pub async fn vndb_titles(&self, ids: &[&str]) -> std::result::Result<Vec<Value>, Failure> {
        let ids: Vec<&str> = ids.iter().copied().filter(|id| is_vn_id(id)).collect();
        if ids.is_empty() {
            return Ok(Vec::new());
        }
        self.vns(json!({ "filters": any_id(&ids), "fields": FIELDS, "results": ids.len() })).await
    }

    /// VNs with their relations for the page of a series. The relations of fans do not count.
    pub async fn vn_series(&self, ids: &[&str]) -> std::result::Result<Vec<(String, Node)>, Failure> {
        let vns = self.vns_in_parts(ids, SERIES_FIELDS).await?;
        let node = |vn: &Value| {
            let official = items(&vn["relations"]).filter(|other| other["relation_official"] != false);
            let relations = official.filter_map(|other| {
                Some((relation(other["relation"].as_str()?).to_string(), other["id"].as_str()?.to_string()))
            });
            // A VN without a date has a text such as `TBA`.
            let released = text(vn, "released").filter(|date| date.starts_with(|first: char| first.is_ascii_digit()));
            Node::new(card(&convert(vn, false)), released.map(String::from), relations)
        };
        Ok(vns.iter().filter_map(|vn| Some((vn["id"].as_str()?.to_string(), node(vn)))).collect())
    }

    pub async fn vndb_related(&self, vn_id: &str) -> std::result::Result<Related, Failure> {
        let fields = format!("{RELATION_FIELDS},{FACT_FIELDS}");
        let body = json!({ "filters": any_id(&[vn_id]), "fields": fields, "results": 1 });
        Ok(related(&self.vndb_query("vn", &body).await?["results"][0]))
    }

    /// The VNs of a person (`s5`) or a developer (`p5`). `None` means that VNDB does not know the ID.
    pub async fn vndb_works(&self, id: &str, page: usize) -> std::result::Result<Option<Works>, Failure> {
        let is_person = id.starts_with('s');
        // One person can have several names, and only one is the main one.
        let (path, wanted, field) = if is_person {
            ("staff", json!(["and", ["id", "=", id], ["ismain", "=", 1]]), "staff")
        } else {
            ("producer", json!(["id", "=", id]), "developer")
        };
        let maker = json!({ "filters": wanted, "fields": "name,original" });
        let vns = json!({
            "filters": [field, "=", ["id", "=", id]], "fields": WORK_FIELDS,
            "sort": "votecount", "reverse": true, "results": WORKS, "page": page,
        });
        let (maker, found) = try_join(self.vndb_query(path, &maker), self.vndb_query("vn", &vns)).await?;
        let vns: Vec<&Value> = items(&found["results"]).collect();
        let maker = usual_name(&vns, id).unwrap_or(&maker["results"][0]);
        let Some(name) = text(maker, "name") else { return Ok(None) };
        let ids: Vec<&str> = vns.iter().filter_map(|vn| vn["id"].as_str()).collect();
        let adult = if ids.is_empty() { HashSet::new() } else { self.adult_vns(&ids).await? };
        let title = |vn: &&Value| {
            let mut item = card(&convert(vn, vn["id"].as_str().is_some_and(|id| adult.contains(id))));
            item["year"] = json!(year(text(vn, "released")));
            item["roles"] = json!(roles_of(vn, id));
            item["characters"] = json!(characters_of(vn, id));
            item
        };
        Ok(Some(Works {
            name: name.into(),
            original: text(maker, "original").map(String::from),
            titles: vns.iter().map(title).collect(),
            has_more: found["more"] == true,
        }))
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
            let found = self.vndb_query("character", &body).await?;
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
