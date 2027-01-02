//! The answers of the routes. `contract.rs` writes their TypeScript types for the frontend, so a
//! change here must also change `Frontend/src/stem/types.ts`.
use std::collections::BTreeMap;

use serde::{Serialize, Serializer};
#[cfg(test)]
use ts_rs::TS;

use crate::model::{self, Origin, Outcome, Pages, Place};

/// The names that a field can have. The records keep a text, because a newer version on another
/// computer can use a name that this version does not know.
pub const RESOURCE_KINDS: [&str; 9] =
    ["textbook", "course", "lecture-series", "problem-set", "past-exam", "video", "paper", "quiz", "other"];
pub const LENGTH_UNITS: [&str; 4] = ["pages", "lectures", "videos", "problems"];
pub const RESOURCE_STATUSES: [&str; 5] = ["planned", "active", "paused", "finished", "dropped"];
pub const GOAL_METRICS: [&str; 2] = ["minutes", "exercises"];
pub const GOAL_PERIODS: [&str; 3] = ["daily", "weekly", "dated"];
/// What a photo of an exercise shows. A review shows only the problem, because the work has the answer.
pub const PHOTO_KINDS: [&str; 2] = ["problem", "work"];
pub const WRONG_CAUSES: [&str; 3] = ["concept", "calculation", "misread"];
/// The exercises that a practice can have: the ones with a try, or the ones without.
pub const PRACTICE_SOURCES: [&str; 2] = ["tried", "new"];
pub const SECTION_STATUSES: [&str; 3] = ["not-started", "in-progress", "done"];

fn number<S: Serializer>(value: &f64, out: S) -> Result<S::Ok, S::Error> {
    model::number(*value).serialize(out)
}

fn optional_number<S: Serializer>(value: &Option<f64>, out: S) -> Result<S::Ok, S::Error> {
    value.map(model::number).serialize(out)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "StemTopic"))]
pub struct TopicView {
    #[serde(rename = "_id")]
    pub id: String,
    pub name: String,
    pub parents: Vec<String>,
    pub color: Option<String>,
    pub order: i64,
    pub archived: bool,
    /// 1 for a subject, 2 for a field, 3 for a topic.
    pub level: usize,
    /// The numbers count the topics below it too, and each log and exercise once.
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub minutes: f64,
    pub logs: usize,
    pub exercises: TriedCounts,
}

/// How a skill is known: the user marked it, or marked a skill that needs it.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(test, derive(TS))]
pub enum Known {
    Marked,
    Covered,
}

/// How well the user can do a skill. `mastery.rs` has the rule.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(test, derive(TS))]
pub enum SkillState {
    NotStarted,
    Learning,
    Solid,
    /// It was solid, but there was no practice for a long time.
    Fading,
}

/// A skill of the map: a topic of the third level, with its links and its state.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "StemSkill"))]
pub struct SkillView {
    #[serde(rename = "_id")]
    pub id: String,
    /// The skills that it needs directly.
    pub needs: Vec<String>,
    pub known: Option<Known>,
    pub state: SkillState,
    /// The different exercises that the user tried.
    pub exercises: usize,
    /// The days with a right try.
    pub right_days: usize,
    /// The score of the newest exercises, in percent.
    pub score: Option<i64>,
    /// The days since the last right answer, here or in a skill above.
    pub idle_days: Option<i64>,
    /// The wrong exercises that ended the mark as known.
    pub doubts: usize,
    /// The answers in quizzes of the skill. They never make it solid.
    pub quiz_answers: usize,
    pub quiz_right: usize,
}

/// A skill or a field that the user wants to reach.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS), ts(rename = "SkillTarget"))]
pub struct TargetView {
    /// The ID of the topic.
    #[serde(rename = "_id")]
    pub id: String,
    /// The skills of the target with all that they need.
    pub skills: usize,
    /// The skills that the target does not need any more.
    pub done: usize,
}

/// A section that teaches a skill.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct SkillSection {
    pub resource_id: String,
    pub resource_title: String,
    pub section_id: String,
    pub section_name: String,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct NextSkill {
    #[serde(rename = "_id")]
    pub id: String,
    pub section: Option<SkillSection>,
}

/// What to study next. The lists have only their first rows, and the counts have all skills.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct NextSkills {
    /// Empty when the open sections of the active resources give the skills.
    pub targets: Vec<TargetView>,
    /// The targets or the resources name a skill.
    pub has_path: bool,
    /// Learning or fading.
    pub fix: Vec<NextSkill>,
    pub fix_count: usize,
    /// Not started, with all needs solid.
    pub ready: Vec<NextSkill>,
    pub ready_count: usize,
}

#[derive(Clone, Copy, Debug, Default, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct TriedCounts {
    pub tried: usize,
    /// Right on the first try.
    pub right: usize,
}

/// A topic with the resources that have it, or a topic below it.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS), ts(rename = "StemTopicDetail"))]
pub struct TopicDetail {
    #[serde(flatten)]
    pub topic: TopicView,
    pub resources: Vec<TopicResource>,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct TopicResource {
    pub resource: ResourceView,
    /// The resource itself has the topic, not only some of its sections.
    pub whole: bool,
    /// The sections that have the topic, in book order.
    pub sections: Vec<SectionName>,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct SectionName {
    #[serde(rename = "_id")]
    pub id: String,
    pub name: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct ExerciseCounts {
    pub tried: usize,
    /// Right on the first try.
    pub right: usize,
    /// The set count of a section, or its highest number. Null for a resource.
    pub count: Option<i64>,
    /// The highest number. For a resource, only of the exercises without a section.
    pub last_number: Option<i64>,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS), ts(rename = "ResourceLength"))]
pub struct LengthView {
    #[cfg_attr(test, ts(type = "LengthUnit"))]
    pub unit: String,
    pub total: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "StemResource"))]
pub struct ResourceView {
    #[serde(rename = "_id")]
    pub id: String,
    #[cfg_attr(test, ts(type = "ResourceKind"))]
    pub kind: String,
    pub title: String,
    pub authors: Vec<String>,
    pub link: Option<String>,
    pub image: Option<String>,
    pub length: Option<LengthView>,
    /// The code of the language that its time also counts for.
    pub language: Option<String>,
    pub topics: Vec<String>,
    /// The topics of the resource and its sections, and all topics above.
    pub all_topics: Vec<String>,
    #[cfg_attr(test, ts(type = "Rating"))]
    pub level: i64,
    #[cfg_attr(test, ts(type = "ResourceStatus"))]
    pub status: String,
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub minutes: f64,
    pub logs: usize,
    pub exercises: ExerciseCounts,
    /// The XP of its exercises at each level from 1 to 5, for a preview of another level.
    #[cfg_attr(test, ts(type = "Array<number>"))]
    pub xp_at_levels: [f64; 5],
    /// Each try gives its XP times this, from the level.
    pub xp_multiplier: f64,
    pub last_log_at: Option<String>,
    /// The sections of the newest log. A deleted section can still be here.
    pub last_sections: Option<Vec<String>>,
    pub created_at: String,
    pub updated_at: String,
}

/// A resource with its sections in book order: each chapter, then its sections.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS), ts(rename = "StemResourceDetail"))]
pub struct ResourceDetail {
    #[serde(flatten)]
    pub resource: ResourceView,
    pub sections: Vec<SectionView>,
}

/// The answer to a new section: its resource, and the ID of the section.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct AddedSection {
    #[serde(flatten)]
    pub resource: ResourceDetail,
    pub section_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "StemSection"))]
pub struct SectionView {
    #[serde(rename = "_id")]
    pub id: String,
    pub resource_id: String,
    pub parent: Option<String>,
    pub name: String,
    pub order: i64,
    pub topics: Vec<String>,
    pub pages: Option<Pages>,
    /// The count that the user set.
    pub exercise_count: Option<i64>,
    /// The numbers of the exercises of a topic, when the section has more than one.
    #[cfg_attr(test, ts(type = "Record<string, Pages>"))]
    pub ranges: BTreeMap<String, Pages>,
    #[cfg_attr(test, ts(type = "SectionStatus"))]
    pub status: String,
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub minutes: f64,
    pub exercises: ExerciseCounts,
}

/// The topics that the names suggest for a section, with the ones that it keeps.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct SectionMatch {
    pub section: String,
    pub topics: Vec<String>,
}

/// What a try is: the first one, one on the review screen, or a later one in a log.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(test, derive(TS), ts(rename = "AttemptSource"))]
pub enum Source {
    First,
    Review,
    Redo,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct ExerciseFields {
    #[serde(rename = "where")]
    pub place: Place,
    pub resource_title: Option<String>,
    pub section_name: Option<String>,
    pub topics: Vec<String>,
    /// Null without a rating. The exercise then counts like 3.
    #[cfg_attr(test, ts(type = "Rating | null"))]
    pub difficulty: Option<i64>,
    /// The weight of each subject. Null means even parts.
    #[cfg_attr(test, ts(type = "Record<string, number> | null"))]
    pub shares: Option<BTreeMap<String, f64>>,
    pub unsure: bool,
    pub retired: bool,
    pub note: String,
    /// What the problem says. Empty when the user did not write it.
    pub problem: String,
    /// The photos, oldest first.
    pub photos: Vec<PhotoView>,
    /// Only a formula card has an answer. Its question is the text of `where`.
    pub answer: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "StemCard"))]
pub struct CardView {
    #[serde(rename = "_id")]
    pub id: String,
    pub question: String,
    pub answer: String,
    pub topics: Vec<String>,
    pub retired: bool,
    pub tries: usize,
    /// Null for a card without a try.
    pub last_result: Option<Outcome>,
    /// The day of the next review. Null for a retired card.
    pub due_on: Option<String>,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS), ts(rename = "StemPhoto"))]
pub struct PhotoView {
    #[serde(rename = "_id")]
    pub id: String,
    #[cfg_attr(test, ts(type = "PhotoKind"))]
    pub kind: String,
    pub url: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "StemExercise"))]
pub struct ExerciseView {
    #[serde(rename = "_id")]
    pub id: String,
    #[serde(flatten)]
    pub fields: ExerciseFields,
    pub tries: usize,
    pub first_result: Outcome,
    pub last_result: Outcome,
    pub last_date: String,
    pub wrong_tries: usize,
    /// Why the wrong tries went wrong, the newest reason first. Each reason shows once.
    #[cfg_attr(test, ts(type = "Array<WrongCause>"))]
    pub causes: Vec<String>,
    /// The day of the next review, such as `2026-12-31`. Null when the exercise is not in the reviews.
    pub due_on: Option<String>,
}

/// A number of a section, or a formula card, that the user did not try yet. A number has the ID that its
/// first try gives it.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct UntriedExercise {
    #[serde(rename = "_id")]
    pub id: String,
    #[serde(flatten)]
    pub fields: ExerciseFields,
    #[cfg_attr(test, ts(type = "0"))]
    pub tries: usize,
}

#[derive(Debug, Serialize)]
#[serde(untagged)]
#[cfg_attr(test, derive(TS))]
pub enum PracticeExercise {
    Tried(Box<ExerciseView>),
    Untried(Box<UntriedExercise>),
}

/// The exercises of a new practice, with the number of all that it can choose from.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct PracticeList {
    pub tried: usize,
    pub untried: usize,
    pub exercises: Vec<PracticeExercise>,
}

/// An exercise with its attempts, oldest first.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS), ts(rename = "StemExerciseDetail"))]
pub struct ExerciseDetail {
    #[serde(flatten)]
    pub exercise: ExerciseView,
    pub attempts: Vec<AttemptView>,
}

/// The answer to a new attempt: its exercise, and the ID of the attempt for an undo.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct AddedAttempt {
    #[serde(flatten)]
    pub exercise: ExerciseDetail,
    pub attempt_id: String,
}

/// A day with the number of its reviews.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct DueDay {
    pub day: String,
    pub count: usize,
}

/// The tries in one hour of the day, from 0 to 23.
#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct HourStats {
    pub hour: u32,
    /// The first tries.
    pub exercises: usize,
    pub right: usize,
    /// All later tries.
    pub reviews: usize,
    pub reviews_right: usize,
}

/// The reviews of today and of the days that the request asks for.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "StemReviews"))]
pub struct ReviewList {
    pub today: String,
    /// The resource with the most overdue exercise comes first, in the order of the book.
    pub exercises: Vec<ExerciseView>,
    /// The formula cards without a try. All of them are due.
    pub new_cards: Vec<UntriedExercise>,
    /// The first day after today that has reviews.
    pub next: Option<DueDay>,
    /// All exercises that come back, also later.
    pub in_reviews: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct InsightMonth {
    /// Such as `2026-12`.
    pub month: String,
    /// The first tries.
    pub exercises: usize,
    pub right: usize,
    /// All later tries.
    pub reviews: usize,
    pub reviews_right: usize,
    /// All tries of the logs that have a time.
    #[serde(serialize_with = "optional_number")]
    #[cfg_attr(test, ts(type = "number | null"))]
    pub exercises_per_hour: Option<f64>,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct WrappedDay {
    pub day: String,
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub minutes: f64,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct WrappedMonth {
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub minutes: f64,
    /// The time of each subject. A log on two subjects gives a half to each.
    #[cfg_attr(test, ts(type = "Record<string, number>"))]
    pub subjects: BTreeMap<String, f64>,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct WrappedLevel {
    pub start: i64,
    pub end: i64,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct WrappedFinished {
    #[serde(rename = "_id")]
    pub id: String,
    pub title: String,
}

/// The STEM study of one year or one month.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct StemWrapped {
    pub year: i32,
    /// The years since the first study, newest first.
    pub available_years: Vec<i32>,
    /// From 1 to 12. Null for a whole year.
    pub month: Option<u32>,
    pub days_in_period: i64,
    pub totals: StatsTotals,
    /// The time of the period before. Null when it had no study.
    #[serde(serialize_with = "optional_number")]
    #[cfg_attr(test, ts(type = "number | null"))]
    pub previous_minutes: Option<f64>,
    pub days_active: usize,
    pub months_active: usize,
    pub longest_streak: usize,
    pub most_active_day: Option<WrappedDay>,
    /// The levels of STEM before the first day and after the last day.
    pub level: WrappedLevel,
    /// The twelve months. The summary of a month has time only in that month.
    pub monthly: Vec<WrappedMonth>,
    /// The days of the month. A whole year has none.
    pub daily: Vec<WrappedMonth>,
    /// The fields with the most time.
    pub topics: Vec<TopicStats>,
    pub resources: Vec<ResourceStats>,
    pub hardest: Option<HardExercise>,
    pub sections_done: usize,
    /// The resources that the user finished, in this order.
    pub finished: Vec<WrappedFinished>,
}

/// The dates of a goal, and the pace that the user needs. All days include the last one.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "GoalDates"))]
pub struct GoalDates {
    pub start: String,
    pub end: String,
    pub has_started: bool,
    /// The days from today, or from the first day when that is later. 0 after the last day.
    #[cfg_attr(test, ts(type = "number"))]
    pub days_left: i64,
    /// What each of these days needs, computed at the start of today, so study of today does not change it.
    #[cfg_attr(test, ts(type = "number"))]
    pub per_day: i64,
    #[serde(serialize_with = "number")]
    pub today: f64,
    /// Whether the progress has the even part of the days before today.
    pub is_on_track: bool,
}

/// A goal with its progress of today, of this week, or of its dates.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "StemGoal"))]
pub struct GoalView {
    #[serde(rename = "_id")]
    pub id: String,
    #[cfg_attr(test, ts(type = "GoalMetric"))]
    pub metric: String,
    /// Null counts all STEM study, or only the resource when the goal has one.
    pub topic: Option<String>,
    pub resource: Option<String>,
    pub resource_title: Option<String>,
    /// Null for a daily or a weekly goal.
    pub dates: Option<GoalDates>,
    #[cfg_attr(test, ts(type = "GoalPeriod"))]
    pub period: String,
    #[cfg_attr(test, ts(type = "number"))]
    pub target: i64,
    #[serde(serialize_with = "number")]
    pub progress: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "StemSettings"))]
pub struct SettingsView {
    /// The chance to solve an exercise on the day when it comes back, from 0.8 to 0.95.
    pub desired_retention: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "StemAttempt"))]
pub struct AttemptView {
    #[serde(rename = "_id")]
    pub id: String,
    pub exercise_id: String,
    pub log_id: Option<String>,
    pub date: String,
    /// The row in the log.
    pub order: i64,
    pub result: Outcome,
    pub origin: Origin,
    pub source: Source,
    pub seconds: Option<i64>,
    /// Why a wrong try went wrong. Null for a right one, and when the user did not say it.
    #[cfg_attr(test, ts(type = "WrongCause | null"))]
    pub cause: Option<String>,
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub xp: f64,
}

/// The row of an attempt in a log, with the exercise as it is now.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "StemLogRow"))]
pub struct LogRow {
    pub attempt_id: String,
    pub exercise_id: String,
    pub result: Outcome,
    pub source: Source,
    pub seconds: Option<i64>,
    /// Why a wrong try went wrong. Null for a right one, and when the user did not say it.
    #[cfg_attr(test, ts(type = "WrongCause | null"))]
    pub cause: Option<String>,
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub xp: f64,
    #[serde(flatten)]
    pub fields: ExerciseFields,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct LogResource {
    #[serde(rename = "_id")]
    pub id: String,
    pub title: String,
    #[cfg_attr(test, ts(type = "ResourceKind"))]
    pub kind: String,
    pub image: Option<String>,
    /// A deleted resource has no page.
    pub deleted: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS), ts(rename = "StemLog"))]
pub struct LogView {
    #[serde(rename = "_id")]
    pub id: String,
    pub date: String,
    /// The real moments of the study. Only a log of the problem timer has them.
    pub started_at: Option<String>,
    pub ended_at: Option<String>,
    /// The user chose only the day, so the time in `date` is not real.
    pub day_only: bool,
    pub resource_id: Option<String>,
    pub sections: Vec<String>,
    pub topics: Vec<String>,
    #[serde(serialize_with = "optional_number")]
    #[cfg_attr(test, ts(type = "number | null"))]
    pub minutes: Option<f64>,
    pub pages: Option<Pages>,
    pub page_count: Option<i64>,
    pub units: i64,
    pub note: String,
    pub created_at: String,
    pub updated_at: String,
    /// The topics of the log, its sections, its resource, and its exercises, and all topics above.
    pub all_topics: Vec<String>,
    pub resource: Option<LogResource>,
    pub section_names: Vec<String>,
    pub exercises: Vec<LogRow>,
    /// The XP of its exercises.
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub xp: f64,
}

/// A page of logs, with the number of all logs that match.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS), ts(rename = "StemLogPage"))]
pub struct LogPage {
    pub logs: Vec<LogView>,
    pub total: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct UpdatedLogs {
    pub updated_count: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct DeletedLogs {
    pub deleted_count: usize,
}

/// A log that the user deleted on this computer, and that can come back.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct DeletedLogView {
    #[serde(rename = "_id")]
    pub id: String,
    pub deleted_at: String,
    pub date: String,
    /// The title of the resource.
    pub resource: Option<String>,
    /// The names of the topics.
    pub topics: Vec<String>,
    #[serde(serialize_with = "optional_number")]
    pub minutes: Option<f64>,
    pub tries: usize,
    pub note: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct RestoredLogs {
    pub restored_count: usize,
}

/// A log of a backup that the app does not have, or has with other values.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct BackupLogView {
    #[serde(rename = "_id")]
    pub id: String,
    pub backup: BackupLog,
    /// Null when the app does not have the log.
    pub now: Option<BackupLog>,
}

/// One version of a log, with names in place of IDs, because each version can have its own names.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct BackupLog {
    pub date: String,
    pub day_only: bool,
    pub resource: Option<String>,
    pub sections: Vec<String>,
    pub topics: Vec<String>,
    #[serde(serialize_with = "optional_number")]
    #[cfg_attr(test, ts(type = "number | null"))]
    pub minutes: Option<f64>,
    pub pages: Option<Pages>,
    pub page_count: Option<i64>,
    pub units: i64,
    pub note: String,
    pub tries: Vec<BackupTry>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct BackupTry {
    #[serde(rename = "where")]
    pub place: Place,
    pub section_name: Option<String>,
    pub result: Outcome,
    pub seconds: Option<i64>,
    #[cfg_attr(test, ts(type = "WrongCause | null"))]
    pub cause: Option<String>,
}

/// The study of a period. The routes for topics, resources, and exercises have their names.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct StemStats {
    pub today: String,
    pub totals: StatsTotals,
    /// Only the days with study, oldest first.
    pub days: Vec<StatsDay>,
    /// The reviews of the next 30 days. Today has the overdue ones too.
    pub due: Vec<DueDay>,
    pub topics: Vec<TopicStats>,
    /// The resource with the most time comes first.
    pub resources: Vec<ResourceStats>,
    pub weak_sections: Vec<WeakSection>,
    pub hardest: Vec<HardExercise>,
    /// The most frequent one comes first. Null, for the tries without a cause, comes last.
    pub causes: Vec<CauseStats>,
    /// The topics without study in the last 30 days, in no matter which period.
    pub neglected: Vec<NeglectedTopic>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct StatsTotals {
    /// The time of the logs and of the reviews without a log.
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub minutes: f64,
    pub logs: usize,
    /// The first tries.
    pub exercises: usize,
    pub right: usize,
    /// All tries of the logs that have a time.
    #[serde(serialize_with = "optional_number")]
    #[cfg_attr(test, ts(type = "number | null"))]
    pub exercises_per_hour: Option<f64>,
    /// All later tries, on the review screen or in a log.
    pub reviews: usize,
    pub reviews_right: usize,
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub xp: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct StatsDay {
    pub day: String,
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub minutes: f64,
    /// The time of each subject. A log on two subjects gives a half to each.
    #[cfg_attr(test, ts(type = "Record<string, number>"))]
    pub subjects: BTreeMap<String, f64>,
    /// The XP of each subject, which splits as in `xp.rs`.
    #[cfg_attr(test, ts(type = "Record<string, number>"))]
    pub subject_xp: BTreeMap<String, f64>,
    pub exercises: usize,
    pub right: usize,
    pub reviews: usize,
    pub reviews_right: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct TopicStats {
    #[serde(rename = "_id")]
    pub id: String,
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub minutes: f64,
    pub exercises: usize,
    pub right: usize,
    pub reviews: usize,
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub xp: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct ResourceStats {
    #[serde(rename = "_id")]
    pub id: String,
    pub title: String,
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub minutes: f64,
    pub pages: i64,
    #[serde(serialize_with = "optional_number")]
    #[cfg_attr(test, ts(type = "number | null"))]
    pub pages_per_hour: Option<f64>,
    pub exercises: usize,
    pub right: usize,
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub xp: f64,
    pub sections_done: usize,
    pub sections: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct WeakSection {
    #[serde(rename = "_id")]
    pub id: String,
    pub name: String,
    pub resource_id: String,
    pub resource_title: String,
    pub exercises: usize,
    pub right: usize,
}

/// The wrong tries of a period that went wrong for one reason.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(TS))]
pub struct CauseStats {
    #[cfg_attr(test, ts(type = "WrongCause | null"))]
    pub cause: Option<String>,
    pub wrong: usize,
    /// The time of these tries. A try without a time gives nothing.
    #[serde(serialize_with = "number")]
    #[cfg_attr(test, ts(type = "number"))]
    pub minutes: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct HardExercise {
    /// The wrong tries of the period.
    pub wrong: usize,
    pub exercise: ExerciseView,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(TS))]
pub struct NeglectedTopic {
    #[serde(rename = "_id")]
    pub id: String,
    pub last_day: String,
}
