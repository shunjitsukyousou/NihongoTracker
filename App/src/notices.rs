//! Shows the messages of the server as notifications of the operating system.
use std::sync::Arc;

use nihongotracker::notices::{Notice, Notifier};
use nihongotracker::problems;
use tauri::AppHandle;

pub fn notifier(app: &AppHandle) -> Notifier {
    let app = app.clone();
    Arc::new(move |notice| {
        let app = app.clone();
        // The system can answer slowly, and on Linux the thread waits for the press.
        let shown = std::thread::Builder::new().name("notice".into()).spawn(move || {
            if let Err(error) = show(&app, notice) {
                problems::report(format!("A notification did not appear: {error}"));
            }
        });
        if let Err(error) = shown {
            problems::report(format!("A notification did not appear: {error}"));
        }
    })
}

#[cfg(windows)]
fn show(app: &AppHandle, notice: Notice) -> Result<(), String> {
    use tauri_winrt_notification::Toast;

    /// The argument of the button. A press beside the button has none.
    const BUTTON: &str = "button";

    // Windows shows messages only for a program with an entry in the start menu. The installer makes
    // the entry with this name, and a debug build has none.
    let id = if cfg!(debug_assertions) { Toast::POWERSHELL_APP_ID } else { app.config().identifier.as_str() };
    let mut toast = Toast::new(id).title(&notice.title).text1(&notice.text).sound(None);
    if let Some((label, press)) = notice.button {
        let app = app.clone();
        toast = toast.add_button(&label, BUTTON).on_activated(move |argument| {
            if argument.as_deref() == Some(BUTTON) {
                press();
            } else {
                crate::small_window::show(&app);
            }
            Ok(())
        });
    }
    toast.show().map_err(|error| error.to_string())
}

#[cfg(target_os = "linux")]
fn show(app: &AppHandle, notice: Notice) -> Result<(), String> {
    use notify_rust::{Hint, Notification};

    const BUTTON: &str = "button";

    let mut message = Notification::new();
    message.appname("NihongoTracker").summary(&notice.title).body(&notice.text).hint(Hint::SuppressSound(true));
    if let Some((label, _)) = &notice.button {
        message.action("default", "Open").action(BUTTON, label);
    }
    let shown = message.show().map_err(|error| error.to_string())?;
    let Some((_, press)) = notice.button else { return Ok(()) };
    let app = app.clone();
    shown.wait_for_action(move |action| match action {
        BUTTON => press(),
        "default" => crate::small_window::show(&app),
        _ => {}
    });
    Ok(())
}

#[cfg(not(any(windows, target_os = "linux")))]
fn show(_app: &AppHandle, _notice: Notice) -> Result<(), String> {
    Ok(())
}
