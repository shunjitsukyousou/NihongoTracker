//! The state of a skill, from the tries of its exercises. The database never has a state, so an edit,
//! the sync, or a better rule changes all of them at once. `mastery.cases.txt` has the cases of the rule.
use std::collections::BTreeSet;

use chrono::{DateTime, NaiveDate, Utc};

use crate::views::SkillState;

// These numbers are first guesses. `contract.rs` gives the first three to the frontend, for the reasons.

/// The different exercises that a solid skill needs.
pub const EXERCISES: usize = 5;
/// The days with a right try that a solid skill needs.
pub const RIGHT_DAYS: usize = 2;
/// The score that a solid skill needs, in percent.
pub const SCORE: i64 = 80;
/// Only the newest exercises count for the score.
const NEWEST: usize = 10;
/// A solid skill fades after this number of days without practice. Each practice of a faded skill
/// doubles it.
const FADE_DAYS: i64 = 30;
const MAX_FADE_DAYS: i64 = 240;
/// This number of wrong exercises after a mark as known ends the mark.
const DOUBTS: f64 = 3.0;

/// A try of an exercise of the skill.
#[derive(Clone, Debug)]
pub struct Answer<'a> {
    pub exercise: &'a str,
    pub date: DateTime<Utc>,
    /// The day of the user.
    pub day: NaiveDate,
    pub difficulty: i64,
    pub is_right: bool,
    /// The user was not sure about a right answer.
    pub is_unsure: bool,
    /// A wrong answer that says little about the skill.
    pub is_misread: bool,
}

impl Answer<'_> {
    /// How much the answer counts. A right answer to a hard exercise and a wrong answer to an easy one
    /// say more.
    fn weight(&self) -> f64 {
        let difficulty = self.difficulty.clamp(1, 5) as f64;
        match self.is_right {
            true => 3.0 + difficulty,
            false if self.is_misread => (9.0 - difficulty) / 2.0,
            false => 9.0 - difficulty,
        }
    }

    fn right_weight(&self) -> f64 {
        match self.is_right {
            true if self.is_unsure => self.weight() / 2.0,
            true => self.weight(),
            false => 0.0,
        }
    }
}

/// What the app knows about a skill, apart from its answers.
#[derive(Clone, Debug, Default)]
pub struct Context {
    /// The days with a right answer in a skill above, or in a quiz or a formula card of this one.
    pub practice: BTreeSet<NaiveDate>,
    /// A log names the skill, or a quiz or a formula card of it has an answer.
    pub has_study: bool,
    pub known_since: Option<DateTime<Utc>>,
}

/// The state of a skill, with the numbers of its reason.
#[derive(Clone, Debug, PartialEq)]
pub struct Mastery {
    pub state: SkillState,
    pub exercises: usize,
    pub right_days: usize,
    pub score: Option<i64>,
    /// The days since the last practice.
    pub idle_days: Option<i64>,
    /// The wrong exercises since the mark as known.
    pub doubts: usize,
}

/// The score of the newest answers in percent. It rounds down, so it never shows a limit that it did
/// not reach.
fn score(newest: &[&Answer]) -> Option<i64> {
    let shown = &newest[newest.len().saturating_sub(NEWEST)..];
    let all: f64 = shown.iter().map(|answer| answer.weight()).sum();
    let right: f64 = shown.iter().map(|answer| answer.right_weight()).sum();
    (all > 0.0).then(|| (100.0 * right / all).floor() as i64)
}

/// Reads the state of today. `answers` starts with the oldest one.
pub fn read(answers: &[Answer], context: &Context, today: NaiveDate) -> Mastery {
    let mut newest: Vec<&Answer> = Vec::new();
    let mut right_days = BTreeSet::new();
    let mut last_practice: Option<NaiveDate> = None;
    let mut fade_days = FADE_DAYS;
    let mut is_solid = false;
    let has_faded = |last: Option<NaiveDate>, day: NaiveDate, limit| last.is_some_and(|last| (day - last).num_days() > limit);

    let days: BTreeSet<NaiveDate> = answers.iter().map(|answer| answer.day).chain(context.practice.iter().copied()).collect();
    for day in days {
        let was_faded = is_solid && has_faded(last_practice, day, fade_days);
        for answer in answers.iter().filter(|answer| answer.day == day) {
            // Only the newest try of an exercise counts, so a repaired mistake repairs the score.
            newest.retain(|other| other.exercise != answer.exercise);
            newest.push(answer);
            if answer.is_right {
                right_days.insert(day);
            }
        }
        let has_practice = right_days.contains(&day) || context.practice.contains(&day);
        is_solid = newest.len() >= EXERCISES && right_days.len() >= RIGHT_DAYS && score(&newest) >= Some(SCORE);
        if !is_solid {
            fade_days = FADE_DAYS;
        } else if was_faded && has_practice {
            fade_days = (fade_days * 2).min(MAX_FADE_DAYS);
        }
        if has_practice {
            last_practice = Some(day);
        }
    }

    let since = |answer: &&&Answer| !answer.is_right && context.known_since.is_some_and(|known| answer.date > known);
    let wrong: Vec<&&Answer> = newest.iter().filter(since).collect();
    let doubt: f64 = wrong.iter().map(|answer| if answer.is_misread { 0.5 } else { 1.0 }).sum();
    let is_known = context.known_since.is_some() && doubt < DOUBTS;
    let state = if is_known {
        SkillState::Solid
    } else if is_solid {
        if has_faded(last_practice, today, fade_days) { SkillState::Fading } else { SkillState::Solid }
    } else if !newest.is_empty() || context.has_study {
        SkillState::Learning
    } else {
        SkillState::NotStarted
    };
    Mastery {
        state,
        exercises: newest.len(),
        right_days: right_days.len(),
        score: score(&newest),
        idle_days: last_practice.map(|last| (today - last).num_days().max(0)),
        doubts: if is_known { 0 } else { wrong.len() },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{Days, NaiveTime};

    fn day(number: u64) -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 1, 1).unwrap() + Days::new(number)
    }

    /// Reads the events of a case. The first lines of the file say what they mean.
    fn read_case(events: &str, today: u64) -> Mastery {
        let (mut answers, mut context) = (Vec::new(), Context::default());
        for (index, event) in events.split_whitespace().enumerate() {
            let (number, what) = event.split_once(':').unwrap();
            let day = day(number.parse().unwrap());
            let date = day.and_time(NaiveTime::from_num_seconds_from_midnight_opt(index as u32, 0).unwrap()).and_utc();
            match what {
                "above" => drop(context.practice.insert(day)),
                "log" => context.has_study = true,
                "known" => context.known_since = Some(date),
                _ => {
                    let (name, mark) = what.split_at(what.len() - 1);
                    let exercise = name.trim_end_matches(|char: char| char.is_ascii_digit());
                    let difficulty = name[exercise.len()..].parse().unwrap_or(3);
                    let (is_right, is_unsure, is_misread) = (matches!(mark, "+" | "?"), mark == "?", mark == "~");
                    answers.push(Answer { exercise, date, day, difficulty, is_right, is_unsure, is_misread });
                }
            }
        }
        read(&answers, &context, day(today))
    }

    #[test]
    fn follows_the_cases() {
        for line in include_str!("mastery.cases.txt").lines().filter(|line| !line.starts_with('#') && !line.is_empty()) {
            let parts: Vec<&str> = line.split('|').map(str::trim).collect();
            let [events, today, state, exercises, right_days, score, name] = parts[..] else { panic!("{line}") };
            let found = read_case(events, today.parse().unwrap());
            let expected = format!("{state} {exercises} {right_days} {score}");
            let score = found.score.map_or("-".into(), |score| score.to_string());
            assert_eq!(format!("{:?} {} {} {score}", found.state, found.exercises, found.right_days), expected, "{name}: {line}");
        }
    }

    #[test]
    fn gives_the_numbers_of_the_reason() {
        let found = read_case("0:a+ 0:b+ 0:c+ 5:d+ 5:e+ 9:e-", 12);
        assert_eq!((found.idle_days, found.doubts), (Some(7), 0), "a wrong try is no practice");
        let found = read_case("0:known 1:a- 1:b- 2:c- 3:d+", 3);
        assert_eq!((found.state, found.doubts), (SkillState::Learning, 3));
        assert_eq!(read_case("0:known 1:a-", 3).doubts, 0, "the mark still holds");
    }
}
