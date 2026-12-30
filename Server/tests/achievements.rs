//! The achievements, which the server computes from the logs.
use std::collections::BTreeSet;

use crate::common::{add, app_with, call, get, new_server};
use axum::Router;
use chrono::{Days, NaiveDate, Utc};
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::sources::Config;
use nihongotracker::store::{Change, Store};
use serde_json::{json, Value};

async fn log(app: &Router, kind: &str, date: &str, minutes: i64) {
    add(app, json!({ "type": kind, "time": minutes, "description": "text", "date": date })).await;
}

/// Logs of an hour on some days in a row.
async fn days(app: &Router, first: &str, count: u64) {
    let first: NaiveDate = first.parse().unwrap();
    for day in first.iter_days().take(count as usize) {
        log(app, "reading", &format!("{day}T12:00:00Z"), 60).await;
    }
}

async fn achievement(app: &Router, key: &str) -> Value {
    let all = get(app, "/achievements").await;
    all.as_array().unwrap().iter().find(|achievement| achievement["key"] == key).unwrap().clone()
}

/// The day of an unlock, and nothing for a locked one.
async fn day_of(app: &Router, key: &str) -> Option<String> {
    achievement(app, key).await["unlockedAt"].as_str().map(|date| date[..10].to_string())
}

#[tokio::test]
async fn has_a_text_for_each_achievement() {
    let app = new_server();
    let all = get(&app, "/achievements").await;
    let all = all.as_array().unwrap();
    assert!(all.iter().all(|achievement| achievement["isEarned"] == false && achievement["progress"] == 0.0));

    let file = concat!(env!("CARGO_MANIFEST_DIR"), "/../Frontend/src/text/achievements.json");
    let texts: Value = serde_json::from_str(&std::fs::read_to_string(file).unwrap()).unwrap();
    let keys: Vec<&str> = all.iter().map(|achievement| achievement["key"].as_str().unwrap()).collect();
    let known: BTreeSet<&str> = keys.iter().copied().collect();
    assert_eq!(keys.len(), known.len(), "each key is there once");
    assert_eq!(known, texts.as_object().unwrap().keys().map(String::as_str).collect());
    for achievement in all.iter().filter(|achievement| achievement["rarity"] == "secret") {
        let text = &texts[achievement["key"].as_str().unwrap()];
        assert!(text["hint"].is_string() && text["fullDescription"].is_string(), "{achievement}");
    }
}

#[tokio::test]
async fn unlocks_on_the_day_of_the_log() {
    let app = new_server();
    days(&app, "2026-01-01", 10).await;
    for (key, day) in [
        ("first_log", Some("2026-01-01")),
        ("new_year", Some("2026-01-01")),
        ("streak_3", Some("2026-01-03")),
        ("week_1h_7days", Some("2026-01-07")),
        ("hours_10", Some("2026-01-10")),
        ("weekend_warrior", None),
        ("streak_14", None),
    ] {
        assert_eq!(day_of(&app, key).await.as_deref(), day, "{key}");
    }
    let streak = achievement(&app, "streak_14").await;
    assert_eq!((&streak["progress"], &streak["goal"], &streak["isEarned"]), (&json!(10.0), &json!(14.0), &json!(false)));
    assert_eq!(achievement(&app, "secret_long_streak").await["progress"], 0.0, "a locked secret tells nothing");

    // A log without a date counts, but it has no day.
    let undated = json!({ "type": "vn", "time": 6000, "description": "text", "unknownDate": true, "date": "2026-02-01T12:00:00Z" });
    add(&app, undated).await;
    let hours = achievement(&app, "hours_100").await;
    assert_eq!((&hours["isEarned"], &hours["unlockedAt"]), (&json!(true), &Value::Null));
    assert_eq!(achievement(&app, "day_2h").await["isEarned"], false);
}

#[tokio::test]
async fn finds_streaks_after_a_break() {
    let app = new_server();
    days(&app, "2026-01-05", 5).await;
    assert_eq!(day_of(&app, "secret_loyal").await, None, "the first streak has no break before it");
    days(&app, "2026-02-02", 15).await;
    assert_eq!(day_of(&app, "secret_loyal").await.as_deref(), Some("2026-02-08"));
    assert_eq!(day_of(&app, "secret_phoenix").await.as_deref(), Some("2026-02-15"));
    days(&app, "2026-02-17", 40).await;
    assert_eq!(day_of(&app, "weekend_warrior").await.as_deref(), Some("2026-03-01"));
    assert_eq!(day_of(&app, "full_immersion_month").await, None, "February 1 has no log");
    log(&app, "reading", "2026-02-01T12:00:00Z", 5).await;
    assert_eq!(day_of(&app, "full_immersion_month").await.as_deref(), Some("2026-02-28"));
}

#[tokio::test]
async fn reads_the_time_of_day_and_the_types() {
    let app = new_server();
    for day in 1..=14 {
        // The hours differ, but each log starts between 1:00 and 3:00.
        let hour = 1 + day % 2;
        log(&app, "audio", &format!("2026-03-{day:02}T{hour:02}:30:00Z"), 20).await;
    }
    assert_eq!(day_of(&app, "night_owl").await.as_deref(), Some("2026-03-10"));
    assert_eq!(day_of(&app, "clockwork").await.as_deref(), Some("2026-03-14"));
    assert_eq!(day_of(&app, "early_bird").await, None);

    for kind in ["reading", "video", "manga"] {
        log(&app, kind, "2026-03-20T12:00:00Z", 10).await;
    }
    assert_eq!(day_of(&app, "media_types_3_week").await.as_deref(), Some("2026-03-20"));
    assert_eq!(day_of(&app, "media_types_4_week").await.as_deref(), Some("2026-03-20"), "the audio of the 14th is in the same week");
    assert_eq!(day_of(&app, "secret_floor_lava").await, None);
    log(&app, "anki", "2026-03-20T12:00:00Z", 10).await;
    assert_eq!(day_of(&app, "secret_floor_lava").await, None, "flashcards are no media");
}

#[tokio::test]
async fn reads_the_dates_of_a_title() {
    let state = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
    let app = router(state.clone(), None);
    let watch = |day: &str| {
        let data = json!({ "contentTitleNative": "猫" });
        json!({ "type": "anime", "mediaId": "1", "mediaData": data, "time": 60, "episodes": 2, "date": format!("{day}T12:00:00Z") })
    };
    add(&app, watch("2026-04-02")).await;
    let mut anime = state.store().title("1", "anime").cloned().unwrap();
    anime["airingStartDate"] = json!("2026-01-05T00:00:00.000Z");
    anime["airingEndDate"] = json!("2026-03-25T23:59:59.999Z");
    state.store().apply(vec![Change::PutMedia(anime)]).unwrap();
    assert_eq!(day_of(&app, "currently_airing").await, None);
    add(&app, watch("2026-03-25")).await;
    assert_eq!(day_of(&app, "currently_airing").await.as_deref(), Some("2026-03-25"));
    assert_eq!(achievement(&app, "anime_episodes_12").await["progress"], 4.0);
    assert_eq!(achievement(&app, "titles_5").await["progress"], 1.0);
}

#[tokio::test]
async fn counts_the_other_achievements() {
    let app = new_server();
    days(&app, "2026-01-01", 30).await;
    let all = get(&app, "/achievements").await;
    let earned = all.as_array().unwrap().iter().filter(|achievement| achievement["isEarned"] == true).count();
    let ten = achievement(&app, "achievements_10").await;
    assert_eq!(ten["isEarned"], true);
    assert_eq!(achievement(&app, "achievements_100").await["progress"].as_f64().unwrap() as usize, earned);
    assert!(day_of(&app, "achievements_10").await > day_of(&app, "first_log").await);
}

#[tokio::test]
async fn celebrates_only_new_ones() {
    let app = new_server();
    let check = || async {
        let (_, found) = call(&app, "POST", "/study/rewards", json!({})).await;
        let achievements = found.as_array().unwrap().iter().filter(|reward| reward["kind"] == "achievement");
        // The test saves its logs at once, and the hour decides if yesterday is live.
        let keys = achievements.map(|reward| reward["key"].as_str().unwrap().to_string());
        keys.filter(|key| key != "secret_speedrunner").collect::<Vec<_>>()
    };
    let today = Utc::now().date_naive();
    let on = |days_ago: u64| format!("{}T12:00:00Z", today - Days::new(days_ago));
    log(&app, "reading", &on(1), 30).await;
    assert!(check().await.is_empty(), "the ones of before the first check are no news");

    log(&app, "reading", &on(1), 120).await;
    assert_eq!(check().await, ["day_2h"]);
    assert!(check().await.is_empty());
    log(&app, "video", &on(100), 60 * 10).await;
    assert!(check().await.is_empty(), "an old log unlocks quietly");
    assert_eq!(achievement(&app, "marathon_day").await["isEarned"], true);
}

#[tokio::test]
async fn shows_unlocked_ones_in_other_places() {
    let app = new_server();
    days(&app, "2026-01-01", 3).await;
    let title = |key: &str| call(&app, "PATCH", "/users/me/customization", json!({ "equippedTitle": key }));
    assert_eq!(title("streak_7").await.0, 403);
    assert_eq!(title("streak_3").await.1["customization"]["equippedTitle"], "streak_3");
    let titles = get(&app, "/users/me/customization").await["options"]["titles"].clone();
    assert!(titles.as_array().unwrap().contains(&json!("streak_3")));
    assert_eq!(title("").await.1["customization"]["equippedTitle"], "");

    let earned = titles.as_array().unwrap().len();
    let compare = "aStart=2026-01-01&aEnd=2026-01-31&bStart=2025-01-01&bEnd=2025-01-31";
    let both = get(&app, &format!("/insights/compare?{compare}")).await;
    assert_eq!((&both["a"]["achievements"], &both["b"]["achievements"]), (&json!(earned), &json!(0)));
    let one = get(&app, &format!("/insights/compare?{compare}&language=ja")).await;
    assert_eq!(one["a"]["achievements"], Value::Null, "achievements count all languages");
    assert_eq!(get(&app, "/users/learner/wrapped?year=2026").await["achievementsUnlocked"], earned);
}

#[cfg(feature = "stem")]
#[tokio::test]
async fn counts_stem_for_the_level_and_the_xp() {
    let app = new_server();
    let topics = get(&app, "/stem/topics").await;
    let algebra = topics.as_array().unwrap().iter().find(|topic| topic["name"] == "Algebra").unwrap()["_id"].clone();
    let row = json!({ "topics": [algebra], "difficulty": 5, "result": "right" });
    assert_eq!(call(&app, "POST", "/stem/logs", json!({ "exercises": [row] })).await.0, 201);
    let xp = get(&app, "/levels").await["stem"]["xp"].as_f64().unwrap();
    assert!(xp >= 1.0, "{xp}");
    assert_eq!(achievement(&app, "xp_1000").await["progress"], json!(xp.floor()));
    assert_eq!(achievement(&app, "first_log").await["isEarned"], false, "the others count only the languages");
}

const MATH: &str = "57e000000000000000000000";

/// The report of a quiz on a day of March, with one letter for each question: `r` is right at the first
/// try, `R` is right later, and `x` is missed. Each question has the same card in all quizzes.
async fn quiz(app: &Router, day: u32, channel: &str, letters: &str, test: Option<usize>) {
    let answer = |(index, letter): (usize, char)| {
        json!({ "deckId": MATH, "question": format!("{index}"), "answer": "x", "note": "", "typed": "x",
            "right": letter != 'x', "tries": if letter == 'r' { 1 } else { 2 }, "seconds": 2.5 })
    };
    let answers: Vec<Value> = letters.chars().enumerate().map(answer).collect();
    let mut body = json!({ "channel": channel, "title": "Words", "answers": answers,
        "startedAt": format!("2026-03-{day:02}T12:00:00Z"), "endedAt": format!("2026-03-{day:02}T12:05:00Z") });
    if let Some(total) = test {
        body["kind"] = json!("test");
        body["decks"] = json!([MATH]);
        body["total"] = json!(total);
    }
    let (status, report) = call(app, "POST", "/quiz/reports", body).await;
    assert_eq!(status, 201, "{report}");
}

#[tokio::test]
async fn unlocks_from_the_quizzes_of_all_channels() {
    let app = new_server();
    let progress = |key: &'static str| {
        let app = app.clone();
        async move { achievement(&app, key).await["progress"].as_f64().unwrap() }
    };
    quiz(&app, 1, "ja", "x", None).await;
    assert_eq!(progress("quizzes_1").await, 0.0, "a stop at the first question is no quiz");
    quiz(&app, 2, "ja", &"r".repeat(20), None).await;
    quiz(&app, 3, MATH, &"R".repeat(12), None).await;
    quiz(&app, 4, "ja", "rrrrr", None).await;
    assert_eq!(day_of(&app, "quizzes_1").await.as_deref(), Some("2026-03-02"));
    assert_eq!(day_of(&app, "quiz_perfect_1").await.as_deref(), Some("2026-03-02"));
    assert_eq!(day_of(&app, "quiz_fast_20").await.as_deref(), Some("2026-03-02"));
    assert_eq!((progress("quiz_perfect_25").await, progress("quiz_row_50").await), (1.0, 37.0), "short or slow quizzes are not flawless");
    assert_eq!(progress("quiz_learned_10").await, 1.0, "the card of the first quiz");
    assert_eq!(progress("quiz_days_7").await, 4.0);
    assert_eq!(day_of(&app, "quiz_both_sides").await, None);
    quiz(&app, 4, MATH, "r", None).await;
    assert_eq!(day_of(&app, "quiz_both_sides").await.as_deref(), Some("2026-03-04"));

    // Two failed tests, one of them a stop, and then a pass with full marks.
    quiz(&app, 5, "ja", &"r".repeat(15), Some(20)).await;
    quiz(&app, 6, "ja", "rrrrrrrrxx", Some(20)).await;
    assert_eq!((progress("tests_1").await, day_of(&app, "secret_third_try").await), (0.0, None));
    quiz(&app, 7, "ja", &"r".repeat(20), Some(20)).await;
    for key in ["tests_1", "test_full_marks", "secret_third_try"] {
        assert_eq!(day_of(&app, key).await.as_deref(), Some("2026-03-07"), "{key}");
    }
}

#[tokio::test]
async fn counts_each_finished_conquest_once() {
    let app = new_server();
    let conquest = async |minute: u32, round: &str, before: usize, first_tries: usize, total: usize| {
        let answers: Vec<Value> = (0..first_tries)
            .map(|index| json!({ "deckId": MATH, "question": format!("{index}"), "answer": "x", "note": "", "typed": "x", "right": true, "tries": 1, "seconds": 5 }))
            .collect();
        let body = json!({ "channel": "ja", "title": "Words", "answers": answers, "kind": "conquest", "decks": [MATH],
            "round": round, "conquered": before, "total": total,
            "startedAt": format!("2026-03-01T12:{minute:02}:00Z"), "endedAt": format!("2026-03-01T12:{minute:02}:30Z") });
        assert_eq!(call(&app, "POST", "/quiz/reports", body).await.0, 201);
        achievement(&app, "conquest_10").await["progress"].as_f64().unwrap()
    };
    assert_eq!(conquest(1, "a", 0, 10, 10).await, 0.0, "too few cards");
    assert_eq!(conquest(2, "b", 0, 15, 20).await, 0.0);
    assert_eq!(conquest(3, "b", 15, 5, 20).await, 1.0);
    assert_eq!(conquest(4, "b", 20, 2, 22).await, 1.0, "new cards of the same round");
    assert_eq!(conquest(5, "c", 0, 22, 22).await, 2.0);
}
