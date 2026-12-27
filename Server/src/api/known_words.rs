//! Reads the known words from Anki and the words of the titles from Jiten. See `known_words.rs`.
use std::time::Duration;

use axum::extract::{Path, State};
use axum::Json;
use chrono::Utc;
use serde_json::{json, Value};

use super::{App, Body};
use crate::error::Result;
use crate::known_words::{due, is_on, status};
use crate::{anki, languages};

const FIRST: Duration = Duration::from_secs(3 * 60);
const INTERVAL: Duration = Duration::from_secs(30 * 60);
/// Jiten makes the word list of a title for each request, so the app asks slowly.
const TITLE_PAUSE: Duration = Duration::from_secs(20);

impl App {
    pub(super) fn start_known_words(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            tokio::select! {
                () = tokio::time::sleep(FIRST) => {}
                () = app.words_wanted.notified() => {}
            }
            loop {
                app.update_known_words().await;
                tokio::select! {
                    () = tokio::time::sleep(INTERVAL) => {}
                    () = app.words_wanted.notified() => {}
                }
            }
        });
    }

    /// Reads what is missing or old. Anki is often closed, so this is no problem to report.
    pub async fn update_known_words(&self) {
        if !is_on(&self.store()) {
            if self.words().known() > 0 {
                self.words().set_known(Default::default(), Utc::now());
            }
            return;
        }
        if self.words().is_old(Utc::now()) {
            let _ = self.read_known_words().await;
        }
        if self.words().known() == 0 {
            return;
        }
        let titles = due(&self.store(), &self.words(), Utc::now().date_naive());
        for (index, (key, title)) in titles.into_iter().enumerate() {
            if index > 0 {
                self.library.sources.pause(TITLE_PAUSE).await;
            }
            match self.words_of(&title).await {
                Ok(words) => self.words().put_title(&key, words.as_deref(), Utc::now().date_naive()),
                Err(error) => {
                    crate::problems::report(format!("Could not read the words of a title: {error}"));
                    return;
                }
            }
        }
    }

    async fn words_of(&self, title: &Value) -> Result<Option<Vec<(String, u64)>>> {
        let (kind, id) = (title["type"].as_str().unwrap_or_default(), title["contentId"].as_str().unwrap_or_default());
        let detail = self.library.jiten_answer(kind, id, title).await?;
        match detail.and_then(|detail| detail["mainDeck"]["deckId"].as_u64()) {
            Some(deck) => self.library.sources.jiten_words(deck).await,
            None => Ok(None),
        }
    }

    async fn read_known_words(&self) -> Result<()> {
        let attached = anki::attached(&self.store());
        let known = self.anki.known_words(&attached).await?;
        self.words().set_known(known, Utc::now());
        Ok(())
    }

    /// Adds the estimate to the titles of the immersion list.
    pub(super) fn add_known_words(&self, list: &mut Value) {
        let words = self.words();
        for title in list.as_object_mut().into_iter().flatten().flat_map(|(_, titles)| titles.as_array_mut().into_iter().flatten()) {
            // A log can be a Japanese version of a title from another country, but the words of Jiten are of the original.
            let percent = title["originalLanguage"].as_str().is_none_or(|language| language == languages::JAPANESE)
                .then(|| words.percent(title["type"].as_str()?, title["contentId"].as_str()?))
                .flatten();
            title["knownWords"] = json!(percent);
        }
    }
}

pub async fn report(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    let words = app.words();
    Json(status(&store, &words, Utc::now().date_naive()))
}

pub async fn fields(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let deck = anki::deck(&app.store(), &id)?;
    Ok(Json(app.anki.fields(deck["name"].as_str().unwrap_or_default()).await?))
}

/// Saves the field that has the word on the cards of a deck, and reads the words again.
pub async fn choose(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    anki::set_word_field(&mut app.store(), &id, &body["field"])?;
    if is_on(&app.store()) {
        app.read_known_words().await?;
    }
    app.words_wanted.notify_one();
    Ok(report(State(app)).await)
}
