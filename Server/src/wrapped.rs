//! The summary of one year or one month of the languages, and what both sides have together.
use std::collections::{BTreeMap, BTreeSet, HashMap};

use chrono::{DateTime, Datelike, Days, Months, NaiveDate, Utc};
use serde_json::{json, Map, Value};

use crate::achievements::Unlocks;
use crate::day::streaks;
use crate::genres;
use crate::languages;
use crate::level::level_for_xp;
use crate::log::{category, Category, Log};
use crate::shared_study::Shared;
use crate::stats::{minutes, number};
use crate::status::{finished_titles, Finished};
use crate::stem::Study;
use crate::store::Store;
use crate::study_day::Moments;
use crate::user::day_rule;
use crate::xp::round;

const TOP_MEDIA: usize = 5;
const TOP_GENRES: usize = 14;
/// The other titles of the period have little weight for the genres.
const GENRE_MEDIA: usize = 300;
const WATCHED: [&str; 3] = ["anime", "tv show", "movie"];
const READ: [&str; 5] = ["manga", "light-novel", "vn", "game", "book"];
const FIRST_YEAR: i32 = 2000;

#[derive(Clone, Copy, Default)]
struct Sum {
    time: f64,
    xp: i64,
}

impl Sum {
    fn add(&mut self, log: &Log) {
        self.time += minutes(log);
        self.xp += log.xp;
    }
}

struct Title<'a> {
    kind: &'a str,
    media: &'a Value,
    sum: Sum,
    first: DateTime<Utc>,
    last: DateTime<Utc>,
}

impl Title<'_> {
    fn report(&self, store: &Store) -> Value {
        let mut report = title_report(store, self.kind, self.media);
        report["time"] = json!(whole(self.sum.time));
        report["xp"] = json!(self.sum.xp);
        report
    }
}

/// What a card needs to show a title.
pub fn title_report(store: &Store, kind: &str, media: &Value) -> Value {
    let mut report = json!({
        "mediaId": media["contentId"],
        "type": kind,
        "title": media["title"],
        "isAdult": media["isAdult"] == true,
        "isAdultImage": media["isAdultImage"] == true,
        "originalLanguage": languages::to_show(store, kind, media["contentId"].as_str().unwrap_or_default()),
    });
    if media["contentImage"].is_string() {
        report["contentImage"] = media["contentImage"].clone();
    }
    report
}

fn whole(value: f64) -> i64 {
    round(value, 1.0) as i64
}

fn january(year: i32) -> NaiveDate {
    NaiveDate::from_ymd_opt(year, 1, 1).expect("the year is in the range of the calendar")
}

/// A year or one month of it. `next` is the first day after it, and `previous` is the first day of
/// the period before it.
struct Period {
    year: i32,
    month: Option<u32>,
    first: NaiveDate,
    next: NaiveDate,
    previous: NaiveDate,
}

impl Period {
    /// The wanted year or month. Without a year, it is the one of now. `None` means that the period
    /// is not valid. A month that did not start yet is not valid.
    fn read(year: Option<f64>, month: Option<f64>, today: NaiveDate) -> Option<Self> {
        let year = read_year(year, today.year())?;
        let Some(month) = month else {
            let (first, next, previous) = (january(year), january(year + 1), january(year - 1));
            return Some(Self { year, month: None, first, next, previous });
        };
        if month.fract() != 0.0 || !(1.0..=12.0).contains(&month) {
            return None;
        }
        let month = month as u32;
        let first = january(year).with_month(month)?;
        let (next, previous) = (first + Months::new(1), first - Months::new(1));
        (first <= today).then_some(Self { year, month: Some(month), first, next, previous })
    }

    fn days(&self) -> i64 {
        (self.next - self.first).num_days()
    }

    /// An empty value for each day of a month. A year has no days in its chart.
    fn daily<T: Default>(&self) -> Vec<T> {
        let days = if self.month.is_some() { self.days() } else { 0 };
        (0..days).map(|_| T::default()).collect()
    }
}

/// The titles of the period, with the longest time first.
fn titles<'a>(store: &'a Store, logs: &[&'a Log]) -> Vec<Title<'a>> {
    let mut found: BTreeMap<(&str, &str), Title> = BTreeMap::new();
    for log in logs {
        let kind = log.kind.as_str();
        let Some(id) = log.media_id.as_deref().filter(|_| WATCHED.contains(&kind) || READ.contains(&kind)) else {
            continue;
        };
        let Some(media) = store.title(id, kind) else { continue };
        let title = found.entry((id, kind)).or_insert_with(|| Title {
            kind,
            media,
            sum: Sum::default(),
            first: log.date,
            last: log.date,
        });
        title.sum.add(log);
        title.first = title.first.min(log.date);
        title.last = title.last.max(log.date);
    }
    let mut titles: Vec<Title> = found.into_values().collect();
    titles.sort_by(|a, b| b.sum.time.total_cmp(&a.sum.time).then(b.sum.xp.cmp(&a.sum.xp)));
    titles
}

fn top_genres(titles: &[Title]) -> Vec<Value> {
    let mut times: HashMap<&str, f64> = HashMap::new();
    for title in titles.iter().take(GENRE_MEDIA) {
        for genre in genres::of(title.media) {
            *times.entry(genre).or_default() += title.sum.time;
        }
    }
    let mut times: Vec<_> = times.into_iter().collect();
    times.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(b.0)));
    times.into_iter().take(TOP_GENRES).map(|(genre, time)| json!({ "genre": genre, "time": whole(time) })).collect()
}

/// The index with the most time, or `None` without time.
fn peak(times: &[f64]) -> Option<usize> {
    let best = times.iter().copied().fold(0.0, f64::max);
    times.iter().position(|time| *time > 0.0 && *time == best)
}

/// The wanted year, or the one of now. `None` means that the year is not valid.
fn read_year(year: Option<f64>, this_year: i32) -> Option<i32> {
    let year = year.unwrap_or(f64::from(this_year));
    let is_valid = year.fract() == 0.0 && (f64::from(FIRST_YEAR)..=f64::from(this_year)).contains(&year);
    is_valid.then_some(year as i32)
}

/// The study of one day on both sides.
#[derive(Clone, Copy, Default)]
struct BothDay {
    languages: Option<Sum>,
    stem: Option<f64>,
}

impl BothDay {
    fn minutes(&self) -> (f64, f64) {
        (self.languages.map_or(0.0, |sum| sum.time), self.stem.unwrap_or(0.0))
    }

    fn total(&self) -> f64 {
        let (languages, stem) = self.minutes();
        languages + stem
    }
}

/// The XP of the logs without a known date. It counts before the first period, as in the story.
fn undated_xp(store: &Store) -> i64 {
    store.logs().filter(|log| log.unknown_date).map(|log| log.xp).sum()
}

/// What the languages and STEM have together in a year or a month. The rest is in the summary of
/// each side. A day counts for the streak only when both sides have study, as in `study.rs`. The time of
/// shared study is only in STEM, and its XP is only in the languages.
pub fn both(
    store: &Store,
    stem: &Study,
    stem_xp: &BTreeMap<NaiveDate, f64>,
    shared: &Shared,
    (year, month): (Option<f64>, Option<f64>),
    now: DateTime<Utc>,
) -> Option<Value> {
    let rule = day_rule(store);
    let today = rule.day_of(now);
    let this_year = today.year();
    let period = Period::read(year, month, today)?;
    let (year, first, next) = (period.year, period.first, period.next);

    let mut days: BTreeMap<NaiveDate, BothDay> = BTreeMap::new();
    for log in store.logs() {
        // A log without a known date is in no period.
        let Some(date) = log.known_date() else { continue };
        days.entry(rule.day_of(date)).or_default().languages.get_or_insert_default().add(log);
    }
    for day in shared.days(None, rule) {
        days.entry(day).or_default().languages.get_or_insert_default();
    }
    for (day, study) in stem {
        days.entry(*day).or_default().stem = Some(study.minutes);
    }
    let in_period: Vec<(NaiveDate, BothDay)> = days.range(first..next).map(|(day, study)| (*day, *study)).collect();
    let before: Vec<f64> = days.range(period.previous..first).map(|(_, study)| study.total()).collect();
    let with_both: Vec<NaiveDate> =
        in_period.iter().filter(|(_, study)| study.languages.is_some() && study.stem.is_some()).map(|(day, _)| *day).collect();

    let mut monthly = [(0.0, 0.0); 12];
    let mut daily: Vec<(f64, f64)> = period.daily();
    let mut busiest: Option<(NaiveDate, f64)> = None;
    for (day, study) in &in_period {
        let (languages, stem) = study.minutes();
        if let Some(sides) = daily.get_mut(day.day0() as usize) {
            *sides = (languages, stem);
        }
        let month = &mut monthly[day.month0() as usize];
        *month = (month.0 + languages, month.1 + stem);
        if study.total() > busiest.map_or(0.0, |(_, minutes)| minutes) {
            busiest = Some((*day, study.total()));
        }
    }
    let months: BTreeSet<u32> = in_period.iter().map(|(day, _)| day.month()).collect();
    let sides = |(languages, stem): (f64, f64)| json!({ "languages": whole(languages), "stem": whole(stem) });
    let minutes = monthly.iter().fold((0.0, 0.0), |sum, month| (sum.0 + month.0, sum.1 + month.1));

    let language_xp = |from: NaiveDate, to: NaiveDate| -> i64 {
        let own: i64 = days.range(from..to).filter_map(|(_, study)| study.languages).map(|sum| sum.xp).sum();
        own + shared.xp_where(None, |date| (from..to).contains(&rule.day_of(date)))
    };
    let stem_xp = |from: NaiveDate, to: NaiveDate| -> f64 { stem_xp.range(from..to).map(|(_, xp)| xp).sum() };
    let level_before = |day: NaiveDate| {
        let xp = undated_xp(store) + language_xp(NaiveDate::MIN, day) + stem_xp(NaiveDate::MIN, day).round() as i64;
        level_for_xp(xp).max(1)
    };
    let first_year = days.keys().next().map_or(year, |day| day.year()).min(this_year).max(FIRST_YEAR);
    Some(json!({
        "year": year,
        "availableYears": (first_year..=this_year).rev().collect::<Vec<_>>(),
        "month": period.month,
        "daysInPeriod": period.days(),
        "minutes": sides(minutes),
        "xp": { "languages": language_xp(first, next), "stem": whole(stem_xp(first, next)) },
        "previousMinutes": (!before.is_empty()).then(|| whole(before.iter().sum())),
        "daysActive": in_period.len(),
        "daysWithBoth": with_both.len(),
        "monthsActive": months.len(),
        "longestStreak": streaks(&with_both, next).1,
        "mostActiveDay": busiest.map(|(day, minutes)| json!({ "date": day.to_string(), "minutes": whole(minutes) })),
        "level": { "start": level_before(first), "end": level_before(next) },
        "monthly": monthly.map(sides),
        "daily": daily.into_iter().map(sides).collect::<Vec<_>>(),
    }))
}

/// The summary of a year or a month of the languages. `None` means that the period is not valid.
pub fn report(
    store: &Store,
    shared: &Shared,
    (year, month): (Option<f64>, Option<f64>),
    unlocks: Option<&Unlocks>,
    now: DateTime<Utc>,
) -> Option<Value> {
    let rule = day_rule(store);
    let today = rule.day_of(now);
    let this_year = today.year();
    let period = Period::read(year, month, today)?;
    let year = period.year;
    let (start, end) = (rule.start_of(period.first), rule.start_of(period.next));
    let before = rule.start_of(period.previous);
    let dated = || store.logs().filter(|log| !log.unknown_date);
    let mut logs: Vec<&Log> = dated().filter(|log| log.date >= start && log.date < end).collect();
    logs.sort_by(|a, b| a.date.cmp(&b.date).then_with(|| a.id.cmp(&b.id)));

    let mut total = Sum::default();
    let (mut reading, mut listening) = (0.0, 0.0);
    let mut days: BTreeMap<NaiveDate, Sum> = BTreeMap::new();
    let mut months: [BTreeMap<&str, Sum>; 12] = Default::default();
    let mut daily: Vec<BTreeMap<&str, Sum>> = period.daily();
    let (mut hours, mut weekdays) = ([0.0; 24], [0.0; 7]);
    let mut types: BTreeMap<&str, Vec<&Log>> = BTreeMap::new();
    for log in &logs {
        let (day, time) = (rule.day_of(log.date), minutes(log));
        total.add(log);
        match category(&log.kind) {
            Some(Category::Reading) => reading += time,
            Some(Category::Listening) => listening += time,
            None => {}
        }
        days.entry(day).or_default().add(log);
        months[day.month0() as usize].entry(&log.kind).or_default().add(log);
        if let Some(types) = daily.get_mut(day.day0() as usize) {
            types.entry(&log.kind).or_default().add(log);
        }
        weekdays[day.weekday().num_days_from_sunday() as usize] += time;
        // A log of a chosen day has no hour, and its saved time is noon.
        for (hour, part) in Moments::of(log).hours(rule) {
            hours[hour as usize] += time * part;
        }
        types.entry(&log.kind).or_default().push(log);
    }
    days.retain(|_, sum| sum.time > 0.0 || sum.xp > 0);
    let mut busiest: Option<(NaiveDate, Sum)> = None;
    for (&day, &sum) in &days {
        if busiest.is_none_or(|(_, best)| (sum.time, sum.xp) > (best.time, best.xp)) {
            busiest = Some((day, sum));
        }
    }

    let type_times = |types: &BTreeMap<&str, Sum>| -> Map<String, Value> {
        let times = types.iter().filter(|(_, sum)| sum.time > 0.0);
        times.map(|(kind, sum)| (kind.to_string(), json!(whole(sum.time)))).collect()
    };
    let monthly: Vec<Value> = months
        .iter()
        .enumerate()
        .map(|(index, types)| {
            json!({
                "month": index + 1,
                "time": whole(types.values().map(|sum| sum.time).sum()),
                "xp": types.values().map(|sum| sum.xp).sum::<i64>(),
                "types": type_times(types),
            })
        })
        .collect();
    let amounts = |logs: &[&Log]| {
        let sum = |value: fn(&Log) -> Option<f64>| number(logs.iter().filter_map(|log| value(log)).sum());
        json!({
            "logs": logs.len(),
            "xp": logs.iter().map(|log| log.xp).sum::<i64>(),
            "time": whole(logs.iter().map(|log| minutes(log)).sum()),
            "chars": sum(|log| log.chars), "episodes": sum(|log| log.episodes), "pages": sum(|log| log.pages),
        })
    };
    let mut by_type: Vec<Value> = types
        .iter()
        .map(|(kind, logs)| {
            let mut report = amounts(logs);
            report["type"] = json!(kind);
            report
        })
        .collect();
    by_type.sort_by_key(|report| std::cmp::Reverse((report["time"].as_i64(), report["xp"].as_i64())));
    let mut totals = amounts(&logs);
    totals["readingTime"] = json!(whole(reading));
    totals["listeningTime"] = json!(whole(listening));

    let mut previous: Option<Sum> = None;
    dated()
        .filter(|log| log.date >= before && log.date < start)
        .for_each(|log| previous.get_or_insert_default().add(log));
    let level_at = |date| {
        let xp: i64 = dated().filter(|log| log.date < date).map(|log| log.xp).sum();
        level_for_xp(undated_xp(store) + xp + shared.xp_where(store.scope(), |other| other < date)).max(1)
    };
    let first_year = dated().map(|log| rule.day_of(log.date).year()).min().unwrap_or(year).min(this_year);

    let titles = titles(store, &logs);
    let report = |title: &Title| title.report(store);
    let top = |kinds: &[&str]| {
        let titles = titles.iter().filter(|title| kinds.contains(&title.kind));
        titles.take(TOP_MEDIA).map(report).collect::<Vec<_>>()
    };
    let mut completed: BTreeMap<&str, i64> = BTreeMap::new();
    let mut finished: Vec<(DateTime<Utc>, Value)> = Vec::new();
    for Finished { kind, id, dates, .. } in finished_titles(store) {
        let dates: Vec<_> = dates.into_iter().filter(|date| *date >= start && *date < end).collect();
        let Some(first) = dates.iter().min() else { continue };
        *completed.entry(kind).or_default() += dates.len() as i64;
        finished.extend(store.known(id, kind).map(|media| (*first, title_report(store, kind, media))));
    }
    finished.sort_by_key(|(date, _)| *date);

    let more = shared.days(store.scope(), rule).filter(|day| (period.first..period.next).contains(day));
    let streak_days: BTreeSet<NaiveDate> = days.keys().copied().chain(more).collect();
    Some(json!({
        "year": year,
        "timezone": rule.tz.name(),
        "availableYears": (first_year..=this_year).rev().collect::<Vec<_>>(),
        "month": period.month,
        "daysInPeriod": period.days(),
        "totals": totals,
        "previous": previous.map(|sum| json!({ "xp": sum.xp, "time": whole(sum.time) })),
        "daysActive": days.len(),
        "longestStreak": streaks(&streak_days.into_iter().collect::<Vec<_>>(), period.next).1,
        "mostActiveDay": busiest
            .map(|(day, sum)| json!({ "date": day.to_string(), "time": whole(sum.time), "xp": sum.xp })),
        "peakHour": peak(&hours),
        "peakWeekday": peak(&weekdays),
        "monthsActive": monthly.iter().filter(|month| month["time"] != 0 || month["xp"] != 0).count(),
        "monthly": monthly,
        "daily": daily.iter().map(type_times).collect::<Vec<_>>(),
        "level": { "start": level_at(start), "end": level_at(end) },
        "byType": by_type,
        "topWatched": top(&WATCHED),
        "topRead": top(&READ),
        "firstMedia": titles.iter().min_by_key(|title| title.first).map(report),
        "lastMedia": titles.iter().max_by_key(|title| title.last).map(report),
        "genres": top_genres(&titles),
        "completed": { "total": completed.values().sum::<i64>(), "byType": completed },
        "finished": finished.into_iter().map(|(_, title)| title).collect::<Vec<_>>(),
        "achievementsUnlocked": unlocks.map(|unlocks| unlocks.count(period.first, period.next - Days::new(1))),
    }))
}
