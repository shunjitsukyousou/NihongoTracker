//! When the reading gets slower in a long session, from many sessions.
use serde_json::{json, Value};

use crate::languages::JAPANESE;
use crate::log::{parse_date, Log};
use crate::programs::PART_SECONDS;
use crate::store::{Kind, Store};
use crate::xp::{median, round};

/// A step of the answer has this many parts, which are 15 minutes.
const STEP: usize = 3;
/// The first steps of a session give the speed that the later ones compare with.
const START_STEPS: usize = 2;
/// A session is long from an hour on.
const LONG_PARTS: usize = 12;
/// One hard scene can also be slow, so each number needs this many sessions.
const MIN_SESSIONS: usize = 10;
/// The newest sessions count, because the reading gets better over the years.
const NEWEST_SESSIONS: usize = 60;
/// A smaller part of the first speed is slower reading.
const SLOWER: f64 = 0.9;
/// The sessions that get slower must be this many standard deviations over a half of all. With 2,
/// a steady reader gets a wrong answer in about 3 of 100 cases.
const CLEAR: f64 = 2.0;
/// The most parts that a log keeps, which are 24 hours.
const MAX_PARTS: usize = 288;

/// The characters of each part of a new log. The log must save anyway, so a wrong value gives none.
pub fn read_pace(value: &Value) -> Vec<u64> {
    let parts: Option<Vec<u64>> = value.as_array().and_then(|parts| parts.iter().map(Value::as_u64).collect());
    parts.filter(|parts| parts.len() <= MAX_PARTS && parts.iter().any(|part| *part > 0)).unwrap_or_default()
}

/// The full parts of a session from its first characters on. The texthooker did not run before them.
fn full_parts(mut parts: Vec<u64>, full: usize) -> Vec<u64> {
    parts.truncate(full);
    let first = parts.iter().position(|part| *part > 0).unwrap_or(parts.len());
    parts.split_off(first)
}

/// The last part of a log is not full, because the session ended in it.
fn of_log(log: &Log) -> (i64, Vec<u64>) {
    (log.date.timestamp_millis(), full_parts(log.pace.clone(), log.pace.len().saturating_sub(1)))
}

/// A finished session of the texthooker page.
fn of_history(entry: &Value) -> Option<(i64, Vec<u64>)> {
    let minutes = entry["intelligence"]["charactersPerMinute"].as_array()?;
    let minutes: Vec<u64> = minutes.iter().map(|minute| minute.as_u64().unwrap_or(0)).collect();
    let length = (PART_SECONDS / 60.0) as usize;
    let parts = minutes.chunks(length).map(|minutes| minutes.iter().sum()).collect();
    let full = entry["sessionSeconds"].as_f64()? / PART_SECONDS;
    Some((entry["loggedAt"].as_str().and_then(parse_date)?.timestamp_millis(), full_parts(parts, full as usize)))
}

/// The long sessions, newest first.
fn long_sessions(store: &Store) -> Vec<Vec<u64>> {
    let is_in_scope = |session: &&Value| {
        store.scope().is_none_or(|language| session["language"].as_str().unwrap_or(JAPANESE) == language)
    };
    let hooked = store.documents(Kind::TextSession).filter(is_in_scope);
    let hooked = hooked.filter_map(|session| session["sessionHistory"].as_array()).flatten().filter_map(of_history);
    let mut sessions: Vec<_> = store.logs().map(of_log).chain(hooked).filter(|(_, parts)| parts.len() >= LONG_PARTS).collect();
    sessions.sort_by_key(|(date, _)| std::cmp::Reverse(*date));
    sessions.into_iter().map(|(_, parts)| parts).take(NEWEST_SESSIONS).collect()
}

/// The characters of a usual part. A part without characters is a pause and not slow reading. With
/// more pauses than reading, the speed is not known.
fn speed(parts: &[u64]) -> Option<f64> {
    let read = parts.iter().filter(|part| **part > 0).count();
    (read * 2 > parts.len()).then(|| parts.iter().sum::<u64>() as f64 / read as f64)
}

/// The speeds of some parts of each session, as a part of its first speed.
fn compare(sessions: &[Vec<u64>], parts: impl Fn(&[u64]) -> Option<&[u64]>) -> Vec<f64> {
    let ratio = |session: &Vec<u64>| Some(speed(parts(session)?)? / speed(&session[..START_STEPS * STEP])?);
    sessions.iter().filter_map(ratio).collect()
}

/// The speed over the time of a session, and the minutes after which it falls. Null without enough
/// long sessions.
pub fn report(store: &Store) -> Value {
    let sessions = long_sessions(store);
    let steps = sessions.iter().map(|parts| parts.len() / STEP).max().unwrap_or(0);
    let of_step = |step: usize| compare(&sessions, move |parts| parts.get(step * STEP..(step + 1) * STEP));
    let points = (0..steps).map(of_step).take_while(|ratios| ratios.len() >= MIN_SESSIONS);
    let points: Vec<f64> = points.filter_map(median).collect();
    if points.len() <= START_STEPS {
        return Value::Null;
    }
    // The rest of a session has more characters than one step, so one slow scene changes it less.
    let fall = (START_STEPS..points.len()).find_map(|step| {
        let rest = compare(&sessions, |parts| parts.get(step * STEP..).filter(|rest| rest.len() >= STEP));
        let slower = rest.iter().filter(|ratio| **ratio < 1.0).count() as f64;
        let all = rest.len() as f64;
        let is_common = slower >= (all + CLEAR * all.sqrt()) / 2.0;
        let speed = median(rest).filter(|speed| is_common && *speed <= SLOWER)?;
        (points[step] <= SLOWER).then_some((step, speed))
    });
    let minutes = |step: usize| (step * STEP) as i64 * (PART_SECONDS / 60.0) as i64;
    let percent = |ratio: f64| round(ratio * 100.0, 1.0) as i64;
    json!({
        "sessions": sessions.len(),
        "points": points.iter().enumerate().map(|(step, ratio)| json!({
            "minutes": minutes(step + 1),
            "percent": percent(*ratio),
        })).collect::<Vec<_>>(),
        "slowsAfter": fall.map(|(step, _)| minutes(step)),
        "percentAfter": fall.map(|(_, ratio)| percent(ratio)),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_wrong_pace_is_empty() {
        assert_eq!(read_pace(&json!([0, 500])), [0, 500]);
        for wrong in [json!(null), json!([]), json!([0, 0]), json!([1, -2]), json!(["1"]), json!(vec![1; MAX_PARTS + 1])] {
            assert_eq!(read_pace(&wrong), [0; 0], "{wrong}");
        }
    }

    #[test]
    fn only_full_parts_with_a_running_texthooker_count() {
        assert_eq!(full_parts(vec![0, 0, 7, 0, 5, 3], 5), [7, 0, 5]);
        assert_eq!(full_parts(vec![0, 0], 2), [0; 0]);
        let entry = json!({
            "loggedAt": "2026-03-01T10:00:00.000Z",
            "sessionSeconds": 700,
            "intelligence": { "charactersPerMinute": [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3] },
        });
        assert_eq!(of_history(&entry).unwrap().1, [5, 10]);
        assert!(of_history(&json!({ "sessionSeconds": 700 })).is_none());
    }

    #[test]
    fn pauses_are_not_slow_reading() {
        assert_eq!(speed(&[300, 0, 100]), Some(200.0));
        assert_eq!(speed(&[300, 0]), None);
        assert_eq!(speed(&[]), None);
    }
}
