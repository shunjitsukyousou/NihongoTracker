//! Joins the titles of the store with the live sources. No function holds the store while a
//! source answers.
use std::time::Duration;

use serde_json::{json, Value};
use tokio::time::timeout;

use super::App;
use crate::covers;
use crate::error::{ApiError, Result};
use crate::genres;
use crate::library::{has_language, Ref};
use crate::log::new_id;
use crate::makers;
use crate::media;
use crate::sources::jiten;
use crate::status::LISTED;

/// A source that is slow must not delay a log for longer.
const LOG_TIMEOUT: Duration = Duration::from_secs(8);
/// The time for titles that the cache lost. A page shows the others without them.
const RESTORE_TIMEOUT: Duration = Duration::from_secs(10);

/// Copies the original language of the same title from its source. Returns whether there is one.
pub(super) fn add_language(media: &mut Value, newer: &Value) -> bool {
    let Some(language) = newer["originalLanguage"].as_str() else { return false };
    media["originalLanguage"] = json!(language);
    true
}

impl App {
    /// Finds a title. This function does not store it.
    pub async fn title(&self, kind: &str, id: &str) -> Result<Option<Value>> {
        let known = self.store().known(id, kind).cloned();
        match known {
            Some(media) => Ok(Some(media)),
            None => {
                let mut found = self.library.title(kind, id).await?;
                found.iter_mut().for_each(|media| covers::apply(&self.store(), media));
                Ok(found)
            }
        }
    }

    /// A title with its original language. A saved title from before this field gets it from its source.
    async fn title_with_language(&self, kind: &str, id: &str) -> Result<Option<Value>> {
        let Some(mut media) = self.title(kind, id).await? else { return Ok(None) };
        if media["originalLanguage"].is_null() && has_language(kind, id) {
            if let Ok(Some(newer)) = self.library.title(kind, id).await {
                add_language(&mut media, &newer);
            }
        }
        Ok(Some(media))
    }

    /// The title that the database needs for a new log. `None` means that it has the title, or
    /// that no source gives it.
    pub async fn title_for_log(&self, kind: &str, id: &str) -> Option<Value> {
        if !LISTED.contains(&kind) || self.store().title(id, kind).is_some() {
            return None;
        }
        let mut media = match timeout(LOG_TIMEOUT, self.title_with_language(kind, id)).await {
            Ok(Ok(media)) => media?,
            Ok(Err(error)) => {
                crate::problems::report(format!("Could not read the title of a log: {error}"));
                return None;
            }
            Err(_) => return None,
        };
        media["_id"] = json!(new_id());
        if genres::is_waiting(&media) || makers::has_source(kind, id) {
            self.repair_soon();
        }
        Some(media)
    }

    /// The Jiten difficulty for the XP of a log, on the scale of Jiten. `data` is the title that the form sends. An error
    /// means that Jiten did not answer in time.
    pub async fn difficulty_for_log(&self, kind: &str, id: &str, data: &Value) -> Result<Option<f64>> {
        let (media, difficulty) = {
            let store = self.store();
            (store.known(id, kind).cloned(), store.jiten_difficulty(id))
        };
        if difficulty.is_some() || !LISTED.contains(&kind) {
            return Ok(difficulty);
        }
        let media = media.unwrap_or_else(|| json!({ "title": data }));
        let answer = timeout(LOG_TIMEOUT, self.library.jiten_answer(kind, id, &media)).await;
        let detail = answer.map_err(|_| ApiError::new("media.sourceUnavailable", 502, "Jiten did not answer"))??;
        Ok(detail.and_then(|detail| jiten::difficulty(&detail["mainDeck"])))
    }

    /// Puts titles without a log in the cache. A source that fails must not stop the change that
    /// needs them, because `restore` reads them later.
    pub async fn keep(&self, refs: Vec<Ref>) {
        let missing: Vec<Ref> = {
            let store = self.store();
            refs.into_iter().filter(|(kind, id)| store.known(id, kind).is_none()).collect()
        };
        if missing.is_empty() {
            return;
        }
        if let Ok(found) = timeout(RESTORE_TIMEOUT, self.library.many(&missing)).await {
            let mut store = self.store();
            found.into_iter().for_each(|media| store.keep(media));
        }
    }

    /// Reads the saved titles again that the cache does not have.
    pub async fn restore(&self) {
        let saved = || media::saved(&self.store()).into_iter().collect::<Vec<Ref>>();
        let is_complete = |refs: &[Ref]| {
            let store = self.store();
            refs.iter().all(|(kind, id)| store.known(id, kind).is_some())
        };
        if is_complete(&saved()) {
            return;
        }
        let _one = self.library.restoring.lock().await;
        self.keep(saved()).await;
    }
}
