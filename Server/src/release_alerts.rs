//! Tells the owner when the sequel, a new season, or a new volume of a finished title comes out. Each
//! finished title has a record (`Kind::ReleaseWatch`) with what was out and what is still to come.
use std::collections::{BTreeMap, BTreeSet};

use chrono::{DateTime, Duration, NaiveDate, Utc};
use serde_json::{json, Map, Value};

use crate::library::Ref;
use crate::log::{date_text, parse_date};
use crate::media;
use crate::notifications::{self, New};
use crate::notices::Notice;
use crate::series::{has_source, is_out, title_of};
use crate::sources::tvmaze;
use crate::status::key;
use crate::store::{Change, Kind, Store};
use crate::tracks;

/// A source is asked again about a title after this time, or on the day of a release that it named.
const CHECK_DAYS: i64 = 7;
const KEEP_DAYS: i64 = 60;

/// A sequel or a season. The key is the same in the records of all titles.
pub struct Release {
    pub key: String,
    pub released: Option<String>,
    /// The text and the page of the notification. `None` means that the owner does not want to hear of it, for
    /// example of a sequel that the owner dropped.
    pub news: Option<News>,
}

/// The published volumes of a title. MangaUpdates gives only their number, without dates.
#[derive(Clone, Copy)]
pub struct Volumes {
    /// The ID at MangaUpdates, so the next check needs no search.
    pub series: u64,
    pub count: i64,
}

/// What the sources say about a finished title.
pub struct Answer {
    pub title: Ref,
    pub releases: Vec<Release>,
    /// `None` for a title without volumes, or when the source did not answer.
    pub volumes: Option<Volumes>,
}

pub fn has_volumes(kind: &str) -> bool {
    matches!(kind, "manga" | "light-novel")
}

/// The series of a title at MangaUpdates, from the check before.
pub fn known_series(store: &Store, title: &Ref) -> Option<u64> {
    store.document(Kind::ReleaseWatch, &key(&title.0, &title.1))?["series"].as_u64()
}

pub fn page(kind: &str, id: &str) -> String {
    let part = |text: &str| form_urlencoded::byte_serialize(text.as_bytes()).collect::<String>().replace('+', "%20");
    format!("/{}/{}", part(kind), part(id))
}

/// The news of the newest volume, when there are more than at the check before.
fn volume_news(store: &Store, (kind, id): &Ref, known: Option<i64>, now: Option<i64>) -> Option<News> {
    let count = now.filter(|count| known.is_some_and(|known| *count > known))?;
    let name = media::name(store.known(id, kind)).unwrap_or("a title");
    Some(News {
        key: format!("{}#v{count}", key(kind, id)),
        title: format!("Volume {count} of {name} is out"),
        body: "You finished this title. MangaUpdates has the number of volumes.".into(),
        link: page(kind, id),
    })
}

#[derive(Clone)]
pub struct News {
    pub key: String,
    pub title: String,
    pub body: String,
    pub link: String,
}

fn is_watched(status: &Value) -> bool {
    let has_releases = title_of(status).is_some_and(|(kind, id)| has_source(&kind, &id) || tvmaze::show_id(&id).is_some());
    // The owner can still watch a finished title in another language.
    let is_finished = tracks::each(status).iter().any(|track| track["completed"] == true);
    is_finished && status["hiddenFromList"] != true && has_releases
}

fn is_due(record: &Value, now: DateTime<Utc>, today: NaiveDate) -> bool {
    let Some(checked) = record["checkedAt"].as_str().and_then(parse_date) else { return true };
    let mut dates = record["waiting"].as_object().into_iter().flat_map(Map::values).filter_map(Value::as_str);
    now - checked >= Duration::days(CHECK_DAYS) || (checked.date_naive() < today && dates.any(|date| is_out(date, today)))
}

/// The finished titles that a source must answer for now.
pub fn due(store: &Store, now: DateTime<Utc>) -> Vec<Ref> {
    let watched = store.documents(Kind::MediaStatus).filter(|status| is_watched(status));
    let is_wanted = |title: &Ref| {
        store.document(Kind::ReleaseWatch, &key(&title.0, &title.1)).is_none_or(|record| is_due(record, now, now.date_naive()))
    };
    watched.filter_map(title_of).filter(is_wanted).collect()
}

/// Deletes the records of titles that are not finished anymore.
pub fn unused(store: &Store) -> Vec<Change> {
    let is_used = |id: &str| store.document(Kind::MediaStatus, id).is_some_and(is_watched);
    let keys = store.documents(Kind::ReleaseWatch).filter_map(title_of).map(|(kind, id)| key(&kind, &id));
    keys.filter(|key| !is_used(key)).map(|key| Change::Delete(Kind::ReleaseWatch, key)).collect()
}

/// Saves what the sources answered, and gives the news. The first check of a title tells nothing, because the
/// card of the finished title already shows what is out.
pub fn note(store: &Store, answers: Vec<Answer>, now: DateTime<Utc>) -> (Vec<Change>, Vec<News>) {
    let today = now.date_naive();
    // Two finished titles can have the same sequel.
    let told = store.documents(Kind::ReleaseWatch).flat_map(|record| record["out"].as_array().into_iter().flatten());
    let mut told: BTreeSet<String> = told.filter_map(Value::as_str).map(String::from).collect();
    let (mut changes, mut news) = (Vec::new(), Vec::new());
    for Answer { title, releases, volumes } in answers {
        let key = key(&title.0, &title.1);
        let old = store.document(Kind::ReleaseWatch, &key);
        let is_first = old.is_none();
        let (out, waiting): (Vec<_>, Vec<_>) =
            releases.into_iter().partition(|release| release.released.as_deref().is_some_and(|date| is_out(date, today)));
        for release in out.iter().filter(|release| !is_first && !told.contains(&release.key)) {
            news.extend(release.news.clone());
        }
        told.extend(out.iter().map(|release| release.key.clone()));
        let out: Vec<String> = out.into_iter().map(|release| release.key).collect();
        let waiting: BTreeMap<String, Option<String>> = waiting.into_iter().map(|release| (release.key, release.released)).collect();
        let known = old.and_then(|record| record["volumes"].as_i64());
        news.extend(volume_news(store, &title, known, volumes.map(|volumes| volumes.count)));
        // A corrected number can be lower, and the owner already heard of the higher one.
        let count = known.max(volumes.map(|volumes| volumes.count));
        let series = volumes.map(|volumes| volumes.series).or_else(|| old?["series"].as_u64());
        let record = json!({
            "type": title.0, "mediaId": title.1, "checkedAt": date_text(&now), "out": out, "waiting": waiting,
            "volumes": count, "series": series,
        });
        changes.push(Change::Put(Kind::ReleaseWatch, key, record));
    }
    changes.extend(news.iter().map(|news| {
        let new = New {
            kind: "new_release",
            title: news.title.clone(),
            title_key: None,
            body: Some(news.body.clone()),
            body_key: None,
            link: Some(news.link.clone()),
            entity_type: Some("new_release"),
            entity_id: Some(news.key.clone()),
            meta: Map::new(),
            expire_at: Some(now + Duration::days(KEEP_DAYS)),
        };
        notifications::create(new, now)
    }));
    (changes, news)
}

/// One message of the system for all news, because a check can find several.
pub fn notice(news: &[News]) -> Option<Notice> {
    let (first, others) = news.split_first()?;
    if others.is_empty() {
        return Some(Notice { title: first.title.clone(), text: first.body.clone(), button: None });
    }
    let text = news.iter().map(|news| news.title.as_str()).collect::<Vec<_>>().join("\n");
    Some(Notice { title: format!("{} new releases", news.len()), text, button: None })
}

/// The numbers for the check-up page.
pub fn status(store: &Store) -> Value {
    let records = || store.documents(Kind::ReleaseWatch);
    json!({
        "watched": store.documents(Kind::MediaStatus).filter(|status| is_watched(status)).count(),
        "waiting": records().flat_map(|record| record["waiting"].as_object().into_iter().flat_map(Map::keys)).collect::<BTreeSet<_>>().len(),
        "checkedAt": records().filter_map(|record| record["checkedAt"].as_str()).max(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(key: &str, released: Option<&str>) -> Release {
        let news = News { key: key.into(), title: format!("{key} is out"), body: String::new(), link: String::new() };
        Release { key: key.into(), released: released.map(String::from), news: Some(news) }
    }

    fn check(store: &mut Store, id: &str, releases: Vec<Release>, day: &str) -> Vec<String> {
        let now = parse_date(&format!("{day}T12:00:00.000Z")).unwrap();
        let (changes, news) = note(store, vec![Answer { title: ("vn".into(), id.into()), releases, volumes: None }], now);
        store.apply(changes).unwrap();
        news.into_iter().map(|news| news.key).collect()
    }

    #[test]
    fn tells_each_release_once() {
        let mut store = Store::in_memory().unwrap();
        let sequels = |date| vec![release("v2", Some("2020")), release("v3", date)];
        assert!(check(&mut store, "v1", sequels(None), "2026-05-01").is_empty(), "the first check tells nothing");
        assert!(check(&mut store, "v1", sequels(Some("2026-05-20")), "2026-05-08").is_empty());

        let record = store.document(Kind::ReleaseWatch, "vn:v1").unwrap().clone();
        let is_due_on = |day: &str| {
            let now = parse_date(&format!("{day}T12:00:00.000Z")).unwrap();
            is_due(&record, now, now.date_naive())
        };
        assert!(!is_due_on("2026-05-14") && is_due_on("2026-05-15"));

        assert_eq!(check(&mut store, "v1", sequels(Some("2026-05-20")), "2026-05-20"), ["v3"]);
        assert!(check(&mut store, "v1", sequels(Some("2026-05-20")), "2026-05-27").is_empty());
        // A second title with the same sequel says nothing again.
        assert!(check(&mut store, "v9", vec![], "2026-05-27").is_empty());
        assert!(check(&mut store, "v9", sequels(Some("2026-05-20")), "2026-06-04").is_empty());
    }

    #[test]
    fn tells_a_new_volume_once() {
        let mut store = Store::in_memory().unwrap();
        let mut check = |count: Option<i64>| {
            let volumes = count.map(|count| Volumes { series: 9, count });
            let answer = Answer { title: ("manga".into(), "4".into()), releases: Vec::new(), volumes };
            let (changes, news) = note(&store, vec![answer], Utc::now());
            store.apply(changes).unwrap();
            news.into_iter().map(|news| news.key).collect::<Vec<_>>()
        };
        assert!(check(None).is_empty());
        assert!(check(Some(14)).is_empty(), "the first number tells nothing, also when the title has a record");
        assert!(check(None).is_empty(), "the source did not answer");
        assert_eq!(check(Some(16)), ["manga:4#v16"], "only the newest one");
        assert!(check(Some(15)).is_empty());
        assert!(check(Some(16)).is_empty());
        assert_eq!(known_series(&store, &("manga".into(), "4".into())), Some(9));
    }

    #[test]
    fn asks_again_on_the_day_of_a_release() {
        let record = json!({ "checkedAt": "2026-05-08T12:00:00.000Z", "waiting": { "v3": "2026-05-10", "v4": null } });
        let is_due_at = |moment: &str| {
            let now = parse_date(moment).unwrap();
            is_due(&record, now, now.date_naive())
        };
        assert!(!is_due_at("2026-05-09T12:00:00.000Z"));
        assert!(is_due_at("2026-05-10T01:00:00.000Z"));
    }
}
