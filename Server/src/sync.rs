//! Sync between computers through a private GitHub repository.
//!
//! Each computer writes its changes to files of its own folder (`nihongotracker/devices/<device>/`)
//! and never changes a file after it writes it. So two computers never change the same file, and
//! git has no conflicts. Each computer reads the new files of the other computers and applies them
//! with `Store::apply_remote`, where the newest change of each record wins.
//!
//! The STEM data has a store and files of its own (`stem/devices/<device>/`). One sync sends and
//! reads both, and versions without STEM do not read the STEM files.
use std::collections::{HashMap, HashSet};
use std::future::Future;
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use base64::Engine;
use chrono::{DateTime, TimeDelta, Utc};
use reqwest::{Method, StatusCode};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::library_entries;
use crate::log::{date_text, new_id, parse_date};
use crate::note_copies::{self, Replaced};
use crate::notifications::{self, New};
use crate::stem::Stem;
use crate::store::{Store, LAST_SENT};
use crate::uploads;

const ROOT: &str = "nihongotracker";
/// The file with the owner ID. All computers use the same owner ID, because records contain it.
const OWNER_FILE: &str = "nihongotracker/owner.json";
const NOT_FOUND: &str = "GitHub has no repository with this name, or the token cannot read it";
/// The time that a sync can fail before the owner gets a notification, for example without internet.
const PATIENCE: TimeDelta = TimeDelta::days(1);
/// The keys in `sync_info` of the first failure since the last good sync, and of its notification.
const FAILING_SINCE: &str = "failingSince";
const FAILURE_SHOWN: &str = "failureShown";
const FAILURE: &str = "sync_failure";
/// The most entries in one file.
const CHUNK: usize = 2000;

fn uploads_folder() -> String {
    format!("{ROOT}/uploads/")
}

pub fn failed(message: impl Into<String>) -> ApiError {
    let message = message.into();
    ApiError::new("sync.failed", 502, message.clone()).params(json!({ "message": message }))
}

/// A place that keeps files: a GitHub repository, or a map in the tests.
pub trait Remote {
    /// An ID of the current version of all files, or `None` when the remote has no files.
    fn head(&self) -> impl Future<Output = Result<Option<String>>> + Send;
    /// The paths of all files, with an ID of the content of each one.
    fn files(&self, head: &str) -> impl Future<Output = Result<HashMap<String, String>>> + Send;
    fn read(&self, id: &str) -> impl Future<Output = Result<Vec<u8>>> + Send;
    /// Writes a new file. A file that exists already stays as it is. Tells if the file now has these bytes.
    fn write(&self, path: &str, bytes: Vec<u8>) -> impl Future<Output = Result<bool>> + Send;
}

pub struct GitHub {
    client: reqwest::Client,
    base: String,
    repository: String,
    token: String,
    branch: String,
}

impl GitHub {
    pub fn new(repository: &str, token: &str, branch: &str) -> Self {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(60))
            .user_agent("NihongoTracker")
            .build()
            .unwrap_or_default();
        let base = crate::server::setting("GITHUB_API_URL").unwrap_or_else(|| "https://api.github.com".into());
        Self { client, base, repository: repository.into(), token: token.into(), branch: branch.into() }
    }

    fn request(&self, method: Method, path: &str) -> reqwest::RequestBuilder {
        let separator = if path.is_empty() { "" } else { "/" };
        self.client
            .request(method, format!("{}/repos/{}{separator}{path}", self.base, self.repository))
            .bearer_auth(&self.token)
            .header("Accept", "application/vnd.github+json")
            .header("X-GitHub-Api-Version", "2022-11-28")
    }

    async fn send(&self, request: reqwest::RequestBuilder) -> Result<(StatusCode, Value)> {
        let response = request.send().await.map_err(|error| failed(format!("GitHub did not answer: {error}")))?;
        let status = response.status();
        let bytes = response.bytes().await.map_err(|error| failed(format!("The answer of GitHub stopped: {error}")))?;
        let body = match serde_json::from_slice(&bytes) {
            Ok(body) => body,
            // Without this error, a damaged answer looks like an empty file or an empty repository.
            Err(_) if status.is_success() => return Err(failed("GitHub sent an answer that is not valid")),
            Err(_) => Value::Null,
        };
        if status == StatusCode::UNAUTHORIZED {
            return Err(ApiError::new("sync.badToken", 400, "GitHub refused the token"));
        }
        if status == StatusCode::FORBIDDEN || status == StatusCode::TOO_MANY_REQUESTS {
            let message = body["message"].as_str().unwrap_or("GitHub refused the request");
            return Err(failed(format!("GitHub: {message}")));
        }
        Ok((status, body))
    }

    /// Checks the repository and the token, and gives the default branch.
    pub async fn check(&self) -> Result<String> {
        let (status, body) = self.send(self.request(Method::GET, "")).await?;
        if status == StatusCode::NOT_FOUND {
            return Err(ApiError::new("sync.repositoryNotFound", 400, NOT_FOUND));
        }
        if !status.is_success() {
            return Err(failed(format!("GitHub answered {status}")));
        }
        if body["private"] != true {
            let message = "Use a private repository, because the data of the app is personal";
            return Err(ApiError::new("sync.publicRepository", 400, message));
        }
        if body["permissions"]["push"] == false {
            let message = "The token cannot write to this repository. Give it the Contents permission with read and write access";
            return Err(ApiError::new("sync.noWriteAccess", 400, message));
        }
        Ok(body["default_branch"].as_str().unwrap_or("main").to_string())
    }
}

impl GitHub {
    /// The ID of the content of a file that exists now.
    async fn file_id(&self, path: &str) -> Result<Option<String>> {
        let request = self.request(Method::GET, &format!("contents/{path}")).query(&[("ref", &self.branch)]);
        let (status, body) = self.send(request).await?;
        match status {
            StatusCode::NOT_FOUND => Ok(None),
            status if status.is_success() => Ok(body["sha"].as_str().map(String::from)),
            status => Err(failed(format!("GitHub answered {status} for {path}"))),
        }
    }
}

impl Remote for GitHub {
    async fn head(&self) -> Result<Option<String>> {
        let (status, body) = self.send(self.request(Method::GET, &format!("git/ref/heads/{}", self.branch))).await?;
        // An empty repository answers 409, and a missing branch answers 404.
        if status == StatusCode::NOT_FOUND || status == StatusCode::CONFLICT {
            return Ok(None);
        }
        if !status.is_success() {
            return Err(failed(format!("GitHub answered {status} for the branch")));
        }
        let head = body["object"]["sha"].as_str().ok_or_else(|| failed("GitHub sent a branch without a version"))?;
        Ok(Some(head.into()))
    }

    async fn files(&self, head: &str) -> Result<HashMap<String, String>> {
        let (status, body) = self.send(self.request(Method::GET, &format!("git/trees/{head}?recursive=1"))).await?;
        if !status.is_success() {
            return Err(failed(format!("GitHub answered {status} for the file list")));
        }
        if body["truncated"] == true {
            return Err(failed("The repository has too many files. Use a new repository for the sync."));
        }
        let items = body["tree"].as_array().ok_or_else(|| failed("GitHub sent no file list"))?;
        Ok(items
            .iter()
            .filter(|item| item["type"] == "blob")
            .filter_map(|item| Some((item["path"].as_str()?.to_string(), item["sha"].as_str()?.to_string())))
            .collect())
    }

    async fn read(&self, id: &str) -> Result<Vec<u8>> {
        let (status, body) = self.send(self.request(Method::GET, &format!("git/blobs/{id}"))).await?;
        if !status.is_success() {
            return Err(failed(format!("GitHub answered {status} for a file")));
        }
        let content = body["content"].as_str().ok_or_else(|| failed("GitHub sent a file without content"))?;
        let text: String = content.chars().filter(|char| !char.is_whitespace()).collect();
        base64::engine::general_purpose::STANDARD.decode(text).map_err(|_| failed("GitHub sent a file that is not base64"))
    }

    async fn write(&self, path: &str, bytes: Vec<u8>) -> Result<bool> {
        let content = base64::engine::general_purpose::STANDARD.encode(&bytes);
        let mut body = json!({ "message": format!("Sync {path}"), "content": content, "branch": self.branch });
        let mut tries = 0;
        loop {
            let request = self.request(Method::PUT, &format!("contents/{path}")).json(&body);
            let (status, answer) = self.send(request).await?;
            if status.is_success() {
                return Ok(true);
            }
            // 422 usually means that the file exists. GitHub also sends it when it refuses a write, and then the
            // entries must stay on this computer.
            if status == StatusCode::UNPROCESSABLE_ENTITY {
                if let Some(id) = self.file_id(path).await? {
                    return Ok(self.read(&id).await? == bytes);
                }
            }
            // An empty repository has no branch yet. Without a branch, GitHub makes the default one.
            if status == StatusCode::NOT_FOUND && body.get("branch").is_some() {
                body.as_object_mut().expect("the body is an object").remove("branch");
                continue;
            }
            // Another computer changed the branch at the same time.
            if status == StatusCode::CONFLICT && tries < 3 {
                tries += 1;
                tokio::time::sleep(Duration::from_secs(tries)).await;
                continue;
            }
            if status == StatusCode::NOT_FOUND {
                return Err(ApiError::new("sync.repositoryNotFound", 400, NOT_FOUND));
            }
            let message = answer["message"].as_str().unwrap_or_default();
            return Err(failed(format!("GitHub answered {status} for {path}: {message}")));
        }
    }
}

/// What one sync did.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Report {
    pub received: usize,
    pub sent: usize,
}

fn lock<S>(store: &Mutex<S>) -> MutexGuard<'_, S> {
    store.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// A store that the sync can read and change. Each store has a folder of its own in the remote.
pub(crate) trait Records: Send {
    /// The folder with one folder for each device.
    const FOLDER: &'static str;
    /// The paths of the files that this computer applied before.
    fn applied(&self) -> Result<HashSet<String>>;
    /// Applies the entries of a file of another computer, and remembers the file.
    fn apply_file(&mut self, path: &str, entries: &[Value]) -> Result<usize>;
    fn pending(&self, limit: usize) -> Result<Vec<(i64, String)>>;
    /// Forgets the entries up to `seq`, because the file at `path` of the remote has them.
    fn sent(&mut self, seq: i64, path: &str) -> Result<()>;
    /// The path of the last file that this computer sent.
    fn last_sent(&self) -> Option<String>;
    /// Gives this computer a new device ID and a new folder in the remote. It sends all its records again with
    /// their old stamps, and reads all files, because another computer also used the old folder.
    fn take_new_device(&mut self) -> Result<String>;
}

/// The path of the next file of this computer, and its entries.
type NextFile = (String, Vec<(i64, String)>);

fn next_file<S: Records>(store: &S, device: &str) -> Result<Option<NextFile>> {
    let entries = store.pending(CHUNK)?;
    let (Some((first, _)), Some((last, _))) = (entries.first(), entries.last()) else { return Ok(None) };
    Ok(Some((format!("{}{device}/{first:012}-{last:012}.jsonl", S::FOLDER), entries)))
}

/// Tells that another computer writes to the folder of this one. This happens after the owner copies the data
/// folder to another computer, because the copy has the same device ID. Each of them skips the files of its own
/// folder, so they would never get the changes of each other.
pub(crate) fn is_shared_device<S: Records>(store: &S, files: &HashMap<String, String>, device: &str) -> Result<bool> {
    let own = format!("{}{device}/", S::FOLDER);
    let range = |path: &str| -> Option<(i64, i64)> {
        let (first, last) = path.strip_prefix(&own)?.strip_suffix(".jsonl")?.split_once('-')?;
        Some((first.parse().ok()?, last.parse().ok()?))
    };
    let Some((_, sent)) = store.last_sent().as_deref().and_then(range) else { return Ok(false) };
    // The app can close between the write of a file and the note about it. Then the same file goes again.
    let next = next_file(store, device)?.map(|(path, _)| path);
    let mut ranges: Vec<(i64, i64)> = files.keys().filter(|path| Some(*path) != next.as_ref()).filter_map(|path| range(path)).collect();
    ranges.sort_unstable();
    let overlap = ranges.windows(2).any(|pair| pair[1].0 <= pair[0].1);
    Ok(overlap || ranges.last().is_some_and(|(_, last)| *last > sent))
}

/// Tells that the remote lost the files that it had, for example because the owner deleted the
/// repository and made it again. Files never go away otherwise.
pub(crate) fn is_new_remote<S: Records>(store: &S, files: &HashMap<String, String>, device: &str) -> Result<bool> {
    let mut known = store.applied()?;
    known.extend(store.last_sent());
    if known.is_empty() {
        // Older versions did not keep the path of the last file. A computer with a finished sync has a
        // folder in the remote.
        let own = format!("{}{device}/", S::FOLDER);
        return Ok(store.pending(1)?.is_empty() && !files.keys().any(|path| path.starts_with(&own)));
    }
    Ok(!known.iter().any(|path| files.contains_key(path)))
}

impl Records for Store {
    const FOLDER: &'static str = "nihongotracker/devices/";

    fn applied(&self) -> Result<HashSet<String>> {
        let keys = self.sync_info_keys("applied:")?;
        Ok(keys.iter().filter_map(|key| key.strip_prefix("applied:")).map(String::from).collect())
    }

    fn apply_file(&mut self, path: &str, entries: &[Value]) -> Result<usize> {
        Store::apply_file(self, path, entries)
    }

    fn pending(&self, limit: usize) -> Result<Vec<(i64, String)>> {
        self.sync_pending(limit)
    }

    fn sent(&mut self, seq: i64, path: &str) -> Result<()> {
        self.sync_sent(seq, path)
    }

    fn last_sent(&self) -> Option<String> {
        self.sync_info(LAST_SENT)
    }

    fn take_new_device(&mut self) -> Result<String> {
        let device = new_id();
        self.start_journal(&device)?;
        self.set_sync_info(&[(LAST_SENT, None)])?;
        self.resend_all()?;
        Ok(device)
    }
}

/// Sends the changes of this computer and applies the changes of the others, for languages and STEM.
pub async fn run<R: Remote>(store: &Arc<Mutex<Store>>, stem: &Stem, uploads: &Path, remote: &R) -> Result<Report> {
    let before = note_copies::ids(&lock(store));
    let result = run_both(store, stem, uploads, remote).await;
    // A sync that stops can have replaced a text before.
    note_copies::tell(&mut lock(store), stem, &before, Utc::now())?;
    result
}

async fn run_both<R: Remote>(store: &Arc<Mutex<Store>>, stem: &Stem, uploads: &Path, remote: &R) -> Result<Report> {
    let files = list(remote).await?;
    let languages = run_languages(store, uploads, remote, &files, &library_entries::computer_name()).await?;
    let result = stem.sync(uploads, remote, &files).await;
    let replaced: Vec<Replaced> = stem.take_replaced().into_iter().map(Replaced::of_topic).collect();
    lock(store).keep_replaced(replaced)?;
    let stem = result?;
    // A deck can have hundreds of images, and GitHub can refuse so many files at once. They go after all
    // records, so they never hold back a log. The next sync sends the ones that are left.
    let images = crate::quiz_files::images(&lock(store));
    sync_pictures(uploads, remote, &files, images.into_iter().collect()).await?;
    lock(store).set_sync_info(&[("lastSyncAt", Some(&date_text(&Utc::now()))), ("lastError", None)])?;
    Ok(Report { received: languages.received + stem.received, sent: languages.sent + stem.sent })
}

async fn list<R: Remote>(remote: &R) -> Result<HashMap<String, String>> {
    match remote.head().await? {
        Some(head) => remote.files(&head).await,
        None => Ok(HashMap::new()),
    }
}

async fn run_languages<R: Remote>(
    store: &Arc<Mutex<Store>>,
    uploads: &Path,
    remote: &R,
    files: &HashMap<String, String>,
    computer: &str,
) -> Result<Report> {
    let mut device = {
        let mut store = lock(store);
        match store.sync_info("device") {
            Some(device) => device,
            None => {
                let device = new_id();
                store.set_sync_info(&[("device", Some(&device))])?;
                device
            }
        }
    };
    let is_new = {
        let mut store = lock(store);
        let is_new = store.sync_info("seeded").is_some() && is_new_remote(&*store, files, &device)?;
        if is_new {
            store.set_sync_info(&[("owner", None)])?;
        }
        is_new
    };
    join_owner(store, remote, files).await?;
    if is_new {
        lock(store).resend_all()?;
    } else {
        let mut store = lock(store);
        if is_shared_device(&*store, files, &device)? {
            device = store.take_new_device()?;
        }
    }
    {
        let mut store = lock(store);
        if store.sync_info("seeded").is_none() {
            store.clear_sync_pending()?;
            if !store.is_journaling() {
                store.start_journal(&device)?;
            }
            // A computer that joins a remote with data takes the profile and the settings of the remote.
            if store.sync_info("joined").is_some() {
                store.journal_joined()?;
            } else {
                store.journal_all(true)?;
            }
            store.set_sync_info(&[("seeded", Some("yes"))])?;
        }
    }
    let received = receive(store, remote, files, &device).await?;
    lock(store).end_join()?;
    if received > 0 {
        // This comes after all files, because a later one can have a status that the owner chose.
        let mut store = lock(store);
        let completed = crate::status::after_sync(&store);
        if !completed.is_empty() {
            store.apply(completed)?;
        }
    }
    let items = crate::disk::items(&lock(store));
    let entries = tokio::task::spawn_blocking(move || library_entries::installed(&items)).await.unwrap_or_default();
    {
        let mut store = lock(store);
        let change = library_entries::computer_change(&store, &device, computer, entries);
        if let Some(change) = change {
            store.apply(vec![change])?;
        }
    }
    let pictures = pictures_of(&lock(store));
    sync_pictures(uploads, remote, files, pictures).await?;
    let sent = send(store, remote, &device).await?;
    Ok(Report { received, sent })
}

/// The first computer writes its owner ID. The others take it, before they send any record.
async fn join_owner<R: Remote>(store: &Arc<Mutex<Store>>, remote: &R, files: &HashMap<String, String>) -> Result<()> {
    if lock(store).sync_info("owner").is_some() {
        return Ok(());
    }
    let joined = files.contains_key(OWNER_FILE);
    let owner = match files.get(OWNER_FILE) {
        Some(id) => {
            let bytes = remote.read(id).await?;
            let file: Value = serde_json::from_slice(&bytes).map_err(|_| failed("The owner file of the remote is not valid"))?;
            let owner = file["ownerId"].as_str().filter(|id| crate::log::is_id(id));
            owner.ok_or_else(|| failed("The owner file of the remote is not valid"))?.to_string()
        }
        None => {
            let owner = crate::user::owner_id(&lock(store));
            if !remote.write(OWNER_FILE, json!({ "ownerId": owner }).to_string().into_bytes()).await? {
                return Err(failed("Another computer connected at the same time. Sync again."));
            }
            owner
        }
    };
    let mut store = lock(store);
    let local = crate::user::owner_id(&store);
    store.rename_owner(&local, &owner)?;
    store.set_sync_info(&[("owner", Some(&owner)), ("joined", joined.then_some("yes"))])
}

/// Applies the files of the other computers that this computer did not apply yet.
pub(crate) async fn receive<S: Records, R: Remote>(
    store: &Mutex<S>,
    remote: &R,
    files: &HashMap<String, String>,
    device: &str,
) -> Result<usize> {
    let applied = lock(store).applied()?;
    let own = format!("{}{device}/", S::FOLDER);
    let mut paths: Vec<&String> = files
        .keys()
        .filter(|path| path.starts_with(S::FOLDER) && path.ends_with(".jsonl") && !path.starts_with(&own))
        .filter(|path| !applied.contains(*path))
        .collect();
    paths.sort();
    let mut received = 0;
    for path in paths {
        let bytes = remote.read(&files[path]).await?;
        let entries: Vec<Value> = String::from_utf8_lossy(&bytes)
            .lines()
            .filter(|line| !line.trim().is_empty())
            // A null counts as a record that this version cannot read, so the file is read again later.
            .map(|line| serde_json::from_str(line).unwrap_or(Value::Null))
            .collect();
        received += lock(store).apply_file(path, &entries)?;
    }
    Ok(received)
}

/// Sends the entries that wait, in files of at most `CHUNK` entries.
pub(crate) async fn send<S: Records, R: Remote>(store: &Mutex<S>, remote: &R, device: &str) -> Result<usize> {
    let mut sent = 0;
    let mut device = device.to_string();
    loop {
        let Some((path, entries)) = next_file(&*lock(store), &device)? else { break };
        let text: Vec<&str> = entries.iter().map(|(_, entry)| entry.as_str()).collect();
        if !remote.write(&path, (text.join("\n") + "\n").into_bytes()).await? {
            // The copy of this data folder on another computer sent other changes with the same name.
            device = lock(store).take_new_device()?;
            continue;
        }
        lock(store).sent(entries.last().map_or(0, |(last, _)| *last), &path)?;
        sent += entries.len();
    }
    Ok(sent)
}

/// The pictures that the records of the languages name.
fn pictures_of(store: &Store) -> Vec<String> {
    let owner = crate::user::owner(store);
    let profile = ["avatar", "banner"].iter().filter_map(|field| owner[field].as_str().map(String::from));
    profile.chain(crate::covers::pictures(store)).collect()
}

/// Copies the pictures that the records name, in the direction where one is missing. Upload names are
/// unique, so a file never changes. Call it after the records arrive and before they go, so another
/// computer never gets a record before its picture. A deleted picture stays in the remote, as all files.
pub(crate) async fn sync_pictures<R: Remote>(
    folder: &Path,
    remote: &R,
    files: &HashMap<String, String>,
    urls: Vec<String>,
) -> Result<()> {
    for url in urls {
        let (Some(key), Some(path)) = (url.strip_prefix(&format!("{}/", uploads::URL)), uploads::path_of(folder, &url)) else {
            continue;
        };
        let remote_path = format!("{}{key}", uploads_folder());
        match (path.exists(), files.get(&remote_path)) {
            (true, None) => {
                let bytes = std::fs::read(&path).map_err(|error| failed(format!("Cannot read {}: {error}", path.display())))?;
                remote.write(&remote_path, bytes).await?;
            }
            (false, Some(id)) => {
                let bytes = remote.read(id).await?;
                uploads::write(&path, &bytes).map_err(|error| failed(format!("Cannot write {}: {error}", path.display())))?;
            }
            _ => {}
        }
    }
    Ok(())
}

/// Remembers that a sync failed. A notification comes at once when only the owner can solve the
/// problem, such as a token that ended. Other problems can pass, so they first get `PATIENCE`.
pub fn note_failure(store: &mut Store, error: &ApiError, now: DateTime<Utc>) -> Result<()> {
    let since = store.sync_info(FAILING_SINCE).and_then(|since| parse_date(&since)).unwrap_or(now);
    store.set_sync_info(&[("lastError", Some(&error.message)), (FAILING_SINCE, Some(&date_text(&since)))])?;
    let is_due = error.status < 500 || now - since >= PATIENCE;
    if !is_due || store.sync_info(FAILURE_SHOWN).is_some() {
        return Ok(());
    }
    let new = New {
        kind: "system",
        title: "The sync between computers stopped".into(),
        title_key: None,
        body: Some(error.message.clone()),
        body_key: None,
        link: Some("/settings?tab=advanced".into()),
        entity_type: Some(FAILURE),
        entity_id: None,
        meta: serde_json::Map::new(),
        expire_at: None,
    };
    store.apply(vec![notifications::create(new, now)])?;
    store.set_sync_info(&[(FAILURE_SHOWN, Some("yes"))])
}

/// Removes the notification of a failure, because the sync works again or is off.
pub fn forget_failure(store: &mut Store) -> Result<()> {
    if store.sync_info(FAILING_SINCE).is_none() {
        return Ok(());
    }
    notifications::delete_of(store, FAILURE)?;
    store.set_sync_info(&[(FAILING_SINCE, None), (FAILURE_SHOWN, None)])
}

/// Accepts `owner/name`, a GitHub address, or a clone address.
pub fn parse_repository(text: &str) -> Option<String> {
    let text = text.trim().trim_end_matches('/');
    let text = text.strip_suffix(".git").unwrap_or(text);
    let text = ["https://github.com/", "http://github.com/", "github.com/", "git@github.com:"]
        .iter()
        .find_map(|prefix| text.strip_prefix(prefix))
        .unwrap_or(text);
    let (owner, name) = text.split_once('/')?;
    let valid = |part: &str| {
        !part.is_empty() && part != "." && part != ".." && part.chars().all(|char| char.is_ascii_alphanumeric() || "-_.".contains(char))
    };
    (valid(owner) && valid(name)).then(|| format!("{owner}/{name}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::log::Log;
    use crate::store::{Change, Kind};
    use crate::user::{ensure_owner, owner_id};
    use std::sync::Mutex as StdMutex;

    /// A remote in memory.
    #[derive(Default)]
    struct Memory {
        files: StdMutex<HashMap<String, Vec<u8>>>,
        /// The paths in the order of their arrival.
        order: StdMutex<Vec<String>>,
    }

    impl Remote for Memory {
        async fn head(&self) -> Result<Option<String>> {
            let files = self.files.lock().unwrap();
            Ok((!files.is_empty()).then(|| files.len().to_string()))
        }

        async fn files(&self, _head: &str) -> Result<HashMap<String, String>> {
            Ok(self.files.lock().unwrap().keys().map(|path| (path.clone(), path.clone())).collect())
        }

        async fn read(&self, id: &str) -> Result<Vec<u8>> {
            Ok(self.files.lock().unwrap()[id].clone())
        }

        async fn write(&self, path: &str, bytes: Vec<u8>) -> Result<bool> {
            self.order.lock().unwrap().push(path.into());
            Ok(*self.files.lock().unwrap().entry(path.into()).or_insert(bytes.clone()) == bytes)
        }
    }

    async fn run(store: &Arc<Mutex<Store>>, uploads: &Path, remote: &Memory) -> Result<Report> {
        let files = list(remote).await?;
        // Each store of a test is a computer of its own.
        run_languages(store, uploads, remote, &files, &format!("{:p}", Arc::as_ptr(store))).await
    }

    fn computer() -> Arc<Mutex<Store>> {
        let mut store = Store::in_memory().unwrap();
        ensure_owner(&mut store, None).unwrap();
        Arc::new(Mutex::new(store))
    }

    fn folder() -> std::path::PathBuf {
        std::env::temp_dir().join(format!("nihongotracker-sync-test-{}", new_id()))
    }

    fn log(store: &Store, id: &str, time: f64, media: Option<&str>) -> Change {
        let now = Utc::now();
        Change::PutLog(Box::new(Log {
            id: id.into(),
            user: owner_id(store),
            kind: "anime".into(),
            media_id: media.map(String::from),
            time: Some(time),
            episodes: Some(1.0),
            date: now,
            created_at: now,
            updated_at: now,
            ..Log::default()
        }))
    }

    fn add(store: &Arc<Mutex<Store>>, changes: impl FnOnce(&Store) -> Vec<Change>) {
        let mut store = lock(store);
        let changes = changes(&store);
        store.apply(changes).unwrap();
    }

    fn title(id: &str) -> Value {
        json!({ "_id": new_id(), "contentId": id, "type": "anime", "title": { "contentTitleNative": id } })
    }

    #[tokio::test]
    async fn joins_two_computers() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        add(&one, |store| vec![log(store, "a", 10.0, Some("m1")), Change::PutMedia(title("m1"))]);
        add(&two, |store| {
            vec![log(store, "b", 20.0, None), Change::Put(Kind::Tag, "t".into(), json!({ "_id": "t", "user": owner_id(store) }))]
        });
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        run(&one, &folder(), &remote).await.unwrap();

        for store in [&one, &two] {
            let store = lock(store);
            let mut ids: Vec<&str> = store.logs().map(|log| log.id.as_str()).collect();
            ids.sort();
            assert_eq!(ids, ["a", "b"]);
            assert!(store.title("m1", "anime").is_some());
            assert!(store.document(Kind::Tag, "t").is_some());
            assert_eq!(store.documents(Kind::User).count(), 1, "one owner");
            assert!(store.logs().all(|log| log.user == owner_id(&store)), "the logs have the shared owner ID");
        }
        assert_eq!(owner_id(&lock(&one)), owner_id(&lock(&two)));
        assert_eq!(lock(&two).document(Kind::Tag, "t").unwrap()["user"], json!(owner_id(&lock(&one))));
    }

    fn write_page(store: &Arc<Mutex<Store>>, id: Option<&str>, text: &str) -> String {
        let mut store = lock(store);
        let page = match id {
            Some(id) => crate::note_pages::update(&mut store, id, &json!({ "text": text })),
            None => {
                let body = json!({ "name": "凪", "category": "character", "text": text });
                crate::note_pages::add(&mut store, &crate::note_pages::Notebook::Title("vn", "v1".into()), &body)
            }
        };
        std::thread::sleep(Duration::from_millis(3));
        page.unwrap()["_id"].as_str().unwrap().into()
    }

    fn copies(store: &Arc<Mutex<Store>>) -> Vec<String> {
        lock(store).documents(Kind::NoteCopy).map(|copy| copy["text"].as_str().unwrap().into()).collect()
    }

    fn page_text(store: &Arc<Mutex<Store>>, id: &str) -> Option<String> {
        lock(store).document(Kind::NotePage, id).and_then(|page| page["text"].as_str()).map(String::from)
    }

    #[tokio::test]
    async fn keeps_a_page_text_that_a_newer_one_replaced() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        let stem = Stem::in_memory();
        for store in [&one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        let id = write_page(&one, None, "start");
        for store in [&one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        for (store, text) in [(&one, "second"), (&two, "third"), (&one, "fourth")] {
            write_page(store, Some(&id), text);
            run(store, &folder(), &remote).await.unwrap();
            run(if Arc::ptr_eq(store, &one) { &two } else { &one }, &folder(), &remote).await.unwrap();
        }
        assert!(copies(&one).is_empty() && copies(&two).is_empty(), "each text knew the one before");

        // Both change the page before a sync.
        write_page(&one, Some(&id), "from one");
        write_page(&two, Some(&id), "from two");
        run(&one, &folder(), &remote).await.unwrap();
        super::run(&two, &stem, &folder(), &remote).await.unwrap();
        assert_eq!((page_text(&two, &id).unwrap(), copies(&two)), ("from two".into(), vec!["from one".to_string()]));
        let told: Vec<_> = lock(&two).documents(Kind::Notification).map(|item| item["link"].clone()).collect();
        assert_eq!(told, [json!(format!("/notes/{id}"))]);
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        assert_eq!((page_text(&one, &id).unwrap(), copies(&one)), ("from two".into(), vec!["from one".to_string()]));

        // A new computer reads all old texts, and makes no other copies.
        let new = computer();
        run(&new, &folder(), &remote).await.unwrap();
        assert_eq!((page_text(&new, &id).unwrap(), copies(&new)), ("from two".into(), vec!["from one".to_string()]));

        // A press on one computer counts for all, also for one that joins later.
        let copy = lock(&one).documents(Kind::NoteCopy).next().unwrap()["_id"].as_str().unwrap().to_string();
        note_copies::restore(&mut lock(&one), &stem, &copy).unwrap();
        for store in [&one, &two, &computer()] {
            run(store, &folder(), &remote).await.unwrap();
            assert_eq!((page_text(store, &id).unwrap(), copies(store)), ("from one".into(), vec!["from two".to_string()]));
        }
    }

    #[tokio::test]
    async fn keeps_a_text_when_both_computers_sync_at_once() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        let id = write_page(&one, None, "start");
        for store in [&one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        write_page(&one, Some(&id), "from one");
        write_page(&two, Some(&id), "from two");
        let files = list(&remote).await.unwrap();
        run_languages(&one, &folder(), &remote, &files, "One").await.unwrap();
        run_languages(&two, &folder(), &remote, &files, "Two").await.unwrap();
        for store in [&one, &two, &one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        for store in [&one, &two] {
            assert_eq!((page_text(store, &id).unwrap(), copies(store)), ("from two".into(), vec!["from one".to_string()]));
        }
    }

    #[tokio::test]
    async fn a_page_deleted_on_another_computer_can_come_back() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        let id = write_page(&one, None, "start");
        for store in [&one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        write_page(&one, Some(&id), "much more");
        crate::note_pages::delete(&mut lock(&two), &id).unwrap();
        for store in [&two, &one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        assert_eq!((page_text(&two, &id), copies(&two)), (None, vec!["much more".to_string()]));
        let copy = lock(&two).documents(Kind::NoteCopy).next().unwrap()["_id"].as_str().unwrap().to_string();
        note_copies::restore(&mut lock(&two), &Stem::in_memory(), &copy).unwrap();
        for store in [&two, &one] {
            run(store, &folder(), &remote).await.unwrap();
            assert_eq!((page_text(store, &id), copies(store).len()), (Some("much more".into()), 0));
            assert_eq!(lock(store).document(Kind::NotePage, &id).unwrap()["name"], "凪");
        }
        crate::note_pages::delete(&mut lock(&one), &id).unwrap();
        for store in [&one, &two] {
            run(store, &folder(), &remote).await.unwrap();
            assert_eq!((page_text(store, &id), copies(store).len()), (None, 0), "the deletion knew the text");
        }
    }

    #[tokio::test]
    async fn keeps_a_note_for_the_next_log_but_not_one_that_a_log_has() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        let notebook = crate::note_pages::Notebook::Title("vn", "v1".into());
        let write = |store: &Arc<Mutex<Store>>, text: &str| {
            crate::notebooks::save_draft(&mut lock(store), &notebook, &json!(text), &Value::Null).unwrap();
            std::thread::sleep(Duration::from_millis(3));
        };
        for store in [&one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        write(&one, "met a girl");
        for store in [&one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        crate::notebooks::take_draft(&mut lock(&two), &notebook, "met a girl").unwrap();
        for store in [&two, &one] {
            run(store, &folder(), &remote).await.unwrap();
        }
        write(&one, "chapter 2");
        for store in [&one, &two, &computer()] {
            run(store, &folder(), &remote).await.unwrap();
            assert!(copies(store).is_empty(), "a log has the first text");
        }
        write(&one, "chapter 2, and more");
        write(&two, "chapter 3");
        for store in [&one, &two, &one] {
            run(store, &folder(), &remote).await.unwrap();
        }
        for store in [&one, &two] {
            assert_eq!(copies(store), ["chapter 2, and more"]);
        }
    }

    #[cfg(feature = "stem")]
    #[tokio::test]
    async fn keeps_the_replaced_note_of_a_topic() {
        let remote = Memory::default();
        let sides = [(computer(), Stem::in_memory()), (computer(), Stem::in_memory())];
        let chain = sides[0].1.find_topics("chain rule", 1).remove(0).id;
        let write = |index: usize, text: &str| {
            sides[index].1.write_note(&chain, text).unwrap();
            std::thread::sleep(Duration::from_millis(3));
        };
        let uploads = folder();
        let sync = |index: usize| super::run(&sides[index].0, &sides[index].1, &uploads, &remote);
        write(0, "old");
        for index in [0, 1] {
            sync(index).await.unwrap();
        }
        write(1, "");
        for index in [1, 0] {
            sync(index).await.unwrap();
        }
        write(0, "again");
        for index in [0, 1] {
            sync(index).await.unwrap();
            assert!(copies(&sides[index].0).is_empty(), "each note knew the one before");
        }
        write(0, "outside first");
        write(1, "inside last");
        for index in [0, 1, 0, 1] {
            sync(index).await.unwrap();
        }
        for (store, stem) in &sides {
            assert_eq!(stem.topic_card(&chain).unwrap().1, "inside last");
            assert_eq!(copies(store), ["outside first"]);
        }
        let (store, stem) = &sides[0];
        let notebook = crate::note_pages::Notebook::Stem;
        let listed = note_copies::list(&lock(store), stem, &notebook);
        assert_eq!((&listed[0]["name"], &listed[0]["source"]), (&json!("Chain rule"), &json!("topic")));
        note_copies::restore(&mut lock(store), stem, listed[0]["_id"].as_str().unwrap()).unwrap();
        assert_eq!(stem.topic_card(&chain).unwrap().1, "outside first");
        assert_eq!(copies(store), ["inside last"], "the text of now takes its place");
    }

    /// One sync carries both databases, each in files of its own.
    #[cfg(feature = "stem")]
    #[tokio::test]
    async fn syncs_stem_beside_the_languages() {
        async fn call(stem: &Stem, method: &str, path: &str, body: Value) -> Value {
            use tower::ServiceExt;
            let request = axum::http::Request::builder().method(method).uri(path).header("content-type", "application/json");
            let request = request.body(axum::body::Body::from(body.to_string())).unwrap();
            let app = stem.routes::<()>(|| (crate::day::DayRule::new("UTC", 0), 1), |_| Ok(()), |_| Err(ApiError::invalid("photo")), Vec::new);
            let response = app.oneshot(request).await.unwrap();
            serde_json::from_slice(&axum::body::to_bytes(response.into_body(), usize::MAX).await.unwrap()).unwrap()
        }
        let remote = Memory::default();
        let sides = [(computer(), Stem::in_memory()), (computer(), Stem::in_memory())];
        let topic = call(&sides[0].1, "GET", "/stem/topics", json!({})).await[0]["_id"].clone();
        for (index, (store, stem)) in sides.iter().enumerate() {
            add(store, |store| vec![log(store, &format!("log{index}"), 10.0, None)]);
            call(stem, "POST", "/stem/logs", json!({ "topics": [topic], "minutes": 10 + index })).await;
        }
        for index in [0, 1, 0] {
            let (store, stem) = &sides[index];
            super::run(store, stem, &folder(), &remote).await.unwrap();
            assert_eq!(stem.pending_count(), 0);
        }
        for (store, stem) in &sides {
            assert_eq!(lock(store).logs().count(), 2);
            assert_eq!(call(stem, "GET", "/stem/logs", json!({})).await["total"], 2);
            assert!(lock(store).sync_info("lastSyncAt").is_some());
        }
        let paths: Vec<String> = remote.files.lock().unwrap().keys().cloned().collect();
        assert_eq!(paths.iter().filter(|path| path.starts_with("stem/devices/")).count(), 2);
        assert_eq!(paths.iter().filter(|path| path.starts_with("nihongotracker/devices/")).count(), 2);
        let (store, stem) = &sides[0];
        assert_eq!(super::run(store, stem, &folder(), &remote).await.unwrap(), Report::default(), "nothing is new");

        // A repository that the owner made again gets the STEM data too.
        remote.files.lock().unwrap().clear();
        super::run(store, stem, &folder(), &remote).await.unwrap();
        let new = Stem::in_memory();
        super::run(&computer(), &new, &folder(), &remote).await.unwrap();
        assert_eq!(call(&new, "GET", "/stem/logs", json!({})).await["total"], 2);

        // A version without STEM reads only the language files.
        let old = computer();
        run(&old, &folder(), &remote).await.unwrap();
        assert_eq!(lock(&old).logs().count(), 2);
    }

    #[tokio::test]
    async fn the_newest_change_wins_and_deletions_stay() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        add(&one, |store| vec![log(store, "a", 10.0, Some("m1")), Change::PutMedia(title("m1")), log(store, "c", 5.0, None)]);
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();

        add(&one, |store| vec![log(store, "a", 15.0, Some("m1"))]);
        tokio::time::sleep(Duration::from_millis(5)).await;
        add(&two, |store| vec![log(store, "a", 30.0, Some("m1")), Change::DeleteLog("c".into())]);
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        run(&one, &folder(), &remote).await.unwrap();

        for store in [&one, &two] {
            let store = lock(store);
            assert_eq!(store.log("a").unwrap().time, Some(30.0));
            assert!(store.log("c").is_none(), "a deleted log does not come back");
        }

        add(&two, |_| vec![Change::DeleteLog("a".into()), Change::DeleteMedia("m1".into())]);
        run(&two, &folder(), &remote).await.unwrap();
        run(&one, &folder(), &remote).await.unwrap();
        assert!(lock(&one).title("m1", "anime").is_none(), "a title without logs goes");
    }

    #[tokio::test]
    async fn a_log_brings_back_its_title() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        add(&one, |store| vec![log(store, "a", 10.0, Some("m1")), Change::PutMedia(title("m1"))]);
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        // The first computer deletes the last log of the title, while the second adds one.
        add(&one, |_| vec![Change::DeleteLog("a".into()), Change::DeleteMedia("m1".into())]);
        add(&two, |store| vec![log(store, "b", 10.0, Some("m1"))]);
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        run(&one, &folder(), &remote).await.unwrap();
        for store in [&one, &two] {
            let store = lock(store);
            assert!(store.log("a").is_none());
            assert!(store.log("b").is_some());
            assert!(store.title("m1", "anime").is_some(), "the log of the other computer keeps its title");
        }
    }

    #[tokio::test]
    async fn the_newest_title_of_one_file_wins() {
        for _ in 0..8 {
            let remote = Memory::default();
            let (one, two) = (computer(), computer());
            add(&one, |store| vec![log(store, "a", 10.0, Some("m1")), Change::PutMedia(title("m1"))]);
            let mut updated = title("m1");
            updated["episodes"] = json!(24);
            add(&one, |_| vec![Change::PutMedia(updated)]);
            run(&one, &folder(), &remote).await.unwrap();
            run(&two, &folder(), &remote).await.unwrap();
            assert_eq!(lock(&two).title("m1", "anime").unwrap()["episodes"], 24);
        }
    }

    #[tokio::test]
    async fn completes_a_title_that_two_computers_finished_together() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        let media = || {
            let mut media = title("m1");
            media["episodes"] = json!(3);
            media
        };
        let watch = |store: &Store, id: &str| {
            let Change::PutLog(log) = log(store, id, 24.0, Some("m1")) else { unreachable!() };
            let status = crate::status::after_new_logs(store, std::slice::from_ref(&log), Some(&media()));
            let mut changes = vec![Change::PutLog(log), Change::PutMedia(media())];
            changes.extend(status);
            changes
        };
        let status = |store: &Arc<Mutex<Store>>| lock(store).document(Kind::MediaStatus, "anime:m1").unwrap()["status"].clone();
        add(&one, |store| watch(store, "a"));
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        add(&one, |store| watch(store, "b"));
        add(&two, |store| watch(store, "c"));
        assert_eq!((status(&one), status(&two)), (json!("in_progress"), json!("in_progress")));
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        run(&one, &folder(), &remote).await.unwrap();
        assert_eq!((status(&one), status(&two)), (json!("completed"), json!("completed")));
    }

    /// The saved status of a title after an action of the owner, or of a log.
    fn status_of(store: &Arc<Mutex<Store>>) -> Value {
        lock(store).document(Kind::MediaStatus, "anime:m1").cloned().unwrap_or_default()
    }

    fn watch(store: &Arc<Mutex<Store>>, id: &str) {
        add(store, |store| {
            let Change::PutLog(mut log) = log(store, id, 20.0, Some("m1")) else { unreachable!() };
            log.kind = "anime".into();
            log.episodes = Some(1.0);
            let mut changes: Vec<Change> = crate::status::after_new_logs(store, std::slice::from_ref(&*log), Some(&title("m1"))).into_iter().collect();
            changes.extend([Change::PutMedia(title("m1")), Change::PutLog(log)]);
            changes
        });
        std::thread::sleep(Duration::from_millis(3));
    }

    /// A new computer reads the same files and shows the same data.
    async fn new_computer(remote: &Memory) -> Arc<Mutex<Store>> {
        let new = computer();
        run(&new, &folder(), remote).await.unwrap();
        new
    }

    #[tokio::test]
    async fn a_log_of_another_computer_keeps_the_finish_the_score_and_the_reread() {
        use crate::status::{set, set_score, start_again};
        for one_first in [true, false] {
            let remote = Memory::default();
            let (one, two) = (computer(), computer());
            watch(&one, "a");
            run(&one, &folder(), &remote).await.unwrap();
            run(&two, &folder(), &remote).await.unwrap();
            set(&mut lock(&one), &json!({ "type": "anime", "mediaId": "m1", "status": "completed" })).unwrap();
            set_score(&mut lock(&one), "anime", "m1", &json!(9)).unwrap();
            start_again(&mut lock(&one), "anime", "m1", None).unwrap();
            set(&mut lock(&one), &json!({ "type": "anime", "mediaId": "m1", "status": "completed" })).unwrap();
            std::thread::sleep(Duration::from_millis(3));
            watch(&two, "b");
            let order = if one_first { [&one, &two, &one, &two] } else { [&two, &one, &two, &one] };
            for store in order {
                run(store, &folder(), &remote).await.unwrap();
            }
            for store in [&one, &two, &new_computer(&remote).await] {
                let status = status_of(store);
                assert_eq!((&status["status"], &status["score"], &status["pass"]), (&json!("completed"), &json!(9), &json!(2)));
                assert!(lock(store).log("b").is_some());
            }
        }
    }

    #[tokio::test]
    async fn changes_of_different_parts_of_a_record_all_stay() {
        use crate::status::{set, set_score};
        for one_first in [true, false] {
            let remote = Memory::default();
            let (one, two) = (computer(), computer());
            watch(&one, "a");
            run(&one, &folder(), &remote).await.unwrap();
            run(&two, &folder(), &remote).await.unwrap();
            let edit = |store: &Arc<Mutex<Store>>, edit: &dyn Fn(&mut crate::log::Log)| {
                add(store, |store| {
                    let mut log = store.log("a").unwrap().clone();
                    edit(&mut log);
                    log.updated_at = chrono::Utc::now();
                    vec![Change::PutLog(Box::new(log))]
                });
                std::thread::sleep(Duration::from_millis(3));
            };
            set_score(&mut lock(&one), "anime", "m1", &json!(7)).unwrap();
            edit(&one, &|log| log.description = "A good one".into());
            edit(&one, &|log| log.time = Some(21.0));
            set(&mut lock(&two), &json!({ "type": "anime", "mediaId": "m1", "status": "paused" })).unwrap();
            edit(&two, &|log| log.time = Some(25.0));
            edit(&two, &|log| log.tags = vec!["tag".into()]);
            let order = if one_first { [&one, &two, &one, &two] } else { [&two, &one, &two, &one] };
            for store in order {
                run(store, &folder(), &remote).await.unwrap();
            }
            for store in [&one, &two, &new_computer(&remote).await] {
                let status = status_of(store);
                assert_eq!((&status["status"], &status["score"]), (&json!("paused"), &json!(7)));
                let log = lock(store).log("a").unwrap().clone();
                assert_eq!((log.description.as_str(), log.time, log.tags.len()), ("A good one", Some(25.0), 1));
            }
            assert_eq!(lock(&one).log("a").unwrap().updated_at, lock(&two).log("a").unwrap().updated_at);
            // A restore gives all parts new stamps, and a deletion removes them all.
            add(&two, |_| vec![Change::DeleteLog("a".into())]);
            for store in [&two, &one] {
                run(store, &folder(), &remote).await.unwrap();
            }
            for store in [&one, &two, &new_computer(&remote).await] {
                assert!(lock(store).log("a").is_none());
            }
        }
    }

    /// The entries of 1.1.7 have no stamps of parts, so the newest one wins as a whole.
    #[tokio::test]
    async fn a_record_of_an_older_version_still_syncs() {
        let (one, two) = (computer(), computer());
        let started = |device: &str, store: &Arc<Mutex<Store>>| lock(store).start_journal(device).unwrap();
        started("aaa", &one);
        started("bbb", &two);
        watch(&one, "a");
        let entries = |store: &Arc<Mutex<Store>>, is_old: bool| -> Vec<Value> {
            let pending = lock(store).sync_pending(100).unwrap();
            lock(store).sync_sent(pending.last().map_or(0, |(seq, _)| *seq), "file").unwrap();
            pending
                .iter()
                .map(|(_, entry)| {
                    let mut entry: Value = serde_json::from_str(entry).unwrap();
                    if is_old {
                        entry.as_object_mut().unwrap().remove("f");
                    }
                    entry
                })
                .collect()
        };
        lock(&two).apply_remote(&entries(&one, false)).unwrap();
        crate::status::set_score(&mut lock(&one), "anime", "m1", &json!(7)).unwrap();
        std::thread::sleep(Duration::from_millis(3));
        crate::status::set(&mut lock(&two), &json!({ "type": "anime", "mediaId": "m1", "status": "paused" })).unwrap();
        let (new, old) = (entries(&one, false), entries(&two, true));
        lock(&one).apply_remote(&old).unwrap();
        lock(&two).apply_remote(&new).unwrap();
        // The older version only looks at the stamp of the record, so its own record stays there too.
        assert_eq!((&status_of(&one)["status"], &status_of(&one)["score"]), (&json!("paused"), &Value::Null));
        // A later change of the new version goes to both.
        crate::status::set_score(&mut lock(&one), "anime", "m1", &json!(8)).unwrap();
        lock(&two).apply_remote(&entries(&one, false)).unwrap();
        assert_eq!((&status_of(&two)["status"], &status_of(&two)["score"]), (&json!("paused"), &json!(8)));
    }

    /// A second computer with a backup of the first one, which went on since then.
    async fn backup_and_changes(remote: &Memory) -> (Arc<Mutex<Store>>, Vec<u8>) {
        let one = computer();
        let status = |status: &str, at: &str| {
            let status = json!({ "type": "anime", "mediaId": "m1", "status": status, "completedAt": at, "createdAt": "2026-01-01T00:00:00Z" });
            Change::Put(Kind::MediaStatus, "anime:m1".into(), status)
        };
        add(&one, |store| {
            vec![log(store, "a", 60.0, Some("m1")), Change::PutMedia(title("m1")), log(store, "b", 30.0, None), status("in_progress", "")]
        });
        let backup = crate::backup::create(&lock(&one), &Stem::in_memory(), &folder()).unwrap();
        std::thread::sleep(Duration::from_millis(3));
        run(&one, &folder(), remote).await.unwrap();
        add(&one, |store| {
            vec![log(store, "a", 90.0, Some("m1")), Change::DeleteLog("b".into()), status("completed", "2026-02-01T00:00:00Z")]
        });
        run(&one, &folder(), remote).await.unwrap();
        (one, backup)
    }

    fn restored(backup: &[u8]) -> Arc<Mutex<Store>> {
        let (two, data) = (computer(), folder());
        std::fs::create_dir_all(&data).unwrap();
        crate::backup::restore(&mut lock(&two), &Stem::in_memory(), backup, &data, &folder()).unwrap();
        two
    }

    fn time_of(store: &Arc<Mutex<Store>>, id: &str) -> Option<f64> {
        lock(store).log(id).and_then(|log| log.time)
    }

    #[tokio::test]
    async fn an_older_copy_replaces_nothing_newer() {
        let remote = Memory::default();
        let (one, backup) = backup_and_changes(&remote).await;
        let two = restored(&backup);
        add(&two, |store| vec![log(store, "c", 5.0, None)]);
        for store in [&two, &one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        for store in [&one, &two, &new_computer(&remote).await] {
            assert_eq!((time_of(store, "a"), time_of(store, "b"), time_of(store, "c")), (Some(90.0), None, Some(5.0)));
            assert_eq!(lock(store).document(Kind::MediaStatus, "anime:m1").unwrap()["status"], "completed");
        }
    }

    #[tokio::test]
    async fn a_joining_computer_keeps_its_own_newer_changes() {
        let remote = Memory::default();
        let (one, backup) = backup_and_changes(&remote).await;
        let two = restored(&backup);
        std::thread::sleep(Duration::from_millis(3));
        add(&two, |store| vec![log(store, "a", 120.0, Some("m1")), log(store, "b", 35.0, None)]);
        for store in [&two, &one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        for store in [&one, &two] {
            assert_eq!((time_of(store, "a"), time_of(store, "b")), (Some(120.0), Some(35.0)));
        }
        // After the join, the newest change wins again, whatever its moments say.
        add(&one, |_| vec![Change::Put(Kind::MediaStatus, "anime:m1".into(), json!({ "type": "anime", "mediaId": "m1", "status": "dropped" }))]);
        for store in [&one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        assert_eq!(lock(&two).document(Kind::MediaStatus, "anime:m1").unwrap()["status"], "dropped");
    }

    #[tokio::test]
    async fn a_joining_computer_keeps_both_texts_of_a_note() {
        let remote = Memory::default();
        let one = computer();
        let id = write_page(&one, None, "start");
        let backup = crate::backup::create(&lock(&one), &Stem::in_memory(), &folder()).unwrap();
        let two = restored(&backup);
        write_page(&one, Some(&id), "from one");
        write_page(&two, Some(&id), "from two");
        for store in [&one, &two, &one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        for store in [&one, &two] {
            assert_eq!((page_text(store, &id).unwrap(), copies(store)), ("from two".into(), vec!["from one".to_string()]));
        }
    }

    fn imported(store: &Store, id: &str, key: &str) -> Change {
        let Change::PutLog(mut log) = log(store, id, 10.0, None) else { unreachable!() };
        log.client_operation_id = Some(key.into());
        Change::PutLog(log)
    }

    #[tokio::test]
    async fn the_same_import_on_two_computers_keeps_one_log() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        add(&one, |store| vec![imported(store, "b", "import:1")]);
        add(&two, |store| vec![imported(store, "a", "import:1")]);
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        run(&one, &folder(), &remote).await.unwrap();
        add(&two, |store| vec![log(store, "c", 5.0, None)]);
        run(&two, &folder(), &remote).await.unwrap();
        run(&one, &folder(), &remote).await.unwrap();
        for store in [&one, &two] {
            let store = lock(store);
            let mut ids: Vec<&str> = store.logs().map(|log| log.id.as_str()).collect();
            ids.sort();
            assert_eq!(ids, ["a", "c"], "the sync goes on after the duplicate");
        }
    }

    /// One computer logs the reviews of Anki at noon, and the other one logs all of the day.
    #[tokio::test]
    async fn two_logs_of_the_same_reviews_keep_the_newest_time() {
        let anki = |store: &Arc<Mutex<Store>>, id: &str, time: f64| {
            add(store, |store| {
                let Change::PutLog(mut log) = imported(store, id, "anki:deck:100") else { unreachable!() };
                log.time = Some(time);
                log.xp = time as i64;
                vec![Change::PutLog(log)]
            });
            std::thread::sleep(Duration::from_millis(3));
        };
        for (noon, evening) in [("a", "b"), ("b", "a")] {
            for noon_first in [true, false] {
                let remote = Memory::default();
                let (one, two) = (computer(), computer());
                run(&one, &folder(), &remote).await.unwrap();
                run(&two, &folder(), &remote).await.unwrap();
                anki(&one, noon, 10.0);
                anki(&two, evening, 30.0);
                let order = if noon_first { [&one, &two, &one, &two] } else { [&two, &one, &two, &one] };
                for store in order {
                    run(store, &folder(), &remote).await.unwrap();
                }
                let times = |store: &Arc<Mutex<Store>>| -> Vec<_> {
                    lock(store).logs().map(|log| (log.id.clone(), log.time, log.xp)).collect()
                };
                for store in [&one, &two, &new_computer(&remote).await] {
                    assert_eq!(times(store), [("a".to_string(), Some(30.0), 30)], "{noon} {noon_first}");
                }
                // A later edit of the log that stayed wins on all computers, also on a new one.
                let edited = lock(&one).log("a").unwrap().clone();
                add(&one, |_| vec![Change::PutLog(Box::new(crate::log::Log { time: Some(25.0), ..edited }))]);
                for store in [&one, &two] {
                    run(store, &folder(), &remote).await.unwrap();
                }
                for store in [&one, &two, &new_computer(&remote).await] {
                    assert_eq!(times(store), [("a".to_string(), Some(25.0), 30)]);
                }
            }
        }
    }

    #[tokio::test]
    async fn a_new_import_after_a_deletion_arrives() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        add(&one, |store| vec![imported(store, "a", "import:1")]);
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        add(&one, |store| vec![Change::DeleteLog("a".into()), imported(store, "z", "import:1")]);
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        let ids: Vec<String> = lock(&two).logs().map(|log| log.id.clone()).collect();
        assert_eq!(ids, ["z"]);
    }

    #[tokio::test]
    async fn a_new_computer_takes_the_profile() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        add(&one, |store| vec![crate::user::change(store, |user| user["about"] = json!("hello"))]);
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        run(&one, &folder(), &remote).await.unwrap();
        for store in [&one, &two] {
            assert_eq!(crate::user::owner(&lock(store))["about"], json!("hello"));
        }
    }

    #[tokio::test]
    async fn keeps_computer_data_local() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        add(&one, |_| vec![Change::Put(Kind::Program, "vn:1".into(), json!({ "path": "C:/game.exe" }))]);
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        assert!(lock(&two).document(Kind::Program, "vn:1").is_none());
    }

    /// A program file that exists, so its computer has it.
    fn program() -> Value {
        json!({ "path": std::env::current_exe().unwrap().display().to_string() })
    }

    fn entry(store: &Arc<Mutex<Store>>, kind: &str, id: &str) -> Value {
        library_entries::read(&lock(store), kind, id).unwrap_or(Value::Null)
    }

    async fn run_both(one: &Arc<Mutex<Store>>, two: &Arc<Mutex<Store>>, remote: &Memory) {
        for store in [one, two, one] {
            run(store, &folder(), remote).await.unwrap();
        }
    }

    #[tokio::test]
    async fn two_computers_share_an_entry_and_keep_their_programs() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        for (store, arguments) in [(&one, "-one"), (&two, "-two")] {
            let mut program = program();
            program["arguments"] = json!(arguments);
            library_entries::add(&mut lock(store), &json!({ "type": "vn", "mediaId": "v1", "program": program })).unwrap();
            library_entries::add(&mut lock(store), &json!({ "type": "custom", "name": "My Game", "logType": "vn", "program": program })).unwrap();
        }
        library_entries::add(&mut lock(&one), &json!({ "type": "vn", "mediaId": "v2", "link": "https://a.b/" })).unwrap();
        run_both(&one, &two, &remote).await;
        for (store, arguments) in [(&one, "-one"), (&two, "-two")] {
            let list = library_entries::list(&lock(store));
            assert_eq!(list.len(), 3, "the same title and the same name are one entry");
            let own: Vec<&Value> = list.iter().filter(|entry| !entry["program"].is_null()).collect();
            assert_eq!(own.len(), 2);
            assert!(own.iter().all(|entry| entry["program"]["arguments"] == arguments));
            assert!(own.iter().all(|entry| entry["computers"].as_array().unwrap().len() == 1), "{own:?}");
        }
        assert_eq!(entry(&two, "vn", "v2")["link"], "https://a.b/");
        let sent: String = remote.files.lock().unwrap().values().map(|file| String::from_utf8_lossy(file).into_owned()).collect();
        assert!(!sent.contains("-one") && !sent.contains("processName"), "the programs stay on their computers");
    }

    #[tokio::test]
    async fn a_link_and_a_name_from_two_computers_both_stay() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        let added = library_entries::add(&mut lock(&one), &json!({ "type": "custom", "name": "A", "logType": "vn" })).unwrap();
        let id = added["mediaId"].as_str().unwrap().to_string();
        run_both(&one, &two, &remote).await;
        library_entries::change(&mut lock(&one), "custom", &id, &json!({ "link": "https://a.b/" })).unwrap();
        library_entries::change(&mut lock(&two), "custom", &id, &json!({ "type": "custom", "name": "B", "logType": "vn" })).unwrap();
        run_both(&one, &two, &remote).await;
        let parts = |store| {
            let entry = entry(store, "custom", &id);
            (entry["link"].clone(), entry["media"]["title"]["contentTitleNative"].clone())
        };
        assert_eq!((parts(&one), parts(&two)), ((json!("https://a.b/"), json!("B")), (json!("https://a.b/"), json!("B"))));
        library_entries::change(&mut lock(&two), "custom", &id, &json!({ "type": "custom", "name": "C", "logType": "vn" })).unwrap();
        library_entries::change(&mut lock(&one), "custom", &id, &json!({ "link": "https://c.d/", "program": program() })).unwrap();
        run_both(&one, &two, &remote).await;
        assert_eq!((parts(&one), parts(&two)), ((json!("https://c.d/"), json!("C")), (json!("https://c.d/"), json!("C"))));
        assert_eq!(entry(&one, "custom", &id)["program"]["media"]["title"]["contentTitleNative"], "C");
    }

    #[tokio::test]
    async fn a_program_of_an_older_version_stays_when_another_computer_deleted_its_entry() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        run_both(&one, &two, &remote).await;
        library_entries::add(&mut lock(&one), &json!({ "type": "vn", "mediaId": "v1" })).unwrap();
        library_entries::delete(&mut lock(&one), "vn", "v1").unwrap();
        run(&one, &folder(), &remote).await.unwrap();
        let mut old = program();
        for (field, value) in [("_id", "vn:v1"), ("mediaId", "v1"), ("type", "vn")] {
            old[field] = json!(value);
        }
        add(&two, |_| vec![Change::Put(Kind::Program, "vn:v1".into(), old)]);
        lock(&two).convert_programs().unwrap();
        run_both(&two, &one, &remote).await;
        for store in [&one, &two] {
            assert!(entry(store, "vn", "v1").is_object());
        }
        assert!(!entry(&two, "vn", "v1")["program"].is_null());
        library_entries::delete(&mut lock(&one), "vn", "v1").unwrap();
        run_both(&one, &two, &remote).await;
        assert_eq!(entry(&two, "vn", "v1"), json!(null), "now both computers know the entry");
    }

    #[tokio::test]
    async fn a_deleted_entry_goes_away_on_both_computers() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        library_entries::add(&mut lock(&one), &json!({ "type": "vn", "mediaId": "v1", "program": program() })).unwrap();
        run_both(&one, &two, &remote).await;
        crate::programs::link(&mut lock(&two), "vn", "v1", &program()).unwrap();
        run_both(&one, &two, &remote).await;
        crate::programs::unlink(&mut lock(&one), "vn", "v1").unwrap();
        run_both(&one, &two, &remote).await;
        assert!(!entry(&two, "vn", "v1")["program"].is_null(), "the other computer keeps its program");
        assert_eq!(entry(&one, "vn", "v1")["program"], json!(null));
        library_entries::delete(&mut lock(&one), "vn", "v1").unwrap();
        run_both(&one, &two, &remote).await;
        for store in [&one, &two] {
            assert_eq!(entry(store, "vn", "v1"), json!(null));
            assert!(lock(store).document(Kind::Program, "vn:v1").is_none());
        }
        library_entries::add(&mut lock(&two), &json!({ "type": "vn", "mediaId": "v1" })).unwrap();
        run_both(&one, &two, &remote).await;
        assert!(entry(&one, "vn", "v1").is_object(), "a deleted entry can come back");
    }

    #[tokio::test]
    async fn a_new_title_takes_the_programs_of_both_computers_with_it() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        let body = json!({ "type": "custom", "name": "Air", "logType": "vn", "program": program() });
        let id = library_entries::add(&mut lock(&one), &body).unwrap()["mediaId"].as_str().unwrap().to_string();
        library_entries::add(&mut lock(&two), &body).unwrap();
        run_both(&one, &two, &remote).await;
        library_entries::change(&mut lock(&one), "custom", &id, &json!({ "type": "vn", "mediaId": "v36" })).unwrap();
        run_both(&one, &two, &remote).await;
        for store in [&one, &two] {
            assert_eq!(entry(store, "custom", &id), json!(null));
            assert!(!entry(store, "vn", "v36")["program"].is_null());
            assert_eq!(lock(store).documents(Kind::Program).count(), 1);
        }
    }

    #[tokio::test]
    async fn a_restored_backup_takes_no_program_of_another_computer() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        let backup = folder();
        std::fs::create_dir_all(&backup).unwrap();
        let backup = backup.join("backup.db");
        lock(&one).copy_to(&backup).unwrap();
        library_entries::add(&mut lock(&one), &json!({ "type": "vn", "mediaId": "v1" })).unwrap();
        run_both(&one, &two, &remote).await;
        crate::programs::link(&mut lock(&two), "vn", "v1", &program()).unwrap();
        run_both(&one, &two, &remote).await;
        lock(&one).replace_with(&backup).unwrap();
        run_both(&one, &two, &remote).await;
        run_both(&one, &two, &remote).await;
        for store in [&one, &two] {
            assert!(entry(store, "vn", "v1").is_object());
        }
        assert!(!entry(&two, "vn", "v1")["program"].is_null());
    }

    #[tokio::test]
    async fn copies_the_avatar() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        let (from, to) = (folder(), folder());
        std::fs::create_dir_all(from.join("avatars")).unwrap();
        std::fs::write(from.join("avatars/a.png"), b"image").unwrap();
        add(&one, |store| vec![crate::user::change(store, |user| user["avatar"] = json!("/api/uploads/avatars/a.png"))]);
        run(&one, &from, &remote).await.unwrap();
        run(&two, &to, &remote).await.unwrap();
        assert_eq!(std::fs::read(to.join("avatars/a.png")).unwrap(), b"image");
    }

    #[tokio::test]
    async fn copies_the_images_of_quizzes_but_not_the_audio() {
        let remote = Memory::default();
        let (one, two) = (computer(), computer());
        let (from, to) = (folder(), folder());
        let mut png = std::io::Cursor::new(Vec::new());
        image::RgbImage::new(3, 3).write_to(&mut png, image::ImageFormat::Png).unwrap();
        let url = crate::quiz_files::add_image(&from, png.get_ref()).unwrap();
        let card = json!({ "question": "[image:a.png] [sound:a.mp3]", "answers": ["a"] });
        let body = json!({ "channel": "ja", "name": "n5", "title": "N5", "cards": [card], "images": { "a.png": url } });
        let deck = crate::quizzes::create_deck(&mut lock(&one), &body).unwrap();
        let id = deck["_id"].as_str().unwrap();
        crate::quiz_files::add_audio(&lock(&one), &from, id, "a.mp3", b"sound").unwrap();
        super::run(&one, &Stem::in_memory(), &from, &remote).await.unwrap();
        let place = |part: &str| remote.order.lock().unwrap().iter().position(|path| path.contains(part)).unwrap();
        assert!(place("uploads/quiz/") > place("nihongotracker/devices/"), "the images never hold back the records");
        super::run(&two, &Stem::in_memory(), &to, &remote).await.unwrap();
        assert_eq!(crate::quiz_files::address(&lock(&two), &to, id, "a.png").unwrap(), url);
        assert_eq!(crate::quiz_files::address(&lock(&two), &to, id, "a.mp3").unwrap_err().status, 404);
        assert!(!remote.files.lock().unwrap().keys().any(|path| path.contains("audio")));
        let deck = crate::quizzes::deck(&lock(&two), id).unwrap();
        assert_eq!(crate::quiz_files::missing_audio(&to, &deck), ["a.mp3"]);
        assert!(crate::quiz_files::missing_audio(&from, &deck).is_empty());
    }

    #[cfg(feature = "stem")]
    #[tokio::test]
    async fn copies_the_photos_of_exercises() {
        use axum::body::Body;
        use tower::ServiceExt;
        async fn call(stem: &Stem, uploads: &Path, method: &str, path: &str, body: impl Into<Body>) -> Value {
            let folder = uploads.to_path_buf();
            let save = move |bytes: &[u8]| uploads::save_photo(&folder, "exercise", bytes);
            let app = stem.routes::<()>(|| (crate::day::DayRule::new("UTC", 0), 1), |_| Ok(()), save, Vec::new);
            let request = axum::http::Request::builder().method(method).uri(path).header("content-type", "application/json");
            let response = app.oneshot(request.body(body.into()).unwrap()).await.unwrap();
            assert!(response.status().is_success(), "{method} {path}: {}", response.status());
            let bytes = axum::body::to_bytes(response.into_body(), usize::MAX).await.unwrap();
            serde_json::from_slice(&bytes).unwrap_or_default()
        }
        let remote = Memory::default();
        let (one, two) = ((computer(), Stem::in_memory(), folder()), (computer(), Stem::in_memory(), folder()));
        let sync = async |side: &(Arc<Mutex<Store>>, Stem, std::path::PathBuf)| {
            super::run(&side.0, &side.1, &side.2, &remote).await.unwrap();
        };
        let file = |side: &(Arc<Mutex<Store>>, Stem, std::path::PathBuf), url: &str| uploads::path_of(&side.2, url).unwrap();

        let topic = call(&one.1, &one.2, "GET", "/stem/topics", "").await[0]["_id"].clone();
        let row = json!({ "where": { "text": "Page 3" }, "topics": [topic], "difficulty": 1, "result": "wrong" });
        let log = call(&one.1, &one.2, "POST", "/stem/logs", json!({ "exercises": [row] }).to_string()).await;
        let path = format!("/stem/exercises/{}", log["exercises"][0]["exerciseId"].as_str().unwrap());
        let add = format!("{path}/photos?kind=problem");
        let mut png = std::io::Cursor::new(Vec::new());
        image::RgbImage::new(3, 3).write_to(&mut png, image::ImageFormat::Png).unwrap();
        let png = png.into_inner();
        let old = call(&one.1, &one.2, "POST", &add, png.clone()).await["photos"][0].clone();
        let old_url = old["url"].as_str().unwrap();
        sync(&one).await;
        let order = remote.order.lock().unwrap().clone();
        let place = |part: &str| order.iter().position(|path| path.contains(part)).unwrap();
        assert!(place("uploads/exercises/") < place("stem/devices/"), "the file goes before its record");
        sync(&two).await;
        assert_eq!(call(&two.1, &two.2, "GET", &path, "").await["photos"], json!([old]));
        assert_eq!(std::fs::read(file(&two, old_url)).unwrap(), png);

        // The second computer replaces the photo, and the first one lost its file of the old one.
        let new = call(&two.1, &two.2, "POST", &add, png.clone()).await["photos"][1]["url"].clone();
        call(&two.1, &two.2, "DELETE", &format!("/stem/photos/{}", old["_id"].as_str().unwrap()), "").await;
        std::fs::remove_file(file(&one, old_url)).unwrap();
        sync(&two).await;
        sync(&one).await;
        let photos = call(&one.1, &one.2, "GET", &path, "").await["photos"].clone();
        assert_eq!((photos.as_array().unwrap().len(), &photos[0]["url"]), (1, &new));
        assert_eq!(std::fs::read(file(&one, new.as_str().unwrap())).unwrap(), png);
        assert!(!file(&one, old_url).exists(), "nothing needs the old file");

        // A file that is lost on one computer comes from the repository again.
        std::fs::remove_file(file(&one, new.as_str().unwrap())).unwrap();
        sync(&one).await;
        assert!(file(&one, new.as_str().unwrap()).exists());
        // A repository that the owner made again gets the files too.
        remote.files.lock().unwrap().clear();
        sync(&two).await;
        assert!(remote.files.lock().unwrap().keys().any(|path| path.contains("uploads/exercises/")));
    }

    /// The owner copies the data folder to a second computer, and both go on with the sync.
    #[tokio::test]
    async fn a_copied_data_folder_gets_its_own_place() {
        for two_first in [false, true] {
            for (logs_of_one, logs_of_two) in [(1, 1), (3, 1), (1, 3)] {
                let (remote, data) = (Memory::default(), folder());
                std::fs::create_dir_all(&data).unwrap();
                let open = |name: &str| Arc::new(Mutex::new(Store::open(&data.join(name)).unwrap()));
                let one = open("one.db");
                ensure_owner(&mut lock(&one), None).unwrap();
                add(&one, |store| vec![log(store, "before", 1.0, None)]);
                run(&one, &folder(), &remote).await.unwrap();
                drop(one);
                std::fs::copy(data.join("one.db"), data.join("two.db")).unwrap();
                let (one, two) = (open("one.db"), open("two.db"));
                for (store, name, count) in [(&one, "one", logs_of_one), (&two, "two", logs_of_two)] {
                    for number in 0..count {
                        add(store, |store| vec![log(store, &format!("{name}{number}"), 2.0, None)]);
                    }
                }
                let order = if two_first { [&two, &one, &two, &one] } else { [&one, &two, &one, &two] };
                for store in order {
                    run(store, &folder(), &remote).await.unwrap();
                }
                for store in [&one, &two, &new_computer(&remote).await] {
                    assert_eq!(lock(store).logs().count(), 1 + logs_of_one + logs_of_two, "{two_first} {logs_of_one} {logs_of_two}");
                }
                let device = |store: &Arc<Mutex<Store>>| lock(store).sync_info("device");
                assert_ne!(device(&one), device(&two));
                let kept = [device(&one), device(&two)];
                add(&one, |_| vec![Change::DeleteLog("two0".into())]);
                for store in [&one, &two] {
                    run(store, &folder(), &remote).await.unwrap();
                    assert!(lock(store).log("two0").is_none());
                }
                assert_eq!(kept, [device(&one), device(&two)], "one new ID is enough");
                drop((one, two));
                let _ = std::fs::remove_dir_all(&data);
            }
        }
    }

    #[cfg(feature = "stem")]
    #[tokio::test]
    async fn a_copied_data_folder_gets_its_own_place_for_stem() {
        async fn call(stem: &Stem, method: &str, path: &str, body: Value) -> Value {
            use http_body_util::BodyExt;
            use tower::ServiceExt;
            let request = axum::http::Request::builder().method(method).uri(path).header("content-type", "application/json");
            let app = stem.routes::<()>(|| (crate::day::DayRule::new("UTC", 0), 1), |_| Ok(()), |_| Err(ApiError::invalid("photo")), Vec::new);
            let answer = app.oneshot(request.body(axum::body::Body::from(body.to_string())).unwrap()).await.unwrap();
            assert!(answer.status().is_success(), "{method} {path}: {}", answer.status());
            serde_json::from_slice(&answer.into_body().collect().await.unwrap().to_bytes()).unwrap()
        }
        let (remote, data) = (Memory::default(), folder());
        let places = [data.join("one"), data.join("two")];
        places.iter().for_each(|place| std::fs::create_dir_all(place).unwrap());
        let languages = [computer(), computer()];
        let one = Stem::open(&places[0]).unwrap();
        let topic = call(&one, "GET", "/stem/topics", json!({})).await[0]["_id"].clone();
        let add = async |stem: &Stem, minutes: i64| {
            call(stem, "POST", "/stem/logs", json!({ "topics": [topic], "minutes": minutes })).await;
        };
        add(&one, 1).await;
        super::run(&languages[0], &one, &folder(), &remote).await.unwrap();
        drop(one);
        std::fs::copy(places[0].join("stem.db"), places[1].join("stem.db")).unwrap();
        let [one, two] = [0, 1].map(|index| Stem::open(&places[index]).unwrap());
        add(&one, 2).await;
        add(&two, 3).await;
        for (store, stem) in [(&languages[0], &one), (&languages[1], &two), (&languages[0], &one), (&languages[1], &two)] {
            super::run(store, stem, &folder(), &remote).await.unwrap();
        }
        for stem in [&one, &two] {
            assert_eq!(call(stem, "GET", "/stem/logs", json!({})).await["total"], 3);
        }
        drop((one, two));
        let _ = std::fs::remove_dir_all(&data);
    }

    /// The app closed after GitHub got a file and before the note about it.
    #[tokio::test]
    async fn a_file_that_the_remote_has_already_goes_again() {
        let (remote, one) = (Memory::default(), computer());
        add(&one, |store| vec![log(store, "a", 1.0, None)]);
        run(&one, &folder(), &remote).await.unwrap();
        add(&one, |store| vec![log(store, "b", 1.0, None)]);
        let device = lock(&one).sync_info("device").unwrap();
        let (path, entries) = next_file(&*lock(&one), &device).unwrap().unwrap();
        let text: String = entries.iter().map(|(_, entry)| format!("{entry}\n")).collect();
        remote.write(&path, text.into_bytes()).await.unwrap();
        run(&one, &folder(), &remote).await.unwrap();
        let one = lock(&one);
        assert_eq!((one.sync_info("device"), one.sync_pending_count()), (Some(device), 0));
    }

    /// A GitHub with one file that refuses each new one with 422.
    async fn refusing_github(path: &str, bytes: &[u8]) -> GitHub {
        use axum::extract::{Path, State};
        use axum::routing::get;
        let file = Arc::new((format!("contents/{path}"), base64::engine::general_purpose::STANDARD.encode(bytes)));
        let read = |State(file): State<Arc<(String, String)>>, Path(path): Path<String>| async move {
            let found = path == file.0 || path == "git/blobs/id";
            let status = if found { StatusCode::OK } else { StatusCode::NOT_FOUND };
            (status, axum::Json(json!({ "sha": "id", "content": file.1 })))
        };
        let refuse = || async { (StatusCode::UNPROCESSABLE_ENTITY, axum::Json(json!({ "message": "Rule violations found" }))) };
        let app = axum::Router::new().route("/repos/me/data/{*path}", get(read).put(refuse)).with_state(file);
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        tokio::spawn(async move { axum::serve(listener, app).await });
        let client = reqwest::Client::builder().no_proxy().build().unwrap();
        GitHub { client, base, repository: "me/data".into(), token: "t".into(), branch: "main".into() }
    }

    #[tokio::test]
    async fn a_refused_write_keeps_the_changes_here() {
        let github = refusing_github("there.jsonl", b"text").await;
        assert!(github.write("there.jsonl", b"text".to_vec()).await.unwrap(), "the same file is there");
        assert!(!github.write("there.jsonl", b"other".to_vec()).await.unwrap());
        let error = github.write("new.jsonl", b"text".to_vec()).await.unwrap_err();
        assert!(error.message.contains("Rule violations found"), "{}", error.message);

        let store = computer();
        lock(&store).start_journal("me").unwrap();
        add(&store, |store| vec![log(store, "a", 1.0, None)]);
        assert!(send(&store, &github, "me").await.is_err());
        assert_eq!(lock(&store).sync_pending_count(), 1);
    }

    /// A GitHub that closes the connection in the middle of each answer.
    async fn cut_github() -> GitHub {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        tokio::spawn(async move {
            loop {
                let (mut socket, _) = listener.accept().await.unwrap();
                let _ = socket.read(&mut [0; 4096]).await;
                let _ = socket.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 5000\r\n\r\n{\"content\": \"eyJ0").await;
            }
        });
        let client = reqwest::Client::builder().no_proxy().build().unwrap();
        GitHub { client, base, repository: "me/data".into(), token: "t".into(), branch: "main".into() }
    }

    #[tokio::test]
    async fn a_cut_download_is_read_again() {
        let (store, github) = (computer(), cut_github().await);
        let files = HashMap::from([(format!("{}other/1.jsonl", Store::FOLDER), "id".to_string())]);
        assert!(receive(&store, &github, &files, "me").await.is_err());
        assert!(lock(&store).applied().unwrap().is_empty(), "the file does not count as read");
        assert!(github.head().await.is_err(), "the repository does not look empty");
        assert!(github.files("head").await.is_err());
    }

    #[tokio::test]
    async fn a_file_with_a_damaged_line_is_not_complete() {
        let (remote, store) = (Memory::default(), computer());
        let path = format!("{}other/1.jsonl", Store::FOLDER);
        let tag = r#"{"t":"doc","kind":"tag","id":"t","s":"0000000000000001-other","b":{"_id":"t"}}"#;
        remote.write(&path, format!("{{\"t\":\"log\",\n{tag}\n").into_bytes()).await.unwrap();
        run(&store, &folder(), &remote).await.unwrap();
        assert!(lock(&store).document(Kind::Tag, "t").is_some(), "the other lines count");
        assert_eq!(lock(&store).sync_info(&format!("applied:{path}")).as_deref(), Some("skipped"));
    }

    #[tokio::test]
    async fn a_repository_made_again_gets_all_data() {
        let remote = Memory::default();
        let (one, two, three) = (computer(), computer(), computer());
        add(&one, |store| vec![log(store, "a", 10.0, None), log(store, "gone", 10.0, None)]);
        run(&one, &folder(), &remote).await.unwrap();
        run(&two, &folder(), &remote).await.unwrap();
        // The second computer has newer data when the repository goes away.
        add(&two, |store| vec![log(store, "a", 30.0, None), log(store, "b", 5.0, None), Change::DeleteLog("gone".into())]);
        remote.files.lock().unwrap().clear();
        for store in [&one, &two, &one, &three] {
            run(store, &folder(), &remote).await.unwrap();
        }
        for store in [&one, &two, &three] {
            let store = lock(store);
            assert_eq!(store.log("a").unwrap().time, Some(30.0), "old data does not replace newer data");
            assert!(store.log("b").is_some());
            assert!(store.log("gone").is_none());
        }
        assert!([&two, &three].iter().all(|store| owner_id(&lock(store)) == owner_id(&lock(&one))));
        assert_eq!(run(&one, &folder(), &remote).await.unwrap(), Report::default(), "it sends all data only once");
    }

    #[tokio::test]
    async fn changes_of_different_settings_all_stay() {
        let remote = Memory::default();
        let (one, two, three) = (computer(), computer(), computer());
        let edit = |edit: fn(&mut Value)| move |store: &Store| vec![crate::user::change(store, edit)];
        add(&one, edit(|user| user["settings"]["insightsDigest"]["weekly"] = json!(true)));
        for store in [&one, &two, &three] {
            run(store, &folder(), &remote).await.unwrap();
        }
        add(&one, edit(|user| user["about"] = json!("new")));
        add(&two, edit(|user| user["settings"]["dayStartHour"] = json!(4)));
        tokio::time::sleep(Duration::from_millis(5)).await;
        // The digest of a computer that was off changes the owner before the first sync.
        let noon = Utc::now().date_naive().and_hms_opt(12, 0, 0).unwrap().and_utc();
        crate::digest::run(&mut lock(&three), &crate::stem::Stem::in_memory(), noon).unwrap();
        for store in [&three, &two, &one, &two, &three] {
            run(store, &folder(), &remote).await.unwrap();
        }
        for store in [&one, &two, &three] {
            let store = lock(store);
            let owner = crate::user::owner(&store);
            assert_eq!((&owner["about"], &owner["settings"]["dayStartHour"]), (&json!("new"), &json!(4)));
            assert_eq!(owner["settings"]["insightsDigest"]["weekly"], true);
            assert!(owner["settings"]["insightsDigest"]["lastWeeklyKey"].is_string());
        }
        // The same field follows the newest change, also when it goes away.
        add(&one, edit(|user| user["about"] = json!("old")));
        tokio::time::sleep(Duration::from_millis(5)).await;
        add(&two, edit(|user| drop(user.as_object_mut().unwrap().remove("about"))));
        for store in [&two, &one, &two] {
            run(store, &folder(), &remote).await.unwrap();
        }
        assert!([&one, &two].iter().all(|store| crate::user::owner(&lock(store))["about"].is_null()));
    }

    #[tokio::test]
    async fn an_owner_of_an_older_version_still_syncs() {
        let remote = Memory::default();
        let store = computer();
        run(&store, &folder(), &remote).await.unwrap();
        let mut owner = crate::user::owner(&lock(&store)).clone();
        owner["about"] = json!("from the old version");
        let entry = |time: i64, owner: &Value| {
            json!({ "t": "doc", "kind": "user", "id": owner["_id"], "s": format!("{time:016}-old"), "b": owner })
        };
        let now = Utc::now().timestamp_millis();
        lock(&store).apply_remote(&[entry(now + 1000, &owner)]).unwrap();
        owner["about"] = json!("too old");
        lock(&store).apply_remote(&[entry(1, &owner)]).unwrap();
        assert_eq!(crate::user::owner(&lock(&store))["about"], "from the old version");
    }

    #[test]
    fn a_failure_makes_one_notification() {
        let store = computer();
        let mut store = lock(&store);
        let (now, offline) = (Utc::now(), failed("GitHub did not answer"));
        let count = |store: &Store| store.documents(Kind::Notification).count();
        note_failure(&mut store, &offline, now).unwrap();
        note_failure(&mut store, &offline, now + TimeDelta::hours(23)).unwrap();
        assert_eq!(count(&store), 0, "a short time without internet is normal");
        note_failure(&mut store, &offline, now + TimeDelta::hours(25)).unwrap();
        note_failure(&mut store, &offline, now + TimeDelta::hours(26)).unwrap();
        assert_eq!(count(&store), 1);
        forget_failure(&mut store).unwrap();
        assert_eq!(count(&store), 0, "it goes away when the sync works");
        note_failure(&mut store, &ApiError::new("sync.badToken", 400, "GitHub refused the token"), now).unwrap();
        assert_eq!(count(&store), 1, "only the owner can solve this, so it does not wait");
    }

    #[test]
    fn reads_repository_names() {
        assert_eq!(parse_repository("me/data").as_deref(), Some("me/data"));
        assert_eq!(parse_repository("https://github.com/me/data.git").as_deref(), Some("me/data"));
        assert_eq!(parse_repository("git@github.com:me/data.git").as_deref(), Some("me/data"));
        assert_eq!(parse_repository("me"), None);
        assert_eq!(parse_repository("me/../x"), None);
    }
}
