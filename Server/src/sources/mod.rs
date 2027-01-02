//! The web services that know titles. Each module turns the data of one service into the title
//! format of the app. Nothing in here stores a title.
pub mod anilist;
pub mod anilist_search;
mod check;
pub mod google_books;
pub mod igdb;
pub mod jiten;
pub mod open_library;
pub mod manga_updates;
pub mod tvmaze;
pub mod vn_search;
pub mod vndb;
pub mod youtube;

use std::collections::HashMap;
use std::env;
use std::future::Future;
use std::time::Duration;

use reqwest::{header, Client, RequestBuilder, StatusCode};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::taste::{Feature, Features};

/// The start of the message of a source that gave no usable answer.
const NO_ANSWER: &str = "A media source did not answer: ";
const TIMEOUT: Duration = Duration::from_secs(10);
const MAX_ATTEMPTS: u64 = 5;
const RETRY_SECONDS: u64 = 30;
const MAX_RETRY_SECONDS: u64 = 5 * 60;

/// The addresses and keys of the services.
#[derive(Clone, Default)]
pub struct Config {
    pub anilist: String,
    pub vndb: String,
    pub jiten: String,
    pub tvmaze: String,
    pub manga_updates: String,
    pub igdb: String,
    pub twitch: String,
    pub google_books: String,
    pub open_library: String,
    pub youtube: String,
    /// The YouTube web site, for InnerTube, oEmbed, and the client version.
    pub youtube_web: String,
    pub google_books_key: Option<String>,
    pub youtube_key: Option<String>,
    /// The client ID and the secret.
    pub igdb_keys: Option<(String, String)>,
    /// The address of AnkiConnect. It is not a source of titles, but it is a web service too.
    /// Empty turns it off.
    pub anki: String,
    pub anki_key: Option<String>,
    /// Lets the links of free reading go to this computer. Only tests use it.
    pub local_links: bool,
    /// Multiplies the pauses between the requests of background work. Tests use 0.
    pub pace: u32,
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
            manga_updates: "https://api.mangaupdates.com/v1".into(),
            igdb: "https://api.igdb.com/v4".into(),
            twitch: "https://id.twitch.tv/oauth2/token".into(),
            google_books: "https://www.googleapis.com/books/v1/volumes".into(),
            open_library: "https://openlibrary.org/search.json".into(),
            youtube: "https://www.googleapis.com/youtube/v3".into(),
            youtube_web: "https://www.youtube.com".into(),
            google_books_key: setting("GOOGLE_BOOKS_API_KEY"),
            youtube_key: setting("YOUTUBE_API_KEY"),
            igdb_keys: setting("IGDB_CLIENT_ID").zip(setting("IGDB_CLIENT_SECRET")),
            anki: setting("ANKICONNECT_URL").unwrap_or_else(|| crate::anki::DEFAULT_URL.into()),
            anki_key: setting("ANKICONNECT_KEY"),
            local_links: false,
            pace: 1,
        }
    }
}

pub struct Sources {
    pub config: Config,
    http: Client,
    igdb_token: igdb::Token,
    youtube_client: youtube::ClientVersion,
}

impl Sources {
    pub fn new(config: Config) -> Self {
        let http = Client::builder().timeout(TIMEOUT).user_agent("NihongoTracker").build();
        Self {
            config,
            http: http.expect("the settings of the client are valid"),
            igdb_token: igdb::Token::default(),
            youtube_client: youtube::ClientVersion::default(),
        }
    }

    async fn get(&self, url: &str, query: &[(&str, &str)]) -> Result<Option<Value>> {
        send(self.http.get(url).query(query)).await
    }

    async fn post(&self, url: &str, body: &Value) -> Result<Value> {
        Ok(send(self.http.post(url).json(body)).await?.unwrap_or_default())
    }

    pub async fn pause(&self, time: Duration) {
        tokio::time::sleep(time * self.config.pace).await;
    }

    /// Repeats a request while the service is busy. Only for background work, because it can wait
    /// for minutes.
    pub async fn patiently<T, F>(&self, mut request: impl FnMut() -> F) -> std::result::Result<T, Failure>
    where
        F: Future<Output = std::result::Result<T, Failure>>,
    {
        let mut attempt = 1;
        loop {
            match request().await {
                Err(Failure::Status { code, retry_after })
                    if attempt < MAX_ATTEMPTS && (code == StatusCode::TOO_MANY_REQUESTS || code.is_server_error()) =>
                {
                    let seconds = retry_after.unwrap_or(RETRY_SECONDS * attempt).min(MAX_RETRY_SECONDS);
                    self.pause(Duration::from_secs(seconds)).await;
                    attempt += 1;
                }
                answer => return answer,
            }
        }
    }
}

/// The titles that the users of a source connected to a title.
#[derive(Clone, Default, Serialize, Deserialize)]
pub struct Related {
    /// Cards with `relation`. The closest relations come first.
    pub relations: Vec<Value>,
    /// Cards with `votes`. The one with the most votes comes first.
    pub recommendations: Vec<Value>,
    /// What the source says about the title itself. See `facts`.
    pub facts: Value,
}

/// The makers of a fact. The page opens the other works of a maker by the ID. See `makers::Id`.
fn named(list: Vec<Feature>) -> Value {
    list.into_iter().map(|maker| json!({ "id": maker.id, "name": maker.name })).collect()
}

/// The facts of a title that the page shows and the app does not save. `more` has the fields that
/// only one source gives. A list without values is empty, and another missing value is null.
fn facts(features: Features, more: Value) -> Value {
    let mut facts = json!({
        "tags": features.tags.into_iter().map(|tag| tag.name).collect::<Vec<_>>(),
        "makers": named(features.developers),
        "writers": named(features.writers),
        "directors": named(features.directors),
    });
    for (field, value) in more.as_object().into_iter().flatten() {
        facts[field] = value.clone();
    }
    facts
}

/// Adds the names in their own language to the makers of the facts. `people` has each maker as its source gives it.
fn with_originals<'a>(mut facts: Value, people: impl Iterator<Item = (String, Option<&'a str>)>) -> Value {
    let originals: HashMap<String, Option<&str>> = people.collect();
    for list in facts.as_object_mut().into_iter().flat_map(|facts| facts.values_mut()).filter_map(Value::as_array_mut) {
        for maker in list.iter_mut().filter(|maker| maker["id"].is_string()) {
            let original = originals.get(maker["id"].as_str().unwrap_or_default()).copied().flatten();
            if let Some(original) = original.filter(|original| !original.is_empty() && maker["name"] != **original) {
                maker["original"] = json!(original);
            }
        }
    }
    facts
}

/// One page of the titles of a person or a studio. The most popular ones come first.
#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Works {
    pub name: String,
    pub original: Option<String>,
    /// Cards with `year` and `roles`, and with `characters` for a voice actor. AniList gives a title again for
    /// each role of a person.
    pub titles: Vec<Value>,
    pub has_more: bool,
}

/// Other relations come after these, in the order of the source.
const CLOSEST_RELATIONS: [&str; 9] = [
    "source", "adaptation", "original_game", "prequel", "sequel", "parent", "side_story", "fandisc", "same_series",
];
const LOOSEST_RELATIONS: [&str; 2] = ["character", "other"];

impl Related {
    fn new(mut relations: Vec<Value>, recommendations: Vec<Value>, facts: Value) -> Self {
        relations.sort_by_key(|item| {
            let place = |names: &[&str]| names.iter().position(|name| item["relation"] == *name);
            let last = place(&LOOSEST_RELATIONS).map(|place| CLOSEST_RELATIONS.len() + 1 + place);
            place(&CLOSEST_RELATIONS).or(last).unwrap_or(CLOSEST_RELATIONS.len())
        });
        Self { relations, recommendations, facts }
    }
}

/// Why a service gave no usable answer.
#[derive(Debug)]
pub enum Failure {
    Status { code: StatusCode, retry_after: Option<u64> },
    Other(String),
}

impl Failure {
    pub fn is(&self, wanted: StatusCode) -> bool {
        matches!(self, Failure::Status { code, .. } if *code == wanted)
    }
}

impl std::fmt::Display for Failure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Failure::Status { code, .. } => write!(f, "status {code}"),
            Failure::Other(reason) => write!(f, "{reason}"),
        }
    }
}

impl From<Failure> for ApiError {
    fn from(failure: Failure) -> Self {
        ApiError::new("media.sourceUnavailable", 502, format!("{NO_ANSWER}{failure}"))
    }
}

/// A `reqwest` error text can hold a key in its address, so this removes the address.
impl From<reqwest::Error> for Failure {
    fn from(error: reqwest::Error) -> Self {
        Failure::Other(error.without_url().to_string())
    }
}

async fn answer_of(request: RequestBuilder) -> std::result::Result<reqwest::Response, Failure> {
    let response = request.send().await?;
    let code = response.status();
    if !code.is_success() {
        let seconds = response.headers().get(header::RETRY_AFTER).and_then(|value| value.to_str().ok()?.parse().ok());
        return Err(Failure::Status { code, retry_after: seconds });
    }
    Ok(response)
}

async fn request<T: DeserializeOwned>(request: RequestBuilder) -> std::result::Result<T, Failure> {
    Ok(answer_of(request).await?.json().await?)
}

async fn request_text(request: RequestBuilder) -> std::result::Result<String, Failure> {
    Ok(answer_of(request).await?.text().await?)
}

/// Sends a request. `None` means that the service does not know the item.
async fn send(builder: RequestBuilder) -> Result<Option<Value>> {
    match request(builder).await {
        Err(failure) if failure.is(StatusCode::NOT_FOUND) => Ok(None),
        answer => Ok(Some(answer?)),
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
pub fn year(date: Option<&str>) -> Option<i64> {
    date?.get(..4)?.parse().ok()
}
