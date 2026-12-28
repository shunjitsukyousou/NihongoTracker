//! A test of each source for the check-up page. It sends one small request to each source, so it runs
//! only when the owner opens the page.
use std::future::Future;
use std::time::Duration;

use futures_util::future::join_all;
use serde_json::{json, Value};

use super::Sources;
use crate::error::Result;

/// A source with more than one way to answer, such as YouTube, can need longer than one request.
const TIMEOUT: Duration = Duration::from_secs(25);
/// Titles that stay at their source: a book of the Google documentation, One Piece, and the first YouTube video.
const GOOGLE_BOOK: &str = "gbooks-zyTCAlFPjgYC";
const OPEN_LIBRARY_BOOK: &str = "olib-OL45804W";
const MANGA: u64 = 55099564912;
const YOUTUBE_VIDEO: &str = "https://www.youtube.com/watch?v=jNQXAC9IVRw";

/// `state` is `ok` or `failed` with the `problem`. A source without the key that it needs is `off`.
async fn check<T>(name: &str, is_on: bool, request: impl Future<Output = Result<T>>) -> Value {
    if !is_on {
        return json!({ "name": name, "state": "off", "problem": null });
    }
    // An unknown title is an answer too.
    let problem = match tokio::time::timeout(TIMEOUT, request).await {
        Ok(Ok(_)) => return json!({ "name": name, "state": "ok", "problem": null }),
        // The row on the page already has the name of the source.
        Ok(Err(error)) => error.message.trim_start_matches(super::NO_ANSWER).to_string(),
        Err(_) => format!("No answer after {} seconds", TIMEOUT.as_secs()),
    };
    json!({ "name": name, "state": "failed", "problem": problem })
}

impl Sources {
    /// Tests all sources at the same time.
    pub async fn check(&self) -> Vec<Value> {
        let config = &self.config;
        let checks: Vec<std::pin::Pin<Box<dyn Future<Output = Value> + Send + '_>>> = vec![
            Box::pin(check("AniList", true, self.anilist_titles("anime", &["1"]))),
            Box::pin(check("VNDB", true, async { Ok(self.vndb_titles(&["v17"]).await?) })),
            Box::pin(check("Jiten", true, self.jiten_deck(1))),
            Box::pin(check("TVmaze", true, self.tvmaze_show("tvmaze-1"))),
            Box::pin(check("MangaUpdates", true, self.series_volumes(MANGA))),
            Box::pin(check("Open Library", true, self.open_library_book(OPEN_LIBRARY_BOOK))),
            Box::pin(check("Google Books", config.google_books_key.is_some(), self.google_book(GOOGLE_BOOK))),
            Box::pin(check("IGDB", config.igdb_keys.is_some(), self.igdb_game("igdb-1"))),
            Box::pin(check("YouTube", true, self.youtube_video(YOUTUBE_VIDEO))),
        ];
        join_all(checks).await
    }

    /// Tests one key. YouTube works without its key, so the test asks only the service that needs it.
    pub async fn check_key(&self, name: &str) -> Option<Value> {
        let config = &self.config;
        Some(match name {
            "googleBooks" => check(name, config.google_books_key.is_some(), self.google_book(GOOGLE_BOOK)).await,
            "igdb" => check(name, config.igdb_keys.is_some(), self.igdb_game("igdb-1")).await,
            "youtube" => check(name, config.youtube_key.is_some(), self.youtube_key_works()).await,
            _ => return None,
        })
    }
}
