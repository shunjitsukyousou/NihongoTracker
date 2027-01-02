//! Browse for anime, manga, and light novels. AniList answers, so the page finds all titles and not only the
//! popular ones.
use std::collections::HashMap;
use std::future::Future;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::{Path, RawQuery, State};
use axum::Json;
use serde_json::{json, Value};

use super::discover::{languages_of, list};
use super::live_browse::{text_of, values, years_of, Search, Sort, KEEP};
use super::params::Params;
use super::App;
use crate::error::{ApiError, Result};
use crate::library::texts_to_ask;
use crate::sources::anilist_search::{
    Maker, Order, Wanted, EPISODES, FORMATS, GENRES, SEASONS, SOURCES, STATUSES, VOLUMES,
};
use crate::sources::Failure;
use crate::taste::ANILIST_TYPES;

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

/// Reads the type of an address.
fn kind_of(kind: &str) -> Result<&'static str> {
    ANILIST_TYPES.into_iter().find(|known| *known == kind).ok_or_else(|| ApiError::invalid("Invalid type"))
}

/// Anime have studios, and the other types have authors. The IDs are the ones of `makers::Id`.
fn makers_of(params: &Params, kind: &str) -> Result<Vec<(Maker, bool)>> {
    let (name, prefix) = if kind == "anime" { ("studios", "ast") } else { ("authors", "as") };
    let mut makers = Vec::new();
    for (name, is_wanted) in [(name.to_string(), true), (format!("not-{name}"), false)] {
        for value in values(params, &name) {
            let id = value.strip_prefix(prefix).and_then(|id| id.parse().ok());
            let id: u32 = id.ok_or_else(|| ApiError::invalid(format!("Invalid {name}")))?;
            makers.push((if kind == "anime" { Maker::Studio(id) } else { Maker::Author(id) }, is_wanted));
        }
    }
    Ok(makers)
}

/// The known values of a list in a request.
fn chosen(params: &Params, name: &str, known: impl Iterator<Item = &'static str>) -> Vec<&'static str> {
    let given = list(params, name);
    known.filter(|value| given.contains(value)).collect()
}

pub async fn browse(State(app): State<App>, Path(kind): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let kind = kind_of(&kind)?;
    let params = Params::new(query);
    let languages = languages_of(&app, &params)?;
    let text = text_of(&params);
    let tags = |name, is_wanted| values(&params, name).map(move |tag| (tag.to_string(), is_wanted));
    let (from_year, to_year) = years_of(&params);
    let is_anime = kind == "anime";
    let only_anime = |values: Vec<&'static str>| if is_anime { values } else { Vec::new() };
    let wanted = Wanted {
        kind,
        texts: if text.is_empty() { Vec::new() } else { texts_to_ask(&text, &languages) },
        tags: tags("tags", true).chain(tags("not-tags", false)).collect(),
        makers: makers_of(&params, kind)?,
        formats: only_anime(chosen(&params, "format", FORMATS.iter().map(|(name, _)| *name))),
        episodes: only_anime(chosen(&params, "episodes", EPISODES.iter().map(|(name, ..)| *name))),
        volumes: if is_anime { Vec::new() } else { chosen(&params, "volumes", VOLUMES.iter().map(|(name, ..)| *name)) },
        statuses: chosen(&params, "status", STATUSES.iter().map(|(name, ..)| *name)),
        sources: only_anime(chosen(&params, "source", SOURCES.iter().map(|(name, ..)| *name))),
        season: SEASONS.into_iter().find(|season| is_anime && params.one("season") == Some(season)),
        from_year,
        to_year,
        is_adult: params.one("age") == Some("adult"),
        languages,
    };
    let has_text = !text.is_empty();
    let search = Search {
        kind,
        params: &params,
        key: format!("{wanted:?}"),
        is_narrow: has_text || wanted.has_maker(),
        can_trend: true,
    };
    search.run(&app, async |sort, page, ids| app.library.sources.find_on_anilist(&wanted, order_of(sort, has_text), page, ids).await).await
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
    let tags = match answers.get("anilist-tags") {
        Some(tags) => tags,
        None => {
            let tags = Arc::new(json!(app.library.sources.anilist_tags().await?));
            answers.set("anilist-tags".into(), tags.clone(), KEEP_TAGS);
            tags
        }
    };
    let allowed = tags.as_array().into_iter().flatten().filter(|tag| with_adult || tag[1] != true);
    let tags = matching(allowed.filter_map(|tag| tag[0].as_str()), text);
    let names = matching(GENRES.into_iter(), text).into_iter().chain(tags);
    Ok(names.take(MAX_OPTIONS).map(|name| option(None, name)).collect())
}

/// The makers of the catalogue for a type, the ones with the most titles first.
fn known_makers(app: &App, kind: &str, text: &str) -> Vec<(String, String)> {
    let catalogue = app.library.catalogue.snapshot();
    let mut counts: HashMap<(&str, &str), usize> = HashMap::new();
    let kinds = [kind];
    for features in catalogue.of(&kinds).filter_map(|entry| entry.features.as_ref()) {
        for maker in if kind == "anime" { &features.developers } else { &features.writers } {
            *counts.entry((&maker.id, &maker.name)).or_default() += 1;
        }
    }
    let text = text.to_lowercase();
    let mut makers: Vec<_> = counts.into_iter().filter(|((_, name), _)| name.to_lowercase().contains(&text)).collect();
    makers.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    makers.into_iter().take(SUGGESTED).map(|((id, name), _)| (id.into(), name.into())).collect()
}

/// Gives the answer that the server kept, or asks AniList.
async fn kept(
    app: &App,
    key: String,
    ask: impl Future<Output = std::result::Result<Vec<Value>, Failure>>,
) -> std::result::Result<Vec<Value>, Failure> {
    let answers = &app.library.browse_answers;
    if let Some(known) = answers.get(&key) {
        return Ok(known.as_array().cloned().unwrap_or_default());
    }
    let found = ask.await?;
    answers.set(key, Arc::new(json!(found)), KEEP);
    Ok(found)
}

async fn maker_options(app: &App, kind: &str, text: &str, only_known: bool) -> Result<Vec<Value>> {
    let sources = &app.library.sources;
    let is_anime = kind == "anime";
    if !text.is_empty() && !only_known {
        let key = format!("anilist-makers:{is_anime}:{}", text.to_lowercase());
        return Ok(if is_anime {
            kept(app, key, sources.anilist_studios(text)).await?
        } else {
            kept(app, key, sources.anilist_authors(text)).await?
        });
    }
    let known = known_makers(app, kind, text);
    if !is_anime && text.is_empty() {
        // The catalogue has only the names in Latin letters.
        let ids: Vec<&str> = known.iter().map(|(id, _)| id.as_str()).collect();
        if let Ok(named) = kept(app, format!("anilist-authors:{ids:?}"), sources.anilist_author_names(&ids)).await {
            return Ok(named);
        }
    }
    Ok(known.iter().map(|(id, name)| option(Some(id), name)).collect())
}

/// The values that the page offers for a filter. Without a text, they are the most common ones. `known=true`
/// gives only makers of the catalogue, without a request to AniList.
pub async fn list_options(
    State(app): State<App>,
    Path(kind): Path<String>,
    RawQuery(query): RawQuery,
) -> Result<Json<Value>> {
    let kind = kind_of(&kind)?;
    let params = Params::new(query);
    let text = text_of(&params);
    let items = match params.one("kind") {
        Some("tags") => tag_options(&app, &text, params.one("age") == Some("adult")).await?,
        Some("makers") => maker_options(&app, kind, &text, params.one("known") == Some("true")).await?,
        _ => return Err(ApiError::invalid("Invalid kind")),
    };
    Ok(Json(json!({ "items": items })))
}
