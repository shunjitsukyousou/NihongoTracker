//! The analysis of a finished texthooker session: reading speeds, distractions, and breaks.
use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::log::parse_date;
use crate::xp::median;

const VERSION: i64 = 1;
const DEFAULT_THRESHOLD: f64 = 40.0;
const DEFAULT_AFK: f64 = 300.0;
/// The gaps between lines that the analysis needs before it knows the pace of the reader.
const CALIBRATION_GAPS: usize = 8;
const BASELINE_GAPS: usize = 20;
const MAX_SESSION_SECONDS: f64 = 86_400.0;

#[derive(Clone, Copy, PartialEq)]
enum Mode {
    Automatic,
    Manual(f64),
    Off,
}

struct Line {
    chars: f64,
    date: Option<DateTime<Utc>>,
    elapsed: Option<f64>,
}

/// Rounds as JavaScript does.
fn whole(value: f64) -> f64 {
    (value + 0.5).floor()
}

/// A JSON number without a decimal point.
fn integer(value: f64) -> Value {
    json!(value as i64)
}

/// A median can end in .5, and JavaScript writes only that one with a decimal point.
fn decimal(value: f64) -> Value {
    if value.fract() == 0.0 { integer(value) } else { json!(value) }
}

fn speed(chars: f64, seconds: f64) -> f64 {
    if chars <= 0.0 || seconds <= 0.0 { 0.0 } else { whole(chars / seconds * 3600.0) }
}

fn automatic_threshold(gaps: &[f64]) -> f64 {
    let recent = &gaps[gaps.len().saturating_sub(BASELINE_GAPS)..];
    let Some(baseline) = median(recent.to_vec()).filter(|_| recent.len() >= CALIBRATION_GAPS) else {
        return DEFAULT_THRESHOLD;
    };
    let deviation = median(recent.iter().map(|gap| (gap - baseline).abs()).collect()).unwrap_or(0.0);
    whole((baseline * 2.5).max(baseline + 3.0 * 1.4826 * deviation).clamp(30.0, 180.0))
}

fn chars_per_minute(lines: &[Line], seconds: f64) -> Vec<f64> {
    let count = (seconds.max(1.0) / 60.0).ceil().max(1.0) as usize;
    let mut minutes = vec![0.0; count];
    for line in lines {
        if let Some(elapsed) = line.elapsed.filter(|elapsed| *elapsed >= 0.0) {
            minutes[((elapsed / 60.0) as usize).min(count - 1)] += line.chars;
        }
    }
    minutes
}

/// The best five minutes of a session.
fn peak_speed(minutes: &[f64], seconds: f64) -> f64 {
    if seconds < 300.0 {
        return speed(minutes.iter().sum(), seconds);
    }
    let best = minutes.windows(5).map(|window| window.iter().sum()).fold(0.0, f64::max);
    speed(best, 300.0)
}

/// The speed between two times of the session.
fn speed_between(lines: &[Line], start: f64, end: f64, seconds: f64) -> f64 {
    let inside = |line: &&Line| line.elapsed.is_some_and(|elapsed| elapsed >= start && elapsed <= end);
    speed(lines.iter().filter(inside).map(|line| line.chars).sum(), seconds)
}

#[derive(Default)]
struct Attention {
    baseline: Option<f64>,
    threshold: Option<f64>,
    focused: f64,
    distracted: f64,
    afk: f64,
    distractions: i64,
    longest: f64,
    periods: Vec<Value>,
}

/// A moment between two gaps. The start and the end of a session are not lines, so they say
/// nothing about the pace.
struct Point {
    at: i64,
    elapsed: Option<f64>,
    is_line: bool,
}

fn attention(lines: &[Line], logged_at: DateTime<Utc>, mode: Mode, afk_limit: f64) -> Attention {
    let mut result = Attention::default();
    if mode == Mode::Off || lines.is_empty() {
        return result;
    }
    let mut points: Vec<Point> = lines
        .iter()
        .filter_map(|line| {
            let elapsed = Some(line.elapsed.unwrap_or(0.0).max(0.0));
            Some(Point { at: line.date?.timestamp_millis(), elapsed, is_line: true })
        })
        .collect();
    points.sort_by_key(|point| point.at);
    if let Mode::Manual(seconds) = mode {
        result.threshold = Some(seconds);
    }
    let (Some(first), Some(last)) = (points.first(), points.last()) else { return result };
    let start = first.at - (first.elapsed.unwrap_or(0.0) * 1000.0) as i64;
    let end = last.at.max(logged_at.timestamp_millis());
    points.insert(0, Point { at: start, elapsed: Some(0.0), is_line: false });
    points.push(Point { at: end, elapsed: None, is_line: false });

    let mut gaps: Vec<f64> = Vec::new();
    for pair in points.windows(2) {
        let [previous, current] = pair else { continue };
        let gap = whole((current.at - previous.at) as f64 / 1000.0).max(0.0);
        if gap == 0.0 {
            continue;
        }
        let threshold = if let Mode::Manual(seconds) = mode { seconds } else { automatic_threshold(&gaps) };
        let start = whole(previous.elapsed.unwrap_or(0.0)).max(0.0);
        let end = whole(current.elapsed.unwrap_or(start + gap)).max(start);
        let mut add_period = |start: f64, kind: &str| {
            result.periods.push(json!({ "startSecond": integer(start), "endSecond": integer(end), "type": kind }));
        };
        let between_lines = previous.is_line && current.is_line;
        if gap >= afk_limit {
            result.afk += gap;
            add_period(start, "afk");
            continue;
        }
        let calibrates = mode == Mode::Automatic && gaps.len() < CALIBRATION_GAPS && between_lines;
        if calibrates && gap <= (afk_limit / 2.0).min(120.0) {
            result.focused += gap;
            gaps.push(gap);
            continue;
        }
        if gap > threshold {
            add_period((start + threshold).min(end), "distracted");
            result.focused += threshold;
            result.distracted += gap - threshold;
            result.distractions += 1;
            result.longest = result.longest.max(gap - threshold);
            continue;
        }
        result.focused += gap;
        if between_lines {
            gaps.push(gap);
            if gaps.len() > BASELINE_GAPS {
                gaps.remove(0);
            }
        }
    }
    result.baseline = median(gaps.clone());
    result.threshold = result.threshold.or_else(|| Some(automatic_threshold(&gaps)));
    result
}

/// Analyzes the lines of a session. `settings` are the choices of the user, and missing ones get
/// their default.
pub fn analyze<'a>(
    lines: impl Iterator<Item = &'a Value>,
    seconds: f64,
    logged_at: DateTime<Utc>,
    settings: &Value,
) -> Value {
    let setting = |name: &str, default: f64| whole(settings[name].as_f64().unwrap_or(default));
    let (mode, mode_name) = match settings["mode"].as_str() {
        Some("off") => (Mode::Off, "off"),
        Some("manual") => {
            (Mode::Manual(setting("manualThresholdSeconds", DEFAULT_THRESHOLD).clamp(30.0, 180.0)), "manual")
        }
        _ => (Mode::Automatic, "automatic"),
    };
    let afk_limit = setting("afkThresholdSeconds", DEFAULT_AFK).clamp(300.0, 600.0);
    let seconds = if seconds.is_finite() { seconds.floor().clamp(0.0, MAX_SESSION_SECONDS) } else { 0.0 };
    let lines: Vec<Line> = lines
        .map(|line| Line {
            chars: line["charsCount"].as_f64().unwrap_or(0.0).floor().max(0.0),
            date: line["createdAt"].as_str().and_then(parse_date),
            elapsed: line["elapsedSeconds"].as_f64(),
        })
        .collect();
    let minutes = chars_per_minute(&lines, seconds);
    let found = attention(&lines, logged_at, mode, afk_limit);
    let total = found.focused + found.distracted;
    let part = seconds.min(1800.0);
    json!({
        "algorithmVersion": VERSION,
        "detectionMode": mode_name,
        "afkThresholdSeconds": integer(afk_limit),
        "baselineIntervalSeconds": found.baseline.map(decimal),
        "distractionThresholdSeconds": found.threshold.map(integer),
        "focusedSeconds": integer(found.focused),
        "distractedSeconds": integer(found.distracted),
        "afkSeconds": integer(found.afk),
        "distractionCount": found.distractions,
        "longestDistractionSeconds": integer(found.longest),
        "focusPercentage": integer(if total > 0.0 { whole(found.focused / total * 100.0) } else { 0.0 }),
        "periods": found.periods,
        "firstThirtyMinutesSpeed": integer(speed_between(&lines, 0.0, part, part)),
        "lastThirtyMinutesSpeed": integer(speed_between(&lines, (seconds - 1800.0).max(0.0), seconds, part)),
        "peakReadingSpeed": integer(peak_speed(&minutes, seconds)),
        "charactersPerMinute": minutes.into_iter().map(integer).collect::<Vec<_>>(),
    })
}
