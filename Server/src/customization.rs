//! The frame, the colors, and the effects of the profile. Everything is free.
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::stats::{minutes, number};
use crate::store::{Change, Store};
use crate::user::{self, owner};
use crate::xp::round;

const AVATAR_FRAMES: [&str; 5] = ["none", "petals", "starlight", "fireflies", "constellations"];
const PROFILE_ACCENTS: [&str; 7] = ["default", "sakura", "ocean", "forest", "retro", "mono", "custom"];
const SIGNATURE_STATS: [&str; 7] = ["none", "hours", "chars", "streak", "level", "xp", "logs"];
const BANNER_EFFECTS: [&str; 5] = ["none", "sakura", "snow", "stars", "fireflies"];
const CHOICES: [(&str, &[&str]); 4] = [
    ("avatarFrame", &AVATAR_FRAMES),
    ("profileAccent", &PROFILE_ACCENTS),
    ("signatureStat", &SIGNATURE_STATS),
    ("bannerEffect", &BANNER_EFFECTS),
];
const COLORS: [&str; 2] = ["frameColor1", "accentColor"];

pub fn default() -> Value {
    json!({
        "avatarFrame": "none", "frameColor1": "", "profileAccent": "default", "accentColor": "",
        "signatureStat": "none", "equippedTitle": "", "bannerEffect": "none"
    })
}

/// The saved values. A frame of an older version, or of another computer, can be gone.
pub fn saved(store: &Store) -> Value {
    let saved = &owner(store)["customization"];
    let mut values = default();
    for (field, value) in values.as_object_mut().into_iter().flatten() {
        let choices = CHOICES.iter().find(|(name, _)| name == field).map(|(_, choices)| choices);
        let known = |value: &Value| choices.is_none_or(|choices| value.as_str().is_some_and(|text| choices.contains(&text)));
        if let Some(found) = saved.get(field).filter(|value| known(value)) {
            *value = found.clone();
        }
    }
    values
}

fn options(titles: &[&str]) -> Value {
    json!({
        "avatarFrames": AVATAR_FRAMES,
        "profileAccents": PROFILE_ACCENTS,
        "signatureStats": SIGNATURE_STATS,
        "bannerEffects": BANNER_EFFECTS,
        "titles": titles,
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

/// `titles` has the keys of the unlocked achievements. The owner can show the name of one.
pub fn report(store: &Store, stats: &Value, titles: &[&str]) -> Value {
    json!({
        "customization": saved(store),
        "options": options(titles),
        "signatureValues": signature_values(store, stats),
    })
}

fn invalid(message: impl Into<String>) -> ApiError {
    ApiError::new("customization.invalidValue", 400, message)
}

fn is_color(text: &str) -> bool {
    text.strip_prefix('#').is_some_and(|hex| hex.len() == 6 && hex.bytes().all(|byte| byte.is_ascii_hexdigit()))
}

/// Changes only the fields that the request has.
pub fn update(store: &mut Store, body: &Value, titles: &[&str]) -> Result<Value> {
    let mut next = saved(store);
    for (field, choices) in CHOICES {
        let Some(value) = body.get(field) else { continue };
        if !value.as_str().is_some_and(|value| choices.contains(&value)) {
            return Err(invalid(format!("Unknown {field} value: {value}")));
        }
        next[field] = value.clone();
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
    if let Some(value) = body.get("equippedTitle") {
        let title = value.as_str().map(str::trim).unwrap_or_default();
        if !title.is_empty() && !titles.contains(&title) {
            let message = format!("Achievement \"{title}\" is not unlocked for this user");
            return Err(ApiError::new("customization.titleNotUnlocked", 403, message));
        }
        next["equippedTitle"] = json!(title);
    }
    if next["profileAccent"] == "custom" && next["accentColor"] == "" {
        let message = "A custom profile accent needs an accentColor";
        return Err(ApiError::new("customization.accentColorRequired", 400, message));
    }
    let change: Change = user::change(store, |user| user["customization"] = next.clone());
    store.apply(vec![change])?;
    Ok(json!({ "customization": next }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_removed_frame_reads_as_none() {
        let mut store = Store::in_memory().unwrap();
        user::ensure_owner(&mut store, None).unwrap();
        let old = json!({ "nameEffect": "aura", "avatarFrame": "gold", "frameColor1": "#aabbcc", "bannerEffect": "snow" });
        let change = user::change(&store, |user| user["customization"] = old);
        store.apply(vec![change]).unwrap();

        let values = saved(&store);
        assert_eq!((&values["avatarFrame"], &values["frameColor1"]), (&json!("none"), &json!("#aabbcc")));
        assert_eq!((&values["bannerEffect"], values.get("nameEffect")), (&json!("snow"), None));
        assert!(update(&mut store, &json!({ "signatureStat": "logs" }), &[]).is_ok());
    }
}
