//! Texthooker sessions and their analysis, the live rooms, and the devices outside of this computer.

use std::time::Duration;

use axum::body::Body;
use axum::http::Request;
use axum::Router;
use crate::common::{add, app_with, call, get, new_server, send, server};
use nihongotracker::api::{phone_router, router, App};
use nihongotracker::attention::analyze;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::{new_id, parse_date};
use nihongotracker::sources::Config;
use nihongotracker::store::{Change, Kind, Store};
use serde_json::{json, Value};
use tower::ServiceExt;

#[test]
fn the_analysis_is_the_same() {
    let cases: Vec<Value> = serde_json::from_str(include_str!("fixtures/attention.json")).unwrap();
    assert!(cases.len() >= 300);
    for (index, case) in cases.iter().enumerate() {
        let date = parse_date(case["loggedAt"].as_str().unwrap()).unwrap();
        let lines = case["lines"].as_array().unwrap().iter();
        let result = analyze(lines, case["sessionSeconds"].as_f64().unwrap(), date, &case["settings"]);
        assert_eq!(result, case["result"], "case {index}");
    }
}

fn line(id: &str, second: i64) -> Value {
    let date = format!("2026-12-17T10:00:{second:02}.000Z");
    json!({ "id": id, "text": "猫がいる", "charsCount": 4, "createdAt": date, "elapsedSeconds": second })
}

fn line_ids(session: &Value) -> Vec<&str> {
    session["lines"].as_array().unwrap().iter().map(|line| line["id"].as_str().unwrap()).collect()
}

#[tokio::test]
async fn keeps_the_lines_and_the_history_of_a_session() {
    let app = new_server();
    let (status, error) = call(&app, "POST", "/texthooker/blank", json!({ "name": " " })).await;
    assert_eq!((status, &error["code"]), (400, &json!("textSession.nameRequired")));
    let (status, session) = call(&app, "POST", "/texthooker/blank", json!({ "name": " My book " })).await;
    assert_eq!((status, &session["name"], &session["lines"]), (201, &json!("My book"), &json!([])));
    let path = format!("/texthooker/{}", session["blankId"].as_str().unwrap());
    assert!(session.get("mediaId").is_none());

    let lines = format!("{path}/lines");
    call(&app, "POST", &lines, json!({ "lines": [line("a", 1), line("b", 11), { "id": " " }, {}] })).await;
    let (_, session) = call(&app, "POST", &lines, json!({ "lines": [line("b", 11), line("c", 21), line("c", 21)] })).await;
    assert_eq!(line_ids(&session), ["a", "b", "c"], "a line that arrives twice is saved once");
    let (_, session) = call(&app, "DELETE", &lines, json!({ "lineIds": ["b"] })).await;
    assert_eq!(line_ids(&session), ["a", "c"]);
    assert_eq!(call(&app, "DELETE", &lines, json!({ "lineIds": [] })).await.0, 400);

    let timer = format!("{path}/timer");
    assert_eq!(call(&app, "PATCH", &timer, json!({ "timerSeconds": 30 })).await, (200, json!({ "timerSeconds": 30 })));
    assert_eq!(call(&app, "PATCH", &timer, json!({ "timerSeconds": -1 })).await.0, 400);

    let entry = json!({
        "isShared": false, "connectedUsersCount": 0, "charactersLogged": 8, "readingSpeed": 959.6,
        "sessionSeconds": 30, "linesLogged": 2, "lineIds": ["a"], "loggedAt": "2026-12-17T10:00:30.000Z",
    });
    let (status, session) = call(&app, "POST", &format!("{path}/history"), entry).await;
    let saved = &session["sessionHistory"][0];
    assert_eq!((status, &saved["readingSpeed"]), (200, &json!(960)));
    assert_eq!(saved["intelligence"]["charactersPerMinute"], json!([4]), "only the selected line counts");
    assert_eq!(call(&app, "POST", &format!("{path}/history"), json!({ "isShared": true })).await.0, 400);

    let (_, session) = call(&app, "DELETE", &format!("{path}/lines/all"), json!({})).await;
    assert_eq!((line_ids(&session).len(), session["sessionHistory"].as_array().unwrap().len()), (0, 1));
    let recent = get(&app, "/texthooker/recent").await;
    assert_eq!(recent["stats"], json!({ "totalSessions": 1, "totalLines": 2, "totalChars": 8, "totalTimerSeconds": 30 }));
    assert!(recent["sessions"][0]["sessionHistory"][0].get("intelligence").is_none());

    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 200);
    assert_eq!(call(&app, "GET", &path, json!({})).await.0, 404);
    assert_eq!(call(&app, "POST", &lines, json!({ "lines": [line("a", 1)] })).await.0, 404);
}

#[tokio::test]
async fn keeps_the_title_of_a_session_without_a_log() {
    let file = std::env::temp_dir().join(format!("nihongotracker-{}", new_id())).join("data.db");
    std::fs::create_dir_all(file.parent().unwrap()).unwrap();
    let app = server(Store::open(&file).unwrap());
    let title = json!({ "contentTitleNative": "素晴らしき日々" });
    let log = add(&app, json!({ "type": "vn", "time": 10, "mediaId": "v3144", "mediaData": title })).await;
    let session = get(&app, "/texthooker/v3144").await;
    assert_eq!((&session["mediaId"]["title"], &session["mediaId"]["type"]), (&title, &json!("vn")));
    call(&app, "POST", "/texthooker/v3144/lines", json!({ "lines": [line("b", 2), line("a", 1)] })).await;
    call(&app, "DELETE", &format!("/logs/{}", log["_id"].as_str().unwrap()), json!({})).await;
    drop(app);

    let app = server(Store::open(&file).unwrap());
    let session = get(&app, "/texthooker/v3144").await;
    assert_eq!((&session["mediaId"]["title"], line_ids(&session)), (&title, vec!["b", "a"]), "the order stays after a restart");
    assert_eq!(get(&app, "/texthooker/recent").await["sessions"][0]["mediaId"]["title"], title);
    let _ = std::fs::remove_dir_all(file.parent().unwrap());
}

#[tokio::test]
async fn carries_the_language_of_sessions_and_logs() {
    let app = new_server();
    let (_, session) = call(&app, "POST", "/texthooker/blank", json!({ "name": "三体", "language": "zh" })).await;
    assert_eq!(session["language"], "zh");
    let path = format!("/texthooker/{}", session["blankId"].as_str().unwrap());
    assert!(call(&app, "PATCH", &path, json!({ "language": null })).await.1.get("language").is_none());
    assert_eq!(call(&app, "PATCH", &path, json!({ "language": "zh-Hans" })).await.1["language"], "zh");
    assert_eq!(call(&app, "PATCH", &path, json!({ "language": "not a language" })).await.0, 400);

    // An offline log arrives later through the same address, with the key of its first attempt.
    let body = json!({ "type": "reading", "chars": 900, "time": 5, "language": "zh" });
    let key = ("idempotency-key", "phone-1");
    let (_, log) = with(&app, "POST", "/logs", key, body.clone()).await;
    assert_eq!((&log["language"], &with(&app, "POST", "/logs", key, body).await.1["_id"]), (&json!("zh"), &log["_id"]));
    let id = format!("/logs/{}", log["_id"].as_str().unwrap());
    assert_eq!(call(&app, "PATCH", &id, json!({ "time": 6 })).await.1["language"], "zh", "an edit keeps it");
    assert_eq!(get(&app, "/users/learner/logs").await[0]["language"], "zh");
    assert!(add(&app, json!({ "type": "audio", "time": 5 })).await.get("language").is_none(), "missing means Japanese");
}

/// Opens a database of the version before the texthooker.
#[test]
fn updates_an_older_database() {
    let file = std::env::temp_dir().join(format!("nihongotracker-{}.db", new_id()));
    drop(Store::open(&file).unwrap());
    let db = rusqlite::Connection::open(&file).unwrap();
    db.execute_batch("DROP TABLE lines; PRAGMA user_version = 1; INSERT INTO documents VALUES ('tag', 't', '{\"name\":\"fun\"}');").unwrap();
    drop(db);
    let store = Store::open(&file).unwrap();
    assert!(store.lines("v1").is_empty());
    assert_eq!(store.document(nihongotracker::store::Kind::Tag, "t").unwrap()["name"], "fun");
    let _ = std::fs::remove_file(&file);
}

/// A small Socket.IO client that uses only HTTP requests.
struct Socket {
    http: reqwest::Client,
    url: String,
    waiting: Vec<String>,
}

impl Socket {
    async fn open(address: &str, auth: Value) -> Self {
        let mut socket = Self {
            http: reqwest::Client::new(),
            url: format!("http://{address}/socket.io/?EIO=4&transport=polling"),
            waiting: Vec::new(),
        };
        let hello = socket.poll().await.remove(0);
        let hello: Value = serde_json::from_str(hello.strip_prefix('0').unwrap()).unwrap();
        socket.url = format!("{}&sid={}", socket.url, hello["sid"].as_str().unwrap());
        socket.post(format!("40{auth}")).await;
        socket
    }

    async fn poll(&self) -> Vec<String> {
        let answer = self.http.get(&self.url).timeout(Duration::from_secs(5)).send().await.unwrap();
        answer.text().await.unwrap().split('\u{1e}').map(String::from).collect()
    }

    async fn post(&self, packet: String) {
        assert_eq!(self.http.post(&self.url).body(packet).send().await.unwrap().status(), 200);
    }

    async fn send(&self, event: &str, data: Value) {
        self.post(format!("42{}", json!([event, data]))).await;
    }

    /// The data of the next event with this name.
    async fn next(&mut self, event: &str) -> Value {
        loop {
            while !self.waiting.is_empty() {
                let packet = self.waiting.remove(0);
                let Some(body) = packet.strip_prefix("42") else { continue };
                let body: Value = serde_json::from_str(body).unwrap();
                if body[0] == event {
                    return body[1].clone();
                }
            }
            self.waiting = self.poll().await;
        }
    }
}

async fn listen(router: Router) -> String {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap().to_string();
    tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
    address
}

fn new_app() -> App {
    app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory())
}

fn room_line(id: &str) -> Value {
    json!({ "id": id, "text": "猫", "japaneseCount": 1, "createdAt": "2026-12-17T10:00:00.000Z" })
}

#[tokio::test]
async fn sends_the_lines_of_a_room_in_order() {
    let app = router(new_app(), None);
    let address = listen(app.clone()).await;
    let mut host = Socket::open(&address, json!({})).await;
    let mut guest = Socket::open(&address, json!({})).await;
    guest.send("join_room", json!({ "roomId": "book", "role": "guest" })).await;
    assert_eq!(guest.next("error_message").await, "Room does not exist.");

    host.send("join_room", json!({ "roomId": "book", "role": "host" })).await;
    let token = host.next("room_created").await["hostToken"].clone();
    assert_eq!(host.next("room_joined").await, json!({ "role": "host", "roomId": "book" }));
    assert_eq!(get(&app, "/texthooker/room/book/exists").await["exists"], true);
    host.send("send_line", json!({ "roomId": "book", "lineData": room_line("first") })).await;
    guest.send("join_room", json!({ "roomId": "book", "role": "guest" })).await;
    assert_eq!(guest.next("load_history").await[0]["id"], "first");
    assert_eq!(guest.next("room_users_update").await[1]["username"], "learner");

    for index in 0..50 {
        host.send("send_line", json!({ "roomId": "book", "lineData": room_line(&format!("l{index}")) })).await;
    }
    for index in 0..50 {
        assert_eq!(guest.next("receive_line").await["id"], format!("l{index}"));
    }
    // A guest cannot change the room, and a broken line goes to nobody.
    guest.send("delete_lines", json!({ "roomId": "book", "lineIds": ["first"] })).await;
    host.send("send_line", json!({ "roomId": "book", "lineData": { "id": "x" } })).await;
    host.send("delete_lines", json!({ "roomId": "book", "lineIds": ["l0"] })).await;
    assert_eq!(guest.next("lines_deleted").await, json!({ "lineIds": ["l0"] }));
    host.send("restore_lines", json!({ "roomId": "book", "lines": [room_line("l0")] })).await;
    assert_eq!(guest.next("lines_restored").await["lines"][0]["id"], "l0");

    let mut other = Socket::open(&address, json!({})).await;
    other.send("join_room", json!({ "roomId": "book", "role": "host", "hostToken": "wrong" })).await;
    assert_eq!(other.next("error_message").await, "You are not authorized to host this room.");
    other.send("join_room", json!({ "roomId": "book", "role": "host", "hostToken": token })).await;
    assert_eq!(other.next("load_history").await.as_array().unwrap().len(), 51);
}

async fn with(app: &Router, method: &str, path: &str, header: (&str, &str), body: Value) -> (u16, Value) {
    let request = Request::builder().method(method).uri(format!("/api{path}")).header(header.0, header.1);
    send(app, request.header("content-type", "application/json").body(Body::from(body.to_string())).unwrap()).await
}

#[tokio::test]
async fn connects_a_phone_with_a_code() {
    let app = new_app();
    let (computer, phone) = (router(app.clone(), None), phone_router(app));
    assert_eq!(call(&phone, "GET", "/users/me", json!({})).await.0, 401);
    let pair = |code: String| {
        let phone = phone.clone();
        async move { call(&phone, "POST", "/phone/session", json!({ "code": code, "name": "Pixel" })).await }
    };
    assert_eq!(pair(String::new()).await.1["code"], "phone.codeRequired");
    let new_code = || async { call(&computer, "POST", "/phone/code", json!({})).await.1["code"].as_str().unwrap().to_string() };
    let wrong = |code: &str| if code == "000000" { "000001".to_string() } else { "000000".to_string() };

    let has_code = || async { get(&computer, "/phone").await["hasCode"].clone() };
    assert_eq!(has_code().await, false);
    let code = new_code().await;
    assert_eq!(has_code().await, true);
    for _ in 0..5 {
        assert_eq!(pair(wrong(&code)).await.1["code"], "phone.wrongCode");
    }
    assert_eq!(has_code().await, false, "the settings hide the picture of the code");
    assert_eq!(pair(code).await.0, 403, "too many wrong codes delete the code");
    let code = new_code().await;
    let cookie = pair_phone(&phone, &code).await;
    assert_eq!(pair(code).await.0, 403, "a code connects one phone");

    let auth = ("cookie", cookie.as_str());
    assert_eq!(with(&phone, "GET", "/users/me", auth, json!({})).await.0, 200);
    assert_eq!(with(&phone, "GET", "/phone", auth, json!({})).await.0, 403, "only the computer adds phones");
    let at = |host: &str, origin: &str| {
        let request = Request::patch("/api/users/favorites").header("host", host).header("origin", origin);
        request.header("cookie", &cookie).header("content-type", "application/json").body(Body::from(r#"{"favorites":[]}"#)).unwrap()
    };
    for host in ["192.168.0.12:3001", "my-pc.local:3001"] {
        assert_eq!(send(&phone, at(host, &format!("http://{host}"))).await.0, 200, "{host}");
    }
    assert_eq!(send(&phone, at("my-pc.local:3001", "https://example.com")).await.0, 403, "other sites cannot use the cookie");
    let list = get(&computer, "/phone").await;
    assert_eq!((&list["enabled"], &list["phones"][0]["name"]), (&json!(false), &json!("Pixel")));
    assert!(list["phones"][0].get("tokenHash").is_none());

    // The live rooms need the cookie too.
    let room = |cookie: &str| {
        Request::get("/socket.io/?EIO=4&transport=polling").header("cookie", cookie).body(Body::empty()).unwrap()
    };
    assert_eq!(phone.clone().oneshot(room("")).await.unwrap().status(), 401);
    assert_eq!(phone.clone().oneshot(room(&cookie)).await.unwrap().status(), 200);

    let id = list["phones"][0]["_id"].as_str().unwrap();
    assert_eq!(call(&computer, "DELETE", &format!("/phone/{id}"), json!({})).await.1["phones"], json!([]));
    assert_eq!(with(&phone, "GET", "/users/me", auth, json!({})).await.0, 401);
}

/// Connects a phone, and gives the cookie that its browser keeps.
async fn pair_phone(phone: &Router, code: &str) -> String {
    let request = Request::post("/api/phone/session").header("content-type", "application/json");
    let body = json!({ "code": code, "name": "Pixel" }).to_string();
    let answer = phone.clone().oneshot(request.body(Body::from(body)).unwrap()).await.unwrap();
    assert_eq!(answer.status(), 200);
    let cookie = answer.headers()["set-cookie"].to_str().unwrap();
    assert!(cookie.contains("HttpOnly") && cookie.contains("SameSite=Strict"), "{cookie}");
    cookie.split(';').next().unwrap().to_string()
}

#[tokio::test]
async fn shows_the_app_to_the_browser_of_a_phone() {
    let folder = std::env::temp_dir().join(format!("nihongotracker-phone-{}", std::process::id()));
    std::fs::create_dir_all(&folder).unwrap();
    std::fs::write(folder.join("index.html"), "the app").unwrap();
    let app = new_app().with_frontend(Some(folder.clone()));
    let (computer, phone) = (router(app.clone(), None), phone_router(app));
    let page = |path: &str| phone.clone().oneshot(Request::get(path).body(Body::empty()).unwrap());
    // Any address opens the page, which asks for the code. The data stays closed.
    assert_eq!(page("/stem/reviews").await.unwrap().status(), 200);
    assert_eq!(page("/api/users/me").await.unwrap().status(), 401);
    assert_eq!(page("/api/uploads/avatar.png").await.unwrap().status(), 401);

    let code = call(&computer, "POST", "/phone/code", json!({})).await.1["code"].as_str().unwrap().to_string();
    let cookie = pair_phone(&phone, &code).await;
    let auth = ("cookie", cookie.as_str());
    assert_eq!(with(&phone, "GET", "/users/me", auth, json!({})).await.0, 200);
    assert_eq!(with(&phone, "GET", "/sync", auth, json!({})).await.0, 404, "the sync stays on the computer");
    assert_eq!(with(&phone, "DELETE", "/phone/session", auth, json!({})).await.0, 204);
    assert_eq!(with(&phone, "GET", "/users/me", auth, json!({})).await.0, 401, "a phone can remove itself");
    std::fs::remove_dir_all(folder).unwrap();
}

#[tokio::test]
async fn opens_the_phone_port_only_while_allowed() {
    let app = new_app().with_phone_port(0);
    let computer = router(app.clone(), None);
    assert_eq!(get(&computer, "/phone").await, json!({ "enabled": false, "problem": null, "fixedAddress": null, "hasCode": false, "addresses": [], "phones": [] }));
    assert_eq!(call(&computer, "PUT", "/phone", json!({ "enabled": true })).await.1["enabled"], true);
    let access = get(&computer, "/phone").await;
    if let Some(fixed) = access["fixedAddress"].as_str() {
        let port = access["addresses"][0].as_str().unwrap().split_once(':').unwrap().1;
        assert!(fixed.ends_with(&format!(".local:{port}")), "{fixed}");
    }
    // A second app with the same port shows the error.
    let taken = std::net::TcpListener::bind("0.0.0.0:0").unwrap();
    let busy = router(new_app().with_phone_port(taken.local_addr().unwrap().port()), None);
    let (status, error) = call(&busy, "PUT", "/phone", json!({ "enabled": true })).await;
    assert_eq!((status, &error["code"]), (409, &json!("phone.portFailed")));
    assert_eq!(get(&busy, "/phone").await["enabled"], false);
    assert_eq!(call(&computer, "PUT", "/phone", json!({ "enabled": false })).await.1["enabled"], false);
    tokio::time::timeout(Duration::from_secs(5), app.close()).await.unwrap();
}

#[tokio::test]
async fn shows_why_phones_cannot_connect_after_a_start() {
    let taken = std::net::TcpListener::bind("0.0.0.0:0").unwrap();
    let port = taken.local_addr().unwrap().port();
    let app = new_app().with_phone_port(port);
    let computer = router(app.clone(), None);
    app.store().apply(vec![Change::Put(Kind::PhoneAccess, "access".into(), json!({}))]).unwrap();
    app.resume_phone_access().await;
    let access = get(&computer, "/phone").await;
    assert_eq!((&access["enabled"], &access["addresses"]), (&json!(true), &json!([])), "the switch stays on");
    assert!(access["problem"].as_str().unwrap().contains(&port.to_string()));

    drop(taken);
    app.resume_phone_access().await;
    let access = get(&computer, "/phone").await;
    assert_eq!((&access["enabled"], &access["problem"]), (&json!(true), &json!(null)));
    app.close().await;
}

#[tokio::test]
async fn lets_a_program_in_with_an_api_key() {
    let app = new_app();
    let (computer, phone) = (router(app.clone(), None), phone_router(app));
    let (status, key) = call(&computer, "POST", "/api-keys", json!({ "name": "Extension" })).await;
    assert_eq!(status, 201);
    let secret = key["key"].as_str().unwrap();
    assert!(secret.starts_with(key["keyPrefix"].as_str().unwrap()));
    assert_eq!(with(&phone, "GET", "/users/me", ("x-api-key", secret), json!({})).await.0, 200);
    let from_extension = |key: &str| {
        let request = Request::get("/api/users/me").header("host", "localhost:3000").header("origin", "chrome-extension://abc");
        request.header("x-api-key", key).body(Body::empty()).unwrap()
    };
    assert_eq!(send(&computer, from_extension(secret)).await.0, 200);
    assert_eq!(send(&computer, from_extension("ntk_wrong")).await.0, 403);
    let keys = get(&computer, "/api-keys").await;
    assert!(keys[0]["lastUsedAt"].is_string() && keys[0].get("keyHash").is_none() && keys[0].get("key").is_none());
    call(&computer, "DELETE", &format!("/api-keys/{}", key["_id"].as_str().unwrap()), json!({})).await;
    assert_eq!(send(&computer, from_extension(secret)).await.0, 403);
    let old = call(&computer, "POST", "/api-keys", json!({ "name": "Old", "expiresAt": "2020-01-01" })).await.1;
    assert_eq!(send(&computer, from_extension(old["key"].as_str().unwrap())).await.0, 403);
}

#[tokio::test]
async fn shows_the_session_of_another_program() {
    let app = new_server();
    let path = "/users/me/immersion-presence";
    let session = json!({
        "sharing": true, "active": true, "source": "extension", "mediaTitle": "Anime", "mediaType": "anime",
        "mediaId": "21", "startedAt": "2026-12-17T10:00:00Z", "elapsedSeconds": 12.7,
    });
    assert_eq!(call(&app, "PUT", path, session.clone()).await, (200, json!({ "active": true })));
    let shown = get(&app, "/users/learner/immersion-presence").await;
    assert_eq!((&shown["mediaTitle"], &shown["mediaId"], &shown["elapsedSeconds"]), (&json!("Anime"), &json!("21"), &json!(12)));
    call(&app, "PUT", path, json!({ "active": false })).await;
    assert_eq!(get(&app, "/users/learner/immersion-presence").await["active"], true, "the desktop program is another source");

    let mut hidden = session;
    hidden["titleHidden"] = json!(true);
    call(&app, "PUT", path, hidden).await;
    let shown = get(&app, "/users/learner/immersion-presence").await;
    assert_eq!((&shown["mediaTitle"], &shown["mediaId"]), (&Value::Null, &Value::Null));
}
