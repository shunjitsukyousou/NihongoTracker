//! The decks of the quizzes, the reports of finished quizzes, and the cards that the owner misses.
//! The page runs a quiz and checks the answers. The rules are in `Frontend/src/quiz/`.
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};

use chrono::{DateTime, Duration, NaiveDate, Utc};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

use crate::day::DayRule;
use crate::error::{ApiError, Result};
use crate::languages;
use crate::quiz_files;
use crate::quiz_reviews::REVIEW;
use crate::log::{date_text, is_id, new_id, parse_date};
use crate::store::{Change, Kind, Store};

/// The owner makes a small quiz for each concept, so there can be many.
const MAX_DECKS: usize = 10_000;
const MAX_CARDS: usize = 10_000;
const MAX_ANSWERS: usize = 30;
const MAX_NAME: usize = 25;
pub const MAX_TITLE: usize = 60;
pub const MAX_TEXT: usize = 600;
/// A note can explain each choice.
pub const MAX_NOTE: usize = 2000;
/// The page gives each choice a letter from A to I.
pub const MAX_OPTIONS: usize = 9;
/// A report writes the letter of a choice before its text, as "A. ".
const MAX_CHOICE: usize = MAX_TEXT + 3;
const MIN_CARD_SECONDS: u64 = 5;
/// A text that some questions share, such as the text of a reading exam.
const MAX_PASSAGE: usize = 5000;
const MAX_PASSAGES: usize = 1000;
/// Longer than any question can last.
const MAX_SECONDS: f64 = 600.0;
/// The longest mock exam. The owner can use all of it for one question.
const MAX_MINUTES: u64 = 600;
/// A mix can have more cards than one quiz.
const MAX_TOTAL: usize = 1_000_000;
/// Words with a meaning in a command. `Frontend/src/quiz/commands.ts` reads them.
const RESERVED: [&str; 7] = ["mistakes", "all", "test", "conquest", "restart", "hardcore", "inferno"];
/// Less time than this gives no log, because the shortest log has a minute.
const MIN_LOG_SECONDS: f64 = 30.0;
/// The part of the questions that a test needs, in percent. `Frontend/src/quiz/run.ts` has the same one.
const PASS_MARK: usize = 80;
/// A test can start again this long after the start of the last one.
const TEST_WAIT: Duration = Duration::hours(24);
/// The right answers in a row that take a card from the list of mistakes.
pub const LEARNED: usize = 3;

/// The answers of a report that count. The owner reported the other ones, because their question is wrong.
pub fn counted(report: &Value) -> impl Iterator<Item = &Value> {
    report["answers"].as_array().into_iter().flatten().filter(|answer| answer["problem"].is_null())
}

/// The kind of the report of a mock exam.
pub const MOCK: &str = "mock";

fn deck_not_found() -> ApiError {
    ApiError::new("quiz.deckNotFound", 404, "Quiz not found")
}

/// A channel is the code of a language or the ID of a STEM subject. This crate does not know the
/// subjects, so it checks only the form of the ID.
pub fn read_channel(value: &Value) -> Result<String> {
    let text = value.as_str().unwrap_or_default();
    if is_id(text) {
        return Ok(text.into());
    }
    languages::parse(text).ok_or_else(|| ApiError::invalid("Validation Error: channel"))
}

/// Reads a text without spaces around it. A missing text is empty.
pub fn read_text(value: &Value, max: usize) -> Option<String> {
    let text = value.as_str().unwrap_or_default().trim();
    (text.chars().count() <= max).then(|| text.to_string())
}

fn read_name(value: &Value) -> Result<String> {
    let name = value.as_str().unwrap_or_default().trim().to_lowercase();
    let is_word = name.chars().all(|letter| letter.is_alphanumeric() || letter == '-' || letter == '_');
    let is_number = name.bytes().all(|byte| byte.is_ascii_digit());
    if is_number || !is_word || name.chars().count() > MAX_NAME || RESERVED.contains(&name.as_str()) {
        let message = format!("The name must be one word with at most {MAX_NAME} letters");
        return Err(ApiError::new("quiz.invalidName", 400, message).params(json!({ "max": MAX_NAME })));
    }
    Ok(name)
}

/// Reads the choices of a card in their order. Each answer must be one of them.
fn read_options(value: &Value, answers: &[String]) -> Option<Vec<String>> {
    let read = |option| read_text(option, MAX_TEXT).filter(|text| !text.is_empty());
    let options: Vec<String> = value.as_array()?.iter().map(read).collect::<Option<_>>()?;
    let unique: HashSet<&String> = options.iter().collect();
    let is_valid = (2..=MAX_OPTIONS).contains(&options.len())
        && unique.len() == options.len()
        && answers.iter().all(|answer| unique.contains(answer));
    is_valid.then_some(options)
}

fn read_card(card: &Value) -> Option<Value> {
    let question = read_text(&card["question"], MAX_TEXT).filter(|text| !text.is_empty())?;
    let answers: Option<Vec<String>> = card["answers"].as_array()?.iter().map(|answer| read_text(answer, MAX_TEXT)).collect();
    let answers: Vec<String> = answers?.into_iter().filter(|answer| !answer.is_empty()).collect();
    if answers.is_empty() || answers.len() > MAX_ANSWERS {
        return None;
    }
    let mut read = json!({ "question": question, "answers": answers, "note": read_text(&card["note"], MAX_NOTE)? });
    if !card["options"].is_null() {
        read["options"] = json!(read_options(&card["options"], &answers)?);
    }
    if !card["seconds"].is_null() {
        let seconds = card["seconds"].as_u64().filter(|seconds| (MIN_CARD_SECONDS..=MAX_SECONDS as u64).contains(seconds))?;
        read["seconds"] = json!(seconds);
    }
    if !card["passage"].is_null() {
        read["passage"] = json!(read_text(&card["passage"], MAX_TITLE).filter(|name| !name.is_empty())?);
    }
    Some(read)
}

/// What a card has beside its question, in short: the name of its shared text, and its choices.
fn variant(card: &Value) -> String {
    let parts = json!([card["passage"], card["options"]]).to_string();
    format!("{:x}", Sha256::digest(parts))[..16].into()
}

/// The variant of each card whose question comes again in the deck, such as one question for two texts.
/// The mistakes and the conquest find a card by its question, and by its variant when it has one.
fn variants(deck: &Value) -> Vec<Option<String>> {
    let cards = deck["cards"].as_array().map_or(&[][..], Vec::as_slice);
    let mut counts: HashMap<Option<&str>, usize> = HashMap::new();
    cards.iter().for_each(|card| *counts.entry(card["question"].as_str()).or_default() += 1);
    cards.iter().map(|card| (counts[&card["question"].as_str()] > 1).then(|| variant(card))).collect()
}

/// The deck for a page, with the variants of its cards.
pub fn with_variants(mut deck: Value) -> Value {
    for (place, variant) in variants(&deck).into_iter().enumerate() {
        if let Some(variant) = variant {
            deck["cards"][place]["variant"] = json!(variant);
        }
    }
    deck
}

/// What tells the cards of all decks apart, in a card and in an answer: the deck, the question, and the variant.
pub type CardKey<'a> = (Option<&'a str>, Option<&'a str>, Option<&'a str>);

pub fn card_key(value: &Value) -> CardKey<'_> {
    (value["deckId"].as_str(), value["question"].as_str(), value["variant"].as_str())
}

/// Reads the cards. A question can come again only with another shared text or with other choices.
/// A quiz that only holds other quizzes has no cards.
fn read_cards(value: &Value) -> Result<Vec<Value>> {
    let cards = match value {
        Value::Null => &[],
        Value::Array(cards) => cards.as_slice(),
        _ => return Err(ApiError::invalid("Validation Error: cards")),
    };
    if cards.len() > MAX_CARDS {
        let message = format!("A quiz can have at most {MAX_CARDS} cards");
        return Err(ApiError::new("quiz.cardCount", 400, message).params(json!({ "max": MAX_CARDS })));
    }
    let mut questions = HashSet::new();
    let read = |(index, card): (usize, &Value)| {
        let card = read_card(card).filter(|card| questions.insert((card["question"].to_string(), variant(card))));
        let number = index + 1;
        card.ok_or_else(|| {
            ApiError::new("quiz.invalidCard", 400, format!("Card {number} is not valid")).params(json!({ "number": number }))
        })
    };
    cards.iter().enumerate().map(read).collect()
}

/// Reads the texts that cards share, by their names. A card has only the name of its text.
pub fn read_passages(value: &Value) -> Result<Value> {
    let invalid = || ApiError::invalid("Validation Error: passages");
    let passages = value.as_object().filter(|passages| passages.len() <= MAX_PASSAGES).ok_or_else(invalid)?;
    let read = |(name, text): (&String, &Value)| {
        let text = read_text(text, MAX_PASSAGE).filter(|text| !text.is_empty())?;
        (!name.is_empty() && name.chars().count() <= MAX_TITLE).then(|| (name.clone(), json!(text)))
    };
    passages.iter().map(read).collect::<Option<Map<String, Value>>>().map(Value::Object).ok_or_else(invalid)
}

/// The number of the first card whose text the deck does not have.
fn card_without_passage(deck: &Value) -> Option<usize> {
    let has_text = |card: &Value| card["passage"].as_str().is_none_or(|name| deck["passages"][name].is_string());
    deck["cards"].as_array()?.iter().position(|card| !has_text(card)).map(|index| index + 1)
}

/// A card for a quiz. It has its shared text and not the name of it.
fn for_quiz(deck: &Value, card: &Value, variant: Option<String>) -> Value {
    let mut card = card.clone();
    if let Some(variant) = variant {
        card["variant"] = json!(variant);
    }
    if let Some(name) = card["passage"].as_str() {
        card["passage"] = deck["passages"][name].clone();
    }
    card
}

/// The deck without its cards, images, and shared texts, which can be thousands.
fn summary(deck: &Value) -> Value {
    let fields = deck.as_object().into_iter().flatten().filter(|(field, _)| !matches!(field.as_str(), "cards" | "images" | "passages"));
    let mut view: Map<String, Value> = fields.map(|(field, value)| (field.clone(), value.clone())).collect();
    view.insert("cards".into(), json!(deck["cards"].as_array().map_or(0, Vec::len)));
    Value::Object(view)
}

pub fn decks(store: &Store) -> Value {
    let mut decks: Vec<&Value> = store.documents(Kind::QuizDeck).collect();
    decks.sort_by_key(|deck| deck["name"].as_str());
    decks.into_iter().map(summary).collect()
}

pub fn deck(store: &Store, id: &str) -> Result<Value> {
    store.document(Kind::QuizDeck, id).cloned().ok_or_else(deck_not_found)
}

/// The deck and all decks below it, each one once. The sync can join two changes into a circle, so
/// this never goes to a deck again.
fn family<'a>(store: &'a Store, id: &str) -> Vec<&'a Value> {
    let Some(first) = store.document(Kind::QuizDeck, id) else { return Vec::new() };
    let mut children: HashMap<&str, Vec<&Value>> = HashMap::new();
    for deck in store.documents(Kind::QuizDeck).filter(|deck| deck["channel"] == first["channel"]) {
        if let Some(parent) = deck["parent"].as_str() {
            children.entry(parent).or_default().push(deck);
        }
    }
    let mut found = Vec::new();
    let mut seen = HashSet::new();
    let mut waiting = vec![first];
    while let Some(deck) = waiting.pop() {
        let id = deck["_id"].as_str().unwrap_or_default();
        if seen.insert(id) {
            found.push(deck);
            waiting.extend(children.get(id).into_iter().flatten());
        }
    }
    found
}

/// A text of a deck, or the one of the nearest deck above it that has some.
pub fn nearest<'a>(store: &'a Store, deck: &'a Value, field: &str) -> Option<&'a str> {
    let mut seen = HashSet::new();
    let mut next = Some(deck);
    while let Some(place) = next.filter(|place| place["channel"] == deck["channel"] && seen.insert(place["_id"].as_str())) {
        if let Some(text) = place[field].as_str().filter(|text| !text.is_empty()) {
            return Some(text);
        }
        next = place["parent"].as_str().and_then(|parent| store.document(Kind::QuizDeck, parent));
    }
    None
}

fn instructions<'a>(store: &'a Store, deck: &'a Value) -> &'a str {
    nearest(store, deck, "instructions").unwrap_or_default()
}

/// The cards of some decks and of all decks below them, for one mixed quiz. Each deck counts once. A
/// card with the same question, text, choices, and answers in two decks also comes once.
pub fn cards(store: &Store, ids: &[&str]) -> Result<Value> {
    let mut decks = HashSet::new();
    let mut known = HashSet::new();
    let mut found = Vec::new();
    for id in ids {
        deck(store, id)?;
        for deck in family(store, id).into_iter().filter(|deck| decks.insert(deck["_id"].as_str())) {
            let text = instructions(store, deck);
            for (card, variant) in deck["cards"].as_array().into_iter().flatten().zip(variants(deck)) {
                let mut card = for_quiz(deck, card, variant);
                let content = json!([card["question"], card["answers"], card["options"], card["passage"]]).to_string();
                if known.insert(content) {
                    card["deckId"] = deck["_id"].clone();
                    card["instructions"] = json!(text);
                    found.push(card);
                }
            }
        }
    }
    Ok(json!(found))
}

/// Reads the deck that holds this one. Null puts the deck at the top of its channel.
fn read_parent(store: &Store, deck: &Value, value: &Value) -> Result<Value> {
    if value.is_null() {
        return Ok(Value::Null);
    }
    let id = value.as_str().ok_or_else(|| ApiError::invalid("Validation Error: parent"))?;
    let parent = self::deck(store, id)?;
    if parent["channel"] != deck["channel"] {
        return Err(deck_not_found());
    }
    let own = deck["_id"].as_str().unwrap_or_default();
    if family(store, own).iter().any(|below| below["_id"] == id) {
        return Err(ApiError::new("quiz.parentInside", 400, "A quiz cannot go inside itself"));
    }
    Ok(json!(id))
}

/// Applies the fields of a request to a deck, checks them, and saves the deck.
fn save_deck(store: &mut Store, mut deck: Value, body: &Value) -> Result<Value> {
    let is_new = deck["name"].is_null();
    if is_new || body.get("channel").is_some() {
        deck["channel"] = json!(read_channel(&body["channel"])?);
    }
    if is_new || body.get("name").is_some() {
        deck["name"] = json!(read_name(&body["name"])?);
    }
    if is_new || body.get("title").is_some() {
        let title = read_text(&body["title"], MAX_TITLE).filter(|title| !title.is_empty());
        let error = || ApiError::new("quiz.invalidTitle", 400, "Enter a title").params(json!({ "max": MAX_TITLE }));
        deck["title"] = json!(title.ok_or_else(error)?);
    }
    if is_new || body.get("instructions").is_some() {
        let text = read_text(&body["instructions"], MAX_TEXT);
        deck["instructions"] = json!(text.ok_or_else(|| ApiError::invalid("Validation Error: instructions"))?);
    }
    if is_new || body.get("cards").is_some() {
        deck["cards"] = json!(read_cards(&body["cards"])?);
    }
    if body.get("passages").is_some() {
        deck["passages"] = read_passages(&body["passages"])?;
    }
    if let Some(number) = card_without_passage(&deck) {
        let message = format!("Card {number} names a text that the quiz does not have");
        return Err(ApiError::new("quiz.noPassage", 400, message).params(json!({ "number": number })));
    }
    if is_new || body.get("parent").is_some() {
        deck["parent"] = read_parent(store, &deck, &body["parent"])?;
    }
    if body.get("images").is_some() {
        deck["images"] = quiz_files::read_images(&body["images"])?;
    }
    if let Some(skill) = body.get("skill") {
        let is_valid = skill.is_null() || skill.as_str().is_some_and(is_id);
        deck["skill"] = is_valid.then(|| skill.clone()).ok_or_else(|| ApiError::invalid("Validation Error: skill"))?;
    }
    let is_twin =
        |other: &Value| other["_id"] != deck["_id"] && other["channel"] == deck["channel"] && other["name"] == deck["name"];
    if store.documents(Kind::QuizDeck).any(is_twin) {
        return Err(ApiError::new("quiz.nameExists", 409, "This channel already has a quiz with this name"));
    }
    deck["updatedAt"] = json!(date_text(&Utc::now()));
    let id = deck["_id"].as_str().unwrap_or_default().to_string();
    let view = summary(&deck);
    store.apply(vec![Change::Put(Kind::QuizDeck, id, deck)])?;
    Ok(view)
}

pub fn create_deck(store: &mut Store, body: &Value) -> Result<Value> {
    if store.documents(Kind::QuizDeck).count() >= MAX_DECKS {
        return Err(ApiError::new("quiz.tooMany", 400, "Too many quizzes").params(json!({ "max": MAX_DECKS })));
    }
    save_deck(store, json!({ "_id": new_id(), "createdAt": date_text(&Utc::now()) }), body)
}

pub fn update_deck(store: &mut Store, id: &str, body: &Value) -> Result<Value> {
    let deck = deck(store, id)?;
    save_deck(store, deck, body)
}

/// Deletes a deck. Its reports stay, and the decks in it move to the deck above it.
pub fn delete_deck(store: &mut Store, id: &str) -> Result<()> {
    let parent = deck(store, id)?["parent"].clone();
    let mut changes = vec![Change::Delete(Kind::QuizDeck, id.into())];
    for child in store.documents(Kind::QuizDeck).filter(|deck| deck["parent"] == id) {
        let mut child = child.clone();
        child["parent"] = if parent == child["_id"] { Value::Null } else { parent.clone() };
        child["updatedAt"] = json!(date_text(&Utc::now()));
        changes.push(Change::Put(Kind::QuizDeck, child["_id"].as_str().unwrap_or_default().into(), child));
    }
    store.apply(changes)
}

/// One answered question of a report.
fn read_answer(answer: &Value) -> Option<Value> {
    let deck = answer["deckId"].as_str().filter(|id| is_id(id))?;
    let question = read_text(&answer["question"], MAX_TEXT).filter(|text| !text.is_empty())?;
    // Only a question of a mock exam has a place.
    let most = if answer["place"].is_null() { MAX_SECONDS } else { (MAX_MINUTES * 60) as f64 };
    let seconds = answer["seconds"].as_f64().filter(|seconds| (0.0..=most).contains(seconds))?;
    let mut saved = json!({
        "deckId": deck, "question": question, "answer": read_text(&answer["answer"], MAX_CHOICE)?,
        "note": read_text(&answer["note"], MAX_NOTE)?, "typed": read_text(&answer["typed"], MAX_CHOICE)?,
        "right": answer["right"].as_bool()?, "tries": answer["tries"].as_u64()?, "seconds": seconds,
    });
    if answer["generated"] == true {
        saved["generated"] = json!(true);
    }
    if !answer["variant"].is_null() {
        saved["variant"] = json!(read_text(&answer["variant"], MAX_TITLE)?);
    }
    if !answer["problem"].is_null() {
        saved["problem"] = json!(read_text(&answer["problem"], MAX_TEXT)?);
    }
    // Only the questions of a mock exam have these.
    if !answer["place"].is_null() {
        saved["place"] = json!(answer["place"].as_u64().filter(|place| (1..=MAX_CARDS as u64).contains(place))?);
        saved["points"] = json!(answer["points"].as_f64().filter(|points| (0.0..=100.0).contains(points))?);
        saved["flagged"] = json!(answer["flagged"] == true);
    }
    Some(saved)
}

/// What a test and a conquest keep beside their answers: their decks, which name them, and a number of
/// questions. A test has the number that it asks, also after a stop. A conquest has all cards of its
/// decks, the ones that its round had before, and the ID of the round. A mock exam has the questions
/// without an answer in `blanks`, apart from the answers, so they are no mistakes. The exam of a real paper
/// names it in `paper`, and an exam of Math or Physics with the choices A to D has `hasChoices`.
fn read_kind(body: &Value, answers: usize) -> Option<Value> {
    if matches!(body["kind"].as_str(), None | Some("practice")) {
        return Some(json!({}));
    }
    if body["kind"] == REVIEW {
        return Some(json!({ "kind": REVIEW }));
    }
    if body["kind"] == MOCK {
        let blanks: Option<Vec<Value>> = body["blanks"].as_array()?.iter().map(read_answer).collect();
        let blanks = blanks.filter(|blanks| blanks.len() + answers <= MAX_CARDS)?;
        let minutes = body["minutes"].as_u64().filter(|minutes| (1..=MAX_MINUTES).contains(minutes))?;
        let mut view = json!({ "kind": MOCK, "total": blanks.len() + answers, "blanks": blanks, "minutes": minutes });
        if !body["paper"].is_null() {
            view["paper"] = json!(body["paper"].as_str().filter(|id| is_id(id))?);
        }
        if body["hasChoices"] == true {
            view["hasChoices"] = json!(true);
        }
        return Some(view);
    }
    let kind = body["kind"].as_str().filter(|kind| matches!(*kind, "test" | "conquest"))?;
    let decks: Option<BTreeSet<&str>> = body["decks"].as_array()?.iter().map(|id| id.as_str().filter(|id| is_id(id))).collect();
    let decks = decks.filter(|decks| !decks.is_empty())?;
    let total = body["total"].as_u64().and_then(|total| usize::try_from(total).ok()).filter(|total| (answers..=MAX_TOTAL).contains(total))?;
    let mut view = json!({ "kind": kind, "decks": decks, "total": total });
    if kind == "conquest" {
        view["round"] = json!(read_text(&body["round"], MAX_TITLE).filter(|round| !round.is_empty())?);
        view["conquered"] = json!(body["conquered"].as_u64().filter(|before| *before as usize + answers <= total)?);
    }
    Some(view)
}

pub fn read_moment(value: &Value) -> Option<DateTime<Utc>> {
    value.as_str().and_then(parse_date)
}

/// Saves the report of a quiz. The same key again gives the same report.
pub fn add_report(store: &mut Store, key: Option<&str>, body: &Value) -> Result<Value> {
    let saved = |report: &&Value| key.is_some() && report["clientOperationId"].as_str() == key;
    if let Some(report) = store.documents(Kind::QuizReport).find(saved) {
        return Ok(report.clone());
    }
    let invalid = |field: &str| ApiError::invalid(format!("Validation Error: {field}"));
    let channel = read_channel(&body["channel"])?;
    let title = read_text(&body["title"], MAX_TITLE).filter(|title| !title.is_empty()).ok_or_else(|| invalid("title"))?;
    let answers = body["answers"].as_array().filter(|answers| (1..=MAX_CARDS).contains(&answers.len()));
    let answers: Option<Vec<Value>> = answers.and_then(|answers| answers.iter().map(read_answer).collect());
    let answers = answers.ok_or_else(|| invalid("answers"))?;
    let started = read_moment(&body["startedAt"]).ok_or_else(|| invalid("startedAt"))?;
    let ended = read_moment(&body["endedAt"]).filter(|ended| *ended >= started).ok_or_else(|| invalid("endedAt"))?;
    let kind = read_kind(body, answers.len()).ok_or_else(|| invalid("kind"))?;
    let id = new_id();
    let mut report = json!({
        "_id": id, "channel": channel, "title": title, "answers": answers,
        "startedAt": date_text(&started), "endedAt": date_text(&ended),
    });
    for (field, value) in kind.as_object().into_iter().flatten() {
        report[field] = value.clone();
    }
    if let Some(key) = key {
        report["clientOperationId"] = json!(key);
    }
    store.apply(vec![Change::Put(Kind::QuizReport, id, report.clone())])?;
    Ok(report)
}

/// The reports of a channel, the newest first.
pub fn reports_of<'a>(store: &'a Store, channel: &str) -> Vec<&'a Value> {
    let mut reports: Vec<&Value> = store.documents(Kind::QuizReport).filter(|report| report["channel"] == channel).collect();
    reports.sort_by_key(|report| std::cmp::Reverse((report["endedAt"].as_str(), report["_id"].as_str())));
    reports
}

/// The newest reports of a channel, of all kinds or of one.
pub fn reports(store: &Store, channel: &str, kind: Option<&str>, limit: usize) -> Value {
    let mut reports = reports_of(store, channel);
    if let Some(kind) = kind {
        reports.retain(|report| report["kind"] == kind);
    }
    json!({ "total": reports.len(), "reports": reports.iter().take(limit).collect::<Vec<_>>() })
}

fn right_answers(report: &Value) -> usize {
    counted(report).filter(|answer| answer["right"] == true).count()
}

/// The right answers and the questions of a test.
pub fn score(report: &Value) -> (usize, usize) {
    let reported = report["answers"].as_array().map_or(0, Vec::len) - counted(report).count();
    let total = report["total"].as_u64().unwrap_or(1) as usize;
    (right_answers(report), total.saturating_sub(reported).max(1))
}

pub fn is_passed((right, total): (usize, usize)) -> bool {
    right * 100 >= total * PASS_MARK
}

/// The tests of a channel with all scores, the newest first. A test belongs to its decks, so a mix has
/// a test of its own.
pub fn tests(store: &Store, channel: &str, now: DateTime<Utc>) -> Value {
    let mut tests: Vec<(&Value, Vec<&Value>)> = Vec::new();
    for report in reports_of(store, channel).into_iter().filter(|report| report["kind"] == "test") {
        match tests.iter_mut().find(|(decks, _)| **decks == report["decks"]) {
            Some((_, reports)) => reports.push(report),
            None => tests.push((&report["decks"], vec![report])),
        }
    }
    let view = |(ids, reports): (&Value, Vec<&Value>)| {
        let ids: Vec<&str> = ids.as_array().into_iter().flatten().filter_map(Value::as_str).collect();
        let next = read_moment(&reports[0]["startedAt"]).map(|started| started + TEST_WAIT).filter(|next| *next > now);
        let scores = reports.iter().map(|report| {
            let (right, total) = score(report);
            json!({ "report": report["_id"], "endedAt": report["endedAt"], "right": right, "total": total, "isPassed": is_passed((right, total)) })
        });
        let scores: Vec<Value> = scores.collect();
        json!({ "decks": ids, "title": reports[0]["title"], "nextAt": next.map(|next| date_text(&next)), "scores": scores })
    };
    tests.into_iter().map(view).collect()
}

/// Changes the answers of a saved report. `right` has the places of missed answers that count as right, such
/// as the ones with only a typo. `problem` reports the question of one answer as wrong: with a `text`, which
/// can be empty, or with null to take the report of the question back. `isSolved` takes it off the list.
pub fn correct_report(store: &mut Store, id: &str, body: &Value) -> Result<Value> {
    let not_found = || ApiError::new("quiz.reportNotFound", 404, "Report not found");
    let mut report = store.document(Kind::QuizReport, id).cloned().ok_or_else(not_found)?;
    let invalid = || ApiError::invalid("Validation Error: right");
    let place_of = |place: &Value| place.as_u64().and_then(|place| usize::try_from(place).ok()).ok_or_else(invalid);
    let problem = &body["problem"];
    for place in body["right"].as_array().or(problem.is_object().then_some(&Vec::new())).ok_or_else(invalid)? {
        report["answers"].get_mut(place_of(place)?).ok_or_else(invalid)?["right"] = json!(true);
    }
    if problem.is_object() {
        let wrong = || ApiError::invalid("Validation Error: problem");
        let answer = report["answers"].get_mut(place_of(&problem["place"])?).and_then(Value::as_object_mut).ok_or_else(wrong)?;
        answer.remove("isSolved");
        if problem["text"].is_null() {
            answer.remove("problem");
        } else {
            answer.insert("problem".into(), json!(read_text(&problem["text"], MAX_TEXT).ok_or_else(wrong)?));
            if problem["isSolved"] == true {
                answer.insert("isSolved".into(), json!(true));
            }
        }
    }
    store.apply(vec![Change::Put(Kind::QuizReport, id.into(), report.clone())])?;
    Ok(report)
}

/// The questions that the owner reported as wrong and that are not solved, the newest first.
pub fn problems(store: &Store, channel: &str) -> Value {
    let places = reports_of(store, channel).into_iter().flat_map(|report| {
        let answers = report["answers"].as_array().into_iter().flatten().enumerate();
        let open = answers.filter(|(_, answer)| answer["problem"].is_string() && answer["isSolved"] != true);
        open.map(move |(place, answer)| json!({ "report": report["_id"], "place": place, "endedAt": report["endedAt"], "answer": answer }))
    });
    places.collect()
}

pub fn delete_report(store: &mut Store, id: &str) -> Result<()> {
    if store.document(Kind::QuizReport, id).is_none() {
        return Err(ApiError::new("quiz.reportNotFound", 404, "Report not found"));
    }
    store.apply(vec![Change::Delete(Kind::QuizReport, id.into())])
}

/// The time of the quizzes that no log has yet, for each channel and each day, the oldest day first. Only
/// a day with one quiz has its real moments, because the others have pauses between them. A STEM channel has
/// the topics for its log, which `topics` gives for the channel and the quizzes of the answers.
pub fn time_to_log(store: &Store, rule: DayRule, topics: impl Fn(&str, &[&str]) -> Vec<String>) -> Value {
    let mut days: BTreeMap<(NaiveDate, &str), Vec<&Value>> = BTreeMap::new();
    for report in store.documents(Kind::QuizReport).filter(|report| report["isLogged"] != true) {
        let (Some(ended), Some(channel)) = (read_moment(&report["endedAt"]), report["channel"].as_str()) else { continue };
        days.entry((rule.day_of(ended), channel)).or_default().push(report);
    }
    let view = |((day, channel), mut reports): ((NaiveDate, &str), Vec<&Value>)| {
        reports.sort_by_key(|report| (report["endedAt"].as_str(), report["_id"].as_str()));
        let answers = reports.iter().flat_map(|report| [&report["answers"], &report["blanks"]].into_iter().filter_map(Value::as_array).flatten());
        let answers: Vec<&Value> = answers.collect();
        let seconds: f64 = answers.iter().filter_map(|answer| answer["seconds"].as_f64()).sum();
        if seconds < MIN_LOG_SECONDS {
            return None;
        }
        let mut titles: Vec<&Value> = Vec::new();
        for report in &reports {
            if !titles.contains(&&report["title"]) {
                titles.push(&report["title"]);
            }
        }
        let ids: Vec<&Value> = reports.iter().map(|report| &report["_id"]).collect();
        let mut view = json!({ "channel": channel, "day": day.to_string(), "reports": ids, "titles": titles, "seconds": seconds.round() });
        if let [report] = reports.as_slice() {
            view["startedAt"] = report["startedAt"].clone();
            view["endedAt"] = report["endedAt"].clone();
        }
        if is_id(channel) {
            let mut seen = HashSet::new();
            let quizzes: Vec<&str> = answers.iter().filter_map(|answer| answer["deckId"].as_str()).filter(|quiz| seen.insert(*quiz)).collect();
            view["topics"] = json!(topics(channel, &quizzes));
        }
        Some(view)
    };
    days.into_iter().filter_map(view).collect()
}

/// Takes the time of reports off the list, after a log or a skip. A report can be gone.
pub fn mark_logged(store: &mut Store, body: &Value) -> Result<()> {
    let ids = body["reports"].as_array().ok_or_else(|| ApiError::invalid("Validation Error: reports"))?;
    let reports = ids.iter().filter_map(|id| store.document(Kind::QuizReport, id.as_str()?));
    let changes = reports.map(|report| {
        let mut report = report.clone();
        report["isLogged"] = json!(true);
        Change::Put(Kind::QuizReport, report["_id"].as_str().unwrap_or_default().into(), report)
    });
    let changes = changes.collect();
    store.apply(changes)
}

/// The cards that the owner missed and did not learn since, the most missed first. A card that its
/// deck no longer has is left out. A generated problem never comes back with the same numbers, so its
/// quiz counts as one card, with the last missed problem. A question of the app that comes back has a
/// variant and is a card of its own. Only the page knows the quizzes of the app.
pub fn mistakes(store: &Store, channel: &str) -> Value {
    #[derive(Default)]
    struct Score<'a> {
        missed: usize,
        right_in_a_row: usize,
        last_missed: Option<&'a str>,
        problem: Option<&'a Value>,
    }
    let mut scores: HashMap<(&str, &str, Option<&str>), Score> = HashMap::new();
    for report in reports_of(store, channel).into_iter().rev() {
        for answer in counted(report) {
            let (Some(deck), Some(question)) = (answer["deckId"].as_str(), answer["question"].as_str()) else { continue };
            let is_generated = answer["generated"] == true;
            let score = scores.entry((deck, if is_generated { "" } else { question }, answer["variant"].as_str())).or_default();
            if answer["right"] == true {
                score.right_in_a_row += 1;
            } else {
                score.missed += 1;
                score.right_in_a_row = 0;
                score.last_missed = report["endedAt"].as_str();
                score.problem = is_generated.then_some(answer);
            }
        }
    }
    let is_open = |score: &Score| score.missed > 0 && score.right_in_a_row < LEARNED;
    let generated = scores.iter().filter(|(_, score)| is_open(score)).filter_map(|((deck, _, variant), score)| {
        let problem = score.problem?;
        let mut mistake = json!({
            "deckId": deck, "deckTitle": null, "generated": true, "question": problem["question"], "answers": [problem["answer"]],
            "note": problem["note"], "missed": score.missed, "lastMissedAt": score.last_missed,
        });
        if let Some(variant) = variant {
            mistake["variant"] = json!(variant);
        }
        Some(mistake)
    });
    let mut found: Vec<Value> = generated.collect();
    // The scores have no order of their own.
    found.sort_by_key(|mistake| [&mistake["deckId"], &mistake["variant"]].map(|part| part.as_str().map(String::from)));
    for deck in store.documents(Kind::QuizDeck).filter(|deck| deck["channel"] == channel) {
        let id = deck["_id"].as_str().unwrap_or_default();
        for (card, variant) in deck["cards"].as_array().into_iter().flatten().zip(variants(deck)) {
            let score = scores.get(&(id, card["question"].as_str().unwrap_or_default(), variant.as_deref()));
            let Some(score) = score.filter(|score| is_open(score)) else { continue };
            let mut mistake = for_quiz(deck, card, variant.clone());
            mistake["deckId"] = json!(id);
            mistake["deckTitle"] = deck["title"].clone();
            mistake["instructions"] = json!(instructions(store, deck));
            mistake["missed"] = json!(score.missed);
            mistake["lastMissedAt"] = json!(score.last_missed);
            found.push(mistake);
        }
    }
    // The sort is stable, so cards with the same numbers keep the order of the deck.
    found.sort_by(|a, b| {
        let key = |mistake: &Value| (mistake["missed"].as_u64(), mistake["lastMissedAt"].as_str().map(String::from));
        key(b).cmp(&key(a))
    });
    json!(found)
}
