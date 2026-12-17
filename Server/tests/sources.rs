//! Compares titles of the live sources with the results of the TypeScript server.
use nihongotracker::sources::{anilist, google_books, igdb, jiten, tvmaze, vndb, youtube};
use nihongotracker::title_match::score;
use serde_json::{json, Value};

fn rows(name: &str) -> Vec<Value> {
    let data: Value = serde_json::from_str(include_str!("fixtures/media.json")).unwrap();
    data[name].as_array().unwrap().clone()
}

/// The TypeScript server stores missing fields as null, and whole numbers have no type in JSON.
fn plain(value: &Value) -> Value {
    match value {
        Value::Object(fields) => {
            fields.iter().filter(|(_, value)| !value.is_null()).map(|(name, value)| (name.clone(), plain(value))).collect()
        }
        Value::Array(items) => items.iter().map(plain).collect(),
        Value::Number(number) => json!(number.as_f64()),
        value => value.clone(),
    }
}

fn check(found: &Value, expected: &Value) {
    assert_eq!(plain(found), plain(expected));
}

#[test]
fn scores_are_the_same() {
    for row in rows("scores") {
        let found = score(row[0].as_str().unwrap(), row[1].as_array().unwrap().iter().filter_map(Value::as_str));
        assert!((found - row[2].as_f64().unwrap()).abs() < 1e-9, "{row}: {found}");
    }
}

#[test]
fn titles_are_the_same() {
    rows("anilist").iter().for_each(|row| check(&anilist::convert(&row[0]), &row[1]));
    rows("jiten").iter().for_each(|row| check(&jiten::convert(&row[0], row[1].as_str().unwrap()), &row[2]));
    rows("tvmaze").iter().for_each(|row| check(&tvmaze::convert(&row[0]), &row[1]));
    rows("vndb").iter().for_each(|row| check(&vndb::convert(&row[0], row[1] == true), &row[2]));
    for row in rows("characters") {
        check(&json!(vndb::convert_character(&row[0], row[1].as_str().unwrap())), &row[2]);
    }
    for (name, convert) in [("googleBooks", google_books::convert as fn(&Value) -> Option<Value>), ("igdb", igdb::convert)] {
        let row = &rows(name)[0];
        check(&row["items"].as_array().unwrap().iter().filter_map(convert).collect(), &row["found"]);
    }
}

#[test]
fn reads_youtube_addresses() {
    let id = Some("dQw4w9WgXcQ".to_string());
    for address in [
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3", "youtu.be/dQw4w9WgXcQ?si=x", "m.youtube.com/shorts/dQw4w9WgXcQ",
        "https://youtube.com/live/dQw4w9WgXcQ",
    ] {
        assert_eq!(youtube::video_id(address), id, "{address}");
    }
    for address in ["https://notyoutube.com/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/watch?v=short", "", "猫"] {
        assert_eq!(youtube::video_id(address), None, "{address}");
    }
    assert_eq!(youtube::playlist_id("https://www.youtube.com/playlist?list=PL123").as_deref(), Some("PL123"));
}
