//! The routes under `/api/stem`. `Server/` checks who can use them before a request arrives here.
use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex, MutexGuard};

use axum::body::Bytes;
use axum::extract::{rejection::BytesRejection, DefaultBodyLimit, FromRequest, Path, RawQuery, Request, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, patch, post, put};
use axum::{Json, Router};
use chrono::NaiveDate;
use serde_json::{json, Value};

use crate::mentions::{Noted, TopicCard};
use crate::day::{self, Moments, ReviewSession};
use crate::error::{Error, Result};
use crate::logs::Plan;
use crate::store::Store;
use crate::views::{
    AddedAttempt, AddedSection, CardView, DeletedLogView, DeletedLogs, RestoredLogs, ExerciseDetail, GoalView, HourStats, InsightMonth, NextSkills, PracticeList, ReviewList, SettingsView, StemStats, StemWrapped, ExerciseView, LogPage, LogView, ResourceDetail, ResourceView, SectionMatch, SkillView, TopicDetail,
    TopicView, UpdatedLogs,
};
use crate::reviews::{self, ClockOf, DayOf, QuizAnswer, Schedule};
use crate::xp::{self, Xp};
use crate::scheduler::{due_on, Fsrs, Try};
use crate::stats::{self, LanguageStudy, StudyDay};
use crate::{backups, cards, exercises, export, goals, hours, input, insights, logs, matching, mentions, notes, path, practice, problems, resources, skills, topics, wrapped};
use crate::wrapped::LevelOf;

const PAGE: usize = 50;
const MAX_PAGE: usize = 500;
/// The exercises of a practice.
const PRACTICE: usize = 10;

/// Saves the file of a picture and returns its address.
type SavePicture = Arc<dyn Fn(&[u8]) -> Result<String> + Send + Sync>;

/// The store of the server. All copies share the same data.
#[derive(Clone)]
pub struct Stem {
    store: Arc<Mutex<Store>>,
    days: Arc<dyn Fn() -> DayOf + Send + Sync>,
    clock: Arc<dyn Fn() -> ClockOf + Send + Sync>,
    quizzes: Arc<dyn Fn() -> Vec<QuizAnswer> + Send + Sync>,
    week: Arc<dyn Fn() -> u32 + Send + Sync>,
    level_of: LevelOf,
    before_many: Arc<dyn Fn(usize) -> Result<()> + Send + Sync>,
    save_picture: SavePicture,
}

impl Stem {
    pub fn new(store: Store) -> Self {
        Self {
            store: Arc::new(Mutex::new(store)),
            days: Arc::new(|| Box::new(|date| date.date_naive())),
            clock: Arc::new(|| Box::new(|date| date.naive_utc())),
            quizzes: Arc::new(Vec::new),
            week: Arc::new(|| 1),
            level_of: |_| 0,
            before_many: Arc::new(|_| Ok(())),
            save_picture: Arc::new(|_| Err(Error::internal("The host keeps no pictures"))),
        }
    }

    /// Sets the day rule of the host. Without it, a day is a day in UTC.
    pub fn with_days(mut self, days: impl Fn() -> DayOf + Send + Sync + 'static) -> Self {
        self.days = Arc::new(days);
        self
    }

    /// Sets the clock of the host, for the hours of the day. Without it, an hour is an hour in UTC.
    pub fn with_clock(mut self, clock: impl Fn() -> ClockOf + Send + Sync + 'static) -> Self {
        self.clock = Arc::new(clock);
        self
    }

    /// Sets the answers of the quizzes of the host, for the states of the skills. Without it, there are none.
    pub fn with_quizzes(mut self, quizzes: impl Fn() -> Vec<QuizAnswer> + Send + Sync + 'static) -> Self {
        self.quizzes = Arc::new(quizzes);
        self
    }

    /// Sets the first day of a week of the host: 0 for Sunday, 1 for Monday. Without it, a week starts
    /// on Monday.
    pub fn with_week(mut self, starts_on: impl Fn() -> u32 + Send + Sync + 'static) -> Self {
        self.week = Arc::new(starts_on);
        self
    }

    /// Sets the level curve of the host. Without it, all levels are 0.
    pub fn with_levels(mut self, level_of: LevelOf) -> Self {
        self.level_of = level_of;
        self
    }

    /// Runs `guard` before a change or a delete of logs from a list, with the number of logs. An
    /// error stops the change. The host makes its backup there.
    pub fn with_guard(mut self, guard: impl Fn(usize) -> Result<()> + Send + Sync + 'static) -> Self {
        self.before_many = Arc::new(guard);
        self
    }

    /// Sets how the host keeps the file of a picture. It returns the address of the file. The host must
    /// keep the files of `pictures`.
    pub fn with_pictures(mut self, save: impl Fn(&[u8]) -> Result<String> + Send + Sync + 'static) -> Self {
        self.save_picture = Arc::new(save);
        self
    }

    /// The addresses of all pictures that the records name.
    pub fn pictures(&self) -> BTreeSet<String> {
        self.store().photos().values().map(|photo| photo.url.clone()).collect()
    }

    /// Saves the changes of `plan` after the guard, and returns the number of logs. The guard locks
    /// the store itself, so the first plan only checks the request.
    fn change_many(&self, plan: impl Fn(&Store) -> Result<Plan>) -> Result<usize> {
        let count = plan(&self.store())?.count;
        (self.before_many)(count)?;
        let mut store = self.store();
        let Plan { changes, trash, count } = plan(&store)?;
        store.apply_with_trash(changes, trash)?;
        Ok(count)
    }

    /// The store with the schedule of its reviews. The day rule comes first, because the host can
    /// lock its own store for it, and a backup locks that store before this one.
    fn with_schedule(&self) -> (MutexGuard<'_, Store>, Schedule) {
        let day_of = (self.days)();
        let store = self.store();
        let schedule = Schedule::new(&store, day_of);
        (store, schedule)
    }

    /// The store with all that the states of the skills need. The answers of the quizzes come first, for
    /// the same reason as the day rule.
    fn with_skills(&self) -> (MutexGuard<'_, Store>, Schedule) {
        let quizzes = (self.quizzes)();
        let (store, mut schedule) = self.with_schedule();
        schedule.quizzes = quizzes;
        (store, schedule)
    }

    /// A panic in another request does not break the store, because SQLite saves before memory.
    pub fn store(&self) -> MutexGuard<'_, Store> {
        self.store.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// The XP of all STEM study, for the levels of the host.
    pub fn xp(&self) -> Xp {
        xp::read(&self.store())
    }

    /// The XP of the tries of each day, for the levels of the host at an earlier time.
    pub fn xp_by_day(&self, day_of: DayOf) -> BTreeMap<NaiveDate, f64> {
        xp::by_day(&self.store(), day_of)
    }

    /// The days with study, for the views of the host that join both sides.
    pub fn days(&self, day_of: DayOf) -> BTreeMap<NaiveDate, StudyDay> {
        stats::days(&self.store(), day_of)
    }

    /// The day when each quiz of the host comes back, from the first answer of each day, oldest first.
    /// Quizzes and exercises use the same scheduler and the same desired retention.
    pub fn due_days(&self, quizzes: &[&[(NaiveDate, bool)]]) -> Vec<Option<NaiveDate>> {
        let retention = reviews::read_settings(&self.store()).desired_retention;
        let scheduler = Fsrs::default();
        let due = |tries: &&[(NaiveDate, bool)]| {
            let tries: Vec<Try> = tries.iter().map(|&(day, is_right)| Try { day, is_right }).collect();
            due_on(&scheduler, &tries, retention)
        };
        quizzes.iter().map(due).collect()
    }

    /// The study with a resource in a language, for the languages of the host.
    pub fn in_languages(&self) -> Vec<LanguageStudy> {
        stats::in_languages(&self.store())
    }

    /// The study with a time from the first to the last day, for the timetable of the host.
    pub fn timed_study(&self, day_of: DayOf, first: NaiveDate, last: NaiveDate) -> Vec<goals::TimedStudy> {
        let store = self.store();
        goals::timed(&store, &Schedule::new(&store, day_of), first, last)
    }

    /// The done part of each goal of today, where 1 is a finished one.
    pub fn goals_today(&self, day_of: DayOf) -> Vec<f64> {
        let store = self.store();
        goals::today(&store, &Schedule::new(&store, day_of))
    }

    /// The ID and the name of a topic. A merged topic gives its target, and a deleted one its parent.
    pub fn topic(&self, id: &str) -> Option<(String, String)> {
        goals::topic_now(&self.store(), id)
    }

    /// The topic behind an ID in a text, with the note of the user. A deleted topic gives nothing.
    pub fn topic_card(&self, id: &str) -> Option<(TopicCard, String)> {
        let store = self.store();
        let card = mentions::card(&store, id)?;
        let note = notes::all(&store).remove(&card.id).unwrap_or_default();
        Some((card, note))
    }

    /// Replaces the note of a topic, as its route does.
    pub fn write_note(&self, id: &str, text: &str) -> Result<()> {
        notes::write(&mut self.store(), id, &serde_json::json!({ "text": text }))
    }

    /// All IDs that a text can have for this topic.
    pub fn ids_of_topic(&self, id: &str) -> BTreeSet<String> {
        mentions::ids_of(&self.store(), id)
    }

    /// The topics with a text in one of their names, the best first.
    pub fn find_topics(&self, text: &str, limit: usize) -> Vec<TopicCard> {
        mentions::find(&self.store(), text, limit)
    }

    /// The notes of logs, exercises, and topics that the host selects by their text.
    pub fn texts(&self, is_wanted: impl Fn(&str) -> bool) -> Vec<Noted> {
        mentions::texts(&self.store(), is_wanted)
    }

    /// The topics for a log of the quizzes of the host, from the topics of these quizzes.
    pub fn quiz_topics(&self, ids: &[String]) -> Vec<String> {
        topics::of_quizzes(&self.store(), ids)
    }

    /// The title of a resource. A deleted one keeps it.
    pub fn resource_title(&self, id: &str) -> Option<String> {
        self.store().resources().get(id).map(|resource| resource.title.clone())
    }

    /// The logs that the host selects by their moments, as the answers show them.
    pub fn logs_at(&self, is_wanted: impl Fn(&Moments) -> bool) -> Result<Vec<(Moments, Value)>> {
        let logs = day::logs(&self.store(), is_wanted)?;
        logs.into_iter().map(|(moments, log)| Ok((moments, serde_json::to_value(log)?))).collect()
    }

    /// The review sessions, for the day view of the host.
    pub fn review_sessions(&self) -> Vec<ReviewSession> {
        day::reviews(&self.store())
    }

    /// The logs of a backup that the app does not have, or has with other values.
    pub fn backup_logs(&self, backup: &Store) -> Result<Value> {
        Ok(serde_json::to_value(backups::differences(&self.store(), backup))?)
    }

    /// Brings logs of a backup back, and returns the number of them.
    pub fn bring_back(&self, backup: &Store, ids: &BTreeSet<String>) -> Result<usize> {
        backups::bring_back(&mut self.store(), backup, ids)
    }

    /// The lock itself, for the sync of `Server/`, which waits between two uses of the store.
    pub fn shared(&self) -> &Mutex<Store> {
        &self.store
    }
}

/// A JSON object, with errors in the format of the other errors.
struct Body(Value);

impl<S: Send + Sync> FromRequest<S> for Body {
    type Rejection = Error;

    async fn from_request(request: Request, state: &S) -> Result<Self> {
        let Json(value) = Json::<Value>::from_request(request, state).await.map_err(|_| Error::invalid("body"))?;
        if value.is_object() { Ok(Self(value)) } else { Err(Error::invalid("body")) }
    }
}

struct Params(Vec<(String, String)>);

impl Params {
    fn new(query: Option<String>) -> Self {
        let query = query.unwrap_or_default();
        Self(form_urlencoded::parse(query.as_bytes()).into_owned().filter(|(_, value)| !value.is_empty()).collect())
    }

    fn one(&self, name: &str) -> Option<&str> {
        self.0.iter().find(|(key, _)| key == name).map(|(_, value)| value.as_str())
    }

    fn date(&self, name: &str) -> Result<Option<chrono::DateTime<chrono::Utc>>> {
        self.one(name).map(|text| input::date(&json!(text))).transpose()
    }

    fn day(&self, name: &str) -> Result<Option<NaiveDate>> {
        self.one(name).map(|text| text.parse().map_err(|_| Error::invalid(name))).transpose()
    }

    fn count(&self, name: &str, default: usize) -> usize {
        self.one(name).and_then(|value| value.parse().ok()).filter(|count| *count > 0).unwrap_or(default)
    }
}

/// The key of one save. The browser sends it again when it got no answer.
fn operation(headers: &HeaderMap) -> Result<Option<&str>> {
    let Some(key) = headers.get("idempotency-key") else { return Ok(None) };
    let valid = |key: &&str| {
        !key.is_empty() && key.len() <= 128 && key.bytes().all(|byte| byte.is_ascii_alphanumeric() || b"._:-".contains(&byte))
    };
    key.to_str().ok().filter(valid).map(Some).ok_or_else(|| Error::invalid("idempotency key"))
}

type Answer<T> = Result<Json<T>>;
type Created<T> = Result<(StatusCode, Json<T>)>;

async fn topic_list(State(stem): State<Stem>) -> Json<Vec<TopicView>> {
    Json(topics::list(&stem.store()))
}

async fn add_topic(State(stem): State<Stem>, Body(body): Body) -> Created<TopicView> {
    let mut store = stem.store();
    let id = topics::create(&mut store, &body)?;
    Ok((StatusCode::CREATED, Json(topics::read_one(&store, &id)?)))
}

async fn change_topic(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<TopicView> {
    let mut store = stem.store();
    topics::update(&mut store, &id, &body)?;
    Ok(Json(topics::read_one(&store, &id)?))
}

async fn topic(State(stem): State<Stem>, Path(id): Path<String>) -> Answer<TopicDetail> {
    Ok(Json(topics::detail(&stem.store(), &id)?))
}

async fn order_topics(State(stem): State<Stem>, Body(body): Body) -> Answer<Vec<TopicView>> {
    let mut store = stem.store();
    topics::reorder(&mut store, &body)?;
    Ok(Json(topics::list(&store)))
}

async fn delete_topic(State(stem): State<Stem>, Path(id): Path<String>) -> Result<StatusCode> {
    topics::delete(&mut stem.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn merge_topic(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<TopicView> {
    let mut store = stem.store();
    let target = topics::merge(&mut store, &id, &body)?;
    Ok(Json(topics::read_one(&store, &target)?))
}

/// The notes by the IDs of their topics.
async fn note_list(State(stem): State<Stem>) -> Json<BTreeMap<String, String>> {
    Json(notes::all(&stem.store()))
}

async fn change_note(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<BTreeMap<String, String>> {
    let mut store = stem.store();
    notes::write(&mut store, &id, &body)?;
    Ok(Json(notes::all(&store)))
}

async fn skill_list(State(stem): State<Stem>) -> Json<Vec<SkillView>> {
    let (store, schedule) = stem.with_skills();
    Json(skills::list(&store, &schedule))
}

/// The answer has all skills, because a mark also counts for the skills below it.
async fn change_skill(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<Vec<SkillView>> {
    let (mut store, schedule) = stem.with_skills();
    skills::update(&mut store, &id, &body)?;
    Ok(Json(skills::list(&store, &schedule)))
}

async fn next_skills(State(stem): State<Stem>) -> Json<NextSkills> {
    let (store, schedule) = stem.with_skills();
    Json(path::next(&store, &schedule))
}

async fn add_target(State(stem): State<Stem>, Path(id): Path<String>) -> Answer<NextSkills> {
    let (mut store, schedule) = stem.with_skills();
    path::add_target(&mut store, &schedule, &id)?;
    Ok(Json(path::next(&store, &schedule)))
}

async fn remove_target(State(stem): State<Stem>, Path(id): Path<String>) -> Answer<NextSkills> {
    let (mut store, schedule) = stem.with_skills();
    path::remove_target(&mut store, &id)?;
    Ok(Json(path::next(&store, &schedule)))
}

async fn resource_list(State(stem): State<Stem>) -> Json<Vec<ResourceView>> {
    Json(resources::list(&stem.store()))
}

async fn add_resource(State(stem): State<Stem>, Body(body): Body) -> Created<ResourceDetail> {
    let mut store = stem.store();
    let id = resources::create(&mut store, &body)?;
    Ok((StatusCode::CREATED, Json(resources::read_one(&store, &id)?)))
}

async fn resource(State(stem): State<Stem>, Path(id): Path<String>) -> Answer<ResourceDetail> {
    Ok(Json(resources::read_one(&stem.store(), &id)?))
}

async fn change_resource(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<ResourceDetail> {
    let mut store = stem.store();
    resources::update(&mut store, &id, &body)?;
    Ok(Json(resources::read_one(&store, &id)?))
}

async fn delete_resource(State(stem): State<Stem>, Path(id): Path<String>) -> Result<StatusCode> {
    resources::delete(&mut stem.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn add_section(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Created<AddedSection> {
    let mut store = stem.store();
    let section_id = resources::add_section(&mut store, &id, &body)?;
    Ok((StatusCode::CREATED, Json(AddedSection { resource: resources::read_one(&store, &id)?, section_id })))
}

async fn add_sections(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Created<ResourceDetail> {
    let mut store = stem.store();
    resources::add_sections(&mut store, &id, &body)?;
    Ok((StatusCode::CREATED, Json(resources::read_one(&store, &id)?)))
}

async fn order_sections(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<ResourceDetail> {
    let mut store = stem.store();
    resources::order_sections(&mut store, &id, &body)?;
    Ok(Json(resources::read_one(&store, &id)?))
}

async fn section_matches(State(stem): State<Stem>, Path(id): Path<String>) -> Answer<Vec<SectionMatch>> {
    Ok(Json(matching::suggest(&stem.store(), &id)?))
}

async fn save_matches(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<ResourceDetail> {
    let mut store = stem.store();
    matching::save(&mut store, &id, &body)?;
    Ok(Json(resources::read_one(&store, &id)?))
}

async fn change_section(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<ResourceDetail> {
    let mut store = stem.store();
    let resource = resources::update_section(&mut store, &id, &body)?;
    Ok(Json(resources::read_one(&store, &resource)?))
}

async fn delete_section(State(stem): State<Stem>, Path(id): Path<String>) -> Answer<ResourceDetail> {
    let mut store = stem.store();
    let resource = resources::delete_section(&mut store, &id)?;
    Ok(Json(resources::read_one(&store, &resource)?))
}

async fn log_list(State(stem): State<Stem>, RawQuery(query): RawQuery) -> Answer<LogPage> {
    let params = Params::new(query);
    let filter = logs::Filter {
        resource: params.one("resource"),
        section: params.one("section"),
        topic: params.one("topic"),
        from: params.date("from")?,
        to: params.date("to")?,
        search: params.one("search"),
        page: params.count("page", 1),
        limit: params.count("limit", PAGE).min(MAX_PAGE),
    };
    Ok(Json(logs::list(&stem.store(), &filter)))
}

async fn add_log(State(stem): State<Stem>, headers: HeaderMap, Body(body): Body) -> Created<LogView> {
    let mut store = stem.store();
    let id = logs::create(&mut store, &body, operation(&headers)?)?;
    Ok((StatusCode::CREATED, Json(logs::read_one(&store, &id)?)))
}

async fn log(State(stem): State<Stem>, Path(id): Path<String>) -> Answer<LogView> {
    Ok(Json(logs::read_one(&stem.store(), &id)?))
}

async fn change_log(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<LogView> {
    let mut store = stem.store();
    logs::update(&mut store, &id, &body)?;
    Ok(Json(logs::read_one(&store, &id)?))
}

async fn delete_log(State(stem): State<Stem>, Path(id): Path<String>) -> Result<StatusCode> {
    logs::delete(&mut stem.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn change_logs(State(stem): State<Stem>, Body(body): Body) -> Answer<UpdatedLogs> {
    Ok(Json(UpdatedLogs { updated_count: stem.change_many(|store| logs::edits(store, &body))? }))
}

async fn delete_logs(State(stem): State<Stem>, Body(body): Body) -> Answer<DeletedLogs> {
    Ok(Json(DeletedLogs { deleted_count: stem.change_many(|store| logs::removals(store, &body))? }))
}

async fn deleted_logs(State(stem): State<Stem>) -> Json<Vec<DeletedLogView>> {
    Json(logs::deleted(&stem.store()))
}

async fn restore_logs(State(stem): State<Stem>, Body(body): Body) -> Answer<RestoredLogs> {
    Ok(Json(RestoredLogs { restored_count: stem.change_many(|store| logs::restores(store, &body))? }))
}

async fn exercise_list(State(stem): State<Stem>, RawQuery(query): RawQuery) -> Json<Vec<ExerciseView>> {
    let params = Params::new(query);
    let filter = exercises::Filter {
        resource: params.one("resource"),
        section: params.one("section"),
        topic: params.one("topic"),
        wrong: params.one("wrong") == Some("true"),
        cause: params.one("cause"),
    };
    let (store, schedule) = stem.with_schedule();
    Json(exercises::list(&store, &schedule, &filter))
}

async fn add_exercise(State(stem): State<Stem>, headers: HeaderMap, Body(body): Body) -> Created<AddedAttempt> {
    let (mut store, schedule) = stem.with_schedule();
    let (id, attempt_id) = exercises::add_first(&mut store, &body, operation(&headers)?)?;
    Ok((StatusCode::CREATED, Json(AddedAttempt { exercise: exercises::read_one(&store, &schedule, &id)?, attempt_id })))
}

/// The answer is another choice each time.
async fn practice_list(State(stem): State<Stem>, RawQuery(query): RawQuery) -> Answer<PracticeList> {
    let params = Params::new(query);
    let wanted = practice::Wanted {
        topics: params.one("topics").into_iter().flat_map(|ids| ids.split(',')).collect(),
        count: params.count("count", PRACTICE),
        source: params.one("source"),
    };
    let (store, schedule) = stem.with_schedule();
    Ok(Json(practice::list(&store, &schedule, &wanted)?))
}

async fn exercise(State(stem): State<Stem>, Path(id): Path<String>) -> Answer<ExerciseDetail> {
    let (store, schedule) = stem.with_schedule();
    Ok(Json(exercises::read_one(&store, &schedule, &id)?))
}

async fn change_exercise(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<ExerciseDetail> {
    let (mut store, schedule) = stem.with_schedule();
    let id = exercises::update(&mut store, &id, &body)?;
    Ok(Json(exercises::read_one(&store, &schedule, &id)?))
}

async fn delete_exercise(State(stem): State<Stem>, Path(id): Path<String>) -> Result<StatusCode> {
    exercises::delete(&mut stem.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

/// The body is the file of the photo. The store is free while the host writes it.
async fn add_photo(
    State(stem): State<Stem>,
    Path(id): Path<String>,
    RawQuery(query): RawQuery,
    headers: HeaderMap,
    file: std::result::Result<Bytes, BytesRejection>,
) -> Created<ExerciseDetail> {
    let too_large = |_| {
        let max = problems::MAX_BYTES / 1024 / 1024;
        Error::new("stem.photoTooLarge", 413, format!("A photo can have at most {max} MB")).params(json!({ "max": max }))
    };
    let file = file.map_err(too_large)?;
    let (params, operation) = (Params::new(query), operation(&headers)?);
    let kind = params.one("kind").unwrap_or_default();
    let is_new = problems::is_new_photo(&stem.store(), &id, kind, operation)?;
    if is_new {
        let url = (stem.save_picture)(&file)?;
        problems::add_photo(&mut stem.store(), &id, kind, url, operation)?;
    }
    let (store, schedule) = stem.with_schedule();
    Ok((StatusCode::CREATED, Json(exercises::read_one(&store, &schedule, &id)?)))
}

async fn delete_photo(State(stem): State<Stem>, Path(id): Path<String>) -> Result<StatusCode> {
    problems::delete_photo(&mut stem.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn add_attempt(State(stem): State<Stem>, Path(id): Path<String>, headers: HeaderMap, Body(body): Body) -> Created<AddedAttempt> {
    let (mut store, schedule) = stem.with_schedule();
    let attempt_id = exercises::add_attempt(&mut store, &id, &body, operation(&headers)?)?;
    Ok((StatusCode::CREATED, Json(AddedAttempt { exercise: exercises::read_one(&store, &schedule, &id)?, attempt_id })))
}

async fn change_attempt(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<ExerciseDetail> {
    let (mut store, schedule) = stem.with_schedule();
    let exercise = exercises::update_attempt(&mut store, &id, &body)?;
    Ok(Json(exercises::read_one(&store, &schedule, &exercise)?))
}

async fn delete_attempt(State(stem): State<Stem>, Path(id): Path<String>) -> Result<StatusCode> {
    exercises::delete_attempt(&mut stem.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn card_list(State(stem): State<Stem>, RawQuery(query): RawQuery) -> Json<Vec<CardView>> {
    let (store, schedule) = stem.with_schedule();
    Json(cards::list(&store, &schedule, Params::new(query).one("topic")))
}

async fn add_card(State(stem): State<Stem>, headers: HeaderMap, Body(body): Body) -> Created<CardView> {
    let (mut store, schedule) = stem.with_schedule();
    let id = cards::create(&mut store, &body, operation(&headers)?)?;
    Ok((StatusCode::CREATED, Json(cards::read_one(&store, &schedule, &id)?)))
}

async fn change_card(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<CardView> {
    let (mut store, schedule) = stem.with_schedule();
    cards::update(&mut store, &id, &body)?;
    Ok(Json(cards::read_one(&store, &schedule, &id)?))
}

async fn review_list(State(stem): State<Stem>, RawQuery(query): RawQuery) -> Json<ReviewList> {
    let (store, schedule) = stem.with_schedule();
    Json(reviews::list(&store, &schedule, Params::new(query).count("days", 0)))
}

fn stats_query(params: &Params) -> Result<stats::Query<'_>> {
    Ok(stats::Query {
        topic: params.one("topic"),
        resource: params.one("resource"),
        kind: params.one("kind"),
        from: params.day("from")?,
        to: params.day("to")?,
    })
}

async fn hours(State(stem): State<Stem>, RawQuery(query): RawQuery) -> Answer<Vec<HourStats>> {
    let params = Params::new(query);
    let query = stats_query(&params)?;
    // The clock comes first, for the same reason as the day rule in `with_schedule`.
    let clock = (stem.clock)();
    let (store, schedule) = stem.with_schedule();
    Ok(Json(hours::report(&store, &schedule, &clock, &query)))
}

async fn statistics(State(stem): State<Stem>, RawQuery(query): RawQuery) -> Answer<StemStats> {
    let params = Params::new(query);
    let query = stats_query(&params)?;
    let (store, schedule) = stem.with_schedule();
    Ok(Json(stats::report(&store, &schedule, &query)))
}

/// The client chooses the name of the file.
fn csv_answer(text: String) -> Response {
    ([(header::CONTENT_TYPE, "text/csv; charset=utf-8")], text).into_response()
}

async fn log_file(State(stem): State<Stem>) -> Result<Response> {
    export::log_file(&stem.store()).map(csv_answer)
}

async fn try_file(State(stem): State<Stem>) -> Result<Response> {
    export::try_file(&stem.store()).map(csv_answer)
}

async fn resource_file(State(stem): State<Stem>) -> Result<Response> {
    export::resource_file(&stem.store()).map(csv_answer)
}

async fn recent_months(State(stem): State<Stem>) -> Json<Vec<InsightMonth>> {
    let (store, schedule) = stem.with_schedule();
    Json(insights::months(&store, &schedule))
}

async fn year_summary(State(stem): State<Stem>, RawQuery(query): RawQuery) -> Answer<StemWrapped> {
    let params = Params::new(query);
    let year = params.one("year").map(|year| year.parse().map_err(|_| Error::invalid("year"))).transpose()?;
    let month = params.one("month").map(|month| month.parse().map_err(|_| Error::invalid("month"))).transpose()?;
    let (store, schedule) = stem.with_schedule();
    Ok(Json(wrapped::report(&store, &schedule, stem.level_of, year, month)?))
}

async fn settings(State(stem): State<Stem>) -> Json<SettingsView> {
    Json(reviews::read_settings(&stem.store()))
}

async fn change_settings(State(stem): State<Stem>, Body(body): Body) -> Answer<SettingsView> {
    let mut store = stem.store();
    reviews::update_settings(&mut store, &body)?;
    Ok(Json(reviews::read_settings(&store)))
}

/// The host can lock its own store for the first day of the week, so that comes before this store.
async fn goal_list(State(stem): State<Stem>) -> Json<Vec<GoalView>> {
    let starts_on = (stem.week)();
    let (store, schedule) = stem.with_schedule();
    Json(goals::list(&store, &schedule, starts_on))
}

/// The goal after a change, with its progress.
fn goal_answer(stem: &Stem, change: impl FnOnce(&mut Store, NaiveDate) -> Result<String>) -> Result<Json<GoalView>> {
    let starts_on = (stem.week)();
    let (mut store, schedule) = stem.with_schedule();
    let id = change(&mut store, schedule.day_of(chrono::Utc::now()))?;
    let goal = goals::list(&store, &schedule, starts_on).into_iter().find(|goal| goal.id == id);
    goal.map(Json).ok_or_else(|| Error::internal("The saved goal is missing"))
}

async fn add_goal(State(stem): State<Stem>, Body(body): Body) -> Created<GoalView> {
    Ok((StatusCode::CREATED, goal_answer(&stem, |store, today| goals::create(store, &body, today))?))
}

async fn change_goal(State(stem): State<Stem>, Path(id): Path<String>, Body(body): Body) -> Answer<GoalView> {
    goal_answer(&stem, |store, today| goals::update(store, &id, &body, today).map(|()| id.clone()))
}

async fn delete_goal(State(stem): State<Stem>, Path(id): Path<String>) -> Result<StatusCode> {
    goals::delete(&mut stem.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

pub fn router<S>(stem: Stem) -> Router<S> {
    Router::new()
        .route("/topics", get(topic_list).post(add_topic))
        .route("/topics/{id}", get(topic).patch(change_topic).delete(delete_topic))
        .route("/topics/order", put(order_topics))
        .route("/topics/{id}/merge", post(merge_topic))
        .route("/topics/{id}/note", put(change_note))
        .route("/notes", get(note_list))
        .route("/skills", get(skill_list))
        .route("/skills/{id}", patch(change_skill))
        .route("/skills/next", get(next_skills))
        .route("/targets/{id}", put(add_target).delete(remove_target))
        .route("/resources", get(resource_list).post(add_resource))
        .route("/resources/{id}", get(resource).patch(change_resource).delete(delete_resource))
        .route("/resources/{id}/sections", post(add_section))
        .route("/resources/{id}/sections/bulk", post(add_sections))
        .route("/resources/{id}/sections/order", put(order_sections))
        .route("/resources/{id}/matches", get(section_matches).put(save_matches))
        .route("/sections/{id}", patch(change_section).delete(delete_section))
        .route("/logs", get(log_list).post(add_log))
        .route("/logs/bulk", patch(change_logs).delete(delete_logs))
        .route("/logs/deleted", get(deleted_logs))
        .route("/logs/deleted/restore", post(restore_logs))
        .route("/logs/{id}", get(log).patch(change_log).delete(delete_log))
        .route("/exercises", get(exercise_list).post(add_exercise))
        .route("/exercises/{id}", get(exercise).patch(change_exercise).delete(delete_exercise))
        .route("/exercises/{id}/attempts", post(add_attempt))
        .route("/exercises/{id}/photos", post(add_photo).layer(DefaultBodyLimit::max(problems::MAX_BYTES)))
        .route("/photos/{id}", delete(delete_photo))
        .route("/attempts/{id}", delete(delete_attempt).patch(change_attempt))
        .route("/cards", get(card_list).post(add_card))
        .route("/cards/{id}", patch(change_card))
        .route("/reviews", get(review_list))
        .route("/practice", get(practice_list))
        .route("/stats", get(statistics))
        .route("/stats/hours", get(hours))
        .route("/export/logs", get(log_file))
        .route("/export/tries", get(try_file))
        .route("/export/resources", get(resource_file))
        .route("/insights", get(recent_months))
        .route("/wrapped", get(year_summary))
        .route("/goals", get(goal_list).post(add_goal))
        .route("/goals/{id}", patch(change_goal).delete(delete_goal))
        .route("/settings", get(settings).patch(change_settings))
        .with_state(stem)
}
