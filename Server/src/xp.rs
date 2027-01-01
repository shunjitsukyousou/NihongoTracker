//! XP formula v3. An hour of immersion gives 135 XP at any reading speed. A title above the
//! user's comfort adds up to 30 percent, and no title removes XP.
use chrono::{DateTime, Duration, Utc};

use crate::languages;
use crate::level::continuous_level;
use crate::log::{category, positive, Category, Log, XpBreakdown, ANKI, QUIZ};
use crate::store::Store;

pub const FORMULA_VERSION: i64 = 3;
pub const XP_PER_MINUTE: f64 = 135.0 / 60.0;
const FALLBACK_SPEED: f64 = 9450.0;
const MIN_SPEED: f64 = 3000.0;
const MAX_SPEED: f64 = 30000.0;
/// A log with few characters and a long time gets credit only for this speed.
pub const MIN_PLAUSIBLE_SPEED: f64 = 800.0;
const CHARS_PER_PAGE: f64 = 250.0;
const MANGA_CHARS_PER_PAGE: f64 = 86.0;
pub const EPISODE_MINUTES: f64 = 24.0;
/// Part of the game time is play without language, unless characters prove otherwise.
const GAME_TIME_FACTOR: f64 = 0.75;
pub const MAX_BONUS: f64 = 0.3;
pub const JITEN_MAX: f64 = 5.0;
const COMFORT_CURVE_K: f64 = 25.0;
pub const CHALLENGE_GAP: f64 = 10.0;
const HISTORY_LIMIT: f64 = 5.0;
pub const HISTORY_DAYS: i64 = 90;
pub const HISTORY_MIN_HOURS: f64 = 10.0;
const SPEED_SAMPLES: usize = 50;
const MIN_SPEED_SAMPLES: usize = 5;

#[derive(Clone, Copy, Debug)]
pub struct Amounts<'a> {
    pub kind: &'a str,
    pub time: Option<f64>,
    pub chars: Option<f64>,
    pub pages: Option<f64>,
    pub episodes: Option<f64>,
}

impl<'a> From<&'a Log> for Amounts<'a> {
    fn from(log: &'a Log) -> Self {
        Self { kind: &log.kind, time: log.time, chars: log.chars, pages: log.pages, episodes: log.episodes }
    }
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Context {
    pub speed: Option<f64>,
    pub difficulty: Option<f64>,
    pub category_level: f64,
    pub consumed_difficulty: Option<f64>,
    /// The comfort from the creation of the log, so an edit does not change the bonus.
    pub comfort: Option<f64>,
}

/// JavaScript rounds a half up, and Rust rounds it away from zero.
pub fn round(value: f64, scale: f64) -> f64 {
    (value * scale + 0.5).floor() / scale
}

/// Converts the Jiten scale (0 to 5) to the scale of the formula (0 to 100).
pub fn normalize_jiten(difficulty: Option<f64>) -> Option<f64> {
    difficulty.filter(|value| *value >= 0.0).map(|value| ((value / JITEN_MAX) * 100.0).clamp(0.0, 100.0))
}

pub fn effective_comfort(level: f64, consumed: Option<f64>) -> f64 {
    let level = level.max(0.0);
    let comfort = (100.0 * level) / (level + COMFORT_CURVE_K);
    let Some(consumed) = consumed else { return comfort };
    let adjustment = (consumed.clamp(0.0, 100.0) - comfort).clamp(-HISTORY_LIMIT, HISTORY_LIMIT);
    (comfort + adjustment).clamp(0.0, 100.0)
}

pub fn target_difficulty(comfort: f64) -> f64 {
    (comfort.clamp(0.0, 100.0) + CHALLENGE_GAP).min(100.0)
}

pub fn multiplier(difficulty: Option<f64>, comfort: f64) -> f64 {
    let Some(difficulty) = difficulty else { return 1.0 };
    let gap = target_difficulty(comfort) - comfort;
    if gap <= 0.0 {
        return 1.0;
    }
    1.0 + MAX_BONUS * ((difficulty.clamp(0.0, 100.0) - comfort) / gap).clamp(0.0, 1.0)
}

fn minutes_from_chars(chars: f64, speed: Option<f64>) -> f64 {
    let speed = positive(speed).map_or(FALLBACK_SPEED, |speed| speed.clamp(MIN_SPEED, MAX_SPEED));
    (chars / speed) * 60.0
}

/// The characters of a page, for the types that have pages.
pub fn chars_per_page(kind: &str) -> Option<f64> {
    match kind {
        "manga" => Some(MANGA_CHARS_PER_PAGE),
        "reading" | "light-novel" | "book" => Some(CHARS_PER_PAGE),
        _ => None,
    }
}

fn chars_from_pages(amounts: &Amounts) -> Option<f64> {
    let per_page = chars_per_page(amounts.kind)?;
    positive(amounts.pages).map(|pages| pages * per_page)
}

fn episode_minutes(amounts: &Amounts) -> Option<f64> {
    matches!(amounts.kind, "anime" | "tv show")
        .then(|| positive(amounts.episodes))
        .flatten()
        .map(|episodes| episodes * EPISODE_MINUTES)
}

/// Returns the minutes that count and whether characters prove them.
fn credited_minutes(amounts: &Amounts, speed: Option<f64>) -> (f64, bool) {
    match category(amounts.kind) {
        // The time counts for the main level and the language, but not for reading or listening.
        None if matches!(amounts.kind, ANKI | QUIZ) => (positive(amounts.time).unwrap_or(0.0), false),
        None => (0.0, false),
        Some(Category::Listening) => {
            (positive(amounts.time).or_else(|| episode_minutes(amounts)).unwrap_or(0.0), false)
        }
        Some(Category::Reading) => match (positive(amounts.time), positive(amounts.chars)) {
            (Some(time), Some(chars)) => (time.min((chars / MIN_PLAUSIBLE_SPEED) * 60.0), true),
            (Some(time), None) => (time, false),
            (None, Some(chars)) => (minutes_from_chars(chars, speed), true),
            (None, None) => {
                (chars_from_pages(amounts).map_or(0.0, |chars| minutes_from_chars(chars, speed)), false)
            }
        },
    }
}

pub fn compute(amounts: &Amounts, context: &Context) -> (i64, XpBreakdown) {
    let (minutes, has_chars) = credited_minutes(amounts, context.speed);
    let factor = if amounts.kind == "game" && !has_chars { GAME_TIME_FACTOR } else { 1.0 };
    let base = (minutes * XP_PER_MINUTE * factor).floor();
    let comfort = context
        .comfort
        .unwrap_or_else(|| effective_comfort(context.category_level, context.consumed_difficulty));
    let bonus = multiplier(context.difficulty, comfort);
    let breakdown = XpBreakdown {
        base_xp: base as i64,
        time_credited_min: round(minutes, 100.0),
        difficulty: context.difficulty,
        category_level_at: round(context.category_level, 10000.0),
        comfort_at: Some(round(comfort, 10000.0)),
        target_difficulty: Some(round(target_difficulty(comfort), 10000.0)),
        multiplier: round(bonus, 1000.0),
        version: FORMULA_VERSION,
        extra: Default::default(),
    };
    ((base * bonus).floor() as i64, breakdown)
}

/// Approximate minutes of a log. They weight the difficulty samples.
pub fn rough_minutes(amounts: &Amounts) -> f64 {
    positive(amounts.time)
        .or_else(|| episode_minutes(amounts))
        .or_else(|| positive(amounts.chars).map(|chars| (chars / FALLBACK_SPEED) * 60.0))
        .or_else(|| chars_from_pages(amounts).map(|chars| (chars / FALLBACK_SPEED) * 60.0))
        .unwrap_or(0.0)
}

pub fn weighted_median(mut samples: Vec<(f64, f64)>) -> Option<f64> {
    samples.retain(|(_, weight)| *weight > 0.0);
    samples.sort_by(|a, b| a.0.total_cmp(&b.0));
    let target = samples.iter().map(|(_, weight)| weight).sum::<f64>() * 0.5;
    let mut sum = 0.0;
    for (value, weight) in &samples {
        sum += weight;
        if sum >= target {
            return Some(*value);
        }
    }
    samples.last().map(|(value, _)| *value)
}

pub fn median(mut values: Vec<f64>) -> Option<f64> {
    values.sort_by(f64::total_cmp);
    let middle = values.len() / 2;
    match values.len() {
        0 => None,
        length if length % 2 == 0 => Some((values[middle - 1] + values[middle]) / 2.0),
        _ => Some(values[middle]),
    }
}

/// The logs of one language. Speed, level, and comfort in one language say nothing about another.
fn in_language<'a>(store: &'a Store, language: &'a str) -> impl Iterator<Item = &'a Log> {
    store.logs().filter(move |log| languages::of_log(log) == language)
}

fn reading_speed(store: &Store, kind: &str, language: &str) -> Option<f64> {
    if category(kind) != Some(Category::Reading) {
        return None;
    }
    speed_of(store, kind, language)
}

/// The reading speed for a title of any type. A type outside reading uses all reading logs.
pub fn title_reading_speed(store: &Store, kind: &str, language: &str) -> Option<f64> {
    speed_of(store, kind, language)
}

/// The median speed of the recent logs of one type, or of all reading when the type has few.
fn speed_of(store: &Store, kind: &str, language: &str) -> Option<f64> {
    let mut logs: Vec<&Log> = in_language(store, language)
        .filter(|log| category(&log.kind) == Some(Category::Reading))
        .filter(|log| positive(log.chars).is_some() && positive(log.time).is_some())
        .collect();
    logs.sort_by_key(|log| std::cmp::Reverse((log.known_date(), log.date)));
    let speed = |log: &&Log| log.chars.unwrap_or(0.0) / log.time.unwrap_or(1.0) * 60.0;
    let same: Vec<f64> = logs.iter().filter(|log| log.kind == kind).take(SPEED_SAMPLES).map(speed).collect();
    // A median of few logs is noise, so use the speed of all reading instead.
    if same.len() >= MIN_SPEED_SAMPLES {
        return median(same);
    }
    median(logs.iter().take(SPEED_SAMPLES).map(speed).collect())
}

fn consumed_difficulty(store: &Store, wanted: Category, language: &str, now: DateTime<Utc>) -> Option<f64> {
    let since = now - Duration::days(HISTORY_DAYS);
    let samples: Vec<(f64, f64)> = in_language(store, language)
        .filter(|log| log.known_date() >= Some(since) && category(&log.kind) == Some(wanted))
        .filter_map(|log| {
            let difficulty = store.difficulty(log.media_id.as_deref()?)?;
            Some((difficulty, rough_minutes(&log.into()) / 60.0))
        })
        .collect();
    let hours: f64 = samples.iter().map(|(_, hours)| hours).sum();
    (hours >= HISTORY_MIN_HOURS).then(|| weighted_median(samples)).flatten()
}

pub fn category_xp(store: &Store, wanted: Category) -> i64 {
    store.logs().filter(|log| category(&log.kind) == Some(wanted)).map(|log| log.xp).sum()
}

fn level_in(store: &Store, wanted: Category, language: &str) -> f64 {
    let xp: i64 = in_language(store, language).filter(|log| category(&log.kind) == Some(wanted)).map(|log| log.xp).sum();
    continuous_level(xp as f64)
}

/// Jiten rates only Japanese text, so a log in another language gets no difficulty.
fn difficulty_for(language: &str, difficulty: Option<f64>) -> Option<f64> {
    difficulty.filter(|_| language == languages::JAPANESE)
}

/// The Japanese difficulty that the user reads or hears without effort, from 0 to 100. The second
/// value tells whether the user has a history in the category.
pub fn comfort(store: &Store, wanted: Category, now: DateTime<Utc>) -> (f64, bool) {
    let japanese = languages::JAPANESE;
    let level = level_in(store, wanted, japanese);
    let consumed = consumed_difficulty(store, wanted, japanese, now);
    (effective_comfort(level, consumed), level > 0.0 || consumed.is_some())
}

/// XP of a new log, with the history of the user before the log.
pub fn for_new_log(store: &Store, amounts: &Amounts, language: &str, difficulty: Option<f64>) -> (i64, XpBreakdown) {
    let kind = category(amounts.kind);
    compute(
        amounts,
        &Context {
            speed: reading_speed(store, amounts.kind, language),
            difficulty: difficulty_for(language, difficulty),
            category_level: kind.map_or(0.0, |kind| level_in(store, kind, language)),
            consumed_difficulty: kind.and_then(|kind| consumed_difficulty(store, kind, language, Utc::now())),
            comfort: None,
        },
    )
}

/// Adds a difficulty that came after the save. The rest of the XP stays as it was.
pub fn add_difficulty(log: &mut Log, difficulty: Option<f64>) {
    let difficulty = difficulty_for(languages::of_log(log), difficulty);
    let Some(saved) = log.xp_breakdown.as_mut().filter(|saved| saved.version == FORMULA_VERSION) else { return };
    let Some(comfort) = saved.comfort_at else { return };
    let bonus = multiplier(difficulty, comfort);
    saved.difficulty = difficulty;
    saved.multiplier = round(bonus, 1000.0);
    log.xp = (saved.base_xp as f64 * bonus).floor() as i64;
}

/// The breakdown of a saved log that an edit can keep. A new language is a new history, so the log
/// then loses its saved level and comfort.
fn kept_breakdown<'a>(before: &'a Log, after: &Log) -> Option<&'a XpBreakdown> {
    let saved = before.xp_breakdown.as_ref().filter(|saved| saved.version == FORMULA_VERSION);
    saved.filter(|_| languages::of_log(before) == languages::of_log(after))
}

/// XP of an edited log. It keeps the level and difficulty from the creation of the log.
pub fn for_edited_log(store: &Store, before: &Log, after: &Log) -> (i64, XpBreakdown) {
    let difficulty = match kept_breakdown(before, after) {
        Some(saved) if before.media_id == after.media_id => saved.difficulty,
        _ => after.media_id.as_deref().and_then(|id| store.difficulty(id)),
    };
    for_moved_log(store, before, after, difficulty)
}

/// XP of a log that gets another title. The store can miss this title, so the caller gives its difficulty.
pub fn for_moved_log(store: &Store, before: &Log, after: &Log, difficulty: Option<f64>) -> (i64, XpBreakdown) {
    let kind = category(&after.kind);
    let language = languages::of_log(after);
    let saved = kept_breakdown(before, after).filter(|_| category(&before.kind) == kind);
    let comfort = saved.and_then(|saved| saved.comfort_at);
    compute(
        &after.into(),
        &Context {
            speed: reading_speed(store, &after.kind, language),
            difficulty: difficulty_for(language, difficulty),
            category_level: saved.map(|saved| saved.category_level_at).unwrap_or_else(|| {
                kind.map_or(0.0, |kind| level_in(store, kind, language))
            }),
            consumed_difficulty: match comfort {
                Some(_) => None,
                None => kind.and_then(|kind| consumed_difficulty(store, kind, language, Utc::now())),
            },
            comfort,
        },
    )
}
