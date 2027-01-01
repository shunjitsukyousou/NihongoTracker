//! Compares titles of the live sources with the results of the TypeScript server.
use crate::common::sources::Sources;
use nihongotracker::media::release_year;
use nihongotracker::sources::{anilist, google_books, igdb, jiten, tvmaze, vndb, youtube};
use nihongotracker::title_match::Wanted;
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

/// The TypeScript server did not know the original language of a title, and it saved no year for the
/// manga and the light novels of AniList.
fn check(found: &Value, expected: &Value) {
    let mut found = found.clone();
    let titles = if found.is_array() { found.as_array_mut().unwrap().iter_mut().collect() } else { vec![&mut found] };
    for title in titles.into_iter().filter_map(Value::as_object_mut) {
        title.remove("originalLanguage");
        if title.get("type").is_some_and(|kind| kind == "manga" || kind == "light-novel") {
            title.remove("releaseYear");
        }
    }
    assert_eq!(plain(&found), plain(expected));
}

#[test]
fn reads_the_original_language() {
    let language = |media: Value| media["originalLanguage"].as_str().map(String::from);
    let country = |code: &str| language(anilist::convert(&json!({ "id": 1, "countryOfOrigin": code })));
    let found = ["JP", "CN", "TW", "KR", "US"].map(country);
    assert_eq!(found.each_ref().map(Option::as_deref), [Some("ja"), Some("zh"), Some("zh"), Some("ko"), None]);
    let vn = |code: &str| language(vndb::convert(&json!({ "id": "v1", "olang": code }), false));
    let found = ["ja", "zh-Hans", "pt-br"].map(vn);
    assert_eq!(found.each_ref().map(Option::as_deref), [Some("ja"), Some("zh"), Some("pt")]);
    let show = |name: Value| language(tvmaze::convert(&json!({ "id": 1, "name": "x", "language": name })));
    let found = [json!("Mandarin"), json!("Korean"), json!("Klingon"), Value::Null].map(show);
    assert_eq!(found.each_ref().map(Option::as_deref), [Some("zh"), Some("ko"), None, None]);
    let book = json!({ "id": "a", "volumeInfo": { "title": "活着", "language": "zh-CN" } });
    assert_eq!(language(google_books::convert(&book).unwrap()).as_deref(), Some("zh"));
    assert_eq!(language(jiten::convert(&json!({ "deckId": 1, "originalTitle": "猫" }), "book")).as_deref(), Some("ja"));
}

#[test]
fn scores_are_the_same() {
    for row in rows("scores") {
        let found = Wanted::new(row[0].as_str().unwrap()).score(row[1].as_array().unwrap().iter().filter_map(Value::as_str));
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
    let japanese_game: fn(&Value) -> Option<Value> = |game| igdb::convert_for(game, &["ja".into()]);
    for (name, convert) in [("googleBooks", google_books::convert as fn(&Value) -> Option<Value>), ("igdb", japanese_game)] {
        let row = &rows(name)[0];
        check(&row["items"].as_array().unwrap().iter().filter_map(convert).collect(), &row["found"]);
    }
}

#[test]
fn reads_the_release_year() {
    let found = |media: Value| release_year(&anilist::convert(&media));
    assert_eq!(found(json!({ "id": 1, "type": "MANGA", "format": "MANGA", "startDate": { "year": 1997, "month": 7 } })), Some(1997));
    assert_eq!(found(json!({ "id": 1, "type": "MANGA", "format": "NOVEL", "startDate": { "year": null } })), None);
    assert_eq!(found(json!({ "id": 1, "type": "ANIME", "format": "TV", "startDate": { "year": 2011 } })), Some(2011));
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

#[tokio::test]
async fn checks_each_source() {
    let (sources, mut config) = Sources::start().await;
    config.google_books_key = None;
    let app = crate::common::server_with(nihongotracker::store::Store::in_memory().unwrap(), config);
    let states = async || {
        let list = crate::common::get(&app, "/media/sources/check").await;
        let list: Vec<(String, String)> = list
            .as_array()
            .unwrap()
            .iter()
            .map(|source| (source["name"].as_str().unwrap().into(), source["state"].as_str().unwrap().into()))
            .collect();
        list
    };
    let expect = |state: &str| {
        ["AniList", "VNDB", "Jiten", "TVmaze", "MangaUpdates", "Open Library", "Google Books", "IGDB", "YouTube"]
            .map(|name| (name.to_string(), if ["Google Books", "IGDB"].contains(&name) { "off".into() } else { state.to_string() }))
            .to_vec()
    };
    assert_eq!(states().await, expect("ok"));
    sources.set_down(true);
    assert_eq!(states().await, expect("failed"));
}
