//! The parts of the page of a title that come from its sources. A title with a log or a status shows the
//! kept answers at once, and the app reads old ones again in the background. See `kept_answers.rs`.
use std::collections::BTreeSet;
use std::sync::{Arc, MutexGuard, PoisonError};
use std::time::Duration;

use chrono::Utc;
use serde_json::{json, Value};

use super::App;
use crate::error::Result;
use crate::kept_answers::{is_wanted, wanted, KeptAnswers, Part, PARTS};
use crate::library::Ref;
use crate::sources::Related;

const FIRST: Duration = Duration::from_secs(2 * 60);
const INTERVAL: Duration = Duration::from_secs(30 * 60);
/// AniList allows 30 requests in a minute, and the owner can search at the same time.
const PAUSE: Duration = Duration::from_secs(4);
/// The sources do not work now after this many errors, so the next pass asks again.
const MAX_FAILURES: usize = 3;

impl App {
    fn answers(&self) -> MutexGuard<'_, KeptAnswers> {
        self.kept_answers.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub(super) fn start_kept_answers(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            let mut failed = BTreeSet::new();
            tokio::time::sleep(FIRST).await;
            loop {
                app.keep_answers(&mut failed).await;
                tokio::time::sleep(INTERVAL).await;
            }
        });
    }

    /// Reads the answers that this computer does not have, slowly. `failed` has the titles that failed in the
    /// last pass. They go last, so they do not block the others.
    pub async fn keep_answers(&self, failed: &mut BTreeSet<Ref>) {
        let wanted = wanted(&self.store());
        let mut missing = self.answers().clean(&wanted);
        missing.sort_by_key(|title| failed.contains(title));
        failed.clear();
        for (index, title) in missing.into_iter().enumerate() {
            if index > 0 {
                self.library.sources.pause(PAUSE).await;
            }
            if self.read_answers(&title).await.is_err() {
                failed.insert(title);
                if failed.len() == MAX_FAILURES {
                    return;
                }
            }
        }
    }

    /// Asks the source of one part, and keeps the answer.
    async fn read_part(&self, part: Part, title: &Ref, media: &Value) -> Result<Value> {
        let (kind, id) = title;
        let body = match part {
            Part::Jiten => json!(self.library.jiten_answer(kind, id, media).await?.as_deref()),
            Part::Related => json!(self.library.related(kind, id).await?),
        };
        self.answers().put(part, title, &body, Utc::now());
        Ok(body)
    }

    /// Reads the missing and the old parts of a title. One source that fails does not stop the other.
    async fn read_answers(&self, title: &Ref) -> Result<()> {
        let Some(media) = self.store().known(&title.1, &title.0).cloned() else { return Ok(()) };
        let mut result = Ok(());
        for part in PARTS {
            let is_good = self.answers().get(part, title, Utc::now()).is_some_and(|kept| !kept.is_old);
            if !is_good {
                result = result.and(self.read_part(part, title, &media).await.map(drop));
            }
        }
        result
    }

    fn read_answers_soon(&self, title: Ref) {
        if !self.answers().start_reading(&title) {
            return;
        }
        let app = self.clone();
        tokio::spawn(async move {
            // The page has the old answer, so a failure needs no message.
            let _ = app.read_answers(&title).await;
            app.answers().end_reading(&title);
        });
    }

    /// The kept answer, also an old one. `None` means that the page must wait for the source.
    fn kept_answer(&self, part: Part, title: &Ref) -> Option<Value> {
        let kept = self.answers().get(part, title, Utc::now())?;
        if kept.is_old {
            self.read_answers_soon(title.clone());
        }
        Some(kept.body)
    }

    /// The Jiten details for the page of a title. A failure only hides them.
    pub(super) async fn jiten_of_page(&self, kind: &str, id: &str, media: &Value) -> Option<Arc<Value>> {
        if !is_wanted(&self.store(), kind, id) {
            return self.library.jiten(kind, id, media).await;
        }
        let title = (kind.to_string(), id.to_string());
        // An update of the title can have read newer details than the kept ones.
        if let Some(Some(detail)) = self.library.known_jiten(kind, id, media) {
            let answers = self.answers();
            if answers.get(Part::Jiten, &title, Utc::now()).is_none_or(|kept| kept.body != *detail) {
                answers.put(Part::Jiten, &title, &detail, Utc::now());
            }
            return Some(detail);
        }
        let body = match self.kept_answer(Part::Jiten, &title) {
            Some(body) => body,
            None => self.read_part(Part::Jiten, &title, media).await.ok()?,
        };
        (!body.is_null()).then(|| Arc::new(body))
    }

    pub(super) async fn related_of_page(&self, kind: &str, id: &str) -> Result<Related> {
        if !is_wanted(&self.store(), kind, id) {
            return self.library.related(kind, id).await;
        }
        let title = (kind.to_string(), id.to_string());
        let kept = self.kept_answer(Part::Related, &title).and_then(|body| serde_json::from_value(body).ok());
        if let Some(related) = kept {
            return Ok(related);
        }
        let related = self.library.related(kind, id).await?;
        self.answers().put(Part::Related, &title, &json!(related), Utc::now());
        Ok(related)
    }
}
