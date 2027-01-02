//! All tests of the server in one program, because the linker takes most of the time after a change.
//! Only `stem.rs` is a program of its own, because it changes the environment.
mod accounts;
mod achievements;
mod anilist_browse;
mod anki;
mod anki_log;
mod api;
mod breaks;
mod bring_back;
mod challenges;
mod common;
mod covers;
mod current_media;
mod deleted_logs;
mod discovery;
mod favorite_characters;
mod favorite_makers;
mod filled_lists;
mod forecasts;
mod game_pictures;
mod genres;
mod kept_answers;
mod kept_covers;
mod known_words;
mod languages;
mod log_check;
mod log_times;
mod makers;
mod media;
mod move_logs;
mod nicknames;
mod note_pages;
mod own_titles;
mod page_links;
mod programs;
mod quiz_anki;
mod quizzes;
mod release_alerts;
mod releases;
mod reading_titles;
mod repeats;
mod rewards;
mod rules;
mod saved_lines;
mod series;
mod settings_file;
mod slow_down;
mod small_window;
mod sources;
mod story;
mod study_day;
mod texthooker;
mod timetable;
mod title_update;
mod today_goals;
mod tracks;
mod transfer;
mod undated_logs;
mod up_next;
mod uploads;
mod vn_browse;
mod vn_routes;
mod whats_new;
mod years;

/// Cargo ignores a test file that has no `mod` line here.
#[test]
fn runs_each_test_file() {
    let main = include_str!("main.rs");
    for entry in std::fs::read_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/tests")).unwrap() {
        let name = entry.unwrap().file_name().into_string().unwrap();
        let Some(name) = name.strip_suffix(".rs") else { continue };
        let runs = ["main", "stem"].contains(&name) || main.lines().any(|line| line == format!("mod {name};"));
        assert!(runs, "add `mod {name};` to tests/main.rs");
    }
}
