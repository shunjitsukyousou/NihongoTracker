//! The records of `stem.db`. Each one keeps the fields that this version does not know in `other`,
//! so an older version on another computer does not remove the fields of a newer one.
use std::collections::BTreeMap;

use chrono::{DateTime, NaiveDate, SecondsFormat, TimeZone, Utc};
use rand::RngCore;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

use crate::times::Times;

type Other = Map<String, Value>;

/// A 24 digit hex ID with the time first, as in `Server/`.
pub fn new_id() -> String {
    let mut random = [0u8; 8];
    rand::rng().fill_bytes(&mut random);
    format!("{:08x}{:016x}", Utc::now().timestamp() as u32, u64::from_be_bytes(random))
}

/// An ID that is the same on all computers for the same text.
pub fn id_of(text: &str) -> String {
    Sha256::digest(text).iter().take(12).map(|byte| format!("{byte:02x}")).collect()
}

/// Reads the date formats that the frontend sends.
pub fn parse_date(value: &str) -> Option<DateTime<Utc>> {
    if let Ok(date) = DateTime::parse_from_rfc3339(value) {
        return Some(date.with_timezone(&Utc));
    }
    let day: NaiveDate = value.parse().ok()?;
    Some(Utc.from_utc_datetime(&day.and_hms_opt(0, 0, 0)?))
}

/// The text of a date in the answers and the database.
pub fn date_text(date: &DateTime<Utc>) -> String {
    date.to_rfc3339_opts(SecondsFormat::Millis, true)
}

mod date {
    use super::*;

    pub fn serialize<S: Serializer>(date: &DateTime<Utc>, out: S) -> Result<S::Ok, S::Error> {
        out.serialize_str(&date_text(date))
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(input: D) -> Result<DateTime<Utc>, D::Error> {
        let text = String::deserialize(input)?;
        parse_date(&text).ok_or_else(|| serde::de::Error::custom("invalid date"))
    }
}

/// Writes whole numbers without a decimal point, as JavaScript does.
pub fn number(value: f64) -> Value {
    if value.fract() == 0.0 && value.abs() < 9e15 { Value::from(value as i64) } else { Value::from(value) }
}

fn optional_number<S: Serializer>(value: &Option<f64>, out: S) -> Result<S::Ok, S::Error> {
    value.map(number).serialize(out)
}

fn is_false(value: &bool) -> bool {
    !value
}

/// A node of the topic tree: a subject, a field, or a topic. `topics::Tree` gives its place.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Topic {
    #[serde(rename = "_id")]
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub parents: Vec<String>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub order: i64,
    #[serde(default)]
    pub archived: bool,
    /// A deleted topic stays as a record, because older records and other computers still name it.
    /// `topics::Tree` reads it as its parents, or as `merged_into`.
    #[serde(default, skip_serializing_if = "is_false")]
    pub deleted: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub merged_into: Option<String>,
    /// The moments of the newest changes of the fields, see `times.rs`.
    #[serde(default, skip_serializing_if = "Times::is_empty")]
    pub field_times: Times,
    #[serde(flatten)]
    pub other: Other,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Length {
    pub unit: String,
    pub total: i64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Resource {
    #[serde(rename = "_id")]
    pub id: String,
    pub kind: String,
    pub title: String,
    #[serde(default)]
    pub authors: Vec<String>,
    #[serde(default)]
    pub link: Option<String>,
    #[serde(default)]
    pub image: Option<String>,
    #[serde(default)]
    pub length: Option<Length>,
    #[serde(default)]
    pub topics: Vec<String>,
    pub level: i64,
    pub status: String,
    /// Hides the resource. Its logs and exercises keep it.
    #[serde(default, skip_serializing_if = "is_false")]
    pub deleted: bool,
    #[serde(with = "date")]
    pub created_at: DateTime<Utc>,
    #[serde(with = "date")]
    pub updated_at: DateTime<Utc>,
    /// The moments of the newest changes of the fields, see `times.rs`.
    #[serde(default, skip_serializing_if = "Times::is_empty")]
    pub field_times: Times,
    #[serde(flatten)]
    pub other: Other,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Pages {
    pub from: i64,
    pub to: i64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Section {
    #[serde(rename = "_id")]
    pub id: String,
    pub resource_id: String,
    #[serde(default)]
    pub parent: Option<String>,
    pub name: String,
    #[serde(default)]
    pub order: i64,
    #[serde(default)]
    pub topics: Vec<String>,
    #[serde(default)]
    pub pages: Option<Pages>,
    #[serde(default)]
    pub exercise_count: Option<i64>,
    pub status: String,
    /// The moment of the last own change of `status`. A chapter that only follows its sections keeps it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status_at: Option<DateTime<Utc>>,
    /// Hides the section. Its logs and exercises keep it.
    #[serde(default, skip_serializing_if = "is_false")]
    pub deleted: bool,
    /// The moments of the newest changes of the fields, see `times.rs`.
    #[serde(default, skip_serializing_if = "Times::is_empty")]
    pub field_times: Times,
    #[serde(flatten)]
    pub other: Other,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Log {
    #[serde(rename = "_id")]
    pub id: String,
    #[serde(with = "date")]
    pub date: DateTime<Utc>,
    #[serde(default)]
    pub resource_id: Option<String>,
    #[serde(default)]
    pub sections: Vec<String>,
    /// The sections that this log changed to done. Without the log, they are not done.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub done_sections: Vec<String>,
    #[serde(default)]
    pub topics: Vec<String>,
    #[serde(default, serialize_with = "optional_number")]
    pub minutes: Option<f64>,
    #[serde(default)]
    pub pages: Option<Pages>,
    #[serde(default)]
    pub page_count: Option<i64>,
    #[serde(default)]
    pub units: i64,
    #[serde(default)]
    pub note: String,
    /// The key of one save. A repeated request with the same key gives the same log.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub operation_id: Option<String>,
    #[serde(with = "date")]
    pub created_at: DateTime<Utc>,
    #[serde(with = "date")]
    pub updated_at: DateTime<Utc>,
    /// The moments of the newest changes of the fields, see `times.rs`.
    #[serde(default, skip_serializing_if = "Times::is_empty")]
    pub field_times: Times,
    #[serde(flatten)]
    pub other: Other,
}

/// Where an exercise is: a number in a section or a resource, or a text.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "ExercisePlace"))]
pub struct Place {
    #[serde(default)]
    pub resource_id: Option<String>,
    #[serde(default)]
    pub section_id: Option<String>,
    #[serde(default)]
    pub number: Option<i64>,
    #[serde(default)]
    pub text: Option<String>,
}

impl Place {
    /// The ID of the exercise with this number. It depends only on the place, so all computers
    /// give the same exercise the same ID, and its attempts join in a sync. Never change this text.
    pub fn exercise_id(resource: &str, section: Option<&str>, number: i64) -> String {
        id_of(&format!("exercise/{resource}/{}/{number}", section.unwrap_or("-")))
    }
}

/// The ID of the only record with settings.
pub const SETTINGS_ID: &str = "settings";

/// The STEM settings of the user. All computers share them.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    #[serde(rename = "_id")]
    pub id: String,
    /// The chance to solve an exercise on the day when it comes back, from 0 to 1.
    pub desired_retention: f64,
    #[serde(flatten)]
    pub other: Other,
}

/// An amount of STEM study that the user wants to reach each day, each week, or until a date.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Goal {
    #[serde(rename = "_id")]
    pub id: String,
    /// `minutes` or `exercises`.
    pub metric: String,
    /// `None` counts all STEM study.
    #[serde(default)]
    pub topic: Option<String>,
    /// Only a goal with a date can have a resource. It has no topic then.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resource: Option<String>,
    /// `daily`, `weekly`, or `dated`.
    pub period: String,
    /// The first and the last day of a goal with a date. Both count.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start: Option<NaiveDate>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end: Option<NaiveDate>,
    pub target: i64,
    #[serde(with = "date")]
    pub created_at: DateTime<Utc>,
    #[serde(flatten)]
    pub other: Other,
}

/// A problem that the user tried. It exists for the user only while it has an attempt.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Exercise {
    #[serde(rename = "_id")]
    pub id: String,
    #[serde(rename = "where")]
    pub place: Place,
    #[serde(default)]
    pub topics: Vec<String>,
    pub difficulty: i64,
    /// The weight of each subject. `None` means even parts.
    #[serde(default)]
    pub shares: Option<BTreeMap<String, f64>>,
    #[serde(default)]
    pub unsure: bool,
    #[serde(default)]
    pub retired: bool,
    #[serde(default)]
    pub note: String,
    /// The moments of the newest changes of the fields, see `times.rs`.
    #[serde(default, skip_serializing_if = "Times::is_empty")]
    pub field_times: Times,
    #[serde(flatten)]
    pub other: Other,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "AttemptResult"))]
pub enum Outcome {
    Right,
    Wrong,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "AttemptOrigin"))]
pub enum Origin {
    Log,
    Review,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Attempt {
    #[serde(rename = "_id")]
    pub id: String,
    pub exercise_id: String,
    #[serde(default)]
    pub log_id: Option<String>,
    #[serde(with = "date")]
    pub date: DateTime<Utc>,
    /// The row in the log. All attempts of a log have the same date.
    #[serde(default)]
    pub order: i64,
    pub result: Outcome,
    pub origin: Origin,
    #[serde(default)]
    pub seconds: Option<i64>,
    #[serde(flatten)]
    pub other: Other,
}
