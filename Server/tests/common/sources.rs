//! A small copy of the media sources. It answers with a few titles and counts the requests.
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use axum::extract::{Request, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::{Json, Router};
use nihongotracker::sources::Config;
use serde_json::{json, Value};

#[derive(Clone, Default)]
pub struct Sources {
    requests: Arc<Mutex<Vec<String>>>,
    down: Arc<AtomicBool>,
}

fn anime(id: i64, native: &str, romaji: &str, episodes: Value) -> Value {
    json!({
        "id": id, "title": { "romaji": romaji, "native": native, "english": null }, "type": "ANIME", "format": "TV",
        "coverImage": { "large": "https://s4.anilist.co/a.jpg" }, "episodes": episodes, "duration": 24, "synonyms": [],
        "genres": ["Drama"], "isAdult": false, "description": "About", "startDate": { "year": 2020 }, "endDate": {},
    })
}

fn vn(id: &str) -> Value {
    json!({ "id": id, "olang": "ja", "titles": [{ "lang": "ja", "title": format!("物語{id}"), "latin": "Monogatari" }] })
}

fn answer(path: &str, query: &str, body: &Value) -> Value {
    match path {
        "/anilist" => {
            let variables = &body["variables"];
            let manga = |id, format| {
                let mut media = anime(id, "猫の本", "Neko no Hon", Value::Null);
                (media["type"], media["format"]) = (json!("MANGA"), json!(format));
                media
            };
            let all = match variables["type"].as_str() {
                Some("ANIME") if variables["format"] == "MOVIE" => vec![anime(30, "猫の映画", "Neko Movie", json!(1))],
                Some("ANIME") => vec![anime(1, "猫物語", "Nekomonogatari", json!(4)), anime(2, "猫", "Neko", Value::Null)],
                _ => vec![manga(20, "MANGA"), manga(21, "NOVEL")],
            };
            let wanted = |media: &Value| {
                let by_id = variables["ids"].as_array().is_none_or(|ids| ids.contains(&media["id"]));
                by_id && (variables["format"] != "NOVEL" || media["format"] == "NOVEL")
            };
            json!({ "data": { "Page": { "media": all.into_iter().filter(wanted).collect::<Vec<_>>() } } })
        }
        "/vndb/vn" if body["fields"].is_null() => json!({ "results": [{ "id": "v1" }] }),
        "/vndb/vn" => {
            let text = body["filters"].to_string();
            let ids = ["v1", "v2"].into_iter().filter(|id| text.contains("search") || text.contains(&format!("\"{id}\"")));
            json!({ "results": ids.map(vn).collect::<Vec<_>>() })
        }
        "/vndb/character" => json!({
            "results": [
                { "id": "c10", "name": "B", "vns": [{ "id": "v1", "role": "side", "spoiler": 0 }] },
                { "id": "c9", "name": "A", "vns": [{ "id": "v1", "role": "main", "spoiler": 0 }] },
                { "id": "c8", "name": "C", "vns": [{ "id": "v2", "role": "main", "spoiler": 0 }] },
            ],
            "more": false,
        }),
        "/jiten/media-deck/get-media-decks" if query.contains("mediaType=2") => json!({ "data": [
            { "deckId": 70, "mediaType": 2, "originalTitle": "猫の店", "releaseDate": "2020-01-01", "childrenDeckCount": 8, "links": [] },
        ] }),
        "/jiten/media-deck/by-link-id/4/1" | "/jiten/media-deck/by-link-id/2/v1" => json!([5]),
        "/jiten/media-deck/5/detail" => {
            json!({ "data": { "mainDeck": { "deckId": 5, "mediaType": 1, "difficultyRaw": 5, "characterCount": 9000 } } })
        }
        "/tvmaze/search/shows" => json!([
            { "show": { "id": 1, "name": "猫の店", "language": "Japanese", "premiered": "2020-04-01" } },
            { "show": { "id": 2, "name": "猫の国", "language": "Japanese" } },
            { "show": { "id": 3, "name": "Cats", "language": "English" } },
        ]),
        "/tvmaze/shows/2" => {
            json!({ "id": 2, "name": "猫の国", "language": "Japanese", "_embedded": { "episodes": [{ "season": 1 }, { "season": 1 }] } })
        }
        "/books" => json!({ "items": [{ "id": "abc", "volumeInfo": { "title": "猫", "language": "ja" } }] }),
        "/youtube/videos" => json!({ "items": [{
            "id": "dQw4w9WgXcQ", "contentDetails": { "duration": "PT1H2M40S" },
            "snippet": { "title": "動画", "channelId": "UC1", "channelTitle": "猫", "thumbnails": {} },
        }] }),
        "/youtube/channels" => json!({ "items": [{ "id": "UC1", "snippet": { "title": "猫チャンネル" } }] }),
        "/youtube/playlistItems" => json!({ "items": [{ "snippet": { "resourceId": { "videoId": "dQw4w9WgXcQ" } } }] }),
        "/youtube/playlists" => json!({ "items": [{ "id": "PL123", "snippet": { "title": "猫集" } }] }),
        _ => Value::Null,
    }
}

async fn handle(State(sources): State<Sources>, request: Request) -> Response {
    let (path, query) = (request.uri().path().to_string(), request.uri().query().unwrap_or_default().to_string());
    let bytes = axum::body::to_bytes(request.into_body(), 1 << 20).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap_or_default();
    sources.requests.lock().unwrap().push(format!("{path}?{query} {body}"));
    if sources.down.load(Ordering::SeqCst) {
        return StatusCode::BAD_GATEWAY.into_response();
    }
    match answer(&path, &query, &body) {
        Value::Null => StatusCode::NOT_FOUND.into_response(),
        answer => Json(answer).into_response(),
    }
}

impl Sources {
    pub async fn start() -> (Self, Config) {
        let sources = Self::default();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let app = Router::new().fallback(handle).with_state(sources.clone());
        tokio::spawn(async move { axum::serve(listener, app).await });
        let config = Config {
            anilist: format!("{base}/anilist"),
            vndb: format!("{base}/vndb"),
            jiten: format!("{base}/jiten"),
            tvmaze: format!("{base}/tvmaze"),
            google_books: format!("{base}/books"),
            youtube: format!("{base}/youtube"),
            youtube_key: Some("secret".into()),
            ..Config::default()
        };
        (sources, config)
    }

    pub fn set_down(&self, down: bool) {
        self.down.store(down, Ordering::SeqCst);
    }

    /// Counts the requests that contain a text, and forgets all requests.
    pub fn take(&self, text: &str) -> usize {
        std::mem::take(&mut *self.requests.lock().unwrap()).iter().filter(|request| request.contains(text)).count()
    }
}
