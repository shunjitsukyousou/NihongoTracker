//! The level curve, and the tree of all levels.
use serde_json::{json, Map, Value};

use crate::languages;
use crate::log::Category;
use crate::stem::Xp;
use crate::store::Store;
use crate::xp::category_xp;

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

/// The levels of all study: the total, the languages, and STEM with its topics. A part without XP
/// is not in the tree.
pub fn tree(store: &Store, stem: Option<Xp>) -> Value {
    let mut by_language: Map<String, Value> = Map::new();
    let mut codes: Vec<&str> = store.logs().map(languages::of_log).collect();
    codes.sort_unstable();
    codes.dedup();
    for code in codes {
        let xp: i64 = store.logs().filter(|log| languages::of_log(log) == code).map(|log| log.xp).sum();
        by_language.insert(code.into(), node(xp as f64));
    }
    let own: i64 = store.logs().map(|log| log.xp).sum();
    let mut languages = node(own as f64);
    languages["byLanguage"] = Value::Object(by_language);
    languages["reading"] = node(category_xp(store, Category::Reading) as f64);
    languages["listening"] = node(category_xp(store, Category::Listening) as f64);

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
