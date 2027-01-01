//! Browse for visual novels. VNDB answers, so the page finds all VNs and not only the popular ones.
use std::collections::HashMap;
use std::sync::Arc;

use axum::extract::{RawQuery, State};
use axum::Json;
use serde_json::{json, Value};

use super::discover::{languages_of, list};
use super::live_browse::{text_of, values, years_of, Search, Sort, KEEP};
use super::params::Params;
use super::App;
use crate::catalogue::Snapshot;
use crate::error::{ApiError, Result};
use crate::library::texts_to_ask;
use crate::sources::vn_search::{Kind, Order, Wanted};
use crate::taste::VN_GENRES;
use crate::user::hides_adult;

const SUGGESTED: usize = 12;
const VOICED: [&str; 4] = ["none", "ero", "partial", "full"];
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
    let mut chosen = Vec::new();
    for kind in Kind::ALL {
        for is_wanted in [true, false] {
            let name = if is_wanted { kind.name().to_string() } else { format!("not-{}", kind.name()) };
            for value in values(params, &name) {
                if kind == Kind::Tag {
                    match tag_id(app, catalogue, value).await? {
                        Some(id) => chosen.push((kind, id, is_wanted)),
                        None if is_wanted => return Ok(None),
                        None => {}
                    }
                } else if kind.is_id(value) {
                    chosen.push((kind, value.into(), is_wanted));
                } else {
                    return Err(ApiError::invalid(format!("Invalid {name}")));
                }
            }
        }
    }
    Ok(Some(chosen))
}

fn order_of(sort: Sort, has_text: bool) -> Order {
    match sort {
        Sort::Popular => Order::Votes,
        Sort::Rated => Order::Rating,
        Sort::Newest => Order::Newest,
        _ if has_text => Order::Relevance,
        _ => Order::Votes,
    }
}

pub async fn browse(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let languages = languages_of(&app, &params)?;
    let text = text_of(&params);
    let Some(values) = values_of(&app, &app.library.catalogue.snapshot(), &params).await? else {
        return Ok(Json(json!({ "page": 1, "hasMore": false, "items": [] })));
    };
    let (from_year, to_year) = years_of(&params);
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
    let has_text = !text.is_empty();
    let search = Search { kind: "vn", params: &params, key: format!("{wanted:?}"), is_narrow: has_text, can_trend: false };
    search.run(&app, async |sort, page, ids| app.library.sources.find_vns(&wanted, order_of(sort, has_text), page, ids).await).await
}

async fn options(app: &App, kind: Kind, query: &str, with_adult: bool) -> Result<Vec<Value>> {
    let key = format!("options:{kind:?}:{with_adult}:{}", query.to_lowercase());
    if let Some(known) = app.library.browse_answers.get(&key) {
        return Ok(known.as_array().cloned().unwrap_or_default());
    }
    let found = app.library.sources.vn_options(kind, query, with_adult).await?;
    app.library.browse_answers.set(key, Arc::new(json!(found)), KEEP);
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
    let text = text_of(&params);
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
    let items = match app.library.browse_answers.get(&key) {
        Some(known) => known.as_array().cloned().unwrap_or_default(),
        None => match app.library.sources.vn_maker_options(kind, &ids).await {
            Ok(found) => {
                app.library.browse_answers.set(key, Arc::new(json!(found)), KEEP);
                found
            }
            Err(_) => named(),
        },
    };
    Ok(Json(json!({ "items": items })))
}
