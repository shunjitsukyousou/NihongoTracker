//! A server without a network port, and the requests to it.
#![allow(dead_code)]
pub mod sources;

use axum::body::Body;
use axum::http::Request;
use axum::Router;
use http_body_util::BodyExt;
use nihongotracker::api::{router, App};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::log::new_id;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use nihongotracker::user::ensure_owner;
use serde_json::Value;
use tower::ServiceExt;

pub fn app_with(mut store: Store, sources: Config, catalogue: Catalogue) -> App {
    ensure_owner(&mut store, None).unwrap();
    let uploads = std::env::temp_dir().join("nihongotracker-tests").join(new_id());
    App::new(store, uploads, sources, catalogue)
}

pub fn server_with(store: Store, sources: Config) -> Router {
    router(app_with(store, sources, Catalogue::in_memory()), None)
}

/// A server that cannot reach the media sources.
pub fn server(store: Store) -> Router {
    server_with(store, Config::default())
}

pub fn new_server() -> Router {
    server(Store::in_memory().unwrap())
}

pub async fn send(app: &Router, request: Request<Body>) -> (u16, Value) {
    let response = app.clone().oneshot(request).await.unwrap();
    let status = response.status().as_u16();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    (status, if bytes.is_empty() { Value::Null } else { serde_json::from_slice(&bytes).unwrap() })
}

pub async fn call(app: &Router, method: &str, path: &str, body: Value) -> (u16, Value) {
    let request = Request::builder().method(method).uri(format!("/api{path}")).header("content-type", "application/json");
    send(app, request.body(Body::from(body.to_string())).unwrap()).await
}

pub async fn get(app: &Router, path: &str) -> Value {
    let (status, body) = send(app, Request::get(format!("/api{path}")).body(Body::empty()).unwrap()).await;
    assert_eq!(status, 200, "{path}: {body}");
    body
}

/// A text for the query of an address.
pub fn encode(text: &str) -> String {
    form_urlencoded::byte_serialize(text.as_bytes()).collect()
}

pub async fn add(app: &Router, body: Value) -> Value {
    let (status, log) = call(app, "POST", "/logs", body).await;
    assert_eq!(status, 200, "{log}");
    log
}
