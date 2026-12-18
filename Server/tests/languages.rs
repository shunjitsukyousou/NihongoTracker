mod common;

use common::{add, call, get, new_server};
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
