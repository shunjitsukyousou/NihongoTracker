//! The level curve, and the tree of all levels.
use serde_json::{json, Map, Value};

use crate::languages;
use crate::log::{category, Category, Log};
use crate::shared_study::Shared;
use crate::stem::Xp;
use crate::store::Store;

const XP_VAR: f64 = 0.07;
const XP_DIFF: f64 = 1.75;

pub fn continuous_level(xp: f64) -> f64 {
    if xp <= 0.0 {
        return 0.0;
    }
    xp.powf(1.0 / XP_DIFF) * XP_VAR
}

pub fn level_for_xp(xp: i64) -> i64 {
    continuous_level(xp as f64).floor() as i64
}

pub fn xp_for_level(level: i64) -> i64 {
    (level as f64 / XP_VAR).powf(XP_DIFF).floor() as i64
}

/// The XP of one place of the tree with its level and the bounds of the level.
fn node(xp: f64) -> Value {
    let level = continuous_level(xp).floor() as i64;
    json!({
        "xp": (xp * 100.0).round() / 100.0, "level": level,
        "levelXp": xp_for_level(level), "nextLevelXp": xp_for_level(level + 1),
    })
}

/// The level of some language logs and of the shared study, with the levels of the reading and the
/// listening of the logs.
fn language_node<'a>(logs: impl Iterator<Item = &'a Log>, shared: i64) -> Value {
    let (mut all, mut reading, mut listening) = (shared, 0, 0);
    for log in logs {
        all += log.xp;
        match category(&log.kind) {
            Some(Category::Reading) => reading += log.xp,
            Some(Category::Listening) => listening += log.xp,
            _ => {}
        }
    }
    let mut language = node(all as f64);
    language["reading"] = node(reading as f64);
    language["listening"] = node(listening as f64);
    language
}

/// The levels of all study: the total, the languages, and STEM with its topics. A topic without XP
/// is not in the tree. Each language of the user is in the tree, also without XP.
pub fn tree(store: &Store, stem: Option<Xp>, shared: &Shared) -> Value {
    let mut codes = languages::of_user(store);
    codes.extend(store.logs().map(|log| languages::of_log(log).to_string()));
    codes.extend(shared.of(None).map(|entry| entry.language.clone()));
    codes.sort_unstable();
    codes.dedup();
    let by_language = codes.into_iter().map(|code| {
        let node = language_node(store.logs().filter(|log| languages::of_log(log) == code), shared.xp(Some(&code)));
        (code, node)
    });
    let by_language: Map<String, Value> = by_language.collect();
    let own = store.logs().map(|log| log.xp).sum::<i64>() + shared.xp(None);
    let mut languages = language_node(store.logs(), shared.xp(None));
    languages["byLanguage"] = Value::Object(by_language);

    let stem = stem.unwrap_or(Xp { total: 0.0, topics: Default::default() });
    let topics = stem.topics.iter().map(|(id, (total, own))| {
        let mut topic = node(*total);
        topic["ownXp"] = json!((own * 100.0).round() / 100.0);
        (id.clone(), topic)
    });
    let topics: Map<String, Value> = topics.collect();
    let mut stem_node = node(stem.total);
    stem_node["topics"] = Value::Object(topics);
    json!({ "total": node((own + stem.whole()) as f64), "languages": languages, "stem": stem_node })
}
