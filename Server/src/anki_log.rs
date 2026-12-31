//! Logs the reviews of Anki without a press, some minutes before the day of the owner ends. Reviews
//! that a run missed go to the day when they happened. `api/anki_log.rs` runs it.
use std::collections::BTreeMap;

use chrono::{DateTime, Duration, NaiveDate, SubsecRound, Utc};
use serde_json::{json, Value};

use crate::anki::{self, review_id, Pending};
use crate::day::DayRule;
use crate::error::Result;
use crate::log::{new_id, next_moment, Log, ANKI};
use crate::store::{Change, Kind, Store};
use crate::xp::{self, Amounts};
use crate::{languages, log_check, settings, user};

/// The time before the end of the day. A sync with AnkiWeb and a start of Anki must fit in it.
const LEAD: Duration = Duration::minutes(5);
const SETTING: &str = "ankiAutoLog";
const MINUTE: f64 = 60_000.0;

/// What the background work remembers until the app closes.
#[derive(Default)]
pub struct State {
    /// The last day whose run is complete.
    pub done: Option<NaiveDate>,
    /// The last day with a sync with AnkiWeb, good or bad. One for each day is enough.
    pub synced: Option<NaiveDate>,
    /// The last day on which the app opened Anki.
    pub opened: Option<NaiveDate>,
    /// The last look for reviews of earlier days.
    pub looked: Option<DateTime<Utc>>,
    /// Why the last run did not open Anki or did not sync it, for the check-up page.
    pub problem: Option<Problem>,
}

#[derive(Clone, Debug)]
pub struct Problem {
    /// `open` or `sync`.
    pub part: &'static str,
    pub text: String,
}

/// It is on until the owner turns it off.
pub fn is_on(store: &Store) -> bool {
    user::owner(store)["settings"][SETTING]["isOn"] != false
}

/// Turns it on or off. It never logs reviews from before the day of this change.
pub fn switch(store: &mut Store, is_on: bool, now: DateTime<Utc>) -> Result<()> {
    let rule = user::day_rule(store);
    let since = rule.start_of(rule.day_of(now)).timestamp_millis();
    settings::set(store, SETTING, json!({ "isOn": is_on, "since": since }))
}

/// The time in milliseconds from which reviews count. The first call sets it to the start of the day, so an update
/// of the app does not log the old days that the owner left out.
pub fn since(store: &mut Store, now: DateTime<Utc>) -> Result<i64> {
    let saved = |store: &Store| user::owner(store)["settings"][SETTING]["since"].as_i64();
    if saved(store).is_none() {
        switch(store, true, now)?;
    }
    Ok(saved(store).unwrap_or(i64::MAX))
}

/// The day of a moment, and the time of its run.
pub fn run_of(rule: DayRule, now: DateTime<Utc>) -> (NaiveDate, DateTime<Utc>) {
    let day = rule.day_of(now);
    (day, rule.start_of(day.succ_opt().unwrap_or(day)) - LEAD)
}

pub fn view(store: &Store, problem: Option<&Problem>, now: DateTime<Utc>) -> Value {
    let (_, at) = run_of(user::day_rule(store), now);
    let problem = problem.map(|problem| json!({ "part": problem.part, "text": problem.text }));
    json!({ "isOn": is_on(store), "at": crate::log::date_text(&at), "problem": problem })
}

/// The attached decks for a request to Anki, with the reviews after `since`.
pub fn attached(store: &Store, since: i64) -> Vec<Value> {
    let mut decks = anki::decks(store);
    for deck in &mut decks {
        deck["loggedUntil"] = json!(deck["loggedUntil"].as_i64().unwrap_or_default().max(since));
    }
    decks
}

/// The reviews of one deck on one day that no log covers.
#[derive(Debug, PartialEq)]
pub struct DayReviews {
    pub deck: String,
    pub day: NaiveDate,
    /// The newest review before them, or the start of the day. The Anki page has the same value on that day, so
    /// its logs have the same key.
    from: i64,
    pending: Pending,
}

/// Separates the reviews by their deck and their day, up to `last`.
pub fn by_day(rule: DayRule, attached: &[Value], found: &[(usize, Value)], last: NaiveDate) -> Vec<DayReviews> {
    let mut days: BTreeMap<(usize, NaiveDate), DayReviews> = BTreeMap::new();
    for (index, rows) in found {
        for row in rows.as_array().into_iter().flatten() {
            let Some(day) = review_id(row).and_then(DateTime::from_timestamp_millis).map(|date| rule.day_of(date)) else { continue };
            if day > last {
                continue;
            }
            let deck = &attached[*index];
            let reviews = days.entry((*index, day)).or_insert_with(|| DayReviews {
                deck: deck["_id"].as_str().unwrap_or_default().into(),
                day,
                from: deck["loggedUntil"].as_i64().unwrap_or_default().max(rule.start_of(day).timestamp_millis()),
                pending: Pending::default(),
            });
            reviews.pending.add_row(row);
        }
    }
    days.into_values().filter(|reviews| reviews.pending.time > 0).collect()
}

/// The newest log of a deck on a day that covers reviews of Anki.
fn log_of_day<'a>(store: &'a Store, rule: DayRule, deck: &str, day: NaiveDate) -> Option<&'a Log> {
    let start = format!("anki:{deck}:");
    let is_of_deck = |log: &&Log| log.client_operation_id.as_deref().is_some_and(|key| key.starts_with(&start));
    store
        .logs()
        .filter(is_of_deck)
        .filter(|log| log.kind == ANKI && !log.unknown_date && rule.day_of(log.date) == day)
        .max_by_key(|log| log.date)
}

/// Saves the log of the reviews together with the new `loggedUntil` of the deck. The reviews of an earlier day
/// go to a log that this day already has, so the ones after a run make no small log of their own.
pub fn save(store: &mut Store, reviews: &DayReviews, now: DateTime<Utc>) -> Result<()> {
    let DayReviews { deck: id, day, from, pending } = reviews;
    // The owner can log, skip, or remove the deck while Anki answers.
    let Some(mut deck) = store.document(Kind::AnkiDeck, id).cloned() else { return Ok(()) };
    if deck["loggedUntil"].as_i64().unwrap_or_default() > *from {
        return Ok(());
    }
    let rule = user::day_rule(store);
    let is_today = *day == rule.day_of(now);
    let key = format!("anki:{id}:{from}");
    let minutes = (pending.time as f64 / MINUTE).round();
    let earlier = if is_today { None } else { log_of_day(store, rule, id, *day).cloned() };
    let log = if store.log_of_operation(&key).is_some() {
        None
    } else if let Some(before) = earlier {
        (minutes > 0.0).then(|| with_more(store, before, minutes))
    } else {
        Some(new_log(store, &deck, key, minutes.max(1.0), (!is_today).then(|| rule.start_of(*day)), now)?)
    };
    deck["loggedUntil"] = json!(pending.until);
    deck["updatedAt"] = json!(crate::log::date_text(&Utc::now()));
    let mut changes: Vec<Change> = log.into_iter().map(|log| Change::PutLog(Box::new(log))).collect();
    changes.push(Change::Put(Kind::AnkiDeck, id.clone(), deck));
    store.apply(changes)
}

fn with_more(store: &Store, before: Log, minutes: f64) -> Log {
    let mut log = before.clone();
    log.time = Some(before.time.unwrap_or(0.0) + minutes);
    log.updated_at = Utc::now();
    log_check::forget_marks(&before, &mut log);
    let (xp, breakdown) = xp::for_edited_log(store, &before, &log);
    log.xp = xp;
    log.xp_breakdown = Some(breakdown);
    log
}

/// The log that the button of the page makes. An earlier day has no real time, so its log is at noon, as an
/// import does it. An odd amount gets no mark, so the page of the odd logs shows it.
fn new_log(store: &Store, deck: &Value, key: String, minutes: f64, earlier: Option<DateTime<Utc>>, now: DateTime<Utc>) -> Result<Log> {
    let name = deck["name"].as_str().unwrap_or_default().to_string();
    let saved = next_moment();
    let mut log = Log {
        id: new_id(),
        user: user::owner_id(store),
        kind: ANKI.into(),
        media_title: Some(name.clone()),
        description: name,
        client_operation_id: Some(key),
        time: Some(minutes),
        // The database keeps only milliseconds.
        date: earlier.map_or(now.trunc_subsecs(3), |start| start + Duration::hours(12)),
        day_only: earlier.is_some(),
        language: languages::stored(deck["language"].as_str().unwrap_or(languages::JAPANESE).into()),
        created_at: saved,
        updated_at: saved,
        ..Log::default()
    };
    log.validate()?;
    let (xp, breakdown) = xp::for_new_log(store, &Amounts::from(&log), languages::of_log(&log), None);
    log.xp = xp;
    log.xp_breakdown = Some(breakdown);
    Ok(log)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::log::parse_date;

    fn at(text: &str) -> DateTime<Utc> {
        parse_date(text).unwrap()
    }

    #[test]
    fn runs_before_the_day_of_the_owner_ends() {
        let rule = DayRule::new("America/Sao_Paulo", 4);
        let (day, run) = run_of(rule, at("2026-03-02T06:00:00Z"));
        assert_eq!((day.to_string().as_str(), run), ("2026-03-01", at("2026-03-02T06:55:00Z")), "03:00 is still March 1");
    }

    #[test]
    fn separates_the_reviews_by_day() {
        let rule = DayRule::new("America/Sao_Paulo", 0);
        let id = |text: &str| at(text).timestamp_millis();
        let row = |text: &str, time: i64| json!([id(text), 1, 0, 3, 1, 0, 2500, time, 1]);
        let logged = id("2026-03-01T15:00:00Z");
        let decks = [json!({ "_id": "a", "loggedUntil": logged })];
        // The rows of a subdeck are a list of their own.
        let found = [
            (0, json!([row("2026-03-02T02:30:00Z", 1000), row("2026-03-02T03:30:00Z", 2000)])),
            (0, json!([row("2026-03-02T02:40:00Z", 4000), row("2026-03-03T12:00:00Z", 8000)])),
        ];
        let days = by_day(rule, &decks, &found, "2026-03-02".parse().unwrap());
        let shown: Vec<_> = days.iter().map(|item| (item.day.to_string(), item.from, item.pending.time, item.pending.until)).collect();
        assert_eq!(
            shown,
            [
                ("2026-03-01".to_string(), logged, 5000, id("2026-03-02T02:40:00Z")),
                ("2026-03-02".to_string(), id("2026-03-02T03:00:00Z"), 2000, id("2026-03-02T03:30:00Z")),
            ]
        );
    }
}
