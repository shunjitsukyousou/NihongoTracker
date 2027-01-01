//! The pages of the notebook, and the mentions in the texts of both sides.
use serde_json::{json, Value};

use crate::common::{add, call, encode, get, new_server};

async fn own_title(server: &axum::Router, name: &str) -> String {
    let (status, title) = call(server, "POST", "/own-titles", json!({ "type": "vn", "name": name })).await;
    assert_eq!(status, 200, "{title}");
    title["contentId"].as_str().unwrap().to_string()
}

async fn page(server: &axum::Router, body: Value) -> String {
    let (status, page) = call(server, "POST", "/notes/pages", body).await;
    assert_eq!(status, 201, "{page}");
    page["_id"].as_str().unwrap().to_string()
}

fn names(items: &Value) -> Vec<&str> {
    items.as_array().unwrap().iter().filter_map(|item| item["name"].as_str()).collect()
}

#[tokio::test]
async fn keeps_the_pages_of_a_title() {
    let server = new_server();
    let vn = own_title(&server, "潮待ちの灯台").await;
    let place = format!("/notes/pages?type=vn&mediaId={vn}");
    assert_eq!(get(&server, &place).await, json!([]));
    let body = json!({ "type": "vn", "mediaId": vn, "category": "character", "name": " 汐見  [凪] ", "names": ["なぎ", "", "なぎ"] });
    let id = page(&server, body).await;
    let own = format!("/notes/pages/{id}");
    let saved = get(&server, &own).await;
    assert_eq!((&saved["name"], &saved["names"], &saved["text"]), (&json!("汐見 凪"), &json!(["なぎ"]), &json!("")));
    assert_eq!(saved["media"]["title"]["contentTitleNative"], "潮待ちの灯台");

    let (_, changed) = call(&server, "PATCH", &own, json!({ "text": " The narrator. " })).await;
    assert_eq!((&changed["text"], &changed["names"]), (&json!("The narrator."), &json!(["なぎ"])), "a missing field stays");
    for (body, code) in [
        (json!({ "name": " " }), "notePage.nameRequired"),
        (json!({ "name": "あ".repeat(201) }), "notePage.tooLong"),
        (json!({ "text": "あ".repeat(20_001) }), "notePage.tooLong"),
        (json!({ "names": (0..21).map(|name| name.to_string()).collect::<Vec<_>>() }), "notePage.tooManyNames"),
        (json!({ "category": "theorem" }), "common.validationError"),
    ] {
        assert_eq!(call(&server, "PATCH", &own, body).await.1["code"], code);
    }
    assert_eq!(call(&server, "DELETE", &format!("/own-titles/{vn}"), json!({})).await.1["code"], "ownTitle.hasPages");
    assert_eq!(names(&get(&server, &place).await), ["汐見 凪"]);
    assert_eq!(get(&server, "/notes/categories").await, json!({ &id: "character" }));
    assert_eq!(call(&server, "DELETE", &own, json!({})).await.0, 204);
    assert_eq!(call(&server, "GET", &own, json!({})).await.1["code"], "notePage.notFound");
    assert_eq!(call(&server, "DELETE", &format!("/own-titles/{vn}"), json!({})).await.0, 204);
    assert_eq!(call(&server, "POST", "/notes/pages", json!({ "type": "vn", "category": "note", "name": "a" })).await.0, 400);
}

#[tokio::test]
async fn suggests_only_the_pages_of_one_notebook() {
    let server = new_server();
    let (one, two) = (own_title(&server, "一").await, own_title(&server, "二").await);
    page(&server, json!({ "type": "vn", "mediaId": one, "category": "character", "name": "汐見 凪", "names": ["ナギ"] })).await;
    page(&server, json!({ "type": "vn", "mediaId": two, "category": "character", "name": "なぎさ" })).await;
    page(&server, json!({ "type": "stem", "category": "mistake", "name": "Sign of the chain rule" })).await;
    let find = |vn: &str, text: &str| format!("/notes/find?type=vn&mediaId={vn}&search={}", encode(text));
    assert_eq!(names(&get(&server, &find(&one, "なぎ")).await), ["汐見 凪"], "the other title does not show");
    assert_eq!(names(&get(&server, &find(&one, "")).await), ["汐見 凪"]);
    assert_eq!(get(&server, &find(&one, "!?")).await, json!([]));
    assert_eq!(get(&server, &find(&one, "chain rule")).await, json!([]), "STEM needs its own search");
    let found = get(&server, "/notes/find?type=stem&search=chain%20rule").await;
    assert_eq!(names(&found)[..2], ["Sign of the chain rule", "Chain rule"]);
    assert_eq!((&found[1]["kind"], &found[1]["path"][0]), (&json!("topic"), &json!("Math")));
    let chinese = get(&server, &format!("/notes/find?type=stem&search={}", encode("链式法则"))).await;
    assert!(names(&chinese).contains(&"Chain rule"), "{chinese}");
}

#[tokio::test]
async fn finds_the_mentions_on_both_sides_and_in_all_titles() {
    let server = new_server();
    let (one, two) = (own_title(&server, "一").await, own_title(&server, "二").await);
    let nagi = page(&server, json!({ "type": "vn", "mediaId": one, "category": "character", "name": "凪" })).await;
    let topics = get(&server, "/notes/find?type=stem&search=chain%20rule").await;
    let chain = topics[0]["id"].as_str().unwrap().to_string();
    let mention = format!("[[note:{nagi}|凪]]");

    let text = format!("Like {mention} and [[topic:{chain}|the chain rule]].");
    page(&server, json!({ "type": "vn", "mediaId": two, "category": "theory", "name": "Same person", "text": text })).await;
    for (day, description) in [("2026-12-27", format!("Later {mention}")), ("2026-12-20", format!("First {mention} {mention}")), ("2026-12-21", "凪".into())] {
        add(&server, json!({ "type": "vn", "mediaId": one, "time": 30, "date": day, "description": description })).await;
    }
    let (status, log) = call(&server, "POST", "/stem/logs", json!({ "minutes": 20, "topics": [chain], "note": format!("Saw {mention}"), "date": "2026-12-25T12:00:00Z" })).await;
    assert!(status < 300, "{log}");
    call(&server, "PUT", &format!("/stem/topics/{chain}/note"), json!({ "text": format!("See {mention}") })).await;

    let found = get(&server, &format!("/notes/mentioned-in/note/{nagi}")).await;
    let dated: Vec<_> = found["dated"].as_array().unwrap().iter().map(|item| (item["source"].as_str().unwrap(), &item["date"].as_str().unwrap()[..10])).collect();
    assert_eq!(dated, [("log", "2026-12-20"), ("stemLog", "2026-12-25"), ("log", "2026-12-27")], "{found}");
    assert_eq!(found["dated"][0]["media"]["contentId"], json!(one));
    assert_eq!(names(&found["pages"]), ["Chain rule", "Same person"]);

    let card = get(&server, &format!("/notes/card/note/{nagi}")).await;
    assert_eq!((&card["name"], &card["mentions"], &card["text"]), (&json!("凪"), &json!(5), &json!("")));
    let card = get(&server, &format!("/notes/card/topic/{chain}")).await;
    assert_eq!((&card["text"], &card["mentions"]), (&json!("See 凪"), &json!(1)), "the preview shows the words of a mention");

    call(&server, "PATCH", &format!("/notes/pages/{nagi}"), json!({ "name": "汐見 凪" })).await;
    assert_eq!(get(&server, &format!("/notes/card/note/{nagi}")).await["mentions"], 5, "a new name keeps the mentions");
    call(&server, "DELETE", &format!("/notes/pages/{nagi}"), json!({})).await;
    assert_eq!(call(&server, "GET", &format!("/notes/card/note/{nagi}"), json!({})).await.0, 404);
    assert_eq!(call(&server, "GET", "/notes/card/topic/nothing", json!({})).await.0, 404);
}
