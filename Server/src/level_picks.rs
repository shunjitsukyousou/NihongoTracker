//! Titles of the catalogue near the level of the user. The window goes from a little below the
//! comfort to the difficulty with the full challenge bonus.
use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::catalogue::{Entry, Snapshot};
use crate::library::Twins;
use crate::log::Category;
use crate::media::card;
use crate::store::{media_type, Kind, Store};
use crate::user::hides_adult;
use crate::xp::{self, round, CHALLENGE_GAP, JITEN_MAX, MAX_BONUS};

pub const READING: [&str; 5] = ["light-novel", "vn", "manga", "book", "game"];
pub const LISTENING: [&str; 3] = ["anime", "movie", "tv show"];
pub const MAX_BONUS_PERCENT: f64 = MAX_BONUS * 100.0;
/// The window starts 0.25 Jiten below the comfort, and the best match is 0.25 Jiten above it.
const STEP: f64 = 5.0;
/// The weight of the most popular title. Each doubling of it equals 0.25 Jiten of distance.
const TOP_READERS: f64 = 7.0;
const MAX_GENRES: usize = 30;

pub fn types(category: Category) -> &'static [&'static str] {
    match category {
        Category::Reading => &READING,
        Category::Listening => &LISTENING,
    }
}

#[derive(Clone, Copy, Default, PartialEq, Eq)]
pub enum Sort {
    #[default]
    Recommended,
    Popular,
    Easiest,
    Hardest,
}

#[derive(Default)]
pub struct Filters {
    pub types: Vec<&'static str>,
    /// One genre must match.
    pub genres: Vec<String>,
    /// Moves the window, in Jiten.
    pub shift: f64,
    /// The lowest and the highest challenge bonus, in percent.
    pub bonus: Option<(f64, f64)>,
    pub sort: Sort,
    pub limit: usize,
}

fn to_scale(jiten: f64) -> f64 {
    jiten.clamp(0.0, JITEN_MAX) / JITEN_MAX * 100.0
}

fn to_jiten(value: f64) -> f64 {
    round(value.clamp(0.0, 100.0) / 100.0 * JITEN_MAX, 100.0)
}

/// The difficulties that give a bonus in the range. The bonus grows in proportion from the comfort
/// to the target, and it stays at its highest value above the target.
fn bonus_bounds(comfort: f64, (low, high): (f64, f64)) -> (f64, f64) {
    let gap = xp::target_difficulty(comfort) - comfort;
    let difficulty = |percent: f64| comfort + percent / MAX_BONUS_PERCENT * gap;
    let least = match low {
        low if low <= 0.0 => 0.0,
        low if gap > 0.0 => difficulty(low),
        _ => f64::INFINITY,
    };
    (least, if high >= MAX_BONUS_PERCENT { 100.0 } else { difficulty(high) })
}

fn in_window<'a>(catalogue: &'a Snapshot, types: &'a [&'a str], low: f64, high: f64) -> impl Iterator<Item = (&'a Entry, f64)> {
    let titles = catalogue.of(types).filter_map(|entry| Some((entry, entry.media["jitenDifficulty"].as_f64()?)));
    titles.filter(move |(_, difficulty)| (low..=high).contains(difficulty))
}

fn genres(media: &Value) -> impl Iterator<Item = &str> {
    media["genres"].as_array().into_iter().flatten().filter_map(Value::as_str)
}

pub fn recommend(store: &Store, catalogue: &Snapshot, category: Category, filters: &Filters, now: DateTime<Utc>) -> Value {
    let all_types = types(category);
    let types = if filters.types.is_empty() { all_types } else { &filters.types };
    let (comfort, has_history) = xp::comfort(store, category, now);
    let center = (comfort + filters.shift / JITEN_MAX * 100.0).clamp(0.0, 100.0);
    let (least, most) = (to_jiten(center - STEP), to_jiten(center + CHALLENGE_GAP));
    let best = (center + STEP).min(100.0);
    let (mut low, mut high) = (least, most);
    if let Some(bonus) = filters.bonus {
        let bounds = bonus_bounds(comfort, bonus);
        low = low.max(bounds.0 / 100.0 * JITEN_MAX);
        high = high.min(bounds.1 / 100.0 * JITEN_MAX);
    }

    let logged: HashSet<&str> = store.logs().filter_map(|log| log.media_id.as_deref()).collect();
    let mut twins = Twins::default();
    store.all_media().for_each(|media| twins.add(media));
    let hides_adult = hides_adult(store);
    let mut titles: Vec<(&Entry, f64, f64, f64)> = in_window(catalogue, types, low, high)
        .filter(|(entry, _)| {
            let media = &entry.media;
            let hidden = store.document(Kind::HiddenRecommendation, &format!("{}:{}", media_type(media), entry.id()));
            hidden.is_none()
                && !logged.contains(entry.id())
                && !twins.contains(media)
                && !(hides_adult && media["isAdult"] == true)
                && (filters.genres.is_empty() || genres(media).any(|genre| filters.genres.iter().any(|wanted| wanted == genre)))
        })
        .map(|(entry, jiten)| {
            let difficulty = to_scale(jiten);
            let popularity = catalogue.popularity(media_type(&entry.media), entry.id());
            let score = (1.0 + popularity * TOP_READERS).log2() - (difficulty - best).abs() / STEP;
            (entry, difficulty, popularity, score)
        })
        .collect();
    titles.sort_by(|a, b| {
        let order = match filters.sort {
            Sort::Recommended => std::cmp::Ordering::Equal,
            Sort::Popular => b.2.total_cmp(&a.2),
            Sort::Easiest => a.1.total_cmp(&b.1),
            Sort::Hardest => b.1.total_cmp(&a.1),
        };
        order.then_with(|| b.3.total_cmp(&a.3)).then_with(|| a.0.id().cmp(b.0.id()))
    });
    let items = titles.iter().take(filters.limit).map(|(entry, difficulty, ..)| {
        let mut item = card(&entry.media);
        item["jitenDifficulty"] = entry.media["jitenDifficulty"].clone();
        // The other readers of the site. This app has no other people.
        item["readers"] = json!(0);
        item["fit"] = json!(if *difficulty > comfort { "challenge" } else { "comfortable" });
        item["bonusPercent"] = json!(round((xp::multiplier(Some(*difficulty), comfort) - 1.0) * 100.0, 1.0) as i64);
        item
    });

    let mut counts: HashMap<&str, usize> = HashMap::new();
    for (entry, _) in in_window(catalogue, all_types, least, most) {
        genres(&entry.media).for_each(|genre| *counts.entry(genre).or_default() += 1);
    }
    let mut available: Vec<(&str, usize)> = counts.into_iter().collect();
    available.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));
    json!({
        "category": if category == Category::Reading { "reading" } else { "listening" },
        "hasHistory": has_history,
        "comfortJiten": to_jiten(comfort),
        "minJiten": least,
        "maxJiten": most,
        "items": items.collect::<Vec<_>>(),
        "availableGenres": available.into_iter().take(MAX_GENRES).map(|(genre, _)| genre).collect::<Vec<_>>(),
        "canFilter": true,
    })
}
