//! XP. A right exercise gives XP, and time gives none. The database has no XP: this module computes
//! it from the tries on each request, so it always matches the ratings, the levels of the
//! resources, and the tries of all computers.
use std::collections::BTreeMap;

use chrono::{DateTime, NaiveDate, Utc};

use crate::exercises::{self, Tried};
use crate::model::{Attempt, Exercise, Outcome};
use crate::scheduler::{Fsrs, Try};
use crate::store::Store;
use crate::topics::Tree;

/// The multiplier of each level of a resource.
const MULTIPLIERS: [f64; 5] = [0.5, 0.75, 1.0, 1.5, 2.0];
const FIRST_TRY: i64 = 2;

fn multiplier(store: &Store, exercise: &Exercise) -> f64 {
    let resource = exercise.place.resource_id.as_ref().and_then(|id| store.resources().get(id));
    resource.map_or(1.0, |resource| of_level(resource.level))
}

/// The multiplier of a level.
pub fn of_level(level: i64) -> f64 {
    usize::try_from(level - 1).ok().and_then(|index| MULTIPLIERS.get(index)).copied().unwrap_or(1.0)
}

/// The XP of each try. The first try gives the rating of the user twice. A later one gives the
/// difficulty that the scheduler found in the tries before it. Only a right try gives XP.
pub fn of_tries(store: &Store, scheduler: &Fsrs, exercise: &Exercise, attempts: &[&Attempt]) -> Vec<f64> {
    let is_right = |attempt: &Attempt| attempt.result == Outcome::Right;
    let mut base = vec![FIRST_TRY * exercise.difficulty];
    if attempts.len() > 1 {
        let tries = attempts.iter().map(|attempt| Try { day: attempt.date.date_naive(), is_right: is_right(attempt) });
        let tries: Vec<Try> = tries.collect();
        base.extend(scheduler.difficulties(&tries).into_iter().take(tries.len() - 1).map(|value| value.round() as i64));
    }
    let multiplier = multiplier(store, exercise);
    attempts.iter().zip(base).map(|(attempt, base)| if is_right(attempt) { base as f64 * multiplier } else { 0.0 }).collect()
}

/// The XP that the next try of an exercise gives when it is right.
pub fn of_next_try(store: &Store, scheduler: &Fsrs, tried: &Tried) -> f64 {
    let tries = tried.attempts.iter().map(|attempt| Try { day: attempt.date.date_naive(), is_right: attempt.result == Outcome::Right });
    let difficulty = scheduler.difficulties(&tries.collect::<Vec<_>>()).last().map_or(0.0, |value| value.round());
    difficulty * multiplier(store, tried.exercise)
}

/// The XP of some exercises of one resource at each level that the resource can have.
pub fn at_levels(store: &Store, group: &[&Tried]) -> [f64; 5] {
    let base: f64 = group.iter().map(|tried| tried.xp.iter().sum::<f64>() / multiplier(store, tried.exercise)).sum();
    MULTIPLIERS.map(|multiplier| base * multiplier)
}

/// The XP of a topic with the topics below it.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct TopicXp {
    pub total: f64,
    /// The part of exercises that have this topic itself, and none below it.
    pub own: f64,
}

/// The XP of all STEM study.
#[derive(Debug, Default)]
pub struct Xp {
    pub total: f64,
    pub topics: BTreeMap<String, TopicXp>,
}

impl Xp {
    /// Splits the XP of each exercise between its topics, so that each topic is the sum of its
    /// parts: between the subjects by the ratio of the exercise, then evenly between its lowest
    /// topics of a subject, then evenly between the parents of a topic.
    pub(crate) fn new<'a>(tree: &Tree, exercises: impl Iterator<Item = (&'a Exercise, f64)>) -> Self {
        let mut found = Self::default();
        for (exercise, xp) in exercises.filter(|(_, xp)| *xp != 0.0) {
            found.total += xp;
            let (lowest, subjects) = (tree.lowest(&exercise.topics), tree.subjects(&exercise.topics));
            let share = |subject: &str| {
                let shares = exercise.shares.as_ref();
                shares.map_or(1.0, |shares| shares.get(subject).copied().unwrap_or(0.0))
            };
            // A change of the tree can leave a ratio between other subjects.
            let sum: f64 = subjects.iter().map(|subject| share(subject)).sum();
            for subject in &subjects {
                let part = if sum > 0.0 { share(subject) / sum } else { 1.0 / subjects.len() as f64 };
                let below: Vec<&str> = lowest.iter().copied().filter(|id| tree.is_in(id, subject)).collect();
                for topic in &below {
                    let each = xp * part / below.len() as f64;
                    found.topics.entry((*topic).into()).or_default().own += each;
                    add_up(tree, &mut found.topics, topic, subject, each);
                }
            }
        }
        found
    }
}

/// The XP of all study.
pub fn read(store: &Store) -> Xp {
    let tried = exercises::tried(store);
    Xp::new(&Tree::new(store.topics()), tried.iter().map(|tried| (tried.exercise, tried.xp.iter().sum())))
}

/// The XP of the tries of each day.
pub fn by_day(store: &Store, day_of: impl Fn(DateTime<Utc>) -> NaiveDate) -> BTreeMap<NaiveDate, f64> {
    let mut days: BTreeMap<NaiveDate, f64> = BTreeMap::new();
    for tried in exercises::tried(store) {
        for (attempt, xp) in tried.attempts.iter().zip(&tried.xp) {
            *days.entry(day_of(attempt.date)).or_default() += xp;
        }
    }
    days
}

/// Adds XP to a topic and to the topics between it and its subject.
fn add_up(tree: &Tree, topics: &mut BTreeMap<String, TopicXp>, id: &str, subject: &str, xp: f64) {
    topics.entry(id.into()).or_default().total += xp;
    let parents: Vec<&str> = tree.parents(id).iter().copied().filter(|parent| tree.is_in(parent, subject)).collect();
    for parent in &parents {
        add_up(tree, topics, parent, subject, xp / parents.len() as f64);
    }
}
