//! The small window of the timer. It stays on top, so the user sees it beside a game or a PDF.
use nihongotracker::problems;
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use url::Url;

use crate::background;

const WINDOW: &str = "timer";
const PAGE: &str = "/small-window";

/// A page asks for this window with `window.open`, because the pages have no commands of the app.
pub fn is_page(url: &Url) -> bool {
    crate::is_app_url(url) && url.path() == PAGE
}

fn create(app: &AppHandle) -> tauri::Result<Option<WebviewWindow>> {
    // Before the start of the server, no page can load.
    let Some(page) = crate::START_PAGE.get().and_then(|start| start.join(PAGE).ok()) else { return Ok(None) };
    let for_navigation = app.clone();
    let for_new_window = app.clone();
    let window = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::External(page))
        .title("NihongoTracker")
        .inner_size(320.0, 200.0)
        .min_inner_size(260.0, 170.0)
        .always_on_top(true)
        .skip_taskbar(true)
        .minimizable(false)
        .maximizable(false)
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
        })
        .build()?;
    Ok(Some(window))
}

pub fn show(app: &AppHandle) {
    if background::is_quitting(app) {
        return;
    }
    let app = app.clone();
    // On Windows, a new window from an event handler blocks the app.
    tauri::async_runtime::spawn(async move {
        let window = match app.get_webview_window(WINDOW).map_or_else(|| create(&app), |window| Ok(Some(window))) {
            Ok(Some(window)) => window,
            Ok(None) => return,
            Err(error) => return problems::report(format!("The small window did not open: {error}")),
        };
        let _ = window.show();
        let _ = window.set_focus();
    });
}

pub fn close(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(WINDOW) {
        let _ = window.destroy();
    }
}
