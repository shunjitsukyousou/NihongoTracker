//! The small window of the timer. It opens with a linked game, closes with the last one, and a key makes it
//! see-through. The desktop app shows the window. The choices stay on this computer.
use crate::error::{ApiError, Result};
use crate::hotkey::Key;
use crate::programs;
use crate::store::Store;
use serde_json::Value;

const OPENS: &str = "smallWindowOpens";
const OFF: &str = "false";
/// The value of this computer with the key. An empty text turns it off.
const KEY: &str = "smallWindowKey";
const DEFAULT_KEY: &str = "Ctrl+F9";

/// The window of the desktop app. The command-line server has none.
pub trait SmallWindow: Send + Sync {
    fn is_open(&self) -> bool;
    /// Opens it without the focus, so the game keeps the keyboard.
    fn open(&self);
    fn close(&self);
    /// Puts it above a game that also stays on top.
    fn raise(&self);
    /// Leaves it out of the pictures of the screen, or shows it in them again.
    fn hide_from_pictures(&self, hides: bool);
    /// Sets its size in pixels of the page.
    fn resize(&self, width: f64, height: f64);
    /// Shows the game behind it and gives it the clicks, or ends this.
    fn toggle_see_through(&self);
}

/// The size that the page asks for. The limits keep the window on the screen.
pub fn size(body: &Value) -> Result<(f64, f64)> {
    let read = |field: &str, limits: std::ops::RangeInclusive<f64>| {
        body[field].as_f64().filter(|size| limits.contains(size)).ok_or_else(|| ApiError::invalid("Invalid size of the window"))
    };
    Ok((read("width", 200.0..=640.0)?, read("height", 40.0..=480.0)?))
}

/// If the window opens by itself with a linked game.
pub fn opens(store: &Store) -> bool {
    store.sync_info(OPENS).as_deref() != Some(OFF)
}

/// The key that makes the window see-through. `None` means that it is off.
pub fn key(store: &Store) -> Option<String> {
    let key = store.sync_info(KEY).unwrap_or_else(|| DEFAULT_KEY.into());
    (!key.is_empty()).then_some(key)
}

/// Saves what the request has: `opens`, `key`, or both. A key that is null turns it off.
pub fn change(store: &mut Store, body: &Value) -> Result<()> {
    if let Some(key) = body.get("key") {
        let key = match key {
            Value::Null => "",
            Value::String(key) if Key::parse(key).is_some() => key.as_str(),
            _ => return Err(crate::hotkey::invalid()),
        };
        if !key.is_empty() && crate::game_pictures::key(store).as_deref() == Some(key) {
            return Err(crate::hotkey::in_use());
        }
        store.set_sync_info(&[(KEY, Some(key))])?;
    }
    if let Some(opens) = body["opens"].as_bool() {
        store.set_sync_info(&[(OPENS, (!opens).then_some(OFF))])?;
    }
    Ok(())
}

/// Tells a game from another linked program, such as a video player.
pub fn is_game(program: &Value) -> bool {
    let kind = if program["type"] == programs::CUSTOM { &program["logType"] } else { &program["type"] };
    kind == "vn" || kind == "game"
}

/// A linked game that runs, by the file that had the focus.
struct Game {
    program: String,
    process: String,
    path: String,
}

/// The linked games that run. The last one had the focus last.
#[derive(Default)]
pub struct Games {
    running: Vec<Game>,
    /// The window opened with a game, so it also closes with the last one.
    pub opened_window: bool,
}

impl Games {
    /// Notes the game with the focus. Gives true when it just started.
    pub fn see(&mut self, program: &str, process: &str, path: &str) -> bool {
        let old = self.running.iter().position(|game| game.program == program);
        if let Some(old) = old {
            self.running.remove(old);
        }
        self.running.push(Game { program: program.into(), process: process.into(), path: path.into() });
        old.is_none()
    }

    /// Forgets the games that closed, without a look at the one with the focus.
    pub fn forget_closed(&mut self, focused: Option<&str>, is_running: impl Fn(&str, &str) -> bool) {
        self.running.retain(|game| Some(game.program.as_str()) == focused || is_running(&game.process, &game.path));
    }

    /// The program of the game that had the focus last.
    pub fn current(&self) -> Option<&str> {
        self.running.last().map(|game| game.program.as_str())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn follows_the_games_that_run() {
        let mut games = Games::default();
        assert!(games.see("vn:v1", "one.exe", "C:\\one.exe"));
        assert!(!games.see("vn:v1", "one.exe", "C:\\one.exe"), "it still runs");
        assert!(games.see("vn:v2", "two.exe", ""));
        games.see("vn:v1", "one.exe", "C:\\one.exe");
        assert_eq!(games.current(), Some("vn:v1"));
        games.forget_closed(Some("vn:v1"), |_, _| false);
        assert_eq!(games.current(), Some("vn:v1"), "the focus shows that it runs");
        games.forget_closed(None, |process, _| process == "two.exe");
        assert_eq!(games.current(), None);
        assert!(games.see("vn:v1", "one.exe", "C:\\one.exe"), "a new start of the game");
    }

    #[test]
    fn knows_a_game() {
        assert!(is_game(&json!({ "type": "vn" })) && is_game(&json!({ "type": "game", "logType": null })));
        assert!(is_game(&json!({ "type": "custom", "logType": "game" })));
        assert!(!is_game(&json!({ "type": "custom", "logType": "other" })) && !is_game(&json!({ "type": "anime" })));
    }

    #[test]
    fn keeps_the_choices_of_this_computer() {
        let mut store = Store::in_memory().unwrap();
        assert_eq!((opens(&store), key(&store).as_deref()), (true, Some("Ctrl+F9")));
        change(&mut store, &json!({ "opens": false })).unwrap();
        assert_eq!((opens(&store), key(&store).as_deref()), (false, Some("Ctrl+F9")), "the key stays");
        assert_eq!(change(&mut store, &json!({ "key": "Ctrl+F10" })).unwrap_err().code, "programs.keyInUse");
        assert_eq!(change(&mut store, &json!({ "key": "F12" })).unwrap_err().code, "pictures.invalidKey");
        change(&mut store, &json!({ "key": null })).unwrap();
        assert_eq!(key(&store), None);
        change(&mut store, &json!({ "opens": true, "key": "Alt+T" })).unwrap();
        assert_eq!((opens(&store), key(&store).as_deref()), (true, Some("Alt+T")));
    }

    #[test]
    fn reads_the_size_of_the_page() {
        assert_eq!(size(&json!({ "width": 270, "height": 44 })).unwrap(), (270.0, 44.0));
        for wrong in [json!({ "width": 270 }), json!({ "width": 5000, "height": 44 }), json!({ "width": 270, "height": 0 })] {
            assert!(size(&wrong).is_err(), "{wrong}");
        }
    }
}
