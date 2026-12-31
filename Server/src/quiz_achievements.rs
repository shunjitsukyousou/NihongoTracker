//! What the achievements count from the reports of the quizzes, for the languages and for STEM. Nothing is
//! saved: a deleted or corrected report changes the result, as with the logs.
use std::collections::{HashMap, HashSet};

use chrono::{DateTime, NaiveDate, Utc};
use serde_json::Value;

use crate::day::DayRule;
use crate::languages;
use crate::log::parse_date;
use crate::quiz_conquest::{is_first_try, progress};
use crate::quizzes::{card_key, is_passed, score, CardKey, LEARNED};
use crate::store::{Kind, Store};

/// A quiz or a test with fewer questions is too easy for an achievement about its score.
const MIN_QUESTIONS: usize = 10;
/// The questions of a test with full marks.
const FULL_MARKS: usize = 20;
/// The cards of a conquest.
const MIN_CONQUEST: u64 = 20;
const FAST_SECONDS: f64 = 3.0;

#[derive(Clone, Copy)]
pub enum QuizMeasure {
    /// The quizzes with a right answer.
    Quizzes,
    RightAnswers,
    /// The right answers without a miss between them, over all quizzes.
    RightInRow,
    /// The same, with each answer at the first try within `FAST_SECONDS`.
    FastInRow,
    /// The quizzes with all questions right at the first try.
    Perfect,
    PassedTests,
    FullMarks,
    /// The missed cards that left the list of mistakes.
    LearnedCards,
    DaysInRow,
    /// A language and a STEM subject on one day.
    BothSides,
    /// The failed tests before the first pass of the same test.
    FailsBeforePass,
    /// The rounds of a conquest with all cards.
    Conquests,
}
use QuizMeasure::*;

pub struct QuizPast<'a> {
    rule: DayRule,
    /// The reports with the moment of their end, the oldest first.
    reports: Vec<(DateTime<Utc>, &'a Value)>,
}

fn answers(report: &Value) -> impl Iterator<Item = &Value> {
    report["answers"].as_array().into_iter().flatten()
}

fn is_right(answer: &Value) -> bool {
    answer["right"] == true
}

impl<'a> QuizPast<'a> {
    pub fn read(store: &'a Store, rule: DayRule, now: DateTime<Utc>) -> Self {
        let dated = store.documents(Kind::QuizReport).filter_map(|report| Some((report["endedAt"].as_str().and_then(parse_date)?, report)));
        let mut reports: Vec<(DateTime<Utc>, &Value)> = dated.filter(|(ended, _)| *ended <= now).collect();
        reports.sort_by_key(|(ended, report)| (*ended, report["_id"].as_str()));
        Self { rule, reports }
    }

    /// The amount at the end of each quiz.
    pub fn points(&self, measure: QuizMeasure) -> Vec<(DateTime<Utc>, f64)> {
        match measure {
            Quizzes => self.count(|report| usize::from(answers(report).any(is_right))),
            RightAnswers => self.count(|report| answers(report).filter(|answer| is_right(answer)).count()),
            RightInRow => self.longest_row(is_right),
            FastInRow => self.longest_row(|answer| is_first_try(answer) && answer["seconds"].as_f64().is_some_and(|seconds| seconds < FAST_SECONDS)),
            Perfect => self.count(|report| usize::from(answers(report).count() >= MIN_QUESTIONS && answers(report).all(is_first_try))),
            PassedTests => self.count(|report| usize::from(is_test(report, MIN_QUESTIONS) && is_passed(score(report)))),
            FullMarks => self.count(|report| usize::from(is_test(report, FULL_MARKS) && score(report).0 == score(report).1)),
            LearnedCards => self.learned_cards(),
            DaysInRow => self.days_in_row(),
            BothSides => self.both_sides(),
            FailsBeforePass => self.fails_before_pass(),
            Conquests => self.conquests(),
        }
    }

    fn each(&self, mut value: impl FnMut(&'a Value, NaiveDate) -> usize) -> Vec<(DateTime<Utc>, f64)> {
        self.reports.iter().map(|(ended, report)| (*ended, value(report, self.rule.day_of(*ended)) as f64)).collect()
    }

    /// The running total of an amount.
    fn count(&self, amount: impl Fn(&Value) -> usize) -> Vec<(DateTime<Utc>, f64)> {
        let mut total = 0;
        self.each(|report, _| {
            total += amount(report);
            total
        })
    }

    fn longest_row(&self, counts: impl Fn(&Value) -> bool) -> Vec<(DateTime<Utc>, f64)> {
        let (mut row, mut longest) = (0, 0);
        self.each(|report, _| {
            for answer in answers(report) {
                row = if counts(answer) { row + 1 } else { 0 };
                longest = longest.max(row);
            }
            longest
        })
    }

    fn learned_cards(&self) -> Vec<(DateTime<Utc>, f64)> {
        // The right answers in a row since the last miss. A card without a miss is not here.
        let mut missed: HashMap<CardKey, usize> = HashMap::new();
        let mut learned = 0;
        self.each(|report, _| {
            for answer in answers(report) {
                // A quiz that makes its problems is one card, as in the list of mistakes. A question of the
                // app that comes back has a variant.
                let card = card_key(answer);
                let card = if answer["generated"] == true { (card.0, None, card.2) } else { card };
                if !is_right(answer) {
                    missed.insert(card, 0);
                } else if let Some(right) = missed.get_mut(&card) {
                    *right += 1;
                    if *right == LEARNED {
                        missed.remove(&card);
                        learned += 1;
                    }
                }
            }
            learned
        })
    }

    fn days_in_row(&self) -> Vec<(DateTime<Utc>, f64)> {
        let (mut last, mut length) = (None, 0);
        self.each(|_, day| {
            if last != Some(day) {
                length = if last.is_some() && last == day.pred_opt() { length + 1 } else { 1 };
                last = Some(day);
            }
            length
        })
    }

    fn both_sides(&self) -> Vec<(DateTime<Utc>, f64)> {
        let mut sides: (Option<NaiveDate>, HashSet<bool>) = (None, HashSet::new());
        self.each(|report, day| {
            if sides.0 != Some(day) {
                sides = (Some(day), HashSet::new());
            }
            // A channel is the code of a language or the ID of a STEM subject.
            sides.1.insert(report["channel"].as_str().is_some_and(|channel| languages::parse(channel).is_some()));
            usize::from(sides.1.len() == 2)
        })
    }

    fn fails_before_pass(&self) -> Vec<(DateTime<Utc>, f64)> {
        let mut fails: HashMap<String, usize> = HashMap::new();
        self.each(|report, _| {
            if !is_test(report, MIN_QUESTIONS) {
                return 0;
            }
            let test = fails.entry(report["decks"].to_string()).or_default();
            if is_passed(score(report)) {
                std::mem::take(test)
            } else {
                *test += 1;
                0
            }
        })
    }

    fn conquests(&self) -> Vec<(DateTime<Utc>, f64)> {
        // New cards can open a finished round again, and it counts once.
        let mut rounds: HashSet<Option<&str>> = HashSet::new();
        self.each(|report, _| {
            let (conquered, total) = progress(report);
            if report["kind"] == "conquest" && total >= MIN_CONQUEST && conquered >= total {
                rounds.insert(report["round"].as_str());
            }
            rounds.len()
        })
    }
}

fn is_test(report: &Value, questions: usize) -> bool {
    report["kind"] == "test" && score(report).1 >= questions
}
