use std::collections::{BTreeSet, HashMap};

use axum::extract::{Path, RawQuery, State};
use axum::http::{HeaderMap, StatusCode};
use axum::Json;
use chrono::{DateTime, Duration, NaiveDate, Utc};
use serde_json::{json, Value};

use super::params::Params;
use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::languages;
use crate::library::has_language;
use crate::log::{is_id, new_id, next_moment, parse_date, Log, ANKI, QUIZ, DIFFICULTY_PENDING, LOG_TYPES};
use crate::log_view::{self, present, LIST_MEDIA};
use crate::media::{self, pick, TITLES};
use crate::reading_titles::{self, Typed, READING};
use crate::status;
use crate::store::{Change, Kind, Store};
use crate::title_match::Wanted;
use crate::xp::{self, Amounts};
use crate::{activity, deleted_logs, log_check, nicknames, slow_down, stats, user, vn_routes};

fn amount(log: &Log, field: &str) -> Option<f64> {
    match field {
        "xp" => Some(log.xp as f64),
        "episodes" => log.episodes,
        "volume" => log.volume,
        "pages" => log.pages,
        "chars" => log.chars,
        "time" => log.time,
        "readingSpeed" => match (log.chars, log.time) {
            (Some(chars), Some(time)) if chars > 0.0 && time > 0.0 => Some(chars / time * 60.0),
            _ => None,
        },
        _ => Some(log.date.timestamp_millis() as f64),
    }
}

/// The limits for one amount. An exact value replaces the range.
fn range(params: &Params, field: &'static str) -> Result<Option<(&'static str, f64, f64)>> {
    if let Some(exact) = params.number(field) {
        return Ok(Some((field, exact, exact)));
    }
    let low = params.number(&format!("{field}Min"));
    let high = params.number(&format!("{field}Max"));
    if low.is_none() && high.is_none() {
        return Ok(None);
    }
    let (low, high) = (low.unwrap_or(f64::MIN), high.unwrap_or(f64::MAX));
    if low > high {
        let message = format!("{field}Min cannot be greater than {field}Max");
        return Err(ApiError::new("log.rangeMinAboveMax", 400, message).params(json!({ "field": field })));
    }
    Ok(Some((field, low, high)))
}

fn search(store: &Store, params: &Params) -> Result<Vec<Value>> {
    let types: Vec<&str> = params.all("type").collect();
    // A plain day is a day of the user, and the end day counts in full.
    let rule = user::day_rule(store);
    let day = |name| params.one(name).and_then(|value| value.parse::<NaiveDate>().ok());
    let date = |name| params.one(name).and_then(parse_date);
    let start = day("start").map(|day| rule.start_of(day)).or_else(|| date("start"));
    let end = match day("end") {
        Some(day) => day.succ_opt().map(|next| rule.start_of(next) - Duration::milliseconds(1)),
        None => date("end"),
    };
    let wanted = |name| params.one(name).filter(|text| !text.trim().is_empty()).map(Wanted::new);
    let (text, title) = (wanted("search"), wanted("mediaTitle"));
    let media_id = params.one("mediaId");
    let tags: Vec<&str> = params.all("tags").flat_map(|list| list.split(',')).map(str::trim).filter(|id| is_id(id)).collect();
    let all_tags = params.one("tagsMode").is_some_and(|mode| mode.eq_ignore_ascii_case("all"));
    let mut ranges = Vec::new();
    for field in ["volume", "episodes", "pages", "chars", "time"] {
        ranges.extend(range(params, field)?);
    }
    let sort = params.one("sortBy").unwrap_or("date");

    let title_matches = |log: &Log, wanted: &Wanted| {
        let has = |text: &str| wanted.is_in(text);
        log.media_title.as_deref().is_some_and(has)
            || log_view::media(store, log).is_some_and(|media| nicknames::all_names(store, media).any(has))
    };
    let mut logs: Vec<&Log> = store
        .logs()
        .filter(|log| types.is_empty() || types.contains(&log.kind.as_str()))
        // A log without a known date is in no period.
        .filter(|log| (start.is_none() && end.is_none()) || !log.unknown_date)
        .filter(|log| start.is_none_or(|start| log.date >= start) && end.is_none_or(|end| log.date <= end))
        .filter(|log| text.as_ref().is_none_or(|text| text.is_in(&log.description) || title_matches(log, text)))
        .filter(|log| title.as_ref().is_none_or(|title| title_matches(log, title)))
        .filter(|log| media_id.is_none_or(|id| log.media_id.as_deref() == Some(id)))
        .filter(|log| {
            let has = |id: &&str| log.tags.iter().any(|tag| tag == id);
            tags.is_empty() || if all_tags { tags.iter().all(has) } else { tags.iter().any(has) }
        })
        .filter(|log| {
            ranges.iter().all(|(field, low, high)| amount(log, field).is_some_and(|value| value >= *low && value <= *high))
        })
        .filter(|log| sort != "readingSpeed" || amount(log, sort).is_some())
        .collect();

    let ascending = params.one("sortDirection") == Some("asc");
    logs.sort_by(|a, b| {
        let order = match (amount(a, sort), amount(b, sort)) {
            (Some(a), Some(b)) => a.total_cmp(&b),
            (a, b) => a.is_some().cmp(&b.is_some()),
        };
        let order = if ascending { order } else { order.reverse() };
        order.then_with(|| b.date.cmp(&a.date)).then_with(|| b.id.cmp(&a.id))
    });

    // The videos of one playlist count as one entry of a page.
    let mut groups: Vec<Vec<&Log>> = Vec::new();
    let mut batches: HashMap<&str, usize> = HashMap::new();
    for log in logs {
        match log.playlist_batch_id.as_deref().filter(|id| !id.is_empty()) {
            Some(batch) => match batches.get(batch) {
                Some(&index) => groups[index].push(log),
                None => {
                    batches.insert(batch, groups.len());
                    groups.push(vec![log]);
                }
            },
            None => groups.push(vec![log]),
        }
    }
    let limit = params.count("limit", 10);
    let skip = params.count("page", 1).saturating_sub(1) * limit;
    let limit = if limit == 0 { usize::MAX } else { limit };
    groups
        .into_iter()
        .skip(skip)
        .take(limit)
        .flatten()
        .map(|log| {
            let mut body = present(store, log, Some(&LIST_MEDIA))?;
            body["social"] = activity::summary(log);
            Ok(body)
        })
        .collect()
}

pub async fn list(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(json!(search(&*app.owner_in(&name, &params)?, &params)?)))
}

/// The newest log of each unfinished title, for each language of it.
pub async fn recent(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let store = app.owner(&name)?;
    let limit = Params::new(query).count("limit", 4);
    let hidden = user::owner(&store)["settings"]["hiddenRecentMedia"].as_array().cloned().unwrap_or_default();
    let passes = status::Passes::read(&store);
    let mut newest: HashMap<(&str, &str), &Log> = HashMap::new();
    let mut episodes: HashMap<(&str, &str, &str), f64> = HashMap::new();
    for log in store.logs() {
        let Some(id) = log.media_id.as_deref().filter(|id| !id.is_empty()) else { continue };
        if matches!(log.kind.as_str(), "anime" | "tv show") && passes.has_current(log) {
            *episodes.entry((&log.kind, id, languages::of_log(log))).or_default() += log.episodes.unwrap_or(0.0);
        }
        let best = newest.entry((id, languages::of_log(log))).or_insert(log);
        if log.place_in_time() > best.place_in_time() {
            *best = log;
        }
    }
    let mut logs: Vec<&Log> = newest
        .into_values()
        .filter(|log| !hidden.iter().any(|id| id.as_str() == log.media_id.as_deref()))
        .filter(|log| !passes.is_completed(log))
        .collect();
    logs.sort_by(|a, b| b.place_in_time().cmp(&a.place_in_time()));
    let logs = logs.into_iter().take(limit).map(|log| {
        let mut body = present(&store, log, None)?;
        body["isAdult"] = json!(body["media"]["isAdult"].as_bool().unwrap_or(false));
        // A log of an earlier pass finished the title, so the client offers no repeat of it.
        let title = (log.kind.as_str(), log.media_id.as_deref().unwrap_or_default(), languages::of_log(log));
        if let Some(done) = episodes.get(&title).filter(|_| passes.has_current(log)) {
            body["episodesDone"] = json!(done);
        }
        Ok(body)
    });
    Ok(Json(Value::Array(logs.collect::<Result<_>>()?)))
}

/// The logs that look like typing errors, and the ones that miss an amount.
pub async fn check(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let limit = params.count("limit", 20);
    Ok(Json(log_check::report(&app.store(), params.one("oddAfter"), params.one("gapsAfter"), limit)?))
}

/// The logs that have only a name.
pub async fn untitled(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(log_check::untitled(&app.store(), params.one("after"), params.count("limit", 20))?))
}

pub async fn log_screen(State(app): State<App>, RawQuery(query): RawQuery) -> Json<Value> {
    let store = app.store();
    Json(stats::log_screen(&store, user::day_rule(&store), Params::new(query).one("type"), Utc::now()))
}

fn find<'a>(store: &'a Store, id: &str) -> Result<&'a Log> {
    store.log(id).ok_or_else(|| ApiError::new("log.notFound", 404, "Log not found"))
}

pub async fn read(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let store = app.store();
    let mut body = present(&store, find(&store, &id)?, Some(&["contentId", "title", "contentImage", "type", "isAdult"]))?;
    body["isAdult"] = json!(body["media"]["isAdult"].as_bool().unwrap_or(false));
    Ok(Json(body))
}

fn text(body: &Value, field: &str) -> Option<String> {
    body[field].as_str().map(str::trim).filter(|text| !text.is_empty()).map(String::from)
}

/// Reads an amount. `None` means that the request does not change it.
fn read_amount(body: &Value, field: &str) -> Result<Option<Option<f64>>> {
    match body.get(field) {
        None => Ok(None),
        Some(Value::Null) => Ok(Some(None)),
        Some(Value::String(text)) if text.trim().is_empty() => Ok(Some(None)),
        Some(value) => {
            let number = value.as_f64().or_else(|| value.as_str()?.trim().parse().ok());
            number.map(|number| Some(Some(number))).ok_or_else(|| ApiError::invalid(format!("Validation Error: {field}")))
        }
    }
}

fn read_tags(store: &Store, body: &Value) -> Result<Option<Vec<String>>> {
    let Some(tags) = body.get("tags").filter(|tags| !tags.is_null()) else { return Ok(None) };
    let tags = tags.as_array().ok_or_else(|| ApiError::invalid("Invalid tags"))?;
    let ids = tags.iter().map(|tag| tag.as_str().or_else(|| tag["_id"].as_str()));
    let ids: Option<Vec<String>> = ids.map(|id| id.filter(|id| is_id(id)).map(String::from)).collect();
    let mut ids = ids.ok_or_else(|| ApiError::invalid("Invalid tags"))?;
    // A tag that no longer exists must not block the save.
    ids.retain(|id| store.document(Kind::Tag, id).is_some());
    Ok(Some(ids))
}

fn read_moment(body: &Value, field: &str) -> Result<Option<DateTime<Utc>>> {
    let invalid = || ApiError::invalid(format!("Validation Error: {field}"));
    match &body[field] {
        Value::Null => Ok(None),
        value => value.as_str().and_then(parse_date).map(Some).ok_or_else(invalid),
    }
}

fn read_date(body: &Value) -> Result<Option<DateTime<Utc>>> {
    read_moment(body, "date")
}

/// Sets what the request knows about the real time of the log. An unknown date has no time.
fn set_moments(log: &mut Log, body: &Value) -> Result<()> {
    if let Some(day_only) = body["dayOnly"].as_bool() {
        log.set_day_only(day_only);
    }
    if body.get("startedAt").is_some() || body.get("endedAt").is_some() {
        log.set_moments(read_moment(body, "startedAt")?, read_moment(body, "endedAt")?);
    }
    if log.unknown_date {
        log.set_moments(None, None);
        log.day_only = false;
    }
    Ok(())
}

fn set_amounts(log: &mut Log, body: &Value) -> Result<()> {
    for (field, target) in [
        ("episodes", &mut log.episodes),
        ("volume", &mut log.volume),
        ("pages", &mut log.pages),
        ("time", &mut log.time),
        ("chars", &mut log.chars),
    ] {
        if let Some(value) = read_amount(body, field)? {
            *target = value;
        }
    }
    Ok(())
}

/// The title of a new log, from the data that the form sends.
fn new_media(kind: &str, id: &str, data: &Value) -> Option<Value> {
    if !data.is_object() || matches!(kind, "audio" | ANKI | QUIZ | "other") {
        return None;
    }
    let mut media = pick(
        data,
        &[
            "contentImage", "coverImage", "episodes", "episodeDuration", "synonyms", "chapters", "volumes",
            "pageCount", "authors", "publishedDate", "isAdult", "description", "jitenDifficulty", "characters",
            "runtime",
        ],
    );
    media["_id"] = json!(new_id());
    media["contentId"] = json!(id);
    media["type"] = json!(kind);
    media["title"] = pick(data, &TITLES);
    Some(media)
}

/// What the sources say about the title of a log. Ask them before you lock the store.
#[derive(Default)]
pub(super) struct Answers {
    found: Option<Value>,
    difficulty: Option<f64>,
    /// Jiten did not answer.
    is_pending: bool,
}

impl Answers {
    /// The source has more details than the form sends in `data`.
    pub async fn ask(app: &App, kind: &str, id: &str, data: &Value) -> Self {
        let found = app.title_for_log(kind, id).await;
        let difficulty = app.difficulty_for_log(kind, id, data).await;
        Self { found, is_pending: difficulty.is_err(), difficulty: difficulty.unwrap_or(None) }
    }
}

/// The title that a log gets. The store can miss it until the log is saved.
#[derive(Default)]
pub(super) struct LogTitle {
    pub media: Option<Value>,
    /// Saves the title when the store does not have it, or not its difficulty.
    change: Option<Change>,
    is_pending: bool,
}

impl LogTitle {
    pub fn new(store: &Store, kind: &str, id: &str, answers: Answers, data: &Value) -> Self {
        let known = store.title(id, kind).cloned();
        let mut media = known.clone().or(answers.found).or_else(|| new_media(kind, id, data));
        if let Some(media) = media.as_mut().filter(|media| media["jitenDifficulty"].is_null()) {
            if answers.difficulty.is_some() {
                media["jitenDifficulty"] = json!(answers.difficulty);
            }
        }
        let change = media.clone().filter(|_| media != known).map(Change::PutMedia);
        Self { media, change, is_pending: answers.is_pending }
    }

    /// The difficulty on the scale of the XP formula.
    fn difficulty(&self) -> Option<f64> {
        xp::normalize_jiten(self.media.as_ref().and_then(|media| media["jitenDifficulty"].as_f64()))
    }

    /// Copies to the log what depends on its title.
    fn mark(&self, log: &mut Log) {
        log.is_adult = self.media.as_ref().is_some_and(|media| media["isAdult"] == true);
        log.extra.shift_remove(DIFFICULTY_PENDING);
        if self.is_pending && self.difficulty().is_none() {
            log.extra.insert(DIFFICULTY_PENDING.into(), json!(true));
        }
    }
}

pub async fn preview(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let kind = body["type"].as_str().ok_or_else(|| ApiError::new("log.typeNotFound", 400, "Log type not found"))?;
    let value = |field| read_amount(&body, field).map(Option::flatten);
    let amounts = Amounts {
        kind, time: value("time")?, chars: value("chars")?, pages: value("pages")?, episodes: value("episodes")?,
    };
    let difficulty = match body["mediaId"].as_str() {
        Some(id) => xp::normalize_jiten(app.difficulty_for_log(kind, id, &body["mediaData"]).await.unwrap_or(None)),
        None => None,
    };
    let store = app.store();
    let language = match languages::read(&body)? {
        Some(code) => code,
        None => {
            let id = body["mediaId"].as_str();
            languages::for_new_log(&store, id, id.and_then(|id| store.known(id, kind)))
        }
    };
    let (xp, breakdown) = xp::for_new_log(&store, &amounts, &language, difficulty);
    Ok(Json(json!({ "xp": xp, "xpBreakdown": breakdown })))
}

fn celebration(store: &Store, log: &Log, level_before: i64, stem_xp: i64) -> Value {
    let stats = stats::user_stats(store, user::day_rule(store), Utc::now(), stem_xp);
    let level = stats["userLevel"].as_i64().unwrap_or(0);
    let mut result = json!({
        "xpGained": log.xp,
        "streak": stats["currentStreak"],
        "xp": {
            "current": stats["userXp"], "toCurrentLevel": stats["userXpToCurrentLevel"],
            "toNextLevel": stats["userXpToNextLevel"], "level": level,
        },
    });
    if level > level_before {
        result["levelUp"] = json!({ "from": level_before, "to": level });
    }
    result
}

fn with_author(mut title: Value, body: &Value) -> Value {
    if let Some(author) = body["mediaAuthor"].as_str() {
        reading_titles::set_author(&mut title, author);
    }
    title
}

/// Saves another author for a title of free reading that the owner logs again.
fn new_author(store: &Store, log: &Log, body: &Value) -> Option<Change> {
    let id = log.media_id.as_deref().filter(|_| log.kind == READING)?;
    let saved = store.document(Kind::OwnTitle, id)?;
    let title = with_author(saved.clone(), body);
    (title["authors"] != saved["authors"]).then(|| Change::Put(Kind::OwnTitle, id.into(), title))
}

/// The name that a request has for a log without a title.
fn typed_text(body: &Value) -> Option<String> {
    text(body, "mediaTitle").or_else(|| text(body, "description"))
}

pub async fn create(State(app): State<App>, headers: HeaderMap, Body(body): Body) -> Result<Json<Value>> {
    let key = headers.get("idempotency-key").map(|key| key.to_str().unwrap_or_default().to_string());
    if key.as_deref().is_some_and(|key| {
        key.is_empty() || key.len() > 128 || !key.bytes().all(|c| c.is_ascii_alphanumeric() || b"._:-".contains(&c))
    }) {
        return Err(ApiError::invalid("Invalid idempotency key"));
    }
    let Some(kind) = text(&body, "type") else {
        return Err(ApiError::new("log.typeRequired", 400, "Log type is required"));
    };
    let saved = |store: &Store| key.as_deref().and_then(|key| store.log_of_operation(key)).map(serde_json::to_value);
    if let Some(saved) = saved(&app.store()) {
        return Ok(Json(saved?));
    }
    let answers = match text(&body, "mediaId") {
        Some(id) => Answers::ask(&app, &kind, &id, &body["mediaData"]).await,
        None => Answers::default(),
    };
    let typed = match kind == READING && text(&body, "mediaId").is_none() {
        true => Typed::new(typed_text(&body).as_deref().unwrap_or_default(), body["mediaLink"].as_str()),
        false => None,
    };
    let page = match typed.as_ref().and_then(Typed::link) {
        Some(link) => app.read_link(link).await,
        None => None,
    };
    let mut store = app.store();
    // The same request can arrive twice while the source answers.
    if let Some(saved) = saved(&store) {
        return Ok(Json(saved?));
    }

    let now = next_moment();
    let unknown_date = body["unknownDate"].as_bool().unwrap_or(false);
    let date = if unknown_date { None } else { read_date(&body)? };
    let mut log = Log {
        id: new_id(),
        user: user::owner_id(&store),
        media_id: text(&body, "mediaId"),
        media_title: text(&body, "mediaTitle"),
        client_operation_id: key,
        description: text(&body, "description").unwrap_or_default(),
        playlist_batch_id: text(&body, "playlistBatchId"),
        playlist_batch_title: text(&body, "playlistBatchTitle"),
        unknown_date,
        date: date.unwrap_or(now),
        language: None,
        tags: read_tags(&store, &body)?.unwrap_or_default(),
        checked: log_check::read_marks(&body)?.unwrap_or_default(),
        created_at: now,
        updated_at: now,
        kind,
        pace: slow_down::read_pace(&body["pace"]),
        lookups: body["lookups"].as_u64(),
        ..Log::default()
    };
    set_amounts(&mut log, &body)?;
    set_moments(&mut log, &body)?;
    log.validate()?;
    let known = typed.as_ref().and_then(|typed| typed.find(&store)).cloned();
    if let Some(id) = known.as_ref().and_then(|title| title["contentId"].as_str()) {
        reading_titles::attach(&mut log, id);
    }
    log.vn_route = vn_routes::read_for_log(&store, &body["vnRoute"], &log)?;

    let title = log.media_id.as_deref().map(|id| LogTitle::new(&store, &log.kind, id, answers, &body["mediaData"]));
    let mut title = title.unwrap_or_default();
    // A client that knows no languages, such as an older app, sends none.
    let language = match languages::read(&body)? {
        Some(code) => code,
        None => languages::for_new_log(&store, log.media_id.as_deref(), title.media.as_ref()),
    };
    let mut of_page = Vec::new();
    if let Some(typed) = typed {
        let own = known.unwrap_or_else(|| {
            let new = with_author(typed.title(&language), &body);
            title.change = Some(Change::PutMedia(new.clone()));
            title.media = Some(new.clone());
            new
        });
        reading_titles::attach(&mut log, own["contentId"].as_str().unwrap_or_default());
        if let Some((page, picture)) = page {
            of_page = reading_titles::after_reading(&store, &with_author(own, &body), &page.name, picture.as_deref());
        }
    }
    log.language = languages::stored(language);
    log.set_pass(current_pass(&store, &log));
    title.mark(&mut log);
    let (xp, breakdown) = xp::for_new_log(&store, &Amounts::from(&log), languages::of_log(&log), title.difficulty());
    log.xp = xp;
    log.xp_breakdown = Some(breakdown);

    let stem_xp = app.stem_xp();
    let level_before = stats::user_stats(&store, user::day_rule(&store), now, stem_xp)["userLevel"].as_i64().unwrap_or(1);
    let was_finished = status::is_completed(&store, &log);
    let mut changes = vec![Change::PutLog(Box::new(log.clone()))];
    changes.extend(status::after_new_logs(&store, std::slice::from_ref(&log), title.media.as_ref()));
    changes.extend(show_again(&store, &log));
    changes.extend(title.change);
    // These come after the new title, because they change it.
    changes.extend(new_author(&store, &log, &body));
    changes.extend(of_page);
    store.apply(changes)?;

    let mut result = serde_json::to_value(&log)?;
    result["newAchievements"] = json!([]);
    result["celebration"] = celebration(&store, &log, level_before, stem_xp);
    result["justFinished"] = json!(!was_finished && status::is_completed(&store, &log));
    Ok(Json(result))
}

fn current_pass(store: &Store, log: &Log) -> i64 {
    log.media_id.as_deref().map_or(1, |id| status::current_pass(store, &log.kind, id, languages::of_log(log)))
}

/// A new log puts a hidden title back in the recent titles.
fn show_again(store: &Store, log: &Log) -> Option<Change> {
    let id = log.media_id.as_deref()?;
    let hidden = user::owner(store)["settings"]["hiddenRecentMedia"].as_array()?;
    hidden.iter().any(|item| item == id).then(|| {
        user::change(store, |user| {
            if let Some(list) = user["settings"]["hiddenRecentMedia"].as_array_mut() {
                list.retain(|item| item != id);
            }
        })
    })
}

/// Removes the titles that have no log after the change, because the database keeps only logged
/// titles. The store moves saved titles to the cache.
pub(super) fn unlogged_media(store: &Store, before: &[Log], after: &[Log]) -> Vec<Change> {
    let changed: BTreeSet<&str> = before.iter().map(|log| log.id.as_str()).collect();
    let ids: BTreeSet<&str> = before.iter().filter_map(|log| log.media_id.as_deref()).collect();
    let in_use = |id: &str| {
        let has = |log: &Log| log.media_id.as_deref() == Some(id);
        after.iter().any(has) || store.logs().any(|log| has(log) && !changed.contains(log.id.as_str()))
    };
    ids.into_iter().filter(|id| !in_use(id)).map(|id| Change::DeleteMedia(id.to_string())).collect()
}

/// The pass of an edited log. Another title or another language has passes of its own, and the log joins the
/// one of its date.
fn pass_after_edit(store: &Store, old: &Log, new: &Log) -> i64 {
    let Some(id) = new.media_id.as_deref() else { return 1 };
    let (kind, language) = (new.kind.as_str(), languages::of_log(new));
    if (&old.kind, &old.media_id) == (&new.kind, &new.media_id) {
        // A language that the title does not have yet takes the pass with the log.
        let is_new = || status::track(store, kind, id, language).is_none();
        if languages::of_log(old) == language || is_new() {
            return old.pass();
        }
    }
    status::pass_on(status::track(store, kind, id, language).as_ref(), new.date)
}

/// Saves edited logs with new XP, statuses, and titles. With a `title`, all logs move to it from another one.
pub(super) fn save_edits(
    app: &App,
    store: &mut Store,
    before: Vec<Log>,
    mut after: Vec<Log>,
    title: Option<LogTitle>,
) -> Result<Vec<Log>> {
    let now = Utc::now();
    for (old, new) in before.iter().zip(after.iter_mut()) {
        new.validate()?;
        // A log that changes its VN or its type loses its route.
        if new.vn_route.as_deref().is_some_and(|route| !vn_routes::belongs(store, route, new)) {
            new.vn_route = None;
        }
        new.set_pass(pass_after_edit(store, old, new));
        let (xp, breakdown) = match &title {
            Some(title) => {
                title.mark(new);
                xp::for_moved_log(store, old, new, title.difficulty())
            }
            None => xp::for_edited_log(store, old, new),
        };
        new.xp = xp;
        new.xp_breakdown = Some(breakdown);
        new.updated_at = now;
    }
    let mut changes: Vec<Change> = after.iter().map(|log| Change::PutLog(Box::new(log.clone()))).collect();
    match title {
        Some(title) => {
            changes.extend(status::after_leaving(store, &before));
            changes.extend(status::after_new_logs(store, &after, title.media.as_ref()));
            changes.extend(after.first().and_then(|log| show_again(store, log)));
            changes.extend(title.change);
        }
        None => changes.extend(status::after_change(store, &before, &after)),
    }
    changes.extend(unlogged_media(store, &before, &after));
    app.back_up_before(store, after.len())?;
    store.apply(changes)?;
    reading_titles::add_missing(store)?;
    Ok(after.into_iter().map(|log| store.log(&log.id).cloned().unwrap_or(log)).collect())
}

/// Asks the sources when a request gives a saved log another title.
async fn ask_for_update(app: &App, id: &str, body: &Value) -> Result<Option<Answers>> {
    let Some(media_id) = text(body, "mediaId") else { return Ok(None) };
    let (kind, is_new) = {
        let store = app.store();
        let log = find(&store, id)?;
        let kind = text(body, "type").unwrap_or_else(|| log.kind.clone());
        let is_new = kind != log.kind || log.media_id.as_ref() != Some(&media_id);
        (kind, is_new)
    };
    Ok(if is_new { Some(Answers::ask(app, &kind, &media_id, &body["mediaData"]).await) } else { None })
}

pub async fn update(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let answers = ask_for_update(&app, &id, &body).await?;
    let mut store = app.store();
    let before = find(&store, &id)?.clone();
    let mut log = before.clone();
    let marks = log_check::read_marks(&body)?;
    // A mark alone changes no amount, so the XP and the status of the title stay.
    if marks.is_some() && body.as_object().is_some_and(|fields| fields.len() == 1) {
        log.checked = marks.unwrap_or_default();
        log.updated_at = Utc::now();
        store.apply(vec![Change::PutLog(Box::new(log.clone()))])?;
        return Ok(Json(serde_json::to_value(&log)?));
    }
    if let Some(description) = body["description"].as_str() {
        log.description = description.trim().into();
    }
    if body["mediaTitle"].is_string() {
        log.media_title = text(&body, "mediaTitle");
    }
    if body.get("mediaId").is_some() {
        log.media_id = text(&body, "mediaId");
    }
    if let Some(kind) = text(&body, "type") {
        log.kind = kind;
    }
    if let Some(date) = read_date(&body)? {
        log.move_to(date);
        log.unknown_date = false;
    }
    if let Some(unknown) = body["unknownDate"].as_bool() {
        log.unknown_date = unknown;
    }
    set_moments(&mut log, &body)?;
    if let Some(tags) = read_tags(&store, &body)? {
        log.tags = tags;
    }
    if body.get("language").is_some() {
        let language = languages::read(&body)?.unwrap_or_else(|| languages::of_user(&store).swap_remove(0));
        log.language = languages::stored(language);
    }
    set_amounts(&mut log, &body)?;
    if body.get("vnRoute").is_some() {
        log.vn_route = vn_routes::read_for_log(&store, &body["vnRoute"], &log)?;
    }
    log_check::forget_marks(&before, &mut log);
    if let Some(marks) = marks {
        log.checked = marks;
    }
    let is_moved = (&before.kind, &before.media_id) != (&log.kind, &log.media_id);
    let title = answers.filter(|_| is_moved).zip(log.media_id.as_deref());
    let title = title.map(|(answers, id)| LogTitle::new(&store, &log.kind, id, answers, &body["mediaData"]));
    let saved = save_edits(&app, &mut store, vec![before], vec![log], title)?;
    Ok(Json(serde_json::to_value(&saved[0])?))
}

pub(super) fn read_ids(body: &Value) -> Result<BTreeSet<String>> {
    let ids = body["ids"].as_array().filter(|ids| !ids.is_empty());
    let ids = ids.and_then(|ids| ids.iter().map(|id| id.as_str().filter(|id| is_id(id)).map(String::from)).collect());
    ids.ok_or_else(|| ApiError::new("log.idsRequired", 400, "ids must be a non-empty array of log IDs"))
}

type Edit = Box<dyn Fn(&mut Log)>;

/// Changes many logs. It checks all of them before it saves the first one.
pub async fn update_many(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let ids = read_ids(&body)?;
    let updates = &body["updates"];
    let fields = updates.as_object().filter(|fields| !fields.is_empty());
    let fields = fields.ok_or_else(|| ApiError::invalid("updates must be an object"))?;
    let mut store = app.store();
    let mut patch: Vec<Edit> = Vec::new();
    for (field, value) in fields {
        let invalid = || ApiError::invalid(format!("Invalid {field}"));
        let limit = match field.as_str() {
            "description" => {
                let text = text(updates, "description").ok_or_else(invalid)?;
                patch.push(Box::new(move |log| log.description = text.clone()));
                continue;
            }
            "type" => {
                let kind = value.as_str().filter(|kind| *kind != "other" && LOG_TYPES.contains(kind)).ok_or_else(invalid)?;
                let kind = kind.to_string();
                patch.push(Box::new(move |log| log.kind = kind.clone()));
                continue;
            }
            "date" => {
                let date = read_date(updates)?.ok_or_else(invalid)?;
                patch.push(Box::new(move |log| {
                    log.move_to(date);
                    log.unknown_date = false;
                }));
                continue;
            }
            "dayOnly" => {
                let day_only = value.as_bool().ok_or_else(invalid)?;
                patch.push(Box::new(move |log| log.set_day_only(day_only)));
                continue;
            }
            "tags" => {
                let tags = read_tags(&store, updates)?.ok_or_else(invalid)?;
                patch.push(Box::new(move |log| log.tags = tags.clone()));
                continue;
            }
            "language" => {
                let language = languages::stored(languages::read(updates)?.ok_or_else(invalid)?);
                patch.push(Box::new(move |log| log.language = language.clone()));
                continue;
            }
            "time" => 1440,
            "episodes" => 1000,
            "volume" | "pages" => 10_000,
            "chars" => 1_000_000,
            _ => return Err(ApiError::invalid("Invalid bulk edit fields")),
        };
        let lowest = i64::from(field == "volume");
        let number = value.as_i64().filter(|number| (lowest..=limit).contains(number)).ok_or_else(invalid)?;
        let number = Some(number as f64);
        let field = field.clone();
        patch.push(Box::new(move |log| match field.as_str() {
            "time" => log.time = number,
            "episodes" => log.episodes = number,
            "volume" => log.volume = number,
            "pages" => log.pages = number,
            _ => log.chars = number,
        }));
    }
    let before: Vec<Log> = ids.iter().filter_map(|id| store.log(id).cloned()).collect();
    if before.len() != ids.len() {
        return Err(ApiError::new("log.noneFoundOrForbidden", 404, "Some logs were not found"));
    }
    let mut after = before.clone();
    for (old, log) in before.iter().zip(&mut after) {
        patch.iter().for_each(|change| change(log));
        log_check::forget_marks(old, log);
    }
    let saved = save_edits(&app, &mut store, before, after, None)?;
    Ok(Json(json!({ "updatedCount": saved.len() })))
}

/// Deletes logs with their pin.
pub(crate) fn remove_changes(store: &Store, logs: &[Log]) -> Vec<Change> {
    let mut changes: Vec<Change> = logs.iter().map(|log| Change::DeleteLog(log.id.clone())).collect();
    changes.extend(activity::forget(store, &logs.iter().map(|log| log.id.as_str()).collect::<Vec<_>>()));
    changes
}

/// Deletes logs with everything that belongs to them. The owner can bring them back for 30 days. `more` are changes of the same save.
pub(super) fn remove(app: &App, store: &mut Store, logs: Vec<Log>, more: Vec<Change>) -> Result<()> {
    let mut changes = remove_changes(store, &logs);
    changes.extend(status::after_change(store, &logs, &[]));
    changes.extend(unlogged_media(store, &logs, &[]));
    changes.extend(more);
    changes.extend(deleted_logs::keep(store, &logs, Utc::now())?);
    app.back_up_before(store, logs.len())?;
    store.apply(changes)
}

pub async fn delete(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    let mut store = app.store();
    let missing = || ApiError::new("log.notFoundOrForbidden", 404, "Log not found or not authorized");
    let log = store.log(&id).cloned().ok_or_else(missing)?;
    remove(&app, &mut store, vec![log], Vec::new())?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete_many(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let ids = read_ids(&body)?;
    let mut store = app.store();
    let logs: Vec<Log> = ids.iter().filter_map(|id| store.log(id).cloned()).collect();
    if logs.is_empty() {
        return Err(ApiError::new("log.noneFoundOrForbidden", 404, "No logs found or not authorized"));
    }
    let count = logs.len();
    remove(&app, &mut store, logs, Vec::new())?;
    Ok(Json(json!({ "deletedCount": count })))
}

pub async fn deleted(State(app): State<App>) -> Result<Json<Value>> {
    Ok(Json(deleted_logs::list(&app.store(), Utc::now())?))
}

pub async fn restore(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let ids = read_ids(&body)?;
    let mut store = app.store();
    let (changes, count) = deleted_logs::restore(&store, &ids, Utc::now())?;
    app.back_up_before(&store, count)?;
    store.apply(changes)?;
    reading_titles::add_missing(&mut store)?;
    Ok(Json(json!({ "restoredCount": count })))
}

fn read_title(params: &Params) -> Result<(&str, &str)> {
    let title = params.one("type").zip(params.one("mediaId"));
    title.ok_or_else(|| ApiError::new("immersionList.mediaIdAndTypeRequired", 400, "MediaId and type are required"))
}

pub async fn title_stats(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let (kind, id) = read_title(&params)?;
    let store = app.store();
    Ok(Json(stats::of_title(&store, user::day_rule(&store), kind, id, Utc::now())))
}

/// The language that a new log of a title starts with. The log forms show it before the save.
pub async fn language(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let (kind, id) = read_title(&params)?;
    let is_logged = app.store().logs().any(|log| log.media_id.as_deref() == Some(id));
    let title = if is_logged || !has_language(kind, id) { None } else { app.title_for_log(kind, id).await };
    let language = languages::for_new_log(&app.store(), Some(id), title.as_ref());
    Ok(Json(json!({ "language": language })))
}

/// The newest logs of one title.
pub async fn of_title(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let (kind, id) = read_title(&params)?;
    let store = app.store();
    let mut logs: Vec<&Log> = store.logs().filter(|log| log.kind == kind && log.media_id.as_deref() == Some(id)).collect();
    logs.sort_by(|a, b| b.date.cmp(&a.date).then_with(|| b.id.cmp(&a.id)));
    let author = media::author(&store);
    let logs = logs.into_iter().take(params.count("limit", 50).clamp(1, 100)).map(|log| {
        let mut body = present(&store, log, Some(&LIST_MEDIA))?;
        body["user"] = author.clone();
        Ok(body)
    });
    Ok(Json(Value::Array(logs.collect::<Result<_>>()?)))
}
