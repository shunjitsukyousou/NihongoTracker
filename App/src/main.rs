// The release build has no console window on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock, PoisonError};
use std::{env, fs};

use nihongotracker::{paths, problems};
use nihongotracker::server::{self, Options, Running};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::{Mutex, Notify};
use url::Url;

const WINDOW: &str = "main";
/// The phone and the browser extension find the app at this port.
const PREFERRED_PORT: u16 = 3000;
/// A release build sets these. A build without a key has no updates.
const UPDATE_KEY: Option<&str> = option_env!("NT_UPDATE_PUBKEY");
const UPDATE_URL: &str = match option_env!("NT_UPDATE_URL") {
    Some(url) => url,
    None => "https://github.com/shunjitsukyousou/NihongoTracker/releases/download/desktop-latest/latest.json",
};

const SETTINGS_TEMPLATE: &str = "# NihongoTracker settings. Remove the # at the start of a line to use it.
# Save this file and open the app again to apply changes.

# More results in game search: https://api-docs.igdb.com/#account-creation
# IGDB_CLIENT_ID=
# IGDB_CLIENT_SECRET=

# Optional. YouTube links work without a key. The key is a last fallback when YouTube does not answer.
# https://console.cloud.google.com/apis/library/youtube.googleapis.com
# YOUTUBE_API_KEY=

# Adds Google Books to the book search. Without a key, the search uses Open Library.
# https://console.cloud.google.com/apis/library/books.googleapis.com
# GOOGLE_BOOKS_API_KEY=
";

/// Exists after a crash until the next start.
const CRASH_FILE: &str = "crash.txt";

/// The origin of the local server, such as `http://127.0.0.1:3000`.
static APP_ORIGIN: OnceLock<String> = OnceLock::new();

/// The running server. It is empty before the start and after the stop.
struct Server(Mutex<Option<Running>>);

/// Set when the user opens the app while the closed one still stops. The app then starts again.
#[derive(Default)]
struct Reopen {
    is_wanted: AtomicBool,
    skip_last_sync: std::sync::Mutex<Option<Arc<Notify>>>,
}

fn reopen(app: &AppHandle) {
    let reopen = app.state::<Reopen>();
    reopen.is_wanted.store(true, Ordering::SeqCst);
    let skip = reopen.skip_last_sync.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some(skip) = skip.as_ref() {
        skip.notify_one();
    }
}

fn settings_file() -> PathBuf {
    paths::data_folder().join("settings.txt")
}

/// Copies the settings file into the environment. Values that the environment already has win.
fn load_settings(file: &Path) {
    let Ok(text) = fs::read_to_string(file) else { return };
    for line in text.lines() {
        let line = line.trim();
        if line.starts_with('#') {
            continue;
        }
        let Some((name, value)) = line.split_once('=') else { continue };
        let (name, value) = (name.trim(), value.trim().trim_matches('"'));
        if !name.is_empty() && !value.is_empty() && env::var_os(name).is_none() {
            // Safe here: no other thread runs yet.
            env::set_var(name, value);
        }
    }
}

/// Records a crash. The release build ends at once after a panic and has no console, so without this
/// the window only goes away.
fn watch_crashes() {
    let folder = paths::data_folder();
    let _ = fs::create_dir_all(&folder);
    problems::keep_in(&folder);
    let default = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        default(info);
        // A debug build continues after a panic in a request.
        if cfg!(panic = "abort") {
            let _ = fs::write(folder.join(CRASH_FILE), info.to_string());
        }
        problems::report(format!("Crash: {info}"));
    }));
}

fn show_last_crash(app: &AppHandle) {
    let folder = paths::data_folder();
    if fs::remove_file(folder.join(CRASH_FILE)).is_ok() {
        let message = format!(
            "NihongoTracker closed because of an error the last time.\n\nThe details are in {}.",
            folder.join("errors.log").display()
        );
        show_message(app, MessageDialogKind::Warning, &message);
    }
}

fn is_app_url(url: &Url) -> bool {
    APP_ORIGIN.get().is_some_and(|origin| url.origin().ascii_serialization() == *origin)
}

/// The loading page that Tauri serves from the program.
fn is_loading_page(url: &Url) -> bool {
    matches!(url.scheme(), "tauri") || url.host_str() == Some("tauri.localhost")
}

fn open_outside(app: &AppHandle, url: &Url) {
    if matches!(url.scheme(), "http" | "https") {
        if let Err(error) = app.opener().open_url(url.as_str(), None::<&str>) {
            problems::report(format!("The browser did not open {url}: {error}"));
        }
    }
}

fn frontend_folder(app: &AppHandle) -> Option<PathBuf> {
    let bundled = app.path().resource_dir().ok().map(|folder| folder.join("frontend"));
    if let Some(folder) = bundled.filter(|folder| folder.join("index.html").is_file()) {
        return Some(folder);
    }
    // `cargo run` uses the frontend build of the repository.
    let repository = Path::new(env!("CARGO_MANIFEST_DIR")).join("../Frontend/dist");
    repository.join("index.html").is_file().then_some(repository)
}

fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(WINDOW)
}

fn create_window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let for_navigation = app.clone();
    let for_new_window = app.clone();
    WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::App("index.html".into()))
        .title("NihongoTracker")
        .inner_size(1280.0, 860.0)
        .min_inner_size(420.0, 480.0)
        .zoom_hotkeys_enabled(true)
        .on_navigation(move |url| {
            if is_app_url(url) || is_loading_page(url) {
                return true;
            }
            open_outside(&for_navigation, url);
            false
        })
        .on_new_window(move |url, _features| {
            if is_app_url(&url) {
                return NewWindowResponse::Allow;
            }
            open_outside(&for_new_window, &url);
            NewWindowResponse::Deny
        })
        .build()
}

fn create_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let file = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &MenuItem::with_id(app, "settings", "Settings file", true, None::<&str>)?,
            &MenuItem::with_id(app, "data", "Data folder", true, None::<&str>)?,
            &MenuItem::with_id(app, "updates", "Check for updates", true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, Some("Quit"))?,
        ],
    )?;
    let edit = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;
    let view = Submenu::with_items(
        app,
        "View",
        true,
        &[
            &MenuItem::with_id(app, "back", "Back", true, Some("Alt+Left"))?,
            &MenuItem::with_id(app, "forward", "Forward", true, Some("Alt+Right"))?,
            &MenuItem::with_id(app, "reload", "Reload", true, Some("CmdOrCtrl+R"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::fullscreen(app, None)?,
            &MenuItem::with_id(app, "devtools", "Developer tools", true, Some("CmdOrCtrl+Shift+I"))?,
        ],
    )?;
    Menu::with_items(app, &[&file, &edit, &view])
}

fn on_menu(app: &AppHandle, id: &str) {
    let window = main_window(app);
    match id {
        "settings" => {
            let file = settings_file();
            if !file.exists() {
                let text = if cfg!(windows) { SETTINGS_TEMPLATE.replace('\n', "\r\n") } else { SETTINGS_TEMPLATE.into() };
                let _ = fs::write(&file, text);
            }
            let _ = app.opener().open_path(file.to_string_lossy(), None::<&str>);
        }
        "data" => {
            let _ = app.opener().open_path(paths::data_folder().to_string_lossy(), None::<&str>);
        }
        "updates" => {
            let app = app.clone();
            tauri::async_runtime::spawn(async move { check_for_updates(&app, true).await });
        }
        "back" => {
            if let Some(window) = window {
                let _ = window.eval("history.back()");
            }
        }
        "forward" => {
            if let Some(window) = window {
                let _ = window.eval("history.forward()");
            }
        }
        "reload" => {
            if let Some(window) = window {
                let _ = window.reload();
            }
        }
        "devtools" => {
            if let Some(window) = window {
                window.open_devtools();
            }
        }
        _ => {}
    }
}

fn show_message(app: &AppHandle, kind: MessageDialogKind, message: &str) {
    app.dialog().message(message).title("NihongoTracker").kind(kind).blocking_show();
}

fn ask(app: &AppHandle, message: &str, yes: &str, no: &str) -> bool {
    app.dialog()
        .message(message)
        .title("NihongoTracker")
        .buttons(MessageDialogButtons::OkCancelCustom(yes.into(), no.into()))
        .blocking_show()
}

/// The page origin includes the port. The saved settings of the window, the browser extension
/// and a phone on a USB cable need `PREFERRED_PORT`, so another port is used only on request.
async fn start_server(app: &AppHandle, any_free_port: bool) {
    if !any_free_port && std::net::TcpListener::bind(("127.0.0.1", PREFERRED_PORT)).is_err() {
        let message = format!(
            "Another program uses port {PREFERRED_PORT}.\n\nClose it and try again, or use another port for now. \
             On another port, the theme starts empty, and the texthooker, the browser extension, \
             and a phone on a USB cable cannot connect."
        );
        let again = ask(app, &message, "Try again", "Use another port");
        return Box::pin(start_server(app, !again)).await;
    }
    let options = Options {
        host: "127.0.0.1".into(),
        port: PREFERRED_PORT,
        any_free_port,
        frontend: frontend_folder(app),
    };
    match server::start(options).await {
        Ok(running) => {
            let url = running.url();
            let _ = APP_ORIGIN.set(url.clone());
            *app.state::<Server>().0.lock().await = Some(running);
            if let (Some(window), Ok(url)) = (main_window(app), Url::parse(&url)) {
                let _ = window.navigate(url);
            }
            check_for_updates(app, false).await;
        }
        Err(error) => {
            let message = format!("NihongoTracker could not start.\n\n{error}");
            if ask(app, &message, "Try again", "Quit") {
                Box::pin(start_server(app, any_free_port)).await;
            } else {
                app.exit(1);
            }
        }
    }
}

/// Stops the server so that the database closes before the program ends.
async fn stop_server(app: &AppHandle) {
    let running = app.state::<Server>().0.lock().await.take();
    if let Some(running) = running {
        let reopen = app.state::<Reopen>();
        *reopen.skip_last_sync.lock().unwrap_or_else(PoisonError::into_inner) = Some(running.skip_last_sync.clone());
        if reopen.is_wanted.load(Ordering::SeqCst) {
            running.skip_last_sync.notify_one();
        }
        running.stop().await;
    }
}

async fn check_for_updates(app: &AppHandle, asked: bool) {
    use tauri_plugin_updater::UpdaterExt;

    if UPDATE_KEY.is_none() {
        if asked {
            show_message(app, MessageDialogKind::Info, "This build has no updates. Builds from GitHub Releases update themselves.");
        }
        return;
    }
    let check = async {
        let endpoint = Url::parse(UPDATE_URL).map_err(|error| error.to_string())?;
        let updater = app.updater_builder().endpoints(vec![endpoint]).and_then(|builder| builder.build());
        updater.map_err(|error| error.to_string())?.check().await.map_err(|error| error.to_string())
    };
    let update = match check.await {
        Ok(Some(update)) => update,
        Ok(None) => {
            if asked {
                show_message(app, MessageDialogKind::Info, "NihongoTracker is up to date.");
            }
            return;
        }
        Err(error) => {
            if asked {
                show_message(app, MessageDialogKind::Error, &format!("The update check failed.\n\n{error}"));
            }
            return;
        }
    };
    let question = format!(
        "NihongoTracker {} is available. You have {}.\n\nInstall it now? The app closes and opens again.",
        update.version, update.current_version
    );
    if !ask(app, &question, "Install", "Later") {
        return;
    }
    let bytes = match update.download(|_, _| {}, || {}).await {
        Ok(bytes) => bytes,
        Err(error) => {
            show_message(app, MessageDialogKind::Error, &format!("The download failed.\n\n{error}"));
            return;
        }
    };
    stop_server(app).await;
    // On Windows the installer closes this program and opens the new version.
    if let Err(error) = update.install(bytes) {
        show_message(app, MessageDialogKind::Error, &format!("The update failed.\n\n{error}"));
    }
    app.restart();
}

fn main() {
    watch_crashes();
    load_settings(&settings_file());

    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _arguments, _folder| {
            if let Some(window) = main_window(app) {
                let _ = window.unminimize();
                let _ = window.set_focus();
            } else {
                reopen(app);
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        // The script of the plugin takes each click on a link and needs a permission that the pages do
        // not have. Without the script, the click comes to `on_new_window`.
        .plugin(tauri_plugin_opener::Builder::new().open_js_links_on_click(false).build());
    if let Some(key) = UPDATE_KEY {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().pubkey(key).build());
    }

    let app = builder
        .manage(Server(Mutex::new(None)))
        .manage(Reopen::default())
        .menu(create_menu)
        .on_menu_event(|app, event| on_menu(app, event.id().as_ref()))
        .setup(|app| {
            create_window(app.handle())?;
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                show_last_crash(&handle);
                start_server(&handle, false).await;
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("The app could not start");

    app.run(|app, event| {
        if let RunEvent::ExitRequested { api, .. } = event {
            let is_running = app.state::<Server>().0.try_lock().map_or(true, |server| server.is_some());
            if is_running {
                api.prevent_exit();
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    stop_server(&app).await;
                    if app.state::<Reopen>().is_wanted.load(Ordering::SeqCst) {
                        app.request_restart();
                    } else {
                        app.exit(0);
                    }
                });
            }
        }
    });
}
