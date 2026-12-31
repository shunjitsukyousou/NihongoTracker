use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use chrono::{DateTime, NaiveDate, SecondsFormat, SubsecRound, TimeZone, Utc};
use rand::RngCore;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::{Map, Value};

use crate::error::{ApiError, Result};

/// The reviews of flashcards. They are study, but they are not reading or listening.
pub const ANKI: &str = "anki";
/// The time of quizzes (`quizzes.rs`). It counts as the one of flashcards.
pub const QUIZ: &str = "quiz";
pub const LOG_TYPES: [&str; 14] = [
    "light-novel", "reading", "anime", "vn", "video", "manga", "audio", "movie", "tv show", "other",
    "game", "book", ANKI, QUIZ,
];
pub const READING_TYPES: [&str; 6] = ["light-novel", "reading", "manga", "vn", "game", "book"];
pub const LISTENING_TYPES: [&str; 5] = ["anime", "video", "movie", "tv show", "audio"];

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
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

/// The moment of a new log. It has only the milliseconds that the database keeps, and no two calls give
/// the same one. Without this, two logs of one millisecond can change their order after a restart.
pub fn next_moment() -> DateTime<Utc> {
    static LAST: Mutex<Option<DateTime<Utc>>> = Mutex::new(None);
    let mut last = LAST.lock().unwrap_or_else(PoisonError::into_inner);
    loop {
        let now = Utc::now().trunc_subsecs(3);
        if last.replace(now) != Some(now) {
            return now;
        }
        // A later moment than the clock would count as the future, so wait for it.
        std::thread::sleep(Duration::from_micros(200));
    }
}

pub fn date_text(date: &DateTime<Utc>) -> String {
    date.to_rfc3339_opts(SecondsFormat::Millis, true)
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

pub mod optional_date {
    use super::*;

    pub fn serialize<S: Serializer>(date: &Option<DateTime<Utc>>, out: S) -> std::result::Result<S::Ok, S::Error> {
        date.as_ref().map(date_text).serialize(out)
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(input: D) -> std::result::Result<Option<DateTime<Utc>>, D::Error> {
        Ok(Option::<String>::deserialize(input)?.as_deref().and_then(parse_date))
    }
}

fn is_false(value: &bool) -> bool {
    !value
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
    /// Fields of a newer version. See `Log::extra`.
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

/// Set in `Log::extra` while Jiten did not answer for a new log. `api/repairs.rs` adds the difficulty later.
pub const DIFFICULTY_PENDING: &str = "difficultyPending";

/// Fields that older versions kept on a log.
const RETIRED_FIELDS: [&str; 2] = ["private", "matchDismissed"];

fn read_extra<'de, D: Deserializer<'de>>(input: D) -> std::result::Result<Map<String, Value>, D::Error> {
    let mut extra = Map::deserialize(input)?;
    extra.retain(|field, _| !RETIRED_FIELDS.contains(&field.as_str()));
    Ok(extra)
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
    /// The key of one save. A repeated request with the same key gives the same log.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub client_operation_id: Option<String>,
    pub xp: i64,
    #[serde(default)]
    pub xp_breakdown: Option<XpBreakdown>,
    #[serde(default)]
    pub is_adult: bool,
    #[serde(default)]
    pub description: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub playlist_batch_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub playlist_batch_title: Option<String>,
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
    /// The moment that places the log on a day. For a log of now, it is the moment of the save.
    #[serde(with = "date")]
    pub date: DateTime<Utc>,
    /// The first moment of the activity, from a timer, a tracked program, or the texthooker. The app
    /// never guesses it, so most logs have none. The activity can have breaks, so `time` can be
    /// shorter than the time between both moments.
    #[serde(default, skip_serializing_if = "Option::is_none", with = "optional_date")]
    pub started_at: Option<DateTime<Utc>>,
    #[serde(default, skip_serializing_if = "Option::is_none", with = "optional_date")]
    pub ended_at: Option<DateTime<Utc>>,
    /// The characters of each 5 minutes with the focus, from a tracked program with a texthooker.
    /// `slow_down.rs` reads them. No screen changes them after the save.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub pace: Vec<u64>,
    /// The words that the user looked up, from a tracked program with chibipop. A log without a
    /// count has none, because zero lookups is also a count. No screen changes it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lookups: Option<u64>,
    /// The user chose only the day, so the time in `date` is not real. Logs from before this field
    /// do not have it, also when their day was chosen.
    #[serde(default, skip_serializing_if = "is_false")]
    pub day_only: bool,
    /// The language of the immersion, such as `zh`. A missing value means Japanese. Use
    /// `languages::of_log` to read it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub language: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    /// The route of a VN log. `vn_routes::belongs` tells whether it is still valid.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub vn_route: Option<String>,
    /// The watch or read of the title that this log belongs to. A missing value means the first
    /// one. Use `Log::pass` to read it.
    #[serde(default, rename = "pass", skip_serializing_if = "Option::is_none")]
    pub later_pass: Option<i64>,
    /// The lists of `log_check.rs` that the owner took this log out of.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub checked: Vec<String>,
    #[serde(with = "date")]
    pub created_at: DateTime<Utc>,
    #[serde(with = "date")]
    pub updated_at: DateTime<Utc>,
    /// Fields that this version does not know. A newer version on another computer can send them.
    /// This version keeps them, so an edit here does not remove them on all computers.
    #[serde(flatten, deserialize_with = "read_extra")]
    pub extra: Map<String, Value>,
}

/// The amounts of a type. A log that moves to a title of another type needs one of them.
pub fn amounts_of(kind: &str) -> &'static [&'static str] {
    match kind {
        "anime" => &["episodes"],
        "tv show" => &["episodes", "time"],
        "vn" | "game" => &["time", "chars"],
        "reading" | "light-novel" | "manga" | "book" => &["time", "chars", "pages"],
        _ => &["time"],
    }
}

pub fn positive(value: Option<f64>) -> Option<f64> {
    value.filter(|value| *value > 0.0)
}

impl Log {
    /// The date of the activity. `date` of a log without a known one is only the moment of its save.
    pub fn known_date(&self) -> Option<DateTime<Utc>> {
        (!self.unknown_date).then_some(self.date)
    }

    /// Orders logs from the oldest to the newest. The ones without a known date count as the oldest.
    pub fn place_in_time(&self) -> (Option<DateTime<Utc>>, DateTime<Utc>, &str) {
        (self.known_date(), self.date, &self.id)
    }

    pub fn pass(&self) -> i64 {
        self.later_pass.unwrap_or(1)
    }

    pub fn set_pass(&mut self, pass: i64) {
        self.later_pass = Some(pass).filter(|pass| *pass > 1);
    }

    /// Sets the moments of the activity. A device can change its clock during an activity, and then
    /// the moments are wrong. The log must save anyway, so it keeps none of them.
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

    /// Whether the log has an amount that counts for a type.
    pub fn fits(&self, kind: &str) -> bool {
        let amount = |field: &&str| match *field {
            "episodes" => self.episodes,
            "time" => self.time,
            "chars" => self.chars,
            _ => self.pages,
        };
        amounts_of(kind).iter().any(|field| positive(amount(field)).is_some())
    }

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
            "video" | "movie" | "audio" | ANKI | QUIZ | "other" => self.time.is_none().then_some("time"),
            "tv show" => (positive(self.episodes).is_none() && time.is_none()).then_some("episodes"),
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
