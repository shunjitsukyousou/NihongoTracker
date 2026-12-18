//! The statistics page of the profile. It leaves out private logs, also for the owner.
use std::collections::{BTreeMap, BTreeSet, HashMap};

use chrono::{DateTime, Datelike, Days, NaiveDate, Timelike, Utc};
use serde_json::{json, Value};

use crate::day::DayRule;
use crate::languages;
use crate::log::{category, date_text, positive, Category, Log};
use crate::media;
use crate::stats::{minutes, number, user_stats};
use crate::store::{Kind, Store};
use crate::user::{day_rule, owner};

/// The charts show the types in this order.
pub const TYPES: [&str; 12] = [
    "light-novel", "reading", "anime", "vn", "game", "video", "tv show", "movie", "manga", "audio", "book", "other",
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Range {
    Today,
    Week,
    Month,
    Year,
    Total,
    Custom,
}

impl Range {
    pub fn parse(name: &str) -> Option<Self> {
        Some(match name {
            "today" => Self::Today,
            "week" => Self::Week,
            "month" => Self::Month,
            "year" => Self::Year,
            "total" => Self::Total,
            "custom" => Self::Custom,
            _ => return None,
        })
    }

    fn name(self) -> &'static str {
        match self {
            Self::Today => "today",
            Self::Week => "week",
            Self::Month => "month",
            Self::Year => "year",
            Self::Total => "total",
            Self::Custom => "custom",
        }
    }
}

pub struct Query {
    pub range: Range,
    /// An empty list means all types.
    pub types: Vec<String>,
    /// Both days are included. They replace the range.
    pub start: Option<NaiveDate>,
    pub end: Option<NaiveDate>,
    pub rule: DayRule,
    pub included_tags: Vec<String>,
    pub excluded_tags: Vec<String>,
    pub top_media: usize,
}

struct Period {
    from: Option<DateTime<Utc>>,
    /// The first instant after the period.
    to: Option<DateTime<Utc>>,
    days: i64,
}

impl Period {
    fn has(&self, date: DateTime<Utc>) -> bool {
        self.from.is_none_or(|from| date >= from) && self.to.is_none_or(|to| date < to)
    }
}

fn period(store: &Store, query: &Query, now: DateTime<Utc>) -> Period {
    let rule = query.rule;
    let today = rule.day_of(now);
    let count = |from: NaiveDate, to: NaiveDate| ((to - from).num_days() + 1).max(1);
    if query.start.is_some() || query.end.is_some() {
        return Period {
            from: query.start.map(|day| rule.start_of(day)),
            to: query.end.map(|day| rule.start_of(day + Days::new(1))),
            days: query.start.map_or(1, |start| count(start, query.end.unwrap_or(today))),
        };
    }
    let first = match query.range {
        Range::Today => today,
        Range::Week => today - Days::new(u64::from(today.weekday().num_days_from_sunday())),
        Range::Month => today.with_day(1).unwrap_or(today),
        Range::Year => today.with_ordinal(1).unwrap_or(today),
        Range::Total => {
            let first = store.logs().filter(|log| !log.private).map(|log| log.date).min();
            return Period { from: None, to: None, days: first.map_or(1, |date| count(rule.day_of(date), today)) };
        }
        Range::Custom => return Period { from: None, to: None, days: 1 },
    };
    Period { from: Some(rule.start_of(first)), to: None, days: count(first, today) }
}

/// The local time of a log for the charts. The day starts at the hour from the settings, and the
/// time of day stays the real one.
fn local_date(rule: DayRule, date: DateTime<Utc>) -> Value {
    let day = rule.day_of(date);
    let time = date.with_timezone(&rule.tz).time().with_nanosecond(0).unwrap_or_default();
    json!({
        "iso": day.and_time(time).format("%Y-%m-%dT%H:%M:%S").to_string(),
        "year": day.year(), "month": day.month(), "day": day.day(),
        "hour": time.hour(), "minute": time.minute(), "second": time.second(),
        "dayKey": day.to_string(),
        "monthKey": day.format("%Y-%m").to_string(),
        "utcMillis": day.and_time(time).and_utc().timestamp_millis(),
    })
}

#[derive(Default)]
struct Sums {
    logs: i64,
    xp: i64,
    chars: f64,
    pages: f64,
    episodes: f64,
    minutes: f64,
    untracked: i64,
}

impl Sums {
    fn add(&mut self, log: &Log) {
        self.logs += 1;
        self.xp += log.xp;
        self.chars += log.chars.unwrap_or(0.0);
        self.pages += log.pages.unwrap_or(0.0);
        self.episodes += log.episodes.unwrap_or(0.0);
        self.minutes += minutes(log);
        self.untracked += i64::from(log.time.is_none() && (log.kind != "anime" || log.episodes.is_none()));
    }
}

fn type_report(rule: DayRule, kind: &str, logs: &[&Log]) -> Value {
    let mut sums = Sums::default();
    logs.iter().for_each(|log| sums.add(log));
    let dates = logs.iter().map(|log| {
        let mut entry = json!({ "date": date_text(&log.date), "unknownDate": log.unknown_date, "xp": log.xp });
        for (field, value) in [("time", log.time), ("episodes", log.episodes)] {
            if let Some(value) = value {
                entry[field] = number(value);
            }
        }
        entry["localDate"] = local_date(rule, log.date);
        entry
    });
    json!({
        "type": kind,
        "count": sums.logs,
        "totalXp": sums.xp,
        "totalChars": number(sums.chars),
        "totalPages": number(sums.pages),
        "totalEpisodes": number(sums.episodes),
        "totalTimeMinutes": number(sums.minutes),
        "totalTimeHours": number(sums.minutes / 60.0),
        "untrackedCount": sums.untracked,
        "dates": dates.collect::<Vec<_>>(),
    })
}

fn totals(store: &Store, query: &Query, logs: &[&Log], days: i64) -> Value {
    let mut sums = Sums::default();
    let (mut reading, mut listening) = (0.0, 0.0);
    for log in logs {
        sums.add(log);
        match category(&log.kind) {
            Some(Category::Reading) => reading += minutes(log),
            Some(Category::Listening) => listening += minutes(log),
            None => {}
        }
    }
    let (mut total, mut chars) = (sums.minutes, sums.chars);
    // Time from before the app has no date, so it is not part of the daily averages.
    let (average_time, average_chars) = (total / 60.0 / days as f64, chars / days as f64);
    let unfiltered = query.range == Range::Total
        && query.types.is_empty()
        && query.start.is_none()
        && query.end.is_none()
        && query.included_tags.is_empty()
        && query.excluded_tags.is_empty()
        // Past totals come from before the app knew languages, so they count as Japanese.
        && store.scope().is_none_or(|language| language == languages::JAPANESE);
    if unfiltered {
        let manual = |field: &str| owner(store)["manualImmersion"][field].as_f64().unwrap_or(0.0);
        reading += manual("readingTime");
        listening += manual("listeningTime");
        total += manual("time") + manual("readingTime") + manual("listeningTime");
        chars += manual("chars");
    }
    json!({
        "totalLogs": sums.logs,
        "totalXp": sums.xp,
        "totalTimeHours": number(total / 60.0),
        "readingHours": number(reading / 60.0),
        "listeningHours": number(listening / 60.0),
        "untrackedCount": sums.untracked,
        "totalChars": number(chars),
        "dailyAverageHours": number(average_time),
        "dailyAverageChars": number(average_chars),
        "dayCount": days,
    })
}

fn speed_points(rule: DayRule, logs: &[&Log]) -> Vec<Value> {
    let mut points = Vec::new();
    for log in logs {
        let Some(time) = positive(log.time) else { continue };
        let (chars, pages) = (positive(log.chars), positive(log.pages));
        if chars.is_none() && pages.is_none() {
            continue;
        }
        let mut point = json!({
            "_id": log.id, "date": date_text(&log.date), "type": log.kind, "time": number(time),
            "charsPerHour": chars.map(|chars| number(chars * 60.0 / time)),
        });
        for (field, value) in [("chars", log.chars), ("pages", log.pages)] {
            if let Some(value) = value {
                point[field] = number(value);
            }
        }
        point["localDate"] = local_date(rule, log.date);
        points.push(point);
    }
    points
}

fn speed_by_difficulty(store: &Store, logs: &[&Log]) -> Vec<Value> {
    let point = |log: &&Log| {
        let (time, chars, id) = (positive(log.time)?, positive(log.chars)?, log.media_id.as_deref()?);
        Some(json!({
            "date": date_text(&log.date),
            "type": log.kind,
            "mediaId": id,
            "mediaTitle": media::name(store.media(id, &log.kind)).unwrap_or(id),
            "difficulty": number(store.difficulty(id)?),
            "charsPerHour": number(chars * 60.0 / time),
        }))
    };
    logs.iter().filter_map(point).collect()
}

fn top_media(store: &Store, logs: &[&Log], limit: usize) -> Vec<Value> {
    let mut titles: BTreeMap<(&str, &str), Sums> = BTreeMap::new();
    for log in logs {
        if let Some(id) = log.media_id.as_deref().filter(|id| !id.is_empty()) {
            titles.entry((id, &log.kind)).or_default().add(log);
        }
    }
    let mut titles: Vec<_> = titles.into_iter().collect();
    titles.sort_by(|(_, a), (_, b)| {
        b.minutes.total_cmp(&a.minutes).then(b.chars.total_cmp(&a.chars)).then(b.xp.cmp(&a.xp))
    });
    let report = |((id, kind), sums): ((&str, &str), Sums)| {
        let media = store.media(id, kind);
        // VNDB marks many VNs as adult although their covers are safe.
        let adult_field = if kind == "vn" { "isAdultImage" } else { "isAdult" };
        let mut entry = json!({
            "mediaId": id,
            "type": kind,
            "isAdultImage": media.is_some_and(|media| media[adult_field] == true),
            "hours": number(sums.minutes / 60.0),
            "chars": number(sums.chars),
            "episodes": number(sums.episodes),
        });
        if let Some(media) = media {
            entry["title"] = media["title"].clone();
            entry["image"] = ["contentImage", "coverImage"]
                .into_iter()
                .map(|field| &media[field])
                .find(|image| image.is_string())
                .cloned()
                .unwrap_or_default();
        }
        entry
    };
    titles.into_iter().take(limit).map(report).collect()
}

pub fn report(store: &Store, query: &Query, now: DateTime<Utc>) -> Value {
    let rule = query.rule;
    let period = period(store, query, now);
    let tagged = |log: &Log, tags: &[String]| log.tags.iter().any(|tag| tags.contains(tag));
    let mut logs: Vec<&Log> = store
        .logs()
        .filter(|log| !log.private && period.has(log.date))
        .filter(|log| query.included_tags.is_empty() || tagged(log, &query.included_tags))
        .filter(|log| !tagged(log, &query.excluded_tags))
        .collect();
    logs.sort_by(|a, b| a.date.cmp(&b.date).then_with(|| a.id.cmp(&b.id)));

    // The parts by type show all types, because the page filters them itself.
    let by_type = TYPES.map(|kind| {
        let logs: Vec<&Log> = logs.iter().copied().filter(|log| log.kind == kind).collect();
        type_report(rule, kind, &logs)
    });
    logs.retain(|log| query.types.is_empty() || query.types.contains(&log.kind));
    let reading: Vec<&Log> = logs
        .iter()
        .copied()
        .filter(|log| !log.unknown_date && category(&log.kind) == Some(Category::Reading))
        .collect();
    let stats = user_stats(store, day_rule(store), now);

    let mut report = json!({
        "totals": totals(store, query, &logs, period.days),
        "statsByType": by_type,
        "readingSpeedData": speed_points(rule, &reading),
        "readingSpeedByDifficultyData": speed_by_difficulty(store, &reading),
        "timeRange": query.range.name(),
        "selectedType": if query.types.is_empty() { "all".into() } else { query.types.join(",") },
        "timezone": rule.tz.name(),
        "streaks": { "currentStreak": stats["currentStreak"], "longestStreak": stats["longestStreak"] },
    });
    if query.top_media > 0 {
        report["topMedia"] = json!(top_media(store, &logs, query.top_media));
    }
    report
}

/// The titles of the timeline, with the days that have a log.
pub fn timeline(
    store: &Store,
    rule: DayRule,
    kind: Option<&str>,
    start: Option<NaiveDate>,
    end: Option<NaiveDate>,
) -> Vec<Value> {
    let from = start.map(|day| rule.start_of(day));
    let to = end.map(|day| rule.start_of(day + Days::new(1)));
    let mut titles: HashMap<(&str, &str), Vec<&Log>> = HashMap::new();
    for log in store.logs() {
        let wanted = !log.private
            && kind.is_none_or(|kind| kind == log.kind)
            && from.is_none_or(|from| log.date >= from)
            && to.is_none_or(|to| log.date < to);
        if let Some(id) = log.media_id.as_deref().filter(|_| wanted) {
            titles.entry((id, &log.kind)).or_default().push(log);
        }
    }
    let mut rows: Vec<(DateTime<Utc>, Value)> = Vec::new();
    for ((id, kind), logs) in titles {
        let Some(media) = store.title(id, kind) else { continue };
        let dates = || logs.iter().map(|log| log.date);
        let (Some(first), Some(last)) = (dates().min(), dates().max()) else { continue };
        let status = store.document(Kind::MediaStatus, &format!("{kind}:{id}")).filter(|_| kind != "video");
        let days: BTreeSet<NaiveDate> = dates().map(|date| rule.day_of(date)).collect();
        let mut row = json!({
            "mediaId": id,
            "type": kind,
            "title": media["title"]["contentTitleNative"].as_str().unwrap_or(id),
            "firstLogDate": date_text(&first),
            "lastLogDate": date_text(&last),
            "isCompleted": status.is_some_and(|status| status["completed"] == true),
            "logCount": logs.len(),
            "totalTime": number(logs.iter().map(|log| minutes(log)).sum()),
            "totalXp": logs.iter().map(|log| log.xp).sum::<i64>(),
            "activeDates": days.iter().map(NaiveDate::to_string).collect::<Vec<_>>(),
        });
        let optional = [
            ("titleEnglish", &media["title"]["contentTitleEnglish"]),
            ("contentImage", &media["contentImage"]),
            ("completedAt", status.map_or(&Value::Null, |status| &status["completedAt"])),
        ];
        for (field, value) in optional {
            if !value.is_null() {
                row[field] = value.clone();
            }
        }
        rows.push((first, row));
    }
    rows.sort_by(|(a, x), (b, y)| a.cmp(b).then_with(|| x["mediaId"].as_str().cmp(&y["mediaId"].as_str())));
    rows.into_iter().map(|(_, row)| row).collect()
}
