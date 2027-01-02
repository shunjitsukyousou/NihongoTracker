//! Opens the page of the app for a page of a source, when the browser extension asks for it.
use axum::extract::State;
use axum::http::{header, HeaderMap, Method};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::{json, Value};

use super::{host_name, App, Body};
use crate::error::{ApiError, Result};
use crate::page_links::{self, BrowserLinks, Named};
use crate::sources::jiten;

const PATH: &str = "/api/open-page";

/// The extension is not a page of the app, so it can use only this one route.
pub(super) fn is_from_extension(method: &Method, path: &str, headers: &HeaderMap) -> bool {
    let value = |name| headers.get(name).and_then(|value| value.to_str().ok());
    method == Method::POST
        && path == PATH
        && value(header::ORIGIN) == Some(page_links::EXTENSION)
        && value(header::HOST).map(host_name) == Some("127.0.0.1")
}

impl App {
    /// Sets what the desktop app does with the links of the browser. Without this, they stay in the browser.
    pub fn with_browser_links(mut self, links: Option<BrowserLinks>) -> Self {
        self.browser_links = links;
        self
    }

    /// The page of the app for an address. `None` means that the app has no such page.
    async fn page_of(&self, named: Named) -> Result<Option<String>> {
        let sources = &self.library.sources;
        let named = match named {
            Named::Deck(id) => match self.named_by_deck(id).await? {
                Some(named) => named,
                None => return Ok(None),
            },
            named => named,
        };
        Ok(match named {
            Named::Page(page) => Some(page),
            Named::Title(kind, id) => self.title(kind, &id).await?.map(|_| title_page(kind, &id)),
            Named::Anime(id) => self.anilist_page(id, ["anime", "movie"]).await,
            Named::Manga(id) => self.anilist_page(id, ["manga", "light-novel"]).await,
            Named::Game(name) => {
                let game = sources.igdb_game_by_name(&name).await?;
                game.and_then(|game| Some(title_page("game", game["contentId"].as_str()?)))
            }
            Named::Deck(_) => None,
        })
    }

    /// AniList has one number for both types, so the saved titles or AniList say which one it is.
    async fn anilist_page(&self, number: u32, kinds: [&'static str; 2]) -> Option<String> {
        let id = number.to_string();
        let saved = {
            let store = self.store();
            kinds.into_iter().find(|kind| store.title(&id, kind).is_some())
        };
        let kind = match saved {
            Some(kind) => kind,
            None => match self.library.sources.anilist_kind(number).await {
                Ok(kind) => kind?,
                // The page of the first type also shows a title of the second one.
                Err(_) => kinds[0],
            },
        };
        Some(title_page(kind, &id))
    }

    /// A deck of Jiten names the title on another source when that source has it.
    async fn named_by_deck(&self, id: u64) -> Result<Option<Named>> {
        let Some(detail) = self.library.sources.jiten_deck(id).await? else { return Ok(None) };
        let deck = &detail["mainDeck"];
        let links = deck["links"].as_array().into_iter().flatten().filter_map(|link| link["url"].as_str());
        let elsewhere = links.filter_map(page_links::read).find(|named| matches!(named, Named::Page(_) | Named::Anime(_) | Named::Manga(_)));
        Ok(elsewhere.or_else(|| {
            let kind = jiten::type_of(deck)?;
            let title = jiten::convert(deck, kind);
            Some(Named::Title(kind, title["contentId"].as_str()?.into()))
        }))
    }
}

fn title_page(kind: &str, id: &str) -> String {
    format!("/{}/{id}", kind.replace(' ', "%20"))
}

async fn open(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let address = body["url"].as_str().ok_or_else(|| ApiError::invalid("Invalid address"))?;
    let page = match (&app.browser_links, page_links::read(address)) {
        // A source without an answer leaves the owner on its site.
        (Some(_), Some(named)) => app.page_of(named).await.ok().flatten(),
        _ => None,
    };
    if let (Some(links), Some(page)) = (&app.browser_links, &page) {
        (links.show)(page);
    }
    Ok(Json(json!({ "opened": page.is_some() })))
}

async fn settings(State(app): State<App>) -> Json<Value> {
    Json(json!({ "extension": app.browser_links.as_ref().map(|links| links.extension.to_string_lossy()) }))
}

pub(super) fn routes() -> Router<App> {
    Router::new().route("/open-page", post(open))
}

/// The folder is on this computer. `programs.rs` puts this route behind its check.
pub(super) fn settings_routes() -> Router<App> {
    Router::new().route("/programs/browser-links", get(settings))
}
