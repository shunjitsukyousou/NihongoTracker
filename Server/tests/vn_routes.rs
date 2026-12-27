//! Routes and endings that the owner adds to a VN, and the route of a VN log.

use axum::Router;
use crate::common::sources::Sources;
use crate::common::{add, call, get, server_with};
use nihongotracker::store::Store;
use serde_json::{json, Value};

/// The fake sources answer while their value lives.
async fn online() -> (Sources, Router) {
    let (sources, config) = Sources::start().await;
    (sources, server_with(Store::in_memory().unwrap(), config))
}

async fn new_route(app: &Router, body: Value) -> String {
    let (status, result) = call(app, "POST", "/vn-routes/media/v1", body).await;
    assert_eq!(status, 200, "{result}");
    result["routeId"].as_str().unwrap().to_string()
}

fn route<'a>(list: &'a Value, id: &str) -> &'a Value {
    list["routes"].as_array().unwrap().iter().find(|route| route["_id"] == id).unwrap()
}

#[tokio::test]
async fn keeps_routes_and_counts_their_logs() {
    let (_sources, app) = online().await;
    let common = new_route(&app, json!({ "type": "common" })).await;
    let a = new_route(&app, json!({ "name": "A", "characterId": "c9", "type": "main" })).await;
    let list = get(&app, "/vn-routes/media/v1").await;
    assert_eq!((&route(&list, &common)["name"], &route(&list, &a)["characterId"]), (&json!("Common route"), &json!("c9")));
    assert_eq!(route(&list, &a)["stats"], Value::Null);

    let again = new_route(&app, json!({ "name": "ａ", "type": "other", "reuseExisting": true })).await;
    assert_eq!(again, a, "the same name in another width is the same route");
    let (status, error) = call(&app, "POST", "/vn-routes/media/v1", json!({ "name": "a", "type": "main" })).await;
    assert_eq!((status, &error["code"]), (409, &json!("vnRoute.exists")));
    let bad = call(&app, "POST", "/vn-routes/media/v1", json!({ "name": "C", "characterId": "c404", "type": "main" })).await;
    assert_eq!(bad.1["code"], "vnRoute.invalidCharacter");

    let log = add(&app, json!({ "type": "vn", "time": 60, "chars": 9000, "mediaId": "v1", "vnRoute": a })).await;
    add(&app, json!({ "type": "vn", "time": 30, "chars": 3000, "mediaId": "v1", "vnRoute": a })).await;
    let list = get(&app, "/vn-routes/media/v1").await;
    assert_eq!(route(&list, &a)["stats"], json!({ "chars": 12000, "time": 90, "logs": 2 }));
    assert_eq!(list["myLastRouteId"], json!(a));

    let path = format!("/vn-routes/{a}");
    let (_, list) = call(&app, "PATCH", &path, json!({ "name": "A's route", "type": "true", "spoiler": 1 })).await;
    assert_eq!((&route(&list, &a)["type"], &route(&list, &a)["spoiler"]), (&json!("true"), &json!(1)));
    let (_, list) = call(&app, "PUT", &format!("{path}/completion"), json!({})).await;
    assert_eq!(route(&list, &a)["completedByMe"], true);
    let (_, list) = call(&app, "DELETE", &format!("{path}/completion"), json!({})).await;
    assert_eq!(route(&list, &a)["completedByMe"], false);

    // A log that moves to another title loses the route.
    let log_path = format!("/logs/{}", log["_id"].as_str().unwrap());
    let (_, moved) = call(&app, "PATCH", &log_path, json!({ "mediaId": "v2" })).await;
    assert!(moved.get("vnRoute").is_none(), "{moved}");

    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 200);
    let logs = get(&app, "/users/learner/logs").await;
    assert!(logs.as_array().unwrap().iter().all(|log| log.get("vnRoute").is_none()), "deleting a route clears its logs");
    assert_eq!(get(&app, "/vn-routes/media/v1").await["myLastRouteId"], Value::Null);
}

#[tokio::test]
async fn refuses_a_route_of_another_title() {
    let (_sources, app) = online().await;
    let a = new_route(&app, json!({ "name": "A", "type": "main" })).await;
    let (status, error) = call(&app, "POST", "/logs", json!({ "type": "vn", "time": 10, "mediaId": "v2", "vnRoute": a })).await;
    assert_eq!((status, &error["code"]), (400, &json!("vnRoute.invalidForLog")));
    let (status, error) = call(&app, "POST", "/logs", json!({ "type": "game", "time": 10, "mediaId": "v1", "vnRoute": a })).await;
    assert_eq!((status, &error["code"]), (400, &json!("vnRoute.invalidForLog")));
    let missing = call(&app, "POST", "/vn-routes/media/v404", json!({ "name": "A", "type": "main" })).await;
    assert_eq!(missing.1["code"], "vnRoute.mediaNotFound");
}

#[tokio::test]
async fn groups_endings_by_character() {
    let (_sources, app) = online().await;
    let a = new_route(&app, json!({ "name": "A", "characterId": "c9", "type": "main" })).await;
    let add_ending = |body: Value| {
        let app = app.clone();
        async move { call(&app, "POST", "/vn-routes/media/v1/endings", body).await }
    };
    add_ending(json!({ "name": "Bad end", "kind": "bad", "characterId": "c9" })).await;
    let (_, result) = add_ending(json!({ "name": "Happy end", "kind": "good", "characterId": "c9" })).await;
    add_ending(json!({ "name": "Epilogue", "kind": "true" })).await;
    let (status, error) = add_ending(json!({ "name": "happy  END", "kind": "good", "characterId": "c9" })).await;
    assert_eq!((status, &error["code"]), (409, &json!("vnEnding.exists")));
    assert_eq!(add_ending(json!({ "name": "X", "kind": "best" })).await.1["code"], "vnEnding.invalidKind");

    let endings = get(&app, "/vn-routes/media/v1/endings").await;
    assert_eq!(endings["total"], 3);
    let first = &endings["groups"][0];
    assert_eq!((&first["characterId"], &first["counts"]["bad"], &first["counts"]["good"]), (&json!("c9"), &json!(1), &json!(1)));
    let names: Vec<&str> = first["endings"].as_array().unwrap().iter().map(|ending| ending["name"].as_str().unwrap()).collect();
    assert_eq!(names, ["Bad end", "Happy end"], "endings keep the order of entry");
    assert_eq!((&first["endings"][0]["route"], &first["endings"][0]["spoiler"]), (&json!(a), &json!(2)));
    assert_eq!(endings["groups"][1]["characterId"], Value::Null, "endings without a character come last");

    call(&app, "DELETE", &format!("/vn-routes/{a}"), json!({})).await;
    assert_eq!(get(&app, "/vn-routes/media/v1/endings").await["groups"][0]["endings"][0]["route"], Value::Null);
    let id = result["endingId"].as_str().unwrap();
    assert_eq!(call(&app, "DELETE", &format!("/vn-routes/endings/{id}"), json!({})).await.0, 200);
    assert_eq!(get(&app, "/vn-routes/media/v1/endings").await["total"], 2);
}

#[tokio::test]
async fn keeps_the_order_to_play() {
    let (_sources, app) = online().await;
    let mut ids = Vec::new();
    for name in ["A", "B", "C"] {
        ids.push(new_route(&app, json!({ "name": name, "type": "main" })).await);
    }
    let [a, b, c] = [&ids[0], &ids[1], &ids[2]];
    let names = |list: &Value| -> Vec<String> {
        list["routes"].as_array().unwrap().iter().map(|route| route["name"].as_str().unwrap().into()).collect()
    };
    let list = get(&app, "/vn-routes/media/v1").await;
    assert_eq!((names(&list), &list["nextRouteId"]), (vec!["A".into(), "B".into(), "C".into()], &json!(a)));

    let path = "/vn-routes/media/v1/order";
    let (status, list) = call(&app, "PUT", path, json!({ "routes": [c, a, b] })).await;
    assert_eq!((status, names(&list), &list["nextRouteId"]), (200, vec!["C".into(), "A".into(), "B".into()], &json!(c)));
    let (_, list) = call(&app, "PUT", &format!("/vn-routes/{c}/completion"), json!({})).await;
    assert_eq!(list["nextRouteId"], json!(a));

    for wrong in [json!([c, a]), json!([c, a, a]), json!([c, a, "x"]), json!(null)] {
        let (status, error) = call(&app, "PUT", path, json!({ "routes": wrong })).await;
        assert_eq!((status, &error["code"]), (409, &json!("vnRoute.orderChanged")));
    }
    new_route(&app, json!({ "name": "D", "type": "main" })).await;
    assert_eq!(names(&get(&app, "/vn-routes/media/v1").await), ["C", "A", "B", "D"], "a new route comes last");
    for id in [a, b] {
        call(&app, "PUT", &format!("/vn-routes/{id}/completion"), json!({})).await;
    }
    assert_eq!(call(&app, "DELETE", &format!("/vn-routes/{c}"), json!({})).await.0, 200);
    let list = get(&app, "/vn-routes/media/v1").await;
    assert_eq!((names(&list), &list["nextRouteId"]), (vec!["A".into(), "B".into(), "D".into()], &list["routes"][2]["_id"]));
}

#[tokio::test]
async fn links_routes_without_a_loop() {
    let (_sources, app) = online().await;
    let mut ids = Vec::new();
    for name in ["True", "Common", "Yuki"] {
        ids.push(new_route(&app, json!({ "name": name, "type": "main" })).await);
    }
    let [end, common, yuki] = [&ids[0], &ids[1], &ids[2]];
    let link = |id: &String, after: Value| {
        let (app, path) = (app.clone(), format!("/vn-routes/{id}"));
        async move { call(&app, "PATCH", &path, json!({ "after": after })).await }
    };
    link(yuki, json!([common])).await;
    let (status, list) = link(end, json!([yuki, yuki])).await;
    assert_eq!((status, &route(&list, end)["after"]), (200, &json!([yuki])));
    assert_eq!(list["nextRouteId"], json!(common), "the first route in the order is not open yet");
    for (id, after, code) in [
        (common, json!([end]), "vnRoute.loop"),
        (common, json!([common]), "vnRoute.loop"),
        (common, json!(["x"]), "vnRoute.invalidLink"),
        (common, json!("x"), "vnRoute.invalidLink"),
    ] {
        let (status, error) = link(id, after).await;
        assert_eq!((status, &error["code"]), (400, &json!(code)));
    }
    let (_, list) = call(&app, "PATCH", &format!("/vn-routes/{yuki}"), json!({ "name": "Yuki 2" })).await;
    assert_eq!(route(&list, yuki)["after"], json!([common]), "another change keeps the links");

    assert_eq!(call(&app, "DELETE", &format!("/vn-routes/{yuki}"), json!({})).await.0, 200);
    let list = get(&app, "/vn-routes/media/v1").await;
    assert_eq!((&route(&list, end)["after"], &list["nextRouteId"]), (&json!([]), &json!(end)));
}
