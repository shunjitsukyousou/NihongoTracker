//! Three small goals for this week, from the usual week of the owner.
//!
//! Nothing keeps them: the same logs always give the same challenges, so all computers show the same
//! ones. `settings.refusedChallenges` has only the ones that the owner refused in a week.
use std::collections::BTreeSet;

use chrono::{DateTime, Days, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::goals::week_start;
use crate::languages;
use crate::log::{Log, LISTENING_TYPES, READING_TYPES};
use crate::settings;
use crate::stats::{minutes, number};
use crate::stem::Study;
use crate::store::Store;
use crate::user::{day_rule, owner};

/// The number of weeks that make a usual week.
const WEEKS: usize = 4;
/// Fewer weeks with study show no habit.
const MIN_ACTIVE: usize = 2;
const COUNT: usize = 3;

/// The amounts of the weeks before this one, and the one of this week at the end.
type Amounts = [f64; WEEKS + 1];

struct Challenge {
    id: String,
    /// `minutes`, `chars`, `exercises`, or `days`.
    metric: &'static str,
    amounts: Amounts,
}

impl Challenge {
    fn usual(&self) -> f64 {
        self.amounts[..WEEKS].iter().sum::<f64>() / WEEKS as f64
    }

    fn is_habit(&self) -> bool {
        self.amounts[..WEEKS].iter().filter(|amount| **amount > 0.0).count() >= MIN_ACTIVE
    }

    /// A small step above the usual week. `None` means that there is no place for a step.
    fn target(&self) -> Option<f64> {
        let usual = self.usual();
        // Round numbers are easy to remember.
        let up_to = |amount: f64, unit: f64| (amount / unit).ceil() * unit;
        let target = match self.metric {
            "days" => usual.floor() + 1.0,
            "minutes" => up_to(usual + (usual * 0.15).clamp(10.0, 60.0), if usual < 300.0 { 15.0 } else { 30.0 }),
            "chars" => up_to(usual * 1.1, if usual < 50_000.0 { 1000.0 } else { 5000.0 }),
            _ => up_to(usual * 1.15 + 1.0, if usual < 20.0 { 1.0 } else { 5.0 }),
        };
        (self.is_habit() && (self.metric != "days" || target <= 7.0)).then_some(target)
    }
}

/// The challenges of a week. Each group gives one at most, and the groups take turns.
fn choose(store: &Store, stem: &Study, week: NaiveDate) -> Vec<(Challenge, f64)> {
    let rule = day_rule(store);
    let first = week - Days::new(7 * WEEKS as u64);
    let place = |day: NaiveDate| usize::try_from((day - first).num_days()).ok().map(|days| days / 7).filter(|place| *place <= WEEKS);
    let logs: Vec<(usize, NaiveDate, &Log)> = store
        .logs()
        .filter(|log| !log.unknown_date)
        .filter_map(|log| {
            let day = rule.day_of(log.date);
            Some((place(day)?, day, log))
        })
        .collect();
    let of_logs = |amount: &dyn Fn(&Log) -> f64| {
        let mut amounts = Amounts::default();
        logs.iter().for_each(|(place, _, log)| amounts[*place] += amount(log));
        amounts
    };
    let of_stem = |amount: fn(&crate::stem::StudyDay) -> f64| {
        let mut amounts = Amounts::default();
        stem.iter().filter_map(|(day, study)| Some((place(*day)?, study))).for_each(|(place, study)| amounts[place] += amount(study));
        amounts
    };
    let time_of = |types: &'static [&str]| of_logs(&move |log| if types.contains(&log.kind.as_str()) { minutes(log) } else { 0.0 });
    let challenge = |id: &str, metric, amounts| Challenge { id: id.into(), metric, amounts };

    let chars = of_logs(&|log| log.chars.unwrap_or(0.0));
    let studied: BTreeSet<NaiveDate> = logs.iter().map(|(_, day, _)| *day).chain(stem.keys().copied()).collect();
    let mut days = Amounts::default();
    studied.into_iter().filter_map(place).for_each(|place| days[place] += 1.0);
    // The language with the least time gets the challenge, because the other ones have a habit already.
    let codes: BTreeSet<&str> = logs.iter().map(|(_, _, log)| languages::of_log(log)).collect();
    let languages = codes.iter().map(|code| {
        let amounts = of_logs(&|log| if languages::of_log(log) == *code { minutes(log) } else { 0.0 });
        challenge(&format!("language:{code}"), "minutes", amounts)
    });
    let mut languages: Vec<Challenge> = languages.filter(Challenge::is_habit).collect();
    languages.sort_by(|a, b| a.usual().total_cmp(&b.usual()));
    let language = if languages.len() > 1 { languages.into_iter().next() } else { None };

    // The number of the week decides whose turn it is, and what reading and STEM count.
    let turn = usize::try_from((week - NaiveDate::default()).num_days() / 7).unwrap_or(0);
    let pick = |[one, other]: [Challenge; 2]| {
        let (first, second) = if turn.is_multiple_of(2) { (one, other) } else { (other, one) };
        if first.is_habit() { first } else { second }
    };
    let groups = [
        Some(challenge("listening", "minutes", time_of(&LISTENING_TYPES))),
        Some(pick([challenge("chars", "chars", chars), challenge("reading", "minutes", time_of(&READING_TYPES))])),
        Some(pick([
            challenge("exercises", "exercises", of_stem(|day| day.tries as f64)),
            challenge("stem", "minutes", of_stem(|day| day.minutes)),
        ])),
        Some(challenge("days", "days", days)),
        language,
    ];
    let mut found: Vec<(Challenge, f64)> =
        groups.into_iter().flatten().filter_map(|challenge| challenge.target().map(|target| (challenge, target))).collect();
    if !found.is_empty() {
        let start = turn % found.len();
        found.rotate_left(start);
    }
    found.truncate(COUNT);
    found
}

fn refused(store: &Store, week: NaiveDate) -> Vec<String> {
    let saved = &owner(store)["settings"]["refusedChallenges"];
    let ids = saved["ids"].as_array().filter(|_| saved["week"] == week.to_string());
    ids.into_iter().flatten().filter_map(Value::as_str).map(String::from).collect()
}

/// The challenges of this week with their progress. There are fewer than three when the last weeks
/// have too few habits.
pub fn list(store: &Store, stem: &Study, now: DateTime<Utc>) -> Value {
    let week = week_start(store, day_rule(store).day_of(now));
    let refused = refused(store, week);
    let rounded = |amount: f64| number((amount * 10.0).round() / 10.0);
    let view = |(challenge, target): (Challenge, f64)| {
        json!({
            "id": challenge.id, "metric": challenge.metric, "target": number(target),
            "progress": rounded(challenge.amounts[WEEKS]), "usual": rounded(challenge.usual()),
            "isRefused": refused.contains(&challenge.id),
        })
    };
    json!({
        "week": week.to_string(),
        "lastDay": (week + Days::new(6)).to_string(),
        "challenges": choose(store, stem, week).into_iter().map(view).collect::<Vec<_>>(),
    })
}

/// Refuses a challenge of this week, or takes it back.
pub fn refuse(store: &mut Store, body: &Value, now: DateTime<Utc>) -> Result<()> {
    let (Some(id), Some(is_refused)) = (body["id"].as_str().filter(|id| id.len() <= 64), body["isRefused"].as_bool()) else {
        return Err(ApiError::invalid("Validation Error: id"));
    };
    let week = week_start(store, day_rule(store).day_of(now));
    let mut ids = refused(store, week);
    ids.retain(|other| other != id);
    if is_refused {
        ids.push(id.into());
    }
    settings::set(store, "refusedChallenges", json!({ "week": week.to_string(), "ids": ids }))
}
