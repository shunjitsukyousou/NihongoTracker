//! One day of study with its moments: the logs and the review sessions of both sides. A log has a
//! start and an end only when a timer, a tracked program, or the texthooker gave them. The other logs
//! come without them, because the app does not guess when they were.
use chrono::{DateTime, Duration, NaiveDate, Timelike, Utc};
use serde_json::{json, Value};

use crate::day::DayRule;
use crate::error::Result;
use crate::log::{date_text, Log};
use crate::log_view::{present, LIST_MEDIA};
use crate::stats::minutes;
use crate::store::Store;

/// The moments of a log.
#[derive(Clone, Copy, Debug)]
pub struct Moments {
    pub started: Option<DateTime<Utc>>,
    pub ended: Option<DateTime<Utc>>,
    pub date: DateTime<Utc>,
    pub day_only: bool,
}

impl Moments {
    pub fn of(log: &Log) -> Self {
        Self { started: log.started_at, ended: log.ended_at, date: log.date, day_only: log.day_only }
    }

    /// The start and the end. An older version of the app on another computer can move a log to an
    /// earlier day and keep its moments, and then they are wrong.
    fn measured(&self) -> Option<(DateTime<Utc>, DateTime<Utc>)> {
        self.started.zip(self.ended).filter(|(started, _)| *started <= self.date)
    }

    /// The moment of the save of a log without a start and an end. Older logs of a chosen day have
    /// exactly 12:00, so this time says nothing.
    fn saved(&self, rule: DayRule) -> Option<DateTime<Utc>> {
        let local = self.date.with_timezone(&rule.tz);
        let is_noon = local.hour() == 12 && local.minute() == 0 && local.second() == 0 && local.nanosecond() == 0;
        (self.measured().is_none() && !self.day_only && !is_noon).then_some(self.date)
    }

    /// The part of the log in each hour of the day, as pairs of the hour and the part. A log without a
    /// start and an end is in the hour of its save. Empty without a real time.
    pub fn hours(&self, rule: DayRule) -> Vec<(u32, f64)> {
        let hour = |date: DateTime<Utc>| date.with_timezone(&rule.tz).hour();
        let Some((started, ended)) = self.measured().filter(|(started, ended)| started < ended) else {
            let moment = self.measured().map(|(started, _)| started).or_else(|| self.saved(rule));
            return moment.map(|date| (hour(date), 1.0)).into_iter().collect();
        };
        let all = (ended - started).num_milliseconds() as f64;
        let mut parts = Vec::new();
        let mut from = started;
        while from < ended {
            let local = from.with_timezone(&rule.tz);
            let passed = Duration::minutes(local.minute().into()) + Duration::seconds(local.second().into()) + Duration::nanoseconds(local.nanosecond().into());
            let to = (from + Duration::hours(1) - passed).min(ended);
            parts.push((hour(from), (to - from).num_milliseconds() as f64 / all));
            from = to;
        }
        parts
    }
}

/// The time from the start of a day to the start of the next one.
#[derive(Clone, Copy)]
pub struct Span {
    pub from: DateTime<Utc>,
    pub to: DateTime<Utc>,
}

impl Span {
    pub fn of(rule: DayRule, day: NaiveDate) -> Self {
        Self { from: rule.start_of(day), to: rule.start_of(day.succ_opt().unwrap_or(day)) }
    }

    fn holds(&self, moment: DateTime<Utc>) -> bool {
        (self.from..self.to).contains(&moment)
    }

    pub fn meets(&self, started: DateTime<Utc>, ended: DateTime<Utc>) -> bool {
        self.holds(started) || (started < self.from && ended > self.from)
    }

    /// Whether the day has the log. A log of a session that ended after midnight is on both days, and
    /// not on the day of its save.
    pub fn has(&self, moments: &Moments) -> bool {
        moments.measured().map_or_else(|| self.holds(moments.date), |(started, ended)| self.meets(started, ended))
    }
}

/// The parts of STEM. `stem.rs` reads them, because only it knows both sides.
#[derive(Default)]
pub struct StemDay {
    pub logs: Vec<(Moments, Option<f64>, Value)>,
    pub reviews: Vec<Reviews>,
}

pub struct Reviews {
    pub started: DateTime<Utc>,
    pub ended: DateTime<Utc>,
    pub minutes: f64,
    pub reviews: usize,
    pub right: usize,
}

fn item(side: &str, rule: DayRule, moments: &Moments, minutes: f64, log: Value) -> Value {
    let measured = moments.measured();
    json!({
        "side": side, "minutes": minutes, "log": log,
        "startedAt": measured.map(|(started, _)| date_text(&started)),
        "endedAt": measured.map(|(_, ended)| date_text(&ended)),
        "savedAt": moments.saved(rule).map(|date| date_text(&date)),
    })
}

/// The parts of a day, sorted by their start, and then the logs without one.
pub fn report(store: &Store, rule: DayRule, day: NaiveDate, stem: StemDay, now: DateTime<Utc>) -> Result<Value> {
    let span = Span::of(rule, day);
    let mut items: Vec<(bool, DateTime<Utc>, Value)> = Vec::new();
    let mut add = |moments: &Moments, item: Value| {
        let start = moments.measured().map(|(started, _)| started);
        items.push((start.is_none(), start.unwrap_or(moments.date), item));
    };
    for log in store.logs().filter(|log| !log.unknown_date) {
        let moments = Moments::of(log);
        if span.has(&moments) {
            add(&moments, item("languages", rule, &moments, minutes(log), present(store, log, Some(&LIST_MEDIA))?));
        }
    }
    for (moments, minutes, log) in stem.logs {
        add(&moments, item("stem", rule, &moments, minutes.unwrap_or(0.0), log));
    }
    for session in stem.reviews {
        let Reviews { started, ended, minutes, reviews, right } = session;
        let item = json!({
            "side": "stem", "minutes": minutes, "reviews": reviews, "right": right,
            "startedAt": date_text(&started), "endedAt": date_text(&ended), "savedAt": null,
        });
        items.push((false, started, item));
    }
    items.sort_by_key(|(is_late, start, _)| (*is_late, *start));
    Ok(json!({
        "day": day.to_string(), "today": rule.day_of(now).to_string(),
        "from": date_text(&span.from), "to": date_text(&span.to),
        "items": items.into_iter().map(|(_, _, item)| item).collect::<Vec<_>>(),
    }))
}
