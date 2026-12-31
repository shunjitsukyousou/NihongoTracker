//! The logs that the app makes from the reviews of a fake AnkiConnect, before the day ends.
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::extract::State;
use axum::routing::post;
use axum::{Json, Router};
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::parse_date;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use serde_json::{json, Value};
use tokio::net::TcpListener;

use crate::common::{add, app_with, call, get};

#[derive(Default)]
struct Reviews {
    /// The time of each review in the deck Mining, with its length in seconds.
    here: Vec<(&'static str, i64)>,
    /// The ones that arrive with a sync.
    on_phone: Vec<(&'static str, i64)>,
    sync_error: Option<&'static str>,
    syncs: usize,
    is_busy: bool,
}

type Anki = Arc<Mutex<Reviews>>;

fn moment(text: &str) -> i64 {
    parse_date(text).unwrap().timestamp_millis()
}

async fn answer(State(anki): State<Anki>, Json(request): Json<Value>) -> Json<Value> {
    let mut anki = anki.lock().unwrap();
    if anki.is_busy {
        return Json(json!({ "result": null, "error": "collection is not available" }));
    }
    let result = match request["action"].as_str().unwrap() {
        "deckNames" => json!(["Default", "Mining"]),
        "sync" => {
            anki.syncs += 1;
            if let Some(error) = anki.sync_error {
                return Json(json!({ "result": null, "error": error }));
            }
            let arrived = std::mem::take(&mut anki.on_phone);
            anki.here.extend(arrived);
            Value::Null
        }
        "multi" => {
            let read = |action: &Value| {
                let since = action["params"]["startID"].as_i64().unwrap();
                let rows = anki.here.iter().filter(|(at, _)| moment(at) > since);
                let rows: Vec<Value> = rows.map(|(at, seconds)| json!([moment(at), 1, 0, 3, 1, 0, 2500, seconds * 1000, 1])).collect();
                json!({ "result": rows, "error": null })
            };
            request["params"]["actions"].as_array().unwrap().iter().map(read).collect()
        }
        action => panic!("unexpected action {action}"),
    };
    Json(json!({ "result": result, "error": null }))
}

async fn serve(listener: TcpListener, anki: Anki) {
    axum::serve(listener, Router::new().route("/", post(answer)).with_state(anki)).await.unwrap();
}

/// The app with the attached deck Mining. The owner has the time zone UTC.
async fn app_of(url: String) -> (App, Router, String) {
    let config = Config { anki: url, ..Config::default() };
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state.clone(), None);
    let (status, deck) = call(&app, "POST", "/anki/decks", json!({ "name": "Mining", "language": "zh", "since": 0 })).await;
    assert_eq!(status, 201, "{deck}");
    // No test opens a real Anki.
    assert_eq!(call(&app, "PUT", "/programs/anki", json!({ "opens": false })).await.0, 204);
    (state, app, deck["_id"].as_str().unwrap().into())
}

async fn start() -> (Anki, App, Router, String) {
    let anki = Anki::default();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(serve(listener, anki.clone()));
    let (state, app, deck) = app_of(url).await;
    (anki, state, app, deck)
}

async fn run(state: &App, at: &str) {
    state.log_anki(parse_date(at).unwrap()).await.unwrap();
}

/// The date, the minutes, and `dayOnly` of each log, the oldest first.
async fn logs(app: &Router) -> Vec<(String, i64, bool)> {
    let logs = get(app, "/users/learner/logs?sortDirection=asc&limit=0").await;
    let shown = |log: &Value| {
        assert_eq!((&log["type"], &log["mediaTitle"], &log["language"]), (&json!("anki"), &json!("Mining"), &json!("zh")));
        (log["date"].as_str().unwrap().to_string(), log["time"].as_i64().unwrap(), log["dayOnly"] == true)
    };
    logs.as_array().unwrap().iter().map(shown).collect()
}

fn log(date: &str, minutes: i64, day_only: bool) -> (String, i64, bool) {
    (date.into(), minutes, day_only)
}

#[tokio::test]
async fn logs_the_reviews_before_the_day_ends() {
    let (anki, state, app, deck) = start().await;
    anki.lock().unwrap().here = vec![("2026-03-09T12:00:00Z", 6000), ("2026-03-10T09:00:00Z", 600)];
    anki.lock().unwrap().on_phone = vec![("2026-03-10T10:00:00Z", 300)];
    run(&state, "2026-03-10T23:54:00.000Z").await;
    assert!(logs(&app).await.is_empty(), "the day still has more than five minutes");
    assert_eq!(anki.lock().unwrap().syncs, 0);

    run(&state, "2026-03-10T23:55:00.000Z").await;
    let first = log("2026-03-10T23:55:00.000Z", 15, false);
    assert_eq!(logs(&app).await, [first], "with the phone, and without the day before the first run");
    let saved = get(&app, "/users/learner/logs").await[0].clone();
    assert_eq!(saved["xp"], 34, "as the log of the button");
    assert_eq!(saved["clientOperationId"], json!(format!("anki:{deck}:{}", moment("2026-03-10T00:00:00Z"))));

    // The reviews after the run go to the same log, some minutes later.
    anki.lock().unwrap().here.push(("2026-03-10T23:58:00Z", 120));
    run(&state, "2026-03-10T23:56:00.000Z").await;
    assert_eq!(anki.lock().unwrap().syncs, 1, "one sync a day");
    anki.lock().unwrap().here.push(("2026-03-11T00:01:00Z", 600));
    run(&state, "2026-03-11T00:06:00.000Z").await;
    assert_eq!(logs(&app).await, [log("2026-03-10T23:55:00.000Z", 17, false)], "the new day waits for its own run");
    run(&state, "2026-03-11T23:57:00.000Z").await;
    assert_eq!(logs(&app).await[1..], [log("2026-03-11T23:57:00.000Z", 10, false)]);
}

#[tokio::test]
async fn logs_a_missed_day_on_its_own_date() {
    let (anki, state, app, _) = start().await;
    run(&state, "2026-03-10T08:00:00.000Z").await;
    anki.lock().unwrap().here = vec![("2026-03-10T09:00:00Z", 600), ("2026-03-11T09:00:00Z", 1200), ("2026-03-12T07:00:00Z", 300)];
    anki.lock().unwrap().is_busy = true;
    let closed = state.log_anki(parse_date("2026-03-10T23:56:00.000Z").unwrap()).await;
    assert!(closed.is_ok() && logs(&app).await.is_empty());

    anki.lock().unwrap().is_busy = false;
    run(&state, "2026-03-12T08:00:00.000Z").await;
    let missed = [log("2026-03-10T12:00:00.000Z", 10, true), log("2026-03-11T12:00:00.000Z", 20, true)];
    assert_eq!(logs(&app).await, missed);
    run(&state, "2026-03-12T08:20:00.000Z").await;
    assert_eq!(logs(&app).await, missed, "each review counts once");
    let pending = &anki_overview(&app).await["decks"][0]["pending"];
    assert_eq!(pending["reviews"], 0, "the page counts only today: {pending}");
}

async fn anki_overview(app: &Router) -> Value {
    get(app, "/anki").await
}

#[tokio::test]
async fn a_failed_sync_does_not_stop_the_log() {
    let (anki, state, app, _) = start().await;
    anki.lock().unwrap().here = vec![("2026-03-10T09:00:00Z", 600), ("2026-03-11T09:00:00Z", 600)];
    anki.lock().unwrap().sync_error = Some("Sync status 2 not one of [0, 1]");
    run(&state, "2026-03-10T23:55:00.000Z").await;
    assert_eq!(logs(&app).await.len(), 1);
    let problem = anki_overview(&app).await["autoLog"]["problem"].clone();
    assert_eq!(problem, json!({ "part": "sync", "text": "Sync status 2 not one of [0, 1]" }));

    anki.lock().unwrap().sync_error = Some("sync: auth not configured");
    run(&state, "2026-03-11T23:55:00.000Z").await;
    assert_eq!(logs(&app).await.len(), 2);
    assert_eq!(anki_overview(&app).await["autoLog"]["problem"], json!(null), "not everybody uses AnkiWeb");
}

#[tokio::test]
async fn keeps_the_logs_of_the_owner() {
    let (anki, state, app, deck) = start().await;
    anki.lock().unwrap().here = vec![("2026-03-10T09:00:00Z", 600), ("2026-03-10T20:00:00Z", 300)];
    run(&state, "2026-03-10T08:00:00.000Z").await;
    // The owner logs the first review with the button.
    let by_hand = json!({ "type": "anki", "description": "Mining", "mediaTitle": "Mining", "language": "zh", "time": 10, "date": "2026-03-10T10:00:00.000Z" });
    add(&app, by_hand).await;
    let path = format!("/anki/decks/{deck}");
    let move_to = async |until: i64| call(&app, "PATCH", &path, json!({ "loggedUntil": until })).await.1["loggedUntil"].clone();
    move_to(moment("2026-03-10T09:00:00Z")).await;
    run(&state, "2026-03-10T23:55:00.000Z").await;
    let both = [log("2026-03-10T10:00:00.000Z", 10, false), log("2026-03-10T23:55:00.000Z", 5, false)];
    assert_eq!(logs(&app).await, both);

    // A log form that was open during the run sends an older review.
    let newest = moment("2026-03-10T20:00:00Z");
    assert_eq!(move_to(moment("2026-03-10T09:00:00Z")).await, json!(newest));

    assert_eq!(anki_overview(&app).await["autoLog"]["isOn"], true);
    assert_eq!(call(&app, "PUT", "/anki/auto-log", json!({ "isOn": false })).await.0, 204);
    assert_eq!(anki_overview(&app).await["autoLog"]["isOn"], false);
    anki.lock().unwrap().here.push(("2026-03-11T09:00:00Z", 600));
    run(&state, "2026-03-11T23:55:00.000Z").await;
    assert_eq!(logs(&app).await, both, "it is off");
    assert_eq!(call(&app, "PUT", "/anki/auto-log", json!({})).await.0, 400);
}

#[tokio::test]
async fn opens_a_closed_anki() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    drop(listener);
    let (state, app, _) = app_of(format!("http://{address}")).await;
    let anki = Anki::default();
    anki.lock().unwrap().here = vec![("2026-03-10T09:00:00Z", 600)];
    run(&state, "2026-03-10T23:55:00.000Z").await;
    assert!(logs(&app).await.is_empty());
    assert_eq!(anki_overview(&app).await["autoLog"]["problem"], json!(null), "the owner does not want it open");

    // The program ends at once. The answers of Anki come from the test, some time after the start.
    let program = if cfg!(windows) { "C:\\Windows\\System32\\whoami.exe" } else { "/bin/true" };
    assert_eq!(call(&app, "PUT", "/programs/anki", json!({ "opens": true, "path": program })).await.0, 204);
    assert_eq!(get(&app, "/programs/status").await["anki"], json!({ "opens": true, "path": program }));
    let late = tokio::spawn(async move {
        tokio::time::sleep(Duration::from_secs(1)).await;
        serve(TcpListener::bind(address).await.unwrap(), anki).await;
    });
    run(&state, "2026-03-10T23:56:00.000Z").await;
    late.abort();
    let logs = logs(&app).await;
    assert_eq!((logs.len(), logs[0].1), (1, 10), "it waited for Anki");
    assert_eq!(anki_overview(&app).await["autoLog"]["problem"], json!(null));
}
