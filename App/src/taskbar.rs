//! Fills the icon of the app in the taskbar with the progress of the goals of today.
use std::time::Duration;

use nihongotracker::server::Running;
use tauri::window::{ProgressBarState, ProgressBarStatus};
use tauri::{AppHandle, Manager};

use crate::{main_window, Server};

/// A log can come from the phone or from a tracked game, so the pages alone do not know the progress.
const PAUSE: Duration = Duration::from_secs(5);

/// Keeps the icon up to date while the window is open. The tray has no place for a progress.
pub fn show_goals(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(PAUSE).await;
            let Some(window) = main_window(&app).filter(|window| window.is_visible().unwrap_or(false)) else { continue };
            let progress = match app.state::<Server>().0.lock().await.as_ref() {
                Some(running) => Running::progress_today(running).await,
                None => None,
            };
            let state = match progress {
                Some(part) => ProgressBarState { status: Some(ProgressBarStatus::Normal), progress: Some((part * 100.0) as u64) },
                None => ProgressBarState { status: Some(ProgressBarStatus::None), progress: None },
            };
            // Windows makes a new icon when a hidden window comes back, so an equal value is sent again.
            let _ = window.set_progress_bar(state);
        }
    });
}
