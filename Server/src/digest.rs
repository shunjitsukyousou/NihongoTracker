//! The weekly and monthly digests of Insights. A digest is due after `LOCAL_HOUR` on the first day
//! of the next period, in the calendar of the user. The user settings keep the key of the last sent
//! period, so each period sends once, also when the server was off at the due time.
use chrono::{DateTime, Datelike, Days, Duration, Months, NaiveDate, Timelike, Utc};
use serde_json::{json, Map, Value};

use crate::error::Result;
use crate::goals::week_start;
use crate::insights::{percent_change, summary};
use crate::notifications::{self, New};
use crate::store::Store;
use crate::user::{self, day_rule, owner};

pub const LOCAL_HOUR: u32 = 9;
/// Changes smaller than this percentage count as flat.
const FLAT_PERCENT: f64 = 5.0;
const KEEP_DAYS: i64 = 60;
/// The group of the texts in `Frontend/src/i18n/locales/en/notifications.json`. The keys are not
/// error codes, so they are built from this name.
const TEXTS: &str = "insights";

#[derive(Clone, Copy, PartialEq, Eq)]
enum Frequency {
    Weekly,
    Monthly,
}

impl Frequency {
    fn name(self) -> &'static str {
        match self {
            Frequency::Weekly => "weekly",
            Frequency::Monthly => "monthly",
        }
    }

    fn sent_field(self) -> &'static str {
        match self {
            Frequency::Weekly => "lastWeeklyKey",
            Frequency::Monthly => "lastMonthlyKey",
        }
    }
}

/// A finished period and the period before it. The days are included.
struct Period {
    key: String,
    first: NaiveDate,
    last: NaiveDate,
    previous_first: NaiveDate,
}

fn last_week(store: &Store, today: NaiveDate) -> Period {
    let current = week_start(store, today);
    let first = current - Days::new(7);
    Period { key: first.to_string(), first, last: current - Days::new(1), previous_first: current - Days::new(14) }
}

fn last_month(today: NaiveDate) -> Period {
    let current = today.with_day(1).expect("the first day exists");
    let first = current - Months::new(1);
    Period {
        key: format!("{}-{:02}", first.year(), first.month()),
        first,
        last: current - Days::new(1),
        previous_first: first - Months::new(1),
    }
}

/// The trend of the immersion time and its change in whole percent.
fn trend(current: f64, previous: f64) -> (&'static str, i64) {
    let Some(change) = percent_change(current, previous).and_then(|change| change.as_f64()) else {
        return ("new", 0);
    };
    // JavaScript rounds a half up, also below zero.
    let whole = (change + 0.5).floor().abs() as i64;
    if change.abs() < FLAT_PERCENT {
        ("flat", whole)
    } else if change > 0.0 {
        ("up", whole)
    } else {
        ("down", whole)
    }
}

fn content(frequency: Frequency, current: &Value, previous: &Value) -> (String, String, String, Map<String, Value>) {
    let time = |summary: &Value| summary["time"].as_f64().unwrap_or(0.0);
    let (trend, change) = trend(time(current), time(previous));
    let hours = (time(current) / 60.0 * 10.0).round() / 10.0;
    let xp = current["xp"].as_f64().unwrap_or(0.0).round() as i64;
    let period = if frequency == Frequency::Weekly { "week" } else { "month" };
    let body = match trend {
        "up" => format!("{change}% more immersion than the period before."),
        "down" => format!("{change}% less immersion than the period before."),
        "flat" => "About the same immersion as the period before.".to_string(),
        _ => "A fresh start. Keep it going!".to_string(),
    };
    let body_key = match trend {
        "up" => "trendUp",
        "down" => "trendDown",
        "flat" => "trendFlat",
        _ => "trendNew",
    };
    let mut meta = Map::new();
    for (key, value) in [("hours", hours.to_string()), ("xp", xp.to_string()), ("change", change.to_string())] {
        meta.insert(key.into(), json!(value));
    }
    // This server has no achievements.
    meta.insert("count".into(), json!("0"));
    (format!("Your {period}: {hours} h of immersion and {xp} XP"), body, format!("{TEXTS}.{body_key}"), meta)
}

fn link(store: &Store) -> String {
    let name = owner(store)["username"].as_str().unwrap_or_default();
    let name: String = form_urlencoded::byte_serialize(name.as_bytes()).collect::<String>().replace('+', "%20");
    format!("/user/{name}/stats?tab=insights")
}

/// Sends the digests that are due and deletes the expired notifications. Returns the number sent.
pub fn run(store: &mut Store, now: DateTime<Utc>) -> Result<usize> {
    notifications::delete_expired(store, now)?;
    let settings = owner(store)["settings"]["insightsDigest"].clone();
    let rule = day_rule(store);
    if now.with_timezone(&rule.tz).hour() < LOCAL_HOUR {
        return Ok(0);
    }
    let today = rule.day_of(now);
    let mut sent = 0;
    for frequency in [Frequency::Weekly, Frequency::Monthly] {
        if settings[frequency.name()] != true {
            continue;
        }
        let period = match frequency {
            Frequency::Weekly => last_week(store, today),
            Frequency::Monthly => last_month(today),
        };
        if settings[frequency.sent_field()] == period.key.as_str() {
            continue;
        }
        let current = summary(store, period.first, period.last);
        let previous = summary(store, period.previous_first, period.first - Days::new(1));
        let key = period.key.clone();
        let mut changes = vec![user::change(store, |user| user["settings"]["insightsDigest"][frequency.sent_field()] = json!(key))];
        // An empty period is marked as sent, but it sends nothing.
        if current["logs"] != 0 || previous["logs"] != 0 {
            let (title, body, body_key, meta) = content(frequency, &current, &previous);
            let new = New {
                kind: "insights_digest",
                title,
                title_key: Some(format!("{TEXTS}.{}Title", frequency.name())),
                body: Some(body),
                body_key: Some(body_key),
                link: Some(link(store)),
                entity_type: Some("insights_digest"),
                entity_id: Some(format!("{}:{}", frequency.name(), period.key)),
                meta,
                expire_at: Some(now + Duration::days(KEEP_DAYS)),
            };
            changes.push(notifications::create(new, now));
            sent += 1;
        }
        store.apply(changes)?;
    }
    Ok(sent)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_last_finished_month() {
        let period = last_month("2026-03-01".parse().unwrap());
        assert_eq!(period.key, "2026-02");
        assert_eq!((period.first.to_string(), period.last.to_string()), ("2026-02-01".into(), "2026-02-28".into()));
        assert_eq!(period.previous_first.to_string(), "2026-01-01");
        assert_eq!(last_month("2026-01-15".parse().unwrap()).key, "2025-12");
    }

    #[test]
    fn names_the_trend() {
        assert_eq!(trend(120.0, 0.0), ("new", 0));
        assert_eq!(trend(103.0, 100.0), ("flat", 3));
        assert_eq!(trend(150.0, 100.0), ("up", 50));
        assert_eq!(trend(25.0, 100.0), ("down", 75));
    }
}
