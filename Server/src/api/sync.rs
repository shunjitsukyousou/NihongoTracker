//! The routes of the sync through GitHub. Only this computer can use them, because the settings
//! contain the token.
use std::time::Duration;

use axum::extract::{Request, State};
use axum::middleware::{from_fn, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::{DateTime, TimeDelta, Utc};
use serde_json::{json, Value};

use super::{is_from_app, App, Body};
use crate::error::{ApiError, Result};
use crate::log::parse_date;
use crate::store::{Store, LAST_SENT};
use crate::sync::{self, GitHub};
use crate::user;

/// How often the background work looks if a sync is due.
const CHECK_EVERY: Duration = Duration::from_secs(60);
/// The wait after a failed sync in the background.
const RETRY_MINUTES: i64 = 30;

/// The repository, the token, and the branch, or `None` when the sync is off.
fn settings(store: &Store) -> Option<(String, String, String)> {
    Some((store.sync_info("repository")?, store.sync_info("token")?, store.sync_info("branch")?))
}

/// Tells if the sync of the day is due: the last good one was on an earlier day of the user. "Sync
/// now" counts too. `failed_at` is the last try in the background that failed.
fn is_due(store: &Store, failed_at: Option<DateTime<Utc>>, now: DateTime<Utc>) -> bool {
    if settings(store).is_none() || failed_at.is_some_and(|failed| (now - failed).abs() < TimeDelta::minutes(RETRY_MINUTES)) {
        return false;
    }
    let rule = user::day_rule(store);
    let last = store.sync_info("lastSyncAt").and_then(|last| parse_date(&last));
    last.is_none_or(|last| rule.day_of(last) != rule.day_of(now))
}

impl App {
    fn sync_status(&self) -> Value {
        let store = self.store();
        let connected = settings(&store).is_some();
        json!({
            "connected": connected,
            "repository": store.sync_info("repository"),
            "lastSyncAt": store.sync_info("lastSyncAt"),
            "lastError": store.sync_info("lastError"),
            "pending": store.sync_pending_count() + self.stem.pending_count(),
            "syncing": self.sync_lock.try_lock().is_err(),
        })
    }

    /// Runs one sync. Only one runs at a time. Does nothing when the sync is off.
    pub async fn sync_now(&self) -> Result<Option<sync::Report>> {
        let _one = self.sync_lock.lock().await;
        let Some((repository, token, branch)) = settings(&self.store()) else { return Ok(None) };
        let remote = GitHub::new(&repository, &token, &branch);
        let result = sync::run(&self.store, &self.stem, &self.uploads, &remote).await;
        let noted = match &result {
            Ok(_) => sync::forget_failure(&mut self.store()),
            Err(error) => sync::note_failure(&mut self.store(), error, Utc::now()),
        };
        if let Err(error) = noted {
            crate::problems::report(format!("Could not save the state of the sync: {error}"));
        }
        result.map(Some)
    }

    pub(crate) fn start_sync(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            let mut failed_at = None;
            loop {
                if is_due(&app.store(), failed_at, Utc::now()) {
                    failed_at = None;
                    if let Err(error) = app.sync_now().await {
                        failed_at = Some(Utc::now());
                        crate::problems::report(format!("Sync failed: {error}"));
                    }
                }
                tokio::time::sleep(CHECK_EVERY).await;
            }
        });
    }
}

async fn status(State(app): State<App>) -> Json<Value> {
    Json(app.sync_status())
}

/// Connects a repository. Without a token, the saved token of the same repository stays.
async fn connect(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let text = body["repository"].as_str().unwrap_or_default();
    let repository = sync::parse_repository(text)
        .ok_or_else(|| ApiError::new("sync.invalidRepository", 400, "Write the repository as owner/name"))?;
    let saved = app.store().sync_info("repository");
    let token = match body["token"].as_str().map(str::trim).filter(|token| !token.is_empty()) {
        Some(token) => token.to_string(),
        None => app
            .store()
            .sync_info("token")
            .filter(|_| saved.as_deref() == Some(repository.as_str()))
            .ok_or_else(|| ApiError::new("sync.tokenRequired", 400, "A token is required"))?,
    };
    let branch = GitHub::new(&repository, &token, "").check().await?;
    {
        let _one = app.sync_lock.lock().await;
        let mut store = app.store();
        // Another repository gets all data again, and this computer reads all its files again.
        if saved.as_deref() != Some(repository.as_str()) {
            store.clear_sync_info("applied:")?;
            app.stem.forget_repository()?;
            store.set_sync_info(&[("owner", None), ("joined", None), ("seeded", None), ("lastSyncAt", None), (LAST_SENT, None)])?;
        }
        store.set_sync_info(&[
            ("repository", Some(&repository)),
            ("token", Some(&token)),
            ("branch", Some(&branch)),
            ("lastError", None),
        ])?;
    }
    app.sync_now().await?;
    Ok(Json(app.sync_status()))
}

async fn run(State(app): State<App>) -> Result<Json<Value>> {
    app.sync_now().await?;
    Ok(Json(app.sync_status()))
}

/// Stops the sync and forgets the token. The changes of this computer still wait, so a later
/// connection to the same repository sends them.
async fn disconnect(State(app): State<App>) -> Result<Json<Value>> {
    {
        let _one = app.sync_lock.lock().await;
        let mut store = app.store();
        store.set_sync_info(&[("token", None), ("lastError", None)])?;
        sync::forget_failure(&mut store)?;
    }
    Ok(Json(app.sync_status()))
}

async fn only_this_computer(request: Request, next: Next) -> Response {
    if is_from_app(request.headers()) {
        next.run(request).await
    } else {
        ApiError::new("auth.forbidden", 403, "Only this computer can change the sync").into_response()
    }
}

pub fn routes() -> Router<App> {
    Router::new()
        .route("/sync", get(status).put(connect).delete(disconnect))
        .route("/sync/run", post(run))
        .layer(from_fn(only_this_computer))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::log::date_text;
    use crate::store::Change;

    #[test]
    fn syncs_once_on_each_day_of_the_user() {
        let mut store = Store::in_memory().unwrap();
        crate::user::ensure_owner(&mut store, None).unwrap();
        let zone = crate::user::change(&store, |user| user["settings"] = json!({ "timezone": "America/Sao_Paulo", "dayStartHour": 4 }));
        store.apply(vec![zone] as Vec<Change>).unwrap();
        let at = |text: &str| parse_date(text).unwrap();
        // 23:00 on March 1 in the time of the user.
        let evening = at("2026-03-02T02:00:00Z");
        assert!(!is_due(&store, None, evening), "the sync is off");
        store.set_sync_info(&[("repository", Some("me/data")), ("token", Some("x")), ("branch", Some("main"))]).unwrap();
        assert!(is_due(&store, None, evening), "this computer never synced");

        store.set_sync_info(&[("lastSyncAt", Some(&date_text(&evening)))]).unwrap();
        assert!(!is_due(&store, None, evening + TimeDelta::minutes(1)));
        assert!(!is_due(&store, None, at("2026-03-02T06:59:00Z")), "03:59 belongs to the day before");
        let morning = at("2026-03-02T07:00:00Z");
        assert!(is_due(&store, None, morning), "a new day started");

        assert!(!is_due(&store, Some(morning), morning + TimeDelta::minutes(29)), "a failed sync waits");
        assert!(is_due(&store, Some(morning), morning + TimeDelta::minutes(30)));
    }
}
