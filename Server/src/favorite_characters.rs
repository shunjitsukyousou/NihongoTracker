//! The characters that the owner pinned to the profile. They are in the field `favoriteCharacters` of the owner.
use chrono::Utc;
use serde_json::{json, Value};

use crate::covers;
use crate::error::{ApiError, Result};
use crate::log::date_text;
use crate::media::{pick, preview};
use crate::settings::favorite_note;
use crate::store::Store;
use crate::user::{self, owner};

const MAX: usize = 50;
const FIELD: &str = "favoriteCharacters";

fn saved(store: &Store) -> Vec<Value> {
    owner(store)[FIELD].as_array().cloned().unwrap_or_default()
}

fn save(store: &mut Store, characters: Vec<Value>) -> Result<()> {
    store.apply(vec![user::change(store, |user| user[FIELD] = json!(characters))])
}

/// The pinned characters in the order of the owner. The title is null when no source has it.
pub fn list(store: &Store) -> Vec<Value> {
    let with_title = |mut character: Value| {
        let title = covers::title_of(&json!({ "type": character["mediaType"], "mediaId": character["mediaId"] }));
        let media = title.and_then(|(kind, id)| store.known(&id, &kind)).map(|media| preview(store, media));
        character["media"] = json!(media);
        character
    };
    saved(store).into_iter().map(with_title).collect()
}

/// The addresses of the images, for the copies on this computer.
pub fn images(store: &Store) -> impl Iterator<Item = &str> {
    owner(store)[FIELD].as_array().into_iter().flatten().filter_map(|character| character["image"].as_str())
}

/// Pins a character of a title. The pin keeps the name and the image, so the profile needs no source.
/// A second pin of a character changes nothing.
pub fn pin(store: &mut Store, kind: &str, media_id: &str, character: &Value) -> Result<()> {
    let mut characters = saved(store);
    if characters.iter().any(|saved| saved["characterId"] == character["characterId"]) {
        return Ok(());
    }
    if characters.len() >= MAX {
        let error = ApiError::new("favorites.tooMany", 400, format!("You can save at most {MAX} favorites"));
        return Err(error.params(json!({ "max": MAX })));
    }
    let mut pin = pick(character, &["characterId", "name", "original", "image", "isAdultImage"]);
    (pin["mediaType"], pin["mediaId"]) = (json!(kind), json!(media_id));
    pin["addedAt"] = json!(date_text(&Utc::now()));
    characters.push(pin);
    save(store, characters)
}

pub fn unpin(store: &mut Store, id: &str) -> Result<()> {
    let mut characters = saved(store);
    let before = characters.len();
    characters.retain(|character| character["characterId"] != id);
    if characters.len() == before { Ok(()) } else { save(store, characters) }
}

/// Saves the order and the notes. A pin that is not in the list goes away, and an unknown one stays out.
pub fn arrange(store: &mut Store, body: &Value) -> Result<()> {
    let Some(items) = body["characters"].as_array() else {
        return Err(ApiError::new("favorites.mustBeArray", 400, "Favorites must be an array"));
    };
    let mut left = saved(store);
    let mut characters = Vec::new();
    for item in items {
        let note = favorite_note(item)?;
        let Some(place) = left.iter().position(|character| character["characterId"] == item["characterId"]) else { continue };
        let mut character = left.remove(place);
        let fields = character.as_object_mut().expect("a pin is an object");
        match note {
            Some(note) => fields.insert("note".into(), json!(note)),
            None => fields.remove("note"),
        };
        characters.push(character);
    }
    save(store, characters)
}
