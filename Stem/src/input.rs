//! Reads the fields of a request. In a change, a field that is missing stays as it is, and `null`
//! removes the value.
use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::error::{Error, Result};
use crate::model::{parse_date, Pages};

const MAX_NOTE: usize = 5000;

/// A text without the spaces around it. An empty text counts as no value.
pub fn text(value: &Value, field: &str, max: usize) -> Result<Option<String>> {
    match value {
        Value::Null => Ok(None),
        Value::String(text) => {
            let text = text.trim();
            if text.chars().count() > max {
                let message = format!("The text is longer than {max} characters: {field}");
                return Err(Error::new("stem.textTooLong", 400, message).params(json!({ "max": max })));
            }
            Ok((!text.is_empty()).then(|| text.into()))
        }
        _ => Err(Error::invalid(field)),
    }
}

pub fn note(value: &Value) -> Result<String> {
    Ok(text(value, "note", MAX_NOTE)?.unwrap_or_default())
}

pub fn flag(value: &Value, field: &str) -> Result<bool> {
    value.as_bool().ok_or_else(|| Error::invalid(field))
}

pub fn whole(value: &Value, field: &str, min: i64, max: i64) -> Result<Option<i64>> {
    if value.is_null() {
        return Ok(None);
    }
    let number = value.as_i64().filter(|number| (min..=max).contains(number));
    number.map(Some).ok_or_else(|| Error::invalid(field))
}

pub fn date(value: &Value) -> Result<DateTime<Utc>> {
    value.as_str().and_then(parse_date).ok_or_else(|| Error::invalid("date"))
}

pub fn pages(value: &Value) -> Result<Option<Pages>> {
    if value.is_null() {
        return Ok(None);
    }
    let pages: Option<Pages> = serde_json::from_value(value.clone()).ok();
    let valid = pages.filter(|pages| 1 <= pages.from && pages.from <= pages.to);
    valid.map(Some).ok_or_else(|| Error::new("stem.invalidPages", 400, "The first page must be before the last page"))
}

/// The ID that a phone gives to a new record, so other changes can name it before the server has it.
pub fn new_id(value: &Value) -> Result<Option<String>> {
    if value.is_null() {
        return Ok(None);
    }
    let valid = |id: &&str| id.len() == 24 && id.bytes().all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'));
    value.as_str().filter(valid).map(|id| Some(id.into())).ok_or_else(|| Error::invalid("_id"))
}

/// One of the values that a field can have.
pub fn choice(value: &Value, field: &str, choices: &[&str]) -> Result<String> {
    let found = choices.iter().find(|choice| value.as_str() == Some(choice));
    found.map(|choice| choice.to_string()).ok_or_else(|| Error::invalid(field))
}

/// A rating from 1 to 5: the level of a resource or the difficulty of an exercise.
pub fn rating(value: &Value, code: &'static str, message: &str) -> Result<i64> {
    let rating = value.as_i64().filter(|rating| (1..=5).contains(rating));
    rating.ok_or_else(|| Error::new(code, 400, message))
}

/// A list of texts without doubles, in the order of the request.
pub fn texts(value: &Value, field: &str) -> Result<Vec<String>> {
    if value.is_null() {
        return Ok(Vec::new());
    }
    let mut found: Vec<String> = Vec::new();
    for item in value.as_array().ok_or_else(|| Error::invalid(field))? {
        let item = item.as_str().ok_or_else(|| Error::invalid(field))?;
        if !found.iter().any(|known| known == item) {
            found.push(item.into());
        }
    }
    Ok(found)
}
