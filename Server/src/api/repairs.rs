//! Adds what the sources did not give when a log was saved: its title, and the Jiten difficulty for
//! its XP. A source can fail for a short time, so this runs again in the background.
use std::collections::BTreeSet;
use std::time::Duration;

use serde_json::json;

use super::titles::add_language;
use super::App;
use crate::error::Result;
use crate::library::{has_language, Ref};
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

/// The titles from before `originalLanguage`. A source can have no language for a title, so `asked`
/// keeps the ones that it answered for until the app starts again.
fn titles_without_language(store: &Store, asked: &BTreeSet<Ref>) -> Vec<Ref> {
    let refs = store.all_known().filter(|media| media["originalLanguage"].is_null()).filter_map(|media| {
        let reference = (media_type(media).to_string(), media["contentId"].as_str()?.to_string());
        (has_language(&reference.0, &reference.1) && !asked.contains(&reference)).then_some(reference)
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
        let Ok(mut asked) = self.repairing.try_lock() else { return };
        let missing = missing_titles(&self.store());
        for part in missing.chunks(BATCH) {
            for title in self.library.many(part).await {
                if let Err(error) = self.add_title(title) {
                    crate::problems::report(format!("Could not save the title of a log: {error}"));
                }
            }
        }
        self.add_difficulties().await;
        self.add_languages(&mut asked).await;
    }

    /// Reads the original language of the titles that the app has from before this field.
    async fn add_languages(&self, asked: &mut BTreeSet<Ref>) {
        let titles = titles_without_language(&self.store(), asked);
        for part in titles.chunks(BATCH) {
            let found = self.library.many(part).await;
            // Without any answer, the sources do not work now, so the next repair asks again.
            if found.is_empty() {
                continue;
            }
            asked.extend(part.iter().cloned());
            if let Err(error) = self.save_languages(&found) {
                crate::problems::report(format!("Could not save the language of a title: {error}"));
            }
        }
    }

    fn save_languages(&self, found: &[serde_json::Value]) -> Result<()> {
        let mut store = self.store();
        let mut changes = Vec::new();
        for newer in found {
            let (id, kind) = (newer["contentId"].as_str().unwrap_or_default(), media_type(newer));
            let stored = store.title(id, kind).cloned();
            let is_stored = stored.is_some();
            let Some(mut title) = stored.or_else(|| store.known(id, kind).cloned()) else { continue };
            if !title["originalLanguage"].is_null() || !add_language(&mut title, newer) {
                continue;
            }
            if is_stored {
                changes.push(Change::PutMedia(title));
            } else {
                store.keep(title);
            }
        }
        store.apply(changes)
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
