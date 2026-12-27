use crate::common::sources::{Sources, CHINESE_VN};
use crate::common::{add, app_with, call, get, new_server, server_with};
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::store::{Change, Store};
use serde_json::{json, Value};

fn language(log: &Value) -> &str {
    log["language"].as_str().unwrap_or("ja")
}

#[tokio::test]
async fn saves_the_languages_of_the_user() {
    let app = new_server();
    assert_eq!(get(&app, "/users/me").await["settings"]["immersionLanguages"], json!(["ja"]));
    let set = |languages: Value| call(&app, "PUT", "/users/me/immersion-languages", json!({ "languages": languages }));
    let (status, user) = set(json!(["zh-TW", "ja", "zh"])).await;
    assert_eq!((status, &user["settings"]["immersionLanguages"]), (200, &json!(["zh", "ja"])));
    for wrong in [json!([]), json!(["chinese"]), json!([1]), json!(vec!["ja"; 13]), Value::Null] {
        let (status, error) = set(wrong.clone()).await;
        assert_eq!((status, &error["code"]), (400, &json!("user.invalidLanguages")), "{wrong}");
    }
    assert_eq!(get(&app, "/users/me").await["settings"]["immersionLanguages"], json!(["zh", "ja"]));
}

#[tokio::test]
async fn chooses_the_language_of_a_new_log() {
    let app = new_server();
    let first = add(&app, json!({ "type": "vn", "time": 10, "mediaId": "v1" })).await;
    assert!(first.get("language").is_none(), "Japanese is stored as no value");
    call(&app, "PUT", "/users/me/immersion-languages", json!({ "languages": ["zh", "ja"] })).await;

    // A log without a language gets the one of its title, or else the default language.
    assert_eq!(language(&add(&app, json!({ "type": "vn", "time": 10, "mediaId": "v1" })).await), "ja");
    assert_eq!(language(&add(&app, json!({ "type": "vn", "time": 10, "mediaId": "v2" })).await), "zh");
    assert_eq!(language(&add(&app, json!({ "type": "audio", "time": 10, "language": null })).await), "zh");
    assert_eq!(language(&add(&app, json!({ "type": "audio", "time": 10, "language": "JA" })).await), "ja");
    let (status, _) = call(&app, "POST", "/logs", json!({ "type": "audio", "time": 10, "language": "日本語" })).await;
    assert_eq!(status, 400);
}

/// The first log of a title starts in the original language of the title, when the user learns it.
#[tokio::test]
async fn uses_the_original_language_of_a_new_title() {
    let (sources, config) = Sources::start().await;
    let app = server_with(Store::in_memory().unwrap(), config);
    let path = format!("/logs/language?type=vn&mediaId={CHINESE_VN}");
    let chinese = json!({ "type": "vn", "time": 10, "mediaId": CHINESE_VN });
    assert_eq!(get(&app, &path).await["language"], "ja", "the user does not learn Chinese");

    call(&app, "PUT", "/users/me/immersion-languages", json!({ "languages": ["en", "ja", "zh"] })).await;
    assert_eq!(get(&app, &path).await["language"], "zh");
    assert_eq!(get(&app, "/logs/language?type=vn&mediaId=v1").await["language"], "ja");
    assert_eq!(get(&app, "/logs/language?type=vn&mediaId=v99").await["language"], "en", "VNDB has no such VN");
    sources.take("/");
    assert_eq!(get(&app, "/logs/language?type=video&mediaId=UC1").await["language"], "en");
    assert_eq!(sources.take("/"), 0, "a channel has no language to ask for");
    assert_eq!(call(&app, "GET", "/logs/language?type=vn", Value::Null).await.0, 400);

    // The choice of the user wins, and the newest log of the title wins after it.
    assert_eq!(language(&add(&app, chinese.clone()).await), "zh");
    let mut in_japanese = chinese.clone();
    in_japanese["language"] = json!("ja");
    assert_eq!(language(&add(&app, in_japanese).await), "ja");
    assert_eq!(get(&app, &path).await["language"], "ja");
    assert_eq!(language(&add(&app, chinese).await), "ja");
}

/// The screens choose the font of a title by its language. YouTube gives none, so the channel gets
/// the one of its log.
#[tokio::test]
async fn gives_the_language_of_each_title() {
    let (_sources, config) = Sources::start().await;
    let app = server_with(Store::in_memory().unwrap(), config);
    add(&app, json!({ "type": "vn", "time": 20, "mediaId": CHINESE_VN })).await;
    let channel = json!({ "type": "video", "time": 10, "mediaId": "UC9", "language": "zh", "mediaData": { "contentTitleNative": "频道" } });
    add(&app, channel).await;
    let program = if cfg!(windows) { "C:\\game.exe" } else { "/game.exe" };
    let body = json!({ "path": program, "media": { "title": { "contentTitleNative": "物語" } } });
    call(&app, "PUT", &format!("/programs/vn/{CHINESE_VN}"), body).await;
    let favorite = json!({ "favorites": [{ "mediaId": CHINESE_VN, "mediaType": "vn" }] });
    let (status, favorites) = call(&app, "PATCH", "/users/favorites", favorite).await;
    assert_eq!(status, 200, "{favorites}");
    call(&app, "PATCH", "/users/settings/hidden-media", json!({ "action": "add", "mediaId": "UC9" })).await;
    let session = json!({ "sharing": true, "active": true, "mediaTitle": "频道", "mediaType": "video", "mediaId": "UC9" });
    call(&app, "PUT", "/users/me/immersion-presence", session).await;

    let logs = get(&app, "/users/learner/logs?type=vn").await;
    assert_eq!(logs[0]["media"]["originalLanguage"], "zh", "{logs}");
    let list = get(&app, "/users/learner/immersionlist").await;
    assert_eq!(list["vn"][0]["logLanguage"], "ja", "the owner reads this one in Japanese");
    for (path, place) in [
        ("/media/video/UC9", ""),
        ("/users/learner/gantt", "/0"),
        ("/users/learner/gantt", "/1"),
        ("/users/learner/stats?topMedia=2", "/topMedia/0"),
        ("/users/learner/stats?topMedia=2", "/topMedia/1"),
        ("/users/learner/wrapped", "/topRead/0"),
        ("/users/learner/current-media", "/0"),
        ("/users/learner/immersionlist", "/vn/0"),
        ("/users/learner/immersionlist", "/video/0"),
        ("/users/learner", "/favorites/0/media"),
        ("/users/settings/hidden-media", "/0"),
        ("/users/learner/immersion-presence", ""),
        ("/programs", "/0/media"),
    ] {
        let answer = get(&app, path).await;
        assert_eq!(answer.pointer(place).unwrap_or(&Value::Null)["originalLanguage"], "zh", "{path}{place}: {answer}");
    }
}

/// A title from an older version has no language, and the repair adds it.
#[tokio::test]
async fn adds_the_original_language_to_older_titles() {
    let mut store = Store::in_memory().unwrap();
    let title = |id: &str, kind: &str| json!({ "_id": id, "contentId": id, "type": kind, "title": { "contentTitleNative": "x" } });
    store.keep(title(CHINESE_VN, "vn"));
    let (sources, config) = Sources::start().await;
    let app = app_with(store, config, Catalogue::in_memory());
    let page = router(app.clone(), None);
    add(&page, json!({ "type": "vn", "time": 10, "mediaId": "v1" })).await;
    // `v99` has a log, but VNDB does not know it.
    add(&page, json!({ "type": "vn", "time": 10, "mediaId": "v99", "mediaData": { "contentTitleNative": "x" } })).await;
    let logged = app.store().title("v1", "vn").cloned().unwrap();
    assert_eq!(logged["originalLanguage"], "ja");
    let mut older = logged.clone();
    older.as_object_mut().unwrap().shift_remove("originalLanguage");
    app.store().apply(vec![Change::PutMedia(older)]).unwrap();

    app.repair().await;
    let mut repaired = logged.clone();
    repaired["genres"] = json!(["Drama"]);
    assert_eq!(app.store().title("v1", "vn"), Some(&repaired), "only the language and the genres change");
    let kept = app.store().known(CHINESE_VN, "vn").cloned().unwrap();
    assert_eq!((&kept["originalLanguage"], &kept["title"]["contentTitleNative"]), (&json!("zh"), &json!("x")));
    assert!(app.store().title(CHINESE_VN, "vn").is_none(), "a title without logs stays in the cache");
    assert!(app.store().title("v99", "vn").unwrap()["originalLanguage"].is_null());
    sources.take("/");
    app.repair().await;
    assert_eq!(sources.take("/vndb"), 0, "the server asks once for a title without a language");
}

#[tokio::test]
async fn changes_the_language_of_logs() {
    let app = new_server();
    let log = add(&app, json!({ "type": "audio", "time": 10 })).await;
    let path = format!("/logs/{}", log["_id"].as_str().unwrap());
    assert_eq!(call(&app, "PATCH", &path, json!({ "language": "ko" })).await.1["language"], "ko");
    assert_eq!(language(&call(&app, "PATCH", &path, json!({ "time": 20 })).await.1), "ko", "an edit keeps it");
    assert_eq!(language(&call(&app, "PATCH", &path, json!({ "language": null })).await.1), "ja", "null is the default");

    let other = add(&app, json!({ "type": "audio", "time": 5 })).await;
    let ids = json!([log["_id"], other["_id"]]);
    let (_, result) = call(&app, "PATCH", "/logs/bulk", json!({ "ids": ids, "updates": { "language": "zh" } })).await;
    assert_eq!(result["updatedCount"], 2);
    let logs = get(&app, "/users/learner/logs").await;
    assert!(logs.as_array().unwrap().iter().all(|log| log["language"] == "zh"));
    let (status, _) = call(&app, "PATCH", "/logs/bulk", json!({ "ids": ids, "updates": { "language": "?" } })).await;
    assert_eq!(status, 400);
}

/// Speed, level, and difficulty of one language do not change the XP of another.
#[tokio::test]
async fn counts_xp_in_each_language_alone() {
    let app = new_server();
    // Fast Chinese reading must not make Japanese reading without time worth less.
    for _ in 0..5 {
        add(&app, json!({ "type": "reading", "time": 60, "chars": 30000, "language": "zh" })).await;
    }
    let japanese = add(&app, json!({ "type": "reading", "chars": 9450 })).await;
    assert_eq!((&japanese["xp"], &japanese["xpBreakdown"]["timeCreditedMin"]), (&json!(135), &json!(60)));
    assert_eq!(japanese["xpBreakdown"]["categoryLevelAt"], 0, "Chinese XP is not Japanese level");

    // Jiten rates Japanese text, so a Chinese log of the same title gets no bonus.
    let media = json!({ "contentTitleNative": "本", "jitenDifficulty": 5 });
    let hard = add(&app, json!({ "type": "vn", "time": 60, "mediaId": "v9", "mediaData": media })).await;
    assert_eq!(hard["xp"], 175);
    let chinese = add(&app, json!({ "type": "vn", "time": 60, "mediaId": "v9", "language": "zh" })).await;
    assert_eq!((&chinese["xp"], &chinese["xpBreakdown"]["difficulty"]), (&json!(135), &Value::Null));
    let path = format!("/logs/{}", hard["_id"].as_str().unwrap());
    let (_, moved) = call(&app, "PATCH", &path, json!({ "language": "zh" })).await;
    assert_eq!(moved["xp"], 135, "a new language loses the bonus");
    let (_, back) = call(&app, "PATCH", &path, json!({ "language": "ja" })).await;
    assert_eq!(back["xp"], 175);
    let preview = |language: Value| {
        let body = json!({ "type": "vn", "time": 60, "mediaId": "v9", "language": language });
        let app = app.clone();
        async move { call(&app, "POST", "/logs/preview-xp", body).await.1["xp"].clone() }
    };
    assert_eq!(preview(json!("ja")).await, 175);
    assert_eq!(preview(Value::Null).await, 135, "the newest log of the title is Chinese");
}

async fn add_on(app: &axum::Router, body: Value, days_ago: i64) -> Value {
    let date = nihongotracker::log::date_text(&(chrono::Utc::now() - chrono::Duration::days(days_ago)));
    let mut body = body;
    body["date"] = json!(date);
    add(app, body).await
}

/// Each language has its own numbers, and no language parameter counts all of them.
#[tokio::test]
async fn reports_each_language_alone_and_together() {
    let app = new_server();
    add_on(&app, json!({ "type": "audio", "time": 60 }), 2).await;
    add_on(&app, json!({ "type": "audio", "time": 120, "language": "zh" }), 1).await;
    add_on(&app, json!({ "type": "reading", "time": 60, "chars": 6000, "language": "zh" }), 0).await;

    let stats = |query: &'static str| {
        let app = app.clone();
        async move { get(&app, &format!("/users/learner{query}")).await["stats"].clone() }
    };
    let (all, ja, zh) = (stats("").await, stats("?language=ja").await, stats("?language=zh").await);
    assert_eq!((&all["userXp"], &ja["userXp"], &zh["userXp"]), (&json!(540), &json!(135), &json!(405)));
    assert_eq!((&all["currentStreak"], &ja["currentStreak"], &zh["currentStreak"]), (&json!(3), &json!(0), &json!(2)));
    assert_eq!(get(&app, "/users/me").await["stats"]["userXp"], 540, "the account shows all languages");

    let hours = |query: &'static str| {
        let app = app.clone();
        async move { get(&app, &format!("/users/learner/stats{query}")).await["totals"]["totalTimeHours"].clone() }
    };
    assert_eq!(hours("").await, 4);
    assert_eq!(hours("?language=all").await, 4);
    assert_eq!(hours("?language=ja").await, 1);
    assert_eq!(hours("?language=zh").await, 3);
    let dashboard = get(&app, "/users/learner/dashboard?language=zh").await;
    // The Chinese logs are from today and yesterday, so they share the month after its first day.
    let month = dashboard["currentMonth"]["totalTime"].clone();
    assert!(month == 180 || chrono::Datelike::day(&chrono::Utc::now()) < 2, "{dashboard}");
    assert_eq!(get(&app, "/users/learner/logs?language=zh").await.as_array().unwrap().len(), 2);
    assert_eq!(get(&app, "/users/learner/logs").await.as_array().unwrap().len(), 3);
    let (status, error) = call(&app, "GET", "/users/learner/stats?language=chinese", json!({})).await;
    assert_eq!((status, &error["message"]), (400, &json!("Invalid language")));

    // A request after a scoped one sees all logs again and can write.
    add(&app, json!({ "type": "audio", "time": 60, "language": "ja" })).await;
    assert_eq!(get(&app, "/users/learner").await["stats"]["userXp"], 675);
}

#[tokio::test]
async fn counts_goals_for_one_language() {
    let app = new_server();
    let goal = |body: Value| call(&app, "POST", "/goals/daily", body);
    let (_, all) = goal(json!({ "type": "time", "target": 60 })).await;
    let (status, zh) = goal(json!({ "type": "time", "target": 60, "language": "zh-CN" })).await;
    assert_eq!((status, &zh["language"]), (201, &json!("zh")));
    assert_eq!(goal(json!({ "type": "time", "target": 5, "language": "zh" })).await.0, 400, "one active goal per language");
    assert_eq!(goal(json!({ "type": "time", "target": 5, "language": "?" })).await.0, 400);
    add(&app, json!({ "type": "audio", "time": 40, "language": "zh" })).await;
    add(&app, json!({ "type": "audio", "time": 30 })).await;
    let goals = get(&app, "/goals/daily/learner").await;
    let progress = |goal: &Value| goals["goalProgress"][goal["_id"].as_str().unwrap()].clone();
    assert_eq!((progress(&all), progress(&zh)), (json!(70), json!(40)));
    assert_eq!(goals["todayProgress"]["completed"]["time"], true);

    let today = chrono::Utc::now().format("%Y-%m-%d").to_string();
    let body = json!({ "type": "time", "totalTarget": 100, "startDate": today, "targetDate": today, "language": "ja" });
    let (status, long) = call(&app, "POST", "/goals/long-term", body).await;
    assert_eq!((status, &long["progress"]["totalProgress"]), (201, &json!(30)), "{long}");
    let path = format!("/goals/long-term/{}", long["_id"].as_str().unwrap());
    let (_, changed) = call(&app, "PATCH", &path, json!({ "language": null })).await;
    assert_eq!(changed["progress"]["totalProgress"], 70);
}

mod search {
    use crate::common::sources::Sources;
    use crate::common::{add, call, encode, get, server_with};
    use axum::body::Body;
    use axum::http::Request;
    use nihongotracker::store::Store;
    use serde_json::{json, Value};
    use tower::ServiceExt;

    fn ids(list: &Value) -> Vec<&str> {
        list.as_array().unwrap().iter().map(|item| item["contentId"].as_str().unwrap()).collect()
    }

    /// A search looks for titles in the languages of the user, or in the language of the request.
    #[tokio::test]
    async fn searches_in_the_languages_of_the_user() {
        let (sources, config) = Sources::start().await;
        let app = server_with(Store::in_memory().unwrap(), config);
        let shows = |query: &'static str| {
            let app = app.clone();
            async move { get(&app, &format!("/media/search?type=tv%20show&search=%E7%8C%AB{query}")).await }
        };
        assert_eq!(ids(&shows("").await), ["jiten-70", "tvmaze-2"], "only Japanese shows");
        assert_eq!(sources.take("langRestrict=zh"), 0);

        call(&app, "PUT", "/users/me/immersion-languages", json!({ "languages": ["ja", "zh"] })).await;
        assert!(ids(&shows("").await).contains(&"tvmaze-4"), "Chinese shows join");
        sources.take("");
        let found = shows("&language=zh").await;
        assert_eq!(ids(&found), ["tvmaze-4"]);
        assert_eq!(sources.take("/jiten"), 0, "Jiten has only Japanese titles");

        get(&app, "/media/search?type=book&search=%E6%9C%AC").await;
        assert_eq!(sources.take("language%3Ajpn+OR+language%3Achi"), 1, "one request for all languages");
        get(&app, "/media/search?type=vn&search=%E7%8C%AB%E3%81%AE").await;
        assert_eq!(sources.take("zh-Hans"), 1, "VNDB looks for Chinese releases too");
        let (status, _) = call(&app, "GET", "/media/search?type=vn&search=x&language=chinese", json!({})).await;
        assert_eq!(status, 400);
    }

    /// The sources compare characters as they are, so a Chinese text goes to them in both kinds.
    #[tokio::test]
    async fn asks_the_sources_with_both_kinds_of_chinese_characters() {
        let (sources, config) = Sources::start().await;
        let app = server_with(Store::in_memory().unwrap(), config);
        let requests = async |kind: &str, text: &str| {
            sources.all();
            let found = get(&app, &format!("/media/search?type={kind}&search={}", encode(text))).await;
            // VNDB gets another request for the adult VNs.
            let searches = sources.all().into_iter().filter(|request| request.contains("earch"));
            (ids(&found).join(" "), searches.collect::<Vec<_>>())
        };
        assert_eq!(requests("vn", "斗羅大陸").await.1.len(), 1, "the user does not learn Chinese");

        call(&app, "PUT", "/users/me/immersion-languages", json!({ "languages": ["ja", "zh"] })).await;
        for (typed, other) in [("斗羅大陸", "斗罗大陆"), ("三体", "三體")] {
            let (_, vns) = requests("vn", typed).await;
            assert_eq!(vns.iter().filter(|request| request.contains(other)).count(), 1, "{vns:?}");
            assert!(vns.iter().any(|request| request.contains(typed)), "{vns:?}");
        }
        let (found, anime) = requests("anime", "斗羅大陸").await;
        assert_eq!(anime.len(), 1, "AniList gets both texts in one request");
        assert!(anime[0].contains("斗羅大陸") && anime[0].contains("斗罗大陆"));
        assert!(found.starts_with("50"), "the title in the other kind comes first: {found}");
        for japanese in ["猫の国", "機動戦士", "Cat"] {
            assert_eq!(requests("vn", japanese).await.1.len(), 1, "{japanese}");
        }

        // One of the two requests failed, so titles can be missing.
        sources.refuse("龙族", 503);
        let request = Request::get(format!("/api/media/search?type=vn&search={}", encode("龍族"))).body(Body::empty()).unwrap();
        assert_eq!(app.clone().oneshot(request).await.unwrap().headers()["x-failed-sources"], "VNDB");
    }

    /// A title has names in one kind of characters, and the owner types the other one.
    #[tokio::test]
    async fn filters_find_all_forms_of_a_title() {
        let (_, config) = Sources::start().await;
        let app = server_with(Store::in_memory().unwrap(), config);
        for (kind, id, name, amount) in [("anime", "a1", "天官賜福", "episodes"), ("vn", "v90", "ひぐらしの国", "chars")] {
            let title = json!({ "contentTitleNative": name });
            add(&app, json!({ "type": kind, "mediaId": id, "mediaData": title, amount: 1, "description": "x" })).await;
        }
        let own = get(&app, &format!("/media/search?type=anime&search={}", encode("天官赐福"))).await;
        assert_eq!(own[0]["contentId"], "a1");
        let matches = async |text: &str| get(&app, &format!("/media/matches?search={}", encode(text))).await;
        assert_eq!(matches("赐福").await, json!(["anime:a1"]));
        assert_eq!(matches("ヒグラシ").await, json!(["vn:v90"]));
        assert_eq!(matches("國").await, json!(["vn:v90"]));
        assert_eq!(matches("犬").await, json!([]));
        for (field, text, found) in [("search", "赐福", "a1"), ("mediaTitle", "ヒグラシ", "v90"), ("mediaTitle", " 國 ", "v90")] {
            let logs = get(&app, &format!("/users/learner/logs?{field}={}", encode(text))).await;
            assert_eq!((logs.as_array().unwrap().len(), &logs[0]["mediaId"]), (1, &json!(found)), "{field} {text}");
        }
        assert_eq!(get(&app, "/users/learner/logs?search=X&mediaTitle=").await.as_array().unwrap().len(), 2, "a description");
    }
}

#[tokio::test]
async fn keeps_a_color_for_each_language() {
    let app = new_server();
    let change = |body: Value| call(&app, "PATCH", "/users/settings/language-colors", body);
    assert_eq!(change(json!({ "language": "ja", "color": "red" })).await, (200, json!({ "languageColors": { "ja": "red" } })));
    change(json!({ "language": "zh-TW", "color": "gold" })).await;
    assert_eq!(get(&app, "/users/me").await["settings"]["languageColors"], json!({ "ja": "red", "zh": "gold" }));
    for body in [json!({ "language": "ja", "color": "#ff0000" }), json!({ "color": "red" }), json!({ "language": "ja", "color": null })] {
        assert_eq!(change(body).await.0, 400);
    }
}
