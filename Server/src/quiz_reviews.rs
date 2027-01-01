//! The quizzes of the app that come back. The owner learns a quiz in two steps: some right answers in a
//! row, and a check on a later day. A learned quiz then comes back before the owner forgets it.
//!
//! Nothing keeps the states. The reports give them, so a deleted or a corrected report changes them, and
//! all computers have the same ones. Only the quizzes of the app come back, because each one trains one
//! thing. An own quiz can have thousands of cards, so one state says nothing about it.
use std::collections::HashMap;

use chrono::{DateTime, NaiveDate, Utc};
use serde_json::{json, Value};

use crate::day::DayRule;
use crate::quiz_conquest::is_first_try;
use crate::quizzes::{counted, read_moment, MOCK};
use crate::stem::Stem;
use crate::store::{Kind, Store};

/// The right first tries in a row that end the practice of a quiz.
const PRACTICE: usize = 3;
/// The right answers in a review on a later day that make a quiz learned.
const CHECK: usize = 2;
/// The kind of the report of a review.
pub const REVIEW: &str = "review";

/// Where the owner is with a quiz. The numbers are the right answers in a row.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Step {
    Practice(usize),
    /// The practice ended on this day, and the check can start on the next one.
    Check(NaiveDate, usize),
    Learned,
    /// A miss after the check. It needs the same answers as the practice, and no new check.
    Again(usize),
}

impl Step {
    /// `is_review` tells that the answer comes from a review or a mock exam, which do not name the quiz.
    fn after(self, day: NaiveDate, is_right: bool, is_review: bool) -> Self {
        match self {
            Self::Learned | Self::Again(_) if !is_right => Self::Again(0),
            _ if !is_right => Self::Practice(0),
            Self::Practice(right) if right + 1 >= PRACTICE => Self::Check(day, 0),
            Self::Practice(right) => Self::Practice(right + 1),
            Self::Check(since, right) if is_review && day > since => {
                if right + 1 >= CHECK { Self::Learned } else { Self::Check(since, right + 1) }
            }
            Self::Again(right) if right + 1 >= PRACTICE => Self::Learned,
            Self::Again(right) => Self::Again(right + 1),
            Self::Check(..) | Self::Learned => self,
        }
    }

    /// The name of the step, and the questions that end it.
    fn view(self) -> (&'static str, usize) {
        match self {
            Self::Practice(right) => ("practice", PRACTICE - right),
            Self::Check(_, right) => ("check", CHECK - right),
            Self::Learned => ("learned", 1),
            Self::Again(right) => ("again", PRACTICE - right),
        }
    }
}

struct Progress {
    step: Step,
    /// The day when the first practice ended. From then on, the quiz also comes back after a failed check.
    known_on: Option<NaiveDate>,
    /// The first answer of each day. The later ones of a day say little about the memory.
    tries: Vec<(NaiveDate, bool)>,
}

/// The states of all quizzes of the app with an answer, by channel and quiz.
fn progress(store: &Store, rule: DayRule) -> HashMap<(&str, &str), Progress> {
    let mut reports: Vec<(DateTime<Utc>, &Value)> =
        store.documents(Kind::QuizReport).filter_map(|report| Some((read_moment(&report["endedAt"])?, report))).collect();
    reports.sort_by_key(|(ended, report)| (*ended, report["_id"].as_str()));
    let mut found: HashMap<(&str, &str), Progress> = HashMap::new();
    for (ended, report) in reports {
        let (day, is_review) = (rule.day_of(ended), report["kind"] == REVIEW || report["kind"] == MOCK);
        let Some(channel) = report["channel"].as_str() else { continue };
        for answer in counted(report).filter(|answer| answer["generated"] == true) {
            let Some(quiz) = answer["deckId"].as_str() else { continue };
            let is_right = is_first_try(answer);
            let state = found.entry((channel, quiz)).or_insert(Progress { step: Step::Practice(0), known_on: None, tries: Vec::new() });
            state.step = state.step.after(day, is_right, is_review);
            if state.known_on.is_none() && !matches!(state.step, Step::Practice(_)) {
                state.known_on = Some(day);
            }
            if state.tries.last().is_none_or(|(last, _)| *last != day) {
                state.tries.push((day, is_right));
            }
        }
    }
    found
}

/// The day when a review has the quiz. A quiz in its first practice has none, because one answer in a
/// large mix would bring hundreds of quizzes back.
fn due_on(progress: &Progress, learned: Option<NaiveDate>) -> Option<NaiveDate> {
    match progress.step {
        Step::Practice(_) if progress.known_on.is_none() => None,
        Step::Check(since, _) => since.succ_opt(),
        Step::Learned => learned,
        Step::Practice(_) | Step::Again(_) => progress.tries.last().map(|(day, _)| *day),
    }
}

/// The quizzes of all channels, the ones that a review must ask first at the start. `questions` is the
/// number that a review asks, and `dueOn` can be a day before today. `knownOn` is the end of the first practice.
pub fn list(store: &Store, stem: &Stem, rule: DayRule, now: DateTime<Utc>) -> Value {
    let mut quizzes: Vec<((&str, &str), Progress)> = progress(store, rule).into_iter().collect();
    quizzes.sort_by_key(|(key, _)| *key);
    let tries: Vec<&[(NaiveDate, bool)]> = quizzes.iter().map(|(_, progress)| progress.tries.as_slice()).collect();
    let learned = stem.due_days(&tries);
    let mut found: Vec<(Option<NaiveDate>, Value)> = quizzes
        .iter()
        .zip(learned)
        .map(|(((channel, quiz), progress), learned)| {
            let (day, (step, questions)) = (due_on(progress, learned), progress.step.view());
            let [due, known] = [day, progress.known_on].map(|day| day.map(|day| day.to_string()));
            (day, json!({ "deckId": quiz, "channel": channel, "step": step, "questions": questions, "dueOn": due, "knownOn": known }))
        })
        .collect();
    // The sort is stable. A quiz without a day comes last.
    found.sort_by_key(|(day, _)| (day.is_none(), *day));
    let quizzes: Vec<Value> = found.into_iter().map(|(_, quiz)| quiz).collect();
    json!({ "today": rule.day_of(now).to_string(), "quizzes": quizzes })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Reads answers such as `1+ 1- 2r+`: the day, `r` for a review, and the result.
    fn step(answers: &str) -> Step {
        answers.split_whitespace().fold(Step::Practice(0), |step, answer| {
            let (answer, result) = answer.split_at(answer.len() - 1);
            let day = answer.trim_end_matches('r').parse().unwrap();
            step.after(NaiveDate::from_ymd_opt(2026, 1, day).unwrap(), result == "+", answer.ends_with('r'))
        })
    }

    #[test]
    fn a_quiz_is_learned_after_a_check_on_a_later_day() {
        let day = |day| NaiveDate::from_ymd_opt(2026, 1, day).unwrap();
        assert_eq!(step("1+ 1+ 1- 1+"), Step::Practice(1), "a miss starts the practice again");
        assert_eq!(step("1+ 1+ 2+"), Step::Check(day(2), 0), "the days of the practice do not matter");
        assert_eq!(step("1+ 1+ 1+ 1r+ 1r+"), Step::Check(day(1), 0), "not on the same day");
        assert_eq!(step("1+ 1+ 1+ 2+ 2+"), Step::Check(day(1), 0), "only a review is a check");
        assert_eq!(step("1+ 1+ 1+ 2r+"), Step::Check(day(1), 1));
        assert_eq!(step("1+ 1+ 1+ 2r+ 2r+"), Step::Learned);
        assert_eq!(step("1+ 1+ 1+ 2r+ 2r-"), Step::Practice(0));
        assert_eq!(step("1+ 1+ 1+ 2r+ 2r+ 5+ 5+"), Step::Learned);
        assert_eq!(step("1+ 1+ 1+ 2r+ 2r+ 5- 5+"), Step::Again(1), "a miss counts in each quiz");
        assert_eq!(step("1+ 1+ 1+ 2r+ 2r+ 5- 5+ 5+ 6+"), Step::Learned);
    }
}
