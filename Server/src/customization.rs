//! Names, frames, and colors of the profile. This version has no paid tiers, so only the metal
//! frames have a condition, which is the level.
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::stats::{minutes, number};
use crate::store::{Change, Store};
use crate::user::{self, owner};
use crate::xp::round;

const NAME_EFFECTS: [&str; 5] = ["none", "gradient", "glow", "shimmer", "aura"];
const AVATAR_FRAMES: [&str; 20] = [
    "none", "bronze", "silver", "gold", "sakura", "neon", "rainbow", "hearts", "petals", "starlight", "sigil",
    "fireflies", "constellations", "aura", "segmented", "gradient", "sweep", "electric", "text", "crystal",
];
const FRAME_LEVELS: [(&str, i64); 3] = [("bronze", 5), ("silver", 15), ("gold", 30)];
const PROFILE_ACCENTS: [&str; 7] = ["default", "sakura", "ocean", "forest", "retro", "mono", "custom"];
const SIGNATURE_STATS: [&str; 7] = ["none", "hours", "chars", "streak", "level", "xp", "logs"];
const BANNER_EFFECTS: [&str; 5] = ["none", "sakura", "snow", "stars", "fireflies"];
const CHOICES: [(&str, &[&str]); 5] = [
    ("nameEffect", &NAME_EFFECTS),
    ("avatarFrame", &AVATAR_FRAMES),
    ("profileAccent", &PROFILE_ACCENTS),
    ("signatureStat", &SIGNATURE_STATS),
    ("bannerEffect", &BANNER_EFFECTS),
];
const COLORS: [&str; 6] = ["nameColor1", "nameColor2", "frameColor1", "frameColor2", "frameColor3", "accentColor"];
const MAX_FRAME_TEXT: usize = 48;

pub fn default() -> Value {
    json!({
        "nameEffect": "none", "nameColor1": "", "nameColor2": "", "namePulseIntensity": 60,
        "namePulseSpeed": 3, "avatarFrame": "none", "frameColor1": "", "frameColor2": "",
        "frameColor3": "", "frameText": "", "profileAccent": "default", "accentColor": "",
        "signatureStat": "none", "equippedTitle": "", "bannerEffect": "none"
    })
}

fn level(stats: &Value) -> i64 {
    stats["userLevel"].as_i64().unwrap_or(1)
}

fn frame_level(frame: &str) -> Option<i64> {
    FRAME_LEVELS.iter().find(|(name, _)| *name == frame).map(|(_, level)| *level)
}

fn options(level: i64) -> Value {
    let free = |values: &[&str]| -> Vec<Value> {
        values.iter().map(|value| json!({ "value": value, "unlocked": true, "lockReason": "none" })).collect()
    };
    let frames = AVATAR_FRAMES.iter().map(|frame| match frame_level(frame) {
        Some(needed) => {
            json!({ "value": frame, "unlocked": level >= needed, "lockReason": "level", "requirement": needed })
        }
        None => json!({ "value": frame, "unlocked": true, "lockReason": "none" }),
    });
    json!({
        "nameEffects": free(&NAME_EFFECTS),
        "avatarFrames": frames.collect::<Vec<_>>(),
        "profileAccents": free(&PROFILE_ACCENTS),
        "signatureStats": free(&SIGNATURE_STATS),
        "bannerEffects": free(&BANNER_EFFECTS),
        "customNameColors": { "unlocked": true, "lockReason": "none" },
        "titles": [],
    })
}

fn signature_values(store: &Store, stats: &Value) -> Value {
    json!({
        "hours": number(round(store.logs().map(minutes).sum::<f64>() / 60.0, 10.0)),
        "chars": number(store.logs().filter_map(|log| log.chars).sum()),
        "logs": store.logs().count(),
        "streak": stats["currentStreak"],
        "level": stats["userLevel"],
        "xp": stats["userXp"],
    })
}

/// The number that the user shows next to the name.
pub fn signature(store: &Store, stats: &Value) -> Value {
    let stat = owner(store)["customization"]["signatureStat"].as_str().unwrap_or("none");
    if stat == "none" {
        return Value::Null;
    }
    json!({ "stat": stat, "value": signature_values(store, stats)[stat] })
}

pub fn report(store: &Store, stats: &Value) -> Value {
    json!({
        "customization": owner(store)["customization"],
        "options": options(level(stats)),
        "signatureValues": signature_values(store, stats),
    })
}

fn invalid(message: impl Into<String>) -> ApiError {
    ApiError::new("customization.invalidValue", 400, message)
}

pub fn is_color(text: &str) -> bool {
    text.strip_prefix('#').is_some_and(|hex| hex.len() == 6 && hex.bytes().all(|byte| byte.is_ascii_hexdigit()))
}

/// Changes only the fields that the request has.
pub fn update(store: &mut Store, stats: &Value, body: &Value) -> Result<Value> {
    let mut next = default();
    for (field, value) in next.as_object_mut().into_iter().flatten() {
        if let Some(saved) = owner(store)["customization"].get(field) {
            *value = saved.clone();
        }
    }
    for (field, choices) in CHOICES {
        let Some(value) = body.get(field) else { continue };
        if !value.as_str().is_some_and(|value| choices.contains(&value)) {
            return Err(invalid(format!("Unknown {field} value: {value}")));
        }
        next[field] = value.clone();
    }
    let frame = body["avatarFrame"].as_str().unwrap_or_default();
    if frame_level(frame).is_some_and(|needed| level(stats) < needed) {
        let message = format!("avatarFrame \"{frame}\" is not unlocked for this user");
        return Err(ApiError::new("customization.locked", 403, message));
    }
    for field in COLORS {
        let Some(value) = body.get(field) else { continue };
        let color = value.as_str().map(str::trim).unwrap_or_default();
        if !(value.is_null() || value == "" || is_color(color)) {
            let message = format!("{field} must be a #rrggbb hex color");
            return Err(ApiError::new("customization.invalidColor", 400, message));
        }
        next[field] = json!(color.to_lowercase());
    }
    if let Some(value) = body.get("namePulseIntensity") {
        let value = value.as_i64().filter(|value| (0..=100).contains(value));
        next["namePulseIntensity"] =
            json!(value.ok_or_else(|| invalid("Name pulse intensity must be an integer from 0 to 100"))?);
    }
    if let Some(value) = body.get("namePulseSpeed") {
        let value = value.as_f64().filter(|value| (0.5..=6.0).contains(value));
        let value = value.ok_or_else(|| invalid("Name pulse speed must be from 0.5 to 6 seconds"))?;
        next["namePulseSpeed"] = number(round(value, 10.0));
    }
    if let Some(value) = body.get("frameText") {
        let text = value.as_str().map(str::trim).filter(|text| {
            text.encode_utf16().count() <= MAX_FRAME_TEXT && !text.chars().any(|letter| letter.is_ascii_control())
        });
        let message = "Frame text must contain at most 48 characters without control characters";
        next["frameText"] = json!(text.ok_or_else(|| invalid(message))?);
    }
    if let Some(title) = body["equippedTitle"].as_str().map(str::trim).filter(|title| !title.is_empty()) {
        // Titles come from achievements, which this server does not have.
        let message = format!("Achievement \"{title}\" is not unlocked for this user");
        return Err(ApiError::new("customization.titleNotUnlocked", 403, message));
    }
    if body.get("equippedTitle").is_some() {
        next["equippedTitle"] = json!("");
    }
    if next["profileAccent"] == "custom" && next["accentColor"] == "" {
        let message = "A custom profile accent needs an accentColor";
        return Err(ApiError::new("customization.accentColorRequired", 400, message));
    }
    let change: Change = user::change(store, |user| user["customization"] = next.clone());
    store.apply(vec![change])?;
    Ok(json!({ "customization": next }))
}
