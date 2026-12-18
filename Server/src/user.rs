//! The one account of the app.
use chrono::Utc;
use serde_json::{json, Map, Value};

use crate::customization;
use crate::day::DayRule;
use crate::error::Result;
use crate::log::{date_text, new_id};
use crate::settings;
use crate::stats;
use crate::store::{Change, Kind, Store};

const DEFAULT_USERNAME: &str = "learner";

pub fn default_settings() -> Value {
    json!({
        "blurAdultContent": true,
        "customThemes": [],
        "profileThemeId": null,
        "hideUnmatchedLogsAlert": false,
        "hideAdultFromSearch": false,
        "timezone": "UTC",
        "weekStartsOn": 1,
        "dayStartHour": 0,
        "immersionLanguages": ["ja"],
        "hiddenRecentMedia": [],
        "statsLayout": [],
        "profileLayout": [],
        "notificationsLastViewedAt": null,
        "insightsDigest": { "weekly": false, "monthly": false },
        "lastSeenChangelogAt": null,
        "socialPrivacy": {
            "profile": "public", "immersionActivity": "public", "statistics": "public",
            "commenting": "everyone", "immersionPresence": true
        }
    })
}

fn default_user(username: &str) -> Value {
    let now = date_text(&Utc::now());
    json!({
        "_id": new_id(),
        "username": username,
        "displayName": null,
        "verified": false,
        "avatar": "",
        "banner": "",
        "about": "",
        "titles": [],
        "roles": ["user", "admin"],
        "favorites": [],
        "createdAt": now,
        "updatedAt": now,
        "settings": default_settings(),
        "customization": customization::default(),
    })
}

/// Creates the owner on the first start.
pub fn ensure_owner(store: &mut Store, username: Option<String>) -> Result<()> {
    if store.documents(Kind::User).next().is_some() {
        return Ok(());
    }
    let user = default_user(username.as_deref().unwrap_or(DEFAULT_USERNAME));
    let id = user["_id"].as_str().unwrap_or_default().to_string();
    store.apply(vec![Change::Put(Kind::User, id, user)])
}

pub fn owner(store: &Store) -> &Value {
    store.documents(Kind::User).next().expect("ensure_owner runs at the start")
}

pub fn owner_id(store: &Store) -> String {
    owner(store)["_id"].as_str().unwrap_or_default().to_string()
}

pub fn hides_adult(store: &Store) -> bool {
    owner(store)["settings"]["hideAdultFromSearch"] == true
}

pub fn day_rule(store: &Store) -> DayRule {
    let settings = &owner(store)["settings"];
    DayRule::new(
        settings["timezone"].as_str().unwrap_or("UTC"),
        settings["dayStartHour"].as_i64().unwrap_or(0),
    )
}

/// Saves a changed copy of the owner.
pub fn change(store: &Store, edit: impl FnOnce(&mut Value)) -> Change {
    let mut user = owner(store).clone();
    edit(&mut user);
    user["updatedAt"] = json!(date_text(&Utc::now()));
    Change::Put(Kind::User, owner_id(store), user)
}

/// The account as the frontend reads it. All cosmetics are free in this version, so the client
/// gets the highest tier with a hidden badge until the interface drops the tiers.
pub fn authenticated(store: &Store) -> Value {
    let mut user = owner(store).clone();
    user["stats"] = stats::user_stats(store, day_rule(store), Utc::now());
    user["favorites"] = json!(settings::favorites(store));
    if user["discordId"].is_null() {
        user["discordId"] = json!("");
    }
    user["patreon"] = json!({ "tier": "consumer", "isActive": true, "hideBadge": true });
    user["moderation"] = json!({ "banned": false, "banReason": "" });
    user
}

pub fn profile(store: &Store) -> Value {
    let mut user = authenticated(store);
    let signature = customization::signature(store, &user["stats"]);
    let id = user["_id"].clone();
    let layouts = [user["settings"]["statsLayout"].clone(), user["settings"]["profileLayout"].clone()];
    let fields: &mut Map<String, Value> = user.as_object_mut().expect("user is an object");
    let [stats_layout, profile_layout] = layouts;
    fields.insert("id".into(), id);
    fields.insert("signature".into(), signature);
    if let Some((field, theme)) = settings::profile_theme(store) {
        fields.insert(field.into(), theme);
    }
    fields.insert("statsLayout".into(), stats_layout);
    fields.insert("profileLayout".into(), profile_layout);
    fields.insert(
        "social".into(),
        json!({
            "followerCount": 0, "followingCount": 0,
            "isFollowing": false, "isFollowedBy": false, "mutualFollow": false
        }),
    );
    fields.insert(
        "socialAccess".into(),
        json!({ "profile": true, "statistics": true, "immersionActivity": true }),
    );
    user
}
