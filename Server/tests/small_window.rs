//! The small window of the timer, which follows the linked games.
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use axum::Router;
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::foreground::Focus;
use nihongotracker::small_window::SmallWindow;
use nihongotracker::store::Store;
use serde_json::json;

use crate::common::{app_with, call, get};

/// Notes what the server asks for, in place of the desktop app.
#[derive(Default)]
struct Window {
    is_open: AtomicBool,
    asked: Mutex<Vec<String>>,
}

impl Window {
    fn note(&self, text: &str) {
        self.asked.lock().unwrap().push(text.into());
    }

    fn asked(&self) -> Vec<String> {
        std::mem::take(&mut *self.asked.lock().unwrap())
    }
}

impl SmallWindow for Window {
    fn is_open(&self) -> bool {
        self.is_open.load(Ordering::SeqCst)
    }

    fn open(&self) {
        self.is_open.store(true, Ordering::SeqCst);
        self.note("open");
    }

    fn close(&self) {
        self.is_open.store(false, Ordering::SeqCst);
        self.note("close");
    }

    fn raise(&self) {
        self.note("raise");
    }

    fn resize(&self, width: f64, height: f64) {
        self.note(&format!("{width} x {height}"));
    }

    fn hide_from_pictures(&self, _hides: bool) {}

    fn toggle_see_through(&self) {}
}

fn full(path: &str) -> String {
    if cfg!(windows) { format!("C:{path}") } else { path.into() }
}

fn focus(process: &str) -> Focus {
    Focus { process: process.into(), path: full(&format!("/games/{process}")), ..Focus::default() }
}

/// A server with a linked game, `game.exe`, and a linked video player, `player.exe`.
async fn start() -> (App, Router, Arc<Window>) {
    let window = Arc::new(Window::default());
    let app = app_with(Store::in_memory().unwrap(), Default::default(), Catalogue::in_memory()).with_small_window(Some(window.clone()));
    let page = router(app.clone(), None);
    let game = json!({ "path": full("/games/game.exe"), "media": { "title": { "contentTitleNative": "ゲーム" } } });
    assert_eq!(call(&page, "PUT", "/programs/vn/v1", game).await.0, 200);
    assert_eq!(call(&page, "PUT", "/programs/anime/1", json!({ "path": full("/games/player.exe") })).await.0, 200);
    (app, page, window)
}

#[tokio::test]
async fn opens_and_closes_with_the_game() {
    let (app, page, window) = start().await;
    app.follow_games(Some(&focus("player.exe")), |_, _| true);
    app.follow_games(Some(&focus("other.exe")), |_, _| true);
    assert!(window.asked().is_empty(), "no game started");

    app.follow_games(Some(&focus("game.exe")), |_, _| true);
    assert_eq!(window.asked(), ["open"]);
    // The game started, and the tracker has no time yet.
    let current = get(&page, "/play-sessions/current").await;
    assert_eq!((&current["_id"], &current["seconds"], &current["counts"]), (&json!(null), &json!(0), &json!(false)));
    assert_eq!(current["media"]["title"]["contentTitleNative"], "ゲーム");
    app.follow_games(Some(&focus("game.exe")), |_, _| true);
    assert_eq!(window.asked(), ["raise"], "a full-screen game can put itself on top");

    app.follow_games(Some(&focus("other.exe")), |_, _| true);
    assert!(window.asked().is_empty(), "the game still runs");
    app.follow_games(Some(&focus("other.exe")), |_, _| false);
    assert_eq!(window.asked(), ["close"]);
    assert_eq!(get(&page, "/play-sessions/current").await, json!(null));
}

#[tokio::test]
async fn stays_closed_until_the_next_start() {
    let (app, _, window) = start().await;
    app.follow_games(Some(&focus("game.exe")), |_, _| true);
    window.close();
    window.asked();
    app.follow_games(Some(&focus("other.exe")), |_, _| true);
    app.follow_games(Some(&focus("game.exe")), |_, _| true);
    assert!(window.asked().is_empty(), "the user closed it during the game");
    app.follow_games(None, |_, _| false);
    window.asked();
    app.follow_games(Some(&focus("game.exe")), |_, _| true);
    assert_eq!(window.asked(), ["open"]);
}

#[tokio::test]
async fn keeps_a_window_that_the_user_opened() {
    let (app, page, window) = start().await;
    window.open();
    window.asked();
    app.follow_games(Some(&focus("game.exe")), |_, _| true);
    app.follow_games(None, |_, _| false);
    assert_eq!(window.asked(), ["raise"]);

    window.close();
    window.asked();
    assert_eq!(call(&page, "PUT", "/programs/small-window", json!({ "opens": false })).await.0, 204);
    app.follow_games(Some(&focus("game.exe")), |_, _| true);
    assert!(window.asked().is_empty(), "the owner turned it off");
}

#[tokio::test]
async fn changes_the_settings_and_the_size() {
    let (_, page, window) = start().await;
    let place = "/programs/small-window";
    let settings = get(&page, place).await;
    assert_eq!((&settings["opens"], &settings["key"]), (&json!(true), &json!("Ctrl+F9")));
    // The two keys of the app must differ, on both sides.
    assert_eq!(call(&page, "PUT", place, json!({ "key": "Ctrl+F10" })).await.1["code"], "programs.keyInUse");
    let (_, error) = call(&page, "PUT", "/programs/screenshot-key", json!({ "key": "Ctrl+F9" })).await;
    assert_eq!(error["code"], "programs.keyInUse");
    assert_eq!(call(&page, "PUT", place, json!({ "key": null })).await.0, 204);
    assert_eq!(get(&page, place).await["key"], json!(null));

    assert_eq!(call(&page, "POST", "/programs/small-window/size", json!({ "width": 270, "height": 44 })).await.0, 204);
    assert_eq!(call(&page, "POST", "/programs/small-window/size", json!({ "width": 270 })).await.0, 400);
    assert_eq!(call(&page, "POST", "/programs/small-window/close", json!({})).await.0, 204);
    assert_eq!(window.asked(), ["270 x 44", "close"]);
}
