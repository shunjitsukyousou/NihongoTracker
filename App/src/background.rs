//! Keeps the app running in the tray while its window is closed, and starts it with the computer.
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use std::{env, fs};

use nihongotracker::problems;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::plugin::TauriPlugin;
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Webview, WebviewWindow, Wry};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_window_state::{AppHandleExt, StateFlags};
use url::Url;

const TRAY: &str = "tray";
/// The start with the computer adds this argument, so no window opens.
const IN_BACKGROUND: &str = "--background";
/// Exists after the app told the user that it stays in the tray.
const TOLD_FILE: &str = "told-about-tray";
/// Exists while the app restarts. The new start gets the arguments of the old one, but the user expects a window.
const SHOW_FILE: &str = "show-window";

pub const START_LABEL: &str = if cfg!(windows) { "Start with Windows" } else { "Start with the computer" };

/// The time for the page to tell if it has an open form.
const ANSWER_TIME: Duration = Duration::from_secs(1);

pub const TIMER_LABEL: &str = "Small timer window";

/// Set while the app stops. After this, only a new start of the app shows a window.
#[derive(Default)]
pub struct Quitting(AtomicBool);

/// Set when the user opens the app while it still stops. The app then starts again.
#[derive(Default)]
struct Reopen(AtomicBool);

/// Set while the app asks about an open form, so a second Quit does not ask again.
#[derive(Default)]
struct Asking(AtomicBool);

/// The menu item that shows if the app starts with the computer.
struct StartItem(CheckMenuItem<Wry>);

pub fn is_quitting(app: &AppHandle) -> bool {
    app.state::<Quitting>().0.load(Ordering::SeqCst)
}

/// A file about this computer only. The data folder is not the place for it, because the owner can move that folder.
fn note(app: &AppHandle, name: &str) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|folder| folder.join(name))
}

fn write_note(app: &AppHandle, name: &str) {
    let Some(file) = note(app, name) else { return };
    let written = file.parent().map_or(Ok(()), fs::create_dir_all).and_then(|()| fs::write(&file, ""));
    if let Err(error) = written {
        problems::report(format!("Could not write {}: {error}", file.display()));
    }
}

/// The window state without the visibility, because a closed window is only hidden.
pub fn window_state() -> StateFlags {
    StateFlags::all() - StateFlags::VISIBLE
}

pub fn autostart_plugin() -> TauriPlugin<Wry> {
    // The uninstaller removes the entry with the product name.
    tauri_plugin_autostart::Builder::new().app_name("NihongoTracker").arg(IN_BACKGROUND).build()
}

/// Adds what the other functions here read. Call it before the window opens.
pub fn set_up(app: &AppHandle) {
    app.manage(Quitting::default());
    app.manage(Reopen::default());
    app.manage(Asking::default());
    if !can_show_tray() {
        problems::report("The tray needs the library libayatana-appindicator3. Without it, the app stops when the window closes.");
    } else if let Err(error) = create_tray(app) {
        problems::report(format!("The tray icon did not appear, so the app stops when the window closes: {error}"));
    }
}

/// On Linux, the tray library ends the program when this system library is missing.
#[cfg(target_os = "linux")]
fn can_show_tray() -> bool {
    ["libayatana-appindicator3.so.1", "libappindicator3.so.1"]
        .iter()
        // SAFETY: The tray loads the same library in the same way.
        .any(|name| unsafe { libloading::Library::new(*name) }.map(std::mem::forget).is_ok())
}

#[cfg(not(target_os = "linux"))]
fn can_show_tray() -> bool {
    true
}

fn create_tray(app: &AppHandle) -> tauri::Result<()> {
    let menu = Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "open", "Open", true, None::<&str>)?,
            &MenuItem::with_id(app, "timer", TIMER_LABEL, true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?,
        ],
    )?;
    let mut tray = TrayIconBuilder::with_id(TRAY)
        .tooltip("NihongoTracker")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app).map(drop)
}

pub fn has_tray(app: &AppHandle) -> bool {
    app.tray_by_id(TRAY).is_some()
}

/// True when this start shows no window. Without a tray, a window is the only way to reach the app.
pub fn starts_hidden(app: &AppHandle) -> bool {
    let show = note(app, SHOW_FILE).is_some_and(|file| fs::remove_file(file).is_ok());
    !show && has_tray(app) && env::args().any(|argument| argument == IN_BACKGROUND)
}

/// Makes the next start show the window. Call it before a restart or an update.
pub fn show_after_restart(app: &AppHandle) {
    write_note(app, SHOW_FILE);
}

/// Handles a second start of the app, which gives its arguments to this one.
pub fn on_second_start(app: &AppHandle, arguments: &[String]) {
    if arguments.iter().any(|argument| argument == IN_BACKGROUND) {
        return;
    }
    if is_quitting(app) {
        app.state::<Reopen>().0.store(true, Ordering::SeqCst);
    } else {
        show_window(app);
    }
}

/// The page also gets hidden, or it does not know that nobody sees it and loads new data all the time.
fn page(window: &WebviewWindow) -> &Webview {
    window.as_ref()
}

pub fn show_window(app: &AppHandle) {
    open_window(app, None);
}

/// Shows the window with a page of the app.
pub fn show_page(app: &AppHandle, url: Url) {
    open_window(app, Some(url));
}

fn open_window(app: &AppHandle, url: Option<Url>) {
    if is_quitting(app) {
        return;
    }
    let app = app.clone();
    // On Windows, a new window from an event handler blocks the app.
    tauri::async_runtime::spawn(async move {
        let window = match crate::main_window(&app) {
            Some(window) => {
                if let Some(url) = &url {
                    crate::go_to(&window, url);
                }
                window
            }
            None => match crate::create_window(&app, url) {
                Ok(window) => window,
                Err(error) => return problems::report(format!("The window did not open: {error}")),
            },
        };
        let _ = page(&window).show();
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    });
}

/// Hides the window in place of closing it, so the page and an open form stay. Gives false without a tray.
pub fn hide_window(app: &AppHandle) -> bool {
    let Some(window) = crate::main_window(app).filter(|_| has_tray(app) && !is_quitting(app)) else { return false };
    if let Err(error) = window.hide() {
        problems::report(format!("The window did not hide: {error}"));
        return false;
    }
    let _ = page(&window).hide();
    if !note(app, TOLD_FILE).is_some_and(|file| file.exists()) {
        write_note(app, TOLD_FILE);
        let app = app.clone();
        tauri::async_runtime::spawn(async move { tell_about_tray(&app) });
    }
    true
}

fn tell_about_tray(app: &AppHandle) {
    let message = "NihongoTracker still runs in the tray, so it counts play time and answers your phone.\n\n\
                   To stop it, right-click its icon there and choose Quit.";
    if starts_with_computer(app) {
        crate::show_message(app, tauri_plugin_dialog::MessageDialogKind::Info, message);
        return;
    }
    let question = format!("{message}\n\n{START_LABEL} too? You can change this in the File menu.");
    if crate::ask(app, &question, START_LABEL, "Not now") {
        set_start(app, true);
    }
}

fn starts_with_computer(app: &AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or_else(|error| {
        problems::report(format!("Could not read if the app starts with the computer: {error}"));
        false
    })
}

/// Keeps the menu item and shows the saved choice in it.
pub fn keep_start_item(app: &AppHandle, item: CheckMenuItem<Wry>) {
    app.manage(StartItem(item));
    show_start_choice(app);
}

fn show_start_choice(app: &AppHandle) {
    if let Some(item) = app.try_state::<StartItem>() {
        let _ = item.0.set_checked(starts_with_computer(app));
    }
}

fn set_start(app: &AppHandle, start: bool) {
    let result = if start { app.autolaunch().enable() } else { app.autolaunch().disable() };
    show_start_choice(app);
    if let Err(error) = result {
        let message = format!("The change was not saved.\n\n{error}");
        crate::show_message(app, tauri_plugin_dialog::MessageDialogKind::Error, &message);
    }
}

pub fn toggle_start(app: &AppHandle) {
    let app = app.clone();
    // A message from the thread of the menu blocks the app.
    tauri::async_runtime::spawn(async move { set_start(&app, !starts_with_computer(&app)) });
}

/// Tells if a form in the main window has unsaved changes. The page answers the same question before a reload,
/// so this sends the event of a reload. A page that does not answer has no form to keep.
async fn has_open_form(app: &AppHandle) -> bool {
    const QUESTION: &str = "!window.dispatchEvent(new Event('beforeunload', { cancelable: true }))";
    let Some(window) = crate::main_window(app) else { return false };
    let (answer, mut answers) = tokio::sync::mpsc::unbounded_channel();
    let asked = window.eval_with_callback(QUESTION, move |text| {
        let _ = answer.send(text == "true");
    });
    asked.is_ok() && tokio::time::timeout(ANSWER_TIME, answers.recv()).await.ok().flatten() == Some(true)
}

/// Asks the user before the app closes with an open form. Gives false when the app must stay open.
pub async fn may_close(app: &AppHandle) -> bool {
    if !has_open_form(app).await {
        return true;
    }
    if app.state::<Asking>().0.swap(true, Ordering::SeqCst) {
        return false;
    }
    show_window(app);
    let question = "A form has changes that are not saved. They go away when NihongoTracker closes.";
    let may_close = crate::ask(app, question, "Close without saving", "Keep open");
    app.state::<Asking>().0.store(false, Ordering::SeqCst);
    may_close
}

/// Stops the app and starts it again.
pub fn restart(app: &AppHandle) {
    close(app, true);
}

/// Stops the app.
pub fn quit(app: &AppHandle) {
    close(app, false);
}

fn close(app: &AppHandle, opens_again: bool) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if is_quitting(&app) || !may_close(&app).await {
            return;
        }
        if opens_again {
            app.state::<Reopen>().0.store(true, Ordering::SeqCst);
        }
        stop(&app).await;
    });
}

/// Stops the server so that the database closes, and then ends the program.
async fn stop(app: &AppHandle) {
    if app.state::<Quitting>().0.swap(true, Ordering::SeqCst) {
        return;
    }
    if let Some(window) = crate::main_window(app) {
        let _ = app.save_window_state(window_state());
        let _ = window.destroy();
    }
    crate::small_window::close(app);
    crate::stop_server(app).await;
    if app.state::<Reopen>().0.load(Ordering::SeqCst) {
        show_after_restart(app);
        app.request_restart();
    } else {
        app.exit(0);
    }
}
