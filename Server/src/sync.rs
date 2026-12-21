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
use chrono::Utc;
use reqwest::{Method, StatusCode};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::{date_text, new_id};
use crate::stem::Stem;
use crate::store::Store;
use crate::uploads;

const ROOT: &str = "nihongotracker";
/// The file with the owner ID. All computers use the same owner ID, because records contain it.
const OWNER_FILE: &str = "nihongotracker/owner.json";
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
    /// Writes a new file. A file that exists already stays as it is.
    fn write(&self, path: &str, bytes: Vec<u8>) -> impl Future<Output = Result<()>> + Send;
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
        let body = response.json::<Value>().await.unwrap_or(Value::Null);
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
            let message = "GitHub has no repository with this name, or the token cannot read it";
            return Err(ApiError::new("sync.repositoryNotFound", 400, message));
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
        Ok(body["object"]["sha"].as_str().map(String::from))
    }

    async fn files(&self, head: &str) -> Result<HashMap<String, String>> {
        let (status, body) = self.send(self.request(Method::GET, &format!("git/trees/{head}?recursive=1"))).await?;
        if !status.is_success() {
            return Err(failed(format!("GitHub answered {status} for the file list")));
        }
        if body["truncated"] == true {
            return Err(failed("The repository has too many files. Use a new repository for the sync."));
        }
        let items = body["tree"].as_array().cloned().unwrap_or_default();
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
        let text: String = body["content"].as_str().unwrap_or_default().chars().filter(|char| !char.is_whitespace()).collect();
        base64::engine::general_purpose::STANDARD.decode(text).map_err(|_| failed("GitHub sent a file that is not base64"))
    }

    async fn write(&self, path: &str, bytes: Vec<u8>) -> Result<()> {
        let content = base64::engine::general_purpose::STANDARD.encode(bytes);
        let mut body = json!({ "message": format!("Sync {path}"), "content": content, "branch": self.branch });
        let mut tries = 0;
        loop {
            let request = self.request(Method::PUT, &format!("contents/{path}")).json(&body);
            let (status, answer) = self.send(request).await?;
            // 422 means that the file exists. The files never change, so the remote has this content.
            if status.is_success() || status == StatusCode::UNPROCESSABLE_ENTITY {
                return Ok(());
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
    /// Forgets the entries up to `seq`, because the remote has them.
    fn sent(&mut self, seq: i64) -> Result<()>;
}

impl Records for Store {
    const FOLDER: &'static str = "nihongotracker/devices/";

    fn applied(&self) -> Result<HashSet<String>> {
        let keys = self.sync_info_keys("applied:")?;
        Ok(keys.iter().filter_map(|key| key.strip_prefix("applied:")).map(String::from).collect())
    }

    fn apply_file(&mut self, path: &str, entries: &[Value]) -> Result<usize> {
        let applied = self.apply_remote(entries)?;
        self.set_sync_info(&[(&format!("applied:{path}"), Some("yes"))])?;
        Ok(applied)
    }

    fn pending(&self, limit: usize) -> Result<Vec<(i64, String)>> {
        self.sync_pending(limit)
    }

    fn sent(&mut self, seq: i64) -> Result<()> {
        self.sync_sent(seq)
    }
}

/// Sends the changes of this computer and applies the changes of the others, for languages and STEM.
pub async fn run<R: Remote>(store: &Arc<Mutex<Store>>, stem: &Stem, uploads: &Path, remote: &R) -> Result<Report> {
    let files = list(remote).await?;
    let languages = run_languages(store, uploads, remote, &files).await?;
    let stem = stem.sync(remote, &files).await?;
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
) -> Result<Report> {
    let device = {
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
    join_owner(store, remote, files).await?;
    {
        let mut store = lock(store);
        if store.sync_info("seeded").is_none() {
            store.clear_sync_pending()?;
            if !store.is_journaling() {
                store.start_journal(&device)?;
            }
            // A computer that joins a remote with data takes the profile and the settings of the remote.
            let joined = store.sync_info("joined").is_some();
            store.journal_all(!joined)?;
            store.set_sync_info(&[("seeded", Some("yes"))])?;
        }
    }
    let received = receive(store, remote, files, &device).await?;
    sync_images(store, uploads, remote, files).await?;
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
            remote.write(OWNER_FILE, json!({ "ownerId": owner }).to_string().into_bytes()).await?;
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
            .filter_map(|line| serde_json::from_str(line).ok())
            .collect();
        received += lock(store).apply_file(path, &entries)?;
    }
    Ok(received)
}

/// Sends the entries that wait, in files of at most `CHUNK` entries.
pub(crate) async fn send<S: Records, R: Remote>(store: &Mutex<S>, remote: &R, device: &str) -> Result<usize> {
    let mut sent = 0;
    loop {
        let entries = lock(store).pending(CHUNK)?;
        let (Some((first, _)), Some((last, _))) = (entries.first(), entries.last()) else { break };
        let (first, last) = (*first, *last);
        let path = format!("{}{device}/{first:012}-{last:012}.jsonl", S::FOLDER);
        let text: Vec<&str> = entries.iter().map(|(_, entry)| entry.as_str()).collect();
        remote.write(&path, (text.join("\n") + "\n").into_bytes()).await?;
        lock(store).sent(last)?;
        sent += entries.len();
    }
    Ok(sent)
}

/// The avatar and the banner of the owner. Upload names are unique, so a file never changes.
async fn sync_images<R: Remote>(
    store: &Arc<Mutex<Store>>,
    folder: &Path,
    remote: &R,
    files: &HashMap<String, String>,
) -> Result<()> {
    let urls: Vec<String> = {
        let store = lock(store);
        let owner = crate::user::owner(&store);
        ["avatar", "banner"].iter().filter_map(|field| owner[field].as_str().map(String::from)).collect()
    };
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
                if let Some(parent) = path.parent() {
                    std::fs::create_dir_all(parent).map_err(|error| failed(error.to_string()))?;
                }
                std::fs::write(&path, bytes).map_err(|error| failed(format!("Cannot write {}: {error}", path.display())))?;
            }
            _ => {}
        }
    }
    Ok(())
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

        async fn write(&self, path: &str, bytes: Vec<u8>) -> Result<()> {
            self.files.lock().unwrap().entry(path.into()).or_insert(bytes);
            Ok(())
        }
    }

    async fn run(store: &Arc<Mutex<Store>>, uploads: &Path, remote: &Memory) -> Result<Report> {
        let files = list(remote).await?;
        run_languages(store, uploads, remote, &files).await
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

    /// One sync carries both databases, each in files of its own.
    #[cfg(feature = "stem")]
    #[tokio::test]
    async fn syncs_stem_beside_the_languages() {
        async fn call(stem: &Stem, method: &str, path: &str, body: Value) -> Value {
            use tower::ServiceExt;
            let request = axum::http::Request::builder().method(method).uri(path).header("content-type", "application/json");
            let request = request.body(axum::body::Body::from(body.to_string())).unwrap();
            let response = stem.routes::<()>().oneshot(request).await.unwrap();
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

    #[test]
    fn reads_repository_names() {
        assert_eq!(parse_repository("me/data").as_deref(), Some("me/data"));
        assert_eq!(parse_repository("https://github.com/me/data.git").as_deref(), Some("me/data"));
        assert_eq!(parse_repository("git@github.com:me/data.git").as_deref(), Some("me/data"));
        assert_eq!(parse_repository("me"), None);
        assert_eq!(parse_repository("me/../x"), None);
    }
}
