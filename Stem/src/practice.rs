//! Practice: a run of exercises from the topics that the user chooses, also when none is due. It has
//! exercises with a try, and numbers of the sections that the user did not try yet.
use std::collections::{BTreeMap, BTreeSet, HashSet};

use chrono::Utc;
use rand::seq::SliceRandom;

use crate::error::{Error, Result};
use crate::exercises::{self, Tried};
use crate::model::Place;
use crate::resources::{self, Numbered};
use crate::reviews::{self, Schedule};
use crate::store::Store;
use crate::topics::{self, Tree};
use crate::views::{PracticeExercise, PracticeList, PRACTICE_SOURCES};

pub const MAX_COUNT: usize = 50;

pub struct Wanted<'a> {
    /// A subject or a field stands for all topics below it.
    pub topics: Vec<&'a str>,
    pub count: usize,
    /// One of `PRACTICE_SOURCES`. `None` takes both.
    pub source: Option<&'a str>,
}

/// The exercises of each topic. An exercise with two topics is in both groups.
type Groups<'a, T> = BTreeMap<&'a str, Vec<T>>;

/// Takes one exercise of each topic in turns, so a topic with many exercises does not fill the run.
fn take_turns<T: Ord + Clone>(groups: Groups<T>, count: usize) -> Vec<T> {
    let mut groups: Vec<_> = groups.into_values().map(Vec::into_iter).collect();
    // With more topics than exercises, each run has other topics.
    groups.shuffle(&mut rand::rng());
    let (mut found, mut seen) = (Vec::new(), BTreeSet::new());
    while found.len() < count && !groups.is_empty() {
        groups.retain_mut(|group| {
            let next = group.find(|item| !seen.contains(item));
            if let Some(item) = next.clone().filter(|_| found.len() < count) {
                seen.insert(item.clone());
                found.push(item);
            }
            next.is_some()
        });
    }
    found
}

fn size<T: Ord>(groups: &Groups<T>) -> usize {
    groups.values().flatten().collect::<BTreeSet<_>>().len()
}

/// The user must be able to find the exercise, and did not retire it. A practice has only problems, so
/// it leaves out the cards.
fn can_practice(store: &Store, tried: &Tried) -> bool {
    let place = &tried.exercise.place;
    !tried.exercise.retired && !tried.exercise.is_card() && (place.number.is_some() || place.text.is_some()) && reviews::is_visible(store, tried)
}

/// The exercises with a try, as places in `tried`. The order is random, but the ones of today come last.
fn earlier<'a>(store: &Store, schedule: &Schedule, tree: &Tree<'a>, topics: &BTreeSet<&'a str>, tried: &[Tried]) -> Groups<'a, usize> {
    let today = schedule.day_of(Utc::now());
    let mut order: Vec<usize> = (0..tried.len()).filter(|index| can_practice(store, &tried[*index])).collect();
    order.shuffle(&mut rand::rng());
    order.sort_by_key(|index| tried[*index].attempts.last().is_some_and(|attempt| schedule.day_of(attempt.date) == today));
    let mut groups = Groups::new();
    for index in order {
        for topic in tree.resolve(&tried[index].exercise.topics).into_iter().filter(|topic| topics.contains(topic)) {
            groups.entry(topic).or_default().push(index);
        }
    }
    groups
}

/// The numbers without a try, as places in `sections` with the number. They keep the order of the book,
/// because the first exercises of a section prepare the later ones.
fn untried<'a>(topics: &BTreeSet<&'a str>, sections: &[Numbered<'a>], tried: &[Tried]) -> Groups<'a, (usize, i64)> {
    let places: HashSet<(&str, i64)> =
        tried.iter().filter_map(|tried| tried.exercise.place.section_id.as_deref().zip(tried.exercise.place.number)).collect();
    let mut groups = Groups::new();
    for (index, section) in sections.iter().enumerate() {
        if !section.topics.iter().any(|topic| topics.contains(topic)) {
            continue;
        }
        for number in section.numbers().filter(|number| !places.contains(&(section.section.id.as_str(), *number))) {
            for topic in section.topics_of(number).into_iter().filter(|topic| topics.contains(topic)) {
                groups.entry(topic).or_default().push((index, number));
            }
        }
    }
    groups
}

/// Chooses the exercises of a run. They come in the order of the books, as in the reviews.
pub fn list(store: &Store, schedule: &Schedule, wanted: &Wanted) -> Result<PracticeList> {
    if wanted.source.is_some_and(|source| !PRACTICE_SOURCES.contains(&source)) {
        return Err(Error::invalid("source"));
    }
    let tree = Tree::new(store.topics());
    let chosen: Vec<&str> =
        wanted.topics.iter().map(|id| tree.stands_for(id).ok_or_else(topics::not_found)).collect::<Result<_>>()?;
    let topics: BTreeSet<&str> = tree.ids().filter(|id| chosen.iter().any(|topic| tree.is_in(id, topic))).collect();

    let tried = exercises::tried(store);
    let sections = resources::numbered(store, &tree);
    let (earlier, untried) = (earlier(store, schedule, &tree, &topics, &tried), untried(&topics, &sections, &tried));
    let (earlier_count, untried_count) = (size(&earlier), size(&untried));

    // Half of a mix is new. When one half is too short, the other one fills the run.
    let count = wanted.count.min(MAX_COUNT);
    let of_untried = match wanted.source {
        Some("tried") => 0,
        Some(_) => count,
        None => (count / 2).max(count.saturating_sub(earlier_count)).min(untried_count),
    };
    let of_earlier = if wanted.source == Some("new") { 0 } else { count - of_untried };

    let places = resources::section_places(store);
    let place_of = |place: &Place| {
        let section = place.section_id.as_deref().and_then(|id| places.get(id)).copied();
        (place.resource_id.clone(), section, place.number, place.text.clone())
    };
    let mut found = Vec::new();
    for index in take_turns(earlier, of_earlier) {
        let view = exercises::view(store, &tree, schedule, &tried[index]);
        found.push((place_of(&view.fields.place), PracticeExercise::Tried(Box::new(view))));
    }
    for (index, number) in take_turns(untried, of_untried) {
        let view = exercises::untried_view(store, &sections[index], number);
        found.push((place_of(&view.fields.place), PracticeExercise::Untried(Box::new(view))));
    }
    found.sort_by(|(a, _), (b, _)| a.cmp(b));
    let exercises = found.into_iter().map(|(_, exercise)| exercise).collect();
    Ok(PracticeList { tried: earlier_count, untried: untried_count, exercises })
}
