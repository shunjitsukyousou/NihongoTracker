//! What the owner plans to study on each day of the week, and what each day of a week had.
//!
//! `settings.timetable` keeps each plan with its first day, so a change does not touch the days
//! before it. Nothing else reads the plan: a missed day never changes a streak or a goal.
use std::collections::HashSet;

use chrono::{DateTime, Datelike, Days, NaiveDate, Utc};
use serde_json::{json, Map, Value};

use crate::error::{ApiError, Result};
use crate::languages;
use crate::log::{new_id, Log, LOG_TYPES};
use crate::media::card;
use crate::settings;
use crate::stats::{minutes, number};
use crate::status::read_title;
use crate::stem::{Stem, TimedStudy};
use crate::store::Store;
use crate::user::{day_rule, owner};

const MAX_ITEMS: usize = 50;
const DAY_MINUTES: i64 = 24 * 60;
/// Logs have rounded times, so a missing part of a minute is no difference.
const CLOSE: f64 = 0.5;

fn invalid(field: &str) -> ApiError {
    ApiError::new("timetable.invalid", 400, "Check the days, the time, and what to study").params(json!({ "field": field }))
}

/// A log or a review of one day.
enum Study<'a> {
    Language(&'a Log),
    Stem(TimedStudy),
}

impl Study<'_> {
    fn minutes(&self) -> f64 {
        match self {
            Self::Language(log) => minutes(log),
            Self::Stem(study) => study.minutes,
        }
    }

    fn is_for(&self, item: &Value) -> bool {
        let is = |field: &str, own: &str| item[field].as_str().is_none_or(|wanted| wanted == own);
        match self {
            Self::Language(log) => {
                item["stem"] != true
                    && is("language", languages::of_log(log))
                    && is("type", &log.kind)
                    && item["mediaId"].as_str().is_none_or(|id| log.media_id.as_deref() == Some(id))
            }
            Self::Stem(study) => {
                item["stem"] == true
                    && item["topic"].as_str().is_none_or(|id| study.topics.contains(id))
                    && item["resource"].as_str().is_none_or(|id| study.resource.as_deref() == Some(id))
            }
        }
    }
}

/// How narrow an item is. A title or a resource is the narrowest.
fn rank(item: &Value) -> usize {
    let has = |field: &str| usize::from(item[field].is_string());
    8 * (has("mediaId") + has("resource")) + 4 * has("topic") + 2 * has("type") + has("language")
}

/// The minutes of each item. A minute counts for one item only: first for the narrowest one that
/// still needs it, and time above all plans stays with the narrowest one.
fn share(items: &[Value], study: &[Study]) -> Vec<f64> {
    let mut order: Vec<usize> = (0..items.len()).collect();
    order.sort_by_key(|index| std::cmp::Reverse(rank(&items[*index])));
    let mut left: Vec<f64> = study.iter().map(Study::minutes).collect();
    let mut done = vec![0.0; items.len()];
    for is_extra in [false, true] {
        for &index in &order {
            let wanted = items[index]["minutes"].as_f64().unwrap_or(0.0);
            for (_, left) in study.iter().zip(&mut left).filter(|(study, _)| study.is_for(&items[index])) {
                let part = if is_extra { *left } else { left.min((wanted - done[index]).max(0.0)) };
                *left -= part;
                done[index] += part;
            }
        }
    }
    done
}

/// The plans, the oldest first.
fn plans(store: &Store) -> Vec<(NaiveDate, &[Value])> {
    let saved = owner(store)["settings"]["timetable"].as_array();
    let read = |plan: &'_ Value| plan["from"].as_str().and_then(|day| day.parse().ok());
    saved.into_iter().flatten().filter_map(|plan| Some((read(plan)?, plan["items"].as_array()?.as_slice()))).collect()
}

/// An item as the tree of topics shows it now. `None` means that its topic is gone.
fn current(item: &Value, stem: &Stem) -> Option<Value> {
    let mut item = item.clone();
    if let Some(id) = item["topic"].as_str() {
        let (id, name) = stem.topic(id)?;
        (item["topic"], item["name"]) = (json!(id), json!(name));
    }
    if let Some(id) = item["resource"].as_str() {
        item["name"] = json!(stem.resource_title(id)?);
    }
    Some(item)
}

fn view(store: &Store, mut item: Value) -> Value {
    if let (Some(id), Some(kind)) = (item["mediaId"].as_str(), item["type"].as_str()) {
        item["media"] = json!(store.known(id, kind).map(card));
    }
    item
}

/// Seven days from `first`, with the plan of each one and its study, and the plan of today.
pub fn week(store: &Store, stem: &Stem, first: NaiveDate, now: DateTime<Utc>) -> Value {
    let rule = day_rule(store);
    let plans = plans(store);
    let last = first + Days::new(6);
    let plan_of = |day: NaiveDate| -> Vec<Value> {
        let items = plans.iter().rev().find(|(from, _)| *from <= day).map_or(&[][..], |(_, items)| items);
        items.iter().filter_map(|item| current(item, stem)).collect()
    };
    let (from, to) = (rule.start_of(first), rule.start_of(last + Days::new(1)));
    let logs = store.logs().filter(|log| !log.unknown_date && log.date >= from && log.date < to);
    let mut study: Vec<(NaiveDate, Study)> = logs.map(|log| (rule.day_of(log.date), Study::Language(log))).collect();
    study.extend(stem.timed_study(rule, first, last).into_iter().map(|study| (study.day, Study::Stem(study))));
    // The order of the logs decides nothing for the owner, but the answer must be the same each time.
    let days = (0..7).map(|offset| {
        let day = first + Days::new(offset);
        let weekday = u64::from(day.weekday().num_days_from_sunday());
        let is_planned = |item: &Value| item["days"].as_array().is_some_and(|days| days.contains(&json!(weekday)));
        let items: Vec<Value> = plan_of(day).into_iter().filter(is_planned).collect();
        let (own, others) = std::mem::take(&mut study).into_iter().partition(|(other, _)| *other == day);
        study = others;
        let own: Vec<Study> = Vec::into_iter(own).map(|(_, study)| study).collect();
        let done = share(&items, &own);
        let items = items.into_iter().zip(done).map(|(item, done)| {
            let is_kept = item["minutes"].as_f64().is_some_and(|wanted| done > wanted - CLOSE);
            let mut item = view(store, item);
            (item["done"], item["isKept"]) = (number((done * 100.0).round() / 100.0), json!(is_kept));
            item
        });
        json!({ "day": day.to_string(), "items": items.collect::<Vec<_>>() })
    });
    let days: Vec<Value> = days.collect();
    let plan = plan_of(rule.day_of(now)).into_iter().map(|item| view(store, item));
    json!({ "days": days, "plan": plan.collect::<Vec<_>>() })
}

fn read_item(stem: &Stem, body: &Value) -> Result<Value> {
    let days: HashSet<u64> = body["days"].as_array().into_iter().flatten().filter_map(Value::as_u64).filter(|day| *day < 7).collect();
    let mut days: Vec<u64> = days.into_iter().collect();
    days.sort_unstable();
    if days.is_empty() {
        return Err(invalid("days"));
    }
    let minutes = body["minutes"].as_i64().filter(|minutes| (1..=DAY_MINUTES).contains(minutes)).ok_or_else(|| invalid("minutes"))?;
    let id = body["id"].as_str().filter(|id| !id.is_empty() && id.len() <= 64).map_or_else(new_id, String::from);
    let mut item = Map::from_iter([("id".into(), json!(id)), ("days".into(), json!(days)), ("minutes".into(), json!(minutes))]);
    if body["stem"] == true {
        item.insert("stem".into(), json!(true));
        if let Some(id) = body["resource"].as_str() {
            stem.resource_title(id).ok_or_else(|| invalid("resource"))?;
            item.insert("resource".into(), json!(id));
        } else if let Some(id) = body["topic"].as_str() {
            let (id, _) = stem.topic(id).ok_or_else(|| invalid("topic"))?;
            item.insert("topic".into(), json!(id));
        }
        return Ok(Value::Object(item));
    }
    if !body["mediaId"].is_null() {
        let (kind, id) = read_title(&body["type"], &body["mediaId"])?;
        item.extend([("type".into(), json!(kind)), ("mediaId".into(), json!(id))]);
        return Ok(Value::Object(item));
    }
    if let Some(language) = languages::read(body)? {
        item.insert("language".into(), json!(language));
    }
    if !body["type"].is_null() {
        let kind = body["type"].as_str().filter(|kind| LOG_TYPES.contains(kind)).ok_or_else(|| invalid("type"))?;
        item.insert("type".into(), json!(kind));
    }
    Ok(Value::Object(item))
}

/// Saves the plan from today on.
pub fn save(store: &mut Store, stem: &Stem, body: &Value, now: DateTime<Utc>) -> Result<()> {
    let items = body["items"].as_array().filter(|items| items.len() <= MAX_ITEMS).ok_or_else(|| invalid("items"))?;
    let items: Vec<Value> = items.iter().map(|item| read_item(stem, item)).collect::<Result<_>>()?;
    let today = day_rule(store).day_of(now);
    let mut kept: Vec<Value> =
        plans(store).into_iter().filter(|(from, _)| *from < today).map(|(from, items)| json!({ "from": from.to_string(), "items": items })).collect();
    if !(kept.is_empty() && items.is_empty()) {
        kept.push(json!({ "from": today.to_string(), "items": items }));
    }
    settings::set(store, "timetable", json!(kept))
}
