//! Statistics: what the user studied in a period, and the days with study.
//!
//! Time and exercises do not split between topics, so a log on two topics shows its full time on
//! each. Only the time of a day splits evenly between its subjects, because a chart stacks it. XP
//! splits as in `xp.rs`.
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};

use chrono::{DateTime, Days, NaiveDate, Utc};

use crate::exercises::{self, Tried};
use crate::logs;
use crate::model::{Attempt, Exercise, Log, Outcome};
use crate::resources;
use crate::reviews::{self, Schedule};
use crate::store::Store;
use crate::topics::Tree;
use crate::views::{CauseStats, DueDay, HardExercise, NeglectedTopic, ResourceStats, StatsDay, StatsTotals, StemStats, TopicStats, WeakSection};
use crate::xp;

const DUE_DAYS: u64 = 30;
/// A topic without study for this long is neglected.
const NEGLECTED_DAYS: u64 = 30;
/// Fewer exercises say little about a section.
const MIN_TRIED: usize = 3;
const MIN_WRONG: usize = 2;
const LIST: usize = 10;

/// The study of one day, for the combined views of the host.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct StudyDay {
    /// The time of the logs and of the reviews without a log.
    pub minutes: f64,
    /// The part of the reviews.
    pub review_minutes: f64,
    /// The tries on the review screen.
    pub reviews: usize,
    pub reviews_right: usize,
    /// All tries, on the review screen and in the logs.
    pub tries: usize,
    pub tries_right: usize,
    pub pages: i64,
    /// The units of the logs of videos, and of all other logs.
    pub videos: i64,
    pub lectures: i64,
    pub subjects: BTreeSet<String>,
}

pub fn is_right(attempt: &Attempt) -> bool {
    attempt.result == Outcome::Right
}

fn minutes_of(attempt: &Attempt) -> f64 {
    attempt.seconds.unwrap_or(0) as f64 / 60.0
}

/// All days with a log or a review.
pub fn days(store: &Store, day_of: impl Fn(DateTime<Utc>) -> NaiveDate) -> BTreeMap<NaiveDate, StudyDay> {
    let (tree, tried) = (Tree::new(store.topics()), exercises::tried(store));
    let mut found: BTreeMap<NaiveDate, StudyDay> = BTreeMap::new();
    for (log, topics) in logs::with_topics(store, &tree, &tried) {
        let day = found.entry(day_of(log.date)).or_default();
        day.minutes += log.minutes.unwrap_or(0.0);
        day.pages += pages_of(log);
        let resource = log.resource_id.as_ref().and_then(|id| store.resources().get(id));
        if resource.is_some_and(|resource| resource.kind.as_str() == "video") {
            day.videos += log.units;
        } else {
            day.lectures += log.units;
        }
        day.subjects.extend(tree.only_subjects(&topics).into_iter().map(String::from));
    }
    for tried in &tried {
        for attempt in &tried.attempts {
            let day = found.entry(day_of(attempt.date)).or_default();
            day.tries += 1;
            day.tries_right += usize::from(is_right(attempt));
            if attempt.log_id.is_some() {
                continue;
            }
            day.minutes += minutes_of(attempt);
            day.review_minutes += minutes_of(attempt);
            day.reviews += 1;
            day.reviews_right += usize::from(is_right(attempt));
            day.subjects.extend(tree.subjects(&tried.exercise.topics).into_iter().map(String::from));
        }
    }
    found
}

/// The study with a resource in a language. The host counts its time for the language too.
#[derive(Clone, Debug, PartialEq)]
pub struct LanguageStudy {
    pub language: String,
    pub date: DateTime<Utc>,
    /// Zero for a log or a review without a time.
    pub minutes: f64,
}

/// The logs of the resources with a language, and the reviews of their exercises. A deleted resource
/// keeps its language.
pub fn in_languages(store: &Store) -> Vec<LanguageStudy> {
    let study = |resource: &Option<String>, date, minutes| {
        let language = store.resources().get(resource.as_ref()?)?.language.clone()?;
        Some(LanguageStudy { language, date, minutes })
    };
    let logs = store.logs().values().filter_map(|log| study(&log.resource_id, log.date, log.minutes.unwrap_or(0.0)));
    // The time of a try in a log is on the log.
    let reviews = store.attempts().values().filter(|attempt| attempt.log_id.is_none());
    let reviews = reviews.filter_map(|attempt| {
        let exercise = store.exercises().get(&attempt.exercise_id)?;
        study(&exercise.place.resource_id, attempt.date, minutes_of(attempt))
    });
    logs.chain(reviews).collect()
}

/// What the statistics count. An empty field counts all.
#[derive(Default)]
pub struct Query<'a> {
    pub topic: Option<&'a str>,
    pub resource: Option<&'a str>,
    /// The kind of the resource.
    pub kind: Option<&'a str>,
    /// The first and the last day.
    pub from: Option<NaiveDate>,
    pub to: Option<NaiveDate>,
}

impl Query<'_> {
    pub fn has_day(&self, day: NaiveDate) -> bool {
        self.from.is_none_or(|from| day >= from) && self.to.is_none_or(|to| day <= to)
    }

    pub fn has_topic(&self, topics: &BTreeSet<&str>) -> bool {
        self.topic.is_none_or(|id| topics.contains(id))
    }

    pub fn has_resource(&self, store: &Store, id: Option<&str>) -> bool {
        let kind = || id.and_then(|id| store.resources().get(id)).map(|resource| resource.kind.as_str());
        self.resource.is_none_or(|wanted| id == Some(wanted)) && self.kind.is_none_or(|wanted| kind() == Some(wanted))
    }
}

/// The numbers of the period. `first` counts the first tries, and `again` all later ones.
#[derive(Default)]
struct Counts {
    minutes: f64,
    first: usize,
    first_right: usize,
    again: usize,
    again_right: usize,
    xp: f64,
}

impl Counts {
    fn add(&mut self, attempt: &Attempt, is_first: bool, xp: f64) {
        let right = usize::from(is_right(attempt));
        if is_first {
            self.first += 1;
            self.first_right += right;
        } else {
            self.again += 1;
            self.again_right += right;
        }
        self.xp += xp;
    }
}

#[derive(Default)]
struct Pages {
    count: i64,
    /// The pages and the minutes of the logs that have both.
    timed: i64,
    minutes: f64,
}

fn pages_of(log: &Log) -> i64 {
    log.pages.map(|pages| pages.to - pages.from + 1).or(log.page_count).unwrap_or(0)
}

pub fn per_hour(count: f64, minutes: f64) -> Option<f64> {
    (count > 0.0 && minutes > 0.0).then_some(count * 60.0 / minutes)
}

/// The sums of the period for the whole and for each of its parts.
#[derive(Default)]
struct Sums<'a> {
    total: Counts,
    days: BTreeMap<NaiveDate, (Counts, BTreeMap<&'a str, f64>)>,
    topics: HashMap<&'a str, Counts>,
    resources: HashMap<&'a str, (Counts, Pages)>,
    sections: HashMap<&'a str, Counts>,
}

impl<'a> Sums<'a> {
    fn add_time(&mut self, tree: &Tree<'a>, day: NaiveDate, minutes: f64, topics: &BTreeSet<&'a str>, resource: Option<&'a str>) {
        let (counts, subjects) = self.days.entry(day).or_default();
        counts.minutes += minutes;
        let own = tree.only_subjects(topics);
        for subject in &own {
            *subjects.entry(subject).or_default() += minutes / own.len() as f64;
        }
        self.total.minutes += minutes;
        for topic in topics {
            self.topics.entry(topic).or_default().minutes += minutes;
        }
        if let Some(id) = resource {
            self.resources.entry(id).or_default().0.minutes += minutes;
        }
    }

    fn add_try(&mut self, day: NaiveDate, tried: &Tried<'a>, index: usize, topics: &BTreeSet<&'a str>) {
        let (attempt, xp, place) = (tried.attempts[index], tried.xp[index], &tried.exercise.place);
        let mut counts = vec![&mut self.total, &mut self.days.entry(day).or_default().0];
        if let Some(id) = &place.resource_id {
            counts.push(&mut self.resources.entry(id).or_default().0);
        }
        if let Some(id) = &place.section_id {
            counts.push(self.sections.entry(id).or_default());
        }
        counts.into_iter().for_each(|counts| counts.add(attempt, index == 0, xp));
        for topic in topics {
            // The XP of a topic splits, so `xp.rs` adds it up.
            self.topics.entry(topic).or_default().add(attempt, index == 0, 0.0);
        }
    }
}

pub fn report(store: &Store, schedule: &Schedule, query: &Query) -> StemStats {
    let tree = Tree::new(store.topics());
    let all_tried = exercises::tried(store);
    let all_logs = logs::with_topics(store, &tree, &all_tried);
    let today = schedule.day_of(Utc::now());
    let neglected = neglected(store, &tree, schedule, today, &all_logs, &all_tried);

    let is_wanted = |id: Option<&str>, topics: &BTreeSet<&str>| query.has_resource(store, id) && query.has_topic(topics);
    let tried = all_tried.iter().map(|tried| (tried, tree.with_above(&tried.exercise.topics)));
    let tried: Vec<(&Tried, BTreeSet<&str>)> =
        tried.filter(|(tried, topics)| is_wanted(tried.exercise.place.resource_id.as_deref(), topics)).collect();

    let mut sums = Sums::default();
    // The tries of each log, for the exercises per hour.
    let mut log_tries: HashMap<&str, usize> = HashMap::new();
    let mut in_period: Vec<(&Tried, f64)> = Vec::new();
    let mut day_xp: BTreeMap<NaiveDate, Vec<(&Exercise, f64)>> = BTreeMap::new();
    let mut hardest: Vec<(usize, &Tried)> = Vec::new();
    let mut causes: BTreeMap<Option<&str>, (usize, f64)> = BTreeMap::new();
    for (tried, topics) in &tried {
        let (mut xp, mut wrong) = (0.0, 0);
        for (index, attempt) in tried.attempts.iter().enumerate() {
            let day = schedule.day_of(attempt.date);
            if !query.has_day(day) {
                continue;
            }
            sums.add_try(day, tried, index, topics);
            xp += tried.xp[index];
            day_xp.entry(day).or_default().push((tried.exercise, tried.xp[index]));
            if !is_right(attempt) {
                wrong += 1;
                let (count, minutes) = causes.entry(attempt.cause.as_deref()).or_default();
                *count += 1;
                *minutes += minutes_of(attempt);
            }
            match &attempt.log_id {
                Some(log) => *log_tries.entry(log).or_default() += 1,
                None => sums.add_time(&tree, day, minutes_of(attempt), topics, tried.exercise.place.resource_id.as_deref()),
            }
        }
        in_period.push((tried, xp));
        if wrong >= MIN_WRONG {
            hardest.push((wrong, tried));
        }
    }

    let (mut logs, mut timed_tries, mut timed_minutes) = (0, 0, 0.0);
    for (log, topics) in &all_logs {
        let day = schedule.day_of(log.date);
        let resource = log.resource_id.as_deref();
        if !query.has_day(day) || !is_wanted(resource, topics) {
            continue;
        }
        logs += 1;
        let minutes = log.minutes.unwrap_or(0.0);
        sums.add_time(&tree, day, minutes, topics, resource);
        if let Some(tries) = log_tries.get(log.id.as_str()).filter(|_| minutes > 0.0) {
            timed_tries += tries;
            timed_minutes += minutes;
        }
        if let Some(id) = resource {
            let pages = &mut sums.resources.entry(id).or_default().1;
            let count = pages_of(log);
            pages.count += count;
            if count > 0 && minutes > 0.0 {
                pages.timed += count;
                pages.minutes += minutes;
            }
        }
    }

    hardest.sort_by_key(|(wrong, tried)| (std::cmp::Reverse(*wrong), &tried.exercise.id));
    let xp = xp::Xp::new(&tree, in_period.iter().map(|(tried, xp)| (tried.exercise, *xp)));
    let due = tried.iter().map(|(tried, _)| *tried).filter(|tried| reviews::is_visible(store, tried));
    let total = &sums.total;
    StemStats {
        totals: StatsTotals {
            minutes: total.minutes,
            logs,
            exercises: total.first,
            right: total.first_right,
            exercises_per_hour: per_hour(timed_tries as f64, timed_minutes),
            reviews: total.again,
            reviews_right: total.again_right,
            xp: total.xp,
        },
        days: sums.days.iter().map(|(day, (counts, subjects))| StatsDay {
            day: day.to_string(),
            minutes: counts.minutes,
            subjects: subjects.iter().map(|(id, minutes)| (id.to_string(), *minutes)).collect(),
            subject_xp: day_xp.get(day).map(|tries| subject_xp(&tree, tries)).unwrap_or_default(),
            exercises: counts.first,
            right: counts.first_right,
            reviews: counts.again,
            reviews_right: counts.again_right,
        }).collect(),
        due: due_days(due.filter_map(|tried| schedule.due_on(tried)), today),
        topics: topic_stats(&sums, &xp),
        resources: resource_stats(store, &sums),
        weak_sections: weak_sections(store, &sums),
        hardest: hardest.iter().take(LIST).map(|(wrong, tried)| HardExercise {
            wrong: *wrong,
            exercise: exercises::view(store, &tree, schedule, tried),
        }).collect(),
        causes: cause_stats(causes),
        neglected,
        today: today.to_string(),
    }
}

fn subject_xp(tree: &Tree, tries: &[(&Exercise, f64)]) -> BTreeMap<String, f64> {
    let topics = xp::Xp::new(tree, tries.iter().copied()).topics;
    topics.into_iter().filter(|(id, _)| tree.parents(id).is_empty()).map(|(id, xp)| (id, xp.total)).collect()
}

fn cause_stats(causes: BTreeMap<Option<&str>, (usize, f64)>) -> Vec<CauseStats> {
    let of = |(cause, (wrong, minutes)): (Option<&str>, _)| CauseStats { cause: cause.map(String::from), wrong, minutes };
    let mut found: Vec<CauseStats> = causes.into_iter().map(of).collect();
    found.sort_by(|a, b| {
        a.cause.is_none().cmp(&b.cause.is_none()).then(b.wrong.cmp(&a.wrong)).then(b.minutes.total_cmp(&a.minutes))
    });
    found
}

/// The number of reviews on each of the coming days. Today has the overdue ones too.
fn due_days(days: impl Iterator<Item = NaiveDate>, today: NaiveDate) -> Vec<DueDay> {
    let mut counts: BTreeMap<NaiveDate, usize> =
        (0..DUE_DAYS).filter_map(|after| today.checked_add_days(Days::new(after))).map(|day| (day, 0)).collect();
    for day in days {
        if let Some(count) = counts.get_mut(&day.max(today)) {
            *count += 1;
        }
    }
    counts.into_iter().map(|(day, count)| DueDay { day: day.to_string(), count }).collect()
}

fn topic_stats(sums: &Sums, xp: &xp::Xp) -> Vec<TopicStats> {
    let mut found: Vec<TopicStats> = sums.topics.iter().map(|(id, counts)| TopicStats {
        id: id.to_string(),
        minutes: counts.minutes,
        exercises: counts.first,
        right: counts.first_right,
        reviews: counts.again,
        xp: xp.topics.get(*id).map_or(0.0, |topic| topic.total),
    }).collect();
    found.sort_by(|a, b| a.id.cmp(&b.id));
    found
}

fn resource_stats(store: &Store, sums: &Sums) -> Vec<ResourceStats> {
    let mut found: Vec<ResourceStats> = sums.resources.iter().filter_map(|(id, (counts, pages))| {
        let resource = store.resources().get(*id).filter(|resource| !resource.deleted)?;
        let (sections_done, sections) = resources::progress(store, id);
        Some(ResourceStats {
            id: id.to_string(),
            title: resource.title.clone(),
            minutes: counts.minutes,
            pages: pages.count,
            pages_per_hour: per_hour(pages.timed as f64, pages.minutes),
            exercises: counts.first,
            right: counts.first_right,
            xp: counts.xp,
            sections_done,
            sections,
        })
    }).collect();
    found.sort_by(|a, b| b.minutes.total_cmp(&a.minutes).then_with(|| a.title.cmp(&b.title)).then_with(|| a.id.cmp(&b.id)));
    found
}

/// The sections with the lowest part of right first tries.
fn weak_sections(store: &Store, sums: &Sums) -> Vec<WeakSection> {
    let mut found: Vec<WeakSection> = sums.sections.iter().filter_map(|(id, counts)| {
        let section = store.sections().get(*id).filter(|section| !section.deleted)?;
        let resource = store.resources().get(&section.resource_id).filter(|resource| !resource.deleted)?;
        (counts.first >= MIN_TRIED && counts.first_right < counts.first).then(|| WeakSection {
            id: id.to_string(),
            name: section.name.clone(),
            resource_id: resource.id.clone(),
            resource_title: resource.title.clone(),
            exercises: counts.first,
            right: counts.first_right,
        })
    }).collect();
    let part = |section: &WeakSection| section.right as f64 / section.exercises as f64;
    found.sort_by(|a, b| part(a).total_cmp(&part(b)).then(b.exercises.cmp(&a.exercises)).then_with(|| a.id.cmp(&b.id)));
    found.truncate(LIST);
    found
}

/// The topics that had study, but none in the last days. The list has only the highest one of a
/// branch. It reads all study, because a period or a filter would hide the last day.
fn neglected<'a>(
    store: &Store,
    tree: &Tree<'a>,
    schedule: &Schedule,
    today: NaiveDate,
    logs: &[(&Log, BTreeSet<&'a str>)],
    tried: &[Tried<'a>],
) -> Vec<NeglectedTopic> {
    let mut last: BTreeMap<&str, NaiveDate> = BTreeMap::new();
    let mut see = |topics: &BTreeSet<&'a str>, day: NaiveDate| {
        for topic in topics {
            let known = last.entry(topic).or_insert(day);
            *known = day.max(*known);
        }
    };
    logs.iter().for_each(|(log, topics)| see(topics, schedule.day_of(log.date)));
    for tried in tried {
        if let Some(attempt) = tried.attempts.last() {
            see(&tree.with_above(&tried.exercise.topics), schedule.day_of(attempt.date));
        }
    }
    let limit = today.checked_sub_days(Days::new(NEGLECTED_DAYS)).unwrap_or(today);
    let old: HashSet<&str> = last.iter().filter(|(_, day)| **day < limit).map(|(id, _)| *id).collect();
    let is_shown = |id: &&str| {
        let archived = store.topics().get(*id).is_some_and(|topic| topic.archived);
        !archived && !tree.parents(id).iter().any(|parent| old.contains(parent))
    };
    let mut found: Vec<&str> = old.iter().copied().filter(is_shown).collect();
    found.sort_by_key(|id| (last[id], *id));
    found.into_iter().map(|id| NeglectedTopic { id: id.into(), last_day: last[id].to_string() }).collect()
}
