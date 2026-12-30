//! The statistics page of the profile.
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};

use chrono::{DateTime, Datelike, Days, NaiveDate, Timelike, Utc};
use serde_json::{json, Value};

use crate::day::DayRule;
use crate::languages;
use crate::log::{category, date_text, positive, Category, Log, ANKI, QUIZ};
use crate::media;
use crate::stats::{has_episode_time, minutes, number, user_stats};
use crate::status::finished_track;
use crate::store::{Kind, Store};
use crate::study_day::Moments;
use crate::user::day_rule;

/// The charts show the types in this order.
pub const TYPES: [&str; 14] = [
    "light-novel", "reading", "anime", "vn", "game", "video", "tv show", "movie", "manga", "audio", "book", ANKI, QUIZ, "other",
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
    pub titles: Titles,
    pub top_media: usize,
}

/// The chosen titles as pairs of a type and an ID. `None` means all logs, also the ones without a title.
pub struct Titles(pub Option<HashSet<(String, String)>>);

impl Titles {
    /// Reads a list such as `vn:v11,anime:7`.
    pub fn parse(list: Option<&str>) -> Self {
        let title = |text: &str| text.split_once(':').map(|(kind, id)| (kind.to_string(), id.to_string()));
        Self(list.map(|list| list.split(',').filter_map(title).collect()))
    }

    fn has(&self, log: &Log) -> bool {
        let Some(titles) = &self.0 else { return true };
        log.media_id.clone().is_some_and(|id| titles.contains(&(log.kind.clone(), id)))
    }
}

struct Period {
    from: Option<DateTime<Utc>>,
    /// The first instant after the period.
    to: Option<DateTime<Utc>>,
    days: i64,
}

impl Period {
    /// A log without a known date is only in the statistics of all time.
    fn has(&self, log: &Log) -> bool {
        let is_open = self.from.is_none() && self.to.is_none();
        let is_inside = self.from.is_none_or(|from| log.date >= from) && self.to.is_none_or(|to| log.date < to);
        is_open || (!log.unknown_date && is_inside)
    }
}

fn period(store: &Store, query: &Query, now: DateTime<Utc>) -> Period {
    let rule = query.rule;
    let today = rule.day_of(now);
    let count = |from: NaiveDate, to: NaiveDate| ((to - from).num_days() + 1).max(1);
    let dates = || store.logs().filter(|log| !log.unknown_date && query.titles.has(log)).map(|log| log.date);
    let first_log = || dates().min().map(|date| rule.day_of(date));
    // Chosen titles can be finished long ago, so their days end with their last log.
    let last_log = || dates().max().filter(|_| query.titles.0.is_some()).map(|date| rule.day_of(date));
    if query.start.is_some() || query.end.is_some() {
        return Period {
            from: query.start.map(|day| rule.start_of(day)),
            to: query.end.map(|day| rule.start_of(day + Days::new(1))),
            days: query.start.or_else(first_log).map_or(1, |start| count(start, query.end.unwrap_or(today))),
        };
    }
    let first = match query.range {
        Range::Today => today,
        Range::Week => crate::goals::week_start(store, today),
        Range::Month => today.with_day(1).unwrap_or(today),
        Range::Year => today.with_ordinal(1).unwrap_or(today),
        Range::Total => {
            return Period { from: None, to: None, days: first_log().map_or(1, |first| count(first, last_log().unwrap_or(today))) };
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
        self.untracked += i64::from(log.time.is_none() && (!has_episode_time(log) || log.episodes.is_none()));
    }
}

fn type_report(rule: DayRule, kind: &str, logs: &[&Log]) -> Value {
    let mut sums = Sums::default();
    logs.iter().for_each(|log| sums.add(log));
    let dates = logs.iter().map(|log| {
        let mut entry = json!({
            "date": date_text(&log.date), "unknownDate": log.unknown_date, "xp": log.xp,
            "minutes": number(minutes(log)), "chars": number(log.chars.unwrap_or(0.0)),
        });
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

fn totals(logs: &[&Log], days: i64) -> Value {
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
    json!({
        "totalLogs": sums.logs,
        "totalXp": sums.xp,
        "totalTimeHours": number(sums.minutes / 60.0),
        "readingHours": number(reading / 60.0),
        "listeningHours": number(listening / 60.0),
        "untrackedCount": sums.untracked,
        "totalChars": number(sums.chars),
        "dailyAverageHours": number(sums.minutes / 60.0 / days as f64),
        "dailyAverageChars": number(sums.chars / days as f64),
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
            "language": languages::of_log(log),
            "hours": Moments::of(log).hours(rule),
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
            entry["originalLanguage"] = json!(languages::to_show(store, kind, id));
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

/// The logs of the period with the wanted tags, oldest first. They have all types.
fn logs_of_all_types<'a>(store: &'a Store, query: &Query, period: &Period) -> Vec<&'a Log> {
    let tagged = |log: &Log, tags: &[String]| log.tags.iter().any(|tag| tags.contains(tag));
    let mut logs: Vec<&Log> = store
        .logs()
        .filter(|log| period.has(log) && query.titles.has(log))
        .filter(|log| query.included_tags.is_empty() || tagged(log, &query.included_tags))
        .filter(|log| !tagged(log, &query.excluded_tags))
        .collect();
    logs.sort_by(|a, b| a.date.cmp(&b.date).then_with(|| a.id.cmp(&b.id)));
    logs
}

fn has_type(log: &Log, query: &Query) -> bool {
    query.types.is_empty() || query.types.contains(&log.kind)
}

/// The logs that a query selects, oldest first.
pub fn logs<'a>(store: &'a Store, query: &Query, now: DateTime<Utc>) -> Vec<&'a Log> {
    let mut logs = logs_of_all_types(store, query, &period(store, query, now));
    logs.retain(|log| has_type(log, query));
    logs
}

pub fn report(store: &Store, query: &Query, now: DateTime<Utc>) -> Value {
    let rule = query.rule;
    let period = period(store, query, now);
    let mut logs = logs_of_all_types(store, query, &period);

    // The parts by type show all types, because the page filters them itself.
    let by_type = TYPES.map(|kind| {
        let logs: Vec<&Log> = logs.iter().copied().filter(|log| log.kind == kind).collect();
        type_report(rule, kind, &logs)
    });
    logs.retain(|log| has_type(log, query));
    let reading: Vec<&Log> = logs
        .iter()
        .copied()
        .filter(|log| !log.unknown_date && category(&log.kind) == Some(Category::Reading))
        .collect();
    let stats = user_stats(store, day_rule(store), now, 0);

    let mut report = json!({
        "totals": totals(&logs, period.days),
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
    chosen: &Titles,
    start: Option<NaiveDate>,
    end: Option<NaiveDate>,
) -> Vec<Value> {
    let from = start.map(|day| rule.start_of(day));
    let to = end.map(|day| rule.start_of(day + Days::new(1)));
    let mut titles: HashMap<(&str, &str), Vec<&Log>> = HashMap::new();
    for log in store.logs() {
        let wanted = kind.is_none_or(|kind| kind == log.kind)
            && chosen.has(log)
            // A log without a known date has no place on the line.
            && !log.unknown_date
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
        let finished = status.and_then(|status| finished_track(store, status));
        let days: BTreeSet<NaiveDate> = dates().map(|date| rule.day_of(date)).collect();
        let mut row = json!({
            "mediaId": id,
            "type": kind,
            "title": media["title"]["contentTitleNative"].as_str().unwrap_or(id),
            "originalLanguage": languages::to_show(store, kind, id),
            "firstLogDate": date_text(&first),
            "lastLogDate": date_text(&last),
            "isCompleted": finished.is_some(),
            "logCount": logs.len(),
            "totalTime": number(logs.iter().map(|log| minutes(log)).sum()),
            "totalXp": logs.iter().map(|log| log.xp).sum::<i64>(),
            "activeDates": days.iter().map(NaiveDate::to_string).collect::<Vec<_>>(),
        });
        let optional = [
            ("titleEnglish", &media["title"]["contentTitleEnglish"]),
            ("contentImage", &media["contentImage"]),
            ("completedAt", finished.as_ref().map_or(&Value::Null, |track| &track["completedAt"])),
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
