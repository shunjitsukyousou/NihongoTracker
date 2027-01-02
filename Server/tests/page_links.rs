//! The pages of the sources that open in the app, when the browser extension asks for them.
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::http::Request;
use axum::Router;
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::page_links::{BrowserLinks, EXTENSION};
use nihongotracker::store::Store;
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{app_with, call, get, new_server, send};

type Shown = Arc<Mutex<Vec<String>>>;

async fn start() -> (Router, Shown, Sources) {
    let (sources, config) = Sources::start().await;
    let shown = Shown::default();
    let own = shown.clone();
    let links = BrowserLinks { show: Arc::new(move |page| own.lock().unwrap().push(page.into())), extension: "/app/extension".into() };
    let app = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory()).with_browser_links(Some(links));
    (router(app, None), shown, sources)
}

/// Opens an address and gives the page that the app shows.
async fn open(app: &Router, shown: &Shown, url: &str) -> Option<String> {
    let (status, answer) = call(app, "POST", "/open-page", json!({ "url": url })).await;
    assert_eq!(status, 200, "{url}: {answer}");
    let pages = std::mem::take(&mut *shown.lock().unwrap());
    assert_eq!(answer, json!({ "opened": pages.len() == 1 }), "{url}");
    pages.into_iter().next()
}

#[tokio::test]
async fn shows_the_page_of_a_title() {
    let (app, shown, _) = start().await;
    for (address, page) in [
        ("https://vndb.org/v1", Some("/vn/v1")),
        ("https://vndb.org/s5", Some("/makers/s5")),
        ("https://anilist.co/anime/1/Neko", Some("/anime/1")),
        ("https://anilist.co/anime/30", Some("/movie/30")),
        ("https://anilist.co/manga/20", Some("/manga/20")),
        ("https://anilist.co/manga/21", Some("/light-novel/21")),
        ("https://anilist.co/manga/99", None),
        ("https://www.tvmaze.com/shows/2/neko", Some("/tv%20show/tvmaze-2")),
        ("https://www.tvmaze.com/shows/9/neko", None),
        ("https://jiten.moe/decks/media/6/detail", Some("/vn/v2")),
        ("https://jiten.moe/decks/media/7/detail", Some("/tv%20show/jiten-7")),
        ("https://vndb.org/v1/chars", None),
        ("https://www.youtube.com/channel/UC1", None),
    ] {
        assert_eq!(open(&app, &shown, address).await.as_deref(), page, "{address}");
    }
}

#[tokio::test]
async fn works_while_a_source_is_down() {
    let (app, shown, sources) = start().await;
    sources.set_down(true);
    assert_eq!(open(&app, &shown, "https://vndb.org/v1").await.as_deref(), Some("/vn/v1"));
    assert_eq!(open(&app, &shown, "https://anilist.co/anime/30").await.as_deref(), Some("/anime/30"));
    assert_eq!(open(&app, &shown, "https://jiten.moe/decks/media/6/detail").await, None);
}

#[tokio::test]
async fn needs_the_desktop_app() {
    let app = new_server();
    let (_, answer) = call(&app, "POST", "/open-page", json!({ "url": "https://vndb.org/v1" })).await;
    assert_eq!(answer, json!({ "opened": false }));
    assert_eq!(get(&app, "/programs/browser-links").await, json!({ "extension": null }));
    let (app, ..) = start().await;
    assert_eq!(get(&app, "/programs/browser-links").await, json!({ "extension": "/app/extension" }));
}

#[tokio::test]
async fn the_extension_reaches_only_this_route() {
    let (app, ..) = start().await;
    let ask = |method: &'static str, path: &'static str, origin: &'static str, body: Value| {
        let request = Request::builder().method(method).uri(path).header("host", "127.0.0.1:3000").header("origin", origin);
        request.header("content-type", "application/json").body(Body::from(body.to_string())).unwrap()
    };
    let link = json!({ "url": "https://vndb.org/v1" });
    assert_eq!(send(&app, ask("POST", "/api/open-page", EXTENSION, link.clone())).await.0, 200);
    assert_eq!(send(&app, ask("POST", "/api/open-page", "https://example.com", link.clone())).await.0, 403);
    assert_eq!(send(&app, ask("POST", "/api/open-page", "chrome-extension://aaaa", link)).await.0, 403);
    assert_eq!(send(&app, ask("GET", "/api/users/me", EXTENSION, Value::Null)).await.0, 403);
}
