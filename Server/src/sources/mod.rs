//! The web services that know titles. Each module turns the data of one service into the title
//! format of the app. Nothing in here stores a title.
pub mod anilist;
pub mod google_books;
pub mod igdb;
pub mod jiten;
pub mod tvmaze;
pub mod vndb;
pub mod youtube;

use std::env;
use std::time::Duration;

use reqwest::{Client, RequestBuilder, StatusCode};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};

const TIMEOUT: Duration = Duration::from_secs(10);

/// The addresses and keys of the services.
#[derive(Clone, Default)]
pub struct Config {
    pub anilist: String,
    pub vndb: String,
    pub jiten: String,
    pub tvmaze: String,
    pub igdb: String,
    pub twitch: String,
    pub google_books: String,
    pub youtube: String,
    pub google_books_key: Option<String>,
    pub youtube_key: Option<String>,
    /// The client ID and the secret.
    pub igdb_keys: Option<(String, String)>,
}

impl Config {
    pub fn from_env() -> Self {
        let setting = |name: &str| env::var(name).ok().map(|value| value.trim().to_string()).filter(|value| !value.is_empty());
        Self {
            anilist: "https://graphql.anilist.co".into(),
            vndb: "https://api.vndb.org/kana".into(),
            jiten: setting("JITEN_API_URL")
                .map_or_else(|| "https://api.jiten.moe/api".into(), |url| url.trim_end_matches('/').into()),
            tvmaze: "https://api.tvmaze.com".into(),
            igdb: "https://api.igdb.com/v4".into(),
            twitch: "https://id.twitch.tv/oauth2/token".into(),
            google_books: "https://www.googleapis.com/books/v1/volumes".into(),
            youtube: "https://www.googleapis.com/youtube/v3".into(),
            google_books_key: setting("GOOGLE_BOOKS_API_KEY"),
            youtube_key: setting("YOUTUBE_API_KEY"),
            igdb_keys: setting("IGDB_CLIENT_ID").zip(setting("IGDB_CLIENT_SECRET")),
        }
    }
}

pub struct Sources {
    pub config: Config,
    http: Client,
    igdb_token: igdb::Token,
}

impl Sources {
    pub fn new(config: Config) -> Self {
        let http = Client::builder().timeout(TIMEOUT).user_agent("NihongoTracker").build();
        Self { config, http: http.expect("the settings of the client are valid"), igdb_token: igdb::Token::default() }
    }

    async fn get(&self, url: &str, query: &[(&str, &str)]) -> Result<Option<Value>> {
        send(self.http.get(url).query(query)).await
    }

    async fn post(&self, url: &str, body: &Value) -> Result<Value> {
        Ok(send(self.http.post(url).json(body)).await?.unwrap_or_default())
    }
}

/// The error of a service that did not answer. A `reqwest` error text can hold a key in its
/// address, so this removes the address.
fn unavailable(error: reqwest::Error) -> ApiError {
    failed(error.without_url().to_string())
}

fn failed(reason: String) -> ApiError {
    ApiError::new("media.sourceUnavailable", 502, format!("A media source did not answer: {reason}"))
}

/// Sends a request. `None` means that the service does not know the item.
async fn send(request: RequestBuilder) -> Result<Option<Value>> {
    let response = request.send().await.map_err(unavailable)?;
    match response.status() {
        StatusCode::NOT_FOUND => Ok(None),
        status if status.is_success() => response.json().await.map(Some).map_err(unavailable),
        status => Err(failed(format!("status {status}"))),
    }
}

/// Removes the fields without a value.
fn title(mut fields: Value) -> Value {
    if let Some(fields) = fields.as_object_mut() {
        fields.retain(|_, value| !value.is_null());
        if let Some(names) = fields.get_mut("title").and_then(Value::as_object_mut) {
            names.retain(|_, value| !value.is_null());
        }
    }
    fields
}

fn text<'a>(value: &'a Value, field: &str) -> Option<&'a str> {
    value[field].as_str().filter(|text| !text.is_empty())
}

fn items(value: &Value) -> impl Iterator<Item = &Value> {
    value.as_array().into_iter().flatten()
}

fn description(text: Option<&str>, language: &str) -> Value {
    json!(text.map(|text| json!({ "description": text, "language": language })).into_iter().collect::<Vec<_>>())
}

/// The year at the start of a date.
fn year(date: Option<&str>) -> Option<i64> {
    date?.get(..4)?.parse().ok()
}
