//! The languages of immersion. A log without a language is Japanese, because the first versions
//! knew only Japanese.
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::Log;
use crate::store::Store;
use crate::user;

pub const JAPANESE: &str = "ja";
/// Chinese and Cantonese.
pub const CHINESE: [&str; 2] = ["zh", "yue"];
pub const MAX_LANGUAGES: usize = 12;

/// Reads an ISO 639 code. Only the main part stays, so `zh-TW` and `zh` count as one language.
pub fn parse(text: &str) -> Option<String> {
    let main = text.trim().split(['-', '_']).next()?.to_ascii_lowercase();
    ((2..=3).contains(&main.len()) && main.bytes().all(|byte| byte.is_ascii_lowercase())).then_some(main)
}

/// Reads the `language` field of a request. `None` means that the request gives no language.
pub fn read(body: &Value) -> Result<Option<String>> {
    match &body["language"] {
        Value::Null => Ok(None),
        value => value.as_str().and_then(parse).map(Some).ok_or_else(|| ApiError::invalid("Validation Error: language")),
    }
}

/// The value that a log keeps. A log keeps no value for Japanese.
pub fn stored(code: String) -> Option<String> {
    (code != JAPANESE).then_some(code)
}

pub fn of_log(log: &Log) -> &str {
    log.language.as_deref().unwrap_or(JAPANESE)
}

/// The languages that the user learns. The first one is the default.
pub fn of_user(store: &Store) -> Vec<String> {
    let saved = user::owner(store)["settings"]["immersionLanguages"].as_array();
    let codes: Vec<String> = saved.into_iter().flatten().filter_map(|code| code.as_str().and_then(parse)).collect();
    if codes.is_empty() {
        vec![JAPANESE.into()]
    } else {
        codes
    }
}

/// The original language of a title, or `None` when its source gives none.
pub fn of_title(media: &Value) -> Option<String> {
    media["originalLanguage"].as_str().and_then(parse)
}

fn newest_log<'a>(store: &'a Store, media_id: &str) -> Option<&'a Log> {
    let logs = store.logs().filter(|log| log.media_id.as_deref() == Some(media_id));
    logs.max_by(|a, b| a.place_in_time().cmp(&b.place_in_time()))
}

/// The language for the font of a title in an answer: its original one, or else the one of its
/// newest log, because YouTube, Open Library, and IGDB give none.
pub fn to_show(store: &Store, kind: &str, media_id: &str) -> Option<String> {
    let original = store.known(media_id, kind).and_then(of_title);
    original.or_else(|| newest_log(store, media_id).map(|log| of_log(log).into()))
}

/// The language of a new log without one: the one of the newest log of the title, then the
/// original language of the title, or else the default language of the user. The user can read a
/// Chinese VN in Japanese, so the original language counts only when the user learns it.
pub fn for_new_log(store: &Store, media_id: Option<&str>, title: Option<&Value>) -> String {
    match media_id.and_then(|id| newest_log(store, id)) {
        Some(log) => of_log(log).into(),
        None => {
            let mut learned = of_user(store);
            let original = title.and_then(of_title).filter(|code| learned.contains(code));
            original.unwrap_or_else(|| learned.swap_remove(0))
        }
    }
}

/// Reads the list of languages for the settings.
pub fn read_list(body: &Value) -> Result<Vec<String>> {
    let invalid = || ApiError::new("user.invalidLanguages", 400, "Choose between 1 and 12 valid languages");
    let items = body["languages"].as_array().filter(|items| (1..=MAX_LANGUAGES).contains(&items.len()));
    let mut codes = Vec::new();
    for item in items.ok_or_else(invalid)? {
        let code = item.as_str().and_then(parse).ok_or_else(invalid)?;
        if !codes.contains(&code) {
            codes.push(code);
        }
    }
    Ok(codes)
}

/// The English names that sources such as TVmaze and IGDB give a language. An empty list means
/// that the app knows no name, and such a source then keeps all titles.
pub fn english_names(code: &str) -> &'static [&'static str] {
    match code {
        "ja" => &["Japanese"],
        "zh" => &["Chinese", "Mandarin", "Cantonese"],
        "yue" => &["Cantonese", "Chinese"],
        "ko" => &["Korean"],
        "en" => &["English"],
        "es" => &["Spanish"],
        "pt" => &["Portuguese"],
        "fr" => &["French"],
        "de" => &["German"],
        "it" => &["Italian"],
        "ru" => &["Russian"],
        _ => &[],
    }
}

/// The code of a language that a source gives by its English name.
pub fn of_english_name(name: &str) -> Option<&'static str> {
    ["ja", "zh", "ko", "en", "es", "pt", "fr", "de", "it", "ru"].into_iter().find(|code| english_names(code).contains(&name))
}

/// The codes that VNDB uses for a language.
pub fn vndb_codes(code: &str) -> Vec<String> {
    match code {
        "zh" => vec!["zh".into(), "zh-Hans".into(), "zh-Hant".into()],
        "pt" => vec!["pt-br".into(), "pt-pt".into()],
        _ => vec![code.into()],
    }
}

/// The colors that the user can choose for a language. The frontend has their values in `utils/languageColors.ts`.
pub const COLORS: [&str; 10] = ["indigo", "orange", "teal", "red", "gold", "blue", "green", "purple", "sky", "pink"];

/// Changes the color of one language in the saved colors.
pub fn change_color(saved: &Value, body: &Value) -> Result<Value> {
    let code = read(body)?.ok_or_else(|| ApiError::invalid("Validation Error: language"))?;
    let mut colors = saved.as_object().cloned().unwrap_or_default();
    let color = body["color"].as_str().filter(|color| COLORS.contains(color));
    colors.insert(code, json!(color.ok_or_else(|| ApiError::invalid("Validation Error: color"))?));
    Ok(Value::Object(colors))
}

pub fn list_value(codes: &[String]) -> Value {
    json!(codes)
}
