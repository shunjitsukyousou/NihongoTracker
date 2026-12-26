//! Moves of logs to another title, in one save.
use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get, new_server, server_with};
use axum::Router;
use chrono::{Duration, Utc};
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::date_text;
use nihongotracker::sources::Config;
use nihongotracker::store::{Change, Kind, Store};
use serde_json::{json, Value};

const LOGS: &str = "/users/learner/logs?limit=0&sortDirection=asc";

async fn move_to(app: &Router, logs: &[&Value], kind: &str, id: &str, name: &str) -> (u16, Value) {
    let ids: Vec<&Value> = logs.iter().map(|log| &log["_id"]).collect();
    let body = json!({ "ids": ids, "type": kind, "mediaId": id, "mediaData": { "contentTitleNative": name, "episodes": 12 } });
    call(app, "POST", "/logs/move", body).await
}

async fn read(app: &Router, log: &Value) -> Value {
    get(app, &format!("/logs/{}", log["_id"].as_str().unwrap())).await
}

async fn statuses(app: &Router, kind: &str) -> Vec<(String, Value, Value)> {
    let list = get(app, "/users/learner/immersionlist").await;
    let entries = list[kind].as_array().unwrap().iter();
    entries.map(|entry| (entry["contentId"].as_str().unwrap().into(), entry["mediaStatus"].clone(), entry["logCount"].clone())).collect()
}

fn watched(id: &str, episodes: i64) -> Value {
    json!({ "type": "anime", "episodes": episodes, "mediaId": id, "mediaData": { "contentTitleNative": format!("Title {id}"), "episodes": 12 } })
}

#[tokio::test]
async fn reads_a_new_title_before_the_move() {
    let (_sources, config) = Sources::start().await;
    let app = server_with(Store::in_memory().unwrap(), config);
    let note = json!({ "type": "anime", "episodes": 2, "description": "A note", "mediaId": "77",
        "mediaData": { "contentTitleNative": "違う", "isAdult": true } });
    let (first, second) = (add(&app, note).await, add(&app, watched("77", 1)).await);
    assert_eq!(first["xpBreakdown"]["multiplier"], 1);
    let (status, answer) = move_to(&app, &[&first, &second], "anime", "1", "猫").await;
    assert_eq!((status, &answer), (200, &json!({ "movedCount": 2 })));
    for (old, xp) in [(&first, 140), (&second, 70)] {
        let log = read(&app, old).await;
        assert_eq!((&log["mediaId"], &log["media"]["title"]["contentTitleNative"]), (&json!("1"), &json!("猫物語")), "the source has the title");
        assert_eq!((&log["xpBreakdown"]["difficulty"], &log["xp"]), (&json!(100), &json!(xp)), "{log}");
        assert_eq!((&log["isAdult"], &log["difficultyPending"]), (&json!(false), &Value::Null));
    }
    assert_eq!(read(&app, &first).await["description"], "A note");

    // The same request again changes nothing.
    let saved = get(&app, LOGS).await;
    assert_eq!(move_to(&app, &[&first, &second], "anime", "1", "猫").await.1["movedCount"], 0);
    assert_eq!(get(&app, LOGS).await, saved);
    // A change of one log goes the same way.
    let other = add(&app, watched("77", 1)).await;
    let path = format!("/logs/{}", other["_id"].as_str().unwrap());
    let (_, changed) = call(&app, "PATCH", &path, json!({ "mediaId": "1" })).await;
    assert_eq!(changed["xpBreakdown"]["difficulty"], 100);
}

/// The repair must not take the difficulty that it saved for the first log as one of another scale.
#[tokio::test]
async fn adds_the_difficulty_later_when_jiten_does_not_answer() {
    let mut store = Store::in_memory().unwrap();
    store.keep(json!({ "contentId": "8", "type": "anime", "title": { "contentTitleNative": "Later" } }));
    let app = app_with(store, Config::default(), Catalogue::in_memory());
    let page = router(app.clone(), None);
    let (one, two) = (add(&page, watched("77", 5)).await, add(&page, watched("77", 5)).await);
    assert_eq!(move_to(&page, &[&one, &two], "anime", "8", "Later").await.0, 200);
    assert_eq!(read(&page, &one).await["difficultyPending"], true);
    // Only one of both logs gets the difficulty at first, as after a stopped repair.
    let mut title = app.store().title("8", "anime").cloned().unwrap();
    title["jitenDifficulty"] = json!(0.25);
    app.store().apply(vec![Change::PutMedia(title)]).unwrap();
    app.repair().await;
    for log in [&one, &two] {
        let log = read(&page, log).await;
        assert_eq!((&log["xpBreakdown"]["difficulty"], &log["difficultyPending"]), (&json!(5), &Value::Null), "{log}");
    }
    let body = json!({ "type": "anime", "episodes": 1, "mediaId": "8" });
    assert_eq!(call(&page, "POST", "/logs/preview-xp", body).await.1["xpBreakdown"]["difficulty"], 5);
}

#[tokio::test]
async fn changes_the_statuses_of_both_titles() {
    let app = new_server();
    let done = add(&app, watched("1", 12)).await;
    let stays = add(&app, watched("2", 6)).await;
    let wrong = add(&app, watched("2", 6)).await;
    let hide = json!({ "action": "add", "mediaId": "3" });
    call(&app, "PATCH", "/users/settings/hidden-media", hide).await;
    assert_eq!(move_to(&app, &[&done, &wrong], "anime", "3", "Right").await.0, 200);
    let found = statuses(&app, "anime").await;
    let expected = [("3", "completed", 2), ("2", "in_progress", 1)];
    assert_eq!(found.len(), 2, "the title that only this log started leaves the list: {found:?}");
    for (id, status, logs) in expected {
        assert!(found.contains(&(id.into(), json!(status), json!(logs))), "{id}: {found:?}");
    }
    assert_eq!(get(&app, "/users/settings/hidden-media").await, json!([]));

    // A status that the owner chose stays without logs.
    let chosen = json!({ "mediaId": "2", "type": "anime", "status": "in_progress" });
    call(&app, "POST", "/users/media/status", chosen).await;
    move_to(&app, &[&stays], "anime", "3", "Right").await;
    assert!(statuses(&app, "anime").await.contains(&("2".into(), json!("in_progress"), json!(0))));
}

#[tokio::test]
async fn keeps_what_belongs_to_the_log() {
    let (_sources, config) = Sources::start().await;
    let app = server_with(Store::in_memory().unwrap(), config);
    let (_, tag) = call(&app, "POST", "/tags", json!({ "name": "night", "color": "#112233" })).await;
    let (_, route) = call(&app, "POST", "/vn-routes/media/v1", json!({ "type": "common" })).await;
    let log = json!({
        "type": "vn", "time": 60, "chars": 9000, "mediaId": "v1", "vnRoute": route["routeId"], "tags": [tag["_id"]],
        "description": "Chapter 2", "language": "zh", "date": "2026-01-05T12:00:00Z", "startedAt": "2026-01-05T11:00:00Z",
        "endedAt": "2026-01-05T12:00:00Z", "checked": ["gaps"],
    });
    let before = read(&app, &add(&app, log).await).await;
    assert!(before["vnRoute"].is_string(), "{before}");
    move_to(&app, &[&before], "vn", "v2", "x").await;
    let after = read(&app, &before).await;
    assert!(after.get("vnRoute").is_none());
    for field in ["tags", "description", "language", "date", "startedAt", "endedAt", "time", "chars", "checked", "createdAt"] {
        assert_eq!(after[field], before[field], "{field}");
    }
}

#[tokio::test]
async fn moves_no_log_when_one_does_not_fit_the_type() {
    let app = new_server();
    let vn = |chars: i64| json!({ "type": "vn", "time": 60, "chars": chars, "mediaId": "v5", "mediaData": { "contentTitleNative": "A" } });
    let logs = [add(&app, vn(9000)).await, add(&app, vn(8000)).await];
    let video = json!({ "type": "video", "time": 9, "mediaId": "UC1", "playlistBatchId": "p", "playlistBatchTitle": "List",
        "mediaData": { "contentTitleNative": "C" } });
    let video = add(&app, video).await;
    let channels = get(&app, "/media/search?type=video&search=C").await;
    assert_eq!(channels[0]["contentId"], "UC1", "the search for a new title finds logged channels");
    let before = get(&app, LOGS).await;
    let (status, error) = move_to(&app, &[&logs[0], &logs[1]], "anime", "1", "B").await;
    assert_eq!((status, &error["code"]), (400, &json!("log.moveMissesAmount")));
    assert_eq!(error["params"], json!({ "count": 2, "total": 2 }));
    assert_eq!(get(&app, LOGS).await, before);
    let unknown = json!({ "ids": ["ffffffffffffffffffffffff", logs[0]["_id"]], "type": "game", "mediaId": "g1" });
    assert_eq!(call(&app, "POST", "/logs/move", unknown).await.0, 404);
    assert_eq!(move_to(&app, &[&logs[0]], "audio", "a", "B").await.0, 400);
    assert_eq!(get(&app, LOGS).await, before);

    assert_eq!(move_to(&app, &[&logs[0]], "game", "g1", "B").await.0, 200);
    let game = read(&app, &logs[0]).await;
    assert_eq!((&game["type"], &game["media"]["type"], &game["chars"]), (&json!("game"), &json!("game"), &json!(9000)));
    // A video that becomes a movie is no longer a part of its playlist.
    move_to(&app, &[&video], "video", "UC2", "D").await;
    assert_eq!(read(&app, &video).await["playlistBatchId"], "p");
    move_to(&app, &[&video], "movie", "5", "Film").await;
    assert!(read(&app, &video).await.get("playlistBatchId").is_none());
}

#[tokio::test]
async fn uses_the_pass_of_the_date() {
    let app = new_server();
    add(&app, watched("1", 12)).await;
    assert_eq!(call(&app, "POST", "/users/media/anime/1/repeat", json!({})).await.0, 200);
    let on = |days: i64| {
        let mut log = watched("2", 12);
        log["date"] = json!(date_text(&(Utc::now() + Duration::days(days))));
        log
    };
    let (old, new) = (add(&app, on(-9)).await, add(&app, on(1)).await);
    move_to(&app, &[&old], "anime", "1", "x").await;
    assert_eq!(statuses(&app, "anime").await[0].1, "in_progress", "the log belongs to the finished pass");
    move_to(&app, &[&new], "anime", "1", "x").await;
    let (old, new) = (read(&app, &old).await, read(&app, &new).await);
    assert_eq!((&old["pass"], &new["pass"]), (&Value::Null, &json!(2)));
    assert_eq!(statuses(&app, "anime").await[0].1, "completed");
}

#[tokio::test]
async fn shows_what_a_move_would_do() {
    let app = new_server();
    add(&app, watched("1", 1)).await;
    add(&app, watched("1", 2)).await;
    let named = add(&app, json!({ "type": "anime", "time": 20, "episodes": 0, "mediaTitle": "Name", "description": "Name" })).await;
    call(&app, "PATCH", "/users/favorites", json!({ "favorites": [{ "mediaId": "1", "mediaType": "anime" }] })).await;
    let preview = |body: Value| call(&app, "POST", "/logs/move/preview", body);
    let (_, all) = preview(json!({ "from": { "type": "anime", "mediaId": "1" }, "type": "vn", "mediaId": "v2" })).await;
    assert_eq!((&all["logs"], &all["misfits"], &all["amounts"]), (&json!(2), &json!(2), &json!(["time", "chars"])));
    assert_eq!((&all["from"][0]["stays"], &all["from"][0]["media"]["contentId"]), (&json!(["favorites"]), &json!("1")));
    let (_, one) = preview(json!({ "ids": [named["_id"]], "type": "movie", "mediaId": "2" })).await;
    assert_eq!((&one["misfits"], &one["from"][0]["name"], &one["from"][0]["media"]), (&json!(0), &json!("Name"), &Value::Null));

    let all = json!({ "from": { "type": "anime", "mediaId": "1" }, "type": "anime", "mediaId": "2" });
    assert_eq!(call(&app, "POST", "/logs/move", all).await.1["movedCount"], 2);
    let title = get(&app, "/users/learner/logs?mediaId=2").await;
    assert_eq!(title.as_array().unwrap().len(), 2);
}

#[tokio::test]
async fn sends_a_move_to_the_other_computers() {
    let app = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
    let other = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
    let page = router(app.clone(), None);
    let log = add(&page, watched("1", 12)).await;
    app.store().start_journal("one").unwrap();
    app.store().journal_all(false).unwrap();
    let send = || {
        let pending = app.store().sync_pending(1000).unwrap();
        let entries: Vec<Value> = pending.iter().map(|(_, entry)| serde_json::from_str(entry).unwrap()).collect();
        other.store().apply_remote(&entries).unwrap();
    };
    send();
    move_to(&page, &[&log], "anime", "2", "Right").await;
    send();
    let ids = |store: &Store| store.document_ids(Kind::MediaStatus).map(String::from).collect::<Vec<_>>();
    assert_eq!(ids(&other.store()), ["anime:2"]);
    assert_eq!(ids(&other.store()), ids(&app.store()));
    let received = other.store().logs().next().unwrap().media_id.clone();
    assert_eq!(received.as_deref(), Some("2"));
}
