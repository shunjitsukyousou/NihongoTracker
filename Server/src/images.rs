//! Covers from the sources. The frontend needs their bytes for images that the user exports, and
//! their average color for the header of a title.
use std::fs;
use std::io::Cursor;
use std::path::Path;
use std::time::Duration;

use image::{ImageReader, Limits};
use reqwest::{header, redirect, Client, StatusCode, Url};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::kept_covers;
use crate::uploads;

/// The server reads only from these addresses, so a page cannot use it to reach other ones.
const HOSTS: [&str; 16] = [
    "s4.anilist.co", "t.vndb.org", "static.tvmaze.com", "cdn.jiten.moe", "images.igdb.com", "books.google.com",
    "books.googleusercontent.com", "m.media-amazon.com", "images-na.ssl-images-amazon.com",
    "images-fe.ssl-images-amazon.com", "image.tmdb.org", "i.ytimg.com", "yt3.ggpht.com",
    "yt3.googleusercontent.com", "covers.openlibrary.org", "archive.org",
];
/// Open Library sends its covers from the many servers of the Internet Archive.
const ARCHIVE_SERVERS: &str = ".us.archive.org";
const MAX_BYTES: usize = 5 * 1024 * 1024;
const MAX_SIDE: u32 = 5000;
const MAX_REDIRECTS: usize = 3;

fn failed(message: &str) -> ApiError {
    ApiError::new("media.imageFailed", 400, message)
}

fn check(url: Url) -> Result<Url> {
    let is_plain = url.scheme() == "https" && url.username().is_empty() && url.password().is_none() && url.port().is_none();
    let is_known = url.host_str().is_some_and(|host| HOSTS.contains(&host) || host.ends_with(ARCHIVE_SERVERS));
    if is_plain && is_known { Ok(url) } else { Err(failed("Unsupported image URL")) }
}

/// Says if the server may read an address.
pub fn is_source(address: &str) -> bool {
    Url::parse(address).is_ok_and(|url| check(url).is_ok())
}

/// Why a download failed.
#[derive(Debug)]
pub enum Failure {
    /// The host did not answer, or it cannot answer now.
    NoAnswer,
    Refused(&'static str),
}

impl From<Failure> for ApiError {
    fn from(failure: Failure) -> Self {
        failed(match failure {
            Failure::NoAnswer => "Image download failed",
            Failure::Refused(message) => message,
        })
    }
}

pub struct Images(Client);

impl Default for Images {
    fn default() -> Self {
        // Each redirect goes through the check of the address.
        let client = Client::builder().redirect(redirect::Policy::none()).timeout(Duration::from_secs(5));
        Self(client.user_agent("NihongoTracker").build().expect("the settings of the client are valid"))
    }
}

impl Images {
    pub async fn download(&self, address: &str) -> std::result::Result<Vec<u8>, Failure> {
        let allowed = |url: Option<Url>| url.and_then(|url| check(url).ok()).ok_or(Failure::Refused("Unsupported image URL"));
        let mut url = allowed(Url::parse(address).ok())?;
        for _ in 0..=MAX_REDIRECTS {
            let error = |_| Failure::NoAnswer;
            let mut response = self.0.get(url.clone()).send().await.map_err(error)?;
            if response.status().is_redirection() {
                let next = response.headers().get(header::LOCATION).and_then(|value| value.to_str().ok());
                url = allowed(next.and_then(|next| url.join(next).ok()))?;
                continue;
            }
            let status = response.status();
            if status.is_server_error() || status == StatusCode::TOO_MANY_REQUESTS {
                return Err(Failure::NoAnswer);
            }
            if !status.is_success() {
                return Err(Failure::Refused("Image download failed"));
            }
            let mut bytes = Vec::new();
            while let Some(chunk) = response.chunk().await.map_err(error)? {
                bytes.extend_from_slice(&chunk);
                if bytes.len() > MAX_BYTES {
                    return Err(Failure::Refused("Image is too large"));
                }
            }
            return Ok(bytes);
        }
        Err(Failure::Refused("Too many image redirects"))
    }

    /// Reads an uploaded image from the disk, or downloads an image of a source. Without an answer, the
    /// kept cover takes its place.
    async fn read(&self, folder: &Path, address: &str) -> Result<Vec<u8>> {
        match uploads::path_of(folder, address) {
            Some(path) => fs::read(path).map_err(|_| failed("Image download failed")),
            None => match self.download(address).await {
                Ok(bytes) => Ok(bytes),
                Err(failure) => kept_covers::read(&kept_covers::folder(folder), address).ok_or_else(|| failure.into()),
            },
        }
    }

    /// The bytes and the type of an image.
    pub async fn card(&self, folder: &Path, address: &str) -> Result<(&'static str, Vec<u8>)> {
        let bytes = self.read(folder, address).await?;
        // The content decides the type, because an answer can say a wrong one.
        let format = image::guess_format(&bytes).map_err(|_| failed("Invalid image"))?;
        Ok((format.to_mime_type(), bytes))
    }

    pub async fn average_color(&self, folder: &Path, address: &str) -> Result<Value> {
        let bytes = self.read(folder, address).await?;
        let color = tokio::task::spawn_blocking(move || average_color(&bytes)).await;
        color.unwrap_or_else(|_| Err(failed("Invalid image")))
    }
}

pub fn average_color(bytes: &[u8]) -> Result<Value> {
    let invalid = |_| failed("Invalid image");
    let mut reader = ImageReader::new(Cursor::new(bytes)).with_guessed_format().map_err(|_| failed("Invalid image"))?;
    let mut limits = Limits::default();
    (limits.max_image_width, limits.max_image_height) = (Some(MAX_SIDE), Some(MAX_SIDE));
    reader.limits(limits);
    let image = reader.decode().map_err(invalid)?.into_rgba8();
    let (mut sum, mut opacity) = ([0; 3], 0);
    for pixel in image.pixels() {
        let alpha = u64::from(pixel[3]);
        opacity += alpha;
        (0..3).for_each(|index| sum[index] += u64::from(pixel[index]) * alpha);
    }
    let count = u64::from(image.width()) * u64::from(image.height());
    let divide = |sum: u64, by: u64| ((sum + by / 2) / by.max(1)) as u8;
    let [red, green, blue] = sum.map(|sum| divide(sum, opacity));
    let alpha = divide(opacity, count);
    let is_dark = (u32::from(red) * 299 + u32::from(green) * 587 + u32::from(blue) * 114) / 1000 < 128;
    Ok(json!({
        "value": [red, green, blue, alpha],
        "rgb": format!("rgb({red},{green},{blue})"),
        "rgba": format!("rgba({red},{green},{blue},{})", f64::from(alpha) / 255.0),
        "hex": format!("#{red:02x}{green:02x}{blue:02x}"),
        "hexa": format!("#{red:02x}{green:02x}{blue:02x}{alpha:02x}"),
        "isDark": is_dark,
        "isLight": !is_dark,
    }))
}
