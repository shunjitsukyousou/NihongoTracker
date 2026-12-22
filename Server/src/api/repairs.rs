//! Adds what the sources did not give when a log was saved: its title, and the Jiten difficulty for
//! its XP. A source can fail for a short time, so this runs again in the background.
use std::collections::BTreeSet;
use std::time::Duration;

use serde_json::json;

use super::App;
use crate::error::Result;
use crate::library::Ref;
use crate::log::{new_id, Log, DIFFICULTY_PENDING};
use crate::status::LISTED;
use crate::store::{media_type, Change, Store};
use crate::xp;

const FIRST: Duration = Duration::from_secs(60);
const INTERVAL: Duration = Duration::from_secs(30 * 60);
/// The titles of one save, so an app that closes keeps the ones before.
const BATCH: usize = 50;

/// The titles of logs that the store does not have.
fn missing_titles(store: &Store) -> Vec<Ref> {
    let refs = store.logs().filter(|log| LISTED.contains(&log.kind.as_str())).filter_map(|log| {
        let id = log.media_id.as_deref()?;
        store.title(id, &log.kind).is_none().then(|| (log.kind.clone(), id.to_string()))
    });
    refs.collect::<BTreeSet<Ref>>().into_iter().collect()
}

impl App {
    pub(super) fn start_repairs(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            tokio::time::sleep(FIRST).await;
            loop {
                app.repair().await;
                tokio::time::sleep(INTERVAL).await;
            }
        });
    }

    /// Repairs soon, for example after an import whose titles did not load.
    pub(super) fn repair_soon(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            tokio::time::sleep(FIRST).await;
            app.repair().await;
        });
    }

    pub async fn repair(&self) {
        let Ok(_one) = self.repairing.try_lock() else { return };
        let missing = missing_titles(&self.store());
        for part in missing.chunks(BATCH) {
            for title in self.library.many(part).await {
                if let Err(error) = self.add_title(title) {
                    crate::problems::report(format!("Could not save the title of a log: {error}"));
                }
            }
        }
        self.add_difficulties().await;
    }

    fn add_title(&self, mut title: serde_json::Value) -> Result<()> {
        let mut store = self.store();
        let (id, kind) = (title["contentId"].as_str().unwrap_or_default().to_string(), media_type(&title).to_string());
        let is_adult = title["isAdult"] == true;
        let logs: Vec<&Log> =
            store.logs().filter(|log| log.kind == kind && log.media_id.as_deref() == Some(&id)).collect();
        // The user can delete the logs, or a new log can bring the title, while the source answers.
        if logs.is_empty() || store.title(&id, &kind).is_some() {
            return Ok(());
        }
        let changed = logs.into_iter().filter(|log| log.is_adult != is_adult);
        let mut changes: Vec<Change> =
            changed.map(|log| Change::PutLog(Box::new(Log { is_adult, ..log.clone() }))).collect();
        title["_id"] = json!(new_id());
        changes.push(Change::PutMedia(title));
        store.apply(changes)
    }

    /// Adds the difficulty bonus to logs that Jiten did not answer for.
    async fn add_difficulties(&self) {
        let pending: Vec<Log> =
            self.store().logs().filter(|log| log.extra.contains_key(DIFFICULTY_PENDING)).cloned().collect();
        for log in pending {
            let answer = match log.media_id.as_deref() {
                Some(id) => self.difficulty_for_log(&log.kind, id, &json!({})).await,
                None => Ok(None),
            };
            // Jiten still does not answer, so the others wait too.
            let Ok(difficulty) = answer else { return };
            if let Err(error) = self.add_difficulty(&log, difficulty) {
                crate::problems::report(format!("Could not save the difficulty of a log: {error}"));
            }
        }
    }

    fn add_difficulty(&self, before: &Log, difficulty: Option<f64>) -> Result<()> {
        let mut store = self.store();
        let Some(mut log) = store.log(&before.id).cloned() else { return Ok(()) };
        if log.media_id != before.media_id || log.kind != before.kind {
            return Ok(());
        }
        log.extra.shift_remove(DIFFICULTY_PENDING);
        xp::add_difficulty(&mut log, xp::normalize_jiten(difficulty));
        let title = log.media_id.as_deref().and_then(|id| store.title(id, &log.kind)).cloned();
        let mut changes = vec![Change::PutLog(Box::new(log))];
        if let Some(mut title) = title.filter(|title| title["jitenDifficulty"].is_null() && difficulty.is_some()) {
            title["jitenDifficulty"] = json!(difficulty);
            changes.push(Change::PutMedia(title));
        }
        store.apply(changes)
    }
}
