//! The study time without a rest, and the message that offers a break. It counts the tracked programs
//! and the timers of the pages, and a break pauses both.
use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::date_text;
use crate::store::Store;
use crate::user::{self, owner};

const DEFAULT_MINUTES: i64 = 50;
const MAX_MINUTES: i64 = 240;
/// A pause of this length is a rest, also when the user started no break.
const REST_SECONDS: f64 = 5.0 * 60.0;
/// Without an answer, nobody is there. A forgotten timer must not send messages the whole night.
const MAX_MESSAGES: u32 = 3;
/// The last clicks at the start of a break do not end it.
const LEAVE_SECONDS: i64 = 20;

/// The minutes of study before the message. `None` means that the user wants none.
pub fn limit(store: &Store) -> Option<i64> {
    let minutes = owner(store)["settings"].get("breakMinutes").map_or(DEFAULT_MINUTES, |minutes| minutes.as_i64().unwrap_or(0));
    (minutes > 0).then_some(minutes)
}

/// Saves the minutes. Null turns the message off.
pub fn set_limit(store: &mut Store, minutes: &Value) -> Result<()> {
    if !minutes.is_null() && !minutes.as_i64().is_some_and(|minutes| (1..=MAX_MINUTES).contains(&minutes)) {
        let message = format!("Enter 1 to {MAX_MINUTES} minutes");
        return Err(ApiError::new("breaks.invalidMinutes", 400, message));
    }
    let change = user::change(store, |user| user["settings"]["breakMinutes"] = minutes.clone());
    store.apply(vec![change])
}

#[derive(Default)]
pub struct Breaks {
    /// A timer runs in a page of this computer.
    timer: bool,
    /// The seconds of study since the last rest.
    studied: f64,
    /// The seconds without study since the last study.
    away: f64,
    messages: u32,
    /// The study time at the last message.
    told_at: f64,
    resting_since: Option<DateTime<Utc>>,
}

impl Breaks {
    fn forget(&mut self) {
        self.studied = 0.0;
        self.messages = 0;
        self.told_at = 0.0;
    }

    /// Takes the state of the timer from a page. A timer that runs again ends the break.
    pub fn set_timer(&mut self, runs: bool) {
        self.timer = runs;
        if runs {
            self.resting_since = None;
        }
    }

    /// Starts a break. The pages then pause their timer, and the tracker counts no program.
    pub fn start(&mut self, now: DateTime<Utc>) {
        self.forget();
        self.timer = false;
        self.resting_since = Some(now);
    }

    pub fn end(&mut self) {
        self.resting_since = None;
    }

    /// Tells if the focused program counts now. During a break it does not, until the user uses it again.
    pub fn lets_count(&mut self, idle_seconds: u64, now: DateTime<Utc>) -> bool {
        let Some(since) = self.resting_since else { return true };
        let away = (now - since).num_seconds() - i64::try_from(idle_seconds).unwrap_or(i64::MAX);
        if away <= LEAVE_SECONDS {
            return false;
        }
        self.end();
        true
    }

    /// Counts a step. `plays` tells if a tracked program counted. Gives the minutes of study when the
    /// message is due.
    pub fn step(&mut self, plays: bool, seconds: f64, limit: Option<i64>) -> Option<i64> {
        if self.resting_since.is_some() || !(plays || self.timer) {
            self.rest(seconds);
            return None;
        }
        self.away = 0.0;
        self.studied += seconds;
        let limit = limit? as f64 * 60.0;
        if self.studied - self.told_at < limit || self.messages >= MAX_MESSAGES {
            return None;
        }
        self.told_at = self.studied;
        self.messages += 1;
        Some((self.studied / 60.0) as i64)
    }

    /// Counts time without study, such as the sleep of the computer.
    pub fn rest(&mut self, seconds: f64) {
        self.away += seconds;
        if self.away >= REST_SECONDS {
            self.forget();
        }
    }

    pub fn json(&self, limit: Option<i64>) -> Value {
        json!({
            "minutes": limit,
            "studiedSeconds": self.studied as i64,
            "isDue": limit.is_some() && self.messages > 0,
            "restingSince": self.resting_since.map(|since| date_text(&since)),
        })
    }
}

#[cfg(test)]
mod tests {
    use chrono::Duration;

    use super::*;

    const LIMIT: Option<i64> = Some(50);

    /// Studies with a tracked program and gives the messages.
    fn play(breaks: &mut Breaks, minutes: i64) -> Vec<i64> {
        (0..minutes).filter_map(|_| breaks.step(true, 60.0, LIMIT)).collect()
    }

    #[test]
    fn tells_after_each_limit_until_nobody_answers() {
        let mut breaks = Breaks::default();
        assert!(play(&mut breaks, 49).is_empty());
        assert_eq!(breaks.json(LIMIT)["isDue"], false);
        assert_eq!(play(&mut breaks, 1), [50]);
        assert_eq!(breaks.json(LIMIT)["isDue"], true);
        assert_eq!(play(&mut breaks, 600), [100, 150], "a forgotten timer");
        assert_eq!(Breaks::default().step(true, 9000.0, None), None, "the message is off");
    }

    #[test]
    fn only_a_real_rest_starts_again() {
        let mut breaks = Breaks::default();
        play(&mut breaks, 40);
        breaks.step(false, 240.0, LIMIT);
        assert_eq!(play(&mut breaks, 10), [50], "a short look at another window is no rest");
        breaks.step(false, 300.0, LIMIT);
        assert_eq!(breaks.json(LIMIT)["isDue"], false);
        assert!(play(&mut breaks, 49).is_empty());
        breaks.rest(8.0 * 3600.0);
        assert!(play(&mut breaks, 49).is_empty());
    }

    #[test]
    fn a_break_pauses_the_timer_until_it_runs_again() {
        let now = Utc::now();
        let mut breaks = Breaks::default();
        breaks.set_timer(true);
        assert_eq!(breaks.step(false, 3000.0, LIMIT), Some(50));
        breaks.start(now);
        assert_eq!(breaks.json(LIMIT)["restingSince"], date_text(&now));
        assert_eq!(breaks.step(false, 60.0, LIMIT), None);
        assert_eq!(breaks.json(LIMIT)["studiedSeconds"], 0);
        breaks.set_timer(false);
        assert!(breaks.resting_since.is_some(), "the page paused its timer");
        breaks.set_timer(true);
        assert!(breaks.resting_since.is_none());
    }

    #[test]
    fn a_program_counts_again_after_new_input() {
        let start = Utc::now();
        let at = |seconds| start + Duration::seconds(seconds);
        let mut breaks = Breaks::default();
        assert!(breaks.lets_count(0, at(0)));
        breaks.start(start);
        assert!(!breaks.lets_count(0, at(5)), "the user still leaves");
        assert!(!breaks.lets_count(290, at(300)), "no input since the start");
        assert!(breaks.lets_count(1, at(400)));
        assert!(breaks.resting_since.is_none());
    }

    #[test]
    fn saves_the_minutes() {
        let mut store = Store::in_memory().unwrap();
        user::ensure_owner(&mut store, None).unwrap();
        assert_eq!(limit(&store), Some(50));
        set_limit(&mut store, &json!(25)).unwrap();
        assert_eq!(limit(&store), Some(25));
        set_limit(&mut store, &Value::Null).unwrap();
        assert_eq!(limit(&store), None);
        assert!(set_limit(&mut store, &json!(0)).is_err());
    }
}
