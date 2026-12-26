//! Who can use the server from outside of this computer: paired phones, and programs with an API
//! key. The database stores only hashes of their secrets.
use std::net::{IpAddr, Ipv4Addr, UdpSocket};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

use chrono::{DateTime, TimeDelta, Utc};
use rand::{Rng, RngCore};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::error::{ApiError, Result};
use crate::log::{date_text, new_id, parse_date};
use crate::store::{Change, Kind, Store};

const CODE_TIME: Duration = Duration::from_secs(10 * 60);
const MAX_WRONG_CODES: u8 = 5;
const MAX_NAME: usize = 100;
const MAX_KEYS: usize = 10;

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// A random text that nobody can guess.
pub fn secret() -> String {
    let mut bytes = [0u8; 32];
    rand::rng().fill_bytes(&mut bytes);
    hex(&bytes)
}

fn hash(secret: &str) -> String {
    hex(&Sha256::digest(secret.as_bytes()))
}

struct Pairing {
    code: String,
    end: Instant,
    wrong: u8,
}

/// The code that connects one phone.
#[derive(Default)]
pub struct PairingCode(Mutex<Option<Pairing>>);

impl PairingCode {
    fn open(&self) -> MutexGuard<'_, Option<Pairing>> {
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Makes a new code. The old one stops working.
    pub fn create(&self) -> Value {
        let code = format!("{:06}", rand::rng().random_range(0..1_000_000));
        *self.open() = Some(Pairing { code: code.clone(), end: Instant::now() + CODE_TIME, wrong: 0 });
        json!({ "code": code, "expiresAt": date_text(&(Utc::now() + CODE_TIME)) })
    }

    /// The last code can still connect a phone.
    pub fn is_open(&self) -> bool {
        self.open().as_ref().is_some_and(|pairing| pairing.end > Instant::now())
    }

    pub fn clear(&self) {
        *self.open() = None;
    }

    /// A code works once. Some wrong codes delete it, so a device cannot try all of them.
    pub fn accept(&self, code: &str) -> Result<()> {
        let mut open = self.open();
        if let Some(pairing) = open.as_mut().filter(|pairing| pairing.end > Instant::now()) {
            if pairing.code == code.trim() {
                *open = None;
                return Ok(());
            }
            pairing.wrong += 1;
            if pairing.wrong >= MAX_WRONG_CODES {
                *open = None;
            }
        }
        Err(ApiError::new("phone.wrongCode", 403, "The code is not valid"))
    }
}

/// Adds a phone and returns its token. The browser of the phone keeps it until the user removes the phone.
pub fn add_phone(store: &mut Store, name: &str) -> Result<String> {
    let (id, token) = (new_id(), secret());
    let now = date_text(&Utc::now());
    let name: String = name.trim().chars().take(MAX_NAME).collect();
    let phone = json!({
        "_id": id,
        "name": if name.is_empty() { "Phone" } else { &name },
        "tokenHash": hash(&token),
        "createdAt": now,
        "lastUsedAt": now,
    });
    store.apply(vec![Change::Put(Kind::Phone, id, phone)])?;
    Ok(token)
}

fn find(store: &Store, kind: Kind, field: &str, secret: &str) -> Option<String> {
    let hash = hash(secret);
    let found = store.documents(kind).find(|item| item[field].as_str() == Some(&hash))?;
    let is_old = found["expiresAt"].as_str().and_then(parse_date).is_some_and(|end| end <= Utc::now());
    found["_id"].as_str().filter(|_| !is_old).map(Into::into)
}

/// Remembers when a phone or a key was used. One save for each hour is enough.
fn touch(store: &mut Store, kind: Kind, id: &str) {
    let now = Utc::now();
    let Some(mut item) = store.document(kind, id).cloned() else { return };
    let last: Option<DateTime<Utc>> = item["lastUsedAt"].as_str().and_then(parse_date);
    if last.is_none_or(|last| now - last >= TimeDelta::hours(1)) {
        item["lastUsedAt"] = json!(date_text(&now));
        if let Err(error) = store.apply(vec![Change::Put(kind, id.into(), item)]) {
            crate::problems::report(format!("Could not save the last use: {error}"));
        }
    }
}

/// The ID of the phone that has this token.
pub fn phone(store: &mut Store, token: &str) -> Option<String> {
    let id = find(store, Kind::Phone, "tokenHash", token)?;
    touch(store, Kind::Phone, &id);
    Some(id)
}

pub fn is_key(store: &mut Store, key: &str) -> bool {
    let found = find(store, Kind::ApiKey, "keyHash", key);
    if let Some(id) = &found {
        touch(store, Kind::ApiKey, id);
    }
    found.is_some()
}

/// The phones or the keys without their hashes. The newest one comes first.
fn list(store: &Store, kind: Kind) -> Vec<Value> {
    let mut items: Vec<Value> = store.documents(kind).cloned().collect();
    for item in &mut items {
        if let Some(fields) = item.as_object_mut() {
            fields.shift_remove("tokenHash");
            fields.shift_remove("keyHash");
        }
    }
    items.sort_by(|a, b| b["createdAt"].as_str().cmp(&a["createdAt"].as_str()));
    items
}

pub fn phones(store: &Store) -> Vec<Value> {
    list(store, Kind::Phone)
}

pub fn remove_phone(store: &mut Store, id: &str) -> Result<()> {
    if store.document(Kind::Phone, id).is_none() {
        return Err(ApiError::new("phone.notFound", 404, "Phone not found"));
    }
    store.apply(vec![Change::Delete(Kind::Phone, id.into())])
}

pub fn keys(store: &Store) -> Vec<Value> {
    list(store, Kind::ApiKey)
}

/// Makes a key. Only this answer contains the key itself.
pub fn add_key(store: &mut Store, body: &Value) -> Result<Value> {
    let Some(name) = body["name"].as_str().map(str::trim).filter(|name| !name.is_empty()) else {
        return Err(ApiError::new("apiKey.nameRequired", 400, "API key name is required"));
    };
    if name.chars().count() > MAX_NAME {
        return Err(ApiError::new("apiKey.nameTooLong", 400, "API key name must be 100 characters or less"));
    }
    if store.documents(Kind::ApiKey).count() >= MAX_KEYS {
        let message = format!("You can have a maximum of {MAX_KEYS} API keys");
        return Err(ApiError::new("apiKey.limitReached", 400, message).params(json!({ "max": MAX_KEYS })));
    }
    let end = match &body["expiresAt"] {
        Value::Null => None,
        end => Some(end.as_str().and_then(parse_date).ok_or_else(|| ApiError::invalid("Invalid expiresAt"))?),
    };
    let (id, key) = (new_id(), format!("ntk_{}", secret()));
    let mut item = json!({
        "_id": id,
        "name": name,
        "keyPrefix": key[..12],
        "keyHash": hash(&key),
        "lastUsedAt": null,
        "expiresAt": end.map(|end| date_text(&end)),
        "createdAt": date_text(&Utc::now()),
    });
    store.apply(vec![Change::Put(Kind::ApiKey, id, item.clone())])?;
    item["key"] = json!(key);
    if let Some(fields) = item.as_object_mut() {
        fields.shift_remove("keyHash");
    }
    Ok(item)
}

pub fn remove_key(store: &mut Store, id: &str) -> Result<()> {
    if store.document(Kind::ApiKey, id).is_none() {
        return Err(ApiError::new("apiKey.notFound", 404, "API key not found"));
    }
    store.apply(vec![Change::Delete(Kind::ApiKey, id.into())])
}

/// An address that a phone in the same network can reach. 100.64.0.0/10 is the range of VPNs
/// such as Tailscale.
fn is_reachable(ip: &Ipv4Addr) -> bool {
    let [a, b, ..] = ip.octets();
    ip.is_private() || (a == 100 && (64..128).contains(&b))
}

/// The name of a computer in the home network. Windows and most Linux systems answer to it themselves.
/// A name with other characters has no address that each phone can open.
fn network_name(host: &str) -> Option<String> {
    let name = host.split('.').next().unwrap_or_default().to_ascii_lowercase();
    let is_valid = (1..=63).contains(&name.len())
        && name.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
        && !name.starts_with('-')
        && !name.ends_with('-');
    (is_valid && name != "localhost").then(|| format!("{name}.local"))
}

/// The address of this computer that stays the same when the network gives it a new number.
pub fn fixed_name() -> Option<String> {
    network_name(gethostname::gethostname().to_str()?)
}

/// The addresses of this computer. The one that it uses for the internet comes first, because
/// virtual networks have addresses too.
pub fn addresses() -> Vec<Ipv4Addr> {
    // This sends nothing. It only asks the system which address it would use.
    let main = UdpSocket::bind("0.0.0.0:0").and_then(|socket| {
        socket.connect("8.8.8.8:53")?;
        socket.local_addr()
    });
    let main = main.ok().map(|address| address.ip());
    let mut found: Vec<Ipv4Addr> = if_addrs::get_if_addrs()
        .unwrap_or_default()
        .iter()
        .filter_map(|interface| match interface.ip() {
            IpAddr::V4(ip) => Some(ip).filter(|ip| is_reachable(ip) || Some(IpAddr::V4(*ip)) == main),
            IpAddr::V6(_) => None,
        })
        .collect();
    found.sort_by_key(|ip| (Some(IpAddr::V4(*ip)) != main, *ip));
    found.dedup();
    found
}

#[cfg(test)]
mod tests {
    use super::network_name;

    #[test]
    fn makes_the_name_in_the_home_network() {
        let name = |host| network_name(host);
        assert_eq!(name("DESKTOP-QL6").as_deref(), Some("desktop-ql6.local"));
        assert_eq!(name("my-pc.lan").as_deref(), Some("my-pc.local"), "a domain is not a part of the name");
        assert_eq!(name("my-pc.local").as_deref(), Some("my-pc.local"));
        for host in ["", "localhost", "my_pc", "春日", "-pc", "pc-"] {
            assert_eq!(name(host), None, "{host}");
        }
        assert_eq!(network_name(&"a".repeat(64)), None);
    }
}
