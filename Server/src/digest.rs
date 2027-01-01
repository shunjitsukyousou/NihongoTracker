//! The weekly and monthly digests of Insights, for the languages and STEM together. A digest is due
//! after `LOCAL_HOUR` on the first day of the next period, in the calendar of the user. The user
//! settings keep the key of the last sent period, so each period sends once, also when the server
//! was off at the due time.
use std::collections::BTreeMap;

use chrono::{DateTime, Datelike, Days, Duration, Months, NaiveDate, Timelike, Utc};
use serde_json::{json, Map, Value};

use crate::achievements::Unlocks;
use crate::error::Result;
use crate::goals::week_start;
use crate::insights::{percent_change, summary};
use crate::notifications::{self, New};
use crate::stem::{Stem, Study};
use crate::store::Store;
use crate::user::{self, day_rule, owner};

pub const LOCAL_HOUR: u32 = 9;
/// Changes smaller than this percentage count as flat.
const FLAT_PERCENT: f64 = 5.0;
const KEEP_DAYS: i64 = 60;
/// The group of the texts in `Frontend/src/text/notifications.json`. The keys are not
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

/// The trend of the study time and its change in whole percent.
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

/// The time and the XP of a period on both sides.
struct Sums {
    languages: f64,
    stem: f64,
    xp: f64,
    achievements: usize,
    has_study: bool,
}

impl Sums {
    fn total(&self) -> f64 {
        self.languages + self.stem
    }
}

/// Reads STEM only once for all periods.
struct Reader {
    study: Study,
    /// With the XP of the shared study.
    stem_xp: BTreeMap<NaiveDate, f64>,
    unlocks: Unlocks,
}

impl Reader {
    fn sums(&self, store: &Store, first: NaiveDate, last: NaiveDate) -> Sums {
        let languages = summary(store, first, last);
        let field = |name: &str| languages[name].as_f64().unwrap_or(0.0);
        let mut stem = self.study.range(first..=last).peekable();
        let has_study = languages["logs"] != 0 || stem.peek().is_some();
        let stem_xp: f64 = self.stem_xp.range(first..=last).map(|(_, xp)| xp).sum();
        Sums {
            languages: field("time"),
            stem: stem.map(|(_, day)| day.minutes).sum(),
            xp: field("xp") + stem_xp,
            achievements: self.unlocks.count(first, last),
            has_study,
        }
    }
}

/// The title with its key. It names the sides that have time.
fn title(frequency: Frequency, sums: &Sums) -> (String, String) {
    let period = if frequency == Frequency::Weekly { "week" } else { "month" };
    let (total, languages, stem) = (hours(sums.total()), hours(sums.languages), hours(sums.stem));
    let xp = sums.xp.round() as i64;
    let (text, form) = match (sums.languages > 0.0, sums.stem > 0.0) {
        (true, true) => (format!("{total} h of study, {languages} h languages and {stem} h STEM"), "Both"),
        (false, true) => (format!("{total} h of STEM study and {xp} XP"), "Stem"),
        _ => (format!("{total} h of immersion and {xp} XP"), ""),
    };
    (format!("Your {period}: {text}"), format!("{TEXTS}.{}{form}Title", frequency.name()))
}

fn hours(minutes: f64) -> f64 {
    (minutes / 60.0 * 10.0).round() / 10.0
}

fn content(current: &Sums, previous: &Sums) -> (String, String, Map<String, Value>) {
    let (trend, change) = trend(current.total(), previous.total());
    let (body, body_key) = match trend {
        "up" => (format!("{change}% more study than the period before."), "trendUp"),
        "down" => (format!("{change}% less study than the period before."), "trendDown"),
        "flat" => ("About the same study as the period before.".to_string(), "trendFlat"),
        _ => ("A fresh start. Keep it going!".to_string(), "trendNew"),
    };
    let mut meta = Map::new();
    let values = [
        ("hours", hours(current.total()).to_string()),
        ("languages", hours(current.languages).to_string()),
        ("stem", hours(current.stem).to_string()),
        ("xp", (current.xp.round() as i64).to_string()),
        ("change", change.to_string()),
    ];
    for (key, value) in values {
        meta.insert(key.into(), json!(value));
    }
    meta.insert("count".into(), json!(current.achievements.to_string()));
    (body, format!("{TEXTS}.{body_key}"), meta)
}

/// The recap of a month, or Insights for a week. A week with only STEM opens the side of STEM.
fn link(store: &Store, frequency: Frequency, period: &Period, sums: &Sums) -> String {
    let name = owner(store)["username"].as_str().unwrap_or_default();
    let name: String = form_urlencoded::byte_serialize(name.as_bytes()).collect::<String>().replace('+', "%20");
    if frequency == Frequency::Monthly {
        return format!("/user/{name}/wrapped?year={}&month={}", period.first.year(), period.first.month());
    }
    let side = if sums.languages == 0.0 && sums.stem > 0.0 { "&side=stem" } else { "" };
    format!("/user/{name}/stats?tab=insights{side}")
}

/// Sends the digests that are due and deletes the expired notifications. Returns the number sent.
pub fn run(store: &mut Store, stem: &Stem, now: DateTime<Utc>) -> Result<usize> {
    notifications::delete_expired(store, now)?;
    let settings = owner(store)["settings"]["insightsDigest"].clone();
    let rule = day_rule(store);
    if now.with_timezone(&rule.tz).hour() < LOCAL_HOUR {
        return Ok(0);
    }
    let today = rule.day_of(now);
    let mut reader = None;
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
        let reader = reader.get_or_insert_with(|| {
            let stem_xp = stem.level_xp_by_day(rule);
            Reader { study: stem.study(rule), unlocks: Unlocks::read(store, &stem_xp, &stem.shared(), now), stem_xp }
        });
        let current = reader.sums(store, period.first, period.last);
        let previous = reader.sums(store, period.previous_first, period.first - Days::new(1));
        let key = period.key.clone();
        let mut changes = vec![user::change(store, |user| user["settings"]["insightsDigest"][frequency.sent_field()] = json!(key))];
        // An empty period is marked as sent, but it sends nothing.
        if current.has_study || previous.has_study {
            let (title, title_key) = title(frequency, &current);
            let (body, body_key, meta) = content(&current, &previous);
            let new = New {
                kind: "insights_digest",
                title,
                title_key: Some(title_key),
                body: Some(body),
                body_key: Some(body_key),
                link: Some(link(store, frequency, &period, &current)),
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
