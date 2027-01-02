//! The page of a logged title does not wait for its sources.
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use axum::Router;
use chrono::Utc;
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::kept_answers::{KeptAnswers, Part};
use nihongotracker::log::new_id;
use nihongotracker::sources::Config;
use nihongotracker::store::{Change, Kind, Store};
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get};

fn new_folder() -> PathBuf {
    let folder = std::env::temp_dir().join(format!("nihongotracker-{}", new_id()));
    fs::create_dir_all(&folder).unwrap();
    folder
}

/// A start of the server, which has nothing in memory.
fn start(folder: &Path, config: &Config) -> (App, Router) {
    let store = Store::open(&folder.join("test.db")).unwrap();
    let app = app_with(store, config.clone(), Catalogue::in_memory())
        .with_kept_answers(KeptAnswers::open(&folder.join("cache").join("details.db")));
    (app.clone(), router(app, None))
}

fn anime() -> Value {
    json!({ "type": "anime", "episodes": 1, "mediaId": "1" })
}

async fn wait_for(mut is_done: impl FnMut() -> bool) {
    for _ in 0..200 {
        if is_done() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("the background work did not end");
}

#[tokio::test]
async fn opens_a_logged_title_without_internet_after_a_restart() {
    let (sources, config) = Sources::start().await;
    let folder = new_folder();
    let (_, app) = start(&folder, &config);
    add(&app, anime()).await;
    let page = get(&app, "/media/anime/1").await;
    let related = get(&app, "/media/anime/1/related").await;
    assert_eq!(page["jiten"]["mainDeck"]["deckId"], 5);
    assert_eq!(related["relations"].as_array().unwrap().len(), 3);

    sources.set_down(true);
    let (_, app) = start(&folder, &config);
    assert_eq!(get(&app, "/media/anime/1").await["jiten"], page["jiten"]);
    assert_eq!(get(&app, "/media/anime/1/related").await, related);
    let (status, _) = call(&app, "GET", "/media/anime/3/related", json!(null)).await;
    assert_eq!(status, 502, "a title without a log still needs its source");
    let _ = fs::remove_dir_all(folder);
}

#[tokio::test]
async fn reads_the_answers_of_logged_titles_before_their_pages_open() {
    let (sources, config) = Sources::start().await;
    let folder = new_folder();
    let (state, app) = start(&folder, &config);
    let log = add(&app, anime()).await;
    sources.set_down(true);
    let mut failed = BTreeSet::new();
    let (state_without_memory, _) = start(&folder, &config);
    state_without_memory.keep_answers(&mut failed).await;
    assert_eq!(failed.len(), 1);
    sources.set_down(false);
    state.keep_answers(&mut failed).await;
    assert!(failed.is_empty());
    sources.all();
    state.keep_answers(&mut failed).await;
    assert!(sources.all().is_empty(), "a kept answer needs no request");

    sources.set_down(true);
    let (state, app) = start(&folder, &config);
    assert_eq!(get(&app, "/media/anime/1").await["jiten"]["mainDeck"]["deckId"], 5);
    assert_eq!(get(&app, "/media/anime/1/related").await["relations"].as_array().unwrap().len(), 3);

    let path = format!("/logs/{}", log["_id"].as_str().unwrap());
    assert!(call(&app, "DELETE", &path, json!(null)).await.0 < 300);
    let record = Change::Delete(Kind::MediaStatus, "anime:1".into());
    state.store().apply(vec![record]).unwrap();
    state.keep_answers(&mut failed).await;
    let kept = KeptAnswers::open(&folder.join("cache").join("details.db"));
    let title = ("anime".to_string(), "1".to_string());
    assert!(kept.get(Part::Jiten, &title, Utc::now()).is_none(), "a title without a log and a status is forgotten");
    let _ = fs::remove_dir_all(folder);
}

#[tokio::test]
async fn shows_an_old_answer_and_reads_the_new_one_in_the_background() {
    let (_sources, config) = Sources::start().await;
    let folder = new_folder();
    add(&start(&folder, &config).1, anime()).await;
    let title = ("anime".to_string(), "1".to_string());
    let file = KeptAnswers::open(&folder.join("cache").join("details.db"));
    let old = json!({ "mainDeck": { "deckId": 4 } });
    file.put(Part::Jiten, &title, &old, Utc::now() - chrono::Duration::days(2));

    let (_, app) = start(&folder, &config);
    assert_eq!(get(&app, "/media/anime/1").await["jiten"], old, "the page does not wait");
    wait_for(|| file.get(Part::Jiten, &title, Utc::now()).is_some_and(|kept| !kept.is_old)).await;
    assert_eq!(get(&app, "/media/anime/1").await["jiten"]["mainDeck"]["deckId"], 5);
    let _ = fs::remove_dir_all(folder);
}

#[tokio::test]
async fn adds_the_missing_details_of_a_title_in_the_background() {
    let (_sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state.clone(), None);
    add(&app, anime()).await;
    let episodes = || state.store().title("1", "anime").unwrap()["episodes"].clone();
    let mut title = state.store().title("1", "anime").unwrap().clone();
    title["episodes"] = Value::Null;
    state.store().apply(vec![Change::PutMedia(title)]).unwrap();
    get(&app, "/media/anime/1").await;
    wait_for(|| episodes() == 4).await;
}

#[tokio::test]
async fn reads_an_answer_without_artists_again() {
    let (_sources, config) = Sources::start().await;
    let folder = new_folder();
    add(&start(&folder, &config).1, anime()).await;
    let title = ("anime".to_string(), "1".to_string());
    let file = KeptAnswers::open(&folder.join("cache").join("details.db"));
    let old = json!({ "relations": [], "recommendations": [], "facts": { "writers": [] } });
    file.put(Part::Related, &title, &old, Utc::now());

    let (_, app) = start(&folder, &config);
    assert_eq!(get(&app, "/media/anime/1/related").await, old, "the page does not wait");
    wait_for(|| file.get(Part::Related, &title, Utc::now()).is_some_and(|kept| !kept.is_old)).await;
    let facts = get(&app, "/media/anime/1/related").await["facts"].clone();
    assert_eq!(facts["characterDesigners"][0]["name"], "Jiro Inu");
    let _ = fs::remove_dir_all(folder);
}
