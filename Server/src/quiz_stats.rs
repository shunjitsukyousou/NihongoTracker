//! The statistics of the quizzes of a channel, for each day and for each quiz.
use std::collections::{BTreeMap, HashMap};

use chrono::NaiveDate;
use serde_json::{json, Value};

use crate::day::DayRule;
use crate::log::parse_date;
use crate::quiz_conquest::is_first_try;
use crate::quizzes::{counted, reports_of};
use crate::store::{Kind, Store};

#[derive(Default)]
struct Totals {
    quizzes: u64,
    answers: u64,
    right: u64,
    first_try: u64,
    seconds: f64,
}

impl Totals {
    fn add(&mut self, answer: &Value) {
        self.answers += 1;
        self.right += u64::from(answer["right"] == true);
        self.first_try += u64::from(is_first_try(answer));
        self.seconds += answer["seconds"].as_f64().unwrap_or(0.0);
    }

    fn view(&self) -> Value {
        json!({
            "quizzes": self.quizzes, "answers": self.answers, "right": self.right, "firstTry": self.first_try,
            "seconds": self.seconds.round(),
        })
    }
}

/// The newest right answers that say how fast the owner is now.
const RECENT: usize = 5;

/// The seconds of the newest answers that were right at the first try, for each quiz of the app, the newest
/// first. Only the page knows the time that a quiz needs, so it decides what is slow. An exam with the
/// choices A to D is left out, because a choice needs another time than a typed answer.
pub fn times(store: &Store, channel: &str) -> Value {
    let mut times: BTreeMap<&str, Vec<&Value>> = BTreeMap::new();
    for report in reports_of(store, channel).into_iter().filter(|report| report["hasChoices"] != true) {
        // The answers of a report are from the first to the last one.
        let answers: Vec<&Value> = counted(report).filter(|answer| answer["generated"] == true && is_first_try(answer)).collect();
        for answer in answers.into_iter().rev() {
            let quiz = times.entry(answer["deckId"].as_str().unwrap_or_default()).or_default();
            if quiz.len() < RECENT {
                quiz.push(&answer["seconds"]);
            }
        }
    }
    times.into_iter().map(|(quiz, seconds)| json!({ "deckId": quiz, "seconds": seconds })).collect()
}

/// An own quiz or a real paper, which both have a title.
fn named<'a>(store: &'a Store, id: &str) -> Option<&'a Value> {
    store.document(Kind::QuizDeck, id).or_else(|| store.document(Kind::QuizPaper, id))
}

/// The numbers of the days from `from` to `to`. The answers of deleted quizzes are together,
/// without an ID. A quiz of the app has no title, because only the page knows it.
pub fn stats(store: &Store, channel: &str, rule: DayRule, from: Option<NaiveDate>, to: Option<NaiveDate>) -> Value {
    let mut days: BTreeMap<NaiveDate, Totals> = BTreeMap::new();
    let mut decks: HashMap<Option<&str>, Totals> = HashMap::new();
    for report in reports_of(store, channel) {
        let Some(day) = report["endedAt"].as_str().and_then(parse_date).map(|ended| rule.day_of(ended)) else { continue };
        if from.is_some_and(|from| day < from) || to.is_some_and(|to| day > to) {
            continue;
        }
        let totals = days.entry(day).or_default();
        totals.quizzes += 1;
        for answer in counted(report) {
            totals.add(answer);
            let deck = answer["deckId"].as_str().filter(|id| answer["generated"] == true || named(store, id).is_some());
            decks.entry(deck).or_default().add(answer);
        }
    }
    let days = days.iter().map(|(day, totals)| {
        let mut view = totals.view();
        view["day"] = json!(day.to_string());
        view
    });
    let mut decks: Vec<(Option<&str>, Totals)> = decks.into_iter().collect();
    decks.sort_by_key(|(id, totals)| (id.is_none(), std::cmp::Reverse(totals.answers), *id));
    let decks = decks.iter().map(|(id, totals)| {
        json!({
            "id": id, "title": id.and_then(|id| named(store, id)).map(|deck| &deck["title"]),
            "answers": totals.answers, "right": totals.right, "seconds": totals.seconds.round(),
        })
    });
    json!({ "days": days.collect::<Vec<_>>(), "decks": decks.collect::<Vec<_>>() })
}
