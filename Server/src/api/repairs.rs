//! Adds what the sources did not give when a log was saved: its title, the genres of a VN, its makers, and
//! the Jiten difficulty for its XP. A source can fail for a short time, so this runs again in the background.
use std::collections::{BTreeSet, HashMap};
use std::time::Duration;

use serde_json::{json, Value};

use super::titles::add_language;
use super::App;
use crate::error::Result;
use crate::genres;
use crate::library::{has_language, Ref, FEATURES_AT_ONCE};
use crate::link_page::Page;
use crate::log::{new_id, Log, DIFFICULTY_PENDING};
use crate::media::release_year;
use crate::reading_titles::{self, READING};
use crate::status::LISTED;
use crate::store::{media_type, Change, Kind, Store};
use crate::{covers, makers, releases, status, uploads, xp};

const FIRST: Duration = Duration::from_secs(60);
const INTERVAL: Duration = Duration::from_secs(30 * 60);
/// The titles of one save, so an app that closes keeps the ones before.
const BATCH: usize = 50;
/// AniList allows 30 requests in a minute, and the owner can search at the same time.
const MAKERS_PAUSE: Duration = Duration::from_secs(4);
/// AniList does not work now after this many errors, so the next repair asks again.
const MAX_FAILURES: usize = 3;

/// The titles that their source answered for, although it did not have the value. They wait until the
/// app starts again.
#[derive(Default)]
pub(super) struct Asked {
    details: BTreeSet<Ref>,
    /// The IDs of VNs.
    genres: BTreeSet<String>,
    /// The IDs of the titles of free reading whose page the app asked for its name.
    pages: BTreeSet<String>,
}

/// The titles of logs that the store does not have.
fn missing_titles(store: &Store) -> Vec<Ref> {
    let refs = store.logs().filter(|log| LISTED.contains(&log.kind.as_str())).filter_map(|log| {
        let id = log.media_id.as_deref()?;
        store.title(id, &log.kind).is_none().then(|| (log.kind.clone(), id.to_string()))
    });
    refs.collect::<BTreeSet<Ref>>().into_iter().collect()
}

/// The titles from before `originalLanguage`, or from before their source gave a release year.
fn titles_without_details(store: &Store, asked: &BTreeSet<Ref>) -> Vec<Ref> {
    let refs = store.all_known().filter_map(|media| {
        let (kind, id) = (media_type(media), media["contentId"].as_str()?);
        let has_no_language = media["originalLanguage"].is_null() && has_language(kind, id);
        let reference = (has_no_language || releases::is_missing(media, kind, id)).then(|| (kind.to_string(), id.to_string()))?;
        (!asked.contains(&reference)).then_some(reference)
    });
    refs.collect::<BTreeSet<Ref>>().into_iter().collect()
}

fn vns_without_genres(store: &Store, asked: &BTreeSet<String>) -> Vec<String> {
    let ids = store.all_known().filter(|media| genres::is_waiting(media)).filter_map(|media| media["contentId"].as_str());
    ids.filter(|id| !asked.contains(*id)).map(String::from).collect::<BTreeSet<String>>().into_iter().collect()
}

impl App {
    pub(super) fn start_repairs(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            tokio::time::sleep(FIRST).await;
            loop {
                app.repair().await;
                tokio::time::sleep(INTERVAL).await;
            }
        });
    }

    /// Repairs soon, for example after an import whose titles did not load.
    pub(super) fn repair_soon(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            tokio::time::sleep(FIRST).await;
            app.repair().await;
        });
    }

    /// Reads a page with its picture, and saves the picture. A page that does not answer must not stop a log.
    pub(super) async fn read_link(&self, link: &str) -> Option<(Page, Option<String>)> {
        let page = self.pages.read(&reading_titles::read_link(link)?).await?;
        let has_cover = {
            let store = self.store();
            let id = reading_titles::of_link(&store, link).and_then(|title| title["contentId"].as_str());
            id.is_some_and(|id| covers::of(&store, READING, id).is_some())
        };
        let picture = match page.picture.as_deref().filter(|_| !has_cover) {
            Some(address) => self.pages.picture(address).await,
            None => None,
        };
        let picture = picture.and_then(|bytes| uploads::save_photo(&self.uploads, "cover", &bytes).ok());
        Some((page, picture))
    }

    /// Gives a title to the logs of free reading that came without one, such as from another computer, and
    /// reads the pages of the links that are still the name of their title.
    async fn repair_reading_titles(&self, asked: &mut BTreeSet<String>) {
        if let Err(error) = reading_titles::add_missing(&mut self.store()) {
            crate::problems::report(format!("Could not add the titles of free reading: {error}"));
        }
        let unread = reading_titles::unread(&self.store());
        for (id, link) in unread {
            if !asked.insert(id.clone()) {
                continue;
            }
            let Some((page, picture)) = self.read_link(&link).await else { continue };
            let mut store = self.store();
            let Some(title) = store.document(Kind::OwnTitle, &id).cloned() else { continue };
            let changes = reading_titles::after_reading(&store, &title, &page.name, picture.as_deref());
            if let Err(error) = store.apply(changes) {
                crate::problems::report(format!("Could not save the name of a link: {error}"));
            }
        }
    }

    pub async fn repair(&self) {
        let Ok(mut asked) = self.repairing.try_lock() else { return };
        self.repair_reading_titles(&mut asked.pages).await;
        let missing = missing_titles(&self.store());
        for part in missing.chunks(BATCH) {
            for title in self.library.many(part).await {
                if let Err(error) = self.add_title(title) {
                    crate::problems::report(format!("Could not save the title of a log: {error}"));
                }
            }
        }
        self.add_difficulties().await;
        self.add_details(&mut asked.details).await;
        self.add_genres(&mut asked.genres).await;
        if let Err(error) = self.add_makers().await {
            crate::problems::report(format!("Could not save the makers of a title: {error}"));
        }
        // The voice actors of many anime take minutes, and another repair does not wait for them.
        drop(asked);
        if let Err(error) = self.add_casts().await {
            crate::problems::report(format!("Could not save the voice actors of a title: {error}"));
        }
    }

    /// Reads the voice actors of the logged anime. AniList gives them for one title at a time.
    async fn add_casts(&self) -> Result<()> {
        let Ok(_reading) = self.reading_casts.try_lock() else { return Ok(()) };
        let mut failures = 0;
        let titles = makers::without_cast(&self.store());
        for (index, (kind, id)) in titles.iter().enumerate() {
            if index > 0 {
                self.library.sources.pause(MAKERS_PAUSE).await;
            }
            let Ok(number) = id.parse() else { continue };
            match self.library.sources.anilist_cast(number).await {
                Ok((_, cast)) => {
                    let mut store = self.store();
                    if let Some(record) = makers::with_cast(&store, kind, id, &cast) {
                        store.apply(vec![Change::Put(Kind::TitleMakers, status::key(kind, id), record)])?;
                    }
                }
                Err(error) => {
                    crate::problems::report(format!("Could not read the voice actors of a title: {error}"));
                    failures += 1;
                    if failures == MAX_FAILURES {
                        break;
                    }
                }
            }
        }
        Ok(())
    }

    /// Reads the makers of the logged titles, and forgets the ones of titles without a log.
    async fn add_makers(&self) -> Result<()> {
        let missing = {
            let mut store = self.store();
            let unused = makers::unused(&store);
            store.apply(unused.into_iter().map(|key| Change::Delete(Kind::TitleMakers, key)).collect())?;
            makers::missing(&store)
        };
        let (vns, others): (Vec<Ref>, Vec<Ref>) = missing.into_iter().partition(|(kind, _)| kind == "vn");
        for (index, part) in vns.chunks(FEATURES_AT_ONCE).chain(others.chunks(FEATURES_AT_ONCE)).enumerate() {
            if index > 0 {
                self.library.sources.pause(MAKERS_PAUSE).await;
            }
            let ids: Vec<&str> = part.iter().map(|(_, id)| id.as_str()).collect();
            let answer = if part[0].0 == "vn" {
                self.library.sources.vn_makers(&ids).await
            } else {
                self.library.sources.anilist_makers(&ids).await
            };
            let found: HashMap<String, Vec<Value>> = match answer {
                Ok(found) => found.into_iter().collect(),
                // The other source can still work.
                Err(error) => {
                    crate::problems::report(format!("Could not read the makers of titles: {error}"));
                    continue;
                }
            };
            // A title that its source does not know gets an empty record, so the app asks for it only once.
            let records = part.iter().map(|(kind, id)| {
                let record = makers::record(kind, id, found.get(id).map_or(&[], Vec::as_slice));
                Change::Put(Kind::TitleMakers, status::key(kind, id), record)
            });
            self.store().apply(records.collect())?;
        }
        Ok(())
    }

    /// Reads the genres of the VNs, because a search and the page of a VN do not ask for its tags.
    async fn add_genres(&self, asked: &mut BTreeSet<String>) {
        let ids = vns_without_genres(&self.store(), asked);
        for part in ids.chunks(FEATURES_AT_ONCE) {
            let ids: Vec<&str> = part.iter().map(String::as_str).collect();
            let found = self.library.features("vn", &ids).await;
            // Without any answer, VNDB does not work now, so the next repair asks again.
            if found.is_empty() {
                return;
            }
            asked.extend(part.iter().cloned());
            let saved = self.save_titles(found.iter().map(|(id, features)| {
                let genres: Vec<&str> = features.genres("vn").collect();
                let add = move |title: &mut Value| {
                    let is_waiting = genres::is_waiting(title);
                    if is_waiting {
                        title["genres"] = json!(genres);
                    }
                    is_waiting
                };
                ("vn", id.as_str(), add)
            }));
            if let Err(error) = saved {
                crate::problems::report(format!("Could not save the genres of a visual novel: {error}"));
            }
        }
    }

    /// Changes titles with and without logs. A change that returns `false` saves nothing.
    fn save_titles<'a, F: FnOnce(&mut Value) -> bool>(&self, titles: impl Iterator<Item = (&'a str, &'a str, F)>) -> Result<()> {
        let mut store = self.store();
        let mut changes = Vec::new();
        for (kind, id, change) in titles {
            let stored = store.title(id, kind).cloned();
            let is_stored = stored.is_some();
            let Some(mut title) = stored.or_else(|| store.known(id, kind).cloned()) else { continue };
            if !change(&mut title) {
                continue;
            }
            if is_stored {
                changes.push(Change::PutMedia(title));
            } else {
                store.keep(title);
            }
        }
        store.apply(changes)
    }

    /// Reads the original language and the release year of the titles that the app has without them.
    async fn add_details(&self, asked: &mut BTreeSet<Ref>) {
        let titles = titles_without_details(&self.store(), asked);
        for part in titles.chunks(BATCH) {
            let found = self.library.many(part).await;
            // Without any answer, the sources do not work now, so the next repair asks again.
            if found.is_empty() {
                continue;
            }
            asked.extend(part.iter().cloned());
            if let Err(error) = self.save_details(&found) {
                crate::problems::report(format!("Could not save the details of a title: {error}"));
            }
        }
    }

    fn save_details(&self, found: &[Value]) -> Result<()> {
        self.save_titles(found.iter().map(|newer| {
            let add = |title: &mut Value| {
                let new_year = release_year(newer).filter(|_| release_year(title).is_none());
                if let Some(year) = new_year {
                    title["releaseYear"] = json!(year);
                }
                let has_new_language = title["originalLanguage"].is_null() && add_language(title, newer);
                new_year.is_some() || has_new_language
            };
            (media_type(newer), newer["contentId"].as_str().unwrap_or_default(), add)
        }))
    }

    fn add_title(&self, mut title: Value) -> Result<()> {
        let mut store = self.store();
        let (id, kind) = (title["contentId"].as_str().unwrap_or_default().to_string(), media_type(&title).to_string());
        let is_adult = title["isAdult"] == true;
        let logs: Vec<&Log> =
            store.logs().filter(|log| log.kind == kind && log.media_id.as_deref() == Some(&id)).collect();
        // The user can delete the logs, or a new log can bring the title, while the source answers.
        if logs.is_empty() || store.title(&id, &kind).is_some() {
            return Ok(());
        }
        let changed = logs.into_iter().filter(|log| log.is_adult != is_adult);
        let mut changes: Vec<Change> =
            changed.map(|log| Change::PutLog(Box::new(Log { is_adult, ..log.clone() }))).collect();
        title["_id"] = json!(new_id());
        changes.push(Change::PutMedia(title));
        store.apply(changes)
    }

    /// Adds the difficulty bonus to logs that Jiten did not answer for.
    async fn add_difficulties(&self) {
        let pending: Vec<Log> =
            self.store().logs().filter(|log| log.extra.contains_key(DIFFICULTY_PENDING)).cloned().collect();
        for log in pending {
            let answer = match log.media_id.as_deref() {
                Some(id) => self.difficulty_for_log(&log.kind, id, &json!({})).await,
                None => Ok(None),
            };
            // Jiten still does not answer, so the others wait too.
            let Ok(difficulty) = answer else { return };
            if let Err(error) = self.add_difficulty(&log, difficulty) {
                crate::problems::report(format!("Could not save the difficulty of a log: {error}"));
            }
        }
    }

    fn add_difficulty(&self, before: &Log, difficulty: Option<f64>) -> Result<()> {
        let mut store = self.store();
        let Some(mut log) = store.log(&before.id).cloned() else { return Ok(()) };
        if log.media_id != before.media_id || log.kind != before.kind {
            return Ok(());
        }
        log.extra.shift_remove(DIFFICULTY_PENDING);
        xp::add_difficulty(&mut log, xp::normalize_jiten(difficulty));
        let title = log.media_id.as_deref().and_then(|id| store.title(id, &log.kind)).cloned();
        let mut changes = vec![Change::PutLog(Box::new(log))];
        if let Some(mut title) = title.filter(|title| title["jitenDifficulty"].is_null() && difficulty.is_some()) {
            title["jitenDifficulty"] = json!(difficulty);
            changes.push(Change::PutMedia(title));
        }
        store.apply(changes)
    }
}
