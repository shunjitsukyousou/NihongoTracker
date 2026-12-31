//! Syncs Anki and logs its reviews before the day ends. See `anki_log.rs`.
use std::sync::{MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use axum::extract::State;
use axum::http::StatusCode;
use chrono::{DateTime, NaiveDate, TimeDelta, Utc};

use super::{App, Body};
use crate::anki_log::{self, Problem};
use crate::error::{ApiError, Result};
use crate::{anki, anki_program, user};

const CHECK_EVERY: Duration = Duration::from_secs(60);
/// How often the app looks for reviews of earlier days, for example after Anki was closed.
const LOOK_EVERY: TimeDelta = TimeDelta::minutes(10);
/// The most time that a start of Anki can take. A choice of a profile or an update can block it.
const OPEN_WAIT: Duration = Duration::from_secs(120);
const OPEN_STEP: Duration = Duration::from_secs(2);
/// Anki can sync by itself after its start, so the app waits before it asks for a sync.
const SETTLE: Duration = Duration::from_secs(15);

impl App {
    pub(super) fn anki_log(&self) -> MutexGuard<'_, anki_log::State> {
        self.anki_log.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub(super) fn start_anki_log(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            loop {
                tokio::time::sleep(CHECK_EVERY).await;
                match app.log_anki(Utc::now()).await {
                    // Anki is often closed, so this is no problem to report. The next run finds the reviews.
                    Err(error) if error.code != anki::UNAVAILABLE => {
                        crate::problems::report(format!("Could not log the reviews of Anki: {error}"));
                    }
                    _ => {}
                }
            }
        });
    }

    /// Does the work that is due: the run at the end of the day, or a look for reviews of earlier days.
    pub async fn log_anki(&self, now: DateTime<Utc>) -> Result<()> {
        let (day, run) = {
            let store = self.store();
            if !anki_log::is_on(&store) || anki::decks(&store).is_empty() {
                return Ok(());
            }
            anki_log::run_of(user::day_rule(&store), now)
        };
        let is_done = self.anki_log().done == Some(day);
        if now >= run && !is_done {
            return self.end_anki_day(day, now).await;
        }
        let is_early = self.anki_log().looked.is_some_and(|looked| (now - looked).abs() < LOOK_EVERY);
        if is_early {
            return Ok(());
        }
        self.anki_log().looked = Some(now);
        self.log_reviews(day.pred_opt().unwrap_or(day), now).await
    }

    async fn end_anki_day(&self, day: NaiveDate, now: DateTime<Utc>) -> Result<()> {
        let started = Instant::now();
        if self.anki.deck_names().await.is_err() && !self.open_anki(day, now).await {
            return Ok(());
        }
        let is_synced = self.anki_log().synced == Some(day);
        if !is_synced {
            let problem = self.anki.sync().await.err().map(|error| Problem { part: "sync", text: error.message });
            let mut state = self.anki_log();
            state.synced = Some(day);
            state.problem = problem;
        }
        self.log_reviews(day, now + started.elapsed()).await?;
        self.anki_log().done = Some(day);
        Ok(())
    }

    fn may_open_anki(&self, day: NaiveDate, now: DateTime<Utc>) -> bool {
        let is_opened = self.anki_log().opened == Some(day);
        let store = self.store();
        // Anki would come in front of the game. The next try is a minute later.
        let is_playing = self.tracker().current(&store, now).is_some_and(|session| session["counts"] == true);
        !is_opened && !is_playing && anki_program::opens(&store) && self.anki.is_here()
    }

    fn note_closed_anki(&self, text: impl Into<String>) -> bool {
        self.anki_log().problem = Some(Problem { part: "open", text: text.into() });
        false
    }

    /// Opens a closed Anki, once a day, and waits until it answers. Gives false when it does not answer.
    async fn open_anki(&self, day: NaiveDate, now: DateTime<Utc>) -> bool {
        if !self.may_open_anki(day, now) || !self.anki.is_closed().await {
            return false;
        }
        let path = anki_program::path(&self.store());
        let Some(path) = path else { return self.note_closed_anki("The app did not find the program of Anki") };
        if anki_program::is_running(&path) {
            return false;
        }
        self.anki_log().opened = Some(day);
        if let Err(error) = anki_program::start(&path) {
            return self.note_closed_anki(error.message);
        }
        let started = Instant::now();
        while started.elapsed() < OPEN_WAIT {
            tokio::time::sleep(OPEN_STEP).await;
            if self.anki.deck_names().await.is_ok() {
                self.library.sources.pause(SETTLE).await;
                return true;
            }
        }
        self.note_closed_anki("Anki did not answer after its start")
    }

    /// Logs the reviews up to the day `last`. Another computer can have logged them too, so the sync
    /// through GitHub runs before and after. When it fails, only the reviews of today get their log, and the
    /// earlier days wait for the next good sync.
    async fn log_reviews(&self, last: NaiveDate, now: DateTime<Utc>) -> Result<()> {
        let mut found = self.unlogged_reviews(last, now).await?;
        if found.is_empty() {
            return Ok(());
        }
        let synced = self.sync_now().await;
        let is_shared = matches!(synced, Ok(Some(_)));
        if is_shared {
            found = self.unlogged_reviews(last, now).await?;
        }
        {
            let mut store = self.store();
            let today = user::day_rule(&store).day_of(now);
            for reviews in found.iter().filter(|reviews| synced.is_ok() || reviews.day == today) {
                anki_log::save(&mut store, reviews, now)?;
            }
        }
        if is_shared && !found.is_empty() {
            // The state of the sync has its own notification and its own place on the check-up page.
            let _ = self.sync_now().await;
        }
        Ok(())
    }

    async fn unlogged_reviews(&self, last: NaiveDate, now: DateTime<Utc>) -> Result<Vec<anki_log::DayReviews>> {
        let (attached, rule) = {
            let mut store = self.store();
            let since = anki_log::since(&mut store, now)?;
            (anki_log::attached(&store, since), user::day_rule(&store))
        };
        let rows = self.anki.unlogged(&attached).await?;
        Ok(anki_log::by_day(rule, &attached, &rows, last))
    }
}

pub async fn switch(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    let is_on = body["isOn"].as_bool().ok_or_else(|| ApiError::invalid("Use true or false"))?;
    anki_log::switch(&mut app.store(), is_on, Utc::now())?;
    Ok(StatusCode::NO_CONTENT)
}
