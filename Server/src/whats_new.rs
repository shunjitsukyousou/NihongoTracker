//! The changes of each release, for the page after an update. `changes.json` has the texts, so the page
//! works without the internet.
use std::sync::LazyLock;

use serde::Deserialize;
use serde_json::{json, Value};

use crate::error::Result;
use crate::store::Store;

/// The newest version whose changes the owner saw. It is a value of the sync, so it stays on this
/// computer. The computers update at different times.
const SEEN: &str = "seenVersion";

#[derive(Deserialize)]
struct Release {
    version: String,
    changes: Vec<String>,
}

type Version = [u32; 3];

/// Newest first.
static RELEASES: LazyLock<Vec<Release>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../changes.json")).expect("a test reads changes.json"));

fn parse(version: &str) -> Option<Version> {
    let parts: Vec<u32> = version.split('.').map(|part| part.parse().ok()).collect::<Option<_>>()?;
    parts.try_into().ok()
}

fn seen(store: &Store) -> Option<Version> {
    parse(&store.sync_info(SEEN)?)
}

/// The releases that the owner did not see yet. `current` is the version of the desktop app, and
/// without it nothing is new.
fn unseen(releases: &[Release], seen: Option<Version>, current: Option<&str>) -> Vec<Version> {
    let Some(current) = current.and_then(parse) else { return Vec::new() };
    let versions = releases.iter().filter_map(|release| parse(&release.version)).filter(|version| *version <= current);
    match seen {
        Some(seen) => versions.filter(|version| *version > seen).collect(),
        // The update came from a version without this page, so only the last release is surely new.
        None => versions.take(1).collect(),
    }
}

pub fn has_news(store: &Store, current: Option<&str>) -> bool {
    !unseen(&RELEASES, seen(store), current).is_empty()
}

pub fn view(store: &Store, current: Option<&str>) -> Value {
    let unseen = unseen(&RELEASES, seen(store), current);
    let releases = RELEASES.iter().map(|release| {
        let is_new = parse(&release.version).is_some_and(|version| unseen.contains(&version));
        json!({ "version": release.version, "isNew": is_new, "changes": release.changes })
    });
    json!({ "version": current, "releases": releases.collect::<Vec<_>>() })
}

/// Remembers that the owner saw the changes up to `current`. A build with an older version, such as a
/// local one, does not make them new again.
pub fn mark_seen(store: &mut Store, current: Option<&str>) -> Result<()> {
    let Some((text, version)) = current.and_then(|text| Some((text, parse(text)?))) else { return Ok(()) };
    if seen(store).is_some_and(|seen| seen >= version) {
        return Ok(());
    }
    store.set_sync_info(&[(SEEN, Some(text))])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn releases() -> Vec<Release> {
        ["1.10.0", "1.9.0", "1.2.0"].map(|version| Release { version: version.into(), changes: Vec::new() }).into()
    }

    #[test]
    fn the_file_has_each_release_once_and_newest_first() {
        let versions: Vec<Version> = RELEASES.iter().map(|release| parse(&release.version).unwrap()).collect();
        assert!(!versions.is_empty());
        assert!(versions.is_sorted_by(|newer, older| newer > older), "{versions:?}");
        for release in RELEASES.iter() {
            assert!(!release.changes.is_empty(), "{}", release.version);
            assert!(release.changes.iter().all(|change| !change.trim().is_empty()), "{}", release.version);
        }
    }

    #[test]
    fn shows_all_releases_since_the_last_seen_one() {
        let new = |seen: Option<&str>, current| unseen(&releases(), seen.and_then(parse), current);
        assert_eq!(new(Some("1.2.0"), Some("1.10.0")), [[1, 10, 0], [1, 9, 0]]);
        assert_eq!(new(Some("1.9.0"), Some("1.9.1")), [[0; 3]; 0], "a release without texts");
        assert_eq!(new(Some("1.10.0"), Some("1.10.0")), [[0; 3]; 0]);
        assert_eq!(new(None, Some("1.9.5")), [[1, 9, 0]], "the first update with this page");
        assert_eq!(new(None, Some("0.1.0")), [[0; 3]; 0], "a local build");
        assert_eq!(new(None, None), [[0; 3]; 0], "without the desktop app");
    }

    #[test]
    fn an_older_build_does_not_make_changes_new_again() {
        let mut store = Store::in_memory().unwrap();
        mark_seen(&mut store, None).unwrap();
        assert_eq!(seen(&store), None);
        mark_seen(&mut store, Some("1.10.0")).unwrap();
        mark_seen(&mut store, Some("0.1.0")).unwrap();
        assert_eq!(seen(&store), Some([1, 10, 0]));
    }
}
