use axum::extract::{Path, RawQuery, State};
use axum::Json;
use chrono::{NaiveDate, Utc};
use serde_json::{json, Value};

use super::params::Params;
use super::{media, App};
use crate::day::DayRule;
use crate::error::{ApiError, Result};
use crate::log::is_id;
use crate::statistics::{self, Query, Range, Titles, TYPES};
use crate::store::Store;
use crate::{genres, immersion_list, insights, makers, releases, story, user, wrapped, years};

const MAX_TOP_MEDIA: usize = 5;

fn date(params: &Params, name: &str) -> Result<Option<NaiveDate>> {
    let date = params.one(name).map(str::parse).transpose();
    date.map_err(|_| ApiError::invalid(format!("Invalid {name} date")))
}

/// The day rule of the viewer. The settings of the owner fill the missing parts.
fn rule(params: &Params, saved: DayRule) -> Result<DayRule> {
    let mut rule = saved;
    if let Some(zone) = params.one("timezone") {
        rule.tz = zone.parse().map_err(|_| ApiError::new("user.invalidTimezone", 400, "Invalid timezone"))?;
    }
    if let Some(hour) = params.one("dayStartHour").and_then(|hour| hour.parse().ok()) {
        rule = DayRule::new(rule.tz.name(), hour);
    }
    Ok(rule)
}

fn tags(params: &Params, name: &str) -> Vec<String> {
    params.all(name).flat_map(|list| list.split(',')).filter(|id| is_id(id)).map(String::from).collect()
}

fn read_query(store: &Store, params: &Params) -> Result<Query> {
    let mut types: Vec<String> = params.all("type").map(String::from).collect();
    if let Some(unknown) = types.iter().find(|kind| *kind != "all" && !TYPES.contains(&kind.as_str())) {
        return Err(ApiError::invalid(format!("Invalid type: {unknown}")));
    }
    if types.iter().any(|kind| kind == "all") {
        types.clear();
    }
    let range = Range::parse(params.one("timeRange").unwrap_or("total"));
    Ok(Query {
        range: range.ok_or_else(|| ApiError::invalid("Invalid time range"))?,
        types,
        start: date(params, "start")?,
        end: date(params, "end")?,
        rule: rule(params, user::day_rule(store))?,
        included_tags: tags(params, "includedTags"),
        excluded_tags: tags(params, "excludedTags"),
        titles: Titles::parse(params.one("titles")),
        top_media: params.count("topMedia", 0).min(MAX_TOP_MEDIA),
    })
}

pub async fn report(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let store = app.owner_in(&name, &params)?;
    Ok(Json(statistics::report(&store, &app.stem.shared(), &read_query(&store, &params)?, Utc::now())))
}

/// The time of each genre in a period.
pub async fn genres(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let store = app.owner_in(&name, &params)?;
    Ok(Json(genres::report(&store, &read_query(&store, &params)?, Utc::now())))
}

pub async fn timeline(
    State(app): State<App>,
    Path(name): Path<String>,
    RawQuery(query): RawQuery,
) -> Result<Json<Value>> {
    let params = Params::new(query);
    let store = app.owner_in(&name, &params)?;
    // The chart draws calendar days, so the day start hour does not apply.
    let rule = DayRule::new(rule(&params, user::day_rule(&store))?.tz.name(), 0);
    let kind = params.one("type").filter(|kind| *kind != "all");
    let titles = Titles::parse(params.one("titles"));
    let (start, end) = (date(&params, "start")?, date(&params, "end")?);
    Ok(Json(json!(statistics::timeline(&store, rule, kind, &titles, start, end))))
}

/// The makers with the most time in a period.
pub async fn makers(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let store = app.owner_in(&name, &params)?;
    Ok(Json(makers::report(&store, &read_query(&store, &params)?, Utc::now())))
}

/// The release years of the titles.
pub async fn releases(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    Ok(Json(releases::report(&*app.owner_in(&name, &Params::new(query))?)))
}

/// One row for each year.
pub async fn years(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let store = app.owner_in(&name, &Params::new(query))?;
    Ok(Json(years::report(&store, &app.stem.shared(), Utc::now())))
}

/// The year and the month that the request names. `wrapped.rs` checks their ranges.
pub fn wrapped_period(params: &Params) -> Result<(Option<f64>, Option<f64>)> {
    let read = |name: &str| match params.one(name) {
        None => Ok(None),
        Some(_) => params.number(name).map(Some).ok_or_else(|| ApiError::invalid("Invalid period")),
    };
    Ok((read("year")?, read("month")?))
}

pub async fn wrapped(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let store = app.owner_in(&name, &params)?;
    let report = wrapped::report(&store, &app.stem.shared(), wrapped_period(&params)?, app.unlocks_of_all(&store).as_ref(), Utc::now());
    report.map(Json).ok_or_else(|| ApiError::invalid("Invalid period"))
}

pub async fn story(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let store = app.owner_in(&name, &Params::new(query))?;
    Ok(Json(story::report(&store, &app.stem.shared())))
}

pub async fn immersion_list(
    State(app): State<App>,
    Path(name): Path<String>,
    RawQuery(query): RawQuery,
) -> Result<Json<Value>> {
    drop(app.owner(&name)?);
    app.restore().await;
    let store = app.store();
    let params = Params::new(query);
    let filters = ["all", "completed", "incomplete", "in_progress", "dropped", "paused", "planning"];
    let filter = match (params.one("status"), params.one("completed")) {
        (Some(status), _) if filters.contains(&status) => status,
        (_, Some("true" | "completed")) => "completed",
        (_, Some("false" | "incomplete")) => "incomplete",
        _ => "all",
    };
    let mut list = immersion_list::list(&store, filter);
    app.add_known_words(&mut list);
    Ok(Json(list))
}

pub async fn immersion_list_stats(
    State(app): State<App>,
    Path(name): Path<String>,
    RawQuery(query): RawQuery,
) -> Result<Json<Value>> {
    let params = Params::new(query);
    drop(app.owner_in(&name, &params)?);
    app.restore().await;
    let lengths = media::lengths(&app).await;
    Ok(Json(immersion_list::stats(&*app.store_in(&params)?, lengths, Utc::now())))
}

pub async fn insights(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(insights::report(&*app.store_in(&params)?, params.number("compareMonths"), Utc::now())))
}

pub async fn slow_down(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    Ok(Json(crate::slow_down::report(&*app.store_in(&Params::new(query))?)))
}

pub async fn compare_periods(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let period = |first: &str, last: &str| {
        let day = |name: &str| params.one(name)?.parse::<NaiveDate>().ok();
        Some((day(first)?, day(last)?))
    };
    let periods = period("aStart", "aEnd").zip(period("bStart", "bEnd"));
    let store = app.store_in(&params)?;
    let report = periods.and_then(|(a, b)| insights::compare(&store, a, b, app.unlocks_of_all(&store).as_ref()));
    report.map(Json).ok_or_else(|| {
        ApiError::new("insights.invalidPeriod", 400, "Choose two valid periods of at most two years")
    })
}

/// Up to three unfinished titles of the last 30 days. A title without a character count reads
/// Jiten after the store is free.
pub async fn current_media(State(app): State<App>, Path(name): Path<String>) -> Result<Json<Value>> {
    let candidates = crate::current_media::candidates(&*app.owner(&name)?, Utc::now());
    let app = &app;
    let lookups = candidates.iter().filter_map(|candidate| {
        let (kind, id, media) = candidate.jiten_lookup()?;
        Some(async move {
            let detail = app.library.jiten(kind, id, media).await;
            let count = detail.and_then(|detail| detail["mainDeck"]["characterCount"].as_f64());
            count.filter(|count| *count > 0.0).map(|count| (candidate.key(), count))
        })
    });
    let jiten = futures_util::future::join_all(lookups).await.into_iter().flatten().collect();
    Ok(Json(crate::current_media::items(candidates, &jiten)))
}
