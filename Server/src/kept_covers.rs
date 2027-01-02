//! Keeps the covers of the titles with a log or a status on this computer, for the time without internet.
//! The files are in the cache, because the app can load them again. The backups and the sync skip them.
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::fs;
use std::future::Future;
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use reqwest::Url;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::covers;
use crate::{favorite_characters, favorite_makers};
use crate::images::{is_source, Failure};
use crate::note_pages;
use crate::store::{Kind, Store};

/// A cover that its source refused can be gone. The app asks for it again after this time.
const RETRY: Duration = Duration::from_secs(24 * 60 * 60);

/// The folder of the files, beside the folder of the uploads.
pub fn folder(uploads: &Path) -> PathBuf {
    uploads.with_file_name("cache").join("covers")
}

/// A hash is a safe file name for each address.
fn name(address: &str) -> String {
    format!("{:x}", Sha256::digest(address))
}

pub fn read(folder: &Path, address: &str) -> Option<Vec<u8>> {
    fs::read(folder.join(name(address))).ok()
}

/// The addresses of the covers that the pages show for titles with a log or a status, and of the images of
/// the pinned characters, the titles of the favorite makers, and the note pages. A cover of the owner is already on this computer.
pub fn wanted(store: &Store) -> BTreeSet<String> {
    let logged = store.all_media();
    let listed = store.documents(Kind::MediaStatus).filter_map(|status| {
        let (kind, id) = covers::title_of(status)?;
        store.known(&id, &kind)
    });
    let covers = logged.chain(listed).filter_map(|title| title["contentImage"].as_str());
    let covers = covers.chain(favorite_characters::images(store)).chain(favorite_makers::images(store)).chain(note_pages::images(store));
    covers.filter(|address| is_source(address)).map(String::from).collect()
}

/// The names of the files. No folder means no files.
fn names(folder: &Path) -> io::Result<HashSet<String>> {
    match fs::read_dir(folder) {
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(HashSet::new()),
        files => files?.map(|file| Ok(file?.file_name().to_string_lossy().into_owned())).collect(),
    }
}

pub fn status(folder: &Path, wanted: &BTreeSet<String>) -> Value {
    let kept = names(folder).unwrap_or_default();
    json!({ "wanted": wanted.len(), "kept": wanted.iter().filter(|address| kept.contains(&name(address))).count() })
}

/// The covers that the last passes did not get.
#[derive(Default)]
pub struct Missed {
    refused: HashMap<String, Instant>,
    /// These go last in the next pass, so a slow cover does not block the ones after it.
    unanswered: HashSet<String>,
}

/// Removes the files that no title needs, and loads the missing ones one after another, with a pause between them.
pub async fn update<Download: Future<Output = Result<Vec<u8>, Failure>>>(
    folder: &Path,
    wanted: &BTreeSet<String>,
    missed: &mut Missed,
    pause: Duration,
    download: impl Fn(String) -> Download,
) -> io::Result<()> {
    let by_name: BTreeMap<String, &String> = wanted.iter().map(|address| (name(address), address)).collect();
    let files = names(folder)?;
    for old in files.iter().filter(|file| !by_name.contains_key(*file)) {
        fs::remove_file(folder.join(old))?;
    }
    missed.refused.retain(|address, at| wanted.contains(address) && at.elapsed() < RETRY);
    let is_missing = |(name, address): &(String, &String)| !files.contains(name) && !missed.refused.contains_key(*address);
    let mut missing: Vec<_> = by_name.into_iter().filter(is_missing).collect();
    missing.sort_by_key(|(_, address)| missed.unanswered.contains(*address));
    missed.unanswered.clear();

    let host = |address: &str| Url::parse(address).ok().and_then(|url| url.host_str().map(String::from));
    // Without internet, no host answers. One try for each host is enough.
    let mut silent = HashSet::new();
    for (name, address) in missing {
        if silent.contains(&host(address)) {
            continue;
        }
        match download(address.clone()).await {
            Ok(bytes) if image::guess_format(&bytes).is_ok() => {
                fs::create_dir_all(folder)?;
                // A stop during the write must not leave half a picture.
                let part = folder.join(format!("{name}.part"));
                fs::write(&part, bytes)?;
                fs::rename(&part, folder.join(name))?;
            }
            Ok(_) | Err(Failure::Refused(_)) => drop(missed.refused.insert(address.clone(), Instant::now())),
            Err(Failure::NoAnswer) => {
                missed.unanswered.insert(address.clone());
                silent.insert(host(address));
            }
        }
        tokio::time::sleep(pause).await;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;

    use super::*;

    const PNG: &[u8] = b"\x89PNG\r\n\x1a\n";
    const A: &str = "https://s4.anilist.co/a.png";
    const B: &str = "https://s4.anilist.co/b.png";
    const C: &str = "https://t.vndb.org/c.png";

    fn set(addresses: &[&str]) -> BTreeSet<String> {
        addresses.iter().map(|address| address.to_string()).collect()
    }

    #[tokio::test]
    async fn loads_the_missing_covers_and_removes_the_old_ones() {
        let folder = std::env::temp_dir().join(format!("nihongotracker-covers-{}", crate::log::new_id()));
        let (mut missed, asked) = (Missed::default(), RefCell::new(Vec::new()));
        let works = |address: String| {
            asked.borrow_mut().push(address.clone());
            async move { if address == B { Err(Failure::Refused("Image download failed")) } else { Ok(PNG.to_vec()) } }
        };
        let wanted = set(&[A, B, C]);
        update(&folder, &wanted, &mut missed, Duration::ZERO, works).await.unwrap();
        assert_eq!(asked.take().len(), 3);
        assert_eq!((read(&folder, A).as_deref(), read(&folder, B)), (Some(PNG), None));
        assert_eq!(status(&folder, &wanted), json!({ "wanted": 3, "kept": 2 }));

        update(&folder, &wanted, &mut missed, Duration::ZERO, works).await.unwrap();
        assert!(asked.take().is_empty(), "kept covers and refused ones need no request");

        update(&folder, &set(&[C]), &mut missed, Duration::ZERO, works).await.unwrap();
        assert_eq!((read(&folder, A), read(&folder, C).as_deref()), (None, Some(PNG)));
        fs::remove_dir_all(folder).unwrap();
    }

    #[tokio::test]
    async fn asks_a_silent_host_once_and_tries_again_later() {
        let folder = std::env::temp_dir().join(format!("nihongotracker-covers-{}", crate::log::new_id()));
        let (mut missed, asked) = (Missed::default(), RefCell::new(Vec::new()));
        let wanted = set(&[A, B, C]);
        let offline = |address: String| {
            asked.borrow_mut().push(address);
            async { Err(Failure::NoAnswer) }
        };
        update(&folder, &wanted, &mut missed, Duration::ZERO, offline).await.unwrap();
        let first = asked.take();
        assert_eq!(first.len(), 2, "one for each host");
        update(&folder, &wanted, &mut missed, Duration::ZERO, offline).await.unwrap();
        let second = asked.take();
        let of_anilist = |asked: &[String]| asked.iter().find(|address| address.contains("anilist")).cloned();
        assert_ne!(of_anilist(&first), of_anilist(&second), "the other cover of the host has its turn");
        let page = |_| async { Ok(b"<html>".to_vec()) };
        update(&folder, &wanted, &mut missed, Duration::ZERO, page).await.unwrap();
        assert_eq!(status(&folder, &wanted)["kept"], 0, "only pictures are kept");
    }
}
