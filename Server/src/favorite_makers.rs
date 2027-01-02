//! The people and the studios that the owner added to the favorites. They are in the field `favoriteMakers` of
//! the owner. Each one keeps its name and some titles, so the profile needs no source.
use std::collections::HashMap;

use chrono::Utc;
use serde_json::{json, Value};

use crate::covers;
use crate::error::{ApiError, Result};
use crate::log::date_text;
use crate::makers::{self, Id};
use crate::media::pick;
use crate::series;
use crate::settings::favorite_note;
use crate::sources::{anilist, Works};
use crate::store::Store;
use crate::user::{self, hides_adult, owner};

const MAX: usize = 50;
const FIELD: &str = "favoriteMakers";
/// The titles of a preview.
const SHOWN: usize = 4;
/// The owner syncs the favorites, so each one keeps only some titles. They are more than a preview shows,
/// because the settings can hide some.
const KEPT: usize = 6;
const MAX_ROLES: usize = 2;

fn saved(store: &Store) -> Vec<Value> {
    owner(store)[FIELD].as_array().cloned().unwrap_or_default()
}

fn save(store: &mut Store, makers: Vec<Value>) -> Result<()> {
    store.apply(vec![user::change(store, |user| user[FIELD] = json!(makers))])
}

/// The name that the app gives a role of a source. `None` is a role that says little, such as a helper.
fn role_name(role: &str) -> Option<&'static str> {
    Some(match role {
        "Writer" => "Writer",
        "Director" => "Director",
        "Character design" => "Character design",
        "Art" => "Artist",
        "Music" => "Music",
        "Vocals" => "Vocals",
        "Voice actor" => "Voice actor",
        role => return anilist::role_name(role),
    })
}

/// What a maker mostly does. A role of only a few titles stays out.
pub fn main_roles(id: &str, titles: &[Value]) -> Vec<&'static str> {
    match Id::parse(id) {
        Some(Id::AnilistStudio(_)) => return vec!["Studio"],
        Some(Id::Vndb(id)) if id.starts_with('p') => return vec!["Developer"],
        Some(Id::Author(_)) => return vec!["Author"],
        _ => {}
    }
    let mut counts: Vec<(&str, usize)> = Vec::new();
    for role in titles.iter().filter_map(|title| title["roles"].as_array()).flatten() {
        let Some(role) = role.as_str().and_then(role_name) else { continue };
        match counts.iter_mut().find(|(known, _)| *known == role) {
            Some((_, count)) => *count += 1,
            None => counts.push((role, 1)),
        }
    }
    counts.sort_by_key(|(_, count)| std::cmp::Reverse(*count));
    let most = counts.first().map_or(0, |(_, count)| *count);
    counts.into_iter().filter(|(_, count)| count * 3 >= most).take(MAX_ROLES).map(|(role, _)| role).collect()
}

/// Joins the roles of a title that a source gives more than once.
fn joined(titles: &[Value]) -> Vec<Value> {
    let mut places: HashMap<(String, String), usize> = HashMap::new();
    let mut joined: Vec<Value> = Vec::new();
    for title in titles {
        let place = *places.entry((title["type"].to_string(), title["contentId"].to_string())).or_insert(joined.len());
        let Some(known) = joined.get_mut(place) else {
            joined.push(title.clone());
            continue;
        };
        for field in ["roles", "characters"] {
            let more = title[field].as_array().cloned().unwrap_or_default();
            match known[field].as_array_mut() {
                Some(list) => more.into_iter().for_each(|item| if !list.contains(&item) { list.push(item) }),
                None if !more.is_empty() => known[field] = json!(more),
                None => {}
            }
        }
    }
    joined
}

fn is_logged(store: &Store, title: &Value) -> bool {
    let mut title = title.clone();
    series::own_type(store, &mut title);
    store.title(title["contentId"].as_str().unwrap_or_default(), title["type"].as_str().unwrap_or_default()).is_some()
}

/// A maker with its titles of a source. The titles with a log come first.
fn describe(store: &Store, id: &str, works: &Works) -> Value {
    let mut titles = joined(&works.titles);
    titles.sort_by_key(|title| !is_logged(store, title));
    json!({
        "makerId": id, "name": works.name, "original": works.original,
        "roles": main_roles(id, &works.titles), "titles": titles,
    })
}

/// A maker as the pages show it. A title that got a log later is in the records of the makers.
fn view(store: &Store, mut maker: Value) -> Value {
    let hides_adult = hides_adult(store);
    let kept = maker["titles"].as_array().cloned().unwrap_or_default();
    let (mut titles, others): (Vec<Value>, Vec<Value>) = kept.into_iter().partition(|title| is_logged(store, title));
    titles.extend(makers::logged_titles(store, &maker));
    titles.extend(others);
    for title in &mut titles {
        series::own_type(store, title);
        covers::apply_to_card(store, title);
    }
    titles.retain(|title| !(hides_adult && title["isAdult"] == true));
    let mut titles = joined(&titles);
    titles.truncate(SHOWN);
    maker["titles"] = json!(titles);
    maker
}

/// A maker with a few of its titles, for the preview of a name.
pub fn preview(store: &Store, id: &str, works: &Works) -> Value {
    view(store, describe(store, id, works))
}

/// The favorites in the order of the owner.
pub fn list(store: &Store) -> Vec<Value> {
    saved(store).into_iter().map(|maker| view(store, maker)).collect()
}

/// The addresses of the covers, for the copies on this computer.
pub fn images(store: &Store) -> impl Iterator<Item = &str> {
    let titles = owner(store)[FIELD].as_array().into_iter().flatten().filter_map(|maker| maker["titles"].as_array());
    titles.flatten().filter_map(|title| title["contentImage"].as_str())
}

/// Adds a maker. A second time changes nothing.
pub fn add(store: &mut Store, id: &str, works: &Works) -> Result<()> {
    let mut makers = saved(store);
    if makers.iter().any(|saved| saved["makerId"] == id) {
        return Ok(());
    }
    if makers.len() >= MAX {
        let error = ApiError::new("favorites.tooMany", 400, format!("You can save at most {MAX} favorites"));
        return Err(error.params(json!({ "max": MAX })));
    }
    let mut maker = describe(store, id, works);
    if let Some(titles) = maker["titles"].as_array_mut() {
        titles.truncate(KEPT);
    }
    maker["addedAt"] = json!(date_text(&Utc::now()));
    makers.push(maker);
    save(store, makers)
}

pub fn remove(store: &mut Store, id: &str) -> Result<()> {
    let mut makers = saved(store);
    let before = makers.len();
    makers.retain(|maker| maker["makerId"] != id);
    if makers.len() == before { Ok(()) } else { save(store, makers) }
}

/// Saves the order and the notes. A favorite that is not in the list goes away, and an unknown one stays out.
pub fn arrange(store: &mut Store, body: &Value) -> Result<()> {
    let Some(items) = body["makers"].as_array() else {
        return Err(ApiError::new("favorites.mustBeArray", 400, "Favorites must be an array"));
    };
    let mut left = saved(store);
    let mut makers = Vec::new();
    for item in items {
        let note = favorite_note(item)?;
        let Some(place) = left.iter().position(|maker| maker["makerId"] == item["makerId"]) else { continue };
        let mut maker = pick(&left.remove(place), &["makerId", "name", "original", "roles", "titles", "addedAt"]);
        if let Some(note) = note {
            maker["note"] = json!(note);
        }
        makers.push(maker);
    }
    save(store, makers)
}

#[cfg(test)]
mod tests {
    use super::{joined, main_roles};
    use serde_json::json;

    #[test]
    fn names_what_a_maker_mostly_does() {
        let titles = |roles: &[&str]| roles.iter().map(|role| json!({ "roles": [role] })).collect::<Vec<_>>();
        assert_eq!(main_roles("s1", &titles(&["Writer", "Music", "Writer", "Music", "Writer"])), ["Writer", "Music"]);
        assert_eq!(main_roles("s1", &titles(&["Writer", "Writer", "Writer", "Writer", "Director"])), ["Writer"]);
        assert_eq!(main_roles("as1", &titles(&["Script (eps 1-3)", "Key Animation", "Theme Song Performance (OP)"])), ["Writer", "Vocals"]);
        assert_eq!(main_roles("as1", &titles(&["Key Animation"])), Vec::<&str>::new());
        assert_eq!((main_roles("p1", &[]), main_roles("ast1", &[])), (vec!["Developer"], vec!["Studio"]));
        assert_eq!(main_roles("author:猫", &[]), ["Author"]);
    }

    #[test]
    fn joins_the_roles_of_a_title() {
        let title = |kind: &str, role: &str| json!({ "type": kind, "contentId": "1", "roles": [role] });
        let found = joined(&[title("anime", "Director"), title("manga", "Art"), title("anime", "Script"), title("anime", "Director")]);
        assert_eq!(found.len(), 2);
        assert_eq!(found[0]["roles"], json!(["Director", "Script"]));
    }
}
