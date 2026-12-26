//! Videos, channels, and playlists from YouTube. The app stores channels, not single videos.
//!
//! Each lookup tries these ways in this order. A way runs only when the ways before it fail or
//! find nothing.
//! 1. InnerTube, the API of the YouTube web page. It needs no key.
//! 2. oEmbed. It needs no key, but it gives no length and no playlists.
//! 3. The YouTube Data API, only when `YOUTUBE_API_KEY` is set.
use std::collections::{HashMap, HashSet};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use reqwest::header::{ACCEPT_LANGUAGE, USER_AGENT};
use reqwest::{RequestBuilder, Url};
use serde_json::{json, Value};

use super::{description, items, send, text, title, Failure, Sources};
use crate::error::{ApiError, Result};

const PAGE_SIZE: usize = 50;
const MAX_VIDEOS: usize = 200;
/// InnerTube gives about 100 videos on each page of a playlist. This limit stops a loop of pages.
const MAX_PAGES: usize = 10;
/// InnerTube reads at most this number of channels for a playlist. Other videos keep only the
/// name of their channel.
const MAX_CHANNELS: usize = 20;
/// The InnerTube client version when the YouTube page does not give one.
const CLIENT_VERSION: &str = "2.20251201.01.00";
const VERSION_KEEP: Duration = Duration::from_secs(24 * 3600);
const VERSION_RETRY: Duration = Duration::from_secs(3600);
/// YouTube gives the full page to a usual browser.
const AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
/// oEmbed and InnerTube need the public address, also when tests change the base address.
const WEB: &str = "https://www.youtube.com";

/// The InnerTube client version of the YouTube page, with the time when the server reads it again.
#[derive(Default)]
pub struct ClientVersion(Mutex<Option<(String, Instant)>>);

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

fn unavailable() -> ApiError {
    ApiError::new("media.youtubeUnavailable", 502, "YouTube did not answer. Try again later, or set YOUTUBE_API_KEY")
}

fn failure(reason: &str) -> ApiError {
    Failure::Other(reason.into()).into()
}

/// A video from InnerTube or oEmbed.
#[derive(Debug, Default, PartialEq)]
struct Video {
    id: String,
    title: String,
    seconds: Option<i64>,
    channel_id: Option<String>,
    channel_name: Option<String>,
    image: Option<String>,
    description: String,
}

fn video_title(video: &Video) -> Value {
    title(json!({
        "contentId": video.id,
        "title": { "contentTitleNative": video.title, "contentTitleEnglish": video.title },
        "contentImage": video.image,
        "description": description(Some(&video.description), "eng"),
        "type": "video",
        "episodeDuration": video.seconds.map(|seconds| (seconds + 30) / 60),
        "isAdult": false,
    }))
}

/// A channel with only its name, when no source gives more.
fn channel_stub(id: &Value, name: &Value) -> Value {
    json!({
        "contentId": id,
        "title": { "contentTitleNative": name, "contentTitleEnglish": name },
        "description": [],
        "type": "video",
        "isAdult": false,
    })
}

/// A video with its channel, in the format of the Data API path.
fn pair(video: &Video, channels: &HashMap<String, Value>) -> Value {
    let id = video.channel_id.as_deref().unwrap_or_default();
    let channel = channels.get(id).cloned().unwrap_or_else(|| channel_stub(&json!(id), &json!(video.channel_name)));
    json!({ "video": video_title(video), "channel": channel })
}

/// Calls `visit` with each key and value of a JSON tree, parents before children.
fn walk<'a>(value: &'a Value, visit: &mut impl FnMut(&str, &'a Value)) {
    match value {
        Value::Object(fields) => {
            for (key, value) in fields {
                visit(key, value);
                walk(value, visit);
            }
        }
        Value::Array(list) => list.iter().for_each(|value| walk(value, visit)),
        _ => {}
    }
}

/// The text of an InnerTube text field, which has `simpleText` or `runs`.
fn words(value: &Value) -> Option<String> {
    if let Some(text) = value["simpleText"].as_str().or_else(|| value["content"].as_str()) {
        return Some(text.into());
    }
    let runs: String = items(&value["runs"]).filter_map(|run| run["text"].as_str()).collect();
    (!runs.is_empty()).then_some(runs)
}

/// A number that InnerTube can send as a text.
fn number(value: &Value) -> Option<i64> {
    value.as_i64().or_else(|| value.as_str()?.parse().ok())
}

/// Seconds of a length such as `1:02:40`.
fn clock_seconds(text: &str) -> Option<i64> {
    text.trim().split(':').try_fold(0, |total, part| Some(total * 60 + part.parse::<i64>().ok()?))
}

/// The largest image with a width of 640 pixels or less, or else the last image.
fn image(thumbnails: &Value) -> Option<String> {
    let list: Vec<&Value> = items(thumbnails).filter(|image| image["url"].is_string()).collect();
    let small = list.iter().filter(|image| image["width"].as_i64().is_some_and(|width| width <= 640));
    let url = small.max_by_key(|image| image["width"].as_i64()).or(list.last())?["url"].as_str()?;
    Some(url.strip_prefix("//").map_or_else(|| url.to_string(), |rest| format!("https://{rest}")))
}

/// Finds the InnerTube client version, such as `2.20251201.01.00`, in the YouTube page.
fn find_version(page: &str) -> Option<String> {
    ["\"INNERTUBE_CLIENT_VERSION\"", "\"clientVersion\""].iter().find_map(|key| {
        page.match_indices(key).find_map(|(start, _)| {
            let rest = page[start + key.len()..].trim_start().strip_prefix(':')?.trim_start().strip_prefix('"')?;
            let version = &rest[..rest.find('"')?];
            let (major, minor) = version.split_once('.')?;
            let is_plain = version.bytes().all(|byte| byte.is_ascii_digit() || byte == b'.');
            let is_date = minor.len() >= 8 && minor.bytes().take(8).all(|byte| byte.is_ascii_digit());
            (is_plain && major == "2" && is_date).then(|| version.to_string())
        })
    })
}

/// The video of an InnerTube `player` answer. The status `ERROR` means that YouTube has no such
/// video. Other answers without details, such as a check for bots, are failures.
fn parse_player(answer: &Value) -> Result<Option<Video>> {
    let details = &answer["videoDetails"];
    let (Some(id), Some(name)) = (text(details, "videoId"), details["title"].as_str()) else {
        if answer["playabilityStatus"]["status"] == "ERROR" {
            return Ok(None);
        }
        return Err(failure("InnerTube gave no video details"));
    };
    Ok(Some(Video {
        id: id.into(),
        title: name.into(),
        seconds: number(&details["lengthSeconds"]),
        channel_id: text(details, "channelId").map(String::from),
        channel_name: text(details, "author").map(String::from),
        image: image(&details["thumbnail"]["thumbnails"]),
        description: details["shortDescription"].as_str().unwrap_or_default().into(),
    }))
}

/// The channel of an InnerTube `browse` answer, with the ID that the caller asked for.
fn parse_channel(answer: &Value, id: &str) -> Option<Value> {
    let channel = &answer["metadata"]["channelMetadataRenderer"];
    let name = text(channel, "title")?;
    Some(title(json!({
        "contentId": id,
        "title": { "contentTitleNative": name, "contentTitleEnglish": name },
        "contentImage": image(&channel["avatar"]["thumbnails"]),
        "description": description(Some(channel["description"].as_str().unwrap_or_default()), "eng"),
        "type": "video",
        "isAdult": false,
    })))
}

/// A video of a playlist page. Deleted and private videos have no channel, so they are skipped.
fn playlist_video(item: &Value) -> Option<Video> {
    let byline = items(&item["shortBylineText"]["runs"]).next()?;
    let seconds = number(&item["lengthSeconds"]).or_else(|| clock_seconds(&words(&item["lengthText"])?));
    Some(Video {
        id: text(item, "videoId")?.into(),
        title: words(&item["title"])?,
        seconds,
        channel_id: Some(text(&byline["navigationEndpoint"]["browseEndpoint"], "browseId")?.into()),
        channel_name: text(byline, "text").map(String::from),
        image: image(&item["thumbnail"]["thumbnails"]),
        description: String::new(),
    })
}

/// The title, the videos, and the token of the next page of an InnerTube playlist page.
fn parse_playlist(answer: &Value) -> (Option<String>, Vec<Video>, Option<String>) {
    let name = text(&answer["metadata"]["playlistMetadataRenderer"], "title")
        .map(String::from)
        .or_else(|| words(&answer["header"]["playlistHeaderRenderer"]["title"]))
        .or_else(|| text(&answer["header"]["pageHeaderRenderer"], "pageTitle").map(String::from));
    let (mut videos, mut next) = (Vec::new(), None);
    walk(answer, &mut |key, value| match key {
        "playlistVideoRenderer" => videos.extend(playlist_video(value)),
        "continuationItemRenderer" if next.is_none() => walk(value, &mut |key, value| {
            if key == "continuationCommand" && next.is_none() {
                next = text(value, "token").map(String::from);
            }
        }),
        _ => {}
    });
    (name, videos, next)
}

/// The video of an oEmbed answer. The channel ID comes from the channel address, so it can be a
/// handle such as `@name`.
fn parse_oembed(answer: &Value, id: &str) -> Option<Video> {
    let path = text(answer, "author_url")?.split_once("youtube.com/")?.1;
    let mut parts = path.split(['/', '?', '#']);
    let channel = match parts.next()? {
        "channel" => parts.next().filter(|id| id.starts_with("UC"))?,
        handle if handle.len() > 1 && handle.starts_with('@') => handle,
        _ => return None,
    };
    Some(Video {
        id: id.into(),
        title: text(answer, "title")?.into(),
        seconds: None,
        channel_id: Some(channel.into()),
        channel_name: text(answer, "author_name").map(String::from),
        image: text(answer, "thumbnail_url").map(String::from),
        description: String::new(),
    })
}

/// Keeps whether a way of a lookup answered.
#[derive(Default)]
struct Chain {
    answered: bool,
}

impl Chain {
    /// Gives the item of a way. A failed way gives nothing, so the next way can try.
    fn take<T>(&mut self, answer: Result<Option<T>>) -> Option<T> {
        self.answered |= answer.is_ok();
        answer.ok().flatten()
    }

    /// No way found the item. This is an error only when no way answered.
    fn end<T>(self) -> Result<Option<T>> {
        if self.answered {
            Ok(None)
        } else {
            Err(unavailable())
        }
    }
}

/// The format of the Data API.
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

/// A video of the Data API with its channel. The video still knows the name of a channel that is gone.
fn with_channel(video: &Value, channels: &HashMap<String, Value>) -> Value {
    let snippet = &video["snippet"];
    let channel = snippet["channelId"].as_str().and_then(|id| channels.get(id)).map(convert);
    let channel = channel.unwrap_or_else(|| channel_stub(&snippet["channelId"], &snippet["channelTitle"]));
    json!({ "video": convert(video), "channel": channel })
}

impl Sources {
    fn web(&self, request: RequestBuilder) -> RequestBuilder {
        request.header(USER_AGENT, AGENT).header(ACCEPT_LANGUAGE, "en-US,en")
    }

    /// Reads the client version from the YouTube page at most once a day, or once an hour after a
    /// failure.
    async fn client_version(&self) -> String {
        let kept = self.youtube_client.0.lock().unwrap().clone();
        if let Some((version, _)) = kept.filter(|(_, until)| Instant::now() < *until) {
            return version;
        }
        let page = async {
            let request = self.http.get(format!("{}/", self.config.youtube_web)).query(&[("hl", "en"), ("gl", "US")]);
            self.web(request).send().await?.error_for_status()?.text().await
        };
        let found = page.await.ok().as_deref().and_then(find_version);
        let keep = if found.is_some() { VERSION_KEEP } else { VERSION_RETRY };
        let version = found.unwrap_or_else(|| CLIENT_VERSION.into());
        *self.youtube_client.0.lock().unwrap() = Some((version.clone(), Instant::now() + keep));
        version
    }

    async fn innertube(&self, endpoint: &str, mut body: Value) -> Result<Option<Value>> {
        let version = self.client_version().await;
        let client = json!({ "clientName": "WEB", "clientVersion": version, "hl": "en", "gl": "US" });
        body["context"] = json!({ "client": client });
        let url = format!("{}/youtubei/v1/{endpoint}", self.config.youtube_web);
        send(self.web(self.http.post(url).query(&[("prettyPrint", "false")]).json(&body))).await
    }

    async fn innertube_channel(&self, id: &str) -> Result<Option<Value>> {
        let mut browse_id = id.to_string();
        if id.starts_with('@') {
            let found = self.innertube("navigation/resolve_url", json!({ "url": format!("{WEB}/{id}") })).await?;
            let found = found.as_ref().and_then(|found| text(&found["endpoint"]["browseEndpoint"], "browseId"));
            let Some(found) = found else { return Ok(None) };
            browse_id = found.into();
        }
        let Some(answer) = self.innertube("browse", json!({ "browseId": browse_id })).await? else { return Ok(None) };
        parse_channel(&answer, id).map(Some).ok_or_else(|| failure("InnerTube gave no channel"))
    }

    /// The channels of the videos, at most `MAX_CHANNELS`. A channel that fails is not in the result.
    async fn innertube_channels(&self, videos: &[Video]) -> HashMap<String, Value> {
        let mut ids: Vec<&str> = Vec::new();
        for id in videos.iter().filter_map(|video| video.channel_id.as_deref()) {
            if !ids.contains(&id) {
                ids.push(id);
            }
        }
        let mut found = HashMap::new();
        for id in ids.into_iter().take(MAX_CHANNELS) {
            if let Ok(Some(channel)) = self.innertube_channel(id).await {
                found.insert(id.to_string(), channel);
            }
        }
        found
    }

    async fn innertube_video(&self, id: &str) -> Result<Option<Value>> {
        let Some(answer) = self.innertube("player", json!({ "videoId": id })).await? else { return Ok(None) };
        let Some(video) = parse_player(&answer)? else { return Ok(None) };
        let channels = self.innertube_channels(std::slice::from_ref(&video)).await;
        Ok(Some(pair(&video, &channels)))
    }

    /// A page that fails after the first one ends the list, and the list is then marked as truncated.
    async fn innertube_playlist(&self, id: &str) -> Result<Option<Value>> {
        let browse = json!({ "browseId": format!("VL{id}") });
        let Some(answer) = self.innertube("browse", browse).await? else { return Ok(None) };
        let (name, mut videos, mut next) = parse_playlist(&answer);
        let (mut pages, mut truncated) = (1, false);
        while let Some(token) = next.take() {
            if videos.len() > MAX_VIDEOS || pages == MAX_PAGES {
                truncated = true;
                break;
            }
            pages += 1;
            let Ok(Some(page)) = self.innertube("browse", json!({ "continuation": token })).await else {
                truncated = true;
                break;
            };
            let (_, more, token) = parse_playlist(&page);
            videos.extend(more);
            next = token;
        }
        let mut seen = HashSet::new();
        videos.retain(|video| seen.insert(video.id.clone()));
        truncated |= videos.len() > MAX_VIDEOS;
        videos.truncate(MAX_VIDEOS);
        if videos.is_empty() {
            return Ok(None);
        }
        let channels = self.innertube_channels(&videos).await;
        Ok(Some(json!({
            "playlistTitle": name.as_deref().unwrap_or("YouTube Playlist"),
            "truncated": truncated,
            "videos": videos.iter().map(|video| pair(video, &channels)).collect::<Vec<_>>(),
        })))
    }

    async fn oembed_video(&self, id: &str) -> Result<Option<Value>> {
        let (url, query) = (format!("{}/oembed", self.config.youtube_web), format!("{WEB}/watch?v={id}"));
        let request = self.web(self.http.get(url).query(&[("url", query.as_str()), ("format", "json")]));
        let Some(answer) = send(request).await? else { return Ok(None) };
        let video = parse_oembed(&answer, id).ok_or_else(|| failure("oEmbed gave no video"))?;
        Ok(Some(pair(&video, &HashMap::new())))
    }

    async fn api(&self, kind: &str, query: &[(&str, &str)]) -> Result<Value> {
        let Some(key) = &self.config.youtube_key else { return Err(unavailable()) };
        let query: Vec<(&str, &str)> = query.iter().copied().chain([("key", key.as_str())]).collect();
        Ok(self.get(&format!("{}/{kind}", self.config.youtube), &query).await?.unwrap_or_default())
    }

    pub(super) async fn youtube_key_works(&self) -> Result<()> {
        self.api("i18nLanguages", &[("part", "id")]).await.map(drop)
    }

    async fn api_items(&self, kind: &str, part: &str, ids: &[String]) -> Result<HashMap<String, Value>> {
        let mut found = HashMap::new();
        for ids in ids.chunks(PAGE_SIZE) {
            let page = self.api(kind, &[("part", part), ("id", &ids.join(","))]).await?;
            found.extend(items(&page["items"]).filter_map(|item| Some((item["id"].as_str()?.into(), item.clone()))));
        }
        Ok(found)
    }

    async fn api_videos(&self, ids: &[String]) -> Result<Vec<Value>> {
        let videos = self.api_items("videos", "snippet,contentDetails", ids).await?;
        let mut channels: Vec<String> =
            videos.values().filter_map(|video| video["snippet"]["channelId"].as_str()).map(String::from).collect();
        channels.sort();
        channels.dedup();
        let channels = self.api_items("channels", "snippet", &channels).await?;
        Ok(ids.iter().filter_map(|id| videos.get(id)).map(|video| with_channel(video, &channels)).collect())
    }

    /// A handle such as `@name` comes from oEmbed. The channel keeps it as its ID.
    async fn api_channel(&self, id: &str) -> Result<Option<Value>> {
        if id.starts_with('@') {
            let page = self.api("channels", &[("part", "snippet"), ("forHandle", id)]).await?;
            let channel = items(&page["items"]).next().map(convert);
            return Ok(channel.map(|mut channel| {
                channel["contentId"] = json!(id);
                channel
            }));
        }
        Ok(self.api_items("channels", "snippet", &[id.to_string()]).await?.get(id).map(convert))
    }

    async fn api_playlist(&self, id: &str) -> Result<Option<Value>> {
        let (mut ids, mut page) = (Vec::new(), String::new());
        let truncated = loop {
            let size = PAGE_SIZE.to_string();
            let mut query = vec![("part", "snippet"), ("playlistId", id), ("maxResults", size.as_str())];
            if !page.is_empty() {
                query.push(("pageToken", &page));
            }
            let found = self.api("playlistItems", &query).await?;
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
        let playlists = self.api_items("playlists", "snippet", &[id.to_string()]).await.unwrap_or_default();
        let name = playlists.get(id).and_then(|playlist| playlist["snippet"]["title"].as_str());
        Ok(Some(json!({
            "playlistTitle": name.unwrap_or("YouTube Playlist"),
            "truncated": truncated,
            "videos": self.api_videos(&ids).await?,
        })))
    }

    pub async fn youtube_channel(&self, id: &str) -> Result<Option<Value>> {
        let mut chain = Chain::default();
        if let Some(found) = chain.take(self.innertube_channel(id).await) {
            return Ok(Some(found));
        }
        if self.config.youtube_key.is_some() {
            if let Some(found) = chain.take(self.api_channel(id).await) {
                return Ok(Some(found));
            }
        }
        chain.end()
    }

    /// The video and its channel. Without a length when only oEmbed answers.
    pub async fn youtube_video(&self, address: &str) -> Result<Option<Value>> {
        let Some(id) = video_id(address) else { return Ok(None) };
        let mut chain = Chain::default();
        if let Some(found) = chain.take(self.innertube_video(&id).await) {
            return Ok(Some(found));
        }
        if let Some(found) = chain.take(self.oembed_video(&id).await) {
            return Ok(Some(found));
        }
        if self.config.youtube_key.is_some() {
            let found = self.api_videos(std::slice::from_ref(&id)).await.map(|videos| videos.into_iter().next());
            if let Some(found) = chain.take(found) {
                return Ok(Some(found));
            }
        }
        chain.end()
    }

    /// The title and the videos of a playlist, at most `MAX_VIDEOS`. oEmbed has no playlists.
    pub async fn youtube_playlist(&self, id: &str) -> Result<Option<Value>> {
        let mut chain = Chain::default();
        if let Some(found) = chain.take(self.innertube_playlist(id).await) {
            return Ok(Some(found));
        }
        if self.config.youtube_key.is_some() {
            if let Some(found) = chain.take(self.api_playlist(id).await) {
                return Ok(Some(found));
            }
        }
        chain.end()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_client_version() {
        let page = r#"x{"INNERTUBE_CLIENT_VERSION": "2.20261215.01.00","clientVersion":"2.20250101.00.00"}"#;
        assert_eq!(find_version(page).as_deref(), Some("2.20261215.01.00"));
        let page = r#"{"clientVersion":"1.2","clientVersion":"2.20250101.00.00"}"#;
        assert_eq!(find_version(page).as_deref(), Some("2.20250101.00.00"));
        assert_eq!(find_version(r#"{"INNERTUBE_CLIENT_VERSION":"2.2025"}"#), None);
        assert_eq!(find_version("<html>"), None);
    }

    #[test]
    fn reads_a_player_answer() {
        let answer = json!({ "videoDetails": {
            "videoId": "dQw4w9WgXcQ", "title": "動画", "lengthSeconds": "95", "channelId": "UC1", "author": "猫",
            "thumbnail": { "thumbnails": [
                { "url": "//i.ytimg.com/a.jpg", "width": 168 },
                { "url": "https://i.ytimg.com/b.jpg" },
            ] },
        } });
        let video = parse_player(&answer).unwrap().unwrap();
        let expected = Video {
            id: "dQw4w9WgXcQ".into(),
            title: "動画".into(),
            seconds: Some(95),
            channel_id: Some("UC1".into()),
            channel_name: Some("猫".into()),
            image: Some("https://i.ytimg.com/a.jpg".into()),
            description: String::new(),
        };
        assert_eq!(video, expected);
        assert_eq!(video_title(&video)["episodeDuration"], 2);
        assert_eq!(parse_player(&json!({ "playabilityStatus": { "status": "ERROR" } })).unwrap(), None);
        assert!(parse_player(&json!({ "playabilityStatus": { "status": "LOGIN_REQUIRED" } })).is_err());
    }

    #[test]
    fn reads_a_playlist_page() {
        let video = |id: &str, length: Value| {
            json!({ "playlistVideoRenderer": {
                "videoId": id, "title": { "simpleText": "動画" }, "lengthText": length,
                "shortBylineText": { "runs": [{
                    "text": "猫", "navigationEndpoint": { "browseEndpoint": { "browseId": "UC1" } },
                }] },
            } })
        };
        let title = json!({ "runs": [{ "text": "[Deleted video]" }] });
        let deleted = json!({ "playlistVideoRenderer": { "videoId": "deleted0000", "title": title } });
        let more = json!({ "continuationItemRenderer": { "continuationEndpoint": { "commandExecutorCommand": { "commands": [
            { "continuationCommand": { "token": "next" } },
        ] } } } });
        let answer = json!({
            "header": { "pageHeaderRenderer": { "pageTitle": "猫集" } },
            "contents": [
                video("aaaaaaaaaaa", json!({ "simpleText": "1:02:40" })), deleted, video("bbbbbbbbbbb", Value::Null), more,
            ],
        });
        let (name, videos, next) = parse_playlist(&answer);
        assert_eq!((name.as_deref(), next.as_deref()), (Some("猫集"), Some("next")));
        let found: Vec<_> = videos.iter().map(|video| (video.id.as_str(), video.seconds)).collect();
        assert_eq!(found, [("aaaaaaaaaaa", Some(3760)), ("bbbbbbbbbbb", None)]);
        assert_eq!(videos[0].channel_id.as_deref(), Some("UC1"));
        assert_eq!(parse_playlist(&json!({})), (None, vec![], None));
    }

    #[test]
    fn reads_a_channel_answer() {
        let answer = json!({ "metadata": { "channelMetadataRenderer": {
            "title": "猫", "description": "",
            "avatar": { "thumbnails": [{ "url": "https://yt3.googleusercontent.com/a", "width": 900 }] },
        } } });
        let channel = parse_channel(&answer, "UC1").unwrap();
        let image = json!("https://yt3.googleusercontent.com/a");
        assert_eq!((&channel["contentId"], &channel["contentImage"]), (&json!("UC1"), &image));
        assert_eq!(parse_channel(&json!({ "alerts": [] }), "UC1"), None);
    }

    #[test]
    fn reads_an_oembed_answer() {
        let answer = |author: &str| json!({ "title": "動画", "author_name": "猫", "author_url": author });
        let channel = |author: &str| parse_oembed(&answer(author), "dQw4w9WgXcQ").and_then(|video| video.channel_id);
        assert_eq!(channel("https://www.youtube.com/@neko").as_deref(), Some("@neko"));
        assert_eq!(channel("https://www.youtube.com/channel/UC1/videos").as_deref(), Some("UC1"));
        assert_eq!(channel("https://www.youtube.com/user/neko"), None);
        let video = parse_oembed(&answer("https://www.youtube.com/@neko"), "dQw4w9WgXcQ").unwrap();
        assert_eq!(video_title(&video).get("episodeDuration"), None, "oEmbed gives no length");
    }

    #[test]
    fn reads_clock_lengths() {
        assert_eq!(clock_seconds("1:02:40"), Some(3760));
        assert_eq!(clock_seconds("4:05"), Some(245));
        assert_eq!(clock_seconds("LIVE"), None);
    }
}
