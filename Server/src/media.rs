//! Fields of stored titles.
use serde_json::{Map, Value};

pub const TITLES: [&str; 3] = ["contentTitleNative", "contentTitleRomaji", "contentTitleEnglish"];

pub fn name(media: Option<&Value>) -> Option<&str> {
    let title = &media?["title"];
    TITLES.iter().find_map(|name| title[*name].as_str().filter(|text| !text.is_empty()))
}

pub fn pick(value: &Value, fields: &[&str]) -> Value {
    let found = fields.iter().filter_map(|field| Some((field.to_string(), value.get(*field)?.clone())));
    Value::Object(found.collect::<Map<_, _>>())
}
