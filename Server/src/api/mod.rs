mod anki;
mod anki_log;
mod breaks;
mod devices;
mod anilist_browse;
mod discover;
mod forecasts;
mod kept_answers;
mod live_browse;
mod known_words;
mod lists;
pub(crate) mod logs;
mod media;
mod move_logs;
mod notifications;
mod params;
mod problems;
mod game_pictures;
mod game_saves;
mod series;
mod library_entries;
mod pinned_log;
mod programs;
mod quizzes;
mod release_alerts;
mod repairs;
mod note_pages;
mod saved_lines;
mod story_moments;
mod settings;
mod settings_file;
mod page_links;
mod small_window;
mod statistics;
mod sync;
mod tags;
mod texthooker;
mod titles;
mod transfer;
mod vn_browse;
mod vn_routes;
mod whats_new;

use std::net::IpAddr;
use std::path::{Path as FilePath, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use axum::extract::{DefaultBodyLimit, FromRequest, OriginalUri, Path, RawQuery, Request, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::middleware::{from_fn, from_fn_with_state, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, patch, post, put};
use axum::{Json, Router};
use chrono::Utc;
use serde_json::{json, Value};
use socketioxide::layer::SocketIoLayer;
use socketioxide::SocketIo;
use tower_http::services::{ServeDir, ServeFile};
use tower_http::set_header::SetResponseHeaderLayer;

use crate::breaks::Breaks;
use crate::catalogue::Catalogue;
use crate::devices::PairingCode;
use crate::error::{ApiError, Result};
use crate::images::Images;
use crate::link_page::Pages;
use crate::kept_answers::KeptAnswers;
use crate::kept_covers;
use crate::library::Library;
use crate::notices::Notifier;
use crate::known_words::KnownWords;
use crate::programs::Tracker;
use crate::rooms::Rooms;
use crate::server::Restart;
use crate::settings_file::SettingsFile;
use crate::page_links::BrowserLinks;
use crate::small_window::{Games, SmallWindow};
use crate::sources::Config;
use crate::stem::{FromStem, Stem};
use crate::timer_mark::TimerMark;
use crate::store::Store;
use crate::achievements::Unlocks;
use crate::{challenges, goals, languages, level, long_term_goals, records, rewards, stats, study, study_day, study_goals, timetable, today_goals, uploads, user, wrapped};

pub const DEFAULT_PHONE_PORT: u16 = 3001;
/// A digest is due at a local hour, so the check runs more often than once an hour.
const DIGEST_INTERVAL: Duration = Duration::from_secs(15 * 60);
const BACKUP_DELAY: Duration = Duration::from_secs(60);
const BACKUP_INTERVAL: Duration = Duration::from_secs(60 * 60);
/// A restored session can send many lines in one message.
const MAX_SOCKET_MESSAGE: usize = 8 * 1024 * 1024;
/// The events that wait for a slow device.
const MAX_SOCKET_EVENTS: usize = 2048;

/// Marks a request that arrived on the phone port.
#[derive(Clone)]
struct FromPhone;

/// The paired phone that sent a request or opened a live room.
#[derive(Clone)]
struct PhoneId(String);

struct BackupProblem {
    message: String,
    /// The notification is saved. A full disk can stop it, so the next check tries again.
    is_told: bool,
}

#[derive(Clone)]
pub struct App {
    store: Arc<Mutex<Store>>,
    /// The folder of the avatar and banner files.
    uploads: Arc<PathBuf>,
    library: Arc<Library>,
    images: Arc<Images>,
    pages: Arc<Pages>,
    sockets: SocketIo,
    socket_layer: SocketIoLayer,
    rooms: Arc<Rooms>,
    pairing: Arc<PairingCode>,
    phone_port: u16,
    /// The built frontend, for the browsers of phones.
    frontend: Option<Arc<PathBuf>>,
    phone_server: Arc<Mutex<Option<devices::PhoneServer>>>,
    /// Why the phone port is closed although phones may connect. The server tries again until it works.
    phone_problem: Arc<Mutex<Option<String>>>,
    /// Why the last weekly backup failed. `None` after a good check.
    backup_problem: Arc<Mutex<Option<BackupProblem>>>,
    /// Why the last copy to the folder of the owner failed.
    copy_problem: Arc<Mutex<Option<BackupProblem>>>,
    /// Only one copy runs at a time.
    copying: Arc<Mutex<()>>,
    tracker: Arc<Mutex<Tracker>>,
    breaks: Arc<Mutex<Breaks>>,
    timer_mark: Arc<Mutex<TimerMark>>,
    /// The space of the folders of the games.
    sizes: Arc<Mutex<crate::disk::Sizes>>,
    /// The games whose saves need a copy when they close.
    saves: Arc<Mutex<crate::game_saves::Watch>>,
    picture_key: Arc<game_pictures::PictureKey>,
    /// The small window of the timer. Only the desktop app has one.
    small_window: Option<Arc<dyn SmallWindow>>,
    /// Shows the pages for the links of the browser. Only the desktop app can do this.
    browser_links: Option<BrowserLinks>,
    /// The linked games that run.
    games: Arc<Mutex<Games>>,
    #[cfg_attr(not(windows), allow(dead_code))]
    see_through_key: Arc<small_window::SeeThroughKey>,
    /// Shows messages of the operating system. Only the desktop app has one.
    notifier: Option<Notifier>,
    /// Only one sync with GitHub runs at a time.
    sync_lock: Arc<tokio::sync::Mutex<()>>,
    /// Only one repair of logs runs at a time.
    repairing: Arc<tokio::sync::Mutex<repairs::Asked>>,
    /// Only one search for voice actors runs at a time.
    reading_casts: Arc<tokio::sync::Mutex<()>>,
    anki: Arc<crate::anki::AnkiConnect>,
    anki_log: Arc<Mutex<crate::anki_log::State>>,
    /// Lock the store first when both are necessary.
    kept_answers: Arc<Mutex<KeptAnswers>>,
    /// Lock the store first when both are necessary.
    known_words: Arc<Mutex<KnownWords>>,
    /// Starts the search for the words of titles at once.
    words_wanted: Arc<tokio::sync::Notify>,
    stem: Stem,
    /// The version of the desktop app. `None` without it.
    version: Option<String>,
    settings: Option<Arc<SettingsFile>>,
    restart: Option<Restart>,
}

impl App {
    pub fn new(store: Store, uploads: PathBuf, sources: Config, catalogue: Catalogue) -> Self {
        let (socket_layer, sockets) = SocketIo::builder()
            .max_payload(MAX_SOCKET_MESSAGE as u64)
            .ws_max_message_size(MAX_SOCKET_MESSAGE)
            .ws_max_frame_size(MAX_SOCKET_MESSAGE)
            .max_buffer_size(MAX_SOCKET_EVENTS)
            .build_layer();
        let anki = crate::anki::AnkiConnect::new(&sources.anki, sources.anki_key.clone());
        let pages = Pages::new(sources.local_links);
        let app = Self {
            store: Arc::new(Mutex::new(store)),
            uploads: Arc::new(uploads),
            library: Arc::new(Library::new(sources, catalogue)),
            images: Arc::default(),
            pages: Arc::new(pages),
            sockets,
            socket_layer,
            rooms: Arc::default(),
            pairing: Arc::default(),
            phone_port: DEFAULT_PHONE_PORT,
            frontend: None,
            phone_server: Arc::default(),
            phone_problem: Arc::default(),
            backup_problem: Arc::default(),
            copy_problem: Arc::default(),
            copying: Arc::default(),
            tracker: Arc::default(),
            breaks: Arc::default(),
            timer_mark: Arc::default(),
            sizes: Arc::default(),
            saves: Arc::default(),
            picture_key: Arc::default(),
            small_window: None,
            browser_links: None,
            games: Arc::default(),
            see_through_key: Arc::default(),
            notifier: None,
            sync_lock: Arc::default(),
            repairing: Arc::default(),
            reading_casts: Arc::default(),
            anki: Arc::new(anki),
            anki_log: Arc::default(),
            kept_answers: Arc::new(Mutex::new(KeptAnswers::in_memory())),
            known_words: Arc::new(Mutex::new(KnownWords::in_memory())),
            words_wanted: Arc::default(),
            stem: Stem::in_memory(),
            version: None,
            settings: None,
            restart: None,
        };
        app.serve_rooms();
        app
    }

    /// Sets the STEM data. Without this, it stays only in memory.
    pub fn with_stem(mut self, stem: Stem) -> Self {
        self.stem = stem;
        self
    }

    /// Sets the file of the known words. Without this, they stay only in memory.
    pub fn with_known_words(mut self, words: KnownWords) -> Self {
        self.known_words = Arc::new(Mutex::new(words));
        self
    }

    /// Sets the file of the kept answers of the sources. Without this, they stay only in memory.
    pub fn with_kept_answers(mut self, answers: KeptAnswers) -> Self {
        self.kept_answers = Arc::new(Mutex::new(answers));
        self
    }

    fn words(&self) -> MutexGuard<'_, KnownWords> {
        self.known_words.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// What the levels and the streaks take from STEM. Lock the store of the languages first, as a backup does.
    fn stem_part(&self) -> FromStem {
        self.stem.for_levels()
    }

    fn unlocks(&self, store: &Store) -> Unlocks {
        Unlocks::read(store, &self.stem.level_xp_by_day(user::day_rule(store)), &self.stem.shared(), Utc::now())
    }

    /// Nothing when the store shows only one language, because achievements count all of them.
    fn unlocks_of_all(&self, store: &Store) -> Option<Unlocks> {
        store.scope().is_none().then(|| self.unlocks(store))
    }

    /// Sets the file that tells after a crash that a timer ran. Without this, nothing tells it.
    pub fn with_timer_mark(mut self, mark: TimerMark) -> Self {
        self.timer_mark = Arc::new(Mutex::new(mark));
        self
    }

    pub fn with_version(mut self, version: Option<String>) -> Self {
        self.version = version;
        self
    }

    pub fn with_notifier(mut self, notifier: Option<Notifier>) -> Self {
        self.notifier = notifier;
        self
    }

    /// Sets the port that phones connect to. With 0, the system selects one.
    pub fn with_phone_port(mut self, port: u16) -> Self {
        self.phone_port = port;
        self
    }

    /// Starts the work that needs no request: the GitHub sync, the weekly backup, the digests, and the catalogue of
    /// popular titles.
    pub fn start_background_work(&self, with_catalogue: bool) {
        self.start_focus_tracker();
        self.keep_timer_mark();
        self.start_save_copies();
        self.start_sync();
        self.start_repairs();
        self.start_release_alerts();
        self.start_known_words();
        self.start_anki_log();
        self.start_backups();
        self.keep_covers();
        self.start_kept_answers();
        let app = self.clone();
        tokio::spawn(async move {
            loop {
                if let Err(error) = app.forget_deleted_logs(Utc::now()) {
                    crate::problems::report(format!("Could not forget old deleted logs: {error}"));
                }
                if let Err(error) = app.forget_unused_pictures(Utc::now().date_naive()) {
                    crate::problems::report(format!("Could not look for unused photos: {error}"));
                }
                if let Err(error) = app.send_digests(Utc::now()) {
                    crate::problems::report(format!("Insights digests failed: {error}"));
                }
                tokio::time::sleep(DIGEST_INTERVAL).await;
            }
        });
        if !with_catalogue {
            return;
        }
        let app = self.clone();
        tokio::spawn(async move {
            loop {
                app.refresh_catalogue().await;
                tokio::time::sleep(Duration::from_secs(60 * 60)).await;
            }
        });
    }

    /// Loads the covers that this computer does not have, slowly.
    fn keep_covers(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            let folder = kept_covers::folder(&app.uploads);
            let mut missed = kept_covers::Missed::default();
            tokio::time::sleep(FIRST_COVERS).await;
            loop {
                let wanted = kept_covers::wanted(&app.store());
                let images = &app.images;
                let download = |address: String| async move { images.download(&address).await };
                if let Err(error) = kept_covers::update(&folder, &wanted, &mut missed, COVER_PAUSE, download).await {
                    crate::problems::report(format!("Could not keep the covers on this computer: {error}"));
                }
                tokio::time::sleep(COVER_INTERVAL).await;
            }
        });
    }

    /// The folder with the databases and the backups.
    fn data_folder(&self) -> PathBuf {
        self.uploads.parent().map(PathBuf::from).unwrap_or_default()
    }

    /// Makes a backup before a change of many logs. Call it after all checks and before the save. On an
    /// error, stop the change.
    fn back_up_before(&self, store: &Store, logs: usize) -> Result<()> {
        crate::backup::before_change(store, &self.stem, &self.data_folder(), logs).map(drop)
    }

    /// Makes the weekly backup when it is due. Returns its file. A failure makes a notification, and
    /// the next good check removes it.
    pub fn weekly_backup(&self, today: chrono::NaiveDate) -> Result<Option<PathBuf>> {
        let made = crate::backup::weekly(&self.store(), &self.stem, &self.uploads, &self.data_folder(), today);
        self.note_backup(&self.backup_problem, &crate::backup::WEEKLY, made.as_ref().err());
        made
    }

    /// Copies the newest weekly backup to the folder of the owner, when the folder does not have it.
    /// The backup in the data folder stays good when this fails.
    pub fn copy_backup(&self) -> Result<()> {
        let _one = self.copying.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let missing = crate::backup::missing_copy(&self.store(), &self.data_folder());
        let copied = missing.map_or(Ok(()), |(backup, folder)| {
            crate::backup::copy_to_folder(&backup, &folder)?;
            crate::backup::note_copy(&mut self.store(), &backup, &folder)
        });
        self.note_backup(&self.copy_problem, &crate::backup::COPY, copied.as_ref().err());
        copied
    }

    /// Runs the backup work that is due, and writes the failures to the log.
    fn run_backups(&self) {
        if let Err(error) = self.weekly_backup(Utc::now().date_naive()) {
            crate::problems::report(format!("The weekly backup failed: {error}"));
        }
        if let Err(error) = self.copy_backup() {
            crate::problems::report(format!("The copy of the weekly backup failed: {error}"));
        }
        self.copy_saves_to_drive();
    }

    /// Keeps the problem of a backup for the check-up page, and tells the owner once.
    fn note_backup(&self, problem: &Mutex<Option<BackupProblem>>, job: &crate::backup::Job, error: Option<&ApiError>) {
        let mut problem = problem.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let noted = match error {
            None => {
                *problem = None;
                crate::backup::forget_failure(&mut self.store(), job)
            }
            Some(error) => {
                let is_told = problem.as_ref().is_some_and(|problem| problem.is_told);
                let noted =
                    if is_told { Ok(()) } else { crate::backup::note_failure(&mut self.store(), job, error, Utc::now()) };
                *problem = Some(BackupProblem { message: error.message.clone(), is_told: noted.is_ok() });
                noted
            }
        };
        if let Err(error) = noted {
            crate::problems::report(format!("Could not save the notification about the backup: {error}"));
        }
    }

    /// The start of the app stays fast, because the first check comes later.
    fn start_backups(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            tokio::time::sleep(BACKUP_DELAY).await;
            loop {
                let own = app.clone();
                let _ = tokio::task::spawn_blocking(move || own.run_backups()).await;
                tokio::time::sleep(BACKUP_INTERVAL).await;
            }
        });
    }

    /// Forgets the deleted logs of both sides that are too old to come back.
    pub fn forget_deleted_logs(&self, now: chrono::DateTime<Utc>) -> Result<()> {
        crate::deleted_logs::forget_old(&mut self.store(), now)?;
        self.stem.forget_deleted_logs(now)
    }

    /// Deletes the files that no exercise, title, or quiz had for 30 days.
    pub fn forget_unused_pictures(&self, today: chrono::NaiveDate) -> Result<()> {
        let Some(mut in_use) = self.stem.pictures() else { return Ok(()) };
        let mut store = self.store();
        in_use.extend(crate::quiz_files::in_use(&store));
        in_use.extend(crate::covers::pictures(&store));
        uploads::forget_unused(&mut store, &self.uploads, &in_use, today)
    }

    /// Sends the digests that are due at a moment. Returns the number sent.
    pub fn send_digests(&self, now: chrono::DateTime<Utc>) -> Result<usize> {
        crate::digest::run(&mut self.store(), &self.stem, now)
    }

    pub async fn refresh_catalogue(&self) {
        self.library.catalogue.refresh(&self.library.sources).await;
    }

    /// A panic in another request does not break the store, because SQLite saves before memory.
    pub fn store(&self) -> MutexGuard<'_, Store> {
        self.store.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Checks that a profile address is the one of the owner.
    pub fn owner(&self, username: &str) -> Result<MutexGuard<'_, Store>> {
        let store = self.store();
        let name = user::owner(&store)["username"].as_str().unwrap_or_default().to_lowercase();
        if name != username.to_lowercase() {
            return Err(ApiError::new("user.notFound", 404, "User not found"));
        }
        Ok(store)
    }

    /// The store of the owner with the logs of one language, from the `language` parameter.
    /// No value or `all` means all languages.
    pub fn owner_in(&self, username: &str, params: &params::Params) -> Result<Scoped<'_>> {
        let language = read_scope(params)?;
        let mut store = self.owner(username)?;
        store.set_scope(language);
        Ok(Scoped(store))
    }

    pub fn store_in(&self, params: &params::Params) -> Result<Scoped<'_>> {
        let language = read_scope(params)?;
        let mut store = self.store();
        store.set_scope(language);
        Ok(Scoped(store))
    }
}

fn read_scope(params: &params::Params) -> Result<Option<String>> {
    match params.one("language").filter(|value| *value != "all") {
        None => Ok(None),
        Some(text) => languages::parse(text).map(Some).ok_or_else(|| ApiError::invalid("Invalid language")),
    }
}

/// The store while statistics read the logs of one language. It gives no write access, because
/// XP and other changes need all logs. The scope ends with the guard.
pub struct Scoped<'a>(MutexGuard<'a, Store>);

impl std::ops::Deref for Scoped<'_> {
    type Target = Store;

    fn deref(&self) -> &Store {
        &self.0
    }
}

impl Drop for Scoped<'_> {
    fn drop(&mut self) {
        self.0.set_scope(None);
    }
}

/// A JSON body with errors in the format of the other errors.
pub struct Body(pub Value);

impl<S: Send + Sync> FromRequest<S> for Body {
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Self> {
        let Json(value) = Json::<Value>::from_request(request, state)
            .await
            .map_err(|error| ApiError::invalid(error.body_text()))?;
        if !value.is_object() {
            return Err(ApiError::invalid("The request body must be an object"));
        }
        Ok(Self(value))
    }
}

fn host_name(authority: &str) -> &str {
    let authority = authority.rsplit_once("://").map_or(authority, |(_, rest)| rest);
    if let Some(rest) = authority.strip_prefix('[') {
        return rest.split(']').next().unwrap_or(rest);
    }
    authority.split([':', '/']).next().unwrap_or(authority)
}

fn is_local(name: &str) -> bool {
    name == "localhost" || name.ends_with(".localhost") || name.parse::<IpAddr>().is_ok()
}

/// The app has no sign-in, so a web page on another site must not use the account. The check of
/// the host also stops a site that points its own name at this computer.
async fn only_local_pages(request: Request, next: Next) -> Response {
    let is_from_extension = page_links::is_from_extension(request.method(), request.uri().path(), request.headers());
    if is_from_extension || is_from_app(request.headers()) {
        next.run(request).await
    } else {
        ApiError::new("auth.forbidden", 403, "This address cannot use the app").into_response()
    }
}

fn is_from_app(headers: &HeaderMap) -> bool {
    let name = |header| headers.get(header).and_then(|value| value.to_str().ok()).map(host_name);
    let host = name(header::HOST);
    let same_computer = |name: &str| name == "localhost" || name.ends_with(".localhost") || name == "127.0.0.1";
    host.is_none_or(is_local)
        && name(header::ORIGIN).is_none_or(|origin| same_computer(origin) || Some(origin) == host)
}

async fn me(State(app): State<App>) -> Json<Value> {
    Json(user::authenticated(&app.store(), &app.stem_part()))
}

async fn profile(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    app.restore().await;
    Ok(Json(user::profile(&*app.owner_in(&name, &params::Params::new(query))?, &app.stem_part())))
}

async fn level_tree(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    Json(level::tree(&store, app.stem.xp(), &app.stem.shared()))
}

async fn study_report(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    let rule = user::day_rule(&store);
    Json(study::report(&store, rule, &app.stem.study(rule), &app.stem_part(), Utc::now()))
}

/// One day with its moments. Without `day`, it is today.
async fn study_of_day(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = params::Params::new(query);
    let store = app.store();
    let (rule, now) = (user::day_rule(&store), Utc::now());
    let day = match params.one("day") {
        Some(text) => text.parse().map_err(|_| ApiError::invalid("Invalid day"))?,
        None => rule.day_of(now),
    };
    let stem = app.stem.day(study_day::Span::of(rule, day))?;
    study_day::report(&store, rule, day, stem, now).map(Json)
}

/// The planned days of a week. `from` is its first day.
async fn timetable_week(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let first = params::Params::new(query).one("from").and_then(|text| text.parse().ok());
    let first = first.ok_or_else(|| ApiError::invalid("Invalid day"))?;
    Ok(Json(timetable::week(&app.store(), &app.stem, first, Utc::now())))
}

async fn save_timetable(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    timetable::save(&mut app.store(), &app.stem, &body, Utc::now())?;
    Ok(StatusCode::NO_CONTENT)
}

impl App {
    /// The done part of all goals of today, from 0 to 1. `None` without such a goal.
    pub fn progress_today(&self) -> Option<f64> {
        today_goals::progress(&self.store(), &self.stem, Utc::now())
    }
}

async fn personal_records(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    Json(records::report(&store, &app.stem.study(user::day_rule(&store))))
}

async fn new_rewards(State(app): State<App>) -> Result<Json<Vec<Value>>> {
    let mut store = app.store();
    let stem = app.stem.study(user::day_rule(&store));
    let unlocks = app.unlocks(&store);
    rewards::check(&mut store, &stem, &unlocks, Utc::now()).map(Json)
}

async fn achievements(State(app): State<App>) -> Json<Value> {
    Json(app.unlocks(&app.store()).list())
}

async fn weekly_challenges(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    Json(challenges::list(&store, &app.stem.study(user::day_rule(&store)), Utc::now()))
}

async fn refuse_challenge(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let mut store = app.store();
    challenges::refuse(&mut store, &body, Utc::now())?;
    Ok(Json(challenges::list(&store, &app.stem.study(user::day_rule(&store)), Utc::now())))
}

async fn study_wrapped(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = params::Params::new(query);
    let store = app.store();
    let rule = user::day_rule(&store);
    let (stem, stem_xp) = (app.stem.study(rule), app.stem.xp_by_day(rule));
    let report = wrapped::both(&store, &stem, &stem_xp, &app.stem.shared(), statistics::wrapped_period(&params)?, Utc::now());
    report.map(Json).ok_or_else(|| ApiError::invalid("Invalid period"))
}

fn study_goal_list(app: &App, store: &Store) -> Json<Value> {
    Json(study_goals::list(store, &app.stem.study(user::day_rule(store)), Utc::now()))
}

async fn study_goals(State(app): State<App>) -> Json<Value> {
    study_goal_list(&app, &app.store())
}

async fn create_study_goal(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    let mut store = app.store();
    study_goals::create(&mut store, &body)?;
    Ok((StatusCode::CREATED, study_goal_list(&app, &store)))
}

async fn update_study_goal(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let mut store = app.store();
    study_goals::update(&mut store, &id, &body)?;
    Ok(study_goal_list(&app, &store))
}

async fn delete_study_goal(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    study_goals::delete(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn dashboard(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let store = app.owner_in(&name, &params::Params::new(query))?;
    Ok(Json(stats::dashboard(&store, user::day_rule(&store), Utc::now())))
}

async fn daily_goals(State(app): State<App>, Path(name): Path<String>) -> Result<Json<Value>> {
    let store = app.owner(&name)?;
    Ok(Json(goals::list(&store, &app.stem.shared(), Utc::now())))
}

async fn create_goal(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    Ok((StatusCode::CREATED, Json(goals::create(&mut app.store(), &body)?)))
}

async fn update_goal(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(goals::update(&mut app.store(), &id, &body)?))
}

async fn delete_goal(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    goals::delete(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn long_term_goals(State(app): State<App>, Path(name): Path<String>) -> Result<Json<Value>> {
    let store = app.owner(&name)?;
    Ok(Json(long_term_goals::list(&store, &app.stem.shared(), Utc::now())))
}

async fn create_long_term_goal(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    let mut store = app.store();
    let goal = long_term_goals::create(&mut store, &app.stem.shared(), &body)?;
    Ok((StatusCode::CREATED, Json(goal)))
}

async fn update_long_term_goal(
    State(app): State<App>,
    Path(id): Path<String>,
    Body(body): Body,
) -> Result<Json<Value>> {
    let mut store = app.store();
    Ok(Json(long_term_goals::update(&mut store, &app.stem.shared(), &id, &body)?))
}

async fn delete_long_term_goal(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    long_term_goals::delete(&mut app.store(), &id)?;
    Ok(Json(json!({ "message": "Long-term goal deleted successfully" })))
}

async fn missing(OriginalUri(uri): OriginalUri) -> ApiError {
    ApiError::new("common.routeNotFound", 404, format!("Not Found - {uri}")).params(json!({ "path": uri.to_string() }))
}

/// Serves the uploaded images.
fn images(folder: &FilePath) -> Router<App> {
    let header = |name, value| SetResponseHeaderLayer::if_not_present(name, HeaderValue::from_static(value));
    let files = tower::ServiceBuilder::new()
        .layer(header(header::CACHE_CONTROL, "public, max-age=31536000, immutable"))
        // An SVG file can hold a script. This blocks it when a browser opens the file directly.
        .layer(header(
            header::CONTENT_SECURITY_POLICY,
            "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        ))
        .layer(header(header::X_CONTENT_TYPE_OPTIONS, "nosniff"))
        .service(ServeDir::new(folder).append_index_html_on_directories(false));
    Router::new().nest_service(uploads::URL, files)
}

/// The start of the app has more important requests.
const FIRST_COVERS: Duration = Duration::from_secs(60);
/// The time between two looks for missing covers.
const COVER_INTERVAL: Duration = Duration::from_secs(5 * 60);
/// The time between two downloads, so the hosts of the covers get few requests.
const COVER_PAUSE: Duration = Duration::from_secs(2);

/// A deck can have thousands of cards.
const MAX_QUIZ_BYTES: usize = 16 * 1024 * 1024;

fn api() -> Router<App> {
    Router::new()
        .route("/", get(|| async { Json(json!({ "message": "API Working" })) }))
        .route(
            "/users",
            put(settings::update_profile).layer(DefaultBodyLimit::max(settings::MAX_FORM_BYTES)),
        )
        .route("/users/me", get(me))
        .route("/users/me/customization", get(settings::customization).patch(settings::customize))
        .route("/users/me/immersion-languages", put(settings::immersion_languages))
        .route("/users/settings/profile-layout", patch(settings::profile_layout))
        .route("/users/settings/home-layout", patch(settings::home_layout))
        .route("/users/settings/language-colors", patch(settings::language_color))
        .route("/users/settings/week-split", put(settings::week_split))
        .route("/users/settings/hidden-media", get(settings::hidden_media).patch(settings::hide_media))
        .route("/users/favorites", patch(settings::favorites))
        .route("/users/favorite-characters", get(media::favorite_characters).patch(media::arrange_favorite_characters))
        .route("/users/favorite-makers", get(media::favorite_makers).patch(media::arrange_favorite_makers))
        .route("/users/favorite-characters/{id}", delete(media::unpin_character))
        .route("/users/export/csv", get(transfer::export_csv))
        .route("/users/export/titles", get(transfer::export_titles))
        .route("/users/{name}", get(profile))
        .route("/users/{name}/dashboard", get(dashboard))
        .route("/users/{name}/logs", get(logs::list))
        .route("/users/{name}/recentlogs", get(logs::recent))
        .route("/users/{name}/stats", get(statistics::report))
        .route("/users/{name}/genres", get(statistics::genres))
        .route("/users/{name}/releases", get(statistics::releases))
        .route("/users/{name}/years", get(statistics::years))
        .route("/users/{name}/makers", get(statistics::makers))
        .route("/users/{name}/gantt", get(statistics::timeline))
        .route("/users/{name}/wrapped", get(statistics::wrapped))
        .route("/users/{name}/story", get(statistics::story))
        .route("/users/{name}/immersionlist", get(statistics::immersion_list))
        .route("/users/{name}/current-media", get(statistics::current_media))
        .route("/users/{name}/immersionlist/stats", get(statistics::immersion_list_stats))
        .route("/users/media/status", post(media::set_status))
        .route("/users/media/{type}/{id}", delete(media::unlist))
        .route("/users/up-next", get(media::up_next).put(media::save_up_next))
        .route("/users/up-next/skip", post(media::skip_up_next))
        .route("/users/media/{type}/{id}/score", put(media::set_score))
        .route("/users/media/{type}/{id}/keep", post(media::keep_title))
        .route(
            "/users/media/{type}/{id}/repeat",
            post(media::start_again).put(media::set_repeats).delete(media::cancel_repeat),
        )
        .route("/levels", get(level_tree))
        .route("/study", get(study_report))
        .route("/study/wrapped", get(study_wrapped))
        .route("/study/day", get(study_of_day))
        .route("/study/records", get(personal_records))
        .route("/study/rewards", post(new_rewards))
        .route("/achievements", get(achievements))
        .route("/study/challenges", get(weekly_challenges).put(refuse_challenge))
        .route("/study/timetable", get(timetable_week).put(save_timetable))
        .route("/study/goals", get(study_goals).post(create_study_goal))
        .route("/study/goals/{id}", patch(update_study_goal).delete(delete_study_goal))
        .route("/insights", get(statistics::insights))
        .route("/insights/slow-down", get(statistics::slow_down))
        .route("/insights/compare", get(statistics::compare_periods))
        .route("/insights/digest", put(settings::digest))
        .route("/logs", post(logs::create))
        .route("/logs/check", get(logs::check))
        .route("/logs/bulk", patch(logs::update_many).delete(logs::delete_many))
        .route("/logs/untitled", get(logs::untitled))
        .route("/logs/move", post(move_logs::save))
        .route("/logs/move/preview", post(move_logs::preview))
        .route("/logs/stats/media", get(logs::title_stats))
        .route("/logs/language", get(logs::language))
        .route(
            "/logs/logfileimport",
            post(transfer::import_file).layer(DefaultBodyLimit::max(crate::log_import::MAX_BYTES + 64 * 1024)),
        )
        .route("/logs/deleted", get(logs::deleted))
        .route("/logs/deleted/restore", post(logs::restore))
        .route("/logs/{id}", get(logs::read).patch(logs::update).delete(logs::delete))
        .route("/goals/daily", post(create_goal))
        // The same place in the address holds a username for GET and an ID for changes.
        .route("/goals/daily/{id}", get(daily_goals).patch(update_goal).delete(delete_goal))
        .route("/goals/long-term", post(create_long_term_goal))
        .route(
            "/goals/long-term/{id}",
            get(long_term_goals).patch(update_long_term_goal).delete(delete_long_term_goal),
        )
        .route("/goals/forecasts", get(forecasts::list).post(forecasts::create))
        .route("/goals/forecasts/target-availability", get(forecasts::availability))
        .route("/goals/forecasts/preview", post(forecasts::preview))
        .route("/goals/forecasts/{id}", patch(forecasts::update).delete(forecasts::delete))
        .route("/notifications/summary", get(notifications::summary))
        .route("/notifications/list", get(notifications::list))
        .route("/notifications/read", patch(notifications::read))
        .route("/notifications/unread", patch(notifications::unread))
        .route("/notifications/{id}", delete(notifications::delete))
        .route("/tags", post(tags::create))
        .route("/tags/{id}", patch(tags::update).delete(tags::delete))
        .route("/tags/user/{name}", get(tags::list))
        .route("/media/search", get(media::search))
        .route("/media/matches", get(media::matches))
        .route("/media/sources/check", get(media::check_sources))
        .route("/media/browse", get(discover::browse))
        .route("/media/browse/anilist/{type}", get(anilist_browse::browse))
        .route("/media/browse/anilist/{type}/options", get(anilist_browse::list_options))
        .route("/media/browse/vns", get(vn_browse::browse))
        .route("/media/browse/vns/options", get(vn_browse::list_options))
        .route("/media/multi-search", get(media::search_all))
        .route("/media/youtube/video", get(media::youtube_video))
        .route("/media/youtube/playlist", get(media::youtube_playlist))
        .route("/media/utils/avgcolor", get(media::average_color))
        .route("/media/utils/card-image", get(media::card_image))
        .route("/media/utils/link", get(media::link))
        .route("/media/utils/kept-cover", get(media::kept_cover))
        .route("/releases/watch", get(release_alerts::watch))
        .route("/media/covers/kept", get(media::kept_covers))
        .route("/media/{type}/{id}", get(media::read))
        .route("/media/{type}/{id}/update", get(media::preview_update).post(media::save_update))
        .route("/own-titles", post(media::add_own_title))
        .route("/own-titles/{id}", put(media::change_own_title).delete(media::delete_own_title))
        .route("/media/{type}/{id}/related", get(media::related))
        .route("/makers/{id}", get(media::works))
        .route("/makers/{id}/preview", get(media::maker_preview))
        .route("/makers/{id}/favorite", put(media::add_favorite_maker).delete(media::remove_favorite_maker))
        .route("/media/{type}/{id}/voices", get(media::voices))
        .route("/media/{type}/{id}/actors", get(media::actors))
        .route("/media/{type}/{id}/characters", get(media::characters))
        .route("/media/{type}/{id}/characters/{character}/favorite", put(media::pin_character))
        .route("/media/{type}/{id}/nicknames", put(media::set_nicknames))
        .route(
            "/media/{type}/{id}/cover",
            put(media::set_cover)
                .patch(media::mark_cover)
                .delete(media::reset_cover)
                .layer(DefaultBodyLimit::max(uploads::MAX_BYTES)),
        )
        .route("/media-recommendations/level", get(discover::level))
        .route("/media-recommendations/level/dismissals", post(discover::hide))
        .route("/media-recommendations/level/dismissals/{type}/{id}", delete(discover::show_again))
        .route("/media-recommendations/taste", get(discover::taste))
        .route("/vn-routes/media/{id}", get(vn_routes::routes).post(vn_routes::add_route))
        .route("/vn-routes/media/{id}/order", put(vn_routes::set_order))
        .route("/vn-routes/media/{id}/endings", get(vn_routes::endings).post(vn_routes::add_ending))
        .route("/vn-routes/endings/{id}", delete(vn_routes::delete_ending))
        .route("/vn-routes/{id}", patch(vn_routes::update_route).delete(vn_routes::delete_route))
        .route("/vn-routes/{id}/completion", put(vn_routes::finish).delete(vn_routes::unfinish))
        .route("/lists", get(lists::browse).post(lists::create))
        .route("/lists/mine", get(lists::mine))
        .route("/lists/genres", get(lists::genres))
        .route("/lists/user/{name}", get(lists::of_user))
        .route("/lists/{id}", get(lists::read).put(lists::update).delete(lists::delete))
        .route("/lists/{id}/entries", post(lists::add_entry))
        .route("/lists/{id}/entries/{type}/{media}", delete(lists::remove_entry))
        .route("/texthooker/recent", get(texthooker::recent))
        .route("/texthooker/blank", post(texthooker::create))
        .route("/texthooker/room/{id}/exists", get(texthooker::room_exists))
        .route("/texthooker/{id}", get(texthooker::read).patch(texthooker::update).delete(texthooker::delete))
        .route("/texthooker/{id}/timer", patch(texthooker::set_timer))
        .route("/texthooker/{id}/lines", post(texthooker::add_lines).delete(texthooker::delete_lines))
        .route("/texthooker/{id}/lines/all", delete(texthooker::clear))
        .route("/texthooker/{id}/history", post(texthooker::add_history))
        .route("/phone", get(devices::access).put(devices::set_access))
        .route("/phone/code", post(devices::create_code))
        .route("/phone/{id}", delete(devices::remove_phone))
        .route("/phone/session", post(devices::pair).delete(devices::leave))
        .route("/problems", get(problems::read).post(problems::add))
        .merge(page_links::routes())
        .route("/anki", get(anki::overview))
        .route("/anki/auto-log", put(anki_log::switch))
        .route("/anki/decks", post(anki::attach))
        .route("/anki/words", get(known_words::report))
        .route("/anki/decks/{id}/fields", get(known_words::fields))
        .route("/anki/decks/{id}/words", put(known_words::choose))
        .route("/anki/decks/{id}", patch(anki::update).delete(anki::detach))
        .route("/quiz/decks", get(quizzes::decks).post(quizzes::create_deck).layer(DefaultBodyLimit::max(MAX_QUIZ_BYTES)))
        .route(
            "/quiz/decks/{id}",
            get(quizzes::deck)
                .patch(quizzes::update_deck)
                .delete(quizzes::delete_deck)
                .layer(DefaultBodyLimit::max(MAX_QUIZ_BYTES)),
        )
        .route(
            "/quiz/decks/{id}/files/{name}",
            get(quizzes::file).put(quizzes::add_audio).layer(DefaultBodyLimit::max(MAX_QUIZ_BYTES)),
        )
        .route("/quiz/skills", get(quizzes::skills))
        .route("/quiz/cards", get(quizzes::cards))
        .route("/quiz/images", post(quizzes::add_image).layer(DefaultBodyLimit::max(MAX_QUIZ_BYTES)))
        .route("/quiz/reports", get(quizzes::reports).post(quizzes::add_report).layer(DefaultBodyLimit::max(MAX_QUIZ_BYTES)))
        .route("/quiz/reports/{id}", delete(quizzes::delete_report).patch(quizzes::correct_report))
        .route("/quiz/mistakes", get(quizzes::mistakes))
        .route("/quiz/plan", get(quizzes::plan).put(quizzes::set_plan))
        .route("/quiz/papers", get(quizzes::papers).post(quizzes::import_papers).layer(DefaultBodyLimit::max(MAX_QUIZ_BYTES)))
        .route("/quiz/papers/{id}", get(quizzes::paper).delete(quizzes::delete_paper))
        .route("/quiz/problems", get(quizzes::problems))
        .route("/quiz/tests", get(quizzes::tests))
        .route("/quiz/conquest", get(quizzes::conquest))
        .route("/quiz/conquests", get(quizzes::conquests))
        .route("/quiz/reviews", get(quizzes::reviews))
        .route("/quiz/stats", get(quizzes::stats))
        .route("/quiz/times", get(quizzes::times))
        .route("/quiz/time", get(quizzes::time).post(quizzes::mark_logged))
        .route("/quiz/anki", get(quizzes::anki_places))
        .route("/quiz/anki/notes", get(quizzes::anki_notes))
        .route("/quiz/anki/files/{name}", get(quizzes::anki_file))
        .route("/quiz/channels/{channel}/anki", get(quizzes::anki_target).put(quizzes::set_anki_target))
        .route(
            "/quiz/channels/{channel}/anki/cards",
            post(quizzes::add_to_anki).layer(DefaultBodyLimit::max(MAX_QUIZ_BYTES)),
        )
        .merge(game_pictures::routes())
        .merge(saved_lines::routes())
        .merge(story_moments::routes())
        .merge(note_pages::routes())
        .merge(series::routes())
        .route("/pinned-log", get(pinned_log::read).delete(pinned_log::unpin))
        .route("/pinned-log/{id}", put(pinned_log::pin))
        .fallback(missing)
        .method_not_allowed_fallback(missing)
}

/// Serves the built frontend. File names contain a hash, so browsers can keep them.
fn frontend(folder: PathBuf) -> Router<App> {
    let keep = SetResponseHeaderLayer::overriding(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=31536000, immutable"),
    );
    let refresh = SetResponseHeaderLayer::if_not_present(
        header::CACHE_CONTROL,
        HeaderValue::from_static("no-cache, no-store, must-revalidate"),
    );
    Router::new()
        .nest_service("/assets", tower::ServiceBuilder::new().layer(keep).service(ServeDir::new(folder.join("assets"))))
        .fallback_service(
            tower::ServiceBuilder::new()
                .layer(refresh)
                .service(ServeDir::new(&folder).fallback(ServeFile::new(folder.join("index.html")))),
        )
}

/// The API with its images and the live rooms. Only the computer gets the routes of programs and
/// backups.
fn services(app: &App, on_computer: bool) -> Router<App> {
    let api = if on_computer {
        api()
            .merge(programs::routes())
            .merge(breaks::routes())
            .merge(transfer::routes())
            .merge(sync::routes())
            .merge(whats_new::routes())
            .merge(settings_file::routes())
    } else {
        api()
    };
    let store = app.store.clone();
    let calendar = move || {
        let store = store.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        (user::day_rule(&store), goals::week_starts_on(&store))
    };
    let own = app.clone();
    let before_many = move |logs| own.back_up_before(&own.store(), logs);
    let folder = app.uploads.clone();
    let save_picture = move |bytes: &[u8]| uploads::save_photo(&folder, "exercise", bytes);
    let own = app.clone();
    let quizzes = move || crate::quiz_skills::answers(&own.store());
    Router::new().merge(images(&app.uploads)).nest("/api", api.merge(app.stem.routes(calendar, before_many, save_picture, quizzes)))
}

pub fn router(app: App, frontend_folder: Option<PathBuf>) -> Router {
    let mut router = services(&app, true);
    if let Some(folder) = frontend_folder {
        router = router.merge(frontend(folder));
    }
    router
        .layer(DefaultBodyLimit::max(2 * 1024 * 1024))
        .layer(app.socket_layer.clone())
        .layer(from_fn(only_local_pages))
        .with_state(app)
}

/// The server for the browsers of phones. It needs a paired phone for everything but the frontend.
pub fn phone_router(app: App) -> Router {
    let router = services(&app, false);
    let router = match &app.frontend {
        Some(folder) => router.merge(frontend(folder.to_path_buf())),
        None => router.fallback(missing),
    };
    router
        .layer(DefaultBodyLimit::max(2 * 1024 * 1024))
        .layer(app.socket_layer.clone())
        .layer(from_fn_with_state(app.clone(), devices::only_paired))
        .with_state(app)
}
