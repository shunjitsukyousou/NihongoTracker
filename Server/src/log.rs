use chrono::{DateTime, NaiveDate, SecondsFormat, TimeZone, Utc};
use rand::RngCore;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::Value;

use crate::error::{ApiError, Result};

pub const LOG_TYPES: [&str; 12] = [
    "light-novel", "reading", "anime", "vn", "video", "manga", "audio", "movie", "tv show", "other",
    "game", "book",
];
pub const READING_TYPES: [&str; 6] = ["light-novel", "reading", "manga", "vn", "game", "book"];
pub const LISTENING_TYPES: [&str; 5] = ["anime", "video", "movie", "tv show", "audio"];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Category {
    Reading,
    Listening,
}

pub fn category(kind: &str) -> Option<Category> {
    if READING_TYPES.contains(&kind) {
        Some(Category::Reading)
    } else if LISTENING_TYPES.contains(&kind) {
        Some(Category::Listening)
    } else {
        None
    }
}

/// A 24 digit hex ID with the time first. The frontend and older backups use this format.
pub fn new_id() -> String {
    let mut random = [0u8; 8];
    rand::rng().fill_bytes(&mut random);
    format!("{:08x}{:016x}", Utc::now().timestamp() as u32, u64::from_be_bytes(random))
}

pub fn is_id(value: &str) -> bool {
    value.len() == 24 && value.bytes().all(|byte| byte.is_ascii_hexdigit())
}

/// Reads the date formats that the frontend sends.
pub fn parse_date(value: &str) -> Option<DateTime<Utc>> {
    if let Ok(date) = DateTime::parse_from_rfc3339(value) {
        return Some(date.with_timezone(&Utc));
    }
    let day: NaiveDate = value.parse().ok()?;
    Some(Utc.from_utc_datetime(&day.and_hms_opt(0, 0, 0)?))
}

pub fn date_text(date: &DateTime<Utc>) -> String {
    date.to_rfc3339_opts(SecondsFormat::Millis, true)
}

/// Reads the language of a log or a texthooker session. `None` means Japanese.
pub fn read_language(body: &Value) -> Result<Option<String>> {
    let is_tag = |tag: &&str| {
        (2..=35).contains(&tag.len()) && tag.split('-').all(|part| !part.is_empty() && part.bytes().all(|c| c.is_ascii_alphanumeric()))
    };
    match &body["language"] {
        Value::Null => Ok(None),
        value => {
            let tag = value.as_str().map(str::trim).filter(is_tag);
            tag.map(|tag| Some(tag.into())).ok_or_else(|| ApiError::invalid("Validation Error: language"))
        }
    }
}

pub mod date {
    use super::*;

    pub fn serialize<S: Serializer>(date: &DateTime<Utc>, out: S) -> std::result::Result<S::Ok, S::Error> {
        out.serialize_str(&date_text(date))
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(input: D) -> std::result::Result<DateTime<Utc>, D::Error> {
        let text = String::deserialize(input)?;
        parse_date(&text).ok_or_else(|| serde::de::Error::custom("invalid date"))
    }
}

/// Writes whole numbers without a decimal point, as JavaScript does.
pub fn number<S: Serializer>(value: &f64, out: S) -> std::result::Result<S::Ok, S::Error> {
    if value.fract() == 0.0 && value.abs() < 9e15 {
        out.serialize_i64(*value as i64)
    } else {
        out.serialize_f64(*value)
    }
}

pub fn optional_number<S: Serializer>(value: &Option<f64>, out: S) -> std::result::Result<S::Ok, S::Error> {
    match value {
        Some(value) => number(value, out),
        None => out.serialize_none(),
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct XpBreakdown {
    pub base_xp: i64,
    #[serde(serialize_with = "number")]
    pub time_credited_min: f64,
    #[serde(serialize_with = "optional_number")]
    pub difficulty: Option<f64>,
    #[serde(serialize_with = "number")]
    pub category_level_at: f64,
    #[serde(serialize_with = "optional_number")]
    pub comfort_at: Option<f64>,
    #[serde(serialize_with = "optional_number")]
    pub target_difficulty: Option<f64>,
    #[serde(serialize_with = "number")]
    pub multiplier: f64,
    pub version: i64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Log {
    #[serde(rename = "_id")]
    pub id: String,
    pub user: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub media_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub media_title: Option<String>,
    #[serde(default)]
    pub match_dismissed: bool,
    /// The key of one save. A repeated request with the same key gives the same log.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub client_operation_id: Option<String>,
    pub xp: i64,
    #[serde(default)]
    pub xp_breakdown: Option<XpBreakdown>,
    #[serde(default)]
    pub private: bool,
    #[serde(default)]
    pub is_adult: bool,
    #[serde(default)]
    pub description: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub playlist_batch_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub playlist_batch_title: Option<String>,
    /// The entry of the AniList activity that made this log. One entry makes one log.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub anilist_activity_id: Option<i64>,
    /// The first and the last episode of the entry.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub anilist_progress_start: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub anilist_progress_end: Option<i64>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub anilist_rewatch: bool,
    #[serde(default, skip_serializing_if = "Option::is_none", serialize_with = "optional_number")]
    pub episodes: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none", serialize_with = "optional_number")]
    pub volume: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none", serialize_with = "optional_number")]
    pub pages: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none", serialize_with = "optional_number")]
    pub time: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none", serialize_with = "optional_number")]
    pub chars: Option<f64>,
    #[serde(default)]
    pub unknown_date: bool,
    #[serde(with = "date")]
    pub date: DateTime<Utc>,
    /// The language of the immersion, such as `zh`. A missing value means Japanese.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub language: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(with = "date")]
    pub created_at: DateTime<Utc>,
    #[serde(with = "date")]
    pub updated_at: DateTime<Utc>,
}

pub fn positive(value: Option<f64>) -> Option<f64> {
    value.filter(|value| *value > 0.0)
}

impl Log {
    /// Each type needs at least one amount, or the log has no immersion to count.
    pub fn validate(&mut self) -> Result<()> {
        let kind = self.kind.as_str();
        if !LOG_TYPES.contains(&kind) {
            return Err(ApiError::invalid("Validation Error: type"));
        }
        for (name, value, minimum) in [
            ("episodes", self.episodes, 0.0),
            ("volume", self.volume, 1.0),
            ("pages", self.pages, 0.0),
            ("time", self.time, 0.0),
            ("chars", self.chars, 0.0),
        ] {
            if value.is_some_and(|value| !value.is_finite() || value < minimum) {
                return Err(ApiError::invalid(format!("Validation Error: {name}")));
            }
        }
        if kind == "anime" && self.episodes.is_none() {
            self.episodes = Some(1.0);
        }
        let (time, chars, pages) = (positive(self.time), positive(self.chars), positive(self.pages));
        let missing = match kind {
            "video" | "movie" | "audio" | "other" => self.time.is_none().then_some("time"),
            "vn" | "game" => (time.is_none() && chars.is_none()).then_some("time"),
            "reading" | "light-novel" | "manga" | "book" => {
                (time.is_none() && chars.is_none() && pages.is_none()).then_some("pages")
            }
            _ => None,
        };
        match missing {
            Some(field) => Err(ApiError::invalid(format!("Validation Error: {field}"))),
            None => Ok(()),
        }
    }
}
