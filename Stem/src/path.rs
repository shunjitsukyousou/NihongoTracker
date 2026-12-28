//! The targets of the user, and the next skills on the way to them.
use std::collections::{BTreeSet, HashMap};

use chrono::Utc;

use crate::error::{Error, Result};
use crate::model::Target;
use crate::resources;
use crate::reviews::Schedule;
use crate::skills::Skills;
use crate::store::{Change, Kind, Store};
use crate::topics::{self, Tree};
use crate::views::{NextSkill, NextSkills, SkillState, TargetView};

/// The rows of each list.
const SHOWN: usize = 3;

/// The topics of the targets, the oldest target first. A merged topic gives its target to the other one.
fn topics_of_targets<'a>(store: &'a Store, tree: &Tree<'a>) -> Vec<&'a str> {
    let mut targets: Vec<&Target> = store.targets().values().collect();
    targets.sort_by_key(|target| (target.created_at, &target.id));
    let mut found = Vec::new();
    for id in targets.into_iter().filter_map(|target| tree.stands_for(&target.id)) {
        if !found.contains(&id) {
            found.push(id);
        }
    }
    found
}

/// The skill itself, or all skills below a field or a subject.
fn skills_of<'a>(skills: &Skills<'a>, topic: &str) -> BTreeSet<&'a str> {
    skills.map.ids().filter(|id| skills.tree.is_in(id, topic)).collect()
}

/// An archived skill is not part of a path, and it does not stop the skills above it.
fn is_archived(store: &Store, id: &str) -> bool {
    store.topics().get(id).is_some_and(|topic| topic.archived)
}

/// The skills that the user still needs for some skills, with these. It stops at each skill that was
/// solid once, because the user does not need the ones below it.
fn path<'a>(store: &Store, skills: &Skills<'a>, wanted: &BTreeSet<&'a str>) -> BTreeSet<&'a str> {
    let mut found = BTreeSet::new();
    let mut open: Vec<&str> = wanted.iter().copied().collect();
    while let Some(id) = open.pop() {
        let state = skills.state(id);
        if state == SkillState::Solid || is_archived(store, id) || !found.insert(id) {
            continue;
        }
        if state != SkillState::Fading {
            open.extend(skills.map.needs(id));
        }
    }
    found
}

fn target_view<'a>(store: &Store, skills: &Skills<'a>, topic: &str) -> TargetView {
    let wanted = skills_of(skills, topic);
    let mut all: BTreeSet<&str> = wanted.iter().flat_map(|id| skills.map.below(id, |_| false)).chain(wanted.iter().copied()).collect();
    all.retain(|id| !is_archived(store, id));
    let left = path(store, skills, &wanted).len();
    TargetView { id: topic.into(), skills: all.len(), done: all.len().saturating_sub(left) }
}

/// The number of skills of the path that each one opens, also through others.
fn openings<'a>(skills: &Skills<'a>, path: &BTreeSet<&'a str>) -> HashMap<&'a str, usize> {
    let mut found = HashMap::new();
    for id in path.iter().flat_map(|id| skills.map.below(id, |_| false)).filter(|id| path.contains(id)) {
        *found.entry(id).or_default() += 1;
    }
    found
}

/// What to study next. Without a target, the open sections of the active resources say what the user
/// wants to learn.
pub fn next(store: &Store, schedule: &Schedule) -> NextSkills {
    let skills = Skills::new(store, schedule);
    let targets: Vec<TargetView> = topics_of_targets(store, &skills.tree)
        .into_iter()
        .map(|topic| target_view(store, &skills, topic))
        .filter(|target| target.skills > 0)
        .collect();
    let wanted: BTreeSet<&str> = if targets.is_empty() {
        resources::open_topics(store, &skills.tree).into_iter().filter(|id| skills.map.has(id)).collect()
    } else {
        targets.iter().flat_map(|target| skills_of(&skills, &target.id)).collect()
    };
    let path = path(store, &skills, &wanted);
    let opens = openings(&skills, &path);
    let sections = resources::teaching(store, &skills.tree);
    let is_ready = |id: &str| skills.map.needs(id).all(|need| skills.state(need) == SkillState::Solid || is_archived(store, need));
    let rows = |is_shown: &dyn Fn(&str) -> bool| {
        let mut ids: Vec<&str> = path.iter().copied().filter(|id| is_shown(id)).collect();
        ids.sort_by_key(|id| (std::cmp::Reverse(opens.get(id)), store.topics()[*id].order, *id));
        let row = |id: &&str| NextSkill { id: id.to_string(), section: sections.get(id).cloned() };
        (ids.iter().take(SHOWN).map(row).collect::<Vec<_>>(), ids.len())
    };
    let (fix, fix_count) = rows(&|id| matches!(skills.state(id), SkillState::Learning | SkillState::Fading));
    let (ready, ready_count) = rows(&|id| skills.state(id) == SkillState::NotStarted && is_ready(id));
    NextSkills { targets, has_path: !wanted.is_empty(), fix, fix_count, ready, ready_count }
}

pub fn add_target(store: &mut Store, schedule: &Schedule, id: &str) -> Result<()> {
    {
        let skills = Skills::new(store, schedule);
        if !skills.tree.has(id) {
            return Err(topics::not_found());
        }
        if skills_of(&skills, id).is_empty() {
            return Err(Error::new("stem.noSkills", 400, "This topic has no skills to reach yet"));
        }
        if topics_of_targets(store, &skills.tree).contains(&id) {
            return Ok(());
        }
    }
    store.apply(vec![Change::put(Target { id: id.into(), created_at: Utc::now(), other: Default::default() })])
}

pub fn remove_target(store: &mut Store, id: &str) -> Result<()> {
    let changes = {
        let tree = Tree::new(store.topics());
        let own = store.targets().keys().filter(|target| *target == id || tree.stands_for(target) == Some(id));
        own.map(|target| Change::Delete(Kind::Target, target.clone())).collect()
    };
    store.apply(changes)
}
