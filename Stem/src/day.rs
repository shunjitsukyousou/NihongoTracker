//! The study of one day with its moments, for the host, which shows it beside its own logs.
use chrono::{DateTime, Duration, Utc};

use crate::error::Result;
use crate::logs;
use crate::store::Store;
use crate::views::LogView;

/// A longer time without an answer ends a review session.
const PAUSE: Duration = Duration::minutes(10);

/// When a log was. Only a log of a timer has a start and an end.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Moments {
    pub started: Option<DateTime<Utc>>,
    pub ended: Option<DateTime<Utc>>,
    /// The moment that places the log on a day.
    pub date: DateTime<Utc>,
    pub day_only: bool,
}

/// Answers on the review screen without a long pause between them.
#[derive(Clone, Debug, PartialEq)]
pub struct ReviewSession {
    pub started: DateTime<Utc>,
    pub ended: DateTime<Utc>,
    pub minutes: f64,
    pub reviews: usize,
    pub right: usize,
}

/// The logs that the host selects by their moments.
pub fn logs(store: &Store, is_wanted: impl Fn(&Moments) -> bool) -> Result<Vec<(Moments, LogView)>> {
    let moments = store.logs().values().map(|log| {
        let moments = Moments { started: log.started_at, ended: log.ended_at, date: log.date, day_only: log.day_only };
        (moments, log.id.as_str())
    });
    moments.filter(|(moments, _)| is_wanted(moments)).map(|(moments, id)| Ok((moments, logs::read_one(store, id)?))).collect()
}

/// All review sessions, the oldest first. An answer keeps the moment of its end and its length.
pub fn reviews(store: &Store) -> Vec<ReviewSession> {
    let mut answers: Vec<_> = store.attempts().values().filter(|attempt| attempt.log_id.is_none()).collect();
    answers.sort_by(|a, b| (a.date, &a.id).cmp(&(b.date, &b.id)));
    let mut sessions: Vec<ReviewSession> = Vec::new();
    for answer in answers {
        let seconds = answer.seconds.unwrap_or(0);
        let started = answer.date - Duration::seconds(seconds);
        match sessions.last_mut().filter(|session| started - session.ended <= PAUSE) {
            Some(session) => {
                session.started = session.started.min(started);
                session.ended = answer.date;
            }
            None => sessions.push(ReviewSession { started, ended: answer.date, minutes: 0.0, reviews: 0, right: 0 }),
        }
        let session = sessions.last_mut().expect("the answer has a session");
        session.minutes += seconds as f64 / 60.0;
        session.reviews += 1;
        session.right += usize::from(crate::stats::is_right(answer));
    }
    sessions
}
