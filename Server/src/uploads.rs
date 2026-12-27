//! The pictures of the owner: the avatar, the banner, the photos of STEM exercises, the own covers of titles, and
//! the images of quiz cards. Each upload gets a new name and never changes, so browsers can keep the files, and the sync and
//! the backups copy each one only once. The audio of quiz cards is here too (`quiz_files.rs`).
use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

use chrono::{NaiveDate, Utc};
use gif::{DecodeOptions, DisposalMethod, Encoder, Frame};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::new_id;
use crate::store::Store;
use crate::xp::round;

pub const URL: &str = "/api/uploads";
pub const MAX_BYTES: usize = 8 * 1024 * 1024;
const GIF: &str = "image/gif";
/// The server reads the type of a file from its name.
const TYPES: [(&str, &str); 5] = [
    ("image/jpeg", "jpg"),
    ("image/png", "png"),
    (GIF, "gif"),
    ("image/webp", "webp"),
    ("image/svg+xml", "svg"),
];

/// The folders whose files the records of the app name. `forget_unused` deletes a file of them when no
/// record names it anymore. The profile deletes its own files at once.
const NAMED_BY_RECORDS: [&str; 4] = ["exercises", "covers", QUIZ_IMAGES, QUIZ_AUDIO];
pub const QUIZ_IMAGES: &str = "quiz";
/// The audio of the quizzes stays on this computer, so the sync and the backups leave it out.
pub const QUIZ_AUDIO: &str = "quiz-audio";
/// A deleted photo can still come back with a backup or from another computer.
const KEEP_DAYS: i64 = 30;
/// The value of the sync with the unused files and the days when the app first found them unused. These
/// values stay on this computer.
const UNUSED: &str = "unusedPictures";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Slot {
    Avatar,
    Banner,
}

impl Slot {
    pub const ALL: [Slot; 2] = [Slot::Avatar, Slot::Banner];

    pub fn name(self) -> &'static str {
        match self {
            Slot::Avatar => "avatar",
            Slot::Banner => "banner",
        }
    }
}

pub struct File {
    pub mime: String,
    pub bytes: Vec<u8>,
}

#[derive(Clone, Copy, Debug)]
pub struct Crop {
    x: u32,
    y: u32,
    width: u32,
    height: u32,
}

impl Crop {
    /// Reads the crop area that the form sends as JSON text.
    pub fn parse(text: &str, field: &str) -> Result<Self> {
        let error = |code, message: String| ApiError::new(code, 400, message).params(json!({ "field": field }));
        let data: Value = serde_json::from_str(text)
            .map_err(|_| error("upload.fieldInvalidJson", format!("{field} must be valid JSON")))?;
        let read = |name: &str| {
            let number = data[name].as_f64().map(|number| round(number, 1.0));
            number.ok_or_else(|| error("upload.fieldNotFinite", format!("{field}.{name} must be a finite number")))
        };
        let (x, y, width, height) = (read("x")?, read("y")?, read("width")?, read("height")?);
        if x < 0.0 || y < 0.0 {
            return Err(error("upload.fieldNegative", format!("{field} coordinates must be 0 or greater")));
        }
        if width <= 0.0 || height <= 0.0 {
            let message = format!("{field} width and height must be greater than 0");
            return Err(error("upload.fieldDimensionsPositive", message));
        }
        // A number that is too large stays outside the image, so the bounds check finds it.
        Ok(Self { x: x as u32, y: y as u32, width: width as u32, height: height as u32 })
    }
}

impl File {
    pub fn check(&self) -> Result<()> {
        if !TYPES.iter().any(|(mime, _)| *mime == self.mime) {
            let message = "Only image files are allowed (JPEG, PNG, GIF, WebP, SVG)";
            return Err(ApiError::new("upload.invalidImageType", 400, message));
        }
        if self.bytes.len() > MAX_BYTES {
            return Err(too_large());
        }
        Ok(())
    }

    pub fn is_gif(&self) -> bool {
        self.mime == GIF
    }
}

pub fn too_large() -> ApiError {
    let max = (MAX_BYTES / 1024 / 1024).to_string();
    ApiError::new("upload.fileTooLarge", 400, format!("File size exceeds the {max}MB limit")).params(json!({ "max": max }))
}

/// Cuts an area out of each frame. The colors and times of the frames do not change.
pub fn crop_gif(bytes: &[u8], crop: Crop) -> Result<Vec<u8>> {
    let failed = |_| ApiError::new("upload.gifCropFailed", 400, "Failed to crop animated GIF");
    let mut decoder = DecodeOptions::new().read_info(bytes).map_err(failed)?;
    let inside = |start: u32, length: u32, size: u16| {
        start.checked_add(length).is_some_and(|end| end <= u32::from(size))
    };
    if !inside(crop.x, crop.width, decoder.width()) || !inside(crop.y, crop.height, decoder.height()) {
        let message = "Crop area exceeds GIF bounds. Please reselect the crop area and try again.";
        return Err(ApiError::new("upload.cropOutOfBounds", 400, message));
    }
    let [x, y, width, height] = [crop.x, crop.y, crop.width, crop.height].map(|value| value as usize);
    let palette = decoder.global_palette().unwrap_or_default().to_vec();
    let mut result = Vec::new();
    let failed_write = |_| ApiError::new("upload.gifCropFailed", 500, "Failed to crop animated GIF");
    let mut encoder = Encoder::new(&mut result, width as u16, height as u16, &palette).map_err(failed_write)?;
    let mut has_frame = false;
    encoder.set_repeat(decoder.repeat()).map_err(failed_write)?;
    while let Some(frame) = decoder.read_next_frame().map_err(failed)? {
        let (left, top) = (usize::from(frame.left), usize::from(frame.top));
        let (frame_width, frame_height) = (usize::from(frame.width), usize::from(frame.height));
        let columns = left.max(x)..(left + frame_width).min(x + width);
        let rows = top.max(y)..(top + frame_height).min(y + height);
        let mut cut = Frame {
            delay: frame.delay,
            dispose: frame.dispose,
            transparent: frame.transparent,
            palette: frame.palette.clone(),
            ..Frame::default()
        };
        if columns.is_empty() || rows.is_empty() {
            // The frame changes nothing in this area, but its time must stay.
            cut.dispose = DisposalMethod::Keep;
            cut.transparent = Some(0);
            cut.palette = Some(vec![0; 6]);
            (cut.width, cut.height, cut.buffer) = (1, 1, vec![0].into());
        } else {
            let mut pixels = Vec::with_capacity(columns.len() * rows.len());
            for row in rows.clone() {
                let line = (row - top) * frame_width;
                pixels.extend_from_slice(&frame.buffer[line + columns.start - left..line + columns.end - left]);
            }
            (cut.left, cut.top) = ((columns.start - x) as u16, (rows.start - y) as u16);
            (cut.width, cut.height, cut.buffer) = (columns.len() as u16, rows.len() as u16, pixels.into());
        }
        encoder.write_frame(&cut).map_err(failed_write)?;
        has_frame = true;
    }
    if !has_frame {
        return Err(ApiError::new("upload.gifCropFailed", 400, "Failed to crop animated GIF"));
    }
    drop(encoder);
    Ok(result)
}

/// Writes a new file. A write that stops leaves no file with this name, so nothing takes a part of a
/// picture for the whole one.
pub fn write(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let part = path.with_extension("part");
    let mut file = fs::File::create(&part)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    drop(file);
    fs::rename(&part, path)
}

/// The type of a photo by its content.
fn photo_type(bytes: &[u8]) -> Result<&'static str> {
    let format = image::guess_format(bytes).ok();
    let mime = format.map(|format| format.to_mime_type()).filter(|mime| ["image/jpeg", "image/png", "image/webp"].contains(mime));
    mime.ok_or_else(|| ApiError::new("upload.invalidPhotoType", 400, "Only photos are allowed (JPEG, PNG, WebP)"))
}

fn extension_of(mime: &str) -> &'static str {
    TYPES.iter().find(|(known, _)| *known == mime).map_or("bin", |(_, extension)| extension)
}

pub fn photo_extension(bytes: &[u8]) -> Result<&'static str> {
    photo_type(bytes).map(extension_of)
}

/// Saves a photo as `name`, such as `exercise` or `cover`, and returns its address. The content decides the type.
pub fn save_photo(folder: &Path, name: &str, bytes: &[u8]) -> Result<String> {
    let mime = photo_type(bytes)?;
    save(folder, name, &File { mime: mime.into(), bytes: bytes.to_vec() })
}

/// Saves a file in the folder of its kind, such as `avatars` for `avatar`, and returns its address.
pub fn save(folder: &Path, name: &str, file: &File) -> Result<String> {
    let key = format!("{name}s/{name}-{}-{}.{}", Utc::now().timestamp_millis(), new_id(), extension_of(&file.mime));
    save_as(folder, &key, &file.bytes)
}

/// Saves a file under a key, such as `quiz/abc.jpg`, and returns its address.
pub fn save_as(folder: &Path, key: &str, bytes: &[u8]) -> Result<String> {
    if bytes.len() > MAX_BYTES {
        return Err(too_large());
    }
    write(&folder.join(key), bytes).map_err(|error: std::io::Error| {
        crate::problems::report(format!("Could not save an upload: {error}"));
        ApiError::new("upload.storageFailed", 500, "Error uploading file to storage")
    })?;
    Ok(format!("{URL}/{key}"))
}

/// The file of an address, or `None` for an address outside the upload folder.
pub fn path_of(folder: &Path, url: &str) -> Option<PathBuf> {
    let key = url.strip_prefix(URL)?.strip_prefix('/')?;
    let safe = |part: &str| !part.is_empty() && part != "." && part != ".." && !part.contains(['\\', ':', '\0']);
    key.split('/').all(safe).then(|| folder.join(key))
}

/// Deletes a file. A failure must not stop the change of the profile.
pub fn delete(folder: &Path, url: &str) {
    let Some(path) = path_of(folder, url) else { return };
    match fs::remove_file(&path) {
        Err(error) if error.kind() != ErrorKind::NotFound => {
            crate::problems::report(format!("Could not delete {}: {error}", path.display()));
        }
        _ => {}
    }
}

/// Deletes the photos that no record names for `KEEP_DAYS`. `in_use` has the addresses of the others.
pub fn forget_unused(store: &mut Store, folder: &Path, in_use: &BTreeSet<String>, today: NaiveDate) -> Result<()> {
    let known = store.sync_info(UNUSED).unwrap_or_default();
    let known: BTreeMap<String, NaiveDate> = serde_json::from_str(&known).unwrap_or_default();
    let mut unused = BTreeMap::new();
    for name in NAMED_BY_RECORDS {
        let Ok(files) = fs::read_dir(folder.join(name)) else { continue };
        for file in files.flatten() {
            let url = format!("{URL}/{name}/{}", file.file_name().to_string_lossy());
            if in_use.contains(&url) {
                continue;
            }
            let since = known.get(&url).copied().unwrap_or(today);
            if (today - since).num_days() > KEEP_DAYS {
                delete(folder, &url);
            } else {
                unused.insert(url, since);
            }
        }
    }
    if unused != known {
        store.set_sync_info(&[(UNUSED, Some(&json!(unused).to_string()))])?;
    }
    Ok(())
}
