//! A STEM server without a network port, and the requests to it.
#![allow(dead_code)]
use axum::body::Body;
use axum::http::Request;
use axum::Router;
use http_body_util::BodyExt;
use nihongotracker_stem::{router, Stem, Store};
use serde_json::{json, Value};
use tower::ServiceExt;

/// One computer: its store and its server.
pub struct Computer {
    pub stem: Stem,
    pub app: Router,
}

pub fn computer() -> Computer {
    with(Store::in_memory().unwrap())
}

pub fn with(store: Store) -> Computer {
    let stem = Stem::new(store);
    Computer { app: router(stem.clone()), stem }
}

impl Computer {
    pub async fn send(&self, method: &str, path: &str, key: Option<&str>, body: Value) -> (u16, Value) {
        self.send_late(method, path, key, None, body).await
    }

    /// Sends a change that the user made some minutes ago on a phone.
    pub async fn send_late(&self, method: &str, path: &str, key: Option<&str>, minutes: Option<i64>, body: Value) -> (u16, Value) {
        let mut request = Request::builder().method(method).uri(path).header("content-type", "application/json");
        if let Some(key) = key {
            request = request.header("idempotency-key", key);
        }
        if let Some(minutes) = minutes {
            request = request.header("x-change-age", minutes * 60_000);
        }
        let response = self.app.clone().oneshot(request.body(Body::from(body.to_string())).unwrap()).await.unwrap();
        let status = response.status().as_u16();
        let bytes = response.into_body().collect().await.unwrap().to_bytes();
        (status, if bytes.is_empty() { Value::Null } else { serde_json::from_slice(&bytes).unwrap() })
    }

    pub async fn call(&self, method: &str, path: &str, body: Value) -> Value {
        let (status, answer) = self.send(method, path, None, body).await;
        assert!(status < 300, "{method} {path}: {status} {answer}");
        answer
    }

    pub async fn get(&self, path: &str) -> Value {
        self.call("GET", path, json!({})).await
    }

    /// The status and the code of a request that must fail.
    pub async fn fails(&self, method: &str, path: &str, body: Value) -> (u16, String) {
        let (status, answer) = self.send(method, path, None, body).await;
        assert!(status >= 400, "{method} {path}: {status} {answer}");
        (status, answer["code"].as_str().unwrap().into())
    }

    /// The ID of a topic by its path, such as `Math/Algebra`.
    pub async fn topic(&self, path: &str) -> String {
        let topics = self.get("/topics").await;
        let mut parent: Option<String> = None;
        for name in path.split('/') {
            let found = topics.as_array().unwrap().iter().find(|topic| {
                let parents = topic["parents"].as_array().unwrap();
                topic["name"] == name && parent.as_ref().map_or(parents.is_empty(), |id| parents.contains(&json!(id)))
            });
            parent = Some(found.unwrap_or_else(|| panic!("no topic {path}"))["_id"].as_str().unwrap().into());
        }
        parent.unwrap()
    }

    pub async fn add_topic(&self, name: &str, parents: &[&str]) -> String {
        id(&self.call("POST", "/topics", json!({ "name": name, "parents": parents })).await)
    }

    pub async fn add_book(&self, topics: &[&str]) -> String {
        let book = json!({ "kind": "textbook", "title": "Concrete Mathematics", "level": 3, "topics": topics });
        id(&self.call("POST", "/resources", book).await)
    }

    pub async fn add_section(&self, book: &str, name: &str) -> String {
        let answer = self.call("POST", &format!("/resources/{book}/sections"), json!({ "name": name })).await;
        answer["sectionId"].as_str().unwrap().into()
    }
}

pub fn id(record: &Value) -> String {
    record["_id"].as_str().unwrap().into()
}

pub fn names(list: &Value, field: &str) -> Vec<String> {
    list.as_array().unwrap().iter().map(|item| item[field].as_str().unwrap().into()).collect()
}
