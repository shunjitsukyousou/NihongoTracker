//! Browse for visual novels. VNDB answers, so the page finds all VNs and not only the popular ones. The
//! difficulty comes from the last list of Jiten on this computer, so no request waits for Jiten.
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::{RawQuery, State};
use axum::Json;
use chrono::{Datelike, Utc};
use serde_json::{json, Value};

use super::discover::{languages_of, list, with_covers, MAX_QUERY};
use super::params::Params;
use super::App;
use crate::browse::{readers, POPULAR_DAYS};
use crate::catalogue::{Snapshot, VnDifficulties};
use crate::error::{ApiError, Result};
use crate::library::texts_to_ask;
use crate::media::release_year;
use crate::sources::vn_search::{Kind, Order, Wanted};
use crate::sources::vndb::PAGE_SIZE;
use crate::taste::VN_GENRES;
use crate::user::hides_adult;
use crate::xp::round;

const KEEP: Duration = Duration::from_secs(10 * 60);
const MAX_VALUES: usize = 20;
const MAX_PAGE: usize = 100;
/// A search with a difficulty reads this many pages, because most results of a text have no difficulty.
const MAX_SEARCHED_PAGE: usize = 5;
const SUGGESTED: usize = 12;
const VOICED: [&str; 4] = ["none", "ero", "partial", "full"];
/// The names of the levels, with the lowest and the highest difficulty.
const LEVELS: [(&str, f64, f64); 4] =
    [("beginner", 0.0, 2.0), ("intermediate", 2.0, 3.0), ("advanced", 3.0, 4.0), ("expert", 4.0, 5.0)];

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Sort {
    Order(Order),
    Trending,
    Easiest,
    Hardest,
}

fn sort_of(params: &Params, has_text: bool) -> Sort {
    match params.one("sort") {
        Some("popular") => Sort::Order(Order::Votes),
        Some("rated") => Sort::Order(Order::Rating),
        Some("newest") => Sort::Order(Order::Newest),
        Some("trending") => Sort::Trending,
        Some("easiest") => Sort::Easiest,
        Some("hardest") => Sort::Hardest,
        _ if has_text => Sort::Order(Order::Relevance),
        _ => Sort::Order(Order::Votes),
    }
}

/// A page keeps the names of tags in its address, because the page of a title has only names.
async fn tag_id(app: &App, catalogue: &Snapshot, name: &str) -> Result<Option<String>> {
    if Kind::Tag.is_id(name) {
        return Ok(Some(name.into()));
    }
    let tags = catalogue.of(&["vn"]).filter_map(|entry| entry.features.as_ref()).flat_map(|features| &features.tags);
    if let Some(tag) = tags.into_iter().find(|tag| tag.name == name) {
        return Ok(Some(tag.id.clone()));
    }
    let found = options(app, Kind::Tag, name, true).await?;
    let same = found.iter().find(|tag| tag["name"].as_str().is_some_and(|known| known.eq_ignore_ascii_case(name)));
    Ok(same.and_then(|tag| tag["id"].as_str()).map(String::from))
}

/// Reads the values of all kinds. `None` means that a wanted tag does not exist, so no VN has it.
async fn values_of(app: &App, catalogue: &Snapshot, params: &Params) -> Result<Option<Vec<(Kind, String, bool)>>> {
    let mut values = Vec::new();
    for kind in Kind::ALL {
        for is_wanted in [true, false] {
            let name = if is_wanted { kind.name().to_string() } else { format!("not-{}", kind.name()) };
            // A name of a tag can have a comma.
            let given = params.one(&name).unwrap_or_default().split('|').map(str::trim).filter(|value| !value.is_empty());
            for value in given.take(MAX_VALUES) {
                if kind == Kind::Tag {
                    match tag_id(app, catalogue, value).await? {
                        Some(id) => values.push((kind, id, is_wanted)),
                        None if is_wanted => return Ok(None),
                        None => {}
                    }
                } else if kind.is_id(value) {
                    values.push((kind, value.into(), is_wanted));
                } else {
                    return Err(ApiError::invalid(format!("Invalid {name}")));
                }
            }
        }
    }
    Ok(Some(values))
}

/// The VNs with a difficulty in one of the levels, in the order of the sort. VNDB cannot sort them, so the
/// votes, ratings, and years come from the catalogue. VNs that it does not have come last.
fn known_vns<'a>(difficulties: &'a VnDifficulties, catalogue: &Snapshot, sort: Sort, levels: &[(f64, f64)]) -> Vec<&'a str> {
    let fits = |difficulty: f64| levels.is_empty() || levels.iter().any(|(low, high)| (*low..=*high).contains(&difficulty));
    let mut known: Vec<(f64, f64, u64, &str)> = Vec::new();
    for (id, (difficulty, place)) in difficulties {
        let entry = catalogue.get("vn", id);
        let first = match sort {
            Sort::Trending => match place {
                Some(place) => *place as f64,
                None => continue,
            },
            Sort::Easiest => *difficulty,
            Sort::Hardest => -*difficulty,
            Sort::Order(Order::Rating) => -entry.and_then(|entry| entry.rating).unwrap_or(0.0),
            Sort::Order(Order::Newest) => -entry.and_then(|entry| release_year(&entry.media)).unwrap_or(0) as f64,
            Sort::Order(_) => 0.0,
        };
        if fits(*difficulty) {
            let number = id[1..].parse().unwrap_or(u64::MAX);
            known.push((first, -catalogue.popularity("vn", id), number, id));
        }
    }
    known.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.total_cmp(&b.1)).then(a.2.cmp(&b.2)));
    known.into_iter().map(|(.., id)| id).collect()
}

pub async fn browse(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let languages = languages_of(&app, &params)?;
    let text: String = params.one("q").map(str::trim).unwrap_or_default().chars().take(MAX_QUERY).collect();
    let catalogue = app.library.catalogue.snapshot();
    let Some(values) = values_of(&app, &catalogue, &params).await? else {
        return Ok(Json(json!({ "page": 1, "hasMore": false, "items": [] })));
    };
    let years = 1970..=i64::from(Utc::now().year()) + 10;
    let year = |name| params.one(name).and_then(|year| year.parse().ok()).filter(|year| years.contains(year));
    let (mut from_year, mut to_year) = (year("from"), year("to"));
    if from_year.zip(to_year).is_some_and(|(from, to)| from > to) {
        (from_year, to_year) = (to_year, from_year);
    }
    let place = |name: &str| VOICED.iter().position(|known| *known == name).map(|place| place as i64 + 1);
    let wanted = Wanted {
        texts: if text.is_empty() { Vec::new() } else { texts_to_ask(&text, &languages) },
        values,
        lengths: list(&params, "length").into_iter().filter_map(|length| length.parse().ok()).filter(|length| (1..=5).contains(length)).collect(),
        voiced: list(&params, "voiced").into_iter().filter_map(place).collect(),
        from_year,
        to_year,
        is_adult: match params.one("age") {
            Some("adult") => Some(true),
            Some("all") => Some(false),
            _ => hides_adult(&app.store()).then_some(false),
        },
        languages,
    };
    let chosen = list(&params, "levels");
    let levels: Vec<(f64, f64)> =
        LEVELS.iter().filter(|(name, ..)| chosen.contains(name)).map(|(_, low, high)| (*low, *high)).collect();
    let sort = sort_of(&params, !text.is_empty());
    let page = params.count("page", 1).clamp(1, MAX_PAGE);
    let difficulties = app.library.catalogue.vn_difficulties();
    let needs_jiten = !levels.is_empty() || !matches!(sort, Sort::Order(_));
    let order = match sort {
        Sort::Order(order) => order,
        _ if text.is_empty() => Order::Votes,
        _ => Order::Relevance,
    };

    let mut chunk = Vec::new();
    let mut has_more_known = false;
    if needs_jiten {
        let known = known_vns(&difficulties, &catalogue, sort, &levels);
        if text.is_empty() {
            let start = (page - 1) * PAGE_SIZE;
            chunk = known.iter().skip(start).take(PAGE_SIZE).copied().collect();
            has_more_known = known.len() > start + PAGE_SIZE;
            if chunk.is_empty() {
                return Ok(Json(json!({ "page": page, "hasMore": false, "items": [] })));
            }
        } else {
            chunk = known;
        }
    }
    let is_search = !text.is_empty();
    let ids = (needs_jiten && !is_search).then_some(chunk.as_slice());
    let asked = if ids.is_some() { 1 } else { page };
    let key = format!("vns:{wanted:?}:{order:?}:{asked}:{ids:?}");
    let answer = match app.library.vn_answers.get(&key) {
        Some(answer) => answer,
        None => {
            let (found, more) = app.library.sources.find_vns(&wanted, order, asked, ids).await?;
            let answer = Arc::new(json!({ "items": found, "more": more }));
            app.library.vn_answers.set(key, answer.clone(), KEEP);
            answer
        }
    };
    let mut found = answer["items"].as_array().cloned().unwrap_or_default();
    let id_of = |item: &Value| item["contentId"].as_str().unwrap_or_default().to_string();
    if needs_jiten {
        let places: HashMap<&str, usize> = chunk.iter().enumerate().map(|(place, id)| (*id, place)).collect();
        found.retain(|item| places.contains_key(id_of(item).as_str()));
        if !matches!(sort, Sort::Order(_)) {
            found.sort_by_key(|item| places.get(id_of(item).as_str()).copied());
        }
    }
    let has_more = match ids {
        Some(_) => has_more_known,
        None => answer["more"] == true && page < if needs_jiten { MAX_SEARCHED_PAGE } else { MAX_PAGE },
    };
    let store = app.store();
    let since = Utc::now() - chrono::Duration::days(POPULAR_DAYS);
    for item in &mut found {
        let id = id_of(item);
        item["jitenDifficulty"] = json!(difficulties.get(&id).map(|(difficulty, _)| difficulty));
        item["genres"] = json!([]);
        item["readers"] = json!(readers(&store, &id, since));
        // The page shows five stars, and VNDB gives 10 to 100.
        item["rating"] = json!(item["rating"].as_f64().map(|rating| round(rating / 20.0, 10.0)));
    }
    Ok(with_covers(&store, json!({ "page": page, "hasMore": has_more, "items": found })))
}

async fn options(app: &App, kind: Kind, query: &str, with_adult: bool) -> Result<Vec<Value>> {
    let key = format!("options:{kind:?}:{with_adult}:{}", query.to_lowercase());
    if let Some(known) = app.library.vn_answers.get(&key) {
        return Ok(known.as_array().cloned().unwrap_or_default());
    }
    let found = app.library.sources.vn_options(kind, query, with_adult).await?;
    app.library.vn_answers.set(key, Arc::new(json!(found)), KEEP);
    Ok(found)
}

/// The values of a kind that the most popular VNs have. Tags are only the ones that work as genres, because
/// the most common tags say little.
fn suggested(catalogue: &Snapshot, kind: Kind) -> Vec<(String, String)> {
    let mut counts: HashMap<&str, (usize, &str)> = HashMap::new();
    for features in catalogue.of(&["vn"]).filter_map(|entry| entry.features.as_ref()) {
        let values = match kind {
            Kind::Tag => &features.tags,
            Kind::Developer => &features.developers,
            Kind::Writer => &features.writers,
            Kind::Trait => continue,
        };
        for value in values.iter().filter(|value| kind != Kind::Tag || VN_GENRES.contains(&value.name.as_str())) {
            counts.entry(&value.id).or_insert((0, &value.name)).0 += 1;
        }
    }
    let mut counts: Vec<(&str, (usize, &str))> = counts.into_iter().collect();
    counts.sort_by(|a, b| b.1 .0.cmp(&a.1 .0).then(a.0.cmp(b.0)));
    counts.into_iter().take(SUGGESTED).map(|(id, (_, name))| (id.into(), name.into())).collect()
}

/// The values that the page offers for a filter. Without a text, they are the most common ones.
pub async fn list_options(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let wanted = params.one("kind");
    let kind = Kind::ALL.into_iter().find(|kind| wanted == Some(kind.name())).ok_or_else(|| ApiError::invalid("Invalid kind"))?;
    let text: String = params.one("q").map(str::trim).unwrap_or_default().chars().take(MAX_QUERY).collect();
    let with_adult = !hides_adult(&app.store()) || params.one("age") == Some("adult");
    if !text.is_empty() {
        return Ok(Json(json!({ "items": options(&app, kind, &text, with_adult).await? })));
    }
    let common = suggested(&app.library.catalogue.snapshot(), kind);
    let named = || common.iter().map(|(id, name)| json!({ "id": id, "name": name, "group": null })).collect::<Vec<_>>();
    if matches!(kind, Kind::Tag | Kind::Trait) {
        return Ok(Json(json!({ "items": named() })));
    }
    // The catalogue has only the names in Latin letters.
    let ids: Vec<&str> = common.iter().map(|(id, _)| id.as_str()).collect();
    let key = format!("makers:{kind:?}:{ids:?}");
    let items = match app.library.vn_answers.get(&key) {
        Some(known) => known.as_array().cloned().unwrap_or_default(),
        None => match app.library.sources.vn_maker_options(kind, &ids).await {
            Ok(found) => {
                app.library.vn_answers.set(key, Arc::new(json!(found)), KEEP);
                found
            }
            Err(_) => named(),
        },
    };
    Ok(Json(json!({ "items": items })))
}
