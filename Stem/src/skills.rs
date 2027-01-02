//! The skill map: the topics that the app brings below its fields, what each one needs, and its state. A skill is a topic of the third level.
//!
//! The links of the app are not in the database, so a new version can correct them. The database has
//! only the changes of the user.
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::sync::OnceLock;

use chrono::{DateTime, NaiveDate, Utc};
use serde_json::Value;

use crate::error::{Error, Result};
use crate::exercises::{self, Tried};
use crate::input;
use crate::logs;
use crate::mastery::{self, Answer, Context, Mastery};
use crate::model::{id_of, KnownMark, Outcome, SkillLink};
use crate::reviews::Schedule;
use crate::store::{Change, Kind, Store};
use crate::topics::{self, Tree, MAX_LEVEL};
use crate::views::{Known, SkillState, SkillView};

const MAPS: [(&str, &str); 1] = [("Math", include_str!("../maps/math.txt"))];

/// A skill that the app brings.
pub struct Skill {
    pub id: String,
    pub key: &'static str,
    pub subject: &'static str,
    pub field: &'static str,
    pub name: &'static str,
    needs: Vec<String>,
}

/// The ID is the same on all computers. Never change this function.
fn id_of_key(subject: &str, key: &str) -> String {
    id_of(&format!("skill:{}/{key}", subject.to_lowercase()))
}

/// Reads a map. The text above the first field is a comment.
fn read_map(subject: &'static str, map: &'static str) -> Vec<Skill> {
    let mut skills = Vec::new();
    let mut field = None;
    for line in map.lines() {
        if let Some(name) = line.strip_prefix("# ") {
            field = Some(name.trim());
            continue;
        }
        let mut parts = line.split('|').map(str::trim);
        let (Some(field), Some(key), Some(name)) = (field, parts.next(), parts.next()) else { continue };
        let needs = parts.next().unwrap_or_default().split(',').map(str::trim).filter(|key| !key.is_empty());
        let needs = needs.map(|key| id_of_key(subject, key)).collect();
        skills.push(Skill { id: id_of_key(subject, key), key, subject, field, name, needs });
    }
    skills
}

/// The skills of the app, in the order of their maps.
pub fn all() -> impl Iterator<Item = &'static Skill> {
    static SKILLS: OnceLock<Vec<Skill>> = OnceLock::new();
    SKILLS.get_or_init(|| MAPS.into_iter().flat_map(|(subject, map)| read_map(subject, map)).collect()).iter()
}

/// The ID of a skill of the app, for a host that knows only its key.
pub fn id_of_app(subject: &str, key: &str) -> Option<&'static str> {
    all().find(|skill| skill.subject == subject && skill.key == key).map(|skill| skill.id.as_str())
}

type Needs<'a> = BTreeMap<&'a str, BTreeSet<&'a str>>;

/// The links of the app with the changes of the user, between the topics as the records name them.
fn recorded(store: &Store) -> Needs<'_> {
    let mut needs = Needs::new();
    for skill in all() {
        needs.entry(&skill.id).or_default().extend(skill.needs.iter().map(String::as_str));
    }
    for link in store.skill_links().values() {
        let own = needs.entry(&link.skill).or_default();
        if link.removed {
            own.remove(link.needs.as_str());
        } else {
            own.insert(&link.needs);
        }
    }
    needs
}

/// The visible skills with their links. Two computers can change the topics and the links at the same
/// time, so the records can make a loop. The map reads them in the same way on all computers.
pub struct SkillMap<'a> {
    needs: Needs<'a>,
    /// The number of links that would close a loop. The map leaves them out.
    loops: usize,
}

impl<'a> SkillMap<'a> {
    pub fn new(store: &'a Store, tree: &Tree<'a>) -> Self {
        let recorded = recorded(store);
        let own: HashSet<&str> = all().map(|skill| skill.id.as_str()).collect();
        // Without its field, a skill of the app moves up to the second level and stays a skill.
        let is_skill = |id: &str| !tree.parents(id).is_empty() && (tree.level(id) == MAX_LEVEL || own.contains(id));
        let mut removed: HashMap<&str, HashSet<&str>> = HashMap::new();
        for link in store.skill_links().values().filter(|link| link.removed) {
            removed.entry(&link.skill).or_default().insert(&link.needs);
        }
        let is_removed = |skill: &str, need: &str| removed.get(skill).is_some_and(|needs| needs.contains(need));
        let mut needs: Needs = tree.ids().filter(|id| is_skill(id)).map(|id| (id, BTreeSet::new())).collect();
        for (id, below) in &recorded {
            let Some(skill) = tree.stands_for(id).filter(|id| needs.contains_key(id)) else { continue };
            let mut found = BTreeSet::new();
            let mut seen = HashSet::new();
            below.iter().for_each(|need| resolve(tree, &recorded, need, &mut seen, &mut found));
            found.retain(|need| *need != skill && needs.contains_key(need) && !is_removed(id, need));
            needs.entry(skill).or_default().extend(found);
        }
        // A topic that was merged into the skill can bring a link that the user removed.
        needs.iter_mut().for_each(|(skill, own)| own.retain(|need| !is_removed(skill, need)));
        let mut map = Self { needs, loops: 0 };
        map.break_loops();
        map
    }

    /// Follows the needs from each skill in the order of the IDs, and removes each link that comes back
    /// to a skill of the same path.
    fn break_loops(&mut self) {
        fn visit<'a>(map: &mut SkillMap<'a>, id: &'a str, path: &mut Vec<&'a str>, done: &mut HashSet<&'a str>) {
            if done.contains(id) {
                return;
            }
            path.push(id);
            let needs = map.needs.get(id).cloned().unwrap_or_default();
            let (closing, open): (BTreeSet<&str>, BTreeSet<&str>) = needs.into_iter().partition(|need| path.contains(need));
            map.loops += closing.len();
            open.iter().for_each(|need| visit(map, need, path, done));
            map.needs.insert(id, open);
            path.pop();
            done.insert(id);
        }
        let ids: Vec<&str> = self.needs.keys().copied().collect();
        let mut done = HashSet::new();
        ids.into_iter().for_each(|id| visit(self, id, &mut Vec::new(), &mut done));
    }

    pub fn has(&self, id: &str) -> bool {
        self.needs.contains_key(id)
    }

    pub fn ids(&self) -> impl Iterator<Item = &'a str> + '_ {
        self.needs.keys().copied()
    }

    pub fn needs(&self, id: &str) -> impl Iterator<Item = &'a str> + '_ {
        self.needs.get(id).into_iter().flatten().copied()
    }

    /// All skills below a skill, without the skill. It does not go through the ones that `stops` names.
    pub fn below(&self, id: &str, stops: impl Fn(&str) -> bool) -> BTreeSet<&'a str> {
        let mut found = BTreeSet::new();
        let mut open: Vec<&str> = self.needs(id).collect();
        while let Some(id) = open.pop() {
            if !stops(id) && found.insert(id) {
                open.extend(self.needs(id));
            }
        }
        found
    }

    /// The skills that the user knows. A mark counts for all skills below it, up to one that the user
    /// does not know. Each one has the date of the newest mark that counts for it.
    fn known(&self, marks: &Marks<'a>) -> HashMap<&'a str, (Known, DateTime<Utc>)> {
        let mut found: HashMap<&str, (Known, DateTime<Utc>)> = HashMap::new();
        for (id, mark) in marks.iter().filter(|(_, mark)| mark.known) {
            for below in self.below(id, |id| marks.get(id).is_some_and(|mark| !mark.known)) {
                let known = found.entry(below).or_insert((Known::Covered, mark.date));
                known.1 = known.1.max(mark.date);
            }
            let known = found.entry(id).or_insert((Known::Marked, mark.date));
            *known = (Known::Marked, known.1.max(mark.date));
        }
        found
    }
}

/// Replaces a merged topic with its target, and a deleted one with the skills that it needed. So a
/// path of needs does not break.
fn resolve<'a>(tree: &Tree<'a>, recorded: &Needs<'a>, id: &'a str, seen: &mut HashSet<&'a str>, found: &mut BTreeSet<&'a str>) {
    if !seen.insert(id) {
        return;
    }
    if let Some(id) = tree.stands_for(id) {
        found.insert(id);
    } else {
        recorded.get(id).into_iter().flatten().for_each(|need| resolve(tree, recorded, need, seen, found));
    }
}

type Marks<'a> = BTreeMap<&'a str, &'a KnownMark>;

/// The marks of the visible topics. The mark of a topic wins over the one of a topic that was merged
/// into it.
fn marks<'a>(store: &'a Store, tree: &Tree<'a>) -> Marks<'a> {
    let mut marks = BTreeMap::new();
    for mark in store.known_marks().values() {
        let Some(id) = tree.stands_for(&mark.id) else { continue };
        if id == mark.id {
            marks.insert(id, mark);
        } else {
            marks.entry(id).or_insert(mark);
        }
    }
    marks
}

/// The tries of an exercise, for a skill that it has.
fn answers<'a>(schedule: &Schedule, tried: &Tried<'a>) -> Vec<Answer<'a>> {
    let newest = tried.attempts.len() - 1;
    let answers = tried.attempts.iter().enumerate().map(|(index, attempt)| Answer {
        exercise: &tried.exercise.id,
        date: attempt.date,
        day: schedule.day_of(attempt.date),
        difficulty: tried.exercise.difficulty,
        is_right: attempt.result == Outcome::Right,
        // The mark of an exercise says how the user feels about it now.
        is_unsure: tried.exercise.unsure && index == newest,
        is_misread: attempt.cause.as_deref() == Some("misread"),
    });
    answers.collect()
}

/// The skill map with the state of each skill today.
pub struct Skills<'a> {
    pub tree: Tree<'a>,
    pub map: SkillMap<'a>,
    known: HashMap<&'a str, (Known, DateTime<Utc>)>,
    mastery: HashMap<&'a str, Mastery>,
    quizzes: HashMap<&'a str, QuizScore>,
}

/// The answers in quizzes of a skill.
#[derive(Clone, Copy, Debug, Default)]
struct QuizScore {
    answers: usize,
    right: usize,
}

impl<'a> Skills<'a> {
    pub fn new(store: &'a Store, schedule: &Schedule) -> Self {
        let tree = Tree::new(store.topics());
        let map = SkillMap::new(store, &tree);
        let known = map.known(&marks(store, &tree));
        let tried = exercises::tried(store);
        let logs = logs::by_topic(store, &tree, &tried);

        let mut answers_of: HashMap<&str, Vec<Answer>> = HashMap::new();
        for tried in tried.iter().filter(|tried| !tried.exercise.is_card()) {
            let answers = answers(schedule, tried);
            for skill in tree.resolve(&tried.exercise.topics).into_iter().filter(|id| map.has(id)) {
                answers_of.entry(skill).or_default().extend(answers.iter().cloned());
            }
        }
        let mut practice: HashMap<&str, BTreeSet<NaiveDate>> = HashMap::new();
        for (skill, answers) in &mut answers_of {
            answers.sort_by_key(|answer| (answer.date, answer.exercise));
            let days: BTreeSet<NaiveDate> = answers.iter().filter(|answer| answer.is_right).map(|answer| answer.day).collect();
            for below in map.below(skill, |_| false) {
                practice.entry(below).or_default().extend(&days);
            }
        }
        let mut quizzes: HashMap<&str, QuizScore> = HashMap::new();
        let mut recall_days: HashMap<&str, BTreeSet<NaiveDate>> = HashMap::new();
        for answer in &schedule.quizzes {
            let Some(skill) = tree.stands_for(&answer.skill).filter(|id| map.has(id)) else { continue };
            let score = quizzes.entry(skill).or_default();
            score.answers += 1;
            if answer.is_right {
                score.right += 1;
                recall_days.entry(skill).or_default().insert(schedule.day_of(answer.date));
            }
        }
        // A card counts like a quiz: to know a formula is not to solve a problem with it.
        let mut with_cards: HashSet<&str> = HashSet::new();
        for card in tried.iter().filter(|tried| tried.exercise.is_card()) {
            let right = card.attempts.iter().filter(|attempt| attempt.result == Outcome::Right);
            let days: Vec<NaiveDate> = right.map(|attempt| schedule.day_of(attempt.date)).collect();
            for skill in tree.resolve(&card.exercise.topics).into_iter().filter(|id| map.has(id)) {
                with_cards.insert(skill);
                recall_days.entry(skill).or_default().extend(&days);
            }
        }
        for (skill, days) in &recall_days {
            for id in map.below(skill, |_| false).into_iter().chain([*skill]) {
                practice.entry(id).or_default().extend(days);
            }
        }
        let today = schedule.day_of(Utc::now());
        let read = |id: &'a str| {
            let context = Context {
                practice: practice.remove(id).unwrap_or_default(),
                has_study: logs.contains_key(id) || quizzes.contains_key(id) || with_cards.contains(id),
                known_since: known.get(id).map(|(_, date)| *date),
            };
            (id, mastery::read(answers_of.get(id).map_or(&[], Vec::as_slice), &context, today))
        };
        let mastery = map.ids().map(read).collect();
        Self { tree, map, known, mastery, quizzes }
    }

    pub fn state(&self, id: &str) -> SkillState {
        self.mastery.get(id).map_or(SkillState::NotStarted, |mastery| mastery.state)
    }
}

/// All skills, in the order of their IDs.
pub fn list(store: &Store, schedule: &Schedule) -> Vec<SkillView> {
    let skills = Skills::new(store, schedule);
    let view = |id: &str| {
        let Mastery { state, exercises, right_days, score, idle_days, doubts } = skills.mastery[id].clone();
        let quizzes = skills.quizzes.get(id).copied().unwrap_or_default();
        SkillView {
            id: id.into(),
            needs: skills.map.needs(id).map(String::from).collect(),
            known: skills.known.get(id).map(|(known, _)| *known),
            state,
            exercises,
            right_days,
            score,
            idle_days,
            doubts,
            quiz_answers: quizzes.answers,
            quiz_right: quizzes.right,
        }
    };
    skills.map.ids().map(view).collect()
}

fn not_a_skill() -> Error {
    Error::new("stem.notASkill", 400, "Only a topic below a field can have prerequisites")
}

/// The changes that give a skill the needs of the request. The links that stay do not change.
fn link_changes(store: &Store, id: &str, value: &Value) -> Result<Vec<Change>> {
    let wanted = topics::read(store, value)?;
    let tree = Tree::new(store.topics());
    let before = SkillMap::new(store, &tree);
    if wanted.iter().any(|need| !before.needs.contains_key(need.as_str())) {
        return Err(not_a_skill());
    }
    let own: BTreeSet<&str> = before.needs(id).collect();
    let wanted: BTreeSet<&str> = wanted.iter().map(String::as_str).collect();
    let link = |needs: &str, removed| SkillLink {
        id: id_of(&format!("link:{id}/{needs}")),
        skill: id.into(),
        needs: needs.into(),
        removed,
        other: Default::default(),
    };
    let added: Vec<SkillLink> = wanted.difference(&own).map(|need| link(need, false)).collect();
    // A loop of two computers exists already, so it does not stop the change.
    let closes = |need: &&str| *need == id || before.below(need, |_| false).contains(id);
    if wanted.difference(&own).any(closes) {
        return Err(Error::new("stem.skillLoop", 400, "A skill cannot need itself or a skill that needs it"));
    }
    let removed = own.difference(&wanted).map(|need| link(need, true));
    Ok(added.into_iter().chain(removed).map(Change::put).collect())
}

/// The changes that mark a skill as known or not known.
fn mark_changes(store: &Store, id: &str, known: bool) -> Vec<Change> {
    let tree = Tree::new(store.topics());
    let map = SkillMap::new(store, &tree);
    let mut marks = marks(store, &tree);
    let put = |known| Change::put(KnownMark { id: id.into(), known, date: Utc::now(), other: Default::default() });
    if known {
        // The new mark counts for all skills below, also for the ones that were not known.
        let below = map.below(id, |_| false);
        let gone = store.known_marks().values().filter(|mark| !mark.known);
        let gone = gone.filter(|mark| tree.stands_for(&mark.id).is_some_and(|other| below.contains(other)));
        return gone.map(|mark| Change::Delete(Kind::KnownMark, mark.id.clone())).chain([put(true)]).collect();
    }
    marks.remove(id);
    if map.known(&marks).contains_key(id) {
        return vec![put(false)];
    }
    let own = store.known_marks().values().filter(|mark| tree.stands_for(&mark.id) == Some(id));
    own.map(|mark| Change::Delete(Kind::KnownMark, mark.id.clone())).collect()
}

pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<()> {
    let changes = {
        let tree = Tree::new(store.topics());
        if !tree.has(id) {
            return Err(topics::not_found());
        }
        if !SkillMap::new(store, &tree).needs.contains_key(id) {
            return Err(not_a_skill());
        }
        match body.get("needs") {
            Some(value) => link_changes(store, id, value)?,
            None => Vec::new(),
        }
    };
    let known = body.get("known").map(|value| input::flag(value, "known")).transpose()?;
    store.apply(changes)?;
    match known {
        Some(known) => store.apply(mark_changes(store, id, known)),
        None => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::seeds;

    #[test]
    fn the_map_has_no_loop_and_no_link_that_another_one_implies() {
        let store = Store::in_memory().unwrap();
        let tree = Tree::new(store.topics());
        let map = SkillMap::new(&store, &tree);
        assert_eq!((map.needs.len(), map.loops), (393, 0));
        for skill in all() {
            assert_eq!(map.needs(&skill.id).count(), skill.needs.len(), "{} names a need that is not on the map", skill.name);
            for need in map.needs(&skill.id) {
                let other = map.needs(&skill.id).find(|other| map.below(other, |_| false).contains(need));
                assert_eq!(other, None, "{} needs {need} already through another need", skill.name);
            }
        }
    }

    #[test]
    fn each_skill_has_a_field_and_an_id_of_its_own() {
        let topics = seeds::topics();
        let ids: HashSet<&str> = topics.iter().map(|topic| topic.id.as_str()).collect();
        assert_eq!(ids.len(), topics.len());
        assert!(all().all(|skill| ids.contains(skill.id.as_str())), "a field of the map is not in seeds.rs");
        let mut names = HashSet::new();
        assert!(all().all(|skill| names.insert((skill.field, topics::normalize(skill.name)))));
    }

    /// All computers must make the same IDs. A failure means that a key or `id_of_key` changed. When
    /// you only add skills, write the new value here.
    #[test]
    fn the_ids_of_the_skills_never_change() {
        assert_eq!(id_of_key("Math", "chain-rule"), "3983d7808a07d60a30297a8f");
        let ids: String = all().map(|skill| skill.id.as_str()).collect::<BTreeSet<_>>().into_iter().collect();
        assert_eq!(id_of(&ids), "895ee0f396a4cb7e712456be");
    }
}
