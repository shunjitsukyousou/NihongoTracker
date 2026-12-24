//! Covers from the sources. The frontend needs their bytes for images that the user exports, and
//! their colors for the header of a title, the bookshelf, and the colors of the app.
use std::fs;
use std::io::Cursor;
use std::path::Path;
use std::time::Duration;

use image::{ImageReader, Limits};
use reqwest::{header, redirect, Client, Url};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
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

/// A cover has far more pixels than its hue needs.
const HUE_SAMPLES: usize = 100_000;
/// The least strength in OKLCH that counts as a color and not as gray.
const COLORFUL: f64 = 0.05;
const MIN_COLORFUL_PART: f64 = 0.03;
/// Hues this near count together, in degrees.
const HUE_REACH: usize = 12;

fn failed(message: &str) -> ApiError {
    ApiError::new("media.imageFailed", 400, message)
}

fn check(url: Url) -> Result<Url> {
    let is_plain = url.scheme() == "https" && url.username().is_empty() && url.password().is_none() && url.port().is_none();
    let is_known = url.host_str().is_some_and(|host| HOSTS.contains(&host) || host.ends_with(ARCHIVE_SERVERS));
    if is_plain && is_known { Ok(url) } else { Err(failed("Unsupported image URL")) }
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
    async fn download(&self, address: &str) -> Result<Vec<u8>> {
        let mut url = check(Url::parse(address).map_err(|_| failed("Invalid image URL"))?)?;
        for _ in 0..=MAX_REDIRECTS {
            let error = |_| failed("Image download failed");
            let mut response = self.0.get(url.clone()).send().await.map_err(error)?;
            if response.status().is_redirection() {
                let next = response.headers().get(header::LOCATION).and_then(|value| value.to_str().ok());
                let next = next.and_then(|next| url.join(next).ok());
                url = check(next.ok_or_else(|| failed("Image download failed"))?)?;
                continue;
            }
            if !response.status().is_success() {
                return Err(failed("Image download failed"));
            }
            let mut bytes = Vec::new();
            while let Some(chunk) = response.chunk().await.map_err(error)? {
                bytes.extend_from_slice(&chunk);
                if bytes.len() > MAX_BYTES {
                    return Err(failed("Image is too large"));
                }
            }
            return Ok(bytes);
        }
        Err(failed("Too many image redirects"))
    }

    /// Reads an uploaded image from the disk, or downloads an image of a source.
    async fn read(&self, folder: &Path, address: &str) -> Result<Vec<u8>> {
        match uploads::path_of(folder, address) {
            Some(path) => fs::read(path).map_err(|_| failed("Image download failed")),
            None => self.download(address).await,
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

/// The hue and the strength of a color in OKLCH, which the themes of the frontend use.
fn oklch(pixel: &image::Rgba<u8>) -> (f64, f64) {
    let [red, green, blue] = [pixel[0], pixel[1], pixel[2]].map(|part| {
        let value = f64::from(part) / 255.0;
        if value <= 0.04045 { value / 12.92 } else { ((value + 0.055) / 1.055).powf(2.4) }
    });
    let long = (0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue).cbrt();
    let medium = (0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue).cbrt();
    let short = (0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue).cbrt();
    let a = 1.9779984951 * long - 2.4285922050 * medium + 0.4505937099 * short;
    let b = 0.0259040371 * long + 0.7827717662 * medium - 0.8086757660 * short;
    (b.atan2(a).to_degrees().rem_euclid(360.0), a.hypot(b))
}

/// The hue that stands out most, in degrees of OKLCH. `None` for an image that is almost gray.
fn strong_hue(image: &image::RgbaImage) -> Option<u32> {
    let count = image.width() as usize * image.height() as usize;
    let (mut seen, mut colorful, mut strengths) = (0, 0, [0.0; 360]);
    for pixel in image.pixels().step_by((count / HUE_SAMPLES).max(1)).filter(|pixel| pixel[3] >= 128) {
        seen += 1;
        let (hue, strength) = oklch(pixel);
        if strength >= COLORFUL {
            colorful += 1;
            // The square lets a small strong color win over a large pale one, such as skin or paper.
            strengths[hue as usize % 360] += strength * strength;
        }
    }
    if colorful == 0 || f64::from(colorful) < f64::from(seen) * MIN_COLORFUL_PART {
        return None;
    }
    let around = |hue: usize| (0..=2 * HUE_REACH).map(|step| strengths[(hue + 360 - HUE_REACH + step) % 360]).sum::<f64>();
    (0..360).max_by(|a, b| around(*a).total_cmp(&around(*b))).map(|hue| hue as u32)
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
        "hue": strong_hue(&image),
    }))
}
