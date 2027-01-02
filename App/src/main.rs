// The release build has no console window on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod background;
mod notices;
mod small_window;
mod taskbar;

use std::path::{Path, PathBuf};
use std::sync::{Arc, OnceLock, PoisonError};
use std::time::{Duration, SystemTime};
use std::fs;

use nihongotracker::page_links::{self, BrowserLinks};
use nihongotracker::{paths, problems};
use nihongotracker::server::{self, Options, Running};
use nihongotracker::settings_file::SettingsFile;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::Mutex;
use url::Url;

const WINDOW: &str = "main";
/// The phone and the texthooker find the app at this port.
const PREFERRED_PORT: u16 = 3000;
/// A release build sets these. A build without a key has no updates.
const UPDATE_KEY: Option<&str> = option_env!("NT_UPDATE_PUBKEY");
const UPDATE_URL: &str = match option_env!("NT_UPDATE_URL") {
    Some(url) => url,
    None => "https://github.com/shunjitsukyousou/NihongoTracker/releases/download/desktop-latest/latest.json",
};

/// Exists after a crash until the next start.
const CRASH_FILE: &str = "crash.txt";

/// The origin of the local server, such as `http://127.0.0.1:3000`.
static APP_ORIGIN: OnceLock<String> = OnceLock::new();
/// The first page of the window. After a start with the computer, the window opens much later.
static START_PAGE: OnceLock<Url> = OnceLock::new();

/// The running server. It is empty before the start and after the stop.
struct Server(Mutex<Option<Running>>);

/// The app can run for days, so it looks for updates again after this time.
const UPDATE_PAUSE: Duration = Duration::from_secs(24 * 60 * 60);
/// Windows ends a program that takes longer than 5 seconds when the computer shuts down.
const LAST_STOP: Duration = Duration::from_secs(4);

/// The time of the last check for updates.
#[derive(Default)]
struct UpdateCheck(std::sync::Mutex<Option<SystemTime>>);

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
            // The folder is another one after a move of the data.
            let _ = fs::write(paths::data_folder().join(CRASH_FILE), info.to_string());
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
        // Without the mark, the browser extension sends the page of a source back to the app.
        let address = page_links::to_site(url.as_str()).unwrap_or_else(|| url.to_string());
        if let Err(error) = app.opener().open_url(address, None::<&str>) {
            problems::report(format!("The browser did not open {url}: {error}"));
        }
    }
}

/// Opens a page of the app in the main window, and each other page in the browser.
fn open_link(app: &AppHandle, url: &Url) {
    if is_app_url(url) {
        background::show_page(app, url.clone());
    } else {
        open_outside(app, url);
    }
}

/// Opens a page without a reload, so an open form can ask before it goes away.
fn go_to(window: &WebviewWindow, url: &Url) {
    let path = serde_json::json!(&url[url::Position::BeforePath..]);
    let _ = window.eval(format!("(window.openPage ?? ((path) => location.assign(path)))({path})"));
}

/// A folder of the installed app with a file that it must have. `cargo run` uses the folder of the repository.
fn resource_folder(app: &AppHandle, name: &str, repository: &str, file: &str) -> Option<PathBuf> {
    let bundled = app.path().resource_dir().ok().map(|folder| folder.join(name));
    let own = Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join(repository);
    bundled.into_iter().chain([own]).find(|folder| folder.join(file).is_file())
}

fn frontend_folder(app: &AppHandle) -> Option<PathBuf> {
    resource_folder(app, "frontend", "Frontend/dist", "index.html")
}

/// Opens the pages that the browser extension asks for.
fn browser_links(app: &AppHandle) -> Option<BrowserLinks> {
    let extension = resource_folder(app, "extension", "Extension", "manifest.json")?;
    let app = app.clone();
    let show = move |page: &str| {
        if let Some(url) = START_PAGE.get().and_then(|start| start.join(page).ok()) {
            background::show_page(&app, url);
        }
    };
    Some(BrowserLinks { show: Arc::new(show), extension })
}

fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(WINDOW)
}

/// Creates the main window with a page of the app, or with Home.
fn create_window(app: &AppHandle, page: Option<Url>) -> tauri::Result<WebviewWindow> {
    let for_navigation = app.clone();
    let for_new_window = app.clone();
    let started = START_PAGE.get().cloned();
    let page = page.or_else(|| started.clone()).map_or_else(|| WebviewUrl::App("index.html".into()), WebviewUrl::External);
    let builder = WebviewWindowBuilder::new(app, WINDOW, page);
    // macOS has one menu for the whole app. On the other systems, a menu of the app would also be in
    // the small window.
    #[cfg(not(target_os = "macos"))]
    let builder = builder.menu(app.state::<MainMenu>().0.clone());
    let window = builder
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
            if small_window::is_page(&url) {
                small_window::show(&for_new_window);
                return NewWindowResponse::Deny;
            }
            if is_app_url(&url) {
                return NewWindowResponse::Allow;
            }
            open_outside(&for_new_window, &url);
            NewWindowResponse::Deny
        })
        .build()?;
    // The server can start while the window opens. It then found no window to move to its page.
    if let (None, Some(url)) = (started, START_PAGE.get().cloned()) {
        let _ = window.navigate(url);
    }
    Ok(window)
}

struct MainMenu(Menu<tauri::Wry>);

fn create_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let start = CheckMenuItem::with_id(app, "start", background::START_LABEL, true, false, None::<&str>)?;
    let file = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &MenuItem::with_id(app, "settings", "Settings file", true, None::<&str>)?,
            &MenuItem::with_id(app, "data", "Data folder", true, None::<&str>)?,
            &MenuItem::with_id(app, "updates", "Check for updates", true, None::<&str>)?,
            &start,
            &PredefinedMenuItem::separator(app)?,
            // The predefined item ends the program on Windows before the server stops.
            &MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?,
        ],
    )?;
    background::keep_start_item(app, start);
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
            &MenuItem::with_id(app, "timer", background::TIMER_LABEL, true, None::<&str>)?,
            &PredefinedMenuItem::fullscreen(app, None)?,
            &MenuItem::with_id(app, "devtools", "Developer tools", true, Some("CmdOrCtrl+Shift+I"))?,
        ],
    )?;
    Menu::with_items(app, &[&file, &edit, &view])
}

fn on_menu(app: &AppHandle, id: &str) {
    let window = main_window(app);
    match id {
        "open" => background::show_window(app),
        "start" => background::toggle_start(app),
        "timer" => small_window::toggle(app),
        "quit" => background::quit(app),
        "settings" => {
            let settings = app.state::<Arc<SettingsFile>>();
            match settings.make() {
                Ok(file) => drop(app.opener().open_path(file.to_string_lossy(), None::<&str>)),
                Err(error) => problems::report(format!("Could not write the settings file: {error}")),
            }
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

/// The page origin includes the port. The saved settings of the window, the texthooker,
/// and a phone on a USB cable need `PREFERRED_PORT`, so another port is used only on request.
async fn start_server(app: &AppHandle, any_free_port: bool) {
    if !any_free_port && std::net::TcpListener::bind(("127.0.0.1", PREFERRED_PORT)).is_err() {
        let message = format!(
            "Another program uses port {PREFERRED_PORT}.\n\nClose it and try again, or use another port for now. \
             On another port, the choices of this window (such as the keyboard shortcuts) start empty, and the texthooker \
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
        notifier: Some(notices::notifier(app)),
        small_window: Some(small_window::for_server(app)),
        browser_links: browser_links(app),
        settings: Some(app.state::<Arc<SettingsFile>>().inner().clone()),
        restart: Some(Arc::new({
            let app = app.clone();
            move || background::restart(&app)
        })),
    };
    match server::start(options).await {
        Ok(running) => {
            let (url, has_news) = (running.url(), running.has_news);
            let page = if has_news { format!("{url}/whats-new") } else { url.clone() };
            let _ = APP_ORIGIN.set(url);
            *app.state::<Server>().0.lock().await = Some(running);
            if let Ok(page) = Url::parse(&page) {
                let _ = START_PAGE.set(page.clone());
                if let Some(window) = main_window(app) {
                    let _ = window.navigate(page);
                }
            }
            check_for_updates_when_due(app).await;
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
        running.stop().await;
    }
}

/// Checks at most once a day, and only while the user sees the app, so no question appears over a game.
async fn check_for_updates_when_due(app: &AppHandle) {
    let is_focused = main_window(app).is_some_and(|window| window.is_focused().unwrap_or(false));
    if !is_focused || APP_ORIGIN.get().is_none() {
        return;
    }
    let last = *app.state::<UpdateCheck>().0.lock().unwrap_or_else(PoisonError::into_inner);
    // The time since the last check is unknown after a change of the clock.
    if last.is_none_or(|last| last.elapsed().map_or(true, |time| time >= UPDATE_PAUSE)) {
        check_for_updates(app, false).await;
    }
}

async fn check_for_updates(app: &AppHandle, asked: bool) {
    use tauri_plugin_updater::UpdaterExt;

    *app.state::<UpdateCheck>().0.lock().unwrap_or_else(PoisonError::into_inner) = Some(SystemTime::now());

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
    if !background::may_close(app).await {
        return;
    }
    stop_server(app).await;
    background::show_after_restart(app);
    // On Windows the installer closes this program and opens the new version.
    if let Err(error) = update.install(bytes) {
        show_message(app, MessageDialogKind::Error, &format!("The update failed.\n\n{error}"));
    }
    app.restart();
}

fn main() {
    // Safe only here, because no other thread runs yet.
    let settings = Arc::new(SettingsFile::load());
    watch_crashes();

    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, arguments, _folder| {
            background::on_second_start(app, &arguments);
        }))
        .plugin(background::autostart_plugin())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(background::window_state())
                // It restores only its place, by itself.
                .skip_initial_state(small_window::WINDOW)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        // The script of the plugin takes each click on a link and needs a permission that the pages do
        // not have. Without the script, the click comes to `on_new_window`.
        .plugin(tauri_plugin_opener::Builder::new().open_js_links_on_click(false).build());
    if let Some(key) = UPDATE_KEY {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().pubkey(key).build());
    }

    let app = builder
        .manage(settings)
        .manage(Server(Mutex::new(None)))
        .manage(UpdateCheck::default())
        .manage(small_window::State::default())
        .on_menu_event(|app, event| on_menu(app, event.id().as_ref()))
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } if window.label() == WINDOW => {
                if background::hide_window(window.app_handle()) {
                    api.prevent_close();
                } else {
                    // The app then stops, and it cannot stop while another window is open.
                    small_window::close(window.app_handle());
                }
            }
            WindowEvent::Focused(true) => {
                let app = window.app_handle().clone();
                tauri::async_runtime::spawn(async move { check_for_updates_when_due(&app).await });
            }
            _ => {}
        })
        .setup(|app| {
            problems::set_version(&app.package_info().version.to_string());
            background::set_up(app.handle());
            let menu = create_menu(app.handle())?;
            #[cfg(target_os = "macos")]
            app.set_menu(menu.clone())?;
            app.manage(MainMenu(menu));
            if !background::starts_hidden(app.handle()) {
                create_window(app.handle(), None)?;
            }
            taskbar::show_goals(app.handle());
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                show_last_crash(&handle);
                start_server(&handle, false).await;
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("The app could not start");

    app.run(|app, event| match event {
        // The last window closed. The other exits come after the server stopped.
        RunEvent::ExitRequested { code: None, api, .. } => {
            api.prevent_exit();
            // With the tray, this was the small window, because the main window only hides.
            if !background::has_tray(app) {
                background::quit(app);
            }
        }
        // Windows shuts down. After `quit`, no server runs here anymore.
        RunEvent::Exit => {
            tauri::async_runtime::block_on(async {
                if tokio::time::timeout(LAST_STOP, stop_server(app)).await.is_err() {
                    problems::report("The server did not stop in time.");
                }
            });
        }
        _ => {}
    });
}
