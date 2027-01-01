//! The moments that the owner writes into the story, such as an exam. They sync.
use chrono::{NaiveDate, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::languages;
use crate::log::{date_text, new_id};
use crate::media;
use crate::store::{Change, Kind, Store};
use crate::user::day_rule;
use crate::wrapped::title_report;

const MAX_TEXT: usize = 500;

fn not_found() -> ApiError {
    ApiError::new("storyMoment.notFound", 404, "This moment is gone")
}

fn day_of(moment: &Value) -> Option<NaiveDate> {
    moment["day"].as_str()?.parse().ok()
}

/// The moments for the story, from the oldest. One without a language is in the story of each language.
pub fn all(store: &Store) -> Vec<(NaiveDate, Value)> {
    let is_shown = |moment: &&Value| store.scope().is_none_or(|scope| moment["language"].as_str().is_none_or(|code| code == scope));
    let mut moments: Vec<&Value> = store.documents(Kind::StoryMoment).filter(is_shown).collect();
    moments.sort_by(|a, b| a["createdAt"].as_str().cmp(&b["createdAt"].as_str()));
    let view = |moment: &Value| {
        // The app can lose a title without logs. The text of the moment then stays alone.
        let title = moment["type"].as_str().zip(moment["mediaId"].as_str());
        let media = title.and_then(|(kind, id)| Some(title_report(store, kind, store.known(id, kind)?)));
        let view = json!({
            "kind": "own", "id": moment["_id"], "text": moment["text"], "language": moment["language"], "media": media,
        });
        Some((day_of(moment)?, view))
    };
    moments.into_iter().filter_map(view).collect()
}

/// Puts the fields of a request on a moment. A field that the request does not have stays.
fn change(store: &Store, moment: &mut Value, body: &Value) -> Result<()> {
    if !body["text"].is_null() {
        let text = body["text"].as_str().ok_or_else(|| ApiError::invalid("Invalid moment"))?.trim();
        if text.chars().count() > MAX_TEXT {
            let message = format!("Use {MAX_TEXT} characters or fewer");
            return Err(ApiError::new("storyMoment.tooLong", 400, message).params(json!({ "max": MAX_TEXT.to_string() })));
        }
        moment["text"] = json!(text);
    }
    if moment["text"].as_str().is_none_or(str::is_empty) {
        return Err(ApiError::new("storyMoment.textRequired", 400, "Write what happened"));
    }
    if !body["day"].is_null() {
        moment["day"] = body["day"].clone();
    }
    let today = day_rule(store).day_of(Utc::now());
    let day = day_of(moment).filter(|day| *day <= today);
    let day = day.ok_or_else(|| ApiError::new("storyMoment.dayInvalid", 400, "Choose a day up to today"))?;
    moment["day"] = json!(day.to_string());
    if let Some(language) = body.get("language") {
        let code = language.as_str().map(|text| languages::parse(text).ok_or_else(|| ApiError::invalid("Invalid language")));
        moment["language"] = json!(code.transpose()?);
    }
    if let Some(id) = body.get("mediaId") {
        let kind = &body["type"];
        let is_title = kind.as_str().is_some_and(|kind| media::TYPES.contains(&kind)) && id.as_str().is_some_and(|id| !id.is_empty());
        if !is_title && !id.is_null() {
            return Err(ApiError::invalid("Invalid media"));
        }
        moment["mediaId"] = id.clone();
        moment["type"] = if is_title { kind.clone() } else { Value::Null };
    }
    Ok(())
}

fn save(store: &mut Store, moment: Value) -> Result<Value> {
    store.apply(vec![Change::Put(Kind::StoryMoment, moment["_id"].as_str().unwrap_or_default().into(), moment.clone())])?;
    Ok(moment)
}

pub fn add(store: &mut Store, body: &Value) -> Result<Value> {
    let mut moment = json!({
        "_id": new_id(), "text": "", "day": null, "language": null, "type": null, "mediaId": null,
        "createdAt": date_text(&Utc::now()),
    });
    change(store, &mut moment, body)?;
    save(store, moment)
}

pub fn update(store: &mut Store, id: &str, body: &Value) -> Result<Value> {
    let mut moment = store.document(Kind::StoryMoment, id).ok_or_else(not_found)?.clone();
    change(store, &mut moment, body)?;
    save(store, moment)
}

pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    store.document(Kind::StoryMoment, id).ok_or_else(not_found)?;
    store.apply(vec![Change::Delete(Kind::StoryMoment, id.into())])
}
