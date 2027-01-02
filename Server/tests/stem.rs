//! STEM inside the server: its routes on both ports, backups, and the separation from the language
//! data. `Stem/` tests the STEM rules themselves.
#![cfg(feature = "stem")]
mod common;

use std::path::PathBuf;

use axum::body::Body;
use axum::http::Request;
use axum::Router;
use common::{add, app_with, call, get, send};
use nihongotracker::api::{phone_router, router, App};
use nihongotracker::backup;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::new_id;
use nihongotracker::server::{start, Options};
use nihongotracker::sources::Config;
use nihongotracker::stem::Stem;
use nihongotracker::store::Store;
use nihongotracker::user::ensure_owner;
use rusqlite::Connection;
use serde_json::{json, Value};
use tower::ServiceExt;

fn new_app() -> App {
    app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory())
}

fn folder() -> PathBuf {
    let folder = std::env::temp_dir().join(format!("nihongotracker-stem-test-{}", new_id()));
    std::fs::create_dir_all(&folder).unwrap();
    folder
}

async fn algebra(app: &Router) -> String {
    let topics = get(app, "/stem/topics").await;
    let algebra = topics.as_array().unwrap().iter().find(|topic| topic["name"] == "Algebra").unwrap();
    algebra["_id"].as_str().unwrap().into()
}

async fn add_study(app: &Router, minutes: i64) -> Value {
    let (status, log) = call(app, "POST", "/stem/logs", json!({ "topics": [algebra(app).await], "minutes": minutes })).await;
    assert_eq!(status, 201, "{log}");
    log
}

#[tokio::test]
async fn the_computer_and_a_paired_phone_have_the_routes() {
    let app = new_app();
    let (computer, phone) = (router(app.clone(), None), phone_router(app));
    add_study(&computer, 30).await;
    assert_eq!(call(&phone, "GET", "/stem/logs", json!({})).await.0, 401, "a phone needs its cookie");

    let code = call(&computer, "POST", "/phone/code", json!({})).await.1["code"].clone();
    let pair = Request::post("/api/phone/session").header("content-type", "application/json");
    let pair = pair.body(Body::from(json!({ "code": code }).to_string())).unwrap();
    let paired = phone.clone().oneshot(pair).await.unwrap();
    let cookie = paired.headers()["set-cookie"].to_str().unwrap().split(';').next().unwrap().to_string();
    let body = json!({ "topics": [algebra(&computer).await], "minutes": 5 }).to_string();
    let with_cookie = |method: &str, body: String| {
        let request = Request::builder().method(method).uri("/api/stem/logs").header("cookie", &cookie);
        request.header("content-type", "application/json").header("idempotency-key", "phone-1").body(Body::from(body)).unwrap()
    };
    for _ in 0..2 {
        assert_eq!(send(&phone, with_cookie("POST", body.clone())).await.0, 201);
    }
    assert_eq!(send(&phone, with_cookie("GET", String::new())).await.1["total"], 2, "the phone and the computer share the data");

    let request = Request::get("/api/stem/logs").header("origin", "https://example.com").body(Body::empty()).unwrap();
    assert_eq!(send(&computer, request).await.0, 403, "other sites cannot read it");
    assert_eq!(call(&computer, "GET", "/stem/nothing", json!({})).await.1["code"], "common.routeNotFound");
}

#[tokio::test]
async fn a_change_of_many_logs_makes_a_backup_first() {
    let folder = folder();
    let mut store = Store::in_memory().unwrap();
    ensure_owner(&mut store, None).unwrap();
    let app = router(App::new(store, folder.join("uploads"), Config::default(), Catalogue::in_memory()), None);
    let backups = || async { get(&app, "/backup/saved").await.as_array().unwrap().len() };
    let mut ids = Vec::new();
    for minutes in 1..=21 {
        ids.push(add_study(&app, minutes).await["_id"].clone());
    }
    let edit = |ids: &[Value]| json!({ "ids": ids, "updates": { "date": "2026-02-20T12:00:00.000Z" } });
    assert_eq!(call(&app, "PATCH", "/stem/logs/bulk", edit(&ids[..20])).await.0, 200);
    let wrong = json!({ "ids": ids, "updates": {} });
    assert_eq!(call(&app, "PATCH", "/stem/logs/bulk", wrong).await.0, 400);
    assert_eq!(backups().await, 0, "a small or a wrong change makes no backup");
    assert_eq!(call(&app, "PATCH", "/stem/logs/bulk", edit(&ids)).await.0, 200);
    assert_eq!(backups().await, 1);

    std::fs::remove_dir_all(folder.join("backups")).unwrap();
    std::fs::write(folder.join("backups"), "").unwrap();
    let (status, error) = call(&app, "DELETE", "/stem/logs/bulk", json!({ "ids": ids })).await;
    assert_eq!((status, &error["code"]), (500, &json!("backup.beforeChange")));
    assert_eq!(get(&app, "/stem/logs").await["total"], 21, "nothing changed");
    std::fs::remove_file(folder.join("backups")).unwrap();
    assert_eq!(call(&app, "DELETE", "/stem/logs/bulk", json!({ "ids": ids })).await.0, 200);
    let name = get(&app, "/backup/saved").await[0]["name"].as_str().unwrap().to_string();
    assert_eq!(call(&app, "POST", &format!("/backup/saved/{name}"), json!({})).await.0, 200);
    assert_eq!(get(&app, "/stem/logs").await["total"], 21, "the backup has the deleted logs");
    let _ = std::fs::remove_dir_all(&folder);
}

#[tokio::test]
async fn languages_and_stem_do_not_mix() {
    let app = router(new_app(), None);
    add(&app, json!({ "type": "audio", "time": 30 })).await;
    let before = [get(&app, "/users/me").await, get(&app, "/users/learner/logs").await];
    let study = add_study(&app, 45).await;
    assert_eq!([get(&app, "/users/me").await, get(&app, "/users/learner/logs").await], before);
    assert_eq!(get(&app, "/stem/logs").await["logs"], json!([study]));
}

#[tokio::test]
async fn a_combined_goal_counts_the_time_of_both_sides() {
    let app = router(new_app(), None);
    let goal = |period: &str, target: Value| json!({ "period": period, "target": target });
    for target in [json!(0), json!(1441), json!(2.5), Value::Null] {
        assert_eq!(call(&app, "POST", "/study/goals", goal("daily", target)).await.1["code"], "goal.studyTarget");
    }
    assert_eq!(call(&app, "POST", "/study/goals", goal("dated", json!(60))).await.1["code"], "goal.invalidTimeframe");
    assert_eq!(call(&app, "POST", "/study/goals", goal("daily", json!(180))).await.0, 201);
    assert_eq!(call(&app, "POST", "/study/goals", goal("daily", json!(60))).await.0, 409);
    assert_eq!(call(&app, "POST", "/study/goals", goal("weekly", json!(10080))).await.0, 201);

    add(&app, json!({ "type": "audio", "time": 30 })).await;
    add(&app, json!({ "type": "audio", "time": 90, "date": "2020-01-01T12:00:00.000Z" })).await;
    add_study(&app, 45).await;
    let goals = get(&app, "/study/goals").await;
    for goal in goals.as_array().unwrap() {
        assert_eq!([&goal["languages"], &goal["stem"], &goal["progress"]], [30, 45, 75], "{goal}");
    }
    let path = format!("/study/goals/{}", goals[0]["_id"].as_str().unwrap());
    let (status, changed) = call(&app, "PATCH", &path, json!({ "target": 200 })).await;
    assert_eq!((status, &changed[0]["target"], &changed[0]["period"]), (200, &json!(200), &json!("daily")));
    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 204);
    assert_eq!(call(&app, "DELETE", &path, json!({})).await.1["code"], "goal.notFound");
    assert_eq!(get(&app, "/study/goals").await.as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn a_year_joins_both_sides() {
    let app = router(new_app(), None);
    let year = chrono::Datelike::year(&chrono::Utc::now()) - 1;
    let at = |year: i32, day: &str| format!("{year}-{day}T12:00:00.000Z");
    let topic = algebra(&app).await;
    let study = async |minutes: i64, date: String| {
        let row = json!({ "where": { "text": "A" }, "topics": [topic], "difficulty": 5, "result": "right" });
        let log = json!({ "topics": [topic], "minutes": minutes, "date": date, "exercises": [row] });
        assert_eq!(call(&app, "POST", "/stem/logs", log).await.0, 201);
    };
    let listen = async |minutes: i64, date: String| add(&app, json!({ "type": "audio", "time": minutes, "date": date })).await;
    study(20, at(year - 1, "12-31")).await;
    listen(10, at(year - 1, "12-31")).await;
    study(60, at(year, "01-01")).await;
    listen(30, at(year, "01-01")).await;
    listen(45, at(year, "01-02")).await;
    study(15, at(year, "01-02")).await;
    study(80, at(year, "01-03")).await;
    listen(95, at(year, "06-05")).await;

    let found = get(&app, &format!("/study/wrapped?year={year}")).await;
    let expected = json!({
        "minutes": { "languages": 170, "stem": 155 }, "previousMinutes": 30, "daysActive": 4, "daysWithBoth": 2, "monthsActive": 2,
        "longestStreak": 2, "mostActiveDay": { "date": format!("{year}-06-05"), "minutes": 95 },
        "availableYears": [year + 1, year, year - 1],
    });
    for (field, value) in expected.as_object().unwrap() {
        assert_eq!(&found[field], value, "{field}");
    }
    assert_eq!((&found["monthly"][0], &found["monthly"][5]), (&json!({ "languages": 75, "stem": 155 }), &json!({ "languages": 95, "stem": 0 })));
    // Three right first tries with difficulty 5.
    assert_eq!(found["xp"]["stem"], 30);
    let levels = get(&app, "/levels").await;
    assert_eq!(found["level"]["end"], levels["total"]["level"]);
    assert!(found["level"]["start"].as_i64() < found["level"]["end"].as_i64());

    // The recap of one month.
    assert_eq!((&found["month"], &found["daily"]), (&Value::Null, &json!([])));
    let january = get(&app, &format!("/study/wrapped?year={year}&month=1")).await;
    let expected = json!({
        "month": 1, "daysInPeriod": 31, "minutes": { "languages": 75, "stem": 155 }, "previousMinutes": 30,
        "daysActive": 3, "daysWithBoth": 2, "longestStreak": 2,
        "mostActiveDay": { "date": format!("{year}-01-01"), "minutes": 90 },
    });
    for (field, value) in expected.as_object().unwrap() {
        assert_eq!(&january[field], value, "{field}");
    }
    assert_eq!((january["daily"].as_array().unwrap().len(), &january["daily"][1]), (31, &json!({ "languages": 45, "stem": 15 })));
    let languages = get(&app, &format!("/users/learner/wrapped?year={year}&month=1")).await;
    assert_eq!((&languages["totals"]["time"], &languages["previous"]["time"]), (&json!(75), &json!(10)));
    assert_eq!((&languages["daily"][1], &languages["daily"][2]), (&json!({ "audio": 45 }), &json!({})));
    assert_eq!(get(&app, &format!("/study/wrapped?year={year}&month=2")).await["previousMinutes"], 230);
    assert_eq!(call(&app, "GET", &format!("/study/wrapped?year={year}&month=13"), json!({})).await.0, 400);

    let empty = get(&app, "/study/wrapped").await;
    assert_eq!((&empty["year"], &empty["daysActive"], &empty["mostActiveDay"]), (&json!(year + 1), &json!(0), &Value::Null));
    for wrong in ["1999", "x"] {
        assert_eq!(call(&app, "GET", &format!("/study/wrapped?year={wrong}"), json!({})).await.0, 400);
    }
}

#[tokio::test]
async fn a_digest_counts_both_sides() {
    let state = new_app();
    let app = router(state.clone(), None);
    let date = |text: &str| text.parse::<chrono::DateTime<chrono::Utc>>().unwrap();
    let topic = algebra(&app).await;
    let study = async |minutes: i64, day: &str| {
        let row = json!({ "where": { "text": "A" }, "topics": [topic], "difficulty": 5, "result": "right" });
        let log = json!({ "topics": [topic], "minutes": minutes, "date": format!("{day}T12:00:00.000Z"), "exercises": [row] });
        assert_eq!(call(&app, "POST", "/stem/logs", log).await.0, 201);
    };
    call(&app, "PUT", "/insights/digest", json!({ "weekly": true })).await;
    let latest = async || get(&app, "/notifications/list?page=1&limit=1").await["items"][0].clone();
    let send = |day: &str| state.send_digests(date(&format!("{day}T10:00:00Z"))).unwrap();

    study(90, "2026-12-02").await;
    assert_eq!(send("2026-12-07"), 1, "a week with only STEM sends a digest");
    let first = latest().await;
    assert_eq!((&first["label"], &first["labelKey"]), (&json!("Your week: 1.5 h of STEM study and 10 XP"), &json!("insights.weeklyStemTitle")));
    assert_eq!(first["link"], "/user/learner/stats?tab=insights&side=stem");

    study(60, "2026-12-08").await;
    add(&app, json!({ "type": "audio", "time": 120, "date": "2026-12-09T12:00:00.000Z" })).await;
    assert_eq!(send("2026-12-14"), 1);
    let both = latest().await;
    assert_eq!(both["label"], "Your week: 3 h of study, 2 h languages and 1 h STEM");
    assert_eq!((&both["labelKey"], &both["meta"]["stem"]), (&json!("insights.weeklyBothTitle"), &json!("1")));
    assert_eq!(both["link"], "/user/learner/stats?tab=insights");
    assert_eq!((&both["bodyKey"], &both["meta"]["change"]), (&json!("insights.trendUp"), &json!("100")));
    // The week before had study, and this one has none.
    assert_eq!((send("2026-12-21"), send("2026-12-28")), (1, 0));
}

#[tokio::test]
async fn a_backup_holds_both_databases() {
    let folder = folder();
    let uploads = folder.join("uploads");
    let (mut store, stem) = (Store::in_memory().unwrap(), Stem::in_memory());
    ensure_owner(&mut store, None).unwrap();
    let app = router(App::new(store, uploads.clone(), Config::default(), Catalogue::in_memory()).with_stem(stem.clone()), None);
    let old = add_study(&app, 10).await;
    let saved = backup::create(&Store::in_memory().unwrap(), &stem, &uploads).unwrap();
    let newer = add_study(&app, 20).await;

    let mut store = Store::in_memory().unwrap();
    backup::restore(&mut store, &stem, &saved, &folder, &uploads).unwrap();
    assert_eq!(get(&app, "/stem/logs").await["logs"], json!([old]));
    let before = Connection::open(folder.join(backup::STEM_BEFORE_RESTORE)).unwrap();
    let kept: i64 = before.query_row("SELECT count(*) FROM logs WHERE id = ?1", [newer["_id"].as_str()], |row| row.get(0)).unwrap();
    assert_eq!(kept, 1, "the data of before stays in a copy");
}

/// Makes a backup, and changes its file before the restore.
async fn restore_changed(sql: &str) -> (Router, Result<(), &'static str>) {
    let folder = folder();
    let stem = Stem::in_memory();
    let app = router(new_app().with_stem(stem.clone()), None);
    let mut store = Store::in_memory().unwrap();
    let file = folder.join("backup.db");
    std::fs::write(&file, backup::create(&store, &stem, &folder).unwrap()).unwrap();
    Connection::open(&file).unwrap().execute_batch(sql).unwrap();
    add_study(&app, 25).await;
    let bytes = std::fs::read(&file).unwrap();
    let result = backup::restore(&mut store, &stem, &bytes, &folder, &folder.join("uploads"));
    (app, result.map_err(|error| error.code))
}

#[tokio::test]
async fn a_backup_from_before_stem_keeps_the_stem_data() {
    let (app, result) = restore_changed("DROP TABLE backup_databases").await;
    assert_eq!(result, Ok(()));
    assert_eq!(get(&app, "/stem/logs").await["total"], 1);
}

#[tokio::test]
async fn a_bad_stem_copy_changes_nothing() {
    let (app, result) = restore_changed("UPDATE backup_databases SET bytes = x'00'").await;
    assert_eq!(result, Err("backup.invalidFile"));
    assert_eq!(get(&app, "/stem/logs").await["total"], 1);
}

/// All rows of a database, as text.
fn dump(path: &PathBuf) -> Vec<String> {
    let db = Connection::open(path).unwrap();
    let mut rows = vec![format!("{}", db.query_row("PRAGMA user_version", [], |row| row.get::<_, i64>(0)).unwrap())];
    let mut tables = db.prepare("SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name").unwrap();
    let tables: Vec<(String, String)> =
        tables.query_map([], |row| Ok((row.get(0)?, row.get(1)?))).unwrap().map(|row| row.unwrap()).collect();
    for (name, sql) in tables {
        rows.push(sql);
        let mut query = db.prepare(&format!("SELECT * FROM {name} ORDER BY 1, 2")).unwrap();
        let columns = query.column_count();
        let found = query.query_map([], |row| {
            let values = (0..columns).map(|index| row.get_ref(index).map(|value| format!("{value:?}")));
            Ok(format!("{name}: {:?}", values.collect::<rusqlite::Result<Vec<_>>>()?))
        });
        rows.extend(found.unwrap().map(|row| row.unwrap()));
    }
    rows
}

/// The only test here that reads `DATA_PATH`, because the environment belongs to the whole program.
#[tokio::test]
async fn an_install_without_stem_starts_and_its_language_data_stays() {
    let folder = folder();
    std::env::set_var("DATA_PATH", &folder);
    std::env::set_var("MEDIA_CACHE_ENABLED", "false");
    let options = || Options { port: 0, any_free_port: true, ..Options::from_env() };
    // The language data of a computer that never had STEM.
    let database = folder.join("nihongotracker.db");
    let mut store = Store::open(&database).unwrap();
    ensure_owner(&mut store, None).unwrap();
    // Without a choice of the owner, the start takes the time zone of the computer.
    let change = nihongotracker::user::change(&store, |user| user["settings"]["timezoneChosen"] = json!(true));
    store.apply(vec![change]).unwrap();
    let app = common::server(store);
    add(&app, json!({ "type": "audio", "time": 30, "language": "zh" })).await;
    drop(app);
    let before = dump(&database);
    assert!(!folder.join("stem.db").exists());

    let running = start(options()).await.unwrap();
    let address = format!("{}/api/stem", running.url());
    let client = reqwest::Client::new();
    let topics: Value = client.get(format!("{address}/topics")).send().await.unwrap().json().await.unwrap();
    assert_eq!(topics.as_array().unwrap().len(), 447);
    let log = json!({ "topics": [topics[0]["_id"]], "minutes": 15 });
    assert_eq!(client.post(format!("{address}/logs")).json(&log).send().await.unwrap().status().as_u16(), 201);
    drop(client);
    running.stop().await;
    assert_eq!(dump(&database), before, "STEM changes nothing in the language database");
    let copy = folder.join("copy.db");
    std::fs::copy(folder.join("stem.db"), &copy).unwrap();
    assert!(dump(&copy).iter().any(|row| row.starts_with("logs:")), "after a stop, the file alone is complete");

    let running = start(options()).await.unwrap();
    let logs: Value = reqwest::get(format!("{}/api/stem/logs", running.url())).await.unwrap().json().await.unwrap();
    assert_eq!(logs["total"], 1);
    running.stop().await;
}

#[tokio::test]
async fn a_review_day_follows_the_settings_of_the_user() {
    let app = new_app();
    let api = router(app.clone(), None);
    let mut days = Vec::new();
    // These two places never have the same date.
    for zone in ["Pacific/Kiritimati", "Pacific/Pago_Pago"] {
        let change = nihongotracker::user::change(&app.store(), |user| user["settings"]["timezone"] = json!(zone));
        app.store().apply(vec![change]).unwrap();
        days.push(get(&api, "/stem/reviews").await["today"].as_str().unwrap().to_string());
    }
    assert!(days[0] > days[1], "{days:?}");
}

#[tokio::test]
async fn the_main_level_counts_languages_and_stem() {
    let app = router(new_app(), None);
    let empty = get(&app, "/levels").await;
    assert_eq!((&empty["total"]["xp"], &empty["languages"]["byLanguage"]["ja"]["reading"]["nextLevelXp"]), (&json!(0.0), &json!(104)));
    add(&app, json!({ "type": "audio", "time": 60 })).await;
    add(&app, json!({ "type": "audio", "time": 60, "language": "zh" })).await;
    let topic = algebra(&app).await;
    let rows: Vec<Value> = (0..20).map(|_| json!({ "topics": [topic], "difficulty": 5, "result": "right" })).collect();
    let (status, log) = call(&app, "POST", "/stem/logs", json!({ "exercises": rows })).await;
    assert_eq!((status, &log["xp"]), (201, &json!(200)));

    let levels = get(&app, "/levels").await;
    assert_eq!(levels["total"], json!({ "xp": 470.0, "level": 2, "levelXp": 353, "nextLevelXp": 717 }));
    assert_eq!((&levels["languages"]["xp"], &levels["languages"]["byLanguage"]["zh"]["xp"]), (&json!(270.0), &json!(135.0)));
    let each = &levels["languages"]["byLanguage"];
    assert_eq!((&each["zh"]["listening"]["xp"], &each["zh"]["reading"]["xp"]), (&json!(135.0), &json!(0.0)));
    assert_eq!((&levels["languages"]["listening"]["xp"], &levels["languages"]["reading"]["xp"]), (&json!(270.0), &json!(0.0)));
    assert_eq!((&levels["stem"]["level"], &levels["stem"]["topics"][&topic]["ownXp"]), (&json!(1), &json!(200.0)));

    let stats = get(&app, "/users/me").await["stats"].clone();
    assert_eq!((&stats["userXp"], &stats["userLevel"]), (&json!(470), &json!(2)));
    let saved = add(&app, json!({ "type": "audio", "time": 120 })).await;
    assert_eq!(saved["celebration"]["xp"]["current"], 740, "the animation of a language log shows the same total");
    assert_eq!(saved["celebration"]["levelUp"], json!({ "from": 2, "to": 3 }));
}

#[tokio::test]
async fn the_days_and_streaks_join_languages_and_stem() {
    let app = router(new_app(), None);
    let ago = |days: i64| (chrono::Utc::now() - chrono::Duration::days(days)).to_rfc3339();
    let topic = algebra(&app).await;
    for days in [0, 1, 2, 5] {
        add(&app, json!({ "type": "audio", "time": 30, "date": ago(days) })).await;
    }
    add(&app, json!({ "type": "reading", "time": 10, "chars": 900, "pages": 6, "episodes": 2, "language": "zh", "date": ago(1) })).await;
    for days in [0, 1, 3] {
        let log = json!({ "topics": [topic], "minutes": 45, "pageCount": 4, "units": 2, "date": ago(days) });
        assert_eq!(call(&app, "POST", "/stem/logs", log).await.0, 201);
    }

    let study = get(&app, "/study").await;
    let days = study["days"].as_array().unwrap();
    assert_eq!(days.len(), 5, "days without study are not in the list");
    let yesterday = &days[3];
    assert_eq!((&yesterday["languages"]["minutes"], &yesterday["languages"]["chars"]), (&json!(40), &json!(900)));
    assert_eq!((&yesterday["languages"]["pages"], &yesterday["byLanguage"]["zh"]["episodes"]), (&json!(6), &json!(2)));
    assert_eq!(yesterday["byLanguage"]["zh"]["minutes"], 10);
    assert_eq!((&yesterday["byLanguage"]["ja"]["minutes"], &days[4]["byLanguage"].get("zh")), (&json!(30), &None));
    assert_eq!((&study["totals"]["byLanguage"]["ja"]["minutes"], &study["totals"]["byLanguage"]["zh"]["minutes"]), (&json!(120), &json!(10)));
    assert_eq!(yesterday["stem"], json!({
        "minutes": 45, "reviewMinutes": 0, "reviews": 0, "reviewsRight": 0,
        "exercises": 0, "right": 0, "pages": 4, "videos": 0, "lectures": 2,
    }));
    assert_eq!((&days[1].get("languages"), &days[4]["day"]), (&None, &study["today"]));
    assert_eq!((&study["totals"]["languages"]["minutes"], &study["totals"]["stem"]["minutes"]), (&json!(130), &json!(135)));

    let streaks = &study["streaks"];
    let of = |streak: &Value| (streak["current"].as_i64().unwrap(), streak["longest"].as_i64().unwrap());
    assert_eq!((of(&streaks["languages"]), of(&streaks["stem"]), of(&streaks["both"])), ((3, 3), (2, 2), (2, 2)));
    assert_eq!((of(&streaks["byLanguage"]["ja"]), of(&streaks["byLanguage"]["zh"])), ((3, 3), (1, 1)));
    let both = &streaks["bothByLanguage"];
    assert_eq!((of(&both["ja"]), of(&both["zh"])), ((2, 2), (1, 1)));
    let math = get(&app, "/stem/topics").await[0]["_id"].as_str().unwrap().to_string();
    assert_eq!(of(&streaks["bySubject"][&math]), (2, 2));
}

#[tokio::test]
async fn a_study_log_comes_back_from_a_backup() {
    let folder = folder();
    let mut store = Store::in_memory().unwrap();
    ensure_owner(&mut store, None).unwrap();
    let state = App::new(store, folder.join("uploads"), Config::default(), Catalogue::in_memory());
    let app = router(state.clone(), None);
    let log = add_study(&app, 30).await;
    state.weekly_backup("2026-01-01".parse().unwrap()).unwrap().unwrap();
    let items = "/backup/saved/weekly-2026-01-01.ntbackup/items";
    assert_eq!(call(&app, "DELETE", &format!("/stem/logs/{}", log["_id"].as_str().unwrap()), json!({})).await.0, 204);
    let found = get(&app, items).await["stem"][0].clone();
    assert_eq!((&found["_id"], &found["backup"]["minutes"], &found["now"]), (&log["_id"], &json!(30), &Value::Null));
    let wanted = json!({ "stem": [log["_id"]] });
    assert_eq!(call(&app, "POST", items, wanted.clone()).await.0, 200);
    assert_eq!(get(&app, "/stem/logs").await["logs"], json!([log]));
    assert_eq!(call(&app, "POST", items, wanted).await.0, 404);
    let _ = std::fs::remove_dir_all(&folder);
}

/// An image with noise, so its file is large.
fn photo(side: u32) -> Vec<u8> {
    let noise = image::RgbImage::from_fn(side, side, |x, y| image::Rgb([(x * y) as u8, (x * 7 + y * 13) as u8, (x ^ (y * 31)) as u8]));
    let mut bytes = std::io::Cursor::new(Vec::new());
    noise.write_to(&mut bytes, image::ImageFormat::Png).unwrap();
    bytes.into_inner()
}

async fn upload(app: &Router, exercise: &str, bytes: Vec<u8>) -> (u16, Value) {
    let request = Request::post(format!("/api/stem/exercises/{exercise}/photos?kind=problem"));
    send(app, request.header("content-type", "image/png").body(Body::from(bytes)).unwrap()).await
}

/// A server with files, and one wrong exercise in one log.
async fn with_exercise(folder: &std::path::Path) -> (App, Router, Value) {
    let mut store = Store::in_memory().unwrap();
    ensure_owner(&mut store, None).unwrap();
    let state = App::new(store, folder.join("uploads"), Config::default(), Catalogue::in_memory());
    let app = router(state.clone(), None);
    let row = json!({ "where": { "text": "Page 3" }, "topics": [algebra(&app).await], "difficulty": 1, "result": "wrong" });
    let (status, log) = call(&app, "POST", "/stem/logs", json!({ "exercises": [row] })).await;
    assert_eq!(status, 201, "{log}");
    (state, app, log)
}

#[tokio::test]
async fn an_exercise_keeps_a_photo() {
    let folder = folder();
    let (_, app, log) = with_exercise(&folder).await;
    let exercise = log["exercises"][0]["exerciseId"].as_str().unwrap();
    let bytes = photo(1200);
    assert!(bytes.len() > 2 * 1024 * 1024, "larger than the other requests can be");
    let (status, answer) = upload(&app, exercise, bytes.clone()).await;
    assert_eq!(status, 201, "{answer}");
    let url = answer["photos"][0]["url"].as_str().unwrap();
    let file = app.clone().oneshot(Request::get(url).body(Body::empty()).unwrap()).await.unwrap();
    assert_eq!((file.status().as_u16(), &file.headers()["content-type"]), (200, &"image/png".parse().unwrap()));
    assert!(axum::body::to_bytes(file.into_body(), usize::MAX).await.unwrap() == bytes);

    let (status, answer) = upload(&app, exercise, b"<svg onload='alert(1)'/>".to_vec()).await;
    assert_eq!((status, &answer["code"]), (400, &json!("upload.invalidPhotoType")), "the content decides the type");
    let files = std::fs::read_dir(folder.join("uploads/exercises")).unwrap().count();
    assert_eq!(files, 1);
    let _ = std::fs::remove_dir_all(&folder);
}

#[tokio::test]
async fn keeps_the_files_of_quizzes_until_no_deck_needs_them() {
    let folder = folder();
    let (state, app, _) = with_exercise(&folder).await;
    let cards = json!([{ "question": "[sound:a.mp3]", "answers": ["a"] }]);
    let deck = json!({ "channel": "ja", "name": "n5", "title": "N5", "cards": cards });
    let (_, deck) = call(&app, "POST", "/quiz/decks", deck).await;
    let path = format!("/quiz/decks/{}", deck["_id"].as_str().unwrap());
    let request = Request::put(format!("/api{path}/files/a.mp3")).body(Body::from("sound")).unwrap();
    assert_eq!(send(&app, request).await.0, 204);
    let files = || std::fs::read_dir(folder.join("uploads/quiz-audio")).unwrap().count();
    let forget = |day: &str| state.forget_unused_pictures(day.parse().unwrap()).unwrap();
    let backup = state.weekly_backup("2026-01-01".parse().unwrap()).unwrap().unwrap();
    assert!(!std::fs::read(backup).unwrap().windows(11).any(|part| part == b"quiz-audio/"), "a backup has no audio");
    forget("2026-01-01");
    forget("2026-03-01");
    assert_eq!(files(), 1);
    call(&app, "DELETE", &path, json!({})).await;
    forget("2026-03-02");
    assert_eq!(files(), 1);
    forget("2026-04-02");
    assert_eq!(files(), 0);
    let _ = std::fs::remove_dir_all(&folder);
}

#[tokio::test]
async fn a_photo_comes_back_from_a_backup() {
    let folder = folder();
    let (state, app, log) = with_exercise(&folder).await;
    let exercise = log["exercises"][0]["exerciseId"].as_str().unwrap();
    let photos = upload(&app, exercise, photo(8)).await.1["photos"].clone();
    let file = folder.join("uploads/exercises").join(photos[0]["url"].as_str().unwrap().rsplit('/').next().unwrap());
    let bytes = std::fs::read(&file).unwrap();
    state.weekly_backup("2026-01-01".parse().unwrap()).unwrap().unwrap();
    let saved = "/backup/saved/weekly-2026-01-01.ntbackup";
    let shown = || async { get(&app, &format!("/stem/exercises/{exercise}")).await["photos"].clone() };

    // The exercise is gone, and its photo was unused for so long that the file is gone too.
    let day = |text: &str| text.parse::<chrono::NaiveDate>().unwrap();
    call(&app, "DELETE", &format!("/stem/exercises/{exercise}"), json!({})).await;
    state.forget_unused_pictures(day("2026-02-01")).unwrap();
    state.forget_unused_pictures(day("2026-03-03")).unwrap();
    assert!(file.exists(), "30 days did not pass");
    state.forget_unused_pictures(day("2026-03-04")).unwrap();
    assert!(!file.exists());
    let (status, answer) = call(&app, "POST", &format!("{saved}/items"), json!({ "stem": [log["_id"]] })).await;
    assert_eq!(status, 200, "{answer}");
    assert_eq!((shown().await, std::fs::read(&file).unwrap()), (photos.clone(), bytes.clone()));

    // A photo that an exercise has again starts a new time.
    state.forget_unused_pictures(day("2026-06-01")).unwrap();
    assert!(file.exists());
    call(&app, "DELETE", &format!("/stem/photos/{}", photos[0]["_id"].as_str().unwrap()), json!({})).await;
    state.forget_unused_pictures(day("2026-06-02")).unwrap();
    assert!(file.exists());

    // A restore of the whole backup.
    std::fs::remove_file(&file).unwrap();
    assert_eq!(shown().await, json!([]));
    assert_eq!(call(&app, "POST", saved, json!({})).await.0, 200);
    assert_eq!((shown().await, std::fs::read(&file).unwrap()), (photos, bytes));
    let _ = std::fs::remove_dir_all(&folder);
}

#[tokio::test]
async fn the_answers_of_the_quizzes_reach_the_skills() {
    let app = router(new_app(), None);
    let topics = get(&app, "/stem/topics").await;
    let topic = |name: &str| topics.as_array().unwrap().iter().find(|topic| topic["name"] == name).unwrap()["_id"].clone();
    let (math, vieta, fractions) = (topic("Math"), topic("Sums and products of roots (Vieta)"), topic("Fractions, decimals, and ratios"));

    // The quiz inside takes the skill of the one that holds it.
    let deck = |name: &str, more: Value| {
        let mut deck = json!({ "channel": math, "name": name, "title": name, "instructions": "", "cards": [{ "question": "1", "answers": ["1"] }] });
        deck.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        deck
    };
    let outer = call(&app, "POST", "/quiz/decks", deck("roots", json!({ "skill": vieta }))).await.1;
    let inner = call(&app, "POST", "/quiz/decks", deck("sums", json!({ "parent": outer["_id"] }))).await.1;
    assert_eq!(call(&app, "POST", "/quiz/decks", deck("bad", json!({ "skill": "x" }))).await.0, 400);

    let skills = get(&app, "/quiz/skills").await;
    assert_eq!(skills[inner["_id"].as_str().unwrap()], vieta);
    let of_app = skills.as_object().unwrap().iter().find(|(_, skill)| **skill == fractions).unwrap().0.clone();

    let answer = |deck: &Value, right: bool| json!({ "deckId": deck, "question": "1", "answer": "1", "note": "", "typed": "", "right": right, "tries": 1, "seconds": 2 });
    let now = chrono::Utc::now().to_rfc3339();
    let report = json!({
        "channel": math, "title": "Mix", "startedAt": now, "endedAt": now,
        "answers": [answer(&inner["_id"], true), answer(&inner["_id"], false), answer(&json!(of_app), true)],
    });
    assert_eq!(call(&app, "POST", "/quiz/reports", report).await.0, 201);
    let numbers = |skills: &Value, id: &Value| {
        let skill = skills.as_array().unwrap().iter().find(|skill| skill["_id"] == *id).unwrap().clone();
        (skill["state"].as_str().unwrap().to_string(), skill["quizAnswers"].as_u64().unwrap(), skill["quizRight"].as_u64().unwrap())
    };
    let skills = get(&app, "/stem/skills").await;
    assert_eq!(numbers(&skills, &vieta), ("learning".into(), 2, 1));
    assert_eq!(numbers(&skills, &fractions), ("learning".into(), 1, 1));

    // The old answers follow the quiz to its new skill.
    let path = format!("/quiz/decks/{}", outer["_id"].as_str().unwrap());
    assert_eq!(call(&app, "PATCH", &path, json!({ "skill": null })).await.0, 200);
    assert_eq!(numbers(&get(&app, "/stem/skills").await, &vieta), ("not-started".into(), 0, 0));
}

#[tokio::test]
async fn the_time_of_the_quizzes_has_their_topics() {
    let app = router(new_app(), None);
    let topics = get(&app, "/stem/topics").await;
    let topic = |name: &str| topics.as_array().unwrap().iter().find(|topic| topic["name"] == name).unwrap()["_id"].clone();
    let (math, physics, vieta, optics) = (topic("Math"), topic("Physics"), topic("Sums and products of roots (Vieta)"), topic("Optics"));
    let fractions = topic("Fractions, decimals, and ratios");
    let of_app = get(&app, "/quiz/skills").await;
    let of_app = of_app.as_object().unwrap().iter().find(|(_, skill)| **skill == fractions).unwrap().0.clone();
    let fields: Value = serde_json::from_str(include_str!("../src/data/quiz-fields.json")).unwrap();
    let light = &fields["Physics"]["Optics"][0];
    let deck = json!({ "channel": math, "name": "sums", "title": "Sums", "instructions": "", "skill": vieta, "cards": [{ "question": "1", "answers": ["1"] }] });
    let own = call(&app, "POST", "/quiz/decks", deck).await.1["_id"].clone();

    let gone = json!("aaaaaaaaaaaaaaaaaaaaaaaa");
    let finish = async |channel: &Value, quizzes: &[&Value], more: Value| {
        let answer = |quiz: &&Value| json!({ "deckId": quiz, "question": "1", "answer": "1", "note": "", "typed": "", "right": true, "tries": 1, "seconds": 20 });
        let answers: Vec<Value> = quizzes.iter().map(answer).collect();
        let mut body = json!({ "channel": channel, "title": "Mix", "startedAt": "2026-12-26T10:00:00Z", "endedAt": "2026-12-26T10:05:00Z", "answers": answers });
        body.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        assert_eq!(call(&app, "POST", "/quiz/reports", body).await.0, 201);
    };
    // A deleted quiz has only the subject, which the other topics name already.
    finish(&math, &[&own, &gone], json!({})).await;
    // The time of the questions without an answer counts, so their topics do too.
    let blank = json!({ "deckId": of_app, "question": "1", "answer": "1", "note": "", "typed": "", "right": false, "tries": 0, "seconds": 5, "place": 2, "points": 5, "flagged": false });
    finish(&math, &[&own], json!({ "kind": "mock", "minutes": 60, "blanks": [blank] })).await;
    finish(&physics, &[light, light], json!({})).await;
    finish(&json!("ja"), &[&gone, &gone], json!({})).await;

    let waiting = get(&app, "/quiz/time").await;
    let of = |channel: &Value| waiting.as_array().unwrap().iter().find(|time| time["channel"] == *channel).unwrap()["topics"].clone();
    assert_eq!(of(&math), json!([vieta, fractions]));
    assert_eq!(of(&physics), json!([optics]));
    assert_eq!(of(&json!("ja")), Value::Null);

    // Without its quiz, the time keeps the subject.
    assert_eq!(call(&app, "DELETE", &format!("/quiz/decks/{}", own.as_str().unwrap()), json!({})).await.0, 204);
    assert_eq!(get(&app, "/quiz/time").await.as_array().unwrap().iter().find(|time| time["channel"] == math).unwrap()["topics"], json!([fractions]));
}

#[tokio::test]
async fn stem_study_in_a_language_counts_for_the_language() {
    let app = router(new_app(), None);
    let user = get(&app, "/users/me").await["username"].as_str().unwrap().to_string();
    let topics = [algebra(&app).await];
    let book = json!({ "kind": "textbook", "title": "高等数学", "level": 3, "language": "zh-CN", "topics": topics });
    let (_, book) = call(&app, "POST", "/stem/resources", book).await;
    assert_eq!(book["language"], "zh");
    let day = |days: i64| (chrono::Utc::now() - chrono::Duration::days(days)).to_rfc3339();
    add(&app, json!({ "type": "video", "time": 60, "language": "zh", "date": day(1), "description": "a" })).await;
    let log = json!({ "resourceId": book["_id"], "minutes": 40, "date": day(0) });
    assert_eq!(call(&app, "POST", "/stem/logs", log).await.0, 201);
    // Study without a language stays only in STEM.
    add_study(&app, 20).await;

    let study = get(&app, "/study").await;
    let today = study["days"].as_array().unwrap().last().unwrap();
    assert_eq!((&today["stem"]["minutes"], &today["shared"]), (&json!(60), &json!({ "zh": 40 })));
    assert_eq!((&today["languages"]["minutes"], &today["byLanguage"]["zh"]["xp"]), (&json!(0), &json!(90)), "the time is only in STEM");
    assert_eq!((&study["totals"]["languages"], &study["totals"]["shared"]), (&json!({ "minutes": 60, "xp": 225 }), &json!({ "zh": 40 })));
    assert_eq!((&study["totals"]["byLanguage"]["zh"]["xp"], &study["totals"]["stem"]["minutes"]), (&json!(225), &json!(60)));
    let streaks = &study["streaks"];
    assert_eq!([&streaks["languages"]["current"], &streaks["byLanguage"]["zh"]["current"], &streaks["stem"]["current"]], [2, 2, 1]);

    let levels = get(&app, "/levels").await;
    let xp = |node: &Value| node["xp"].as_f64().unwrap();
    assert_eq!([xp(&levels["total"]), xp(&levels["languages"]), xp(&levels["languages"]["byLanguage"]["zh"])], [225.0, 225.0, 225.0]);
    assert_eq!(xp(&levels["languages"]["listening"]), 135.0, "a textbook is neither reading nor listening");
    let me = get(&app, "/users/me").await;
    assert_eq!((&me["stats"]["userXp"], &me["stats"]["currentStreak"]), (&json!(225), &json!(2)));
    assert_eq!(get(&app, &format!("/users/{user}/years")).await["years"].as_array().unwrap()[0]["minutes"], 60, "the statistics have only logs");

    let goal = |kind: Value, language: Value| json!({ "type": "time", "target": 60, "mediaType": kind, "language": language });
    for goal in [goal(json!(null), json!("zh")), goal(json!(null), json!(null)), goal(json!(null), json!("ja")), goal(json!("video"), json!("zh"))] {
        assert_eq!(call(&app, "POST", "/goals/daily", goal).await.0, 201);
    }
    let goals = get(&app, &format!("/goals/daily/{user}")).await;
    let done = |kind: Value, language: Value| {
        let goal = goals["goals"].as_array().unwrap().iter().find(|goal| goal["mediaType"] == kind && goal["language"] == language).unwrap();
        goals["goalProgress"][goal["_id"].as_str().unwrap()].clone()
    };
    assert_eq!([done(json!(null), json!("zh")), done(json!(null), json!(null))], [40, 40]);
    assert_eq!([done(json!(null), json!("ja")), done(json!("video"), json!("zh"))], [0, 0]);

    let year = chrono::Datelike::year(&chrono::Utc::now());
    let wrapped = get(&app, &format!("/study/wrapped?year={year}")).await;
    assert_eq!((&wrapped["minutes"]["stem"], &wrapped["daysWithBoth"]), (&json!(60), &json!(1)));
    assert_eq!(wrapped["level"]["end"], me["stats"]["userLevel"]);
    let achievements = get(&app, "/achievements").await;
    let streak = achievements.as_array().unwrap().iter().find(|achievement| achievement["key"] == "streak_3").unwrap();
    assert_eq!(streak["progress"], 2.0);

    // Without the language, the study is only STEM again.
    let path = format!("/stem/resources/{}", book["_id"].as_str().unwrap());
    assert_eq!(call(&app, "PATCH", &path, json!({ "language": null })).await.0, 200);
    assert_eq!(get(&app, "/levels").await["total"]["xp"], 135.0);
    assert_eq!(call(&app, "PATCH", &path, json!({ "language": "Chinese" })).await.0, 400);
}
