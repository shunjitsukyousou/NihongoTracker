//! The images and the audio of the quiz cards. A card names a file in its question or its note, as
//! `[image:station.jpg]` or `[sound:station.mp3]`. The deck keeps the address of each image in `images`,
//! and the images sync. The audio stays on this computer, so the deck does not name it. Its address comes
//! from the ID of the deck and the name of the file.
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

use crate::error::{ApiError, Result};
use crate::quizzes;
use crate::store::{Kind, Store};
use crate::uploads::{self, URL};

/// The most images of one deck. The sync sends each one with a request of its own.
const MAX_IMAGES: usize = 1000;
pub const MAX_NAME: usize = 200;
/// `Frontend/src/quiz/cardFiles.ts` has the same types.
const AUDIO_TYPES: [&str; 9] = ["mp3", "m4a", "aac", "ogg", "oga", "opus", "wav", "flac", "webm"];

fn hash(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

/// The names of the audio files in a text.
fn sounds_in(text: &str) -> impl Iterator<Item = &str> {
    text.split("[sound:").skip(1).filter_map(|rest| rest.split_once(']')).map(|(name, _)| name)
}

fn sounds(deck: &Value) -> BTreeSet<&str> {
    let cards = deck["cards"].as_array().into_iter().flatten();
    let texts = cards.flat_map(|card| [&card["question"], &card["note"]]).filter_map(Value::as_str);
    texts.flat_map(sounds_in).collect()
}

/// The address of an audio file, or `None` for another type of file. The name can have letters that a
/// disk does not take, so the address has its hash.
fn sound_url(deck: &str, name: &str) -> Option<String> {
    let extension = name.rsplit_once('.')?.1.to_lowercase();
    let is_audio = AUDIO_TYPES.contains(&extension.as_str());
    is_audio.then(|| format!("{URL}/{}/{deck}-{}.{extension}", uploads::QUIZ_AUDIO, &hash(name.as_bytes())[..32]))
}

/// Reads the images of a deck: the names of the files and their addresses.
pub fn read_images(value: &Value) -> Result<Value> {
    let invalid = || ApiError::invalid("Validation Error: images");
    let images = value.as_object().filter(|images| images.len() <= MAX_IMAGES).ok_or_else(invalid)?;
    let prefix = format!("{URL}/{}/", uploads::QUIZ_IMAGES);
    let is_valid = |(name, url): (&String, &Value)| {
        let key = url.as_str().and_then(|url| url.strip_prefix(&prefix));
        name.chars().count() <= MAX_NAME && key.is_some_and(|key| key.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'.'))
    };
    if !images.iter().all(is_valid) {
        return Err(invalid());
    }
    Ok(json!(images))
}

/// Saves an image and returns its address. The name comes from the content, so a repeated upload adds
/// no file.
pub fn add_image(folder: &Path, bytes: &[u8]) -> Result<String> {
    let extension = uploads::photo_extension(bytes)?;
    uploads::save_as(folder, &format!("{}/{}.{extension}", uploads::QUIZ_IMAGES, hash(bytes)), bytes)
}

/// Saves an audio file of a deck on this computer. The same name again replaces the file.
pub fn add_audio(store: &Store, folder: &Path, deck: &str, name: &str, bytes: &[u8]) -> Result<()> {
    quizzes::deck(store, deck)?;
    let url = sound_url(deck, name).filter(|_| !bytes.is_empty() && name.chars().count() <= MAX_NAME);
    let url = url.ok_or_else(|| ApiError::new("upload.invalidAudioType", 400, "This type of audio does not work"))?;
    uploads::save_as(folder, &url[URL.len() + 1..], bytes)?;
    Ok(())
}

/// The address of a file of a card and its place on this computer, when it is here. The flag tells if it is an image.
fn find(store: &Store, folder: &Path, deck: &str, name: &str) -> Result<Option<(String, PathBuf, bool)>> {
    let image = quizzes::deck(store, deck)?["images"][name].as_str().map(String::from);
    let is_image = image.is_some();
    let Some(url) = image.or_else(|| sound_url(deck, name)) else { return Ok(None) };
    let path = uploads::path_of(folder, &url).filter(|path| path.exists());
    Ok(path.map(|path| (url, path, is_image)))
}

/// The place of a file of a card, when this computer has it.
pub fn path(store: &Store, folder: &Path, deck: &str, name: &str) -> Option<PathBuf> {
    find(store, folder, deck, name).ok().flatten().map(|(_, path, _)| path)
}

/// The address of a file of a card, when this computer has it.
pub fn address(store: &Store, folder: &Path, deck: &str, name: &str) -> Result<String> {
    let missing = || ApiError::new("quiz.fileNotFound", 404, "This computer does not have the file");
    let (url, path, is_image) = find(store, folder, deck, name)?.ok_or_else(missing)?;
    if is_image {
        return Ok(url);
    }
    let data = path.metadata().map_err(|_| missing())?;
    // Browsers keep an upload for a year, but a new audio file can replace an old one.
    let changed = data.modified().ok().and_then(|time| time.duration_since(UNIX_EPOCH).ok()).unwrap_or_default();
    Ok(format!("{url}?v={}", changed.as_millis()))
}

/// The names of the audio files that the cards need and this computer does not have.
pub fn missing_audio(folder: &Path, deck: &Value) -> Vec<String> {
    let id = deck["_id"].as_str().unwrap_or_default();
    let is_here = |name: &str| sound_url(id, name).and_then(|url| uploads::path_of(folder, &url)).is_some_and(|path| path.exists());
    sounds(deck).into_iter().filter(|name| !is_here(name)).map(String::from).collect()
}

/// The addresses of all images of the decks, for the sync.
pub fn images(store: &Store) -> BTreeSet<String> {
    let of_deck = |deck: &Value| deck["images"].as_object().cloned().unwrap_or_else(Map::new);
    store.documents(Kind::QuizDeck).flat_map(of_deck).filter_map(|(_, url)| url.as_str().map(String::from)).collect()
}

/// The addresses of all files that the decks need. The app deletes the others after some time.
pub fn in_use(store: &Store) -> BTreeSet<String> {
    let mut urls = images(store);
    for deck in store.documents(Kind::QuizDeck) {
        let id = deck["_id"].as_str().unwrap_or_default();
        urls.extend(sounds(deck).into_iter().filter_map(|name| sound_url(id, name)));
    }
    urls
}
