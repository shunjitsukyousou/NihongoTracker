//! Plans to finish a title by a date. A plan keeps the target total of its start, and the progress
//! comes from the logs of the title. Days are calendar days in the time zone of the plan.
use chrono::{DateTime, NaiveDate, TimeZone, Utc};
use chrono_tz::Tz;
use serde_json::{json, Value};

use crate::covers;
use crate::error::{ApiError, Result};
use crate::languages;
use crate::log::{date_text, new_id, positive, Log};
use crate::stats::number;
use crate::status::{current_pass, pass_of};
use crate::store::{Change, Kind, Store};
use crate::tracks;
use crate::user::{owner, owner_id};
use crate::xp::{median, title_reading_speed};

pub const MEDIA_TYPES: [&str; 8] = ["anime", "manga", "light-novel", "vn", "movie", "tv show", "game", "book"];
const METRICS: [&str; 5] = ["chars", "pages", "volumes", "episodes", "minutes"];
/// The number of recent logs that give the reading speed in pages.
const PAGE_SAMPLES: usize = 50;

pub struct Target {
    pub metric: String,
    pub total: f64,
    pub source: &'static str,
    pub episode_duration: Option<f64>,
}

pub fn not_measurable() -> ApiError {
    ApiError::new("forecast.mediaNotMeasurable", 422, "This media does not have a reliable completion total")
}

fn invalid_target() -> ApiError {
    ApiError::new("forecast.invalidManualTarget", 400, "Enter a valid completion total and metric")
}

fn not_found() -> ApiError {
    ApiError::new("forecast.notFound", 404, "Forecast not found")
}

/// Reads the title of a request.
pub fn read_title(id: &Value, kind: &Value) -> Result<(String, String)> {
    let id = id.as_str().map(str::trim).filter(|id| !id.is_empty());
    let kind = kind.as_str().filter(|kind| MEDIA_TYPES.contains(kind));
    match (id, kind) {
        (Some(id), Some(kind)) => Ok((id.into(), kind.into())),
        _ => Err(not_measurable()),
    }
}

fn amount(value: &Value) -> Option<f64> {
    let number = value.as_f64().or_else(|| value.as_str().and_then(|text| text.trim().parse().ok()));
    number.filter(|number| number.is_finite())
}

fn positive_field(media: &Value, field: &str) -> Option<f64> {
    positive(amount(&media[field]))
}

fn episode_duration(media: &Value) -> Option<f64> {
    positive_field(media, "episodeDuration")
}

/// Tells that the target of a title can come only from Jiten or the page count.
pub fn needs_jiten(kind: &str, media: &Value) -> bool {
    !matches!(kind, "anime" | "tv show" | "movie") && positive_field(media, "characters").is_none()
}

/// The total of a title. `jiten` holds the characters that Jiten counts.
pub fn target_of(kind: &str, media: &Value, jiten: Option<f64>) -> Option<Target> {
    let target = |metric: &str, total: f64, source| {
        Some(Target { metric: metric.into(), total, source, episode_duration: None })
    };
    match kind {
        "anime" | "tv show" => {
            let mut found = target("episodes", positive_field(media, "episodes")?, "media")?;
            found.episode_duration = episode_duration(media);
            Some(found)
        }
        "movie" => target("minutes", positive_field(media, "runtime")?, "media"),
        _ => {
            if let Some(characters) = positive_field(media, "characters") {
                return target("chars", characters, "media");
            }
            if let Some(characters) = positive(jiten) {
                return target("chars", characters, "jiten");
            }
            let pages = positive_field(media, "pageCount").filter(|_| kind == "book")?;
            target("pages", pages, "google_books")
        }
    }
}

/// The target that the user typed. `None` means that the request has none.
pub fn manual_target(body: &Value, media: Option<&Value>) -> Result<Option<Target>> {
    if body["targetTotal"].is_null() {
        return Ok(None);
    }
    let total = amount(&body["targetTotal"]).filter(|total| *total > 0.0).ok_or_else(invalid_target)?;
    let metric = body["metric"].as_str().filter(|metric| METRICS.contains(metric)).ok_or_else(invalid_target)?;
    let duration = media.and_then(episode_duration).filter(|_| metric == "episodes");
    Ok(Some(Target { metric: metric.into(), total, source: "manual", episode_duration: duration }))
}

fn time_zone(name: &str) -> Tz {
    name.parse().unwrap_or(Tz::UTC)
}

fn owner_time_zone(store: &Store) -> String {
    owner(store)["settings"]["timezone"].as_str().unwrap_or("UTC").to_string()
}

fn day_in(date: DateTime<Utc>, zone: Tz) -> NaiveDate {
    date.with_timezone(&zone).date_naive()
}

/// Reads a target date. It must be after today in the time zone of the plan.
pub fn read_target_date(value: &Value, zone: &str, now: DateTime<Utc>) -> Result<DateTime<Utc>> {
    let invalid = || ApiError::new("forecast.invalidDate", 400, "Use a valid target date");
    let text = value.as_str().filter(|text| text.len() == 10).ok_or_else(invalid)?;
    let day = NaiveDate::parse_from_str(text, "%Y-%m-%d").map_err(|_| invalid())?;
    if day <= day_in(now, time_zone(zone)) {
        return Err(ApiError::new("forecast.invalidDate", 400, "Target date must be after today"));
    }
    // Noon in UTC gives the same calendar day as the text, as in the TypeScript server.
    Ok(Utc.from_utc_datetime(&day.and_hms_opt(12, 0, 0).expect("valid time")))
}

fn logs_of<'a>(store: &'a Store, id: &'a str, kind: &'a str) -> impl Iterator<Item = &'a Log> {
    store.logs().filter(move |log| log.kind == kind && log.media_id.as_deref() == Some(id))
}

/// The language of a plan. A plan from before the languages, or one whose language has no log, counts the
/// language that started its pass.
fn language_of(store: &Store, plan: &Value) -> Option<String> {
    let field = |name: &str| plan[name].as_str().unwrap_or_default();
    let logs = || logs_of(store, field("mediaId"), field("mediaType"));
    let named = plan["language"].as_str();
    if let Some(code) = named.filter(|code| logs().any(|log| languages::of_log(log) == *code)) {
        return Some(code.into());
    }
    let of_pass = logs().filter(|log| log.pass() == pass_of(Some(plan)));
    let first = of_pass.min_by_key(|log| (log.date, &log.id)).map(languages::of_log);
    first.or(named).map(String::from)
}

/// The language of a new plan: the one of the request, or else the one that the owner reads or watches now.
fn read_language(store: &Store, id: &str, kind: &str, body: &Value) -> Result<Option<String>> {
    let now = || tracks::read(store, kind, id).and_then(|status| tracks::language(&status).map(String::from));
    Ok(languages::read(body)?.or_else(now))
}

fn pass_in(store: &Store, id: &str, kind: &str, language: Option<&str>) -> i64 {
    language.map_or(1, |language| current_pass(store, kind, id, language))
}

/// The amount of one pass of a title in the logs up to now. Volumes count the highest one.
pub fn progress_total(
    store: &Store,
    (id, kind): (&str, &str),
    language: Option<&str>,
    pass: i64,
    metric: &str,
    now: DateTime<Utc>,
) -> f64 {
    let logs = logs_of(store, id, kind)
        .filter(|log| log.date <= now && log.pass() == pass && language.is_none_or(|code| languages::of_log(log) == code));
    let value = |log: &Log| match metric {
        "chars" => log.chars,
        "pages" => log.pages,
        "volumes" => log.volume,
        "episodes" => log.episodes,
        _ => log.time,
    };
    let values = logs.map(|log| value(log).unwrap_or(0.0));
    let total = if metric == "volumes" { values.fold(0.0, f64::max) } else { values.sum() };
    total.max(0.0)
}

/// The minutes to read or watch the rest, from the speed of the user. `None` means too few logs.
fn estimate_minutes(store: &Store, plan: &Value, remaining: f64) -> Option<f64> {
    if remaining <= 0.0 {
        return Some(0.0);
    }
    let id = plan["mediaId"].as_str().unwrap_or_default();
    let kind = plan["mediaType"].as_str().unwrap_or_default();
    let language = language_of(store, plan).unwrap_or_else(|| languages::for_new_log(store, Some(id), store.known(id, kind)));
    let in_language = |log: &&Log| languages::of_log(log) == language;
    let has_time = |log: &&Log| positive(log.time).is_some();
    let minutes = match plan["metric"].as_str() {
        Some("minutes") => remaining,
        Some("episodes") => remaining * episode_duration(plan)?,
        Some("chars") => remaining / title_reading_speed(store, kind, &language)? * 60.0,
        Some("volumes") => {
            let mut by_volume: std::collections::BTreeMap<i64, f64> = Default::default();
            for log in logs_of(store, id, kind).filter(has_time) {
                if let Some(volume) = positive(log.volume) {
                    *by_volume.entry(volume as i64).or_default() += log.time.unwrap_or(0.0);
                }
            }
            remaining * median(by_volume.into_values().collect())?
        }
        _ => {
            let mut logs: Vec<&Log> = store
                .logs()
                .filter(|log| log.kind == kind && positive(log.pages).is_some())
                .filter(has_time)
                .filter(in_language)
                .collect();
            logs.sort_by_key(|log| std::cmp::Reverse(log.date));
            let speeds = logs.iter().take(PAGE_SAMPLES).map(|log| log.pages.unwrap_or(0.0) / log.time.unwrap_or(1.0) * 60.0);
            remaining / median(speeds.collect())? * 60.0
        }
    };
    Some(minutes.ceil())
}

fn date(plan: &Value, field: &str) -> Option<DateTime<Utc>> {
    plan[field].as_str().and_then(crate::log::parse_date)
}

fn progress(store: &Store, plan: &Value, now: DateTime<Utc>) -> Value {
    let field = |name: &str| plan[name].as_str().unwrap_or_default();
    let title = (field("mediaId"), field("mediaType"));
    let current = progress_total(store, title, language_of(store, plan).as_deref(), pass_of(Some(plan)), field("metric"), now);
    let target = plan["targetTotal"].as_f64().unwrap_or(1.0);
    let remaining = (target - current).max(0.0);
    let estimated = estimate_minutes(store, plan, remaining);

    let zone = time_zone(field("timezone"));
    let today = day_in(now, zone);
    let target_day = date(plan, "targetDate").map_or(today, |date| date.date_naive());
    let started = date(plan, "planStartedAt").or_else(|| date(plan, "createdAt")).unwrap_or(now);
    let start_day = day_in(started, zone);
    let inclusive_days = |from: NaiveDate, through: NaiveDate| ((through - from).num_days() + 1).max(0);

    let remaining_days = inclusive_days(today, target_day);
    let per_day = if remaining_days > 0 { (remaining / remaining_days as f64).ceil() } else { 0.0 };
    let plan_days = inclusive_days(start_day, target_day);
    let days_done = (today - start_day).num_days().clamp(0, plan_days);
    let planned = (target - plan["startingProgress"].as_f64().unwrap_or(0.0)).max(0.0);
    let expected = if plan_days > 0 { planned * days_done as f64 / plan_days as f64 } else { planned };
    let done = (current - plan["startingProgress"].as_f64().unwrap_or(0.0)).max(0.0);
    let behind = (expected - done).max(0.0).ceil();

    let status = if remaining == 0.0 {
        "completed"
    } else if remaining_days == 0 {
        "overdue"
    } else if behind > 0.0 {
        "behind"
    } else {
        "on_track"
    };
    json!({
        "remaining": number(remaining),
        "percentage": number((current / target * 100.0).min(100.0)),
        "remainingDays": remaining_days,
        "requiredPerDay": number(per_day),
        "behindBy": number(behind),
        "status": status,
        "estimatedMinutes": estimated.map(number),
    })
}

fn with_progress(store: &Store, plan: &Value, now: DateTime<Utc>) -> Value {
    let mut plan = plan.clone();
    plan["progress"] = progress(store, &plan, now);
    let title = plan["mediaType"].as_str().zip(plan["mediaId"].as_str());
    let language = title.and_then(|(kind, id)| languages::to_show(store, kind, id));
    let cover = title.map(|(kind, id)| covers::current(store, kind, id, &plan["mediaImage"]));
    let marks = title
        .and_then(|(kind, id)| store.known(id, kind))
        .map(|media| (media["isAdult"] == true, media["isAdultImage"] == true));
    plan["originalLanguage"] = json!(language);
    if let Some(cover) = cover.filter(Value::is_string) {
        plan["mediaImage"] = cover;
    }
    // The plan keeps a copy of the marks for a computer that does not know the title.
    if let Some((is_adult, is_adult_image)) = marks {
        plan["isAdult"] = json!(is_adult);
        plan["isAdultImage"] = json!(is_adult_image);
    }
    plan
}

pub fn list(store: &Store, now: DateTime<Utc>) -> Value {
    let mut plans: Vec<&Value> = store.documents(Kind::Forecast).collect();
    plans.sort_by(|a, b| b["createdAt"].as_str().cmp(&a["createdAt"].as_str()));
    let plans: Vec<Value> = plans.into_iter().map(|plan| with_progress(store, plan, now)).collect();
    // The owner has all tools, so the planner never asks for a tier.
    json!({ "forecasts": plans, "canManage": true })
}

/// The minutes that the rest needs, and the minutes until the target date.
pub fn preview(store: &Store, id: &str, kind: &str, target: &Target, body: &Value, now: DateTime<Utc>) -> Result<Value> {
    let zone = owner_time_zone(store);
    let target_date = read_target_date(&body["targetDate"], &zone, now)?;
    let language = read_language(store, id, kind, body)?;
    let pass = pass_in(store, id, kind, language.as_deref());
    let remaining = (target.total - progress_total(store, (id, kind), language.as_deref(), pass, &target.metric, now)).max(0.0);
    let plan = json!({
        "mediaId": id, "mediaType": kind, "language": language, "metric": target.metric, "episodeDuration": target.episode_duration,
    });
    let days = (target_date.date_naive() - day_in(now, time_zone(&zone))).num_days().max(0);
    Ok(json!({
        "remaining": number(remaining),
        "estimatedMinutes": estimate_minutes(store, &plan, remaining).map(number),
        "availableMinutes": days * 24 * 60,
    }))
}

/// The plans of a title, at most one for each language.
fn plans_of_title<'a>(store: &'a Store, id: &'a str, kind: &'a str) -> impl Iterator<Item = &'a Value> {
    store.documents(Kind::Forecast).filter(move |plan| plan["mediaId"] == id && plan["mediaType"] == kind)
}

pub fn create(store: &mut Store, id: &str, kind: &str, media: &Value, target: Target, body: &Value) -> Result<Value> {
    let now = Utc::now();
    let zone = owner_time_zone(store);
    let target_date = read_target_date(&body["targetDate"], &zone, now)?;
    let language = read_language(store, id, kind, body)?;
    let pass = pass_in(store, id, kind, language.as_deref());
    let existing = plans_of_title(store, id, kind).find(|plan| language_of(store, plan) == language);
    if existing.is_some_and(|plan| pass_of(Some(plan)) == pass) {
        return Err(ApiError::new("forecast.alreadyExists", 409, "A forecast already exists for this media"));
    }
    let starting = progress_total(store, (id, kind), language.as_deref(), pass, &target.metric, now);
    if starting >= target.total {
        return Err(ApiError::new("forecast.alreadyComplete", 400, "This media is already complete"));
    }
    let image = [&media["contentImage"], &media["coverImage"]].into_iter().find(|image| image.as_str().is_some_and(|url| !url.is_empty()));
    let plan_id = new_id();
    let plan = json!({
        "_id": plan_id,
        "user": owner_id(store),
        "mediaId": id,
        "mediaType": kind,
        "pass": pass,
        "language": language,
        "metric": target.metric,
        "targetTotal": number(target.total),
        "targetSource": target.source,
        "startingProgress": number(starting),
        "targetDate": date_text(&target_date),
        "timezone": zone,
        "planStartedAt": date_text(&now),
        "mediaTitle": crate::media::name(Some(media)).unwrap_or(id),
        "mediaImage": image,
        "isAdult": media["isAdult"] == true,
        "isAdultImage": media["isAdultImage"] == true,
        "episodeDuration": target.episode_duration.map(number),
        "createdAt": date_text(&now),
        "updatedAt": date_text(&now),
    });
    // The plan of an earlier pass makes room for the plan of the repeat.
    let old = existing.and_then(|plan| plan["_id"].as_str()).map(|id| Change::Delete(Kind::Forecast, id.into()));
    let new = Change::Put(Kind::Forecast, plan_id, plan.clone());
    store.apply(old.into_iter().chain([new]).collect())?;
    Ok(with_progress(store, &plan, now))
}

pub fn find(store: &Store, plan_id: &str) -> Result<Value> {
    store.document(Kind::Forecast, plan_id).cloned().ok_or_else(not_found)
}

/// Changes the target date, and also the target when the request has one. A new target starts
/// the plan again from the progress of now, and so does a repeat of the title. `media` is the title, read only for episodes.
pub fn update(store: &mut Store, plan_id: &str, body: &Value, media: Option<&Value>) -> Result<Value> {
    let now = Utc::now();
    let mut plan = find(store, plan_id)?;
    let zone = plan["timezone"].as_str().unwrap_or("UTC").to_string();
    plan["targetDate"] = json!(date_text(&read_target_date(&body["targetDate"], &zone, now)?));
    let mut is_new = false;
    if body.get("metric").is_some() || body.get("targetTotal").is_some() {
        let target = manual_target(body, media)?.ok_or_else(invalid_target)?;
        if plan["metric"] != target.metric.as_str() || plan["targetTotal"].as_f64() != Some(target.total) {
            plan["metric"] = json!(target.metric);
            plan["targetTotal"] = number(target.total);
            plan["targetSource"] = json!("manual");
            plan["episodeDuration"] = json!(target.episode_duration.map(number));
            is_new = true;
        }
    }
    let field = |name: &str| plan[name].as_str().unwrap_or_default().to_string();
    let (id, kind, metric) = (field("mediaId"), field("mediaType"), field("metric"));
    let language = language_of(store, &plan);
    let pass = pass_in(store, &id, &kind, language.as_deref());
    if is_new || pass != pass_of(Some(&plan)) {
        plan["pass"] = json!(pass);
        plan["startingProgress"] = number(progress_total(store, (&id, &kind), language.as_deref(), pass, &metric, now));
        plan["planStartedAt"] = json!(date_text(&now));
    }
    plan["updatedAt"] = json!(date_text(&now));
    store.apply(vec![Change::Put(Kind::Forecast, plan_id.into(), plan.clone())])?;
    Ok(with_progress(store, &plan, now))
}

/// Gives the plans of a title its new length. A target that the owner typed stays.
pub fn after_new_length(store: &Store, id: &str, kind: &str, media: &Value) -> Vec<Change> {
    plans_of_title(store, id, kind).filter_map(|plan| with_new_length(plan, kind, media)).collect()
}

fn with_new_length(plan: &Value, kind: &str, media: &Value) -> Option<Change> {
    let mut plan = Some(plan).filter(|plan| plan["targetSource"] == "media")?.clone();
    let target = target_of(kind, media, None).filter(|target| target.source == "media" && plan["metric"] == target.metric.as_str())?;
    if plan["targetTotal"].as_f64() == Some(target.total) {
        return None;
    }
    plan["targetTotal"] = number(target.total);
    plan["episodeDuration"] = json!(target.episode_duration.map(number));
    plan["updatedAt"] = json!(date_text(&Utc::now()));
    Some(Change::Put(Kind::Forecast, plan["_id"].as_str()?.into(), plan))
}

/// Moves the plan of a title when the user cancels a repeat.
pub fn move_to_pass(store: &Store, id: &str, kind: &str, language: Option<&str>, from: i64, to: i64) -> Option<Change> {
    let is_moved = |plan: &&Value| pass_of(Some(plan)) == from && language_of(store, plan).as_deref() == language;
    let mut plan = plans_of_title(store, id, kind).find(is_moved)?.clone();
    plan["pass"] = json!(to);
    Some(Change::Put(Kind::Forecast, plan["_id"].as_str()?.into(), plan))
}

pub fn delete(store: &mut Store, plan_id: &str) -> Result<()> {
    find(store, plan_id)?;
    store.apply(vec![Change::Delete(Kind::Forecast, plan_id.into())])
}
