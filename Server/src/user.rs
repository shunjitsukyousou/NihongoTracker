//! The one account of the app.
use chrono::{DateTime, Utc};
use chrono_tz::Tz;
use serde_json::{json, Map, Value};

use crate::customization;
use crate::day::DayRule;
use crate::error::Result;
use crate::log::{date_text, new_id};
use crate::notifications::{self, New};
use crate::settings;
use crate::stats;
use crate::store::{Change, Kind, Store};

const DEFAULT_USERNAME: &str = "learner";

pub fn default_settings() -> Value {
    json!({
        "blurAdultContent": true,
        "customThemes": [],
        "profileThemeId": null,
        "hideAdultFromSearch": false,
        "timezone": "UTC",
        "timezoneChosen": false,
        "weekStartsOn": 1,
        "dayStartHour": 0,
        "immersionLanguages": ["ja"],
        "hiddenRecentMedia": [],
        "statsLayout": [],
        "profileLayout": [],
        "notificationsLastViewedAt": null,
        "insightsDigest": { "weekly": false, "monthly": false },
        "lastSeenChangelogAt": null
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

/// Takes the time zone of the computer until the user chooses one. Without this, days end at midnight
/// in UTC, so evening logs count for the wrong day.
pub fn take_time_zone(store: &mut Store, zone: &str, now: DateTime<Utc>) -> Result<()> {
    let settings = &owner(store)["settings"];
    // Older versions had no `timezoneChosen`, so any other zone is a choice of the user.
    let is_chosen = settings["timezoneChosen"] == true || settings["timezone"].as_str().is_some_and(|zone| zone != "UTC");
    let is_utc = zone.parse::<Tz>().map_or(true, |zone| [Tz::UTC, Tz::Etc__UTC, Tz::Etc__UCT].contains(&zone));
    if is_chosen || is_utc {
        return Ok(());
    }
    let mut changes = vec![change(store, |user| user["settings"]["timezone"] = json!(zone))];
    // The days, streaks, and goals of earlier logs change, so the user must know why.
    if store.logs().next().is_some() {
        changes.push(notifications::create(
            New {
                kind: "system",
                title: format!("Your time zone is now {zone}"),
                title_key: None,
                body: Some("It was UTC, so evening logs could count for another day. Your streaks and days use the new zone.".into()),
                body_key: None,
                link: Some("/settings?tab=preferences".into()),
                entity_type: None,
                entity_id: None,
                meta: Map::new(),
                expire_at: None,
            },
            now,
        ));
    }
    store.apply(changes)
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

/// The account as the frontend reads it.
pub fn authenticated(store: &Store, stem_xp: i64) -> Value {
    let mut user = owner(store).clone();
    user["stats"] = stats::user_stats(store, day_rule(store), Utc::now(), stem_xp);
    user["favorites"] = json!(settings::favorites(store));
    if user["discordId"].is_null() {
        user["discordId"] = json!("");
    }
    user
}

pub fn profile(store: &Store, stem_xp: i64) -> Value {
    let mut user = authenticated(store, stem_xp);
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
    user
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::log::Log;

    #[test]
    fn takes_the_time_zone_until_the_user_chooses_one() {
        let new = || {
            let mut store = Store::in_memory().unwrap();
            ensure_owner(&mut store, None).unwrap();
            store
        };
        let take = |store: &mut Store, zone| take_time_zone(store, zone, Utc::now()).unwrap();
        let zone = |store: &Store| owner(store)["settings"]["timezone"].as_str().unwrap().to_string();
        let messages = |store: &Store| store.documents(Kind::Notification).count();

        let mut store = new();
        take(&mut store, "Not/AZone");
        assert_eq!(zone(&store), "UTC");
        take(&mut store, "America/Sao_Paulo");
        take(&mut store, "Asia/Tokyo");
        assert_eq!((zone(&store).as_str(), messages(&store)), ("America/Sao_Paulo", 0), "a trip does not move the days");

        let mut store = new();
        let log = Log { id: "a".into(), kind: "audio".into(), ..Log::default() };
        store.apply(vec![Change::PutLog(Box::new(log))]).unwrap();
        take(&mut store, "America/Sao_Paulo");
        assert_eq!(messages(&store), 1, "the days of earlier logs change");

        let mut store = new();
        let chosen = change(&store, |user| user["settings"]["timezoneChosen"] = json!(true));
        store.apply(vec![chosen]).unwrap();
        take(&mut store, "America/Sao_Paulo");
        assert_eq!(zone(&store), "UTC", "the user chose UTC");
    }
}
