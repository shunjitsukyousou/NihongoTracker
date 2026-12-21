//! The live rooms of the texthooker. The host sends its lines, and the other devices show them.
//! Rooms stay in memory, because the session of the host keeps the lines. The event names and
//! their data are the contract with the page in the repository `nihongo-texthooker`.
use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use socketioxide::extract::SocketRef;

use crate::log::parse_date;

const ROOM_TIME: Duration = Duration::from_secs(24 * 60 * 60);
const MAX_ID: usize = 128;
const MAX_TEXT: usize = 100_000;

struct Member {
    socket: SocketRef,
    is_host: bool,
}

struct Room {
    host_token: String,
    end: Instant,
    lines: Vec<Value>,
    members: Vec<Member>,
}

impl Room {
    fn send(&self, event: &str, data: &Value) {
        self.send_others(event, data, None);
    }

    fn send_others(&self, event: &str, data: &Value, sender: Option<&SocketRef>) {
        for member in &self.members {
            if sender.is_none_or(|sender| sender.id != member.socket.id) {
                // A device that left gets the whole history when it returns.
                let _ = member.socket.emit(event, data);
            }
        }
    }

    /// Adds the lines that the room does not have yet.
    fn add(&mut self, lines: &[Value]) -> bool {
        let count = self.lines.len();
        let mut known: HashSet<String> = self.lines.iter().filter_map(|line| line["id"].as_str().map(Into::into)).collect();
        for line in lines {
            if known.insert(line["id"].as_str().unwrap_or_default().into()) {
                self.lines.push(line.clone());
            }
        }
        self.lines.len() > count
    }

    fn send_members(&self, owner: &Value) {
        let members = self.members.iter().map(|member| {
            json!({
                "id": member.socket.id,
                "role": if member.is_host { "host" } else { "guest" },
                "username": owner["username"],
                "userId": owner["_id"],
            })
        });
        self.send("room_users_update", &members.collect());
    }
}

fn is_line(line: &Value) -> bool {
    let is_count = |value: &Value| value.as_f64().is_some_and(|number| number >= 0.0);
    line["id"].as_str().is_some_and(|id| !id.is_empty() && id.len() <= MAX_ID)
        && line["text"].as_str().is_some_and(|text| text.len() <= MAX_TEXT)
        && is_count(&line["japaneseCount"])
        && line["createdAt"].as_str().and_then(parse_date).is_some()
        && (line["elapsedSeconds"].is_null() || is_count(&line["elapsedSeconds"]))
}

/// No function waits while it holds the rooms, so all devices get the events in the same order.
#[derive(Default)]
pub struct Rooms(Mutex<HashMap<String, Room>>);

impl Rooms {
    fn open(&self) -> MutexGuard<'_, HashMap<String, Room>> {
        let mut rooms = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        rooms.retain(|_, room| room.end > Instant::now());
        rooms
    }

    pub fn exists(&self, id: &str) -> bool {
        self.open().contains_key(id)
    }

    /// Adds a device to a room. `new_token` becomes the host token of a new room.
    pub fn join(&self, socket: SocketRef, data: &Value, owner: &Value, new_token: String) {
        let refuse = |message: &str| {
            let _ = socket.emit("error_message", message);
        };
        let is_id = |id: &&str| {
            (1..=MAX_ID).contains(&id.len()) && id.bytes().all(|c| c.is_ascii_alphanumeric() || b"_-".contains(&c))
        };
        // A guest can also send only the ID.
        let Some(id) = data.as_str().or_else(|| data["roomId"].as_str()).filter(is_id) else {
            return refuse("Invalid room ID");
        };
        let is_host = data["role"] == "host";
        let mut rooms = self.open();
        if let Some(room) = rooms.get(id) {
            if is_host && data["hostToken"].as_str() != Some(&room.host_token) {
                return refuse("You are not authorized to host this room.");
            }
        } else if is_host {
            let _ = socket.emit("room_created", &json!({ "roomId": id, "hostToken": new_token }));
            let end = Instant::now() + ROOM_TIME;
            rooms.insert(id.into(), Room { host_token: new_token, end, lines: Vec::new(), members: Vec::new() });
        }
        let Some(room) = rooms.get_mut(id) else {
            return refuse("Room does not exist.");
        };
        let role = if is_host { "host" } else { "guest" };
        let _ = socket.emit("room_joined", &json!({ "role": role, "roomId": id }));
        if !room.lines.is_empty() {
            let _ = socket.emit("load_history", &room.lines);
        }
        room.members.retain(|member| member.socket.id != socket.id);
        room.members.push(Member { socket, is_host });
        room.send_members(owner);
    }

    /// Runs a change of the host. Other devices cannot change a room.
    fn change(&self, socket: &SocketRef, data: &Value, change: impl FnOnce(&mut Room)) {
        let mut rooms = self.open();
        let room = data["roomId"].as_str().and_then(|id| rooms.get_mut(id));
        let is_host = |room: &Room| room.members.iter().any(|member| member.is_host && member.socket.id == socket.id);
        if let Some(room) = room.filter(|room| is_host(room)) {
            change(room);
        }
    }

    pub fn send_line(&self, socket: &SocketRef, data: &Value) {
        let line = &data["lineData"];
        if is_line(line) {
            self.change(socket, data, |room| {
                if room.add(std::slice::from_ref(line)) {
                    room.send_others("receive_line", line, Some(socket));
                }
            });
        }
    }

    pub fn restore_lines(&self, socket: &SocketRef, data: &Value) {
        let Some(lines) = data["lines"].as_array().filter(|lines| lines.iter().all(is_line)) else { return };
        self.change(socket, data, |room| {
            if room.add(lines) {
                room.send_others("lines_restored", &json!({ "lines": lines }), Some(socket));
            }
        });
    }

    pub fn delete_lines(&self, socket: &SocketRef, data: &Value) {
        let Some(ids) = data["lineIds"].as_array() else { return };
        let ids: HashSet<&str> = ids.iter().filter_map(Value::as_str).collect();
        self.change(socket, data, |room| {
            let count = room.lines.len();
            room.lines.retain(|line| !line["id"].as_str().is_some_and(|id| ids.contains(id)));
            if room.lines.len() < count {
                room.send_others("lines_deleted", &json!({ "lineIds": data["lineIds"] }), Some(socket));
            }
        });
    }

    /// Removes a device that closed its connection.
    pub fn leave(&self, socket: &SocketRef, owner: &Value) {
        for room in self.open().values_mut() {
            let count = room.members.len();
            room.members.retain(|member| member.socket.id != socket.id);
            if room.members.len() < count {
                room.send_members(owner);
            }
        }
    }
}
