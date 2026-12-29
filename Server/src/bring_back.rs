//! Single titles and logs from a backup. The backup opens as a store of its own, and all other data
//! stays as it is. An item that comes back is a new change, so the other computers get it too.
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};

use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::languages;
use crate::library::Ref;
use crate::log::Log;
use crate::log_view::{present, LIST_MEDIA};
use crate::media::pick;
use crate::store::{media_type, Change, Kind, Store};
use crate::user::owner_id;
use crate::{nicknames, status, vn_routes};

/// The fields of a status that the owner sees. The others change by themselves, or only time a reminder (`keptAt`).
const STATUS: [&str; 11] = [
    "status", "completed", "completedAt", "hiddenFromList", "pass", "startedAt", "finished", "untrackedRepeats", "score",
    "language", "tracks",
];
const ROUTE: [&str; 6] = ["name", "type", "spoiler", "completed", "order", "after"];

/// What the owner wants back.
#[derive(Default)]
pub struct Wanted {
    /// Logs, also in place of the ones that the app has.
    pub logs: BTreeSet<String>,
    /// Titles with all that the app does not have of them.
    pub titles: BTreeSet<Ref>,
    /// Titles whose status replaces the one of the app.
    pub statuses: BTreeSet<Ref>,
    /// VN routes that replace the ones of the app.
    pub routes: BTreeSet<String>,
}

impl Wanted {
    pub fn read(body: &Value) -> Result<Self> {
        let list = |field: &str| body[field].as_array().cloned().unwrap_or_default();
        let invalid = || ApiError::invalid("Invalid items");
        let ids = |field: &str| -> Result<BTreeSet<String>> {
            list(field).iter().map(|id| id.as_str().map(String::from).ok_or_else(invalid)).collect()
        };
        let titles = |field: &str| -> Result<BTreeSet<Ref>> {
            let read = |title: &Value| Some((title["type"].as_str()?.to_string(), title["mediaId"].as_str()?.to_string()));
            list(field).iter().map(|title| read(title).ok_or_else(invalid)).collect()
        };
        Ok(Self { logs: ids("logs")?, titles: titles("titles")?, statuses: titles("statuses")?, routes: ids("routes")? })
    }

    pub fn is_empty(&self) -> bool {
        self.logs.is_empty() && self.titles.is_empty() && self.statuses.is_empty() && self.routes.is_empty()
    }
}

fn title_of(log: &Log) -> Option<Ref> {
    Some((log.kind.clone(), log.media_id.clone()?))
}

fn text<'a>(record: &'a Value, field: &str) -> &'a str {
    record[field].as_str().unwrap_or_default()
}

/// The records of a VN in a backup that the app does not have, and the IDs of the routes there.
#[derive(Default)]
struct Routes<'a> {
    missing: Vec<&'a Value>,
    endings: Vec<&'a Value>,
    /// The ID that a route of the backup has in the app. The owner can have added a route again.
    now: HashMap<&'a str, &'a str>,
}

impl<'a> Routes<'a> {
    fn read(store: &'a Store, backup: &'a Store) -> Self {
        let mut found = Self::default();
        let same = |a: &Value, b: &Value, fields: &[&str]| fields.iter().all(|field| a[*field] == b[*field]);
        for route in backup.documents(Kind::VnRoute) {
            let id = text(route, "_id");
            let own = store.document(Kind::VnRoute, id);
            let own = own.or_else(|| store.documents(Kind::VnRoute).find(|own| same(own, route, &["mediaId", "normalizedName"])));
            match own {
                Some(own) => drop(found.now.insert(id, text(own, "_id"))),
                None => found.missing.push(route),
            }
        }
        found.endings.extend(backup.documents(Kind::VnEnding).filter(|ending| {
            let fields = ["mediaId", "normalizedName", "characterId"];
            store.document(Kind::VnEnding, text(ending, "_id")).is_none()
                && !store.documents(Kind::VnEnding).any(|own| same(own, ending, &fields))
        }));
        found
    }

    fn is_missing(&self, id: &str) -> bool {
        self.missing.iter().any(|route| text(route, "_id") == id)
    }
}

/// A log of a backup as the app can keep it now: with the ID of the owner here, and without tags
/// that are gone. The sync can have given the owner another ID.
fn adapt(store: &Store, routes: &Routes, log: &Log) -> Log {
    let mut log = log.clone();
    log.user = owner_id(store);
    log.tags.retain(|tag| store.document(Kind::Tag, tag).is_some());
    if let Some(now) = log.vn_route.as_deref().and_then(|route| routes.now.get(route)) {
        log.vn_route = Some(now.to_string());
    }
    log
}

/// Whether the owner changed something of a log. XP and difficulty change by themselves. `old` is
/// adapted. The log lost a route that is gone, and gets it back with the title.
fn is_same(now: &Log, old: &Log, routes: &Routes) -> bool {
    let lost_route = now.vn_route.is_none() && old.vn_route.as_deref().is_some_and(|route| routes.is_missing(route));
    let tags = |log: &Log| log.tags.iter().cloned().collect::<BTreeSet<_>>();
    let texts = |log: &Log| (log.kind.clone(), log.media_id.clone(), log.media_title.clone(), log.description.clone());
    let amounts = |log: &Log| [log.episodes, log.volume, log.pages, log.time, log.chars];
    // The database keeps milliseconds, but a log that the app did not read again can have more.
    let time = |date: &DateTime<Utc>| date.timestamp_millis();
    let moments = |log: &Log| [Some(time(&log.date)), log.started_at.as_ref().map(time), log.ended_at.as_ref().map(time)];
    let times = |log: &Log| (moments(log), log.unknown_date, log.day_only);
    texts(now) == texts(old)
        && amounts(now) == amounts(old)
        && times(now) == times(old)
        && languages::of_log(now) == languages::of_log(old)
        && now.pass() == old.pass()
        && tags(now) == tags(old)
        && (lost_route || now.vn_route == old.vn_route)
}

/// Compares fields. A missing field is the same as `null` and `false`, because old records miss some.
fn differs(now: &Value, old: &Value, fields: &[&str]) -> bool {
    let read = |record: &Value, field: &str| Some(record[field].clone()).filter(|value| !value.is_null() && *value != json!(false));
    // The first pass can have no number.
    let read = |record: &Value, field: &str| read(record, field).filter(|value| field != "pass" || *value != json!(1));
    fields.iter().any(|field| read(now, field) != read(old, field))
}

/// The logs that the app has with another ID, for example from an import of the same file.
fn is_doubled(operations: &HashMap<&str, &str>, log: &Log) -> bool {
    let own = log.client_operation_id.as_deref().and_then(|operation| operations.get(operation));
    own.is_some_and(|id| *id != log.id)
}

fn operations(store: &Store) -> HashMap<&str, &str> {
    store.logs().filter_map(|log| Some((log.client_operation_id.as_deref()?, log.id.as_str()))).collect()
}

/// The nicknames of titles that have none in the app.
fn nicknames<'a>(store: &'a Store, backup: &'a Store) -> impl Iterator<Item = &'a Value> {
    let has_none = |(kind, id): Ref| nicknames::of(store, &kind, &id).next().is_none();
    backup.documents(Kind::Nicknames).filter(move |record| nicknames::title_of(record).is_some_and(has_none))
}

/// The differences of one title.
#[derive(Default)]
struct Title {
    logs: Vec<Value>,
    missing_logs: usize,
    missing_routes: usize,
    missing_endings: usize,
    missing_status: bool,
    missing_nicknames: bool,
    status: Value,
    routes: Vec<Value>,
}

/// All that a backup has and the app does not have, or has with other values, in the groups of the
/// titles. `logs` has the logs without a title.
pub fn differences(store: &Store, backup: &Store) -> Result<Value> {
    let (routes, operations) = (Routes::read(store, backup), operations(store));
    let mut titles: BTreeMap<Ref, Title> = BTreeMap::new();
    let mut others = Vec::new();
    let mut logs: Vec<&Log> = backup.logs().filter(|log| !is_doubled(&operations, log)).collect();
    logs.sort_by(|a, b| (b.date, &b.id).cmp(&(a.date, &a.id)));
    for log in logs {
        let now = store.log(&log.id);
        if now.is_some_and(|now| is_same(now, &adapt(store, &routes, log), &routes)) {
            continue;
        }
        let show = |store: &Store, log: &Log| {
            let mut body = present(store, log, Some(&LIST_MEDIA))?;
            body["routeName"] =
                json!(log.vn_route.as_deref().and_then(|id| store.document(Kind::VnRoute, id)).map(|route| &route["name"]));
            Ok::<Value, ApiError>(body)
        };
        let item = json!({ "_id": log.id, "backup": show(backup, log)?, "now": now.map(|now| show(store, now)).transpose()? });
        match title_of(log) {
            Some(title) => {
                let title = titles.entry(title).or_default();
                title.missing_logs += usize::from(now.is_none());
                title.logs.push(item);
            }
            None => others.push(item),
        }
    }
    for old in backup.documents(Kind::MediaStatus) {
        let (kind, id) = (text(old, "type").to_string(), text(old, "mediaId").to_string());
        let now = store.document(Kind::MediaStatus, &status::key(&kind, &id));
        if let Some(now) = now {
            if differs(now, old, &STATUS) {
                titles.entry((kind, id)).or_default().status = json!({ "now": pick(now, &STATUS), "backup": pick(old, &STATUS) });
            }
        } else {
            titles.entry((kind, id)).or_default().missing_status = true;
        }
    }
    for title in nicknames(store, backup).filter_map(nicknames::title_of) {
        titles.entry(title).or_default().missing_nicknames = true;
    }
    let vn = |record: &Value| ("vn".to_string(), text(record, "mediaId").to_string());
    routes.missing.iter().for_each(|route| titles.entry(vn(route)).or_default().missing_routes += 1);
    routes.endings.iter().for_each(|ending| titles.entry(vn(ending)).or_default().missing_endings += 1);
    for old in backup.documents(Kind::VnRoute) {
        let Some(now) = store.document(Kind::VnRoute, text(old, "_id")).filter(|now| differs(now, old, &ROUTE)) else { continue };
        let view = |store: &Store, route: &Value| {
            let mut view = pick(route, &ROUTE);
            view["after"] = json!(vn_routes::link_names(store, route));
            view
        };
        let item = json!({ "_id": old["_id"], "now": view(store, now), "backup": view(backup, old) });
        titles.entry(vn(old)).or_default().routes.push(item);
    }

    let mut titles: Vec<Value> = titles
        .into_iter()
        .map(|((kind, id), title)| {
            let media = backup.title(&id, &kind).or_else(|| store.known(&id, &kind)).map(|media| pick(media, &LIST_MEDIA));
            json!({
                "type": kind, "mediaId": id, "media": media, "logs": title.logs, "status": title.status, "routes": title.routes,
                "missing": {
                    "logs": title.missing_logs, "status": title.missing_status,
                    "routes": title.missing_routes, "endings": title.missing_endings, "nicknames": title.missing_nicknames,
                },
            })
        })
        .collect();
    let newest = |title: &Value| title["logs"][0]["backup"]["date"].as_str().unwrap_or_default().to_string();
    titles.sort_by_key(|title| std::cmp::Reverse(newest(title)));
    Ok(json!({ "titles": titles, "logs": others }))
}

/// The titles of the differences that have no name yet. A backup keeps only the names of logged titles.
pub fn unnamed(differences: &Value) -> Vec<Ref> {
    let titles = differences["titles"].as_array().into_iter().flatten().filter(|title| title["media"].is_null());
    titles.map(|title| (text(title, "type").into(), text(title, "mediaId").into())).collect()
}

pub fn add_names(differences: &mut Value, found: &[Value]) {
    for title in differences["titles"].as_array_mut().into_iter().flatten().filter(|title| title["media"].is_null()) {
        let same = |media: &&Value| media["contentId"] == title["mediaId"] && media_type(media) == text(title, "type");
        if let Some(media) = found.iter().find(same) {
            title["media"] = pick(media, &LIST_MEDIA);
        }
    }
}

/// The changes that bring items back.
pub struct Plan {
    pub changes: Vec<Change>,
    /// The logs of the app that a log of the backup replaces.
    pub before: Vec<Log>,
    /// All logs that come from the backup.
    pub back: Vec<Log>,
}

/// Plans what comes back. Nothing that the app has changes, except what `wanted` names itself.
pub fn plan(store: &Store, backup: &Store, wanted: &Wanted) -> Plan {
    let (routes, operations) = (Routes::read(store, backup), operations(store));
    let mut changes = Vec::new();
    let is_wanted_vn = |record: &Value| wanted.titles.contains(&("vn".to_string(), text(record, "mediaId").to_string()));

    let mut back_routes: HashSet<&str> = HashSet::new();
    for route in routes.missing.iter().filter(|route| is_wanted_vn(route)) {
        back_routes.insert(text(route, "_id"));
    }
    // The ID in the app of a route of the backup, when the app has it or gets it.
    let route_now = |id: &str| routes.now.get(id).copied().or_else(|| back_routes.get(id).copied()).map(String::from);
    for route in routes.missing.iter().filter(|route| is_wanted_vn(route)) {
        let mut route = (*route).clone();
        route["after"] = vn_routes::links_from_backup(store, &route, route_now);
        changes.push(Change::Put(Kind::VnRoute, text(&route, "_id").into(), route));
    }
    for id in &wanted.routes {
        let old = backup.document(Kind::VnRoute, id);
        let now = store.document(Kind::VnRoute, id);
        if let Some((old, now)) = old.zip(now).filter(|(old, now)| differs(now, old, &ROUTE)) {
            let mut route = now.clone();
            for field in ROUTE.iter().chain(&["normalizedName"]) {
                route[*field] = old[*field].clone();
            }
            route["after"] = vn_routes::links_from_backup(store, old, route_now);
            changes.push(Change::Put(Kind::VnRoute, id.clone(), route));
        }
    }
    for ending in routes.endings.iter().filter(|ending| is_wanted_vn(ending)) {
        let mut ending = (*ending).clone();
        ending["route"] = json!(ending["route"].as_str().and_then(route_now));
        changes.push(Change::Put(Kind::VnEnding, text(&ending, "_id").into(), ending));
    }
    // An ending and a log lost their link when the owner deleted the route.
    for old in backup.documents(Kind::VnEnding).filter(|old| old["route"].as_str().is_some_and(|id| back_routes.contains(id))) {
        let id = text(old, "_id");
        if let Some(now) = store.document(Kind::VnEnding, id).filter(|now| now["route"].is_null()) {
            let mut ending = now.clone();
            ending["route"] = old["route"].clone();
            changes.push(Change::Put(Kind::VnEnding, id.into(), ending));
        }
    }

    for record in nicknames(store, backup) {
        if let Some((kind, id)) = nicknames::title_of(record).filter(|title| wanted.titles.contains(title)) {
            changes.push(Change::Put(Kind::Nicknames, nicknames::key(&kind, &id), record.clone()));
        }
    }

    let mut back: Vec<Log> = Vec::new();
    for old in backup.logs().filter(|log| !is_doubled(&operations, log)) {
        let (now, adapted) = (store.log(&old.id), adapt(store, &routes, old));
        let is_new = now.is_none_or(|now| !is_same(now, &adapted, &routes));
        let of_title = now.is_none() && title_of(old).is_some_and(|title| wanted.titles.contains(&title));
        if is_new && (of_title || wanted.logs.contains(&old.id)) {
            let mut log = adapted;
            let route = old.vn_route.as_deref().and_then(route_now);
            // The route must still be one of the VN of the log.
            log.vn_route = route.filter(|route| back_routes.contains(route.as_str()) || vn_routes::belongs(store, route, &log));
            back.push(log);
        } else if let Some(now) = now.filter(|now| now.vn_route.is_none() && now.kind == "vn" && now.media_id == old.media_id) {
            if let Some(route) = old.vn_route.as_deref().filter(|route| back_routes.contains(route)) {
                changes.push(Change::PutLog(Box::new(Log { vn_route: Some(route.into()), ..now.clone() })));
            }
        }
    }

    let mut by_title: BTreeMap<Ref, Vec<Log>> = BTreeMap::new();
    for log in &back {
        if let Some(title) = title_of(log) {
            by_title.entry(title).or_default().push(log.clone());
        }
        if store.document(Kind::DeletedLog, &log.id).is_some() {
            changes.push(Change::Delete(Kind::DeletedLog, log.id.clone()));
        }
        changes.push(Change::PutLog(Box::new(log.clone())));
    }
    for ((kind, id), _) in by_title.iter().filter(|((kind, id), _)| store.title(id, kind).is_none()) {
        changes.extend(backup.title(id, kind).cloned().map(Change::PutMedia));
    }
    // A changed log can go from one title to another, or change the sum of its title.
    let before: Vec<Log> = back.iter().filter_map(|log| store.log(&log.id).cloned()).collect();
    let mut found: BTreeMap<String, Change> = BTreeMap::new();
    for change in status::after_change(store, &before, &back) {
        if let Change::Put(_, key, _) = &change {
            found.insert(key.clone(), change);
        }
    }
    found.extend(statuses(store, backup, wanted, &by_title));
    changes.extend(found.into_values());
    Plan { changes, before, back }
}

/// The new statuses of the titles that get something back. A status that the owner wants back stays
/// as it was, and the logs decide the others.
fn statuses(store: &Store, backup: &Store, wanted: &Wanted, by_title: &BTreeMap<Ref, Vec<Log>>) -> BTreeMap<String, Change> {
    let mut found: BTreeMap<String, Change> = BTreeMap::new();
    for ((kind, id), logs) in by_title {
        let (key, media) = (status::key(kind, id), store.title(id, kind).or_else(|| backup.title(id, kind)));
        let kept: Vec<&Value> = backup.document(Kind::MediaStatus, &key).into_iter().collect();
        found.extend(status::after_restore(store, logs, media, &kept).map(|change| (key, change)));
    }
    for (kind, id) in wanted.titles.union(&wanted.statuses) {
        let key = status::key(kind, id);
        let now = store.document(Kind::MediaStatus, &key);
        let replaces = wanted.statuses.contains(&(kind.clone(), id.clone()));
        let old = backup.document(Kind::MediaStatus, &key);
        if let Some(old) = old.filter(|old| now.is_none_or(|now| replaces && differs(now, old, &STATUS))) {
            found.insert(key.clone(), Change::Put(Kind::MediaStatus, key, old.clone()));
        }
    }
    // The sync can have given the owner another ID since the backup.
    for change in found.values_mut() {
        if let Change::Put(_, _, status) = change {
            status["user"] = json!(owner_id(store));
        }
    }
    found
}

pub fn nothing_found() -> ApiError {
    ApiError::new("backup.itemNotFound", 404, "The backup does not have this, or the app has it again")
}
