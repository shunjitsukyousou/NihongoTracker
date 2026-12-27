//! The release years of the titles.
use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::store::{Change, Store};
use serde_json::json;

use crate::common::sources::Sources;
use crate::common::{add, app_with, call, get, new_server};

const PATH: &str = "/users/learner/releases";

#[tokio::test]
async fn counts_the_titles_and_their_time_by_year() {
    let app = new_server();
    let book = |id: &str, year: &str, time: i64, language: &str| {
        let data = json!({ "contentTitleNative": id, "publishedDate": year });
        json!({ "type": "book", "time": time, "mediaId": id, "mediaData": data, "language": language })
    };
    for log in [book("b1", "2001-05", 60, "ja"), book("b1", "2001-05", 30, "ja"), book("b2", "2001", 20, "zh"), book("b3", "", 5, "ja")] {
        add(&app, log).await;
    }
    // A log without a title and a channel have no release.
    add(&app, json!({ "type": "book", "time": 500, "description": "x" })).await;
    add(&app, json!({ "type": "video", "time": 500, "mediaId": "UC1", "mediaData": { "contentTitleNative": "x" } })).await;
    // A finished title counts without a log too, and a planned one does not.
    for (id, completed) in [("b4", true), ("b5", false)] {
        let data = json!({ "contentTitleNative": id, "publishedDate": "1999" });
        let status = if completed { "completed" } else { "planning" };
        let body = json!({ "mediaId": id, "type": "book", "status": status, "mediaData": data });
        assert_eq!(call(&app, "POST", "/users/media/status", body).await.0, 200);
    }
    let report = get(&app, PATH).await;
    let row = |year: i64, titles: i64, minutes: i64| json!({ "year": year, "type": "book", "titles": titles, "minutes": minutes });
    let years = report["years"].as_array().unwrap();
    assert!(years.contains(&row(2001, 2, 110)), "{report}");
    assert_eq!(report["without"]["minutes"], 5);
    let all: i64 = years.iter().map(|row| row["titles"].as_i64().unwrap()).sum::<i64>() + report["without"]["titles"].as_i64().unwrap();
    assert_eq!(all, 4, "{report}");
    let chinese = get(&app, &format!("{PATH}?language=zh")).await;
    assert_eq!(chinese, json!({ "years": [row(2001, 1, 20)], "without": { "titles": 0, "minutes": 0 } }));
}

/// Manga and light novels from an older version have no year, and the repair adds it.
#[tokio::test]
async fn adds_the_year_to_older_titles() {
    let (sources, config) = Sources::start().await;
    let state = app_with(Store::in_memory().unwrap(), config, Catalogue::in_memory());
    let app = router(state.clone(), None);
    add(&app, json!({ "type": "anime", "time": 20, "mediaId": "1" })).await;
    let mut older = state.store().title("1", "anime").cloned().unwrap();
    older.as_object_mut().unwrap().shift_remove("airingStartDate");
    state.store().apply(vec![Change::PutMedia(older)]).unwrap();
    assert_eq!(get(&app, PATH).await["without"]["titles"], 1);
    state.repair().await;
    assert_eq!(get(&app, PATH).await["years"], json!([{ "year": 2020, "type": "anime", "titles": 1, "minutes": 20 }]));
    sources.take("/");
    state.repair().await;
    assert_eq!(sources.take("/anilist"), 0);
}
