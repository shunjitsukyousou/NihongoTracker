//! The pages of the notebook, and the mentions in the texts of both sides.
use serde_json::{json, Value};

use nihongotracker::store::Store;

use crate::common::sources::Sources;
use crate::common::{add, call, encode, get, new_server, server_with};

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
    assert_eq!(get(&server, "/notes/colors").await, json!({ &id: "primary" }));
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
    assert_eq!(names(&get(&server, &find(&one, "なぎ")).await["pages"]), ["汐見 凪"], "the other title does not show");
    assert_eq!(names(&get(&server, &find(&one, "")).await["pages"]), ["汐見 凪"]);
    assert_eq!(get(&server, &find(&one, "!?")).await["pages"], json!([]));
    assert_eq!(get(&server, &find(&one, "chain rule")).await["pages"], json!([]), "STEM needs its own search");
    let found = get(&server, "/notes/find?type=stem&search=chain%20rule").await["pages"].clone();
    assert_eq!(names(&found)[..2], ["Sign of the chain rule", "Chain rule"]);
    assert_eq!((&found[1]["kind"], &found[1]["path"][0]), (&json!("topic"), &json!("Math")));
    let chinese = get(&server, &format!("/notes/find?type=stem&search={}", encode("链式法则"))).await;
    assert!(names(&chinese["pages"]).contains(&"Chain rule"), "{chinese}");
}

#[tokio::test]
async fn finds_the_mentions_on_both_sides_and_in_all_titles() {
    let server = new_server();
    let (one, two) = (own_title(&server, "一").await, own_title(&server, "二").await);
    let nagi = page(&server, json!({ "type": "vn", "mediaId": one, "category": "character", "name": "凪" })).await;
    let topics = get(&server, "/notes/find?type=stem&search=chain%20rule").await;
    let chain = topics["pages"][0]["id"].as_str().unwrap().to_string();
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

#[tokio::test]
async fn has_a_switch_and_own_categories_for_each_title() {
    let server = new_server();
    let vn = own_title(&server, "潮待ちの灯台").await;
    let place = format!("/notes/notebook?type=vn&mediaId={vn}");
    let first = get(&server, &place).await;
    assert_eq!((&first["isOn"], names(&first["categories"])), (&json!(false), vec!["Characters", "Places", "Glossary", "Events", "Theories", "Notes"]));
    let id = page(&server, json!({ "type": "vn", "mediaId": vn, "category": "place", "name": "灯台" })).await;
    assert_eq!(get(&server, &place).await["isOn"], true, "a title with pages has its notes on");

    let change = |fields: Value| {
        let mut body = json!({ "type": "vn", "mediaId": vn });
        body.as_object_mut().unwrap().extend(fields.as_object().unwrap().clone());
        body
    };
    let own = json!([{ "id": "character", "name": "People", "color": "success" }, { "name": " Factions ", "color": "error" }]);
    let (_, changed) = call(&server, "PATCH", "/notes/notebook", change(json!({ "isOn": false, "categories": own }))).await;
    assert_eq!((&changed["isOn"], names(&changed["categories"])), (&json!(false), vec!["People", "Factions"]));
    let gone = get(&server, &format!("/notes/pages/{id}")).await;
    assert_eq!((&gone["category"], &gone["name"]), (&json!(null), &json!("灯台")), "the page stays without its category");
    assert_eq!(get(&server, "/notes/colors").await[&id], "neutral");
    let factions = changed["categories"][1]["id"].clone();
    let (_, moved) = call(&server, "PATCH", &format!("/notes/pages/{id}"), json!({ "category": factions })).await;
    assert_eq!(moved["category"]["name"], "Factions");
    for wrong in [json!([{ "name": " ", "color": "info" }]), json!([{ "name": "a", "color": "red" }]), json!("a")] {
        assert_eq!(call(&server, "PATCH", "/notes/notebook", change(json!({ "categories": wrong }))).await.0, 400);
    }

    assert_eq!(call(&server, "PUT", "/notes/draft", change(json!({ "text": "Met 灯子 " }))).await.0, 204);
    let (_, on) = call(&server, "PATCH", "/notes/notebook", change(json!({ "isOn": true }))).await;
    assert_eq!((&on["draft"], names(&on["categories"])), (&json!("Met 灯子 "), vec!["People", "Factions"]));
    call(&server, "PUT", "/notes/draft", change(json!({ "text": " " }))).await;
    assert_eq!(get(&server, &place).await["draft"], "");
}

#[tokio::test]
async fn suggests_connected_titles_and_named_ones() {
    let server = new_server();
    let (one, two, three) = (own_title(&server, "潮待ちの灯台").await, own_title(&server, "Fate/stay day").await, own_title(&server, "空の詩").await);
    for (vn, name) in [(&one, "先生"), (&two, "先生"), (&three, "先生")] {
        page(&server, json!({ "type": "vn", "mediaId": vn, "category": "character", "name": name })).await;
    }
    let owners = |found: &Value| -> Vec<String> {
        found["pages"].as_array().unwrap().iter().map(|page| page["mediaId"].as_str().unwrap().to_string()).collect()
    };
    let find = |vn: &str, text: &str| format!("/notes/find?type=vn&mediaId={vn}&search={}", encode(text));
    assert_eq!(owners(&get(&server, &find(&one, "先生")).await), std::slice::from_ref(&one));

    let connection = json!({ "type": "vn", "mediaId": one, "other": { "type": "vn", "mediaId": two } });
    let (_, notebook) = call(&server, "POST", "/notes/connections", connection.clone()).await;
    assert_eq!((&notebook["connected"][0]["mediaId"], &notebook["connected"][0]["pages"]), (&json!(two), &json!(1)));
    assert_eq!(owners(&get(&server, &find(&one, "先生")).await), [one.clone(), two.clone()]);
    assert_eq!(owners(&get(&server, &find(&two, "先生")).await), [two.clone(), one.clone()], "it works in both directions");
    assert_eq!(get(&server, &find(&one, "先生")).await["pages"][1]["category"]["name"], "Characters");

    // The name of a title can have a slash too.
    assert_eq!(get(&server, &find(&one, "fate/stay")).await["titles"][0]["contentId"], json!(two));
    for text in ["空の詩/先", "空の／", "Fate/stay day/先生"] {
        let owner = if text.starts_with('空') { &three } else { &two };
        assert_eq!(owners(&get(&server, &find(&one, text)).await)[0], *owner, "{text}");
    }

    let mut off = connection;
    off["isConnected"] = json!(false);
    call(&server, "POST", "/notes/connections", off.clone()).await;
    assert_eq!(owners(&get(&server, &find(&one, "先生")).await), std::slice::from_ref(&one));
    off["other"]["mediaId"] = json!(one);
    assert_eq!(call(&server, "POST", "/notes/connections", off).await.0, 400);

    // The titles of one series are connected without a choice.
    call(&server, "POST", &format!("/series/vn/{one}/titles"), json!({ "type": "vn", "mediaId": three })).await;
    let notebook = get(&server, &format!("/notes/notebook?type=vn&mediaId={one}")).await;
    assert_eq!((&notebook["connected"][0]["mediaId"], &notebook["connected"][0]["isSeries"]), (&json!(three), &json!(true)), "{notebook}");
    assert_eq!(owners(&get(&server, &find(&one, "先生")).await), [one, three]);
}

#[tokio::test]
async fn makes_a_page_of_a_character_without_its_description() {
    let (_sources, config) = Sources::start().await;
    let server = server_with(Store::in_memory().unwrap(), config);
    let body = json!({ "type": "anime", "mediaId": "1", "characterId": "ac11" });
    let (status, page) = call(&server, "POST", "/notes/characters", body.clone()).await;
    assert_eq!(status, 200, "{page}");
    assert_eq!((&page["name"], &page["category"]["id"], &page["text"]), (&json!("猫 11"), &json!("character"), &json!("")));
    assert!(page["image"].is_string() && page.get("description").is_none(), "{page}");
    assert_eq!(call(&server, "POST", "/notes/characters", body).await.1["_id"], page["_id"], "a second press gives the same page");
    let unknown = json!({ "type": "anime", "mediaId": "1", "characterId": "c0" });
    assert_eq!(call(&server, "POST", "/notes/characters", unknown).await.0, 404);
}

#[tokio::test]
async fn stem_has_one_notebook_with_own_categories_and_a_note() {
    let server = new_server();
    let place = "/notes/notebook?type=stem";
    let first = get(&server, place).await;
    assert_eq!((&first["isOn"], names(&first["categories"])), (&json!(true), vec!["Theorems", "Methods", "Mistakes", "Questions"]));
    let own = json!([{ "id": "mistake", "name": "Slips", "color": "error" }, { "name": "Proofs", "color": "info" }]);
    let (_, changed) = call(&server, "PATCH", "/notes/notebook", json!({ "type": "stem", "isOn": false, "categories": own })).await;
    assert_eq!((&changed["isOn"], names(&changed["categories"])), (&json!(true), vec!["Slips", "Proofs"]), "STEM has no switch");
    let proof = changed["categories"][1]["id"].clone();
    page(&server, json!({ "type": "stem", "category": proof, "name": "Irrational root" })).await;
    assert_eq!(get(&server, "/notes/pages?type=stem").await[0]["category"]["name"], "Proofs");

    let note = |text: &str| json!({ "type": "stem", "text": text });
    call(&server, "PUT", "/notes/draft", note("The chain rule")).await;
    call(&server, "PUT", "/notes/draft", note("The chain rule clicked")).await;
    call(&server, "POST", "/notes/draft/taken", note("The chain rule")).await;
    assert_eq!(get(&server, place).await["draft"], "The chain rule clicked", "a log took an older text");
    call(&server, "POST", "/notes/draft/taken", note("The chain rule clicked")).await;
    assert_eq!(get(&server, place).await["draft"], "");
}

#[tokio::test]
async fn keeps_the_state_of_a_theory() {
    let server = new_server();
    let vn = own_title(&server, "潮待ちの灯台").await;
    let id = page(&server, json!({ "type": "vn", "mediaId": vn, "category": "theory", "name": "Same person" })).await;
    let place = page(&server, json!({ "type": "vn", "mediaId": vn, "category": "place", "name": "灯台" })).await;
    let own = format!("/notes/pages/{id}");
    assert_eq!(get(&server, &own).await["state"], "open", "a new theory is open");
    assert_eq!(get(&server, &format!("/notes/pages/{place}")).await["state"], json!(null));

    let (_, confirmed) = call(&server, "PATCH", &own, json!({ "state": "confirmed" })).await;
    assert!(confirmed["state"] == "confirmed" && confirmed["settledAt"].is_string(), "{confirmed}");
    let (_, edited) = call(&server, "PATCH", &own, json!({ "state": "confirmed", "text": "Chapter 4" })).await;
    assert_eq!(edited["settledAt"], confirmed["settledAt"], "the same state keeps its date");
    assert_eq!(get(&server, &format!("/notes/card/note/{id}")).await["state"], "confirmed");
    assert_eq!(call(&server, "PATCH", &own, json!({ "state": "maybe" })).await.0, 400);

    assert_eq!(call(&server, "PATCH", &own, json!({ "category": "event" })).await.1["state"], json!(null));
    assert_eq!(call(&server, "PATCH", &own, json!({ "category": "theory" })).await.1["state"], "confirmed", "the state comes back");
    let (_, open) = call(&server, "PATCH", &own, json!({ "state": "open" })).await;
    assert_eq!((&open["state"], &open["settledAt"]), (&json!("open"), &json!(null)));
}

#[tokio::test]
async fn finds_the_mentions_in_the_notes_of_saved_lines() {
    let server = new_server();
    let vn = own_title(&server, "潮待ちの灯台").await;
    let nagi = page(&server, json!({ "type": "vn", "mediaId": vn, "category": "character", "name": "凪" })).await;
    let note = format!("[[note:{nagi}|凪]] knows this already");
    let place = format!("/saved-lines/title/vn/{vn}");
    let (status, line) = call(&server, "POST", &place, json!({ "text": "空が青い。", "note": note })).await;
    assert_eq!(status, 201, "{line}");
    call(&server, "POST", &place, json!({ "text": "凪だ。", "note": "凪" })).await;
    let found = get(&server, &format!("/notes/mentioned-in/note/{nagi}")).await["dated"].clone();
    assert_eq!(found.as_array().unwrap().len(), 1, "{found}");
    assert_eq!((&found[0]["source"], &found[0]["line"], &found[0]["text"]), (&json!("savedLine"), &json!("空が青い。"), &json!(note)));
    assert_eq!((&found[0]["id"], &found[0]["media"]["contentId"]), (&line["_id"], &json!(vn)));
    assert_eq!(get(&server, &format!("/notes/card/note/{nagi}")).await["mentions"], 1);
}

#[tokio::test]
async fn keeps_a_text_that_an_open_form_replaced() {
    let server = new_server();
    let vn = own_title(&server, "潮待ちの灯台").await;
    let id = page(&server, json!({ "type": "vn", "mediaId": vn, "category": "character", "name": "凪", "text": "first" })).await;
    let own = format!("/notes/pages/{id}");
    let list = format!("/notes/copies?type=vn&mediaId={vn}");
    call(&server, "PATCH", &own, json!({ "text": "second", "textBefore": "first" })).await;
    assert_eq!(get(&server, &list).await, json!([]), "the form showed the text that it replaced");
    call(&server, "PATCH", &own, json!({ "text": "from the phone", "textBefore": "first" })).await;
    let found = get(&server, &list).await;
    assert_eq!((&found[0]["text"], &found[0]["name"], &found[0]["isGone"]), (&json!("second"), &json!("凪"), &json!(false)));

    let copy = format!("/notes/copies/{}", found[0]["_id"].as_str().unwrap());
    assert_eq!(call(&server, "POST", &format!("{copy}/restore"), json!({})).await.0, 204);
    assert_eq!(get(&server, &own).await["text"], "second");
    let found = get(&server, &list).await;
    assert_eq!(found[0]["text"], "from the phone", "a wrong press loses nothing");
    let copy = format!("/notes/copies/{}", found[0]["_id"].as_str().unwrap());
    assert_eq!(call(&server, "DELETE", &copy, json!({})).await.0, 204);
    assert_eq!(call(&server, "DELETE", &copy, json!({})).await.1["code"], "noteCopy.notFound");
    assert_eq!(get(&server, &list).await, json!([]));
}
