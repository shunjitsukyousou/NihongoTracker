//! Videos, channels, and playlists from YouTube. The app stores channels, not single videos.
use std::collections::HashMap;

use reqwest::Url;
use serde_json::{json, Value};

use super::{description, items, title, Sources};
use crate::error::{ApiError, Result};

const PAGE_SIZE: usize = 50;
const MAX_VIDEOS: usize = 200;

/// Reads the address of a video or a playlist, also without `https://`.
fn parse(address: &str) -> Option<Url> {
    let address = address.trim();
    let has_scheme = address.starts_with("https://") || address.starts_with("http://");
    let url = Url::parse(&if has_scheme { address.to_string() } else { format!("https://{address}") }).ok()?;
    let host = url.host_str()?;
    (host == "youtu.be" || host == "youtube.com" || host.ends_with(".youtube.com")).then_some(url)
}

fn parameter(url: &Url, name: &str) -> Option<String> {
    url.query_pairs().find(|(key, _)| key == name).map(|(_, value)| value.into_owned())
}

pub fn video_id(address: &str) -> Option<String> {
    let url = parse(address)?;
    let mut parts = url.path_segments()?.filter(|part| !part.is_empty());
    let id = match (url.host_str(), parts.next()) {
        (Some("youtu.be"), first) => first.map(String::from),
        (_, Some("watch")) => parameter(&url, "v"),
        (_, Some("live" | "shorts" | "embed" | "v")) => parts.next().map(String::from),
        _ => None,
    };
    let is_id = |id: &String| id.len() == 11 && id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-');
    id.filter(is_id)
}

pub fn playlist_id(address: &str) -> Option<String> {
    parameter(&parse(address)?, "list").filter(|id| id.len() > 2)
}

/// Minutes of a duration such as `PT1H2M30S`.
fn minutes(duration: &str) -> i64 {
    let (mut seconds, mut number) = (0, 0);
    for letter in duration.split_once('T').map_or("", |(_, time)| time).chars() {
        if let Some(digit) = letter.to_digit(10) {
            number = number * 10 + i64::from(digit);
            continue;
        }
        seconds += number * if letter == 'H' { 3600 } else if letter == 'M' { 60 } else { 1 };
        number = 0;
    }
    (seconds + 30) / 60
}

fn convert(item: &Value) -> Value {
    let snippet = &item["snippet"];
    let images = &snippet["thumbnails"];
    let image = ["high", "medium"].iter().find_map(|size| images[*size]["url"].as_str());
    title(json!({
        "contentId": item["id"],
        "title": { "contentTitleNative": snippet["title"], "contentTitleEnglish": snippet["title"] },
        "contentImage": image,
        "description": description(Some(snippet["description"].as_str().unwrap_or_default()), "eng"),
        "type": "video",
        "episodeDuration": item["contentDetails"]["duration"].as_str().map(minutes),
        "isAdult": false,
    }))
}

/// A video with its channel. The video still knows the name of a channel that is gone.
fn with_channel(video: &Value, channels: &HashMap<String, Value>) -> Value {
    let snippet = &video["snippet"];
    let channel = snippet["channelId"].as_str().and_then(|id| channels.get(id)).map(convert);
    let channel = channel.unwrap_or_else(|| {
        json!({
            "contentId": snippet["channelId"],
            "title": { "contentTitleNative": snippet["channelTitle"], "contentTitleEnglish": snippet["channelTitle"] },
            "description": [],
            "type": "video",
            "isAdult": false,
        })
    });
    json!({ "video": convert(video), "channel": channel })
}

impl Sources {
    async fn youtube(&self, kind: &str, query: &[(&str, &str)]) -> Result<Value> {
        let Some(key) = &self.config.youtube_key else {
            let message = "Set YOUTUBE_API_KEY to read YouTube videos";
            return Err(ApiError::new("media.youtubeKeyMissing", 400, message));
        };
        let query: Vec<(&str, &str)> = query.iter().copied().chain([("key", key.as_str())]).collect();
        Ok(self.get(&format!("{}/{kind}", self.config.youtube), &query).await?.unwrap_or_default())
    }

    async fn youtube_items(&self, kind: &str, part: &str, ids: &[String]) -> Result<HashMap<String, Value>> {
        let mut found = HashMap::new();
        for ids in ids.chunks(PAGE_SIZE) {
            let page = self.youtube(kind, &[("part", part), ("id", &ids.join(","))]).await?;
            found.extend(items(&page["items"]).filter_map(|item| Some((item["id"].as_str()?.into(), item.clone()))));
        }
        Ok(found)
    }

    async fn youtube_videos(&self, ids: &[String]) -> Result<Vec<Value>> {
        let videos = self.youtube_items("videos", "snippet,contentDetails", ids).await?;
        let mut channels: Vec<String> =
            videos.values().filter_map(|video| video["snippet"]["channelId"].as_str()).map(String::from).collect();
        channels.sort();
        channels.dedup();
        let channels = self.youtube_items("channels", "snippet", &channels).await?;
        Ok(ids.iter().filter_map(|id| videos.get(id)).map(|video| with_channel(video, &channels)).collect())
    }

    pub async fn youtube_channel(&self, id: &str) -> Result<Option<Value>> {
        Ok(self.youtube_items("channels", "snippet", &[id.to_string()]).await?.get(id).map(convert))
    }

    /// The video and its channel.
    pub async fn youtube_video(&self, address: &str) -> Result<Option<Value>> {
        let Some(id) = video_id(address) else { return Ok(None) };
        Ok(self.youtube_videos(&[id]).await?.into_iter().next())
    }

    /// The title and the videos of a playlist, at most `MAX_VIDEOS`.
    pub async fn youtube_playlist(&self, id: &str) -> Result<Option<Value>> {
        let (mut ids, mut page) = (Vec::new(), String::new());
        let truncated = loop {
            let size = PAGE_SIZE.to_string();
            let mut query = vec![("part", "snippet"), ("playlistId", id), ("maxResults", size.as_str())];
            if !page.is_empty() {
                query.push(("pageToken", &page));
            }
            let found = self.youtube("playlistItems", &query).await?;
            let videos = items(&found["items"]).filter_map(|item| item["snippet"]["resourceId"]["videoId"].as_str());
            ids.extend(videos.map(String::from));
            page = found["nextPageToken"].as_str().unwrap_or_default().to_string();
            if ids.len() > MAX_VIDEOS || page.is_empty() {
                break ids.len() > MAX_VIDEOS;
            }
        };
        ids.truncate(MAX_VIDEOS);
        if ids.is_empty() {
            return Ok(None);
        }
        let playlists = self.youtube_items("playlists", "snippet", &[id.to_string()]).await.unwrap_or_default();
        let name = playlists.get(id).and_then(|playlist| playlist["snippet"]["title"].as_str());
        Ok(Some(json!({
            "playlistTitle": name.unwrap_or("YouTube Playlist"),
            "truncated": truncated,
            "videos": self.youtube_videos(&ids).await?,
        })))
    }
}
