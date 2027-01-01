use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use serde_json::{json, Value};
use socketioxide::extract::{Data, SocketRef};
use socketioxide::handler::ConnectHandler;
use tokio::time::timeout;

use super::{App, Body, FromPhone, PhoneId};
use crate::error::{ApiError, Result};
use crate::rooms::Rooms;
use crate::store::Store;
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

    /// Registers the events of the live rooms. The sockets keep these handlers, and the app keeps the sockets.
    /// A handler with the whole app would thus keep the database open forever.
    pub(super) fn serve_rooms(&self) {
        let (store, rooms) = (self.store.clone(), self.rooms.clone());
        let connect = move |socket: SocketRef| {
            connect_device(&store, &rooms, &socket);
            std::future::ready(())
        };
        let check = |socket: SocketRef| std::future::ready(Self::check_device(&socket));
        self.sockets.ns("/", connect.with(check));
    }

    /// Remembers which phone opened a live room, because the room closes when the user removes the phone.
    fn check_device(socket: &SocketRef) -> std::result::Result<(), String> {
        let request = &socket.req_parts().extensions;
        if request.get::<FromPhone>().is_none() {
            return Ok(());
        }
        let phone = request.get::<PhoneId>().cloned().ok_or("This phone is not connected to the computer")?;
        socket.extensions.insert(phone);
        Ok(())
    }
}

fn owner(store: &Mutex<Store>) -> Value {
    user::owner(&store.lock().unwrap_or_else(PoisonError::into_inner)).clone()
}

/// The work of each event runs before the next event, so the lines keep their order.
fn connect_device(store: &Arc<Mutex<Store>>, rooms: &Arc<Rooms>, socket: &SocketRef) {
    let (own_store, own_rooms) = (store.clone(), rooms.clone());
    socket.on("join_room", move |socket: SocketRef, Data(data): Data<Value>| {
        own_rooms.join(socket, &data, &owner(&own_store), devices::secret());
        std::future::ready(())
    });
    let own_rooms = rooms.clone();
    socket.on("send_line", move |socket: SocketRef, Data(data): Data<Value>| {
        own_rooms.send_line(&socket, &data);
        std::future::ready(())
    });
    let own_rooms = rooms.clone();
    socket.on("delete_lines", move |socket: SocketRef, Data(data): Data<Value>| {
        own_rooms.delete_lines(&socket, &data);
        std::future::ready(())
    });
    let own_rooms = rooms.clone();
    socket.on("restore_lines", move |socket: SocketRef, Data(data): Data<Value>| {
        own_rooms.restore_lines(&socket, &data);
        std::future::ready(())
    });
    let (own_store, own_rooms) = (store.clone(), rooms.clone());
    socket.on_disconnect(move |socket: SocketRef| {
        own_rooms.leave(&socket, &owner(&own_store));
        std::future::ready(())
    });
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

/// The answer has no session, because the page sends each line as it arrives and a session can have thousands.
pub async fn add_lines(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<StatusCode> {
    app.open_session(&id).await?;
    texthooker::add_lines(&mut app.store(), &id, &body["lines"])?;
    Ok(StatusCode::NO_CONTENT)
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
