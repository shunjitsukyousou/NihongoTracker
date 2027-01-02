//! Starts the whole server. The command-line program and the desktop app share this code.
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use std::{env, fs};

use tokio::sync::oneshot;
use tokio::task::JoinHandle;

use crate::api::{router, App, DEFAULT_PHONE_PORT};
use crate::catalogue::Catalogue;
use crate::kept_answers::KeptAnswers;
use crate::known_words::KnownWords;
use crate::notices::Notifier;
use crate::settings_file::SettingsFile;
use crate::page_links::BrowserLinks;
use crate::small_window::SmallWindow;
use crate::sources::Config;
use crate::stem::Stem;
use crate::store::{Kind, Store};
use crate::timer_mark::TimerMark;
use crate::{backup, data_move, paths, problems, reading_titles, user, whats_new};

/// Reads a setting from the environment. Empty values count as missing.
pub fn setting(name: &str) -> Option<String> {
    env::var(name).ok().map(|value| value.trim().to_string()).filter(|value| !value.is_empty())
}

pub struct Options {
    pub host: String,
    pub port: u16,
    /// Use a free port when `port` is in use, instead of failing.
    pub any_free_port: bool,
    pub frontend: Option<PathBuf>,
    /// Shows messages of the operating system.
    pub notifier: Option<Notifier>,
    /// The small window of the timer.
    pub small_window: Option<Arc<dyn SmallWindow>>,
    /// Shows the pages for the links of the browser.
    pub browser_links: Option<BrowserLinks>,
    /// The file that the settings page changes. Without it, the settings come only from the environment.
    pub settings: Option<Arc<SettingsFile>>,
    /// Stops the program and starts it again.
    pub restart: Option<Restart>,
}

pub type Restart = Arc<dyn Fn() + Send + Sync>;

impl Options {
    /// The options from `HOST`, `PORT`, and `FRONTEND_PATH`.
    pub fn from_env() -> Self {
        Self {
            host: setting("HOST").unwrap_or_else(|| "127.0.0.1".into()),
            port: setting("PORT").and_then(|port| port.parse().ok()).unwrap_or(3000),
            any_free_port: false,
            frontend: setting("FRONTEND_PATH").map(PathBuf::from),
            notifier: None,
            small_window: None,
            browser_links: None,
            settings: None,
            restart: None,
        }
    }
}

/// A server that runs in the background until `stop`.
pub struct Running {
    pub address: SocketAddr,
    pub folder: PathBuf,
    pub database: PathBuf,
    /// An update brought changes that the owner did not see on this computer yet.
    pub has_news: bool,
    app: App,
    stop: oneshot::Sender<()>,
    task: JoinHandle<()>,
}

impl Running {
    pub fn url(&self) -> String {
        format!("http://{}", self.address)
    }

    /// The done part of all goals of today, from 0 to 1. `None` without such a goal.
    pub async fn progress_today(&self) -> Option<f64> {
        let app = self.app.clone();
        tokio::task::spawn_blocking(move || app.progress_today()).await.unwrap_or(None)
    }

    /// Stops the server and waits until the database is closed.
    pub async fn stop(self) {
        let _ = self.stop.send(());
        let _ = self.task.await;
    }

    /// Waits until the server stops by itself.
    pub async fn wait(&mut self) {
        let _ = (&mut self.task).await;
    }
}

pub async fn start(options: Options) -> Result<Running, String> {
    let folder = match options.settings.clone() {
        // A copy of the data can take a while.
        Some(file) => tokio::task::spawn_blocking(move || data_move::run(&file, paths::data_folder()))
            .await
            .map_err(|error| format!("The move of the data stopped: {error}"))?,
        None => paths::data_folder(),
    };
    fs::create_dir_all(&folder).map_err(|error| format!("Cannot create {}: {error}", folder.display()))?;
    problems::keep_in(&folder);
    let database = folder.join("nihongotracker.db");
    backup::before_update(&folder)
        .map_err(|error| format!("Cannot make a backup before the update, so the data stays as it was: {error}"))?;
    let mut store = Store::open(&database).map_err(|error| format!("Cannot open the database: {error}"))?;
    let is_first_start = store.documents(Kind::User).next().is_none();
    user::ensure_owner(&mut store, setting("LOCAL_USERNAME")).map_err(|error| error.to_string())?;
    match iana_time_zone::get_timezone() {
        Ok(zone) => user::take_time_zone(&mut store, &zone, chrono::Utc::now()).map_err(|error| error.to_string())?,
        Err(error) => problems::report(format!("Could not read the time zone of the computer: {error}")),
    }
    reading_titles::add_missing(&mut store).map_err(|error| error.to_string())?;
    // Nothing is new for somebody who never had an older version.
    if is_first_start {
        whats_new::mark_seen(&mut store, problems::version()).map_err(|error| error.to_string())?;
    }
    let has_news = whats_new::has_news(&store, problems::version());
    let stem = Stem::open(&folder).map_err(|error| format!("Cannot open the STEM database: {error}"))?;

    let host = options.host.as_str();
    let listener = match tokio::net::TcpListener::bind((host, options.port)).await {
        Ok(listener) => listener,
        Err(_) if options.any_free_port => tokio::net::TcpListener::bind((host, 0))
            .await
            .map_err(|error| format!("Cannot open a port: {error}"))?,
        Err(error) => return Err(format!("Port {} is not available: {error}", options.port)),
    };
    let address = listener.local_addr().map_err(|error| error.to_string())?;

    let catalogue = Catalogue::open(&folder.join("cache").join("catalogue.db"));
    let phone_port = setting("PHONE_PORT").and_then(|port| port.parse().ok()).unwrap_or(DEFAULT_PHONE_PORT);
    let app = App::new(store, folder.join("uploads"), Config::from_env(), catalogue)
        .with_stem(stem)
        .with_kept_answers(KeptAnswers::open(&folder.join("cache").join("details.db")))
        .with_known_words(KnownWords::open(&folder.join("cache").join("words.db")))
        .with_timer_mark(TimerMark::open(&folder, chrono::Utc::now()))
        .with_version(problems::version().map(String::from))
        .with_phone_port(phone_port)
        .with_notifier(options.notifier)
        .with_small_window(options.small_window)
        .with_browser_links(options.browser_links)
        .with_settings_file(options.settings, options.restart)
        .with_frontend(options.frontend.clone());
    app.resume_phone_access().await;
    app.start_background_work(setting("MEDIA_CACHE_ENABLED").is_none_or(|value| !value.eq_ignore_ascii_case("false")));

    let (stop, stopped) = oneshot::channel::<()>();
    let (routes, own) = (router(app.clone(), options.frontend), app.clone());
    let task = tokio::spawn(async move {
        let result = axum::serve(listener, routes)
            .with_graceful_shutdown(async move {
                let _ = stopped.await;
            })
            .await;
        if let Err(error) = result {
            crate::problems::report(format!("The server stopped: {error}"));
        }
        app.close().await;
    });
    Ok(Running { address, folder, database, has_news, app: own, stop, task })
}
