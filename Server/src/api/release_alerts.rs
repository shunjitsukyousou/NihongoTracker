//! Asks the sources about the releases after the finished titles. See `release_alerts.rs`.
use std::collections::BTreeSet;
use std::time::Duration;

use axum::extract::State;
use axum::Json;
use chrono::{DateTime, Utc};
use serde_json::Value;

use super::App;
use crate::error::Result;
use crate::library::Ref;
use crate::media;
use crate::release_alerts::{due, has_volumes, known_series, note, notice, page, status, unused, Answer, News, Release, Volumes};
use crate::series::{has_source, place, sequels, to_start, Choices, Nodes, Title};

const FIRST: Duration = Duration::from_secs(5 * 60);
const INTERVAL: Duration = Duration::from_secs(6 * 60 * 60);
/// TVmaze allows 20 requests in 10 seconds, and MangaUpdates 2 searches in a second. A search of the owner can run
/// at the same time.
const PAUSE: Duration = Duration::from_secs(1);

impl App {
    pub(super) fn start_release_alerts(&self) {
        let app = self.clone();
        tokio::spawn(async move {
            tokio::time::sleep(FIRST).await;
            loop {
                if let Err(error) = app.check_releases(Utc::now()).await {
                    crate::problems::report(format!("Could not save the new releases: {error}"));
                }
                tokio::time::sleep(INTERVAL).await;
            }
        });
    }

    fn name_of(&self, title: &Ref) -> String {
        media::name(self.store().known(&title.1, &title.0)).unwrap_or("a title").to_string()
    }

    /// Checks the titles that are due. A title whose source does not answer stays due.
    pub async fn check_releases(&self, now: DateTime<Utc>) -> Result<()> {
        let titles = {
            let mut store = self.store();
            let old = unused(&store);
            store.apply(old)?;
            due(&store, now)
        };
        let (with_sequels, shows): (Vec<Ref>, Vec<Ref>) = titles.into_iter().partition(|(kind, id)| has_source(kind, id));
        let mut answers = self.sequels_of(with_sequels, now).await;
        self.add_volumes(&mut answers).await;
        for (index, show) in shows.into_iter().enumerate() {
            if index > 0 {
                self.library.sources.pause(PAUSE).await;
            }
            match self.library.sources.tvmaze_seasons(&show.1).await {
                Ok(seasons) => answers.push(self.seasons_of(show, seasons)),
                Err(error) => {
                    crate::problems::report(format!("Could not read the seasons of a show: {error}"));
                    break;
                }
            }
        }
        if answers.is_empty() {
            return Ok(());
        }
        let news = {
            let mut store = self.store();
            let (changes, news) = note(&store, answers, now);
            store.apply(changes)?;
            news
        };
        if let (Some(notifier), Some(notice)) = (&self.notifier, notice(&news)) {
            notifier(notice);
        }
        Ok(())
    }

    /// Adds the number of volumes. Without an answer, the number of the check before stays.
    async fn add_volumes(&self, answers: &mut [Answer]) {
        for (index, answer) in answers.iter_mut().filter(|answer| has_volumes(&answer.title.0)).enumerate() {
            if index > 0 {
                self.library.sources.pause(PAUSE).await;
            }
            match self.volumes_of(&answer.title).await {
                Ok(volumes) => answer.volumes = volumes,
                Err(error) => {
                    crate::problems::report(format!("Could not read the volumes of a title: {error}"));
                    return;
                }
            }
        }
    }

    async fn volumes_of(&self, title: &Ref) -> Result<Option<Volumes>> {
        let sources = &self.library.sources;
        let known = known_series(&self.store(), title);
        let series = match known {
            Some(series) => Some(series),
            None => {
                let series = sources.find_series(&title.0, &self.name_of(title)).await?;
                sources.pause(PAUSE).await;
                series
            }
        };
        let Some(series) = series else { return Ok(None) };
        Ok(sources.series_volumes(series).await?.map(|count| Volumes { series, count }))
    }

    fn seasons_of(&self, show: Ref, seasons: Vec<(i64, Option<String>)>) -> Answer {
        let name = self.name_of(&show);
        let releases = seasons.into_iter().map(|(number, released)| {
            let key = format!("{}#{number}", show.1);
            let news = News {
                key: key.clone(),
                title: format!("Season {number} of {name} is out"),
                body: "You finished this show.".into(),
                link: page(&show.0, &show.1),
            };
            Release { key, released, news: Some(news) }
        });
        Answer { releases: releases.collect(), title: show.clone(), volumes: None }
    }

    async fn sequels_of(&self, titles: Vec<Ref>, now: DateTime<Utc>) -> Vec<Answer> {
        let places: BTreeSet<String> = titles.iter().map(|(kind, id)| place(kind, id)).collect();
        let mut nodes = Nodes::new();
        self.library.series_titles(&places, &mut nodes).await;
        let next: BTreeSet<String> = places.iter().flat_map(|place| sequels(place, &nodes)).collect();
        self.library.series_titles(&next, &mut nodes).await;
        let read = titles.into_iter().filter_map(|title| {
            let own = place(&title.0, &title.1);
            let sequels = sequels(&own, &nodes);
            let is_read = nodes.contains_key(&own) && sequels.iter().all(|place| nodes.contains_key(place));
            is_read.then(|| {
                let releases = sequels.into_iter().filter_map(|place| {
                    let node = nodes.get(&place)?.as_ref()?;
                    let sequel = Title { card: node.card.clone(), released: node.released.clone(), place: place.clone() };
                    let news = self.news_of(&title, sequel, now);
                    Some(Release { key: place, released: node.released.clone(), news })
                });
                Answer { releases: releases.collect(), title: title.clone(), volumes: None }
            })
        });
        read.collect()
    }

    /// `None` means that the owner started, dropped, or removed the sequel.
    fn news_of(&self, finished: &Ref, sequel: Title, now: DateTime<Utc>) -> Option<News> {
        let body = format!("You finished {}.", self.name_of(finished));
        let store = self.store();
        let key = sequel.place.clone();
        let card = to_start(&store, vec![sequel], &Choices::read(&store), now.date_naive()).pop()?;
        let link = page(card["type"].as_str()?, card["contentId"].as_str()?);
        Some(News { key, title: format!("{} is out", media::name(Some(&card))?), body, link })
    }
}

pub async fn watch(State(app): State<App>) -> Json<Value> {
    Json(status(&app.store()))
}
