//! The link to an AniList account, and the sync of its activity.
use std::collections::{BTreeMap, BTreeSet};
use std::time::Duration;

use axum::extract::{RawQuery, State};
use axum::http::{header, HeaderMap};
use axum::response::Redirect;
use axum::Json;
use futures_util::future::join_all;
use rand::RngCore;
use serde_json::{json, Value};

use super::params::Params;
use super::{App, Body};
use crate::anilist_sync::{self as sync, Counts, Options, MAX_PAGES, MAX_PAGES_OF_FULL_SYNC};
use crate::error::{ApiError, Result};
use crate::library::Ref;
use crate::log::Log;
use crate::log_view::present;
use crate::media::{self, pick};
use crate::sources::{anilist::PAGE_SIZE, jiten};

pub const MAX_SIGN_INS: usize = 20;
const SIGN_IN_TIME: Duration = Duration::from_secs(10 * 60);
/// AniList allows 30 requests in a minute.
const PAGE_PAUSE: Duration = Duration::from_millis(2100);
/// Jiten needs two requests for a title. A title without a difficulty gets it with a later log.
const MAX_DIFFICULTIES: usize = 20;
const DIFFICULTIES_AT_ONCE: usize = 4;
/// The fields that the sync takes from a title of the client.
const CLIENT_TITLE: [&str; 11] = [
    "contentId", "title", "contentImage", "coverImage", "type", "episodes", "episodeDuration", "airingStartDate",
    "airingEndDate", "synonyms", "isAdult",
];

pub async fn status(State(app): State<App>) -> Json<Value> {
    Json(sync::report(&app.store()))
}

/// Starts the sign-in. AniList accepts only the return address that its settings page has.
pub async fn sign_in(State(app): State<App>, headers: HeaderMap) -> Result<Json<Value>> {
    let host = headers.get(header::HOST).and_then(|host| host.to_str().ok()).unwrap_or("localhost");
    let redirect = format!("http://{host}/api/anilist/oauth/callback");
    let mut random = [0u8; 32];
    rand::rng().fill_bytes(&mut random);
    let state: String = random.iter().map(|byte| format!("{byte:02x}")).collect();
    let url = app.library.sources.anilist_permission_url(&redirect, &state);
    let missing = || ApiError::new("anilist.notConfigured", 500, "AniList OAuth is not configured on this server");
    let url = url.ok_or_else(missing)?;
    app.sign_ins.set(state, redirect, SIGN_IN_TIME);
    Ok(Json(json!({ "authUrl": url })))
}

/// AniList sends the browser to this address after the sign-in.
pub async fn signed_in(State(app): State<App>, RawQuery(query): RawQuery) -> Redirect {
    match finish_sign_in(&app, &Params::new(query)).await {
        Ok(()) => Redirect::to("/settings?anilist=success"),
        Err(reason) => Redirect::to(&format!("/settings?anilist=error&message={reason}")),
    }
}

async fn finish_sign_in(app: &App, params: &Params) -> std::result::Result<(), &'static str> {
    let (code, state) = params.one("code").zip(params.one("state")).ok_or("missing_params")?;
    let redirect = app.sign_ins.take(state).ok_or("invalid_state")?;
    let failed = |error: &dyn std::fmt::Display| {
        eprintln!("The AniList sign-in failed: {error}");
        "oauth_failed"
    };
    let sources = &app.library.sources;
    let token = sources.anilist_token(code, &redirect).await.map_err(|error| failed(&error))?;
    let viewer = sources.anilist_viewer(token["access_token"].as_str().ok_or("oauth_failed")?).await;
    let viewer = viewer.map_err(|error| failed(&error))?;
    if !viewer["id"].is_i64() {
        return Err("oauth_failed");
    }
    sync::set_link(&mut app.store(), &viewer, &token).map_err(|error| failed(&error))
}

pub async fn unlink(State(app): State<App>) -> Result<Json<Value>> {
    sync::unlink(&mut app.store())?;
    Ok(Json(json!({ "message": "AniList account unlinked" })))
}

pub async fn settings(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(sync::update_settings(&mut app.store(), &body)?))
}

/// The newest logs of the sync.
pub async fn logs(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let limit = Params::new(query).count("limit", 20).clamp(1, 100);
    let store = app.store();
    let mut logs: Vec<&Log> = store.logs().filter(|log| log.anilist_activity_id.is_some()).collect();
    logs.sort_by(|a, b| b.date.cmp(&a.date).then_with(|| b.id.cmp(&a.id)));
    Ok(Json(Value::Array(logs.into_iter().take(limit).map(|log| present(&store, log, None)).collect::<Result<_>>()?)))
}

pub async fn sync(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    sync::check_cooldown(&app.store())?;
    run(&app, &body, Options { is_full: false, with_logged_titles: true }).await
}

/// Reads the complete activity.
pub async fn sync_all(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    run(&app, &body, Options { is_full: true, with_logged_titles: body["includeExistingMedia"] != false }).await
}

async fn run(app: &App, body: &Value, options: Options) -> Result<Json<Value>> {
    let mut result = app.sync_anilist(body, options).await?;
    result["status"] = sync::report(&app.store());
    Ok(Json(result))
}

/// The entries that the page read from AniList. It reads them itself, so that a long sync does not
/// need one long request.
fn client_entries(body: &Value) -> Result<Option<Vec<Value>>> {
    let Some(entries) = body["activities"].as_array() else { return Ok(None) };
    if entries.len() > MAX_PAGES_OF_FULL_SYNC * PAGE_SIZE {
        return Err(ApiError::invalid("The AniList sync has too many activities"));
    }
    Ok(Some(entries.clone()))
}

/// A title from the page. The page reads it from AniList, but it has fewer fields.
fn client_title(body: &Value, id: &str) -> Option<Value> {
    let title = body["media"].as_array()?.iter().find(|media| media["contentId"] == id && media["type"] == "anime")?;
    media::name(Some(title))?;
    Some(pick(title, &CLIENT_TITLE))
}

impl App {
    pub async fn sync_anilist_when_due(&self) {
        if !sync::is_due(&self.store()) {
            return;
        }
        match self.sync_anilist(&Value::Null, Options { is_full: false, with_logged_titles: true }).await {
            Ok(result) if result["created"] != 0 => println!("AniList sync: {} new logs", result["created"]),
            Ok(_) => {}
            Err(error) => eprintln!("The AniList sync failed: {error}"),
        }
    }

    /// Makes logs from the activity. An error stays in the state of the link, so the settings page
    /// can show it.
    async fn sync_anilist(&self, body: &Value, options: Options) -> Result<Value> {
        let _one = self.syncing.lock().await;
        let link = sync::linked(&self.store())?.clone();
        let result = self.read_and_log(&link, body, options).await;
        if let Err(error) = &result {
            sync::finish_with_error(&mut self.store(), &error.message);
        }
        result
    }

    async fn read_and_log(&self, link: &Value, body: &Value, options: Options) -> Result<Value> {
        let start = sync::start(link, options);
        let entries = match client_entries(body)? {
            Some(entries) => entries.into_iter().filter(|entry| sync::is_new(entry, start)).collect(),
            None => self.read_activity(link, start, options).await?,
        };
        let (pending, skipped, existing) = sync::pending(&self.store(), link, &entries, options);
        let ids: BTreeSet<String> = pending.iter().map(|entry| entry.media_id.to_string()).collect();
        let titles = self.titles_for_sync(ids, body).await;

        let mut store = self.store();
        // The user can remove or change the link while AniList answers.
        if sync::linked(&store)?["anilistId"] != link["anilistId"] {
            return Err(ApiError::new("anilist.notLinked", 400, "The AniList account changed during the sync"));
        }
        let Counts { created, updated, media } = sync::save_logs(&mut store, &pending, &entries, &titles)?;
        sync::finish(&mut store, &entries, created, options)?;
        Ok(json!({
            "scanned": entries.len(), "created": created, "updated": updated, "skipped": skipped,
            "skippedExistingMedia": existing, "mediaCreated": media,
            "lastActivityId": sync::linked(&store)?["lastActivityId"],
        }))
    }

    async fn read_activity(&self, link: &Value, start: (i64, Option<i64>), options: Options) -> Result<Vec<Value>> {
        let sources = &self.library.sources;
        let failed = |error| ApiError::new("anilist.syncFailed", 502, format!("AniList did not answer: {error}"));
        let pages = if options.is_full { MAX_PAGES_OF_FULL_SYNC } else { MAX_PAGES };
        let user = link["anilistId"].as_i64().unwrap_or_default();
        let mut entries = Vec::new();
        for page in 1..=pages {
            let found = sources.anilist_activities(user, page, start.1, sync::token(link)).await.map_err(failed)?;
            // The newest entries come first. Other kinds of activity are empty objects.
            let known = found.items.iter().position(|entry| entry["id"].as_i64().is_some_and(|id| id <= start.0));
            let is_end = known.is_some() || !found.has_more;
            let new = found.items.into_iter().take(known.unwrap_or(usize::MAX));
            entries.extend(new.filter(|entry| sync::is_new(entry, start)));
            if is_end {
                break;
            }
            sources.pause(PAGE_PAUSE).await;
        }
        Ok(entries)
    }

    /// The titles that the database does not have, with their difficulty. A log does not need its
    /// title, so an error only leaves it out.
    async fn titles_for_sync(&self, ids: BTreeSet<String>, body: &Value) -> BTreeMap<String, Value> {
        let missing: Vec<Ref> = {
            let store = self.store();
            let missing = ids.into_iter().filter(|id| store.title(id, "anime").is_none());
            missing.map(|id| ("anime".to_string(), id)).collect()
        };
        let found = self.library.many(&missing).await;
        let catalogue = self.library.catalogue.snapshot();
        let mut titles = BTreeMap::new();
        for (kind, id) in missing {
            let live = found.iter().find(|media| media["contentId"] == id).cloned();
            let popular = catalogue.get(&kind, &id).map(|entry| &entry.media);
            let title = live.or_else(|| popular.cloned()).or_else(|| client_title(body, &id));
            let Some(mut title) = title else { continue };
            if let Some(difficulty) = popular.map(|media| &media["jitenDifficulty"]).filter(|value| value.is_number()) {
                title["jitenDifficulty"] = difficulty.clone();
            }
            titles.insert(id, title);
        }
        let mut unknown: Vec<(&String, &mut Value)> =
            titles.iter_mut().filter(|(_, title)| title["jitenDifficulty"].is_null()).take(MAX_DIFFICULTIES).collect();
        for part in unknown.chunks_mut(DIFFICULTIES_AT_ONCE) {
            let details = join_all(part.iter().map(|(id, title)| self.library.jiten("anime", id, title))).await;
            for ((_, title), detail) in part.iter_mut().zip(details) {
                if let Some(difficulty) = detail.and_then(|detail| jiten::difficulty(&detail["mainDeck"])) {
                    title["jitenDifficulty"] = json!(difficulty);
                }
            }
        }
        titles
    }
}
