//! The routes of the quizzes. `quizzes.rs` has the rules.
use axum::body::Bytes;
use axum::extract::{Path, RawQuery, State};
use axum::http::header::{CONTENT_DISPOSITION, CONTENT_TYPE};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Redirect, Response};
use axum::Json;
use chrono::{NaiveDate, Utc};
use serde_json::{json, Value};

use super::params::Params;
use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::{quiz_anki, quiz_conquest, quiz_files, quiz_papers, quiz_plan, quiz_reviews, quiz_skills, quiz_stats, quizzes, user};

const REPORTS: usize = 20;
const MAX_KEY: usize = 200;

pub async fn decks(State(app): State<App>) -> Json<Value> {
    Json(quizzes::decks(&app.store()))
}

pub async fn deck(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    let mut deck = quizzes::with_variants(quizzes::deck(&app.store(), &id)?);
    deck["missingAudio"] = json!(quiz_files::missing_audio(&app.uploads, &deck));
    Ok(Json(deck))
}

/// The STEM skill of each quiz that has one, by the ID of the quiz.
pub async fn skills(State(app): State<App>) -> Json<Value> {
    Json(json!(quiz_skills::all(&app.store())))
}

/// The cards of one quiz: `?deck=<id>`, once for each deck of a mix.
pub async fn cards(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let decks: Vec<&str> = params.all("deck").collect();
    Ok(Json(quizzes::cards(&app.store(), &decks)?))
}

/// Goes to the file of a card. Each page finds it by the deck and the name, so a report needs no address.
pub async fn file(State(app): State<App>, Path((id, name)): Path<(String, String)>) -> Result<Redirect> {
    Ok(Redirect::temporary(&quiz_files::address(&app.store(), &app.uploads, &id, &name)?))
}

pub async fn add_audio(State(app): State<App>, Path((id, name)): Path<(String, String)>, bytes: Bytes) -> Result<StatusCode> {
    quiz_files::add_audio(&app.store(), &app.uploads, &id, &name, &bytes)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn add_image(State(app): State<App>, bytes: Bytes) -> Result<(StatusCode, Json<Value>)> {
    Ok((StatusCode::CREATED, Json(json!({ "url": quiz_files::add_image(&app.uploads, &bytes)? }))))
}

pub async fn create_deck(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    Ok((StatusCode::CREATED, Json(quizzes::create_deck(&mut app.store(), &body)?)))
}

pub async fn update_deck(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(quizzes::update_deck(&mut app.store(), &id, &body)?))
}

pub async fn delete_deck(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    quizzes::delete_deck(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

fn channel(params: &Params) -> Result<&str> {
    params.one("channel").ok_or_else(|| ApiError::invalid("Validation Error: channel"))
}

pub async fn reports(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(quizzes::reports(&app.store(), channel(&params)?, params.one("kind"), params.count("limit", REPORTS))))
}

pub async fn add_report(State(app): State<App>, headers: HeaderMap, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    let key = headers.get("idempotency-key").and_then(|key| key.to_str().ok());
    if key.is_some_and(|key| key.is_empty() || key.len() > MAX_KEY) {
        return Err(ApiError::invalid("Invalid idempotency key"));
    }
    Ok((StatusCode::CREATED, Json(quizzes::add_report(&mut app.store(), key, &body)?)))
}

pub async fn correct_report(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(quizzes::correct_report(&mut app.store(), &id, &body)?))
}

pub async fn delete_report(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    quizzes::delete_report(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

/// The plan until the exam, with the days of the mock exams.
pub async fn plan(State(app): State<App>) -> Json<Value> {
    Json(quiz_plan::view(&app.store(), Utc::now()))
}

pub async fn set_plan(State(app): State<App>, Body(body): Body) -> Result<Json<Value>> {
    let mut store = app.store();
    quiz_plan::save(&mut store, &body)?;
    Ok(Json(quiz_plan::view(&store, Utc::now())))
}

/// The real papers of a channel.
pub async fn papers(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(quiz_papers::papers(&app.store(), channel(&params)?, Utc::now())))
}

pub async fn import_papers(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    Ok((StatusCode::CREATED, Json(json!({ "papers": quiz_papers::import(&mut app.store(), &body)? }))))
}

pub async fn paper(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    Ok(Json(quiz_papers::paper(&app.store(), &id, Utc::now())?))
}

pub async fn delete_paper(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    quiz_papers::delete(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

/// The questions that the owner reported as wrong.
pub async fn problems(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(quizzes::problems(&app.store(), channel(&params)?)))
}

/// The tests of a channel, with their scores and the time of the next try.
pub async fn tests(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(quizzes::tests(&app.store(), channel(&params)?, Utc::now())))
}

/// The open cards of a conquest: `?channel=<channel>&deck=<id>`, with `deck` once for each deck of a mix. `restart=true` opens all cards.
pub async fn conquest(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let decks: Vec<&str> = params.all("deck").collect();
    Ok(Json(quiz_conquest::conquest(&app.store(), channel(&params)?, &decks, params.one("restart") == Some("true"))?))
}

/// The quizzes of the app of all channels, with the day when each one comes back.
pub async fn reviews(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    Json(quiz_reviews::list(&store, &app.stem, user::day_rule(&store), Utc::now()))
}

pub async fn conquests(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(quiz_conquest::conquests(&app.store(), channel(&params)?)?))
}

/// The numbers of a channel: `from` and `to` are the first and the last day, and both are optional.
pub async fn stats(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let day = |name: &str| {
        let day = params.one(name).map(|day| day.parse::<NaiveDate>()).transpose();
        day.map_err(|_| ApiError::invalid(format!("Validation Error: {name}")))
    };
    let (from, to) = (day("from")?, day("to")?);
    let store = app.store();
    Ok(Json(quiz_stats::stats(&store, channel(&params)?, user::day_rule(&store), from, to)))
}

/// The times of the newest right answers of each quiz of the app.
pub async fn times(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(quiz_stats::times(&app.store(), channel(&params)?)))
}

/// The time of the quizzes that no log has yet.
pub async fn time(State(app): State<App>) -> Json<Value> {
    let store = app.store();
    let topics = |channel: &str, quizzes: &[&str]| app.stem.quiz_topics(&quiz_skills::topics(&store, channel, quizzes));
    Json(quizzes::time_to_log(&store, user::day_rule(&store), topics))
}

pub async fn mark_logged(State(app): State<App>, Body(body): Body) -> Result<StatusCode> {
    quizzes::mark_logged(&mut app.store(), &body)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn mistakes(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    Ok(Json(quizzes::mistakes(&app.store(), channel(&params)?)))
}

/// The decks and the note types of Anki.
pub async fn anki_places(State(app): State<App>) -> Result<Json<Value>> {
    Ok(Json(app.anki.places().await?))
}

pub async fn anki_target(State(app): State<App>, Path(channel): Path<String>) -> Result<Json<Value>> {
    Ok(Json(quiz_anki::target(&app.store(), &quizzes::read_channel(&json!(channel))?)))
}

pub async fn set_anki_target(State(app): State<App>, Path(channel): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let channel = quizzes::read_channel(&json!(channel))?;
    Ok(Json(quiz_anki::set_target(&mut app.store(), &channel, &body)?))
}

/// Adds cards to the deck of a channel. No store is locked while Anki answers.
pub async fn add_to_anki(State(app): State<App>, Path(channel): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    let cards = quiz_anki::read_cards(&body["cards"])?;
    let (target, files) = {
        let store = app.store();
        let target = quiz_anki::target(&store, &quizzes::read_channel(&json!(channel))?);
        (target, quiz_anki::files_of(&store, &app.uploads, &cards))
    };
    if target.is_null() {
        return Err(ApiError::new("quiz.noAnkiTarget", 409, "Choose a deck of Anki first"));
    }
    Ok(Json(app.anki.add_cards(&target, &cards, &files).await?))
}

/// The notes of a deck of Anki: `?deck=<name>`.
pub async fn anki_notes(State(app): State<App>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let params = Params::new(query);
    let deck = params.one("deck").ok_or_else(|| ApiError::invalid("Validation Error: deck"))?;
    Ok(Json(app.anki.tables(deck).await?))
}

pub async fn anki_file(State(app): State<App>, Path(name): Path<String>) -> Result<Response> {
    let file = app.anki.media_file(&name).await?.ok_or_else(|| ApiError::new("quiz.fileNotFound", 404, "Anki does not have the file"))?;
    // A file of a shared deck can be a page with scripts, so the browser must not open it.
    let headers = [(CONTENT_TYPE, "application/octet-stream"), (CONTENT_DISPOSITION, "attachment")];
    Ok((headers, file).into_response())
}
