//! Single titles and logs that come back from a backup.
use std::path::PathBuf;

use crate::common::{add, call, get};
use axum::Router;
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::new_id;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use nihongotracker::user::ensure_owner;
use serde_json::{json, Value};

struct Computer {
    state: App,
    app: Router,
    folder: PathBuf,
}

impl Drop for Computer {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.folder);
    }
}

fn computer() -> Computer {
    let folder = std::env::temp_dir().join(format!("nihongotracker-bring-back-{}", new_id()));
    std::fs::create_dir_all(&folder).unwrap();
    let mut store = Store::in_memory().unwrap();
    ensure_owner(&mut store, None).unwrap();
    let state = App::new(store, folder.join("uploads"), Config::default(), Catalogue::in_memory());
    Computer { app: router(state.clone(), None), state, folder }
}

const ITEMS: &str = "/backup/saved/weekly-2026-01-01.ntbackup/items";

impl Computer {
    fn back_up(&self) {
        self.state.weekly_backup("2026-01-01".parse().unwrap()).unwrap().expect("a backup");
    }

    async fn items(&self) -> Value {
        get(&self.app, ITEMS).await
    }

    async fn bring(&self, wanted: Value) {
        let (status, answer) = call(&self.app, "POST", ITEMS, wanted).await;
        assert_eq!(status, 200, "{answer}");
    }

    async fn logs(&self) -> Vec<Value> {
        get(&self.app, "/users/learner/logs?limit=0").await.as_array().unwrap().clone()
    }

    async fn delete(&self, path: &str) {
        let (status, answer) = call(&self.app, "DELETE", path, json!({})).await;
        assert!(status < 300, "{path}: {answer}");
    }

    async fn entry(&self, kind: &str) -> Value {
        get(&self.app, "/users/learner/immersionlist").await[kind][0].clone()
    }
}

fn id(record: &Value) -> &str {
    record["_id"].as_str().unwrap_or_else(|| panic!("{record}"))
}

fn anime(episodes: i64) -> Value {
    let media = json!({ "contentTitleNative": "猫", "episodes": 12, "episodeDuration": 24 });
    json!({ "type": "anime", "episodes": episodes, "mediaId": "7", "mediaData": media })
}

#[tokio::test]
async fn a_title_comes_back_and_the_rest_stays() {
    let pc = computer();
    add(&pc.app, anime(5)).await;
    add(&pc.app, anime(7)).await;
    add(&pc.app, json!({ "type": "audio", "time": 30, "description": "Radio" })).await;
    let (before, finished) = (pc.logs().await, pc.entry("anime").await);
    assert_eq!(finished["isCompleted"], true);
    pc.back_up();
    assert_eq!(pc.items().await, json!({ "titles": [], "logs": [], "stem": [] }), "nothing differs yet");

    pc.delete("/users/media/anime/7?deleteLogs=true").await;
    let new = add(&pc.app, json!({ "type": "audio", "time": 10, "description": "New" })).await;
    let items = pc.items().await;
    let title = &items["titles"][0];
    assert_eq!(title["missing"], json!({ "logs": 2, "status": true, "routes": 0, "endings": 0, "nicknames": false }));
    assert_eq!((&title["media"]["title"]["contentTitleNative"], items["titles"].as_array().unwrap().len()), (&json!("猫"), 1));
    assert_eq!((&title["logs"][0]["now"], &items["logs"]), (&Value::Null, &json!([])));

    let wanted = json!({ "titles": [{ "type": "anime", "mediaId": "7" }] });
    pc.bring(wanted.clone()).await;
    let mut after = pc.logs().await;
    after.retain(|log| log["_id"] != new["_id"]);
    assert_eq!(after, before);
    assert_eq!(pc.logs().await.len(), 4, "the new log stays");
    assert_eq!(pc.entry("anime").await, finished);
    assert_eq!(get(&pc.app, "/logs/deleted").await, json!([]));
    let (status, error) = call(&pc.app, "POST", ITEMS, wanted).await;
    assert_eq!((status, &error["code"]), (404, &json!("backup.itemNotFound")));
}

#[tokio::test]
async fn a_changed_log_shows_both_values() {
    let pc = computer();
    let log = add(&pc.app, anime(12)).await;
    pc.back_up();
    let path = format!("/logs/{}", id(&log));
    assert_eq!(call(&pc.app, "PATCH", &path, json!({ "episodes": 2, "description": "wrong" })).await.0, 200);
    let title = pc.items().await["titles"][0].clone();
    let changed = &title["logs"][0];
    assert_eq!((&changed["now"]["episodes"], &changed["backup"]["episodes"]), (&json!(2), &json!(12)));
    assert_eq!((&title["status"]["now"]["status"], &title["status"]["backup"]["status"]), (&json!("in_progress"), &json!("completed")));

    let title = json!([{ "type": "anime", "mediaId": "7" }]);
    let (status, _) = call(&pc.app, "POST", ITEMS, json!({ "titles": title })).await;
    assert_eq!(status, 404, "a title brings only what is missing, so it never replaces a value");
    pc.bring(json!({ "logs": [log["_id"]] })).await;
    let back = pc.logs().await;
    assert_eq!((back.len(), &back[0]["episodes"], &back[0]["xp"]), (1, &json!(12), &log["xp"]));
    assert_eq!(pc.entry("anime").await["isCompleted"], true, "the log finishes the title again");
    assert_eq!(pc.items().await["titles"], json!([]));

    let status = json!({ "type": "anime", "mediaId": "7", "status": "dropped" });
    assert_eq!(call(&pc.app, "POST", "/users/media/status", status).await.0, 200);
    pc.bring(json!({ "statuses": title })).await;
    assert_eq!(pc.items().await["titles"], json!([]));
}

#[tokio::test]
async fn a_log_goes_back_to_its_old_title() {
    let pc = computer();
    let log = add(&pc.app, anime(3)).await;
    pc.back_up();
    let other = json!({ "contentTitleNative": "犬", "episodes": 12 });
    let change = json!({ "mediaId": "8", "mediaData": other });
    let (status, answer) = call(&pc.app, "PATCH", &format!("/logs/{}", id(&log)), change).await;
    assert_eq!((status, &answer["mediaId"]), (200, &json!("8")), "{answer}");
    pc.bring(json!({ "logs": [log["_id"]] })).await;
    let store = pc.state.store();
    assert_eq!(store.logs().next().unwrap().media_id.as_deref(), Some("7"));
    let titles: Vec<&str> = store.all_media().map(|media| media["contentId"].as_str().unwrap()).collect();
    assert_eq!(titles, ["7"], "a title without a log goes");
}

#[tokio::test]
async fn a_vn_comes_back_with_its_routes() {
    let pc = computer();
    let media = json!({ "contentTitleNative": "雪" });
    add(&pc.app, json!({ "type": "vn", "time": 5, "mediaId": "v1", "mediaData": media })).await;
    let mut routes = Vec::new();
    for name in ["Yuki", "Sora"] {
        let (status, answer) = call(&pc.app, "POST", "/vn-routes/media/v1", json!({ "name": name, "type": "main" })).await;
        assert!(status < 300, "{answer}");
        let list = get(&pc.app, "/vn-routes/media/v1").await;
        let route = list["routes"].as_array().unwrap().iter().find(|route| route["name"] == name).unwrap().clone();
        routes.push(id(&route).to_string());
    }
    let link = json!({ "after": [routes[0]] });
    assert_eq!(call(&pc.app, "PATCH", &format!("/vn-routes/{}", routes[1]), link).await.0, 200);
    let log = add(&pc.app, json!({ "type": "vn", "time": 60, "mediaId": "v1", "vnRoute": routes[0] })).await;
    let ending = json!({ "name": "End", "kind": "good" });
    assert!(call(&pc.app, "POST", "/vn-routes/media/v1/endings", ending).await.0 < 300);
    let (shown, endings) = (get(&pc.app, "/vn-routes/media/v1").await, get(&pc.app, "/vn-routes/media/v1/endings").await);
    pc.back_up();

    pc.delete(&format!("/vn-routes/{}", routes[0])).await;
    pc.delete(&format!("/vn-routes/endings/{}", id(&endings["groups"][0]["endings"][0]))).await;
    assert_eq!(call(&pc.app, "PATCH", &format!("/vn-routes/{}", routes[1]), json!({ "name": "Umi" })).await.0, 200);
    let title = pc.items().await["titles"][0].clone();
    assert_eq!(title["missing"], json!({ "logs": 0, "status": false, "routes": 1, "endings": 1, "nicknames": false }));
    assert_eq!(title["logs"], json!([]), "a log that only lost its route did not change");
    assert_eq!((&title["routes"][0]["now"]["name"], &title["routes"][0]["backup"]["name"]), (&json!("Umi"), &json!("Sora")));
    assert_eq!((&title["routes"][0]["now"]["after"], &title["routes"][0]["backup"]["after"]), (&json!([]), &json!(["Yuki"])));

    pc.bring(json!({ "titles": [{ "type": "vn", "mediaId": "v1" }], "routes": [routes[1]] })).await;
    assert_eq!(get(&pc.app, "/vn-routes/media/v1").await, shown, "the route has its log again");
    assert_eq!(get(&pc.app, "/vn-routes/media/v1/endings").await, endings);
    assert_eq!(pc.items().await["titles"], json!([]));

    // A route that the owner added again is the same route.
    pc.delete(&format!("/vn-routes/{}", routes[0])).await;
    pc.delete(&format!("/logs/{}", id(&log))).await;
    assert!(call(&pc.app, "POST", "/vn-routes/media/v1", json!({ "name": "yuki", "type": "main" })).await.0 < 300);
    assert_eq!(pc.items().await["titles"][0]["missing"]["routes"], 0);
    pc.bring(json!({ "logs": [log["_id"]] })).await;
    let routes = get(&pc.app, "/vn-routes/media/v1").await["routes"].clone();
    let yuki = routes.as_array().unwrap().iter().find(|route| route["name"] == "yuki").unwrap();
    assert_eq!((routes.as_array().unwrap().len(), &yuki["stats"]["time"]), (2, &json!(60)));
}

#[tokio::test]
async fn nicknames_come_back_with_their_title() {
    let pc = computer();
    add(&pc.app, anime(5)).await;
    let set = async |names: Value| call(&pc.app, "PUT", "/media/anime/7/nicknames", json!({ "nicknames": names })).await.0;
    assert_eq!(set(json!(["neko"])).await, 200);
    pc.back_up();
    set(json!(["cat"])).await;
    assert_eq!(pc.items().await["titles"], json!([]), "a change of the owner is no loss");
    set(json!([])).await;
    assert_eq!(pc.items().await["titles"][0]["missing"]["nicknames"], true);
    pc.bring(json!({ "titles": [{ "type": "anime", "mediaId": "7" }] })).await;
    assert_eq!(get(&pc.app, "/media/anime/7").await["nicknames"], json!(["neko"]));
    assert_eq!(pc.items().await["titles"], json!([]));
}

#[tokio::test]
async fn an_item_is_a_new_change_for_the_other_computers() {
    let (pc, other) = (computer(), computer());
    let log = add(&pc.app, json!({ "type": "audio", "time": 30, "description": "Radio" })).await;
    pc.back_up();
    pc.state.store().start_journal("one").unwrap();
    pc.state.store().journal_all(false).unwrap();
    let send = || {
        let pending = pc.state.store().sync_pending(1000).unwrap();
        let entries: Vec<Value> = pending.iter().map(|(_, entry)| serde_json::from_str(entry).unwrap()).collect();
        other.state.store().apply_remote(&entries).unwrap();
        other.state.store().logs().count()
    };
    assert_eq!(send(), 1);
    pc.delete(&format!("/logs/{}", id(&log))).await;
    assert_eq!(send(), 0);
    pc.bring(json!({ "logs": [log["_id"]] })).await;
    assert_eq!(send(), 1, "the restored log is newer than its delete");
}

#[tokio::test]
async fn refuses_wrong_requests() {
    let pc = computer();
    add(&pc.app, json!({ "type": "audio", "time": 30 })).await;
    pc.back_up();
    for wrong in [json!({}), json!({ "logs": [5] }), json!({ "titles": [{ "type": "anime" }] })] {
        assert_eq!(call(&pc.app, "POST", ITEMS, wrong).await.0, 400);
    }
    let (status, error) = call(&pc.app, "GET", "/backup/saved/other.ntbackup/items", json!({})).await;
    assert_eq!((status, &error["code"]), (404, &json!("backup.notFound")));
}

#[tokio::test]
async fn the_report_has_the_errors_of_pages() {
    let pc = computer();
    nihongotracker::problems::keep_in(&pc.folder);
    let (status, answer) = call(&pc.app, "POST", "/problems", json!({ "message": "x is undefined\n at C:\\Users\\me\\a.js:5" })).await;
    let text = answer["text"].as_str().unwrap();
    assert_eq!(status, 200);
    assert!(text.starts_with("NihongoTracker ") && text.contains("Error in a page: x is undefined\n at <path>:5"), "{text}");
    // Other tests can write to the same file in the meantime, so the two reports can differ.
    let report = get(&pc.app, "/problems").await;
    assert!(report["text"].as_str().unwrap().contains("Error in a page: x is undefined\n at <path>:5"), "{report}");
    assert_eq!(call(&pc.app, "POST", "/problems", json!({ "message": " " })).await.0, 400);
}
