use std::time::Duration;

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use serde_json::{json, Value};
use socketioxide::extract::{Data, SocketRef, TryData};
use socketioxide::handler::ConnectHandler;
use tokio::time::timeout;

use super::{App, Body, FromPhone, PhoneId};
use crate::error::{ApiError, Result};
use crate::{devices, texthooker, user};

/// The address of a session has no type. The texthooker opens visual novels and games.
const TYPES: [&str; 2] = ["vn", "game"];
/// A session opens without the Jiten numbers when Jiten is slow.
const JITEN_TIMEOUT: Duration = Duration::from_secs(8);

impl App {
    async fn texthooker_title(&self, id: &str) -> Result<Value> {
        let known = {
            let store = self.store();
            let saved = || TYPES.iter().find_map(|kind| store.known(id, kind));
            store.media(id, TYPES[0]).or_else(saved).cloned()
        };
        if let Some(title) = known {
            return Ok(title);
        }
        let is_game = id.starts_with("igdb-") || id.starts_with("jiten-");
        let title = self.title(TYPES[usize::from(is_game)], id).await?;
        title.ok_or_else(|| ApiError::new("media.notFound", 404, "Media not found"))
    }

    /// Creates the session of a title when it is missing.
    async fn open_session(&self, id: &str) -> Result<()> {
        if texthooker::is_blank(id) || self.store().document(crate::store::Kind::TextSession, id).is_some() {
            return texthooker::find(&self.store(), id).map(|_| ());
        }
        let title = self.texthooker_title(id).await?;
        texthooker::create_for(&mut self.store(), &title)
    }

    /// Registers the events of the live rooms.
    pub(super) fn serve_rooms(&self) {
        let (app, check) = (self.clone(), self.clone());
        let connect = move |socket: SocketRef| {
            app.connect_device(&socket);
            std::future::ready(())
        };
        let check = move |socket: SocketRef, TryData(auth): TryData<Value>| {
            std::future::ready(check.check_device(&socket, &auth.unwrap_or_default()))
        };
        self.sockets.ns("/", connect.with(check));
    }

    /// A device of the phone port needs the token of a paired phone.
    fn check_device(&self, socket: &SocketRef, auth: &Value) -> std::result::Result<(), String> {
        if socket.req_parts().extensions.get::<FromPhone>().is_none() {
            return Ok(());
        }
        let phone = auth["token"].as_str().and_then(|token| devices::phone(&mut self.store(), token));
        socket.extensions.insert(PhoneId(phone.ok_or("This phone is not connected to the computer")?));
        Ok(())
    }

    /// The work of each event runs before the next event, so the lines keep their order.
    fn connect_device(&self, socket: &SocketRef) {
        let app = self.clone();
        socket.on("join_room", move |socket: SocketRef, Data(data): Data<Value>| {
            let owner = user::owner(&app.store()).clone();
            app.rooms.join(socket, &data, &owner, devices::secret());
            std::future::ready(())
        });
        let app = self.clone();
        socket.on("send_line", move |socket: SocketRef, Data(data): Data<Value>| {
            app.rooms.send_line(&socket, &data);
            std::future::ready(())
        });
        let app = self.clone();
        socket.on("delete_lines", move |socket: SocketRef, Data(data): Data<Value>| {
            app.rooms.delete_lines(&socket, &data);
            std::future::ready(())
        });
        let app = self.clone();
        socket.on("restore_lines", move |socket: SocketRef, Data(data): Data<Value>| {
            app.rooms.restore_lines(&socket, &data);
            std::future::ready(())
        });
        let app = self.clone();
        socket.on_disconnect(move |socket: SocketRef| {
            let owner = user::owner(&app.store()).clone();
            app.rooms.leave(&socket, &owner);
            std::future::ready(())
        });
    }
}

pub async fn recent(State(app): State<App>) -> Result<Json<Value>> {
    app.restore().await;
    let store = app.store();
    Ok(Json(texthooker::recent(&store)?))
}

pub async fn create(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    Ok((StatusCode::CREATED, Json(texthooker::create_blank(&mut app.store(), &body)?)))
}

pub async fn room_exists(State(app): State<App>, Path(id): Path<String>) -> Json<Value> {
    Json(json!({ "exists": app.rooms.exists(&id) }))
}

pub async fn read(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    app.open_session(&id).await?;
    let mut session = texthooker::present(&app.store(), &id)?;
    if session["mediaId"].is_object() {
        let title = app.texthooker_title(&id).await.unwrap_or_else(|_| session["mediaId"].clone());
        let kind = title["type"].as_str().unwrap_or_default();
        let detail = timeout(JITEN_TIMEOUT, app.library.jiten(kind, &id, &title)).await.ok().flatten();
        session["mediaId"]["jiten"] = json!(detail.as_deref());
    }
    Ok(Json(session))
}

pub async fn update(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    app.open_session(&id).await?;
    let mut store = app.store();
    if body.get("language").is_some() {
        texthooker::set_language(&mut store, &id, &body)?;
    }
    Ok(Json(texthooker::present(&store, &id)?))
}

pub async fn delete(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    texthooker::delete(&mut app.store(), &id)?;
    Ok(Json(json!({ "message": "Session deleted successfully" })))
}

pub async fn set_timer(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    app.open_session(&id).await?;
    Ok(Json(texthooker::set_timer(&mut app.store(), &id, &body["timerSeconds"])?))
}

pub async fn add_lines(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    app.open_session(&id).await?;
    let mut store = app.store();
    texthooker::add_lines(&mut store, &id, &body["lines"])?;
    Ok(Json(texthooker::present(&store, &id)?))
}

pub async fn delete_lines(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let mut store = app.store();
    texthooker::delete_lines(&mut store, &id, &body["lineIds"])?;
    Ok(Json(texthooker::present(&store, &id)?))
}

pub async fn clear(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let mut store = app.store();
    texthooker::clear(&mut store, &id)?;
    Ok(Json(texthooker::present(&store, &id)?))
}

pub async fn add_history(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    app.open_session(&id).await?;
    let mut store = app.store();
    texthooker::add_history(&mut store, &id, &body)?;
    Ok(Json(texthooker::present(&store, &id)?))
}
