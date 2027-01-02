//! The TypeScript types of the routes, for `Frontend/src/stem/types.ts`. The tests here write that
//! file from the Rust types and compare the two, so the frontend cannot fall behind the server.
//!
//! After a change, write the file again: `UPDATE_TYPES=1 cargo test contract`.
use std::collections::BTreeMap;
use std::fmt::Write;
use std::path::Path;

use axum::body::Body;
use axum::http::Request;
use axum::Router;
use http_body_util::BodyExt;
use serde::Serialize;
use serde_json::{json, Value};
use tower::ServiceExt;
use ts_rs::{Config, TS};

use crate::model::{Origin, Outcome, Pages, Place};
use crate::views::*;
use crate::{mastery, resources, router, Stem, Store};

/// The TypeScript names for fields that are numbers and texts in Rust.
macro_rules! names {
    ($($name:ident = $type:literal),* $(,)?) => {$(
        struct $name;
        impl TS for $name {
            type WithoutGenerics = Self;
            type OptionInnerType = Self;
            fn name(_: &Config) -> String { $type.into() }
            fn inline(_: &Config) -> String { $type.into() }
        }
    )*};
}

names!(
    Rating = "Rating",
    ResourceKind = "ResourceKind",
    ResourceStatus = "ResourceStatus",
    SectionStatus = "SectionStatus",
    WrongCause = "WrongCause",
    GoalMetric = "GoalMetric",
    GoalPeriod = "GoalPeriod",
    Shares = "Record<string, number>",
    Ranges = "Record<string, Pages>",
);

/// The fields of a topic. A new topic needs `name`.
#[derive(Default, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(optional_fields)]
struct TopicChange {
    name: Option<String>,
    parents: Option<Vec<String>>,
    #[ts(optional = nullable)]
    color: Option<String>,
    order: Option<i64>,
    archived: Option<bool>,
}

/// A change of a skill. `needs` is the whole list of its direct needs.
#[derive(Default, Serialize, TS)]
#[ts(optional_fields)]
struct SkillChange {
    needs: Option<Vec<String>>,
    /// True also marks all skills below it.
    known: Option<bool>,
}

/// The fields of a resource. A new resource needs `kind`, `title`, and `level`.
#[derive(Default, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(optional_fields)]
struct ResourceChange {
    #[ts(as = "Option<ResourceKind>", optional)]
    kind: Option<String>,
    title: Option<String>,
    authors: Option<Vec<String>>,
    #[ts(optional = nullable)]
    link: Option<String>,
    #[ts(optional = nullable)]
    image: Option<String>,
    #[ts(optional = nullable)]
    length: Option<LengthView>,
    /// The code of the language that its time also counts for.
    #[ts(optional = nullable)]
    language: Option<String>,
    topics: Option<Vec<String>>,
    #[ts(as = "Option<Rating>", optional)]
    level: Option<i64>,
    #[ts(as = "Option<ResourceStatus>", optional)]
    status: Option<String>,
}

/// The fields of a section. A new section needs `name`.
#[derive(Default, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(optional_fields)]
struct SectionChange {
    name: Option<String>,
    #[ts(optional = nullable)]
    parent: Option<String>,
    topics: Option<Vec<String>>,
    #[ts(optional = nullable)]
    pages: Option<Pages>,
    #[ts(optional = nullable)]
    exercise_count: Option<i64>,
    /// The first and the last exercise of topics that the section has.
    #[ts(as = "Option<Ranges>", optional)]
    ranges: Option<BTreeMap<String, Pages>>,
    #[ts(as = "Option<SectionStatus>", optional)]
    status: Option<String>,
}

/// Where an exercise is: a number in a section or a resource, or a text. Without `resourceId`, the
/// number belongs to the resource of the log.
#[derive(Default, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(optional_fields = nullable)]
struct PlaceInput {
    resource_id: Option<String>,
    section_id: Option<String>,
    number: Option<i64>,
    text: Option<String>,
}

/// The fields of an exercise that keep their value when they are missing.
#[derive(Default, Serialize, TS)]
#[ts(optional_fields)]
struct ExerciseInput {
    r#where: Option<PlaceInput>,
    topics: Option<Vec<String>>,
    /// Null takes the rating away.
    #[ts(as = "Option<Rating>", optional = nullable)]
    difficulty: Option<i64>,
    /// The weight of each subject. Null means even parts.
    #[ts(as = "Option<Shares>", optional = nullable)]
    shares: Option<BTreeMap<String, f64>>,
    unsure: Option<bool>,
    retired: Option<bool>,
    note: Option<String>,
    /// What the problem says.
    problem: Option<String>,
}

/// A change of an exercise. `join` gives the attempts to the exercise that has the new number.
#[derive(Default, Serialize, TS)]
#[ts(optional_fields)]
struct ExerciseChange {
    #[serde(flatten)]
    fields: ExerciseInput,
    join: Option<bool>,
}

/// A row of a log. A new exercise needs `topics` and `result`. A row with `attemptId`
/// changes that attempt, and a row without it is a new one.
#[derive(Default, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(optional_fields)]
struct LogRowInput {
    attempt_id: Option<String>,
    exercise_id: Option<String>,
    result: Option<Outcome>,
    #[ts(optional = nullable)]
    seconds: Option<i64>,
    /// Only a wrong try keeps it.
    #[ts(as = "Option<WrongCause>", optional = nullable)]
    cause: Option<String>,
    #[serde(flatten)]
    fields: ExerciseInput,
}

/// The fields of a log. `exercises` is the whole list, so an attempt that no row names goes.
#[derive(Default, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(optional_fields)]
struct LogChange {
    date: Option<String>,
    /// The real moments of the study. A new date removes them.
    #[ts(optional = nullable)]
    started_at: Option<String>,
    #[ts(optional = nullable)]
    ended_at: Option<String>,
    /// The user chose only the day, so the time in `date` is not real.
    day_only: Option<bool>,
    #[ts(optional = nullable)]
    resource_id: Option<String>,
    sections: Option<Vec<String>>,
    /// The sections of the log that are done. The other ones are in progress. Without this list, only a
    /// new section of the log that is not started changes: it is in progress then.
    done_sections: Option<Vec<String>>,
    topics: Option<Vec<String>>,
    #[ts(optional = nullable)]
    minutes: Option<f64>,
    #[ts(optional = nullable)]
    pages: Option<Pages>,
    #[ts(optional = nullable)]
    page_count: Option<i64>,
    units: Option<i64>,
    note: Option<String>,
    exercises: Option<Vec<LogRowInput>>,
}

/// A change of many logs. `addTopics` keeps the topics that a log has.
#[derive(Default, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(optional_fields)]
struct LogsChange {
    date: Option<String>,
    /// Belongs to `date`.
    day_only: Option<bool>,
    add_topics: Option<Vec<String>>,
}

/// The fields of a formula card. A new card needs `question`, `answer`, and `topics`.
#[derive(Default, Serialize, TS)]
#[ts(optional_fields)]
struct CardChange {
    question: Option<String>,
    answer: Option<String>,
    topics: Option<Vec<String>>,
    retired: Option<bool>,
}

/// An answer on the review screen. Without `date`, it is now.
#[derive(Serialize, TS)]
struct NewAttempt {
    result: Outcome,
    #[ts(optional = nullable)]
    seconds: Option<i64>,
    /// Only a wrong try keeps it.
    #[ts(as = "Option<WrongCause>", optional = nullable)]
    cause: Option<String>,
    #[ts(optional)]
    date: Option<String>,
}

/// The first try of a number of a section, from a practice.
#[derive(Serialize, TS)]
struct FirstAttempt {
    r#where: PlaceInput,
    #[serde(flatten)]
    attempt: NewAttempt,
}

#[derive(Default, Serialize, TS)]
#[ts(optional_fields)]
struct AttemptChange {
    result: Option<Outcome>,
    #[ts(optional = nullable)]
    seconds: Option<i64>,
    /// Only a wrong try keeps it.
    #[ts(as = "Option<WrongCause>", optional = nullable)]
    cause: Option<String>,
}

#[derive(Default, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(optional_fields)]
struct SettingsChange {
    desired_retention: Option<f64>,
}

/// The fields of a goal. A new goal needs `metric`, `period`, and `target`.
#[derive(Default, Serialize, TS)]
#[ts(optional_fields)]
struct GoalChange {
    #[ts(as = "Option<GoalMetric>", optional)]
    metric: Option<String>,
    #[ts(as = "Option<GoalPeriod>", optional)]
    period: Option<String>,
    #[ts(optional = nullable)]
    topic: Option<String>,
    /// Only for a goal with a date. The goal has no topic then.
    #[ts(optional = nullable)]
    resource: Option<String>,
    /// The first and the last day, such as `2027-03-01`.
    #[ts(optional = nullable)]
    start: Option<String>,
    #[ts(optional = nullable)]
    end: Option<String>,
    target: Option<i64>,
}

const HEADER: &str = "\
// Generated from the Rust types of `Stem/` by `Stem/src/contract.rs`. Do not edit.
// To write it again, run in `Stem/`: UPDATE_TYPES=1 cargo test contract

/** The difficulty of an exercise, or the level of a resource. */
export type Rating = 1 | 2 | 3 | 4 | 5;
";

/// Writes a comment of one line on one line.
fn comment(docs: &str, indent: &str) -> String {
    let text: Vec<&str> = docs.lines().map(|line| line.trim()).filter(|line| !matches!(*line, "/**" | "*/" | "")).collect();
    match text.as_slice() {
        [] => String::new(),
        [line] => format!("{indent}/** {} */\n", line.trim_start_matches("* ")),
        lines => format!("{indent}/**\n{}{indent} */\n", lines.iter().map(|line| format!("{indent} {line}\n")).collect::<String>()),
    }
}

/// Gives each field of a type a line of its own. `ts-rs` writes all fields on one line.
fn lines(decl: &str) -> String {
    let Some((head, body)) = decl.split_once(" = { ") else { return decl.replace('"', "'") };
    let mut out = format!("{head} = {{\n");
    let mut rest = body.trim_end().trim_end_matches("};").trim();
    while !rest.is_empty() {
        if let Some(end) = rest.starts_with("/**").then(|| rest.find("*/")).flatten() {
            out.push_str(&comment(&rest[..end + 2], "  "));
            rest = rest[end + 2..].trim_start();
        }
        // A comma between `<` and `>` belongs to the type of the field.
        let mut depth = 0;
        let end = rest.find(|char| {
            depth += i32::from(char == '<') - i32::from(char == '>');
            char == ',' && depth == 0
        });
        let end = end.unwrap_or(rest.len());
        writeln!(out, "  {};", &rest[..end]).unwrap();
        rest = rest[end..].trim_start_matches(',').trim_start();
    }
    out + "};"
}

fn typescript() -> String {
    let mut out = String::from(HEADER);
    let mut names = |list: &str, name: &str, values: &[&str]| {
        let lines: String = values.iter().map(|value| format!("  '{value}',\n")).collect();
        write!(out, "\nexport const {list} = [\n{lines}] as const;\nexport type {name} = (typeof {list})[number];\n").unwrap();
    };
    names("RESOURCE_KINDS", "ResourceKind", &RESOURCE_KINDS);
    names("LENGTH_UNITS", "LengthUnit", &LENGTH_UNITS);
    names("RESOURCE_STATUSES", "ResourceStatus", &RESOURCE_STATUSES);
    names("SECTION_STATUSES", "SectionStatus", &SECTION_STATUSES);
    names("WRONG_CAUSES", "WrongCause", &WRONG_CAUSES);
    names("PRACTICE_SOURCES", "PracticeSource", &PRACTICE_SOURCES);
    names("PHOTO_KINDS", "PhotoKind", &PHOTO_KINDS);
    names("GOAL_METRICS", "GoalMetric", &GOAL_METRICS);
    names("GOAL_PERIODS", "GoalPeriod", &GOAL_PERIODS);
    write!(
        out,
        "\n/** What a solid skill needs. The score is in percent. */\nexport const SOLID = {{ exercises: {}, rightDays: {}, score: {} }} as const;\n",
        mastery::EXERCISES, mastery::RIGHT_DAYS, mastery::SCORE,
    )
    .unwrap();
    write!(
        out,
        "\n/** The resource of the logs from quizzes. The first such log makes it. */\nexport const QUIZZES_ID = '{}';\n",
        resources::QUIZZES_ID,
    )
    .unwrap();
    // JSON has no large integers, and all numbers here are small.
    let config = Config::new().with_large_int("number");
    macro_rules! add {
        ($($type:ty),* $(,)?) => {$(
            let docs = <$type>::docs().unwrap_or_default();
            write!(out, "\n{}export {}\n", comment(&docs, ""), lines(&<$type>::decl(&config))).unwrap();
        )*};
    }
    add!(
        Pages, Place, Outcome, Origin, Source, TriedCounts, TopicView, Known, SkillState, SkillView, TargetView, SkillSection, NextSkill, NextSkills, ExerciseCounts, LengthView, ResourceView, SectionView,
        SectionMatch, ResourceDetail, AddedSection, SectionName, TopicResource, TopicDetail, PhotoView, ExerciseFields, ExerciseView, CardView, UntriedExercise, PracticeExercise, PracticeList, AttemptView, ExerciseDetail, AddedAttempt, DueDay, ReviewList, SettingsView, LogRow, LogResource,
        LogView, LogPage, StatsTotals, StatsDay, TopicStats, ResourceStats, WeakSection, CauseStats, HourStats, HardExercise, NeglectedTopic, StemStats, UpdatedLogs, DeletedLogs, DeletedLogView, RestoredLogs, BackupTry, BackupLog, BackupLogView, TopicChange, SkillChange, ResourceChange, SectionChange, PlaceInput, ExerciseInput, ExerciseChange,
        LogRowInput, LogChange, LogsChange, CardChange, NewAttempt, FirstAttempt, AttemptChange, SettingsChange,
        InsightMonth, WrappedDay, WrappedMonth, WrappedLevel, WrappedFinished, StemWrapped, GoalDates, GoalView, GoalChange,
    );
    out
}

#[test]
fn the_frontend_has_the_types_of_the_routes() {
    let file = Path::new(env!("CARGO_MANIFEST_DIR")).join("../Frontend/src/stem/types.ts");
    let types = typescript();
    if std::env::var_os("UPDATE_TYPES").is_some() {
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        std::fs::write(&file, &types).unwrap();
    }
    // Git on Windows can write the file with other line endings.
    let saved = std::fs::read_to_string(&file).unwrap_or_default().replace("\r\n", "\n");
    assert!(saved == types, "Frontend/src/stem/types.ts is old. Run: UPDATE_TYPES=1 cargo test contract");
}

async fn call(app: &Router, method: &str, path: &str, body: impl Serialize) -> Value {
    let body = Body::from(serde_json::to_string(&body).unwrap());
    let request = Request::builder().method(method).uri(path).header("content-type", "application/json");
    let response = app.clone().oneshot(request.body(body).unwrap()).await.unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let answer: Value = serde_json::from_slice(&bytes).unwrap_or_default();
    assert!(status.is_success(), "{method} {path}: {status} {answer}");
    answer
}

/// Checks that an answer has each field of the request. A wrong name in a request type fails here,
/// because the routes ignore names that they do not know.
fn has(answer: &Value, request: &impl Serialize, except: &[&str]) {
    for (name, value) in serde_json::to_value(request).unwrap().as_object().unwrap() {
        if !except.contains(&name.as_str()) {
            assert!(!value.is_null(), "give {name} a value");
            // The answer can write 2.0 as 2.
            let same = answer[name] == *value || (value.is_f64() && answer[name].as_f64() == value.as_f64());
            assert!(same, "{name}: {} is not {value}", answer[name]);
        }
    }
}

fn text(value: &str) -> Option<String> {
    Some(value.into())
}

#[tokio::test]
async fn the_routes_read_all_fields_of_the_request_types() {
    let app: Router = router(Stem::new(Store::in_memory().unwrap()));
    let id = |answer: &Value| answer["_id"].as_str().unwrap().to_string();
    let subjects = call(&app, "GET", "/topics", json!({})).await;
    let (first, second) = (id(&subjects[0]), id(&subjects[1]));

    let topic = TopicChange {
        name: text("Sets"),
        parents: Some(vec![first.clone()]),
        color: text("#123456"),
        order: Some(77),
        archived: Some(true),
    };
    let answer = call(&app, "POST", "/topics", &topic).await;
    has(&answer, &topic, &[]);

    let skills = call(&app, "GET", "/skills", json!({})).await;
    let (skill, need) = (id(&skills[0]), id(&skills[1]));
    let change = SkillChange { needs: Some(vec![need]), known: Some(true) };
    let answer = call(&app, "PATCH", &format!("/skills/{skill}"), &change).await;
    has(&answer[0], &change, &["known"]);
    assert_eq!(answer[0]["known"], "marked");

    let resource = ResourceChange {
        kind: text("course"),
        title: text("Title"),
        authors: Some(vec!["Author".into()]),
        link: text("https://example.com/a"),
        image: text("https://example.com/b"),
        length: Some(LengthView { unit: "lectures".into(), total: 12 }),
        language: text("zh"),
        topics: Some(vec![first.clone()]),
        level: Some(4),
        status: text("paused"),
    };
    let answer = call(&app, "POST", "/resources", &resource).await;
    has(&answer, &resource, &[]);
    let book = id(&answer);

    let chapter = SectionChange { name: text("1"), ..Default::default() };
    let chapter = call(&app, "POST", &format!("/resources/{book}/sections"), json!({ "name": chapter.name })).await;
    let section = SectionChange {
        name: text("1.1"),
        parent: chapter["sectionId"].as_str().map(String::from),
        topics: Some(vec![second.clone()]),
        pages: Some(Pages { from: 3, to: 9 }),
        exercise_count: Some(20),
        ranges: Some(BTreeMap::from([(second.clone(), Pages { from: 1, to: 12 })])),
        status: text("done"),
    };
    let answer = call(&app, "POST", &format!("/resources/{book}/sections"), &section).await;
    has(&answer["sections"][1], &section, &[]);
    let section = answer["sectionId"].as_str().unwrap().to_string();

    let place = |number| PlaceInput { resource_id: Some(book.clone()), section_id: Some(section.clone()), number, text: None };
    let fields = |number, note: &str| ExerciseInput {
        r#where: Some(place(Some(number))),
        topics: Some(vec![first.clone(), second.clone()]),
        difficulty: Some(5),
        shares: Some(BTreeMap::from([(first.clone(), 70.0), (second.clone(), 30.0)])),
        unsure: Some(true),
        retired: Some(true),
        note: text(note),
        problem: text("What is the sum of the first ten squares?"),
    };
    let row = |number| LogRowInput {
        result: Some(Outcome::Wrong),
        seconds: Some(240),
        cause: text("concept"),
        fields: fields(number, "note"),
        ..Default::default()
    };
    let log = LogChange {
        date: text("2026-12-01T10:00:00.000Z"),
        started_at: text("2026-12-01T08:00:00.000Z"),
        ended_at: text("2026-12-01T09:45:00.000Z"),
        day_only: Some(false),
        resource_id: Some(book.clone()),
        sections: Some(vec![section.clone()]),
        done_sections: Some(vec![section.clone()]),
        topics: Some(vec![first.clone()]),
        minutes: Some(90.0),
        pages: Some(Pages { from: 3, to: 5 }),
        page_count: None,
        units: Some(2),
        note: text("log"),
        exercises: Some(vec![row(1), row(2)]),
    };
    let answer = call(&app, "POST", "/logs", &log).await;
    has(&answer, &log, &["pageCount", "exercises", "doneSections"]);
    let rows = answer["exercises"].as_array().unwrap();
    has(&rows[0], &row(1), &["attemptId", "exerciseId"]);
    let log_path = format!("/logs/{}", id(&answer));

    // The rows by their IDs, and the page count, which excludes a page range.
    let ids = |name: &str, index: usize| rows[index][name].as_str().map(String::from);
    let by_attempt = LogRowInput { attempt_id: ids("attemptId", 0), result: Some(Outcome::Right), ..Default::default() };
    let by_exercise = LogRowInput { exercise_id: ids("exerciseId", 1), result: Some(Outcome::Right), ..Default::default() };
    let strip = |value: Value| -> Value {
        value.as_object().unwrap().iter().filter(|(_, value)| !value.is_null()).map(|(name, value)| (name.clone(), value.clone())).collect()
    };
    let new_rows: Vec<Value> = [by_attempt, by_exercise].iter().map(|row| strip(json!(row))).collect();
    let change = json!({ "pages": null, "pageCount": 7, "exercises": new_rows });
    let answer = call(&app, "PATCH", &log_path, &change).await;
    has(&answer, &LogChange { page_count: Some(7), ..Default::default() }, &[
        "startedAt", "endedAt", "dayOnly", "date", "resourceId", "sections", "doneSections", "topics", "minutes", "pages", "units", "note", "exercises",
    ]);
    assert_eq!((&answer["exercises"][0]["attemptId"], &answer["exercises"][0]["result"]), (&rows[0]["attemptId"], &json!("right")));
    assert_eq!(answer["exercises"][1]["exerciseId"], rows[1]["exerciseId"]);

    let many = LogsChange { date: text("2026-12-02T10:00:00.000Z"), day_only: Some(true), add_topics: Some(vec![second.clone()]) };
    call(&app, "PATCH", "/logs/bulk", json!({ "ids": [id(&answer)], "updates": many })).await;
    let answer = call(&app, "GET", &log_path, json!({})).await;
    assert_eq!((&answer["date"], &answer["topics"]), (&json!(many.date), &json!([first, second])));
    assert_eq!((&answer["dayOnly"], &answer["startedAt"]), (&json!(true), &json!(null)), "the moments belong to the old date");

    let exercise = rows[0]["exerciseId"].as_str().unwrap();
    let attempt = NewAttempt { result: Outcome::Wrong, seconds: Some(61), cause: text("calculation"), date: text("2026-12-03T10:00:00.000Z") };
    let answer = call(&app, "POST", &format!("/exercises/{exercise}/attempts"), &attempt).await;
    has(&answer["attempts"][1], &attempt, &[]);
    let change = AttemptChange { result: Some(Outcome::Wrong), seconds: Some(62), cause: text("misread") };
    let path = format!("/attempts/{}", answer["attempts"][1]["_id"].as_str().unwrap());
    has(&call(&app, "PATCH", &path, &change).await["attempts"][1], &change, &[]);

    let attempt = NewAttempt { result: Outcome::Wrong, seconds: Some(63), cause: text("concept"), date: text("2026-12-04T10:00:00.000Z") };
    let first_try = FirstAttempt { r#where: place(Some(12)), attempt };
    let answer = call(&app, "POST", "/exercises", &first_try).await;
    has(&answer, &first_try, &["result", "seconds", "cause", "date"]);
    has(&answer["attempts"][0], &first_try.attempt, &[]);

    let card = CardChange { question: text("Sum of angles"), answer: text("180"), topics: Some(vec![first.clone()]), retired: None };
    let answer = call(&app, "POST", "/cards", &card).await;
    has(&answer, &card, &["retired"]);
    let card = CardChange { question: text("Angles"), answer: text("360"), topics: Some(vec![second.clone()]), retired: Some(true) };
    has(&call(&app, "PATCH", &format!("/cards/{}", id(&answer)), &card).await, &card, &[]);

    let change = SettingsChange { desired_retention: Some(0.85) };
    has(&call(&app, "PATCH", "/settings", &change).await, &change, &[]);

    let goal = GoalChange { metric: text("exercises"), period: text("weekly"), topic: Some(first.clone()), target: Some(40), ..Default::default() };
    has(&call(&app, "POST", "/goals", &goal).await, &goal, &["resource", "start", "end"]);
    let (start, end) = (text("2026-01-01"), text("2035-01-01"));
    let goal = GoalChange { metric: text("minutes"), period: text("dated"), topic: Some(first.clone()), resource: Some(book.clone()), start, end, target: Some(90) };
    let answer = call(&app, "POST", "/goals", &goal).await;
    has(&answer, &goal, &["topic", "start", "end"]);
    has(&answer["dates"], &goal, &["metric", "period", "topic", "resource", "target"]);

    // Number 2 exists, so only `join` lets this pass.
    let change = ExerciseChange { fields: fields(2, "changed"), join: Some(true) };
    let answer = call(&app, "PATCH", &format!("/exercises/{exercise}"), &change).await;
    assert_eq!((&answer["_id"], &answer["tries"]), (&rows[1]["exerciseId"], &json!(3)));
    let change = ExerciseChange { fields: fields(9, "changed"), join: None };
    let answer = call(&app, "PATCH", &format!("/exercises/{}", id(&answer)), &change).await;
    has(&answer, &change, &["join"]);
}

/// The text of a place, which excludes a number.
#[tokio::test]
async fn the_routes_read_the_text_of_a_place() {
    let app: Router = router(Stem::new(Store::in_memory().unwrap()));
    let topics = call(&app, "GET", "/topics", json!({})).await;
    let place = PlaceInput { text: text("Question 4"), ..Default::default() };
    let row = json!({ "where": place, "topics": [topics[0]["_id"]], "difficulty": 1, "result": "wrong" });
    let answer = call(&app, "POST", "/logs", json!({ "exercises": [row] })).await;
    assert_eq!(answer["exercises"][0]["where"]["text"], "Question 4");
}
