//! Routes and endings of visual novels. The owner adds them by hand. A VN log can name a route,
//! and the numbers of a route come from these logs.
use std::collections::{BTreeMap, BTreeSet};

use chrono::Utc;
use serde_json::{json, Value};
use unicode_normalization::UnicodeNormalization;

use crate::error::{ApiError, Result};
use crate::log::{date_text, new_id, next_moment, Log};
use crate::stats::number;
use crate::store::{Change, Kind, Store};

pub const ROUTE_TYPES: [&str; 6] = ["common", "main", "true", "side", "bonus", "other"];
pub const ENDING_KINDS: [&str; 7] = ["main", "good", "true", "normal", "bad", "harem", "other"];
/// The name of a common route without a name. The frontend shows it translated.
const COMMON_ROUTE_NAME: &str = "Common route";
const MAX_NAME: usize = 80;
/// Limits that stop a mistake, such as a script that adds routes again and again.
const MAX_ROUTES: usize = 60;
const MAX_ENDINGS: usize = 120;
/// Ending names usually tell what happens.
const ENDING_SPOILER: i64 = 2;

fn route_not_found() -> ApiError {
    ApiError::new("vnRoute.notFound", 404, "Route not found")
}

fn ending_not_found() -> ApiError {
    ApiError::new("vnEnding.notFound", 404, "Ending not found")
}

/// Compares names without differences of case, width, or spaces.
fn normalize(name: &str) -> String {
    let text: String = name.nfkc().collect::<String>().to_lowercase();
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn read_spoiler(value: &Value, default: i64) -> Result<i64> {
    if value.is_null() {
        return Ok(default);
    }
    let level = value.as_i64().filter(|level| (0..=2).contains(level));
    level.ok_or_else(|| ApiError::new("vnRoute.invalidSpoiler", 400, "Spoiler must be 0, 1, or 2"))
}

/// The routes that must be finished before this one opens.
fn links(route: &Value) -> impl Iterator<Item = &str> {
    route["after"].as_array().into_iter().flatten().filter_map(Value::as_str)
}

/// Whether `from` opens after `target`, also over other routes. Two computers can make a loop together, so
/// this visits each route once.
fn opens_after(store: &Store, from: &str, target: &str) -> bool {
    let mut seen = BTreeSet::new();
    let mut open = vec![from.to_string()];
    while let Some(id) = open.pop() {
        if id == target {
            return true;
        }
        if let Some(route) = store.document(Kind::VnRoute, &id).filter(|_| !seen.contains(&id)) {
            open.extend(links(route).map(String::from));
        }
        seen.insert(id);
    }
    false
}

/// Reads the links of a route. Each one is another route of the same VN, and they make no loop.
fn read_links(store: &Store, media_id: &str, id: &str, value: &Value) -> Result<Value> {
    let invalid = || ApiError::new("vnRoute.invalidLink", 400, "Choose routes of this visual novel");
    let values = value.as_array().ok_or_else(invalid)?;
    let mut links: Vec<&str> = Vec::new();
    for value in values {
        let link = value.as_str().filter(|link| routes_of(store, media_id).any(|route| route["_id"] == *link)).ok_or_else(invalid)?;
        if opens_after(store, link, id) {
            return Err(ApiError::new("vnRoute.loop", 400, "These routes would wait for each other"));
        }
        if !links.contains(&link) {
            links.push(link);
        }
    }
    Ok(if links.is_empty() { Value::Null } else { json!(links) })
}

/// The links of a route from a backup that work in the app. `now` gives the ID of a route in the app.
pub fn links_from_backup(store: &Store, route: &Value, now: impl Fn(&str) -> Option<String>) -> Value {
    let id = route["_id"].as_str().unwrap_or_default();
    let links: Vec<String> = links(route).filter_map(now).filter(|link| !opens_after(store, link, id)).collect();
    if links.is_empty() { Value::Null } else { json!(links) }
}

/// The names of the routes that must be finished before this one opens.
pub fn link_names(store: &Store, route: &Value) -> Vec<Value> {
    links(route).filter_map(|id| store.document(Kind::VnRoute, id)).map(|route| route["name"].clone()).collect()
}

fn read_type(value: &Value) -> Result<&'static str> {
    let found = ROUTE_TYPES.iter().find(|kind| value.as_str() == Some(**kind));
    found.copied().ok_or_else(|| ApiError::new("vnRoute.invalidType", 400, "Invalid route type"))
}

fn read_name(value: &Value, code: &'static str, message: &str) -> Result<String> {
    let name = value.as_str().map(str::trim).unwrap_or_default();
    if name.is_empty() || name.chars().count() > MAX_NAME {
        return Err(ApiError::new(code, 400, message).params(json!({ "max": MAX_NAME })));
    }
    Ok(name.into())
}

/// Reads a character. `characters` holds the VNDB characters of the VN.
fn read_character(value: &Value, characters: &[Value]) -> Result<Option<String>> {
    if value.is_null() || value == "" {
        return Ok(None);
    }
    let known = value.as_str().filter(|id| characters.iter().any(|character| character["characterId"] == *id));
    known.map(|id| Some(id.into())).ok_or_else(|| ApiError::new("vnRoute.invalidCharacter", 400, "Invalid character"))
}

fn routes_of<'a>(store: &'a Store, media_id: &'a str) -> impl Iterator<Item = &'a Value> {
    store.documents(Kind::VnRoute).filter(move |route| route["mediaId"] == media_id)
}

fn endings_of<'a>(store: &'a Store, media_id: &'a str) -> impl Iterator<Item = &'a Value> {
    store.documents(Kind::VnEnding).filter(move |ending| ending["mediaId"] == media_id)
}

pub fn logs_of_route<'a>(store: &'a Store, route_id: &'a str) -> impl Iterator<Item = &'a Log> {
    store.logs().filter(move |log| log.vn_route.as_deref() == Some(route_id))
}

/// The routes of a VN in the order to play them. A route without a place comes after the others, and the
/// oldest one of them comes first.
fn in_order<'a>(store: &'a Store, media_id: &'a str) -> Vec<&'a Value> {
    let mut routes: Vec<&Value> = routes_of(store, media_id).collect();
    routes.sort_by_key(|route| (route["order"].as_i64().unwrap_or(i64::MAX), route["createdAt"].as_str()));
    routes
}

/// The characters, minutes, and logs of the owner for a route. `None` without logs.
fn route_stats(store: &Store, route_id: &str) -> Option<Value> {
    let logs: Vec<&Log> = logs_of_route(store, route_id).collect();
    if logs.is_empty() {
        return None;
    }
    let sum = |value: fn(&Log) -> Option<f64>| number(logs.iter().map(|log| value(log).unwrap_or(0.0)).sum());
    Some(json!({ "chars": sum(|log| log.chars), "time": sum(|log| log.time), "logs": logs.len() }))
}

fn route_view(store: &Store, route: &Value) -> Value {
    let id = route["_id"].as_str().unwrap_or_default();
    json!({
        "_id": id,
        "name": route["name"],
        "characterId": route["characterId"],
        "type": route["type"],
        "spoiler": route["spoiler"],
        "completedByMe": route["completed"] == true,
        "createdAt": route["createdAt"],
        "after": links(route).filter(|id| store.document(Kind::VnRoute, id).is_some()).collect::<Vec<_>>(),
        "stats": route_stats(store, id),
    })
}

/// The routes of a VN in the order to play them, the next one to play, and the route of the newest log.
/// The log form selects one of these two first.
pub fn list(store: &Store, media_id: &str, characters: Value) -> Value {
    let routes = in_order(store, media_id);
    let is_open = |route: &Value| {
        links(route).filter_map(|id| store.document(Kind::VnRoute, id)).all(|route| route["completed"] == true)
    };
    let mut left = routes.iter().filter(|route| route["completed"] != true);
    let next = left.clone().find(|route| is_open(route)).or_else(|| left.next()).map(|route| route["_id"].clone());
    let newest = store
        .logs()
        .filter(|log| log.kind == "vn" && log.media_id.as_deref() == Some(media_id) && log.vn_route.is_some())
        .max_by(|a, b| (a.date, a.created_at).cmp(&(b.date, b.created_at)));
    let last = newest.and_then(|log| log.vn_route.clone()).filter(|id| store.document(Kind::VnRoute, id).is_some());
    json!({
        "characters": characters,
        "routes": routes.into_iter().map(|route| route_view(store, route)).collect::<Vec<_>>(),
        "myLastRouteId": last,
        "nextRouteId": next,
    })
}

/// Adds a route and returns its ID. With `reuseExisting`, a name that exists gives that route,
/// because the log form creates the route that the user picks.
pub fn create(store: &mut Store, media_id: &str, body: &Value, characters: &[Value]) -> Result<String> {
    let kind = read_type(&body["type"])?;
    let mut name = body["name"].as_str().map(str::trim).unwrap_or_default().to_string();
    if name.is_empty() && kind == "common" {
        name = COMMON_ROUTE_NAME.into();
    }
    let name = read_name(&json!(name), "vnRoute.invalidName", "Enter a route name")?;
    let spoiler = read_spoiler(&body["spoiler"], 0)?;
    let character = read_character(&body["characterId"], characters)?;
    let normalized = normalize(&name);
    if let Some(existing) = routes_of(store, media_id).find(|route| route["normalizedName"] == normalized.as_str()) {
        if body["reuseExisting"] == true {
            return Ok(existing["_id"].as_str().unwrap_or_default().into());
        }
        return Err(ApiError::new("vnRoute.exists", 409, "This route already exists"));
    }
    if routes_of(store, media_id).count() >= MAX_ROUTES {
        let message = "This visual novel has too many routes";
        return Err(ApiError::new("vnRoute.tooMany", 400, message).params(json!({ "max": MAX_ROUTES })));
    }
    let id = new_id();
    let now = date_text(&next_moment());
    let route = json!({
        "_id": id, "mediaId": media_id, "name": name, "normalizedName": normalized, "characterId": character,
        "type": kind, "spoiler": spoiler, "completed": false, "createdAt": now, "updatedAt": now,
    });
    store.apply(vec![Change::Put(Kind::VnRoute, id.clone(), route)])?;
    Ok(id)
}

/// Saves the order to play the routes of a VN. The request names each route once, so an order from an old
/// page cannot lose a new route.
pub fn set_order(store: &mut Store, media_id: &str, body: &Value) -> Result<()> {
    let wanted: Vec<&str> = body["routes"].as_array().into_iter().flatten().filter_map(Value::as_str).collect();
    let routes: BTreeMap<&str, &Value> =
        routes_of(store, media_id).filter_map(|route| Some((route["_id"].as_str()?, route))).collect();
    let is_whole = wanted.len() == routes.len() && wanted.iter().collect::<BTreeSet<_>>().len() == wanted.len();
    if !is_whole || !wanted.iter().all(|id| routes.contains_key(id)) {
        return Err(ApiError::new("vnRoute.orderChanged", 409, "The routes changed. Load the page again"));
    }
    let now = date_text(&Utc::now());
    let mut changes = Vec::new();
    for (place, id) in wanted.iter().enumerate().filter(|(place, id)| routes[*id]["order"] != json!(place)) {
        let mut route = routes[id].clone();
        route["order"] = json!(place);
        route["updatedAt"] = json!(now);
        changes.push(Change::Put(Kind::VnRoute, id.to_string(), route));
    }
    store.apply(changes)
}

fn find_route(store: &Store, id: &str) -> Result<Value> {
    store.document(Kind::VnRoute, id).cloned().ok_or_else(route_not_found)
}

/// Changes the name, type, spoiler level, links, or finished state of a route. Returns its VN.
pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<String> {
    let mut route = find_route(store, id)?;
    let media_id = route["mediaId"].as_str().unwrap_or_default().to_string();
    if !body["type"].is_null() {
        route["type"] = json!(read_type(&body["type"])?);
    }
    if !body["spoiler"].is_null() {
        route["spoiler"] = json!(read_spoiler(&body["spoiler"], 0)?);
    }
    if !body["after"].is_null() {
        route["after"] = read_links(store, &media_id, id, &body["after"])?;
    }
    if let Some(completed) = body["completed"].as_bool() {
        route["completed"] = json!(completed);
    }
    if !body["name"].is_null() {
        let name = read_name(&body["name"], "vnRoute.invalidName", "Enter a route name")?;
        let normalized = normalize(&name);
        let taken = routes_of(store, &media_id).any(|other| other["_id"] != id && other["normalizedName"] == normalized.as_str());
        if taken {
            return Err(ApiError::new("vnRoute.exists", 409, "This route already exists"));
        }
        route["name"] = json!(name);
        route["normalizedName"] = json!(normalized);
    }
    route["updatedAt"] = json!(date_text(&Utc::now()));
    store.apply(vec![Change::Put(Kind::VnRoute, id.into(), route)])?;
    Ok(media_id)
}

/// Deletes a route. Its logs, its endings, and the other routes keep no link to it. Returns its VN.
pub fn delete(store: &mut Store, id: &str) -> Result<String> {
    let route = find_route(store, id)?;
    let mut changes = vec![Change::Delete(Kind::VnRoute, id.into())];
    for log in logs_of_route(store, id) {
        let mut log = log.clone();
        log.vn_route = None;
        changes.push(Change::PutLog(Box::new(log)));
    }
    for other in store.documents(Kind::VnRoute).filter(|other| links(other).any(|link| link == id)) {
        let mut other = other.clone();
        let rest: Vec<String> = links(&other).filter(|link| *link != id).map(String::from).collect();
        other["after"] = if rest.is_empty() { Value::Null } else { json!(rest) };
        changes.push(Change::Put(Kind::VnRoute, other["_id"].as_str().unwrap_or_default().into(), other));
    }
    for ending in store.documents(Kind::VnEnding).filter(|ending| ending["route"] == id) {
        let mut ending = ending.clone();
        ending["route"] = Value::Null;
        changes.push(Change::Put(Kind::VnEnding, ending["_id"].as_str().unwrap_or_default().into(), ending));
    }
    store.apply(changes)?;
    Ok(route["mediaId"].as_str().unwrap_or_default().into())
}

/// Checks the route of a log request. Only a VN log can name a route of its own VN.
pub fn read_for_log(store: &Store, value: &Value, log: &Log) -> Result<Option<String>> {
    if value.is_null() || value == "" {
        return Ok(None);
    }
    let invalid = || ApiError::new("vnRoute.invalidForLog", 400, "This route does not belong to the logged visual novel");
    let id = value.as_str().ok_or_else(invalid)?;
    if belongs(store, id, log) {
        Ok(Some(id.into()))
    } else {
        Err(invalid())
    }
}

/// Tells that a route belongs to the VN of a log. A log that changes its VN or type loses the route.
pub fn belongs(store: &Store, route_id: &str, log: &Log) -> bool {
    let route = store.document(Kind::VnRoute, route_id);
    log.kind == "vn" && log.media_id.is_some() && route.is_some_and(|route| route["mediaId"].as_str() == log.media_id.as_deref())
}

/// The endings of a VN by character, with the number of each kind. Endings without a character
/// come last.
pub fn endings(store: &Store, media_id: &str) -> Value {
    let mut groups: BTreeMap<(bool, String), (Value, Vec<&Value>)> = BTreeMap::new();
    let mut total = 0;
    for ending in endings_of(store, media_id) {
        total += 1;
        let character = ending["characterId"].as_str();
        let key = (character.is_none(), character.unwrap_or_default().to_string());
        let counts = json!(ENDING_KINDS.iter().map(|kind| (kind.to_string(), json!(0))).collect::<serde_json::Map<_, _>>());
        let (counts, items) = groups.entry(key).or_insert((counts, Vec::new()));
        let kind = ending["kind"].as_str().unwrap_or("other");
        counts[kind] = json!(counts[kind].as_i64().unwrap_or(0) + 1);
        items.push(ending);
    }
    let groups: Vec<Value> = groups
        .into_iter()
        .map(|((_, character), (counts, mut items))| {
            items.sort_by(|a, b| {
                let order = |ending: &Value| ending["order"].as_i64().unwrap_or(0);
                order(a).cmp(&order(b)).then_with(|| a["name"].as_str().cmp(&b["name"].as_str()))
            });
            let fields = ["_id", "name", "kind", "order", "spoiler", "route"];
            let items: Vec<Value> = items.into_iter().map(|ending| crate::media::pick(ending, &fields)).collect();
            json!({ "characterId": if character.is_empty() { Value::Null } else { json!(character) }, "counts": counts, "endings": items })
        })
        .collect();
    json!({ "groups": groups, "total": total })
}

/// Adds an ending and returns its ID. It links to the oldest route of its character.
pub fn add_ending(store: &mut Store, media_id: &str, body: &Value, characters: &[Value]) -> Result<String> {
    let name = read_name(&body["name"], "vnEnding.invalidName", "Enter an ending name")?;
    let kind = ENDING_KINDS.iter().find(|kind| body["kind"].as_str() == Some(**kind));
    let kind = kind.ok_or_else(|| ApiError::new("vnEnding.invalidKind", 400, "Invalid ending kind"))?;
    let spoiler = read_spoiler(&body["spoiler"], ENDING_SPOILER)?;
    let character = read_character(&body["characterId"], characters)?;
    let normalized = normalize(&name);
    let same_character = |ending: &&Value| ending["characterId"].as_str() == character.as_deref();
    if endings_of(store, media_id).filter(same_character).any(|ending| ending["normalizedName"] == normalized.as_str()) {
        return Err(ApiError::new("vnEnding.exists", 409, "This ending already exists"));
    }
    if endings_of(store, media_id).count() >= MAX_ENDINGS {
        let message = "This visual novel has too many endings";
        return Err(ApiError::new("vnEnding.tooMany", 400, message).params(json!({ "max": MAX_ENDINGS })));
    }
    let order = endings_of(store, media_id).filter(same_character).filter_map(|ending| ending["order"].as_i64()).max();
    let route = character.as_deref().and_then(|character| {
        let mut routes: Vec<&Value> = routes_of(store, media_id).filter(|route| route["characterId"] == character).collect();
        routes.sort_by(|a, b| a["createdAt"].as_str().cmp(&b["createdAt"].as_str()));
        routes.first().map(|route| route["_id"].clone())
    });
    let id = new_id();
    let now = date_text(&Utc::now());
    let ending = json!({
        "_id": id, "mediaId": media_id, "characterId": character, "route": route, "name": name,
        "normalizedName": normalized, "kind": kind, "order": order.map_or(0, |order| order + 1), "spoiler": spoiler,
        "createdAt": now, "updatedAt": now,
    });
    store.apply(vec![Change::Put(Kind::VnEnding, id.clone(), ending)])?;
    Ok(id)
}

/// Deletes an ending and returns its VN.
pub fn delete_ending(store: &mut Store, id: &str) -> Result<String> {
    let ending = store.document(Kind::VnEnding, id).cloned().ok_or_else(ending_not_found)?;
    store.apply(vec![Change::Delete(Kind::VnEnding, id.into())])?;
    Ok(ending["mediaId"].as_str().unwrap_or_default().into())
}
