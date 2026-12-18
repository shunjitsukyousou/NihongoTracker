//! Changes of the profile and the settings.
use std::collections::{HashMap, HashSet};
use std::path::Path;

use chrono::Utc;
use serde_json::{json, Value};
use unicode_normalization::UnicodeNormalization;
use unicode_properties::{GeneralCategory, UnicodeGeneralCategory};

use crate::customization::is_color;
use crate::day::MAX_DAY_START_HOUR;
use crate::error::{ApiError, Result};
use crate::log::{date_text, Log};
use crate::media::{pick, PREVIEW, TYPES};
use crate::stats::number;
use crate::store::{Change, Kind, Store};
use crate::uploads::{self, Crop, File, Slot};
use crate::user::{self, owner};
use crate::xp::round;

const MAX_DISPLAY_NAME: usize = 32;
const MAX_ABOUT: usize = 2000;
const STATS_GROUPS: [&str; 7] = [
    "totals", "streaks", "timeBreakdown", "readingMetrics", "chartDistribution", "chartProgress", "chartReading",
];
const STATS_CARDS: [&str; 19] = [
    "totalXp", "timeSpent", "logCount", "dailyAverage", "currentStreak", "longestStreak", "readingHours",
    "listeningHours", "readingListeningBalance", "episodeTotals", "avgReadingSpeed", "dailyAvgChars", "charsRead",
    "pagesRead", "logCountChart", "timeDistributionChart", "xpDistributionChart", "readingSpeedChart",
    "progressTimelineChart",
];
const PROFILE_WIDGETS: [&str; 9] = [
    "profileStats", "about", "favorites", "currentMedia", "progressStats", "immersionActivity", "immersionGoals",
    "duels", "achievements",
];
const VISIBILITIES: [&str; 4] = ["public", "followers", "following", "private"];
const COMMENT_PERMISSIONS: [&str; 4] = ["everyone", "followers", "following", "nobody"];
/// Keep this list aligned with the themes in the frontend.
const BASE_THEMES: [&str; 19] = [
    "light", "dark", "winter", "cupcake", "bumblebee", "emerald", "corporate", "valentine", "garden", "cmyk", "retro",
    "forest", "synthwave", "halloween", "dracula", "night", "dim", "sunset", "abyss",
];
const THEME_COLORS: [&str; 5] = ["background", "foreground", "primary", "secondary", "accent"];
const MAX_THEMES: usize = 10;
const MAX_FAVORITES: usize = 50;
const MAX_FAVORITE_NOTE: usize = 500;
const MAX_MANUAL_HOURS: f64 = 100_000.0;
const MAX_MANUAL_CHARS: f64 = 10_000_000_000.0;

/// The profile form. It sends all values as text.
#[derive(Default)]
pub struct Form {
    pub fields: HashMap<String, String>,
    pub avatar: Option<File>,
    pub banner: Option<File>,
}

impl Form {
    fn text(&self, name: &str) -> Option<&str> {
        self.fields.get(name).map(String::as_str)
    }

    fn file(&self, slot: Slot) -> Option<&File> {
        match slot {
            Slot::Avatar => self.avatar.as_ref(),
            Slot::Banner => self.banner.as_ref(),
        }
    }
}

fn fail<T>(code: &'static str, message: impl Into<String>) -> Result<T> {
    Err(ApiError::new(code, 400, message))
}

/// Counts as JavaScript does, so the limits are the same as in the form.
fn length(text: &str) -> usize {
    text.encode_utf16().count()
}

/// Removes characters that hide text or reverse its direction. `None` removes the name.
fn display_name(text: &str) -> Result<Option<String>> {
    const JOINER: char = '\u{200d}';
    let hidden = |letter: &char| {
        // Emoji sequences need the joiner.
        *letter != JOINER && matches!(letter.general_category(), GeneralCategory::Control | GeneralCategory::Format)
    };
    let text: String = text
        .nfc()
        .map(|letter| if letter.is_whitespace() { ' ' } else { letter })
        .filter(|letter| !hidden(letter))
        .collect();
    let name = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.chars().count() > MAX_DISPLAY_NAME {
        let message = format!("Display name must be {MAX_DISPLAY_NAME} characters or less");
        return fail("user.displayNameTooLong", message);
    }
    Ok((!name.is_empty()).then_some(name))
}

fn username(text: &str) -> Result<()> {
    if !text.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'_') {
        return fail("user.usernameInvalid", "Username can only contain letters, numbers and underscores");
    }
    if text.len() > 20 {
        return fail("user.usernameLength", "Username must be between 1 and 20 characters");
    }
    // The feed shows this name for a removed author.
    if text.eq_ignore_ascii_case("deleted") {
        return fail("user.usernameTaken", "Username already taken");
    }
    Ok(())
}

/// Applies the text fields of the form to a copy of the user.
fn edit(user: &mut Value, form: &Form) -> Result<()> {
    if let Some(name) = form.text("username").filter(|name| !name.is_empty()) {
        username(name)?;
        user["username"] = json!(name);
    }
    if let Some(id) = form.text("discordId").map(str::trim) {
        if !id.is_empty() && !((17..=19).contains(&id.len()) && id.bytes().all(|byte| byte.is_ascii_digit())) {
            return fail("user.invalidDiscordId", "Invalid Discord ID format");
        }
        user["discordId"] = json!(id);
    }
    for field in ["blurAdultContent", "hideAdultFromSearch", "hideUnmatchedLogsAlert"] {
        if let Some(value) = form.text(field) {
            user["settings"][field] = json!(value == "true");
        }
    }
    if let Some(zone) = form.text("timezone") {
        if zone.parse::<chrono_tz::Tz>().is_err() {
            return fail("user.invalidTimezone", "Invalid timezone");
        }
        user["settings"]["timezone"] = json!(zone);
    }
    for (field, max, message) in [
        ("weekStartsOn", 1, "Invalid week start day"),
        ("dayStartHour", MAX_DAY_START_HOUR, "Invalid day start hour"),
    ] {
        if let Some(value) = form.text(field) {
            let number = value.parse().ok().filter(|number: &i64| (0..=max).contains(number));
            user["settings"][field] = json!(number.ok_or_else(|| ApiError::invalid(message))?);
        }
    }
    if let Some(name) = form.text("displayName") {
        user["displayName"] = json!(display_name(name)?);
    }
    if let Some(about) = form.text("about") {
        if length(about) > MAX_ABOUT {
            return fail("user.aboutTooLong", "About me must be 2000 characters or less");
        }
        user["about"] = json!(about);
    }
    Ok(())
}

/// The new image of a place, or `None` when the form does not send one.
fn new_image(form: &Form, slot: Slot) -> Result<Option<File>> {
    let name = slot.name();
    let error = |codes: [&'static str; 2], message: String| Err(ApiError::new(codes[slot as usize], 400, message));
    let crop = form.text(&format!("{name}Crop")).filter(|text| !text.is_empty());
    let crop = crop.map(|text| Crop::parse(text, &format!("{name}Crop"))).transpose()?;
    let Some(file) = form.file(slot) else {
        if crop.is_some() {
            return error(
                ["upload.avatarCropWithoutFile", "upload.bannerCropWithoutFile"],
                format!("{name}Crop was provided without a file"),
            );
        }
        return Ok(None);
    };
    if removes(form, slot) {
        return error(
            ["upload.avatarRemoveWithUpload", "upload.bannerRemoveWithUpload"],
            format!("Cannot remove and upload the {name} in the same request"),
        );
    }
    file.check()?;
    let bytes = match crop {
        None => file.bytes.clone(),
        Some(crop) if file.is_gif() => uploads::crop_gif(&file.bytes, crop)?,
        Some(_) => {
            return error(
                ["upload.avatarCropGifOnly", "upload.bannerCropGifOnly"],
                format!("{name}Crop is only supported for GIF uploads"),
            )
        }
    };
    let file = File { mime: file.mime.clone(), bytes };
    file.check()?;
    Ok(Some(file))
}

fn removes(form: &Form, slot: Slot) -> bool {
    form.text(&format!("remove{}", if slot == Slot::Avatar { "Avatar" } else { "Banner" })) == Some("true")
}

/// Saves the profile form. An error leaves the profile and the files as they were.
pub fn update_profile(store: &mut Store, folder: &Path, form: &Form) -> Result<()> {
    let mut user = owner(store).clone();
    edit(&mut user, form)?;
    let mut images = Vec::new();
    for slot in Slot::ALL {
        images.push((slot, new_image(form, slot)?));
    }

    let (mut new_files, mut old_files) = (Vec::new(), Vec::new());
    let mut save = || {
        for (slot, image) in &images {
            let url = match image {
                Some(file) => uploads::save(folder, *slot, file)?,
                None if removes(form, *slot) => String::new(),
                None => continue,
            };
            new_files.push(url.clone());
            old_files.extend(user[slot.name()].as_str().map(String::from));
            user[slot.name()] = json!(url);
        }
        store.apply(vec![user::change(store, |saved| *saved = user.clone())])
    };
    let result = save();
    let unused = if result.is_ok() { old_files } else { new_files };
    unused.iter().for_each(|url| uploads::delete(folder, url));
    result
}

/// Changes one field of the settings.
fn set(store: &mut Store, field: &str, value: Value) -> Result<()> {
    let change = user::change(store, |user| user["settings"][field] = value);
    store.apply(vec![change])
}

pub fn stats_layout(store: &mut Store, body: &Value) -> Result<Value> {
    let Some(groups) = body["layout"].as_array() else {
        return fail("layout.mustBeArrayOfGroups", "Layout must be an array of groups");
    };
    let mut layout = Vec::new();
    for group in groups {
        if !group.is_object() {
            return fail("layout.groupMustBeObject", "Each group must be an object");
        }
        known_id(group, &STATS_GROUPS, "layout.invalidGroupId")?;
        if !group["visible"].is_boolean() {
            return fail("layout.groupNeedsVisible", "Each group must have a boolean visible field");
        }
        let Some(cards) = group["cards"].as_array() else {
            return fail("layout.groupNeedsCards", "Each group must have a cards array");
        };
        for card in cards {
            if !card.is_object() {
                return fail("layout.cardMustBeObject", "Each card must be an object");
            }
            known_id(card, &STATS_CARDS, "layout.invalidCardId")?;
            if !card["visible"].is_boolean() {
                return fail("layout.cardNeedsVisible", "Each card must have a boolean visible field");
            }
        }
        let mut group = pick(group, &["id", "visible"]);
        group["cards"] = cards.iter().map(|card| pick(card, &["id", "visible"])).collect();
        layout.push(group);
    }
    set(store, "statsLayout", json!(layout))?;
    Ok(json!({ "message": "Stats layout updated successfully", "statsLayout": layout }))
}

fn known_id(item: &Value, known: &[&str], code: &'static str) -> Result<()> {
    if item["id"].as_str().is_some_and(|id| known.contains(&id)) {
        return Ok(());
    }
    let id = item["id"].as_str().map_or_else(|| item["id"].to_string(), String::from);
    Err(ApiError::new(code, 400, format!("Invalid id: {id}")).params(json!({ "id": id })))
}

pub fn profile_layout(store: &mut Store, body: &Value) -> Result<Value> {
    let Some(widgets) = body["layout"].as_array() else {
        return fail("layout.mustBeArrayOfWidgets", "Layout must be an array of widgets");
    };
    let mut seen = HashSet::new();
    for widget in widgets {
        if !widget.is_object() {
            return fail("layout.widgetMustBeObject", "Each widget must be an object");
        }
        known_id(widget, &PROFILE_WIDGETS, "layout.invalidWidgetId")?;
        if !seen.insert(widget["id"].as_str()) {
            let error = ApiError::new("layout.duplicateWidgetId", 400, format!("Duplicate widget id: {}", widget["id"]));
            return Err(error.params(json!({ "id": widget["id"] })));
        }
        if !widget["visible"].is_boolean() {
            return fail("layout.widgetNeedsVisible", "Each widget must have a boolean visible field");
        }
    }
    let layout: Vec<Value> = widgets.iter().map(|widget| pick(widget, &["id", "visible"])).collect();
    set(store, "profileLayout", json!(layout))?;
    Ok(json!({ "message": "Profile layout updated successfully", "profileLayout": layout }))
}

pub fn social_privacy(store: &mut Store, body: &Value) -> Result<Value> {
    let wanted = &body["socialPrivacy"];
    if !wanted.is_object() {
        return fail("privacy.invalidSettings", "Social privacy settings are required");
    }
    let invalid = |field: &str| {
        let error = ApiError::new("privacy.invalidVisibility", 400, format!("Invalid visibility for {field}"));
        error.params(json!({ "field": field }))
    };
    let mut next = json!({});
    for (field, choices, default) in [
        ("profile", VISIBILITIES, "public"),
        ("immersionActivity", VISIBILITIES, "public"),
        ("statistics", VISIBILITIES, "public"),
        ("commenting", COMMENT_PERMISSIONS, "everyone"),
    ] {
        let value = if wanted[field].is_null() { default } else { wanted[field].as_str().unwrap_or_default() };
        if !choices.contains(&value) {
            return Err(invalid(field));
        }
        next[field] = json!(value);
    }
    next["immersionPresence"] = match wanted.get("immersionPresence") {
        // A client without this field keeps the saved value.
        None => json!(owner(store)["settings"]["socialPrivacy"]["immersionPresence"] != false),
        Some(value) if value.is_boolean() => value.clone(),
        Some(_) => return Err(invalid("immersionPresence")),
    };
    set(store, "socialPrivacy", next.clone())?;
    Ok(json!({ "message": "Social privacy updated successfully", "socialPrivacy": next }))
}

pub fn digest(store: &mut Store, body: &Value) -> Result<Value> {
    let mut next = crate::insights::digest(store);
    for field in ["weekly", "monthly"] {
        match body.get(field) {
            None => {}
            Some(value) if value.is_boolean() => next[field] = value.clone(),
            Some(_) => return fail("insights.invalidDigest", "Use true or false"),
        }
    }
    // Keep the keys of the sent periods, so a toggle does not send a period again.
    let mut saved = owner(store)["settings"]["insightsDigest"].clone();
    if !saved.is_object() {
        saved = json!({});
    }
    saved["weekly"] = next["weekly"].clone();
    saved["monthly"] = next["monthly"].clone();
    set(store, "insightsDigest", saved)?;
    Ok(next)
}

pub fn hide_recent_media(store: &mut Store, body: &Value) -> Result<Value> {
    let Some(id) = body["mediaId"].as_str().filter(|id| !id.is_empty()) else {
        return fail("immersionList.mediaIdRequired", "Valid mediaId is required");
    };
    let mut hidden = owner(store)["settings"]["hiddenRecentMedia"].as_array().cloned().unwrap_or_default();
    hidden.retain(|item| item != id);
    let message = match body["action"].as_str() {
        Some("add") => {
            hidden.push(json!(id));
            "Media hidden successfully"
        }
        Some("remove") => "Media restored successfully",
        _ => return fail("favorites.invalidAction", "Action must be \"add\" or \"remove\""),
    };
    set(store, "hiddenRecentMedia", json!(hidden))?;
    Ok(json!({ "message": message, "hiddenRecentMedia": hidden }))
}

/// The hidden titles in the order in which the user hid them.
pub fn hidden_recent_media(store: &Store) -> Vec<Value> {
    let hidden = owner(store)["settings"]["hiddenRecentMedia"].as_array().into_iter().flatten();
    let report = |id: &str| {
        let logs = store.logs().filter(|log| log.media_id.as_deref() == Some(id));
        let log: &Log = logs.max_by_key(|log| log.date)?;
        let media = store.media(id, &log.kind).unwrap_or(&Value::Null);
        Some(json!({
            "contentId": id,
            "type": media["type"].as_str().unwrap_or(&log.kind),
            "title": media["title"],
            "contentImage": media["contentImage"],
            "coverImage": media["coverImage"],
            "isAdult": media["isAdult"].as_bool().unwrap_or(log.is_adult),
            "isAdultImage": media["isAdultImage"] == true,
        }))
    };
    hidden.filter_map(Value::as_str).filter_map(report).collect()
}

fn read_themes(value: &Value) -> Option<Vec<Value>> {
    let items = value.as_array().filter(|items| items.len() <= MAX_THEMES)?;
    let (mut ids, mut names) = (HashSet::new(), HashSet::new());
    let mut themes = Vec::new();
    for item in items {
        let (id, name) = (item["id"].as_str()?, item["name"].as_str()?.trim());
        let valid_id = (1..=64).contains(&id.len())
            && id.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-');
        let valid_name = !name.is_empty() && length(name) <= 40;
        if !valid_id || !valid_name || !ids.insert(id) || !names.insert(name.to_lowercase()) {
            return None;
        }
        let mut theme = json!({ "id": id, "name": name });
        for field in THEME_COLORS {
            theme[field] = json!(item[field].as_str().filter(|color| is_color(color))?.to_lowercase());
        }
        themes.push(theme);
    }
    Some(themes)
}

fn base_theme(id: &str) -> Option<&str> {
    id.strip_prefix("builtin:").filter(|name| BASE_THEMES.contains(name))
}

pub fn custom_themes(store: &mut Store, body: &Value) -> Result<Value> {
    let profile_theme = &body["profileThemeId"];
    let themes = read_themes(&body["themes"]).filter(|themes| {
        let known = |id: &str| base_theme(id).is_some() || themes.iter().any(|theme| theme["id"] == id);
        profile_theme.is_null() || profile_theme.as_str().is_some_and(known)
    });
    let Some(themes) = themes else {
        return fail("customization.invalidValue", "Choose up to 10 named themes and a valid profile theme");
    };
    let change = user::change(store, |user| {
        user["settings"]["customThemes"] = json!(themes);
        user["settings"]["profileThemeId"] = profile_theme.clone();
    });
    store.apply(vec![change])?;
    Ok(json!({ "themes": themes, "profileThemeId": profile_theme }))
}

/// The theme of the profile page: the colors of a saved theme, or the name of a built-in one.
pub fn profile_theme(store: &Store) -> Option<(&'static str, Value)> {
    let settings = &owner(store)["settings"];
    let id = settings["profileThemeId"].as_str()?;
    if let Some(name) = base_theme(id) {
        return Some(("profileBaseTheme", json!(name)));
    }
    let theme = settings["customThemes"].as_array()?.iter().find(|theme| theme["id"] == id)?;
    Some(("profileTheme", pick(theme, &THEME_COLORS)))
}

/// The favorites with their titles. The title is null when no source has it.
pub fn favorites(store: &Store) -> Vec<Value> {
    let saved = owner(store)["favorites"].as_array().into_iter().flatten();
    saved
        .map(|favorite| {
            let text = |field: &str| favorite[field].as_str().unwrap_or_default();
            let mut favorite = favorite.clone();
            favorite["media"] =
                json!(store.known(text("mediaId"), text("mediaType")).map(|media| pick(media, &PREVIEW)));
            favorite
        })
        .collect()
}

pub fn update_favorites(store: &mut Store, body: &Value) -> Result<()> {
    let Some(items) = body["favorites"].as_array() else {
        return fail("favorites.mustBeArray", "Favorites must be an array");
    };
    let limit = |code, max: usize, message: String| Err(ApiError::new(code, 400, message).params(json!({ "max": max })));
    if items.len() > MAX_FAVORITES {
        return limit("favorites.tooMany", MAX_FAVORITES, format!("You can save at most {MAX_FAVORITES} favorites"));
    }
    let saved = owner(store)["favorites"].as_array().cloned().unwrap_or_default();
    let now = json!(date_text(&Utc::now()));
    let mut favorites = Vec::new();
    for (order, item) in items.iter().enumerate() {
        if !item.is_object() {
            return fail("favorites.itemMustBeObject", "Each favorite must be an object");
        }
        let Some(id) = item["mediaId"].as_str().map(str::trim).filter(|id| !id.is_empty()) else {
            return fail("favorites.mediaIdRequired", "Each favorite needs a valid mediaId");
        };
        let Some(kind) = item["mediaType"].as_str().filter(|kind| TYPES.contains(kind)) else {
            let error = ApiError::new("favorites.invalidMediaType", 400, format!("Invalid mediaType: {}", item["mediaType"]));
            return Err(error.params(json!({ "mediaType": item["mediaType"] })));
        };
        let old = saved.iter().find(|old| old["mediaId"] == id && old["mediaType"] == kind);
        let added = old.map_or(&now, |old| &old["addedAt"]);
        let mut favorite = json!({ "mediaId": id, "mediaType": kind, "order": order, "addedAt": added });
        if !item["note"].is_null() {
            let Some(note) = item["note"].as_str().map(str::trim) else {
                return fail("immersionList.noteMustBeString", "Note must be a string");
            };
            if length(note) > MAX_FAVORITE_NOTE {
                let message = format!("Note must be {MAX_FAVORITE_NOTE} characters or fewer");
                return limit("favorites.noteTooLong", MAX_FAVORITE_NOTE, message);
            }
            if !note.is_empty() {
                favorite["note"] = json!(note);
            }
        }
        favorites.push(favorite);
    }
    store.apply(vec![user::change(store, |user| user["favorites"] = json!(favorites))])
}

/// Adds time and characters from before the app. They count only in the totals of the statistics.
pub fn add_manual_immersion(store: &mut Store, body: &Value) -> Result<Value> {
    let invalid = || ApiError::invalid("Invalid immersion totals");
    let read = |field: &str| body[field].as_f64().filter(|value| *value >= 0.0).ok_or_else(invalid);
    let chars = read("chars")?;
    let hours = match body["mode"].as_str() {
        Some("total") => vec![("time", read("totalHours")?)],
        Some("split") => vec![("readingTime", read("readingHours")?), ("listeningTime", read("listeningHours")?)],
        _ => return Err(invalid()),
    };
    let sum: f64 = hours.iter().map(|(_, hours)| hours).sum();
    if chars.fract() != 0.0 || chars > MAX_MANUAL_CHARS || sum > MAX_MANUAL_HOURS || (sum == 0.0 && chars == 0.0) {
        return Err(invalid());
    }
    let mut manual = json!({});
    for field in ["time", "readingTime", "listeningTime", "chars"] {
        manual[field] = number(owner(store)["manualImmersion"][field].as_f64().unwrap_or(0.0));
    }
    let mut add = |field: &str, value: f64| manual[field] = number(manual[field].as_f64().unwrap_or(0.0) + value);
    add("chars", chars);
    hours.into_iter().for_each(|(field, hours)| add(field, round(hours * 60.0, 1.0)));
    store.apply(vec![user::change(store, |user| user["manualImmersion"] = manual.clone())])?;
    Ok(manual)
}

/// Deletes the logs and everything that belongs to them, and resets the settings. The names, the
/// favorites, the media lists, the reviews, and the customization stay.
pub fn clear_data(store: &mut Store, folder: &Path, body: &Value) -> Result<()> {
    if body["username"] != owner(store)["username"] {
        let message = "Username does not match. Please type your username to confirm.";
        return fail("user.usernameConfirmMismatch", message);
    }
    let files = Slot::ALL.map(|slot| owner(store)[slot.name()].as_str().unwrap_or_default().to_string());
    let mut changes: Vec<Change> = store.logs().map(|log| Change::DeleteLog(log.id.clone())).collect();
    let media = store.all_media().filter_map(|media| media["contentId"].as_str());
    changes.extend(media.map(|id| Change::DeleteMedia(id.into())));
    let deleted = [
        Kind::Tag, Kind::DailyGoal, Kind::LongTermGoal, Kind::MediaStatus, Kind::Reaction, Kind::Comment, Kind::PlaySession,
        Kind::Forecast, Kind::Notification,
    ];
    for kind in deleted {
        changes.extend(store.document_ids(kind).map(|id| Change::Delete(kind, id.into())));
    }
    for id in store.document_ids(Kind::TextSession) {
        changes.extend([Change::Delete(Kind::TextSession, id.into()), Change::DeleteLines(id.into())]);
    }
    changes.push(user::change(store, |user| {
        for field in ["avatar", "banner", "about", "discordId"] {
            user[field] = json!("");
        }
        user["titles"] = json!([]);
        user["pinnedActivity"] = Value::Null;
        user["settings"] = user::default_settings();
        user["manualImmersion"] = json!({});
    }));
    store.apply(changes)?;
    files.iter().for_each(|url| uploads::delete(folder, url));
    Ok(())
}
