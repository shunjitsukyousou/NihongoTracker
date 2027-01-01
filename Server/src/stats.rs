//! Totals that come from the logs. The server never stores them, so they always match the logs.
use std::collections::BTreeSet;

use chrono::{DateTime, Datelike, Days, Months, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::day::{streaks, DayRule};
use crate::level::{level_for_xp, xp_for_level};
use crate::log::{category, date_text, positive, Category, Log, ANKI, QUIZ};
use crate::stem::FromStem;
use crate::store::Store;
use crate::xp::EPISODE_MINUTES;

/// Writes whole numbers without a decimal point.
pub fn number(value: f64) -> Value {
    if value.fract() == 0.0 {
        json!(value as i64)
    } else {
        json!(value)
    }
}

/// Whether the episodes of a log give its time when it has none.
pub fn has_episode_time(log: &Log) -> bool {
    matches!(log.kind.as_str(), "anime" | "tv show")
}

/// Minutes of a log. An anime or TV show log without time counts 24 minutes for each episode.
pub fn minutes(log: &Log) -> f64 {
    match positive(log.time) {
        None if has_episode_time(log) => positive(log.episodes).unwrap_or(0.0) * EPISODE_MINUTES,
        time => time.unwrap_or(0.0),
    }
}

fn level_fields(stats: &mut Value, name: &str, xp: i64, has_logs: bool) {
    let level = if has_logs { level_for_xp(xp) } else { 1 };
    stats[format!("{name}Level")] = json!(level);
    stats[format!("{name}Xp")] = json!(xp);
    stats[format!("{name}XpToNextLevel")] = json!(xp_for_level(level + 1));
    stats[format!("{name}XpToCurrentLevel")] = json!(xp_for_level(level));
}

/// The numbers of the account. The main level counts the languages and STEM. A day with shared study is
/// a day of its language.
pub fn user_stats(store: &Store, rule: DayRule, now: DateTime<Utc>, FromStem { xp: stem_xp, shared }: &FromStem) -> Value {
    let has_logs = store.logs().next().is_some();
    let mut stats = json!({});
    let own: i64 = store.logs().map(|log| log.xp).sum();
    let more = shared.xp(store.scope()) + stem_xp;
    level_fields(&mut stats, "user", own + more, has_logs || more > 0);

    let today = rule.day_of(now);
    let days: BTreeSet<NaiveDate> = store
        .logs()
        .filter(|log| !log.unknown_date)
        .map(|log| rule.day_of(log.date))
        .chain(shared.days(store.scope(), rule))
        .filter(|day| *day <= today)
        .collect();
    let days: Vec<NaiveDate> = days.into_iter().collect();
    let (current, longest) = streaks(&days, today);
    stats["currentStreak"] = json!(current);
    stats["longestStreak"] = json!(longest);
    stats
}

/// Minutes of this month and of the same part of the last month. The parts of a month add up to its total.
pub fn dashboard(store: &Store, rule: DayRule, now: DateTime<Utc>) -> Value {
    let today = rule.day_of(now);
    let month = today.with_day(1).expect("each month has a first day");
    let last_month = month - Months::new(1);
    let last_day = (month - Days::new(1)).day();
    let same_day = last_month.with_day(today.day().min(last_day)).expect("day is in the month");
    let sum = |from: DateTime<Utc>, to: DateTime<Utc>| {
        let (mut total, mut reading, mut listening) = (0.0, 0.0, 0.0);
        let (mut anki, mut quiz, mut other) = (0.0, 0.0, 0.0);
        for log in store.logs().filter(|log| !log.unknown_date && log.date >= from && log.date <= to) {
            let time = minutes(log);
            total += time;
            match category(&log.kind) {
                Some(Category::Reading) => reading += time,
                Some(Category::Listening) => listening += time,
                None if log.kind == ANKI => anki += time,
                None if log.kind == QUIZ => quiz += time,
                None => other += time,
            }
        }
        json!({
            "totalTime": number(total), "readingTime": number(reading), "listeningTime": number(listening),
            "ankiTime": number(anki), "quizTime": number(quiz), "otherTime": number(other),
        })
    };
    json!({
        "currentMonth": sum(rule.start_of(month), now),
        // The same time of the day, so both months count the same part of a day.
        "previousMonth": sum(
            rule.start_of(last_month),
            (rule.start_of(same_day) + (now - rule.start_of(today))).min(rule.start_of(month)),
        ),
    })
}

/// Totals for all time, today, this week from `weekStartsOn`, and this month. A log without a known
/// date is only in the total for all time.
fn periods(store: &Store, rule: DayRule, now: DateTime<Utc>, includes: impl Fn(&Log) -> bool) -> Value {
    let today = rule.day_of(now);
    let week = crate::goals::week_start(store, today);
    let month = today.with_day(1).expect("each month has a first day");
    let is_since = |log: &Log, from: Option<DateTime<Utc>>| from.is_none_or(|from| !log.unknown_date && log.date >= from);
    let sum = |from: Option<DateTime<Utc>>| {
        let (mut logs, mut xp) = (0, 0);
        let (mut episodes, mut chars, mut pages, mut time) = (0.0, 0.0, 0.0, 0.0);
        for log in store.logs().filter(|log| includes(log) && is_since(log, from)) {
            logs += 1;
            xp += log.xp;
            episodes += log.episodes.unwrap_or(0.0);
            chars += log.chars.unwrap_or(0.0);
            pages += log.pages.unwrap_or(0.0);
            time += minutes(log);
        }
        json!({
            "logs": logs, "episodes": number(episodes), "characters": number(chars), "pages": number(pages),
            "minutes": number(time), "hours": number((time / 60.0 * 10.0 + 0.5).floor() / 10.0), "xp": xp,
        })
    };
    json!({
        "total": sum(None),
        "today": sum(Some(rule.start_of(today))),
        "thisWeek": sum(Some(rule.start_of(week))),
        "thisMonth": sum(Some(rule.start_of(month))),
    })
}

/// Totals of one title.
pub fn of_title(store: &Store, rule: DayRule, kind: &str, media_id: &str, now: DateTime<Utc>) -> Value {
    let is_title = |log: &Log| log.kind == kind && log.media_id.as_deref() == Some(media_id);
    let mut totals = periods(store, rule, now, is_title);
    let dates = || store.logs().filter(|log| is_title(log)).filter_map(Log::known_date);
    totals["total"]["firstLogDate"] = json!(dates().min().map(|date| date_text(&date)));
    totals["total"]["lastLogDate"] = json!(dates().max().map(|date| date_text(&date)));
    totals["mediaId"] = json!(media_id);
    totals["type"] = json!(kind);
    totals
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Change;
    use chrono::TimeZone;

    fn log(id: &str, date: DateTime<Utc>) -> Change {
        Change::PutLog(Box::new(Log { id: id.into(), kind: "audio".into(), time: Some(60.0), date, ..Log::default() }))
    }

    #[test]
    fn last_month_counts_the_same_part_of_the_day() {
        let mut store = Store::in_memory().unwrap();
        let at = |day, hour| Utc.with_ymd_and_hms(2026, 3, day, hour, 0, 0).unwrap();
        store.apply(vec![log("a", at(1, 8)), log("b", at(1, 20))]).unwrap();
        let now = Utc.with_ymd_and_hms(2026, 4, 1, 12, 0, 0).unwrap();
        let totals = dashboard(&store, DayRule::new("UTC", 0), now);
        assert_eq!(totals["previousMonth"]["totalTime"], json!(60), "the morning of March 1 counts, the evening does not");
    }

    #[test]
    fn the_parts_of_a_month_add_up_to_its_total() {
        let mut store = Store::in_memory().unwrap();
        let date = Utc.with_ymd_and_hms(2026, 3, 5, 12, 0, 0).unwrap();
        let logs = [("vn", 10.0), ("audio", 20.0), ("anki", 40.0), ("quiz", 80.0), ("other", 160.0)].map(|(kind, time)| {
            Change::PutLog(Box::new(Log { id: kind.into(), kind: kind.into(), time: Some(time), date, ..Log::default() }))
        });
        store.apply(logs.into()).unwrap();
        let expected = json!({
            "totalTime": 310, "readingTime": 10, "listeningTime": 20, "ankiTime": 40, "quizTime": 80, "otherTime": 160,
        });
        let now = Utc.with_ymd_and_hms(2026, 3, 20, 12, 0, 0).unwrap();
        assert_eq!(dashboard(&store, DayRule::new("UTC", 0), now)["currentMonth"], expected);
        let next_month = Utc.with_ymd_and_hms(2026, 4, 20, 12, 0, 0).unwrap();
        assert_eq!(dashboard(&store, DayRule::new("UTC", 0), next_month)["previousMonth"], expected);
    }
}
