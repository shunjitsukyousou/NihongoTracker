//! The order of the planned titles, and the title after a finished one.
use crate::common::{add, call, get, new_server};
use axum::Router;
use serde_json::{json, Value};

async fn plan(app: &Router, name: &str, status: &str) {
    // The order comes from the time of each plan, which has milliseconds.
    tokio::time::sleep(std::time::Duration::from_millis(2)).await;
    let (code, _) = call(app, "POST", "/users/media/status", json!({ "type": "vn", "mediaId": name, "status": status })).await;
    assert_eq!(code, 200);
}

async fn log(app: &Router, name: &str) {
    add(app, json!({ "type": "vn", "time": 30, "mediaId": name, "mediaData": { "contentTitleNative": name } })).await;
}

async fn report(app: &Router) -> (Vec<String>, Value) {
    let report = get(app, "/users/up-next").await;
    let names = report["titles"].as_array().unwrap().iter().map(|title| title["contentId"].as_str().unwrap().to_string());
    (names.collect(), report["finished"]["contentId"].clone())
}

/// The titles need a log first, so the server knows them. A log starts a title.
async fn planned(names: &[&str]) -> Router {
    let app = new_server();
    for name in names {
        log(&app, name).await;
        plan(&app, name, "planning").await;
    }
    app
}

fn order(names: &[&str]) -> Value {
    json!({ "titles": names.iter().map(|name| json!({ "type": "vn", "mediaId": name })).collect::<Vec<_>>() })
}

#[tokio::test]
async fn keeps_the_order_of_the_planned_titles() {
    let app = planned(&["v1", "v2", "v3"]).await;
    assert_eq!(report(&app).await.0, ["v1", "v2", "v3"], "the oldest plan is first");
    assert_eq!(call(&app, "PUT", "/users/up-next", json!({})).await.0, 400);
    let (code, _) = call(&app, "PUT", "/users/up-next", order(&["v3", "v9", "v1", "v2"])).await;
    assert_eq!((code, report(&app).await.0), (200, vec!["v3".into(), "v1".into(), "v2".into()]));

    log(&app, "v4").await;
    plan(&app, "v4", "planning").await;
    plan(&app, "v3", "dropped").await;
    assert_eq!(report(&app).await.0, ["v1", "v2", "v4"]);
    plan(&app, "v3", "planning").await;
    assert_eq!(report(&app).await.0, ["v1", "v2", "v4", "v3"], "a title that comes back is the last one");

    log(&app, "v1").await;
    assert_eq!(report(&app).await.0, ["v2", "v4", "v3"], "a log starts a planned title");
    assert_eq!(get(&app, "/media/vn/v1?username=learner").await["mediaStatus"], "in_progress");
}

#[tokio::test]
async fn suggests_a_title_after_a_finished_one() {
    let app = planned(&["v1", "v2", "v3"]).await;
    assert_eq!(report(&app).await.1, Value::Null);
    plan(&app, "v1", "completed").await;
    assert_eq!(report(&app).await.1, "v1");
    plan(&app, "v2", "in_progress").await;
    assert_eq!(report(&app).await.1, Value::Null, "the owner started another title");
    plan(&app, "v2", "completed").await;
    assert_eq!(report(&app).await.1, "v2");

    assert_eq!(call(&app, "POST", "/users/up-next/skip", json!({})).await.0, 204);
    assert_eq!(report(&app).await.1, Value::Null);
    plan(&app, "v3", "completed").await;
    assert_eq!(report(&app).await.1, "v3", "the next finished title asks again");

    let old = json!({ "type": "vn", "mediaId": "v3", "status": "completed", "completedAt": "2020-01-01T00:00:00Z" });
    call(&app, "POST", "/users/media/status", old).await;
    assert_eq!(report(&app).await.1, Value::Null, "the owner skipped the title before it");
}
