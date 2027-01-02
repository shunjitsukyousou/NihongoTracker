//! The entries of the library: the games and other programs of the owner, also the ones that this computer
//! does not have. An entry (`Kind::LibraryEntry`) syncs: its title or name, its log type, and its link. The
//! program that opens it (`Kind::Program`, `programs.rs`) stays on its computer, with its path and its saves.
use std::collections::{BTreeMap, HashSet};

use chrono::Utc;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use unicode_normalization::UnicodeNormalization;

use crate::disk;
use crate::error::{ApiError, Result};
use crate::foreground;
use crate::log::{date_text, new_id};
use crate::media;
use crate::page_links;
use crate::programs::{self, key, text, CUSTOM};
use crate::store::{Change, Kind, Store};

const MAX_LINK: usize = 8192;

fn now() -> Value {
    json!(date_text(&Utc::now()))
}

/// The ID of a custom entry comes from its first name. So two computers that add the same name before a sync
/// have one entry.
fn named_id(name: &str) -> String {
    let name: String = name.nfkc().collect::<String>().to_lowercase().split_whitespace().collect::<Vec<_>>().join(" ");
    let hash: String = Sha256::digest(name).iter().take(12).map(|byte| format!("{byte:02x}")).collect();
    format!("name-{hash}")
}

/// The key of the entry that a program opens. A custom program of an older version has another ID than its entry.
pub fn key_of(program: &Value) -> &str {
    program["entry"].as_str().or(program["_id"].as_str()).unwrap_or_default()
}

pub fn programs_of<'a>(store: &'a Store, entry: &'a str) -> impl Iterator<Item = &'a Value> {
    store.documents(Kind::Program).filter(move |program| key_of(program) == entry)
}

/// An entry that the owner did not delete.
pub fn active<'a>(store: &'a Store, key: &str) -> Option<&'a Value> {
    store.document(Kind::LibraryEntry, key).filter(|entry| entry["deletedAt"].is_null())
}

/// The ID for a new custom program. A name that only another computer has gives the entry of that computer.
pub fn id_for_name(store: &Store, name: &str) -> String {
    let id = named_id(name);
    let entry = key(CUSTOM, &id);
    let has_program = programs_of(store, &entry).next().is_some();
    // The owner can change the name of an entry, and its ID stays.
    let has_other_name = active(store, &entry).is_some_and(|entry| named_id(&name_of(entry)) != id);
    if has_program || has_other_name { new_id() } else { id }
}

/// The name of an entry or of a program.
fn name_of(item: &Value) -> String {
    text(&item["media"]["title"]["contentTitleNative"])
}

fn id_of(entry: &str) -> &str {
    entry.split_once(':').map_or(entry, |(_, id)| id)
}

/// Gives each program of an older version its entry, and turns meikipop on for it, as the owner decided. A
/// program with an entry stays as it is, so a later choice stays too.
pub fn convert(store: &Store) -> Vec<Change> {
    let programs = || store.documents(Kind::Program);
    let mut taken: HashSet<String> = programs().filter_map(|program| program["entry"].as_str()).map(String::from).collect();
    let mut changes = Vec::new();
    for program in programs().filter(|program| program["entry"].is_null() && program["_id"].is_string()) {
        let mut program = program.clone();
        let id = text(&program["_id"]);
        let named = (program["type"] == CUSTOM).then(|| key(CUSTOM, &named_id(&name_of(&program))));
        // Two programs of one computer with the same name stay two entries.
        let entry = named.filter(|named| !taken.contains(named)).unwrap_or_else(|| id.clone());
        taken.insert(entry.clone());
        program["entry"] = json!(entry);
        program["meikipop"] = json!(true);
        if let Some(fields) = program.as_object_mut() {
            fields.shift_remove("chibipop");
        }
        if store.document(Kind::LibraryEntry, &entry).is_none() {
            let body = json!({
                "_id": entry,
                "mediaId": id_of(&entry),
                "type": program["type"],
                "media": program["media"],
                "logType": program["logType"],
                "link": null,
                "createdAt": program["createdAt"],
            });
            changes.push(Change::Put(Kind::LibraryEntry, entry, body));
        }
        changes.push(Change::Put(Kind::Program, id, program));
    }
    changes
}

/// The entry after a change on this computer. `is_linked` tells that it has a new program here.
fn changed(old: Option<&Value>, entry: &str, media: &Value, log_type: &Value, is_linked: bool) -> Value {
    let kind = entry.split_once(':').map_or(CUSTOM, |(kind, _)| kind);
    let mut new = old.cloned().unwrap_or_else(|| json!({ "link": null, "createdAt": now() }));
    for (field, value) in [
        ("_id", json!(entry)),
        ("mediaId", json!(id_of(entry))),
        ("type", json!(kind)),
        ("media", media.clone()),
        ("logType", log_type.clone()),
    ] {
        new[field] = value;
    }
    if is_linked {
        // A deletion on another computer that came before this link must not win.
        new["linkedAt"] = now();
    }
    new
}

/// The entry of a program that the owner linked or changed.
pub fn after_link(store: &Store, program: &Value, is_new: bool) -> Change {
    let entry = key_of(program);
    let body = changed(active(store, entry), entry, &program["media"], &program["logType"], is_new);
    Change::Put(Kind::LibraryEntry, entry.to_string(), body)
}

/// A deleted entry stays as a record with its time. So the other computers know a decision of the owner from
/// an entry that an old backup does not have.
pub fn delete_entry(store: &Store, entry: &str) -> Option<Change> {
    let mut body = active(store, entry)?.clone();
    body["deletedAt"] = now();
    Some(Change::Put(Kind::LibraryEntry, entry.to_string(), body))
}

/// The same program for another title or name.
fn moved(program: &Value, entry: &Value) -> Value {
    let mut program = program.clone();
    for field in ["_id", "mediaId", "type", "media", "logType"] {
        program[field] = entry[field].clone();
    }
    program["entry"] = entry["_id"].clone();
    program
}

/// The changes of the programs on this computer after another computer changed or deleted an entry.
pub fn after_remote(store: &Store, entry: &str, body: &Value) -> Vec<Change> {
    let delete = |program: &Value| Change::Delete(Kind::Program, text(&program["_id"]));
    if !body["deletedAt"].is_null() {
        return programs_of(store, entry).map(delete).collect();
    }
    let mut own: Vec<&Value> = programs_of(store, entry).collect();
    let mut changes = Vec::new();
    // The owner gave the entry another title there, so the program of this computer goes with it.
    if let Some(from) = body["from"].as_str().filter(|_| own.is_empty() && active(store, entry).is_none()) {
        own.extend(programs_of(store, from).take(1));
        for program in own.drain(..) {
            changes.extend([delete(program), Change::Put(Kind::Program, entry.to_string(), moved(program, body))]);
        }
    }
    let copies = own.into_iter().map(|program| (program, with_copy(program, body))).filter(|(program, copy)| *program != copy);
    changes.extend(copies.map(|(program, copy)| Change::Put(Kind::Program, text(&program["_id"]), copy)));
    changes
}

fn not_found() -> ApiError {
    ApiError::new("library.notFound", 404, "This entry is not in the library")
}

fn is_magnet(link: &str) -> bool {
    link.get(..8).is_some_and(|start| start.eq_ignore_ascii_case("magnet:?"))
}

/// Reads a download link. Only a web page and a magnet can open, because another scheme can start any program.
fn read_link(link: &str) -> Result<Option<String>> {
    let link = link.trim();
    if link.is_empty() {
        return Ok(None);
    }
    let is_page = reqwest::Url::parse(link).is_ok_and(|url| matches!(url.scheme(), "http" | "https") && url.has_host());
    let is_clean = link.len() <= MAX_LINK && !link.chars().any(|c| c.is_control() || c.is_whitespace() || c == '"');
    if is_clean && (is_page || is_magnet(link)) {
        return Ok(Some(link.into()));
    }
    Err(ApiError::new("library.invalidLink", 400, "Enter a link that starts with https:// or magnet:"))
}

/// The title or the name that a request gives to an entry: its key, the copy of the title, and the log type.
fn read_target(store: &Store, old: Option<&Value>, body: &Value) -> Result<(String, Value, Value)> {
    let kind = body["type"].as_str().or(old.and_then(|old| old["type"].as_str())).unwrap_or_default();
    if let Some(old) = old.filter(|old| kind == CUSTOM && old["type"] == CUSTOM && body["name"].is_null()) {
        return Ok((text(&old["_id"]), old["media"].clone(), old["logType"].clone()));
    }
    if kind == CUSTOM {
        let (mut media, log_type) = programs::custom_snapshot("", body)?;
        let same = old.filter(|old| old["type"] == CUSTOM).map(|old| text(&old["mediaId"]));
        let id = same.unwrap_or_else(|| id_for_name(store, &text(&media["title"]["contentTitleNative"])));
        media["contentId"] = json!(id);
        return Ok((key(CUSTOM, &id), media, json!(log_type)));
    }
    let id = body["mediaId"].as_str().or(old.and_then(|old| old["mediaId"].as_str())).unwrap_or_default();
    if !media::TYPES.contains(&kind) || id.trim().is_empty() {
        return Err(ApiError::invalid("Invalid media"));
    }
    let entry = key(kind, id);
    let known = old.filter(|old| old["_id"] == entry.as_str() && !body["media"].is_object());
    let media = known.map_or_else(|| programs::media_snapshot(kind, id, body), |old| old["media"].clone());
    Ok((entry, media, Value::Null))
}

/// Saves an entry, with its program on this computer. Without `program`, the program stays as it is, and with
/// null it leaves this computer. A new title moves the entry and its program.
fn save(store: &mut Store, old: Option<&Value>, body: &Value) -> Result<Value> {
    let (entry, media, log_type) = read_target(store, old, body)?;
    let from = old.map(|old| text(&old["_id"])).filter(|from| *from != entry);
    if (old.is_none() || from.is_some()) && active(store, &entry).is_some() {
        return Err(ApiError::new("library.exists", 409, "This is in your library already"));
    }
    let own = old.and_then(|old| programs_of(store, old["_id"].as_str()?).next()).cloned();
    let mut new = changed(old, &entry, &media, &log_type, false);
    if let Some(link) = body.get("link") {
        new["link"] = json!(read_link(link.as_str().unwrap_or_default())?);
    }
    if let Some(from) = &from {
        new["from"] = json!(from);
    }
    let program = match body.get("program") {
        Some(Value::Null) => None,
        Some(fields) => {
            // An old custom program keeps its ID, because its saves have it.
            let place = own.as_ref().filter(|_| from.is_none()).map_or_else(|| entry.clone(), |own| text(&own["_id"]));
            Some(programs::build(&place, &entry, media, log_type, own.as_ref(), fields)?)
        }
        None => own.as_ref().map(|own| if from.is_some() { moved(own, &new) } else { with_copy(own, &new) }),
    };
    if program.is_some() && own.is_none() {
        new["linkedAt"] = now();
    }
    let mut changes = vec![Change::Put(Kind::LibraryEntry, entry.clone(), new.clone())];
    changes.extend(from.and_then(|from| delete_entry(store, &from)));
    let gone = own.as_ref().filter(|own| program.as_ref().is_none_or(|program| program["_id"] != own["_id"]));
    changes.extend(gone.map(|own| Change::Delete(Kind::Program, text(&own["_id"]))));
    changes.extend(program.map(|program| Change::Put(Kind::Program, text(&program["_id"]), program)));
    store.apply(changes)?;
    Ok(view(store, &new, &computers(store)))
}

fn with_copy(program: &Value, entry: &Value) -> Value {
    let mut program = program.clone();
    program["media"] = entry["media"].clone();
    program["logType"] = entry["logType"].clone();
    program
}

pub fn add(store: &mut Store, body: &Value) -> Result<Value> {
    save(store, None, body)
}

pub fn change(store: &mut Store, kind: &str, id: &str, body: &Value) -> Result<Value> {
    let old = active(store, &key(kind, id)).cloned().ok_or_else(not_found)?;
    save(store, Some(&old), body)
}

/// Deletes an entry on all computers, with the programs that open it. The files, the logs, and the play sessions stay.
pub fn delete(store: &mut Store, kind: &str, id: &str) -> Result<()> {
    let entry = key(kind, id);
    let mut changes = vec![delete_entry(store, &entry).ok_or_else(not_found)?];
    changes.extend(programs_of(store, &entry).map(|program| Change::Delete(Kind::Program, text(&program["_id"]))));
    store.apply(changes)
}

/// The names of the other computers with the entries that they have. A computer with a new installation has a new
/// record, so only the newest one of a name counts.
fn computers(store: &Store) -> Vec<(String, HashSet<&str>)> {
    let own = store.sync_info("device");
    let mut newest: BTreeMap<String, &Value> = BTreeMap::new();
    for computer in store.documents(Kind::LibraryComputer).filter(|computer| computer["_id"].as_str() != own.as_deref()) {
        let place = newest.entry(text(&computer["name"])).or_insert(computer);
        if computer["updatedAt"].as_str() > place["updatedAt"].as_str() {
            *place = computer;
        }
    }
    newest.into_iter().map(|(name, computer)| (name, entries_of(computer))).collect()
}

fn entries_of(computer: &Value) -> HashSet<&str> {
    computer["entries"].as_array().into_iter().flatten().filter_map(Value::as_str).collect()
}

fn view(store: &Store, entry: &Value, computers: &[(String, HashSet<&str>)]) -> Value {
    let id = entry["_id"].as_str().unwrap_or_default();
    let mut item = programs::with_language(store, entry.clone());
    item["program"] = json!(programs_of(store, id).next().cloned().map(|program| programs::with_language(store, program)));
    item["computers"] = computers.iter().filter(|(_, entries)| entries.contains(id)).map(|(name, _)| name.clone()).collect();
    item
}

/// All entries, the last launched ones first, and then the newest ones.
pub fn list(store: &Store) -> Vec<Value> {
    let computers = computers(store);
    let entries = store.documents(Kind::LibraryEntry).filter(|entry| entry["deletedAt"].is_null());
    let mut items: Vec<Value> = entries.map(|entry| view(store, entry, &computers)).collect();
    let place = |item: &Value| (text(&item["program"]["launchedAt"]), text(&item["createdAt"]));
    items.sort_by_cached_key(|item| std::cmp::Reverse(place(item)));
    items
}

pub fn read(store: &Store, kind: &str, id: &str) -> Option<Value> {
    Some(view(store, active(store, &key(kind, id))?, &computers(store)))
}

/// The name of this computer, as its system shows it.
pub fn computer_name() -> String {
    gethostname::gethostname().to_string_lossy().split('.').next().unwrap_or_default().to_string()
}

/// The record that tells the other computers which entries this computer has. It has no path. Gives nothing
/// when the record says the same already.
pub fn computer_change(store: &Store, device: &str, name: &str, mut entries: Vec<String>) -> Option<Change> {
    entries.sort();
    entries.dedup();
    let old = store.document(Kind::LibraryComputer, device);
    if old.is_none() && entries.is_empty() {
        return None;
    }
    if old.is_some_and(|old| old["name"] == name && old["entries"] == json!(entries)) {
        return None;
    }
    let record = json!({ "_id": device, "name": name, "entries": entries, "updatedAt": now() });
    Some(Change::Put(Kind::LibraryComputer, device.into(), record))
}

/// The entries whose program is on this computer. This reads the disk.
pub fn installed(items: &[disk::Item]) -> Vec<String> {
    let states = disk::states(items);
    items.iter().zip(states).filter(|(_, state)| *state != "missing").map(|(item, _)| item.entry.clone()).collect()
}

/// The address that a press on the link opens.
pub fn address(store: &Store, kind: &str, id: &str) -> Result<String> {
    let entry = active(store, &key(kind, id)).ok_or_else(not_found)?;
    // The link can come from another computer, so check it again.
    let link = read_link(entry["link"].as_str().unwrap_or_default())?;
    let link = link.ok_or_else(|| ApiError::new("library.noLink", 404, "This entry has no link"))?;
    // Without the mark, the browser extension sends the page of a source back to the app.
    Ok(page_links::to_site(&link).unwrap_or(link))
}

/// Opens a page in the browser, and a magnet in the torrent program of this computer.
pub fn open(address: &str) -> Result<()> {
    foreground::open_address(address).map_err(|error| match error {
        foreground::OpenError::NoProgram if is_magnet(address) => {
            ApiError::new("library.noTorrentProgram", 409, "No program on this computer opens magnets. Install a torrent program first.")
        }
        foreground::OpenError::NoProgram => ApiError::new("library.linkFailed", 500, "The link did not open"),
        foreground::OpenError::Failed(error) => {
            ApiError::new("library.linkFailed", 500, format!("The link did not open: {error}"))
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const GAME: &str = if cfg!(windows) { "C:\\games\\air\\air.exe" } else { "/games/air/air.exe" };

    fn add_one(store: &mut Store, body: Value) -> Value {
        add(store, &body).unwrap()
    }

    fn names(items: &[Value]) -> Vec<String> {
        items.iter().map(name_of).collect()
    }

    #[test]
    fn an_entry_needs_no_program() {
        let mut store = Store::in_memory().unwrap();
        let media = json!({ "title": { "contentTitleNative": "AIR" } });
        let body = json!({ "type": "vn", "mediaId": "v36", "media": media, "link": " https://example.com/air?file=1 " });
        let entry = add_one(&mut store, body.clone());
        assert_eq!(entry["program"], json!(null));
        assert_eq!(entry["link"], "https://example.com/air?file=1");
        assert_eq!(add(&mut store, &body).unwrap_err().code, "library.exists");

        let linked = change(&mut store, "vn", "v36", &json!({ "program": { "path": GAME } })).unwrap();
        assert_eq!(linked["program"]["path"], GAME);
        assert_eq!(linked["program"]["meikipop"], true, "meikipop is on for a new program");
        assert_eq!(linked["link"], entry["link"], "a request without the link keeps it");
        let away = change(&mut store, "vn", "v36", &json!({ "program": null })).unwrap();
        assert_eq!(away["program"], json!(null));
        assert_eq!(names(&list(&store)), ["AIR"], "the entry stays without the program");
    }

    #[test]
    fn only_pages_and_magnets_are_links() {
        let magnet = "magnet:?xt=urn:btih:c12fe1c06bba254a9dc9f519b335aa7c1367a88a&dn=a";
        for link in ["https://example.com/a", "http://example.com", magnet, "MAGNET:?xt=urn:btih:1"] {
            assert_eq!(read_link(link).unwrap().as_deref(), Some(link));
        }
        assert_eq!(read_link("  ").unwrap(), None);
        for link in ["file:///c:/a.exe", "steam://rungameid/1", "javascript:alert(1)", "C:\\a.exe", "https://", "magnet:", "https://a.b/c d", "https://a.b/\"c"] {
            assert_eq!(read_link(link).unwrap_err().code, "library.invalidLink", "{link}");
        }
    }

    #[test]
    fn checks_a_saved_link_before_it_opens() {
        let mut store = Store::in_memory().unwrap();
        add_one(&mut store, json!({ "type": "vn", "mediaId": "v1" }));
        assert_eq!(address(&store, "vn", "v1").unwrap_err().code, "library.noLink");
        let mut entry = active(&store, "vn:v1").unwrap().clone();
        entry["link"] = json!("file:///c:/a.exe");
        store.apply(vec![Change::Put(Kind::LibraryEntry, "vn:v1".into(), entry)]).unwrap();
        assert_eq!(address(&store, "vn", "v1").unwrap_err().code, "library.invalidLink");
    }

    #[test]
    fn a_new_title_moves_the_entry_and_its_program() {
        let mut store = Store::in_memory().unwrap();
        let custom = add_one(&mut store, json!({ "type": CUSTOM, "name": "Air", "logType": "vn", "link": "https://a.b/", "program": { "path": GAME } }));
        let id = text(&custom["mediaId"]);
        let moved = change(&mut store, CUSTOM, &id, &json!({ "type": "vn", "mediaId": "v36", "media": { "title": { "contentTitleNative": "AIR" } } })).unwrap();
        assert_eq!((moved["_id"].as_str(), moved["link"].as_str()), (Some("vn:v36"), Some("https://a.b/")));
        assert_eq!(moved["program"]["path"], GAME);
        assert_eq!(moved["program"]["_id"], "vn:v36");
        assert_eq!(list(&store).len(), 1);
        assert_eq!(store.documents(Kind::Program).count(), 1);
    }

    #[test]
    fn a_new_name_changes_the_program_too() {
        let mut store = Store::in_memory().unwrap();
        let custom = add_one(&mut store, json!({ "type": CUSTOM, "name": "Air", "logType": "vn", "program": { "path": GAME } }));
        let id = text(&custom["mediaId"]);
        let new = change(&mut store, CUSTOM, &id, &json!({ "type": CUSTOM, "name": "Kanon", "logType": "game" })).unwrap();
        assert_eq!(new["_id"], custom["_id"]);
        assert_eq!(name_of(&new["program"]), "Kanon");
        assert_eq!(new["program"]["logType"], "game");
        let other = add_one(&mut store, json!({ "type": CUSTOM, "name": "air", "logType": "vn" }));
        assert_ne!(other["_id"], custom["_id"], "the entry with the old name is another one");
    }

    #[test]
    fn a_program_of_an_older_version_gets_an_entry_and_meikipop_once() {
        let mut store = Store::in_memory().unwrap();
        let old = |id: &str, kind: &str, name: &str| {
            let media = json!({ "title": { "contentTitleNative": name } });
            let body = json!({ "_id": id, "type": kind, "path": GAME, "media": media, "logType": "vn", "meikipop": false, "chibipop": true });
            Change::Put(Kind::Program, id.into(), body)
        };
        store.apply(vec![old("vn:v1", "vn", "A"), old("custom:1", CUSTOM, "B"), old("custom:2", CUSTOM, "ｂ")]).unwrap();
        let changes = convert(&store);
        store.apply(changes).unwrap();
        let entries: HashSet<String> = store.documents(Kind::Program).map(|program| key_of(program).to_string()).collect();
        assert_eq!(entries, HashSet::from(["vn:v1".into(), key(CUSTOM, &named_id("B")), "custom:2".into()]));
        assert!(store.documents(Kind::Program).all(|program| program["meikipop"] == true && program["chibipop"].is_null()));
        assert_eq!(list(&store).len(), 3);

        programs::set_meikipop(&mut store, "vn", "v1", false).unwrap();
        assert!(convert(&store).is_empty(), "the choice after the update stays");
        let again = change(&mut store, "vn", "v1", &json!({ "program": { "path": GAME } })).unwrap();
        assert_eq!(again["program"]["meikipop"], false, "a request without the field keeps the choice");
    }

    #[test]
    fn a_custom_program_of_an_older_version_keeps_its_id() {
        let mut store = Store::in_memory().unwrap();
        let media = json!({ "title": { "contentTitleNative": "B" } });
        let body = json!({ "_id": "custom:1", "mediaId": "1", "type": CUSTOM, "path": GAME, "media": media, "logType": "vn" });
        store.apply(vec![Change::Put(Kind::Program, "custom:1".into(), body)]).unwrap();
        let changes = convert(&store);
        store.apply(changes).unwrap();
        let id = named_id("B");
        let changed = change(&mut store, CUSTOM, &id, &json!({ "program": { "path": GAME, "arguments": "-w" } })).unwrap();
        assert_eq!(changed["program"]["_id"], "custom:1", "its saves and its sessions have this ID");
        assert_eq!(changed["program"]["mediaId"], "1");
        assert_eq!(changed["program"]["arguments"], "-w");
        delete(&mut store, CUSTOM, &id).unwrap();
        assert_eq!(store.documents(Kind::Program).count(), 0);
        assert!(list(&store).is_empty());
    }

    #[test]
    fn names_the_other_computers_with_an_entry() {
        let mut store = Store::in_memory().unwrap();
        add_one(&mut store, json!({ "type": "vn", "mediaId": "v1" }));
        store.set_sync_info(&[("device", Some("own"))]).unwrap();
        let record = |id: &str, name: &str, entries: Value, day: &str| {
            let body = json!({ "_id": id, "name": name, "entries": entries, "updatedAt": day });
            Change::Put(Kind::LibraryComputer, id.into(), body)
        };
        store
            .apply(vec![
                record("own", "Desktop", json!(["vn:v1"]), "2027-01-01"),
                record("a", "Laptop", json!([]), "2027-01-01"),
                record("b", "Laptop", json!(["vn:v1"]), "2027-01-02"),
                record("c", "Old", json!(["vn:v2"]), "2027-01-02"),
            ])
            .unwrap();
        assert_eq!(list(&store)[0]["computers"], json!(["Laptop"]));
        assert!(computer_change(&store, "own", "Desktop", vec!["vn:v1".into()]).is_none(), "the same answer makes no change");
        assert!(computer_change(&store, "own", "Desktop", Vec::new()).is_some());
        assert!(computer_change(&store, "new", "Tablet", Vec::new()).is_none(), "a computer without programs needs no record");
    }
}
