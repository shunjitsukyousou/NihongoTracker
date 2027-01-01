//! The records of `stem.db`. Each one keeps the fields that this version does not know in `other`,
//! so an older version on another computer does not remove the fields of a newer one.
use std::collections::BTreeMap;

use chrono::{DateTime, NaiveDate, SecondsFormat, TimeZone, Utc};
use rand::RngCore;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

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

mod optional_date {
    use super::*;

    pub fn serialize<S: Serializer>(date: &Option<DateTime<Utc>>, out: S) -> Result<S::Ok, S::Error> {
        date.as_ref().map(date_text).serialize(out)
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(input: D) -> Result<Option<DateTime<Utc>>, D::Error> {
        Ok(Option::<String>::deserialize(input)?.as_deref().and_then(parse_date))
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
    #[serde(flatten)]
    pub other: Other,
}

/// A change of the user to the links of a skill. The links of the app are in `skills.rs`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SkillLink {
    /// Comes from both skills, so all computers change the same record.
    #[serde(rename = "_id")]
    pub id: String,
    pub skill: String,
    pub needs: String,
    /// The user took the link out. Without this, the user added it.
    #[serde(default)]
    pub removed: bool,
    #[serde(flatten)]
    pub other: Other,
}

/// What the user says about a skill: known, or not known although a skill above it is.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct KnownMark {
    /// The ID of the skill.
    #[serde(rename = "_id")]
    pub id: String,
    pub known: bool,
    #[serde(with = "date")]
    pub date: DateTime<Utc>,
    #[serde(flatten)]
    pub other: Other,
}

/// A skill, or a field with skills, that the user wants to reach.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    /// The ID of the topic.
    #[serde(rename = "_id")]
    pub id: String,
    #[serde(with = "date")]
    pub created_at: DateTime<Utc>,
    #[serde(flatten)]
    pub other: Other,
}

/// The note of the user on a topic.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct TopicNote {
    /// The ID of the topic.
    #[serde(rename = "_id")]
    pub id: String,
    pub text: String,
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
    /// The code of a language that the user learns with the resource, such as `zh`. The time of the
    /// resource then counts for the language too, and only the host knows how.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub language: Option<String>,
    #[serde(default)]
    pub topics: Vec<String>,
    pub level: i64,
    pub status: String,
    /// The moment when the status changed to `finished`. It says nothing with another status.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub finished_at: Option<DateTime<Utc>>,
    /// Hides the resource. Its logs and exercises keep it.
    #[serde(default, skip_serializing_if = "is_false")]
    pub deleted: bool,
    #[serde(with = "date")]
    pub created_at: DateTime<Utc>,
    #[serde(with = "date")]
    pub updated_at: DateTime<Utc>,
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
    /// The numbers of the exercises of a topic, when the section has more than one.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub ranges: BTreeMap<String, Pages>,
    pub status: String,
    /// The moment of the last own change of `status`. A chapter that only follows its sections keeps it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status_at: Option<DateTime<Utc>>,
    /// Hides the section. Its logs and exercises keep it.
    #[serde(default, skip_serializing_if = "is_false")]
    pub deleted: bool,
    #[serde(flatten)]
    pub other: Other,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Log {
    #[serde(rename = "_id")]
    pub id: String,
    /// The moment that places the log on a day. For a log of now, it is the moment of the save.
    #[serde(with = "date")]
    pub date: DateTime<Utc>,
    /// The first moment of the study, from the problem timer. The app never guesses it. The study can
    /// have breaks, so `minutes` can be shorter than the time between both moments.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "optional_date")]
    pub started_at: Option<DateTime<Utc>>,
    #[serde(default, skip_serializing_if = "Option::is_none", with = "optional_date")]
    pub ended_at: Option<DateTime<Utc>>,
    /// The user chose only the day, so the time in `date` is not real. Logs from before this field
    /// do not have it, also when their day was chosen.
    #[serde(default, skip_serializing_if = "is_false")]
    pub day_only: bool,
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
    #[serde(flatten)]
    pub other: Other,
}

impl Log {
    /// Sets the moments of the study. A device can change its clock during the study, and then the
    /// moments are wrong. The log must save anyway, so it keeps none of them.
    pub fn set_moments(&mut self, started: Option<DateTime<Utc>>, ended: Option<DateTime<Utc>>) {
        let is_valid = started.zip(ended).is_none_or(|(started, ended)| started <= ended);
        (self.started_at, self.ended_at) = if is_valid { (started, ended) } else { (None, None) };
        self.day_only &= self.started_at.is_none();
    }

    pub fn set_day_only(&mut self, day_only: bool) {
        self.day_only = day_only;
        if day_only {
            (self.started_at, self.ended_at) = (None, None);
        }
    }

    /// Moves the log to another date. The measured moments belong to the old one.
    pub fn move_to(&mut self, date: DateTime<Utc>) {
        if self.date != date {
            self.date = date;
            (self.started_at, self.ended_at) = (None, None);
        }
    }
}

/// A log that the user deleted on this computer, with its attempts. It can come back for some days.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeletedLog {
    #[serde(with = "date")]
    pub deleted_at: DateTime<Utc>,
    pub log: Log,
    pub attempts: Vec<Attempt>,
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

/// A problem that the user tried. It exists for the user only while it has an attempt. A formula card
/// is an exercise too, and it exists without an attempt.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Exercise {
    #[serde(rename = "_id")]
    pub id: String,
    #[serde(rename = "where")]
    pub place: Place,
    #[serde(default)]
    pub topics: Vec<String>,
    /// From 1 to 5. An exercise without a rating has `UNRATED`, so an older version can read it.
    pub difficulty: i64,
    /// Nobody rated the exercise. `rating` reads it.
    #[serde(default, skip_serializing_if = "is_false")]
    pub unrated: bool,
    /// The weight of each subject. `None` means even parts.
    #[serde(default)]
    pub shares: Option<BTreeMap<String, f64>>,
    #[serde(default)]
    pub unsure: bool,
    #[serde(default)]
    pub retired: bool,
    #[serde(default)]
    pub note: String,
    /// Only a formula card has an answer. `cards.rs` has the rules.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub answer: Option<String>,
    #[serde(flatten)]
    pub other: Other,
}

/// The difficulty of an exercise without a rating, for the XP and for the score of a skill.
pub const UNRATED: i64 = 3;

impl Exercise {
    pub fn is_card(&self) -> bool {
        self.answer.is_some()
    }

    /// The rating of the user. An older version of the app can rate the exercise and keep the mark, so
    /// another difficulty is a rating.
    pub fn rating(&self) -> Option<i64> {
        (!self.unrated || self.difficulty != UNRATED).then_some(self.difficulty)
    }
}

/// What a problem says, for a review without the book. It has the ID of its exercise. It is a record of
/// its own, because the sync replaces a whole record. A newer change of the exercise on a computer that
/// does not have the text yet would remove it.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Problem {
    #[serde(rename = "_id")]
    pub id: String,
    pub text: String,
    #[serde(flatten)]
    pub other: Other,
}

/// A photo of a problem or of the work of the user. It is a record of its own, so the photos that two
/// computers add to one exercise join, and a change of the exercise never removes one.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Photo {
    #[serde(rename = "_id")]
    pub id: String,
    pub exercise_id: String,
    /// `problem` or `work`.
    pub kind: String,
    /// The address that the host gave the file. The file itself never changes.
    pub url: String,
    #[serde(with = "date")]
    pub created_at: DateTime<Utc>,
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
    /// Why a wrong try went wrong. A right try has none.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cause: Option<String>,
    #[serde(flatten)]
    pub other: Other,
}
