//! Browse for anime. AniList answers, so the page finds all anime and not only the popular ones.
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::{RawQuery, State};
use axum::Json;
use serde_json::{json, Value};

use super::discover::{languages_of, list};
use super::live_browse::{text_of, values, years_of, Search, Sort, KEEP};
use super::params::Params;
use super::App;
use crate::error::{ApiError, Result};
use crate::library::texts_to_ask;
use crate::sources::anime_search::{Order, Wanted, EPISODES, FORMATS, GENRES, SEASONS, SOURCES};

const KEEP_TAGS: Duration = Duration::from_secs(24 * 60 * 60);
const MAX_OPTIONS: usize = 20;
const SUGGESTED: usize = 12;

fn order_of(sort: Sort, has_text: bool) -> Order {
    match sort {
        Sort::Popular => Order::Popular,
        Sort::Rated => Order::Rated,
        Sort::Newest => Order::Newest,
        Sort::Trending => Order::Trending,
        _ if has_text => Order::Relevance,
        _ => Order::Popular,
    }
}

fn studio_of(id: &str) -> Result<u32> {
    id.strip_prefix("ast").and_then(|id| id.parse().ok()).ok_or_else(|| ApiError::invalid("Invalid studios"))
}

/// The known values of a list in a request.
fn chosen(params: &Params, name: &str, known: impl Iterator<Item = &'static str>) -> Vec<&'static str> {
    let given = list(params, name);
    known.filter(|value| given.contains(value)).collect()
}

pub async fn browse(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let languages = languages_of(&app, &params)?;
    let text = text_of(&params);
    let mut studios = Vec::new();
    for (name, is_wanted) in [("studios", true), ("not-studios", false)] {
        for id in values(&params, name) {
            studios.push((studio_of(id)?, is_wanted));
        }
    }
    let tags = |name, is_wanted| values(&params, name).map(move |tag| (tag.to_string(), is_wanted));
    let (from_year, to_year) = years_of(&params);
    let wanted = Wanted {
        texts: if text.is_empty() { Vec::new() } else { texts_to_ask(&text, &languages) },
        tags: tags("tags", true).chain(tags("not-tags", false)).collect(),
        studios,
        formats: chosen(&params, "format", FORMATS.iter().map(|(name, _)| *name)),
        episodes: chosen(&params, "episodes", EPISODES.iter().map(|(name, ..)| *name)),
        sources: chosen(&params, "source", SOURCES.iter().map(|(name, ..)| *name)),
        season: SEASONS.into_iter().find(|season| params.one("season") == Some(season)),
        from_year,
        to_year,
        is_adult: params.one("age") == Some("adult"),
        languages,
    };
    let has_text = !text.is_empty();
    let search = Search {
        kind: "anime",
        params: &params,
        key: format!("{wanted:?}"),
        is_narrow: has_text || wanted.has_studio(),
        can_trend: true,
    };
    search.run(&app, async |sort, page, ids| app.library.sources.find_anime(&wanted, order_of(sort, has_text), page, ids).await).await
}

fn option(id: Option<&str>, name: &str) -> Value {
    json!({ "id": id, "name": name, "group": null })
}

/// The names that have a text. The ones that start with it come first.
fn matching<'a>(names: impl Iterator<Item = &'a str>, text: &str) -> Vec<&'a str> {
    let text = text.to_lowercase();
    let mut found: Vec<&str> = names.filter(|name| name.to_lowercase().contains(&text)).collect();
    found.sort_by_key(|name| !name.to_lowercase().starts_with(&text));
    found
}

/// Genres come before tags. All tags come in one request, and the server keeps them for a day, so typing asks
/// AniList nothing.
async fn tag_options(app: &App, text: &str, with_adult: bool) -> Result<Vec<Value>> {
    if text.is_empty() {
        return Ok(GENRES.iter().map(|genre| option(None, genre)).collect());
    }
    let answers = &app.library.browse_answers;
    let tags = match answers.get("anime-tags") {
        Some(tags) => tags,
        None => {
            let tags = Arc::new(json!(app.library.sources.anilist_tags().await?));
            answers.set("anime-tags".into(), tags.clone(), KEEP_TAGS);
            tags
        }
    };
    let allowed = tags.as_array().into_iter().flatten().filter(|tag| with_adult || tag[1] != true);
    let tags = matching(allowed.filter_map(|tag| tag[0].as_str()), text);
    let names = matching(GENRES.into_iter(), text).into_iter().chain(tags);
    Ok(names.take(MAX_OPTIONS).map(|name| option(None, name)).collect())
}

/// The studios of the catalogue, the ones with the most titles first.
fn known_studios(app: &App, text: &str) -> Vec<Value> {
    let catalogue = app.library.catalogue.snapshot();
    let mut counts: HashMap<(&str, &str), usize> = HashMap::new();
    for features in catalogue.of(&["anime"]).filter_map(|entry| entry.features.as_ref()) {
        for studio in &features.developers {
            *counts.entry((&studio.id, &studio.name)).or_default() += 1;
        }
    }
    let text = text.to_lowercase();
    let mut studios: Vec<_> = counts.into_iter().filter(|((_, name), _)| name.to_lowercase().contains(&text)).collect();
    studios.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    studios.into_iter().take(SUGGESTED).map(|((id, name), _)| option(Some(id), name)).collect()
}

/// The values that the page offers for a filter. Without a text, they are the most common ones. `known=true`
/// gives only studios of the catalogue, without a request to AniList.
pub async fn list_options(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let text = text_of(&params);
    let items = match params.one("kind") {
        Some("tags") => tag_options(&app, &text, params.one("age") == Some("adult")).await?,
        Some("studios") if text.is_empty() || params.one("known") == Some("true") => known_studios(&app, &text),
        Some("studios") => {
            let key = format!("anime-studios:{}", text.to_lowercase());
            match app.library.browse_answers.get(&key) {
                Some(known) => known.as_array().cloned().unwrap_or_default(),
                None => {
                    let found = app.library.sources.anilist_studios(&text).await?;
                    app.library.browse_answers.set(key, Arc::new(json!(found)), KEEP);
                    found
                }
            }
        }
        _ => return Err(ApiError::invalid("Invalid kind")),
    };
    Ok(Json(json!({ "items": items })))
}
