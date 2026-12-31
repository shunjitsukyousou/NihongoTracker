//! A file that says that a timer runs. A page keeps its timer, so only this file tells after a crash
//! or a power cut when the app was last alive. A normal end of the app removes it.
use std::fs;
use std::path::{Path, PathBuf};

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::log::{date_text, parse_date};
use crate::{problems, uploads};

const NAME: &str = "timer-runs.txt";
/// A crash loses at most this much time of a timer.
pub const SAVE_EVERY_SECONDS: u64 = 30;

/// The app stopped at `at` without its normal end, and started again at `restarted_at`.
struct Crash {
    at: DateTime<Utc>,
    restarted_at: DateTime<Utc>,
}

#[derive(Default)]
pub struct TimerMark {
    /// `None` keeps nothing, as in tests.
    path: Option<PathBuf>,
    runs: bool,
    /// No page read the crash yet. The file must then stay for the next start.
    is_unread: bool,
    crash: Option<Crash>,
}

impl TimerMark {
    pub fn open(folder: &Path, now: DateTime<Utc>) -> Self {
        let path = folder.join(NAME);
        let at = fs::read_to_string(&path).ok().and_then(|text| parse_date(text.trim()));
        // The clock of the computer can go back.
        let crash = at.filter(|at| *at < now).map(|at| Crash { at, restarted_at: now });
        Self { path: Some(path), runs: false, is_unread: crash.is_some(), crash }
    }

    /// Takes the state of the timer from a page.
    pub fn set(&mut self, runs: bool, now: DateTime<Utc>) {
        self.is_unread = false;
        self.runs = runs;
        if runs {
            self.save(now);
        } else {
            self.remove();
        }
    }

    pub fn save(&mut self, now: DateTime<Utc>) {
        let Some(path) = self.path.as_ref().filter(|_| self.runs) else { return };
        if let Err(error) = uploads::write(path, date_text(&now).as_bytes()) {
            problems::report(format!("Could not save that a timer runs: {error}"));
            // The next tries would fill the list of problems.
            self.path = None;
        }
    }

    /// The normal end of the app.
    pub fn close(&mut self) {
        self.runs = false;
        if !self.is_unread {
            self.remove();
        }
    }

    /// The owner answered the question about the crash.
    pub fn forget_crash(&mut self) {
        self.crash = None;
    }

    pub fn crash(&self) -> Value {
        self.crash.as_ref().map_or(Value::Null, |crash| {
            json!({ "at": date_text(&crash.at), "restartedAt": date_text(&crash.restarted_at) })
        })
    }

    fn remove(&self) {
        if let Some(path) = &self.path {
            let _ = fs::remove_file(path);
        }
    }
}

#[cfg(test)]
mod tests {
    use chrono::Duration;

    use super::*;
    use crate::log::new_id;

    fn folder() -> PathBuf {
        let folder = std::env::temp_dir().join("nihongotracker-tests").join(new_id());
        fs::create_dir_all(&folder).unwrap();
        folder
    }

    #[test]
    fn tells_when_the_app_was_last_alive() {
        let (folder, start) = (folder(), Utc::now());
        let at = |seconds| start + Duration::seconds(seconds);
        let mut mark = TimerMark::open(&folder, start);
        assert_eq!(mark.crash(), Value::Null);
        mark.set(true, at(0));
        mark.save(at(30));
        drop(mark);

        let mut mark = TimerMark::open(&folder, at(3600));
        let crash = json!({ "at": date_text(&at(30)), "restartedAt": date_text(&at(3600)) });
        assert_eq!(mark.crash(), crash);
        mark.close();
        let mut mark = TimerMark::open(&folder, at(3600));
        assert_eq!(mark.crash(), crash, "no page read it before the app closed");

        mark.set(true, at(3601));
        assert_eq!(mark.crash(), crash, "the owner did not answer yet");
        mark.forget_crash();
        assert_eq!(mark.crash(), Value::Null);
        mark.close();
        assert_eq!(TimerMark::open(&folder, at(7200)).crash(), Value::Null);
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn a_paused_timer_and_a_normal_end_are_no_crash() {
        let (folder, now) = (folder(), Utc::now());
        let later = now + Duration::hours(1);
        let mut mark = TimerMark::open(&folder, now);
        mark.set(true, now);
        mark.set(false, now);
        mark.save(now);
        assert_eq!(TimerMark::open(&folder, later).crash(), Value::Null);
        mark.set(true, now);
        mark.close();
        assert_eq!(TimerMark::open(&folder, later).crash(), Value::Null);
        fs::write(folder.join(NAME), "no date").unwrap();
        assert_eq!(TimerMark::open(&folder, later).crash(), Value::Null);
        fs::remove_dir_all(folder).unwrap();
    }
}
