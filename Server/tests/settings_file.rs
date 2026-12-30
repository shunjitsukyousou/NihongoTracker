//! The page for `settings.txt`, and the move of the data folder.
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use axum::body::Body;
use axum::http::Request;
use axum::Router;
use nihongotracker::api::{phone_router, router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::data_move::{self, Choice};
use nihongotracker::log::new_id;
use nihongotracker::settings_file::SettingsFile;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use serde_json::{json, Value};

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get, send, server};

fn folder() -> PathBuf {
    let folder = std::env::temp_dir().join(format!("nihongotracker-settings-test-{}", new_id()));
    fs::create_dir_all(&folder).unwrap();
    folder
}

fn file_in(folder: &Path) -> SettingsFile {
    SettingsFile::open(folder.join("settings.txt"), HashMap::new())
}

fn with_file(folder: &Path, environment: &[(&str, &str)], sources: Config) -> App {
    let environment = environment.iter().map(|(name, value)| (name.to_string(), value.to_string())).collect();
    let file = SettingsFile::open(folder.join("settings.txt"), environment);
    app_with(Store::in_memory().unwrap(), sources, Catalogue::in_memory()).with_settings_file(Some(Arc::new(file)), None)
}

fn setting<'a>(page: &'a Value, name: &str) -> &'a Value {
    page["settings"].as_array().unwrap().iter().find(|setting| setting["name"] == name).unwrap()
}

#[tokio::test]
async fn saves_a_key_and_never_sends_it_back() {
    let folder = folder();
    let app = router(with_file(&folder, &[("GOOGLE_BOOKS_API_KEY", "from-outside")], Config::default()), None);
    let page = get(&app, "/settings-file").await;
    assert_eq!(page["needsRestart"], false);
    assert_eq!(setting(&page, "YOUTUBE_API_KEY")["isSet"], false);
    let fixed = setting(&page, "GOOGLE_BOOKS_API_KEY");
    assert_eq!((&fixed["isSet"], &fixed["isFixed"]), (&json!(true), &json!(true)));
    assert!(!folder.join("settings.txt").exists(), "a look at the page writes nothing");

    let changes = json!({ "YOUTUBE_API_KEY": " very-secret ", "PHONE_PORT": "3005" });
    let (status, page) = call(&app, "PUT", "/settings-file", changes).await;
    assert_eq!((status, &page["needsRestart"]), (200, &json!(true)));
    assert_eq!(setting(&page, "YOUTUBE_API_KEY")["isSet"], true);
    assert_eq!(setting(&page, "PHONE_PORT")["value"], "3005");
    assert!(!page.to_string().contains("secret") && !page.to_string().contains("from-outside"), "{page}");
    let text = fs::read_to_string(folder.join("settings.txt")).unwrap();
    assert!(text.contains("\nYOUTUBE_API_KEY=very-secret") && text.contains("# IGDB_CLIENT_ID="), "{text}");

    let bad = json!({ "YOUTUBE_API_KEY": "other", "PHONE_PORT": "80" });
    let (status, error) = call(&app, "PUT", "/settings-file", bad).await;
    assert_eq!((status, &error["code"], &error["params"]["name"]), (400, &json!("settingsFile.invalidPort"), &json!("PHONE_PORT")));
    let (status, error) = call(&app, "PUT", "/settings-file", json!({ "GOOGLE_BOOKS_API_KEY": "x" })).await;
    assert_eq!((status, &error["code"]), (409, &json!("settingsFile.fixed")));
    assert_eq!(call(&app, "PUT", "/settings-file", json!({ "HOST": "0.0.0.0" })).await.0, 400);
    assert_eq!(fs::read_to_string(folder.join("settings.txt")).unwrap(), text, "an error changes nothing");

    let (_, page) = call(&app, "PUT", "/settings-file", json!({ "YOUTUBE_API_KEY": null, "PHONE_PORT": "" })).await;
    assert_eq!(page["needsRestart"], false, "the file is as it was at the start");
    assert!(!fs::read_to_string(folder.join("settings.txt")).unwrap().contains("very-secret"));
    fs::remove_dir_all(folder).unwrap();
}

#[tokio::test]
async fn only_the_app_on_this_computer_has_the_page() {
    let folder = folder();
    let app = with_file(&folder, &[], Config::default());
    let (computer, phone) = (router(app.clone(), None), phone_router(app));
    let request = |origin: &str| {
        let request = Request::get("/api/settings-file").header("origin", origin).header("host", "127.0.0.1:3000");
        request.body(Body::empty()).unwrap()
    };
    assert_eq!(send(&computer, request("http://127.0.0.1:3000")).await.0, 200);
    assert_eq!(send(&computer, request("chrome-extension://abc")).await.0, 403);
    let code = call(&computer, "POST", "/phone/code", json!({})).await.1["code"].as_str().unwrap().to_string();
    let cookie = crate::texthooker::pair_phone(&phone, &code).await;
    let on_phone = Request::get("/api/settings-file").header("cookie", cookie).body(Body::empty()).unwrap();
    let (status, answer) = send(&phone, on_phone).await;
    assert_eq!(status, 404, "{answer}");

    let without = crate::common::new_server();
    assert_eq!(call(&without, "GET", "/settings-file", json!({})).await.1["code"], "settingsFile.missing");
    fs::remove_dir_all(folder).unwrap();
}

#[tokio::test]
async fn tests_a_key_before_the_save() {
    let folder = folder();
    let (sources, config) = Sources::start().await;
    let app = router(with_file(&folder, &[], config), None);
    let test = |service: &str, values: Value| {
        let (app, body) = (app.clone(), json!({ "service": service, "values": values }));
        async move { call(&app, "POST", "/settings-file/test", body).await }
    };
    assert_eq!(test("googleBooks", json!({})).await.1["state"], "off", "no key is set");
    sources.take("");
    assert_eq!(test("googleBooks", json!({ "GOOGLE_BOOKS_API_KEY": "typed" })).await.1["state"], "ok");
    assert_eq!(sources.take("key=typed"), 1);
    assert!(!folder.join("settings.txt").exists(), "a test saves nothing");

    sources.refuse("books", 403);
    let (_, answer) = test("googleBooks", json!({ "GOOGLE_BOOKS_API_KEY": "typed" })).await;
    assert_eq!(answer["state"], "failed");
    assert!(answer["problem"].as_str().unwrap().contains("403") && !answer.to_string().contains("typed"), "{answer}");

    call(&app, "PUT", "/settings-file", json!({ "YOUTUBE_API_KEY": "saved" })).await;
    sources.take("");
    test("youtube", json!({})).await;
    assert_eq!(sources.take("key=saved"), 1, "without a typed key, the test uses the saved one");
    assert_eq!(test("youtube", json!({ "YOUTUBE_API_KEY": null })).await.1["state"], "off", "the user removes it");
    assert_eq!(test("other", json!({})).await.0, 400);
    fs::remove_dir_all(folder).unwrap();
}

/// A data folder with one log and one image.
async fn data(minutes: i64) -> PathBuf {
    let folder = folder();
    let mut store = Store::open(&folder.join("nihongotracker.db")).unwrap();
    nihongotracker::user::ensure_owner(&mut store, None).unwrap();
    add(&server(store), json!({ "type": "audio", "time": minutes })).await;
    fs::create_dir_all(folder.join("uploads/avatars")).unwrap();
    fs::write(folder.join("uploads/avatars/a.png"), "image").unwrap();
    fs::write(folder.join("errors.log"), "").unwrap();
    folder
}

async fn minutes(folder: &Path) -> Vec<i64> {
    let app: Router = server(Store::open(&folder.join("nihongotracker.db")).unwrap());
    let logs = get(&app, "/users/learner/logs").await;
    logs.as_array().unwrap().iter().map(|log| log["time"].as_i64().unwrap()).collect()
}

fn away(folder: &Path) -> Vec<PathBuf> {
    let entries = fs::read_dir(folder).unwrap().map(|entry| entry.unwrap().path());
    entries.filter(|path| path.file_name().unwrap().to_str().unwrap().starts_with("moved-data-")).collect()
}

#[tokio::test]
async fn moves_the_data_and_keeps_the_old_one() {
    let (old, new) = (data(30).await, folder());
    let file = file_in(&old);
    assert_eq!(data_move::choose(&old, &old, new.to_str().unwrap()).unwrap(), Choice::Move(new.clone()));
    data_move::plan(&file, &new).unwrap();
    assert_eq!(file.next("DATA_PATH"), None, "the setting changes only after the copy");

    assert_eq!(data_move::run(&file, old.clone()), new);
    assert_eq!(file.next("DATA_PATH").as_deref(), new.to_str());
    assert_eq!(minutes(&new).await, [30]);
    assert_eq!(fs::read_to_string(new.join("uploads/avatars/a.png")).unwrap(), "image");
    assert!(!new.join("nihongotracker-moving").exists() && !new.join("errors.log").exists());
    assert!(old.join("settings.txt").exists() && !old.join("nihongotracker.db").exists());
    assert_eq!(minutes(&away(&old)[0]).await, [30], "the old data is still there");

    // The next start has no note, so nothing moves again. The data can also go back.
    assert_eq!(data_move::run(&file, new.clone()), new);
    assert_eq!(data_move::choose(&new, &old, old.to_str().unwrap()).unwrap(), Choice::Move(old.clone()));
    data_move::plan(&file, &old).unwrap();
    assert_eq!(data_move::run(&file, new.clone()), old);
    assert_eq!(minutes(&old).await, [30]);
    [old, new].iter().for_each(|folder| fs::remove_dir_all(folder).unwrap());
}

#[tokio::test]
async fn a_failed_move_keeps_the_data() {
    let (old, new) = (data(30).await, folder());
    let file = file_in(&old);
    data_move::plan(&file, &new).unwrap();
    // Another program wrote here after the choice.
    fs::write(new.join("nihongotracker.db"), "other").unwrap();
    assert_eq!(data_move::run(&file, old.clone()), old);
    assert_eq!((file.next("DATA_PATH"), data_move::planned(&file)), (None, Some(new.clone())), "the next start tries again");
    assert_eq!(fs::read_to_string(new.join("nihongotracker.db")).unwrap(), "other");
    assert_eq!(minutes(&old).await, [30]);

    // The app stopped in the middle of a copy.
    fs::remove_file(new.join("nihongotracker.db")).unwrap();
    fs::create_dir_all(new.join("nihongotracker-moving")).unwrap();
    fs::create_dir_all(new.join("uploads")).unwrap();
    fs::write(new.join("nihongotracker-moving/nihongotracker.db"), "half").unwrap();
    assert_eq!(data_move::run(&file, old.clone()), new);
    assert_eq!(minutes(&new).await, [30]);
    [old, new].iter().for_each(|folder| fs::remove_dir_all(folder).unwrap());
}

#[tokio::test]
async fn checks_the_chosen_folder() {
    let (current, other, full) = (data(30).await, data(99).await, folder());
    fs::write(full.join("letter.txt"), "").unwrap();
    let choose = |folder: &Path| data_move::choose(&current, &current, folder.to_str().unwrap()).map_err(|error| error.code);
    assert_eq!(choose(&other), Ok(Choice::HasData(other.clone())));
    assert_eq!(choose(&full), Ok(Choice::Move(full.join("NihongoTracker"))), "a folder with other files gets a new one");
    assert_eq!(choose(&current), Err("dataFolder.same"));
    assert_eq!(choose(&current.join("uploads")), Err("dataFolder.inside"));
    assert_eq!(choose(&full.join("missing")), Err("dataFolder.notFound"));
    assert_eq!(choose(Path::new("here")), Err("dataFolder.notFound"));
    fs::create_dir_all(full.join("NihongoTracker/backups")).unwrap();
    assert_eq!(choose(&full), Err("dataFolder.notEmpty"));

    // Another folder with data needs a second yes, and nothing moves.
    let file = Arc::new(file_in(&current));
    let store = Store::open(&current.join("nihongotracker.db")).unwrap();
    let app = App::new(store, current.join("uploads"), Config::default(), Catalogue::in_memory());
    let app = router(app.with_settings_file(Some(file.clone()), None), None);
    let path = "/settings-file/data-folder";
    let (_, answer) = call(&app, "PUT", path, json!({ "folder": other })).await;
    assert_eq!((&answer["hasData"], &file.next("DATA_PATH")), (&json!(other), &None));
    let (_, answer) = call(&app, "PUT", path, json!({ "folder": other, "use": true })).await;
    assert_eq!((&answer["hasData"], &answer["needsRestart"]), (&Value::Null, &json!(true)));
    assert_eq!((&answer["dataFolder"]["next"], &answer["dataFolder"]["copies"]), (&json!(other), &json!(false)));
    let (_, answer) = call(&app, "PUT", path, json!({ "folder": null })).await;
    assert_eq!((&answer["dataFolder"]["copies"], &answer["dataFolder"]["current"]), (&json!(false), &json!(current)));
    assert_eq!(minutes(&other).await, [99]);
    // Windows deletes no file that is open.
    drop(app);
    [current, other, full].iter().for_each(|folder| fs::remove_dir_all(folder).unwrap());
}
