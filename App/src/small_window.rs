//! The small window of the timer. It stays on top, so the user sees it beside a game or a PDF.
use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};
use std::sync::Arc;

use nihongotracker::{problems, small_window};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, LogicalSize, Manager, PhysicalPosition, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_window_state::{StateFlags, WindowExt};
use url::Url;

use crate::background;

pub const WINDOW: &str = "timer";
const PAGE: &str = "/small-window";
/// On Windows, the page draws its own frame. `bare` tells it to.
const PLACE: &str = if cfg!(windows) { "/small-window?bare" } else { PAGE };
/// The size of the bar. The page asks for another one when it shows more.
const SIZE: (f64, f64) = (302.0, 44.0);

/// The window that is open now.
#[derive(Default)]
pub struct State {
    /// The handle that Windows needs for its order.
    handle: AtomicIsize,
    is_see_through: AtomicBool,
}

/// A page asks for this window with `window.open`, because the pages have no commands of the app.
pub fn is_page(url: &Url) -> bool {
    crate::is_app_url(url) && url.path() == PAGE
}

fn create(app: &AppHandle, has_focus: bool) -> tauri::Result<Option<WebviewWindow>> {
    // Before the start of the server, no page can load.
    let Some(page) = crate::START_PAGE.get().and_then(|start| start.join(PLACE).ok()) else { return Ok(None) };
    let for_navigation = app.clone();
    let for_new_window = app.clone();
    let builder = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::External(page))
        .title("NihongoTracker")
        .inner_size(SIZE.0, SIZE.1)
        .always_on_top(true)
        .skip_taskbar(true)
        .minimizable(false)
        .maximizable(false)
        .focused(has_focus)
        .on_navigation(move |url| {
            let stays = is_page(url);
            if !stays {
                crate::open_link(&for_navigation, url);
            }
            stays
        })
        // The other pages open in the main window.
        .on_new_window(move |url, _features| {
            crate::open_link(&for_new_window, &url);
            NewWindowResponse::Deny
        });
    // The page has the frame, and a part of it moves the window. Only Windows can do this without a command.
    #[cfg(windows)]
    let builder = builder.decorations(false).shadow(false).resizable(false).transparent(true);
    let window = builder.build()?;
    // An older version kept a size and a title bar for this window.
    // The plugin locks its list of places here and asks the main thread for the place. The main thread needs the
    // same lock for a new window, so a call from this thread can block the app for good.
    let own = window.clone();
    window.run_on_main_thread(move || {
        let _ = own.restore_state(StateFlags::POSITION);
    })?;
    let state = app.state::<State>();
    state.is_see_through.store(false, Ordering::SeqCst);
    #[cfg(windows)]
    state.handle.store(window.hwnd()?.0 as isize, Ordering::SeqCst);
    Ok(Some(window))
}

/// Opens the window, or shows the one that is open.
fn open(app: &AppHandle, has_focus: bool) {
    if background::is_quitting(app) {
        return;
    }
    let app = app.clone();
    // On Windows, a new window from an event handler blocks the app.
    tauri::async_runtime::spawn(async move {
        if let Some(window) = app.get_webview_window(WINDOW) {
            if has_focus {
                set_see_through(&app, &window, false);
                let _ = window.show();
                let _ = window.set_focus();
            }
        } else if let Err(error) = create(&app, has_focus) {
            problems::report(format!("The small window did not open: {error}"));
        }
    });
}

pub fn show(app: &AppHandle) {
    open(app, true);
}

/// The item of the menus. The window has no button to close it while it shows a game.
pub fn toggle(app: &AppHandle) {
    if app.get_webview_window(WINDOW).is_some() {
        close(app);
    } else {
        show(app);
    }
}

pub fn close(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(WINDOW) {
        let _ = window.destroy();
    }
}

/// The page fades, and the clicks go to the program behind the window.
fn set_see_through(app: &AppHandle, window: &WebviewWindow, see_through: bool) {
    app.state::<State>().is_see_through.store(see_through, Ordering::SeqCst);
    let _ = window.set_ignore_cursor_events(see_through);
    let _ = window.eval(format!("document.documentElement.toggleAttribute('data-see-through', {see_through})"));
}

fn resize(window: &WebviewWindow, width: f64, height: f64) -> tauri::Result<()> {
    window.set_size(LogicalSize::new(width, height))?;
    // A larger page at the edge of the screen moves back into it.
    let Some(monitor) = window.current_monitor()? else { return Ok(()) };
    let (scale, place) = (window.scale_factor()?, window.outer_position()?);
    let last = |start: i32, length: u32, size: f64| start + length as i32 - (size * scale).ceil() as i32;
    let (corner, screen) = (monitor.position(), monitor.size());
    let x = place.x.min(last(corner.x, screen.width, width));
    let y = place.y.min(last(corner.y, screen.height, height));
    if (x, y) != (place.x, place.y) {
        window.set_position(PhysicalPosition::new(x, y))?;
    }
    Ok(())
}

/// Gives the window to the server, which knows when a game starts.
pub fn for_server(app: &AppHandle) -> Arc<dyn small_window::SmallWindow> {
    Arc::new(ForServer(app.clone()))
}

struct ForServer(AppHandle);

impl small_window::SmallWindow for ForServer {
    fn is_open(&self) -> bool {
        self.0.get_webview_window(WINDOW).is_some()
    }

    fn open(&self) {
        open(&self.0, false);
    }

    fn close(&self) {
        close(&self.0);
    }

    fn raise(&self) {
        #[cfg(windows)]
        nihongotracker::foreground::raise(self.0.state::<State>().handle.load(Ordering::SeqCst));
    }

    #[cfg_attr(not(windows), allow(unused_variables))]
    fn hide_from_pictures(&self, hides: bool) {
        #[cfg(windows)]
        nihongotracker::foreground::hide_from_pictures(self.0.state::<State>().handle.load(Ordering::SeqCst), hides);
    }

    fn resize(&self, width: f64, height: f64) {
        let app = self.0.clone();
        // The answers of the window can take a moment, and the server must not wait for them.
        tauri::async_runtime::spawn_blocking(move || {
            if let Some(window) = app.get_webview_window(WINDOW) {
                let _ = resize(&window, width, height);
            }
        });
    }

    fn toggle_see_through(&self) {
        if let Some(window) = self.0.get_webview_window(WINDOW) {
            let is_see_through = self.0.state::<State>().is_see_through.load(Ordering::SeqCst);
            set_see_through(&self.0, &window, !is_see_through);
        }
    }
}
