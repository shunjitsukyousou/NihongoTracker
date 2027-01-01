//! The real papers of an exam, with their solutions. They are private, so the app has none, and the owner
//! imports them from a file. One paper of each subject can stay sealed until the last part of the plan.
use std::collections::HashSet;

use chrono::{DateTime, NaiveDate, Utc};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

use crate::error::{ApiError, Result};
use crate::quiz_plan;
use crate::quizzes::{read_channel, read_passages, read_text, MAX_NOTE, MAX_OPTIONS, MAX_TEXT, MAX_TITLE};
use crate::store::{Change, Kind, Store};
use crate::user::day_rule;

const MAX_PAPERS: usize = 200;
const MAX_QUESTIONS: usize = 300;
/// The choices of a question whose texts the file does not have.
const SHEET_OPTIONS: usize = 4;

fn not_found() -> ApiError {
    ApiError::new("quiz.paperNotFound", 404, "Paper not found")
}

/// The same paper has the same ID on all computers and after a new import, because reports name it.
fn id_of(channel: &str, key: &str) -> String {
    format!("{:x}", Sha256::digest(format!("paper:{channel}:{key}")))[..24].into()
}

fn filled(value: &Value, max: usize) -> Option<String> {
    read_text(value, max).filter(|text| !text.is_empty())
}

fn read_question(question: &Value, passages: &Value) -> Option<Value> {
    let options: Option<Vec<String>> = match &question["options"] {
        Value::Null => None,
        options => Some(options.as_array()?.iter().map(|option| filled(option, MAX_TEXT)).collect::<Option<_>>()?),
    };
    if let Some(options) = &options {
        let unique: HashSet<&String> = options.iter().collect();
        if unique.len() != options.len() || !(2..=MAX_OPTIONS).contains(&options.len()) {
            return None;
        }
    }
    // The answer is the place of the right choice. It is null when the file does not know the letter.
    let count = options.as_ref().map_or(SHEET_OPTIONS, Vec::len);
    let answer = match &question["answer"] {
        Value::Null => None,
        answer => Some(answer.as_u64().filter(|place| (*place as usize) < count)?),
    };
    let passage = match &question["passage"] {
        Value::Null => None,
        name => Some(name.as_str().filter(|name| passages[*name].is_string())?),
    };
    let points = question["points"].as_f64().filter(|points| (0.0..=100.0).contains(points))?;
    Some(json!({
        "text": filled(&question["text"], MAX_TEXT)?, "options": options, "answer": answer, "passage": passage, "points": points,
        "solution": read_text(&question["solution"], MAX_NOTE)?, "note": read_text(&question["note"], MAX_TEXT)?,
        "topic": read_text(&question["topic"], MAX_TITLE)?, "type": read_text(&question["type"], MAX_TITLE)?,
        "lesson": read_text(&question["lesson"], MAX_TITLE)?,
        "isOfficial": question["isOfficial"] == true, "hasFigure": question["hasFigure"] == true,
    }))
}

fn read_paper(paper: &Value) -> Option<Value> {
    let channel = read_channel(&paper["channel"]).ok()?;
    let key = filled(&paper["key"], MAX_TITLE)?;
    let passages = if paper["passages"].is_null() { json!({}) } else { read_passages(&paper["passages"]).ok()? };
    let questions = paper["questions"].as_array().filter(|questions| (1..=MAX_QUESTIONS).contains(&questions.len()))?;
    let questions: Vec<Value> = questions.iter().map(|question| read_question(question, &passages)).collect::<Option<_>>()?;
    let date = paper["date"].as_str()?.parse::<NaiveDate>().ok()?;
    let minutes = paper["minutes"].as_u64().filter(|minutes| (1..=600).contains(minutes))?;
    Some(json!({
        "_id": id_of(&channel, &key), "channel": channel, "key": key, "title": filled(&paper["title"], MAX_TITLE)?,
        "date": date.to_string(), "minutes": minutes, "isKept": paper["isKept"] == true, "passages": passages, "questions": questions,
    }))
}

/// Saves the papers of a file, all or none. A paper that the app has already is replaced. Gives their number.
pub fn import(store: &mut Store, body: &Value) -> Result<usize> {
    let invalid = || ApiError::new("quiz.notPapers", 400, "This file has no papers");
    let papers = body["papers"].as_array().filter(|papers| (1..=MAX_PAPERS).contains(&papers.len())).ok_or_else(invalid)?;
    let read = |(index, paper): (usize, &Value)| {
        let number = index + 1;
        let error = || ApiError::new("quiz.invalidPaper", 400, format!("Paper {number} is not valid")).params(json!({ "number": number }));
        read_paper(paper).ok_or_else(error)
    };
    let papers: Vec<Value> = papers.iter().enumerate().map(read).collect::<Result<_>>()?;
    let count = papers.len();
    let changes = papers.into_iter().map(|paper| Change::Put(Kind::QuizPaper, paper["_id"].as_str().unwrap_or_default().into(), paper));
    store.apply(changes.collect())?;
    Ok(count)
}

/// Where a kept paper is: `hidden` before the last part of the plan, and `ready` when the owner can take it.
/// Null is for a paper that the owner can read: each other one, and a kept one after its exam.
fn seal(store: &Store, paper: &Value, now: DateTime<Utc>) -> Option<&'static str> {
    let is_taken = || store.documents(Kind::QuizReport).any(|report| report["paper"] == paper["_id"]);
    if paper["isKept"] != true || is_taken() {
        return None;
    }
    let Some((opens_after, exam_on)) = quiz_plan::last_part(store) else { return Some("ready") };
    let today = day_rule(store).day_of(now);
    if today > exam_on {
        None
    } else if today > opens_after {
        Some("ready")
    } else {
        Some("hidden")
    }
}

/// The papers of a channel, the newest first. A sealed one has no questions here, only their number.
pub fn papers(store: &Store, channel: &str, now: DateTime<Utc>) -> Value {
    let mut papers: Vec<&Value> = store.documents(Kind::QuizPaper).filter(|paper| paper["channel"] == channel).collect();
    papers.sort_by_key(|paper| std::cmp::Reverse((paper["date"].as_str(), paper["_id"].as_str())));
    let view = |paper: &Value| {
        let seal = seal(store, paper, now);
        let is_private = |field: &str| seal.is_some() && matches!(field, "questions" | "passages");
        let fields = paper.as_object().into_iter().flatten().filter(|(field, _)| !is_private(field));
        let mut view: Map<String, Value> = fields.map(|(field, value)| (field.clone(), value.clone())).collect();
        view.insert("count".into(), json!(paper["questions"].as_array().map_or(0, Vec::len)));
        view.insert("seal".into(), json!(seal));
        Value::Object(view)
    };
    papers.into_iter().map(view).collect()
}

/// One paper with its questions, for its exam.
pub fn paper(store: &Store, id: &str, now: DateTime<Utc>) -> Result<Value> {
    let paper = store.document(Kind::QuizPaper, id).ok_or_else(not_found)?;
    if seal(store, paper, now) == Some("hidden") {
        return Err(ApiError::new("quiz.paperSealed", 403, "This paper opens in the last part of the exam plan"));
    }
    Ok(paper.clone())
}

/// Deletes a paper. The reports of its exams stay.
pub fn delete(store: &mut Store, id: &str) -> Result<()> {
    store.document(Kind::QuizPaper, id).ok_or_else(not_found)?;
    store.apply(vec![Change::Delete(Kind::QuizPaper, id.into())])
}
