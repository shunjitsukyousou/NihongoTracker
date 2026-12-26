//! The phone port, the pairing of phones, API keys, and the session that other programs share.
use std::net::Ipv4Addr;
use std::path::PathBuf;
use std::sync::{Arc, MutexGuard};
use std::time::Duration;

use axum::extract::{Path, Request, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use axum::{Extension, Json};
use serde_json::{json, Value};
use tokio::net::TcpListener;
use tokio::sync::oneshot;

use super::{App, Body, FromPhone, PhoneId};
use crate::error::{ApiError, Result};
use crate::languages;
use crate::store::{Change, Kind};
use crate::notifications::{self, New};
use crate::{devices, user};

/// The time between two tries to open the phone port.
const PORT_RETRY: Duration = Duration::from_secs(20);
/// The cookie with the token of a paired phone. Scripts of the page cannot read it.
const COOKIE: &str = "nihongotracker_phone";
/// Browsers keep no cookie for longer than 400 days, so each start of the app on the phone sends it again.
const COOKIE_DAYS: u32 = 400;
/// The kind of the notification about a phone port that does not open.
const PORT_PROBLEM: &str = "phone_port";

/// The running server for phones.
pub struct PhoneServer {
    port: u16,
    stop: oneshot::Sender<()>,
}

fn not_paired() -> ApiError {
    ApiError::new("auth.invalidToken", 401, "This phone is not connected to the computer")
}

fn token(headers: &HeaderMap) -> Option<&str> {
    let cookies = headers.get_all(header::COOKIE).iter().filter_map(|value| value.to_str().ok());
    cookies.flat_map(|text| text.split(';')).find_map(|cookie| {
        cookie.trim().strip_prefix(COOKIE)?.strip_prefix('=').filter(|token| !token.is_empty())
    })
}

/// `SameSite=Strict` keeps the pages of other sites from using the token.
fn cookie(token: &str, days: u32) -> Option<HeaderValue> {
    let seconds = days * 24 * 60 * 60;
    HeaderValue::from_str(&format!("{COOKIE}={token}; Path=/; Max-Age={seconds}; HttpOnly; SameSite=Strict")).ok()
}

fn with_cookie(mut response: Response, token: &str, days: u32) -> Response {
    if let Some(cookie) = cookie(token, days) {
        response.headers_mut().insert(header::SET_COOKIE, cookie);
    }
    response
}

/// A browser names the page that sends a change or opens a live room.
fn is_other_site(headers: &HeaderMap) -> bool {
    let text = |name| headers.get(name).and_then(|value| value.to_str().ok());
    let origin = text(header::ORIGIN).map(|origin| origin.split_once("://").map_or(origin, |(_, host)| host));
    origin.is_some_and(|origin| text(header::HOST) != Some(origin))
}

/// An API key lets another program use the account.
pub(super) fn has_key(app: &App, headers: &HeaderMap) -> bool {
    let key = headers.get("x-api-key").and_then(|key| key.to_str().ok());
    key.is_some_and(|key| devices::is_key(&mut app.store(), key))
}

/// Everybody in the network reaches the phone port, so all data needs the cookie of a paired phone
/// or an API key. The files of the frontend contain no data, and they show the form for the code.
pub(super) async fn only_paired(State(app): State<App>, mut request: Request, next: Next) -> Response {
    let path = request.uri().path().to_string();
    let is_in = |folder: &str| path.strip_prefix(folder).is_some_and(|rest| rest.is_empty() || rest.starts_with('/'));
    if !is_in("/api") && !is_in("/socket.io") {
        return next.run(request).await;
    }
    let has_key = has_key(&app, request.headers());
    // A program with a key has no page, and the browser extension has an address of its own.
    if !has_key && is_other_site(request.headers()) {
        return ApiError::new("auth.forbidden", 403, "This address cannot use the app").into_response();
    }
    let is_session = path == "/api/phone/session";
    // Only the computer itself connects and removes phones.
    if is_in("/api/phone") && !is_session {
        return ApiError::new("auth.forbidden", 403, "Use the computer for this change").into_response();
    }
    let token = token(request.headers()).map(str::to_string);
    let phone = token.as_deref().and_then(|token| devices::phone(&mut app.store(), token));
    if !is_session && phone.is_none() && !has_key {
        return not_paired().into_response();
    }
    request.extensions_mut().insert(FromPhone);
    let is_paired = phone.is_some();
    if let Some(id) = phone {
        request.extensions_mut().insert(PhoneId(id));
    }
    let response = next.run(request).await;
    match token.filter(|_| is_paired && path == "/api/users/me") {
        Some(token) => with_cookie(response, &token, COOKIE_DAYS),
        None => response,
    }
}

impl App {
    fn phone_server(&self) -> MutexGuard<'_, Option<PhoneServer>> {
        self.phone_server.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn phone_problem(&self) -> MutexGuard<'_, Option<String>> {
        self.phone_problem.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Sets the folder of the built frontend, which the phone port serves too.
    pub fn with_frontend(mut self, folder: Option<PathBuf>) -> Self {
        self.frontend = folder.map(Arc::new);
        self
    }

    fn allows_phones(&self) -> bool {
        self.store().documents(Kind::PhoneAccess).next().is_some()
    }

    /// Starts the phone port again after a restart of the computer. While another program uses the
    /// port, it tries again every `PORT_RETRY`.
    pub async fn resume_phone_access(&self) {
        if !self.allows_phones() || self.try_phone_port().await {
            return;
        }
        let app = self.clone();
        tokio::spawn(async move {
            let mut is_told = false;
            loop {
                tokio::time::sleep(PORT_RETRY).await;
                // The user can turn phones off, or the app can close, in the meantime.
                if app.phone_problem().is_none() || !app.allows_phones() || app.try_phone_port().await {
                    return;
                }
                // The first failure can come from the last run of the app, which still closes.
                if !is_told {
                    is_told = true;
                    app.tell_phone_problem();
                }
            }
        });
    }

    async fn try_phone_port(&self) -> bool {
        match self.open_phone_port().await {
            Ok(()) => {
                *self.phone_problem() = None;
                if let Err(error) = notifications::delete_of(&mut self.store(), PORT_PROBLEM) {
                    crate::problems::report(format!("Could not delete a notification: {error}"));
                }
                true
            }
            Err(error) => {
                crate::problems::report(format!("Phones cannot connect: {error}"));
                *self.phone_problem() = Some(error.message);
                false
            }
        }
    }

    fn tell_phone_problem(&self) {
        let Some(problem) = self.phone_problem().clone() else { return };
        let new = New {
            kind: "system",
            title: "Your phone cannot connect to this computer".into(),
            title_key: None,
            body: Some(format!("{problem}. Close the program that uses the port, or restart the computer.")),
            body_key: None,
            link: Some("/settings?tab=advanced".into()),
            entity_type: Some(PORT_PROBLEM),
            entity_id: None,
            meta: serde_json::Map::new(),
            expire_at: None,
        };
        let mut store = self.store();
        let saved = notifications::delete_of(&mut store, PORT_PROBLEM)
            .and_then(|()| store.apply(vec![notifications::create(new, chrono::Utc::now())]));
        if let Err(error) = saved {
            crate::problems::report(format!("Could not save a notification: {error}"));
        }
    }

    async fn open_phone_port(&self) -> Result<()> {
        if self.phone_server().is_some() {
            return Ok(());
        }
        let failed = |error: std::io::Error| {
            let message = format!("Port {} is not available: {error}", self.phone_port);
            ApiError::new("phone.portFailed", 409, message).params(json!({ "port": self.phone_port }))
        };
        let listener = TcpListener::bind((Ipv4Addr::UNSPECIFIED, self.phone_port)).await.map_err(failed)?;
        let port = listener.local_addr().map_err(failed)?.port();
        let (stop, stopped) = oneshot::channel::<()>();
        {
            let mut server = self.phone_server();
            if server.is_some() {
                return Ok(());
            }
            *server = Some(PhoneServer { port, stop });
        }
        println!("Phones connect to port {port}");
        let server = axum::serve(listener, super::phone_router(self.clone()));
        tokio::spawn(async move {
            let wait = async {
                let _ = stopped.await;
            };
            if let Err(error) = server.with_graceful_shutdown(wait).await {
                crate::problems::report(format!("The phone port failed: {error}"));
            }
        });
        Ok(())
    }

    fn close_phone_port(&self) {
        *self.phone_problem() = None;
        if let Some(server) = self.phone_server().take() {
            let _ = server.stop.send(());
        }
        self.close_phones(None);
    }

    /// Closes the live rooms of one phone or of all phones.
    fn close_phones(&self, id: Option<&str>) {
        for socket in self.sockets.sockets() {
            let phone = socket.extensions.get::<PhoneId>();
            if phone.is_some_and(|PhoneId(phone)| id.is_none_or(|id| id == phone)) {
                let _ = socket.disconnect();
            }
        }
    }

    /// Ends the open connections, so the server can stop.
    pub async fn close(&self) {
        self.close_phone_port();
        self.sockets.close().await;
        self.save_play_sessions();
        self.store().checkpoint();
        self.stem.checkpoint();
    }

    fn phone_access(&self) -> Value {
        let port = self.phone_server().as_ref().map(|server| server.port);
        let problem = self.phone_problem().clone();
        let addresses: Vec<String> = port.map_or_else(Vec::new, |port| {
            devices::addresses().into_iter().map(|ip| format!("{ip}:{port}")).collect()
        });
        // Without a network, the name does not help either.
        let fixed = port.filter(|_| !addresses.is_empty()).zip(devices::fixed_name());
        json!({
            "enabled": port.is_some() || problem.is_some(),
            "problem": problem,
            "fixedAddress": fixed.map(|(port, name)| format!("{name}:{port}")),
            "addresses": addresses,
            "hasCode": self.pairing.is_open(),
            "phones": devices::phones(&self.store()),
        })
    }
}

pub async fn access(State(app): State<App>) -> Json<Value> {
    Json(app.phone_access())
}

pub async fn set_access(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let enabled = body["enabled"].as_bool().ok_or_else(|| ApiError::invalid("enabled must be a boolean"))?;
    let id = || "access".to_string();
    if enabled {
        app.open_phone_port().await?;
        *app.phone_problem() = None;
        notifications::delete_of(&mut app.store(), PORT_PROBLEM)?;
        app.store().apply(vec![Change::Put(Kind::PhoneAccess, id(), json!({}))])?;
    } else {
        app.store().apply(vec![Change::Delete(Kind::PhoneAccess, id())])?;
        app.pairing.clear();
        app.close_phone_port();
        notifications::delete_of(&mut app.store(), PORT_PROBLEM)?;
    }
    Ok(Json(app.phone_access()))
}

pub async fn create_code(State(app): State<App>) -> Json<Value> {
    Json(app.pairing.create())
}

pub async fn remove_phone(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    devices::remove_phone(&mut app.store(), &id)?;
    app.close_phones(Some(&id));
    Ok(Json(app.phone_access()))
}

/// Connects the browser of a phone with the code that the computer shows.
pub async fn pair(State(app): State<App>, from_phone: Option<Extension<FromPhone>>, Body(body): Body) -> Result<Response> {
    if from_phone.is_none() {
        return Err(ApiError::invalid("Only a phone needs a code"));
    }
    let Some(code) = body["code"].as_str().filter(|code| !code.trim().is_empty()) else {
        return Err(ApiError::new("phone.codeRequired", 403, "Enter the code that the computer shows"));
    };
    app.pairing.accept(code)?;
    let mut store = app.store();
    let token = devices::add_phone(&mut store, body["name"].as_str().unwrap_or_default())?;
    let owner = user::authenticated(&store, app.stem_xp());
    Ok(with_cookie(Json(owner).into_response(), &token, COOKIE_DAYS))
}

/// The phone removes itself.
pub async fn leave(State(app): State<App>, phone: Option<Extension<PhoneId>>) -> Result<Response> {
    let Some(Extension(PhoneId(id))) = phone else { return Err(not_paired()) };
    devices::remove_phone(&mut app.store(), &id)?;
    app.close_phones(Some(&id));
    Ok(with_cookie(StatusCode::NO_CONTENT.into_response(), "", 0))
}

pub async fn keys(State(app): State<App>) -> Json<Value> {
    Json(json!(devices::keys(&app.store())))
}

pub async fn create_key(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    Ok((StatusCode::CREATED, Json(devices::add_key(&mut app.store(), &body)?)))
}

pub async fn delete_key(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    devices::remove_key(&mut app.store(), &id)?;
    Ok(Json(json!({ "message": "API key revoked successfully" })))
}

pub async fn share_presence(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(app.presence.update(&body)?))
}

pub async fn presence(State(app): State<App>, Path(name): Path<String>) -> Result<Json<Value>> {
    let store = app.owner(&name)?;
    let mut current = app.presence.current();
    let title = current["mediaType"].as_str().zip(current["mediaId"].as_str());
    if let Some(language) = title.and_then(|(kind, id)| languages::to_show(&store, kind, id)) {
        current["originalLanguage"] = json!(language);
    }
    Ok(Json(current))
}
