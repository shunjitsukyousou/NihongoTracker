//! Search, title pages, lists, and the feed.

use std::fs;

use axum::body::Body;
use axum::http::Request;
use axum::Router;
use tower::ServiceExt;
use chrono::{Duration, Utc};
use crate::common::sources::Sources;
use crate::common::{add, call, get, new_server, server_with};
use nihongotracker::log::{date_text, new_id};
use nihongotracker::store::Store;
use serde_json::{json, Value};

async fn online() -> (Sources, Router) {
    let (sources, config) = Sources::start().await;
    (sources, server_with(Store::in_memory().unwrap(), config))
}

fn ids(list: &Value, field: &str) -> Vec<String> {
    list.as_array().unwrap().iter().map(|item| item[field].as_str().unwrap().to_string()).collect()
}

async fn error(app: &Router, method: &str, path: &str, body: Value) -> (u16, String) {
    let (status, body) = call(app, method, path, body).await;
    (status, body["code"].as_str().unwrap_or_default().to_string())
}


#[tokio::test]
async fn searches_own_titles_and_live_sources() {
    let (sources, app) = online().await;
    let found = get(&app, "/media/search?type=anime&search=%E7%8C%AB").await;
    assert_eq!(ids(&found, "contentId"), ["2", "1"], "the equal title comes first");
    get(&app, "/media/search?type=anime&search=%E7%8C%AB").await;
    assert_eq!(sources.take("/anilist"), 1, "the second search uses the first answer");

    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "1" })).await;
    let found = get(&app, "/media/search?type=anime&search=nekomonogatari").await;
    assert_eq!(ids(&found, "contentId"), ["1", "2"], "a logged title is not repeated");

    // TVmaze has the same show as Jiten under another ID, and an English show.
    let shows = get(&app, "/media/search?type=tv%20show&search=%E7%8C%AB%E3%81%AE").await;
    assert_eq!(ids(&shows, "contentId"), ["jiten-70", "tvmaze-2"]);
    assert_eq!(get(&app, "/media/search?type=anime&search=%E7%8C%AB&perPage=1&page=2").await[0]["contentId"], "1");

    let all = get(&app, "/media/multi-search?search=%E7%8C%AB%E3%81%AE&perPage=1").await;
    let mut types = ids(&all, "type");
    types.sort();
    assert_eq!(types, ["anime", "book", "light-novel", "manga", "movie", "tv show", "vn"]);
    assert_eq!(error(&app, "GET", "/media/search?type=audio&search=a", json!({})).await.0, 400);
    assert_eq!(error(&app, "GET", "/media/multi-search?search=a", json!({})).await.0, 400);
}

#[tokio::test]
async fn names_the_sources_that_do_not_answer() {
    async fn failed(app: &Router, path: &str) -> (u16, Option<String>) {
        let request = Request::get(format!("/api{path}")).body(Body::empty()).unwrap();
        let answer = app.clone().oneshot(request).await.unwrap();
        let names = answer.headers().get("x-failed-sources").map(|names| names.to_str().unwrap().to_string());
        (answer.status().as_u16(), names)
    }
    let (sources, app) = online().await;
    assert_eq!(failed(&app, "/media/search?type=tv%20show&search=%E7%8C%AB%E3%81%AE").await, (200, None));
    sources.refuse("/tvmaze", 503);
    let all = "/media/multi-search?search=%E7%8C%AB%E5%A7%AB";
    let shows = "/media/search?type=tv%20show&search=%E7%8C%AB%E5%A7%AB";
    assert_eq!(failed(&app, shows).await, (200, Some("TVmaze".into())), "Jiten still answers");
    assert_eq!(failed(&app, all).await, (200, Some("TVmaze".into())));

    let offline = new_server();
    assert_eq!(error(&offline, "GET", all, json!({})).await, (502, "media.sourceUnavailable".into()));
}

#[tokio::test]
async fn searches_books_in_two_sources() {
    let books = |query: &str| format!("/media/search?type=book&search={query}&language=en");
    let (sources, app) = online().await;
    // Without a key, Open Library answers first. Google Books helps when it has nothing or fails.
    let found = get(&app, &books("cat")).await;
    assert_eq!((&found[0]["contentId"], &found[0]["authors"]), (&json!("olib-OL5W"), &json!(["猫田"])));
    assert_eq!(sources.take("/books"), 0);
    assert_eq!(ids(&get(&app, &books("nothing")).await, "contentId"), ["gbooks-abc"]);
    sources.refuse("/open/", 503);
    assert_eq!(ids(&get(&app, &books("dog")).await, "contentId"), ["gbooks-abc"]);
    // The page of a title reads its own source.
    let (other_sources, other) = online().await;
    assert_eq!(get(&other, "/media/book/olib-OL5W").await["pageCount"], 120);
    assert_eq!(error(&other, "GET", "/media/book/olib-nothing", json!({})).await.0, 404);

    // With a key, Google Books answers first. It gets a second request before Open Library.
    let (sources, mut config) = Sources::start().await;
    config.google_books_key = Some("secret".into());
    let app = server_with(Store::in_memory().unwrap(), config);
    assert_eq!(ids(&get(&app, &books("cat")).await, "contentId"), ["gbooks-abc"]);
    assert_eq!(sources.take("/open/"), 0);
    sources.refuse("/books", 429);
    sources.refuse("/books", 429);
    assert_eq!(ids(&get(&app, &books("dog")).await, "contentId"), ["olib-OL5W"]);

    // A chosen source answers alone, and each source has its own saved answer.
    let from = |query: &str, source: &str| format!("{}&source={source}", books(query));
    sources.take("");
    assert_eq!(ids(&get(&app, &from("cat", "open-library")).await, "contentId"), ["olib-OL5W"]);
    assert_eq!(sources.take("/books"), 0);
    assert_eq!(get(&app, &from("nothing", "open-library")).await, json!([]));
    assert_eq!(ids(&get(&app, &from("cat", "google-books")).await, "contentId"), ["gbooks-abc"]);
    assert_eq!(error(&app, "GET", &from("cat", "other"), json!({})).await.0, 400);

    // No answer is not the same as no book.
    sources.set_down(true);
    assert_eq!(error(&app, "GET", &books("bird"), json!({})).await, (502, "media.sourceUnavailable".into()));
    let body = json!({ "type": "book", "pages": 1, "mediaId": "b1", "mediaData": { "contentTitleNative": "bird" } });
    add(&app, body).await;
    assert_eq!(ids(&get(&app, &books("bird")).await, "contentId"), ["b1"], "a title of the user is enough");
    let unavailable = (502, "media.sourceUnavailable".to_string());
    assert_eq!(error(&app, "GET", &from("bird", "google-books"), json!({})).await, unavailable);
    other_sources.set_down(true);
    assert_eq!(error(&other, "GET", &from("bird", "google-books"), json!({})).await, (502, "media.googleBooksKey".into()));
    assert_eq!(error(&other, "GET", &from("bird", "open-library"), json!({})).await, unavailable);
}

#[tokio::test]
async fn searches_own_titles_without_a_connection() {
    let (sources, app) = online().await;
    add(&app, json!({ "type": "anime", "episodes": 1, "mediaId": "1" })).await;
    sources.set_down(true);
    assert_eq!(ids(&get(&app, "/media/search?type=anime&search=nekomono").await, "contentId"), ["1"]);
    assert_eq!(get(&app, "/media/anime/1").await["title"]["contentTitleNative"], "猫物語");
    let (status, code) = error(&app, "GET", "/media/vn/v1", json!({})).await;
    assert_eq!((status, code.as_str()), (502, "media.sourceUnavailable"));
    // A log must not need a source.
    let log = add(&app, json!({ "type": "vn", "chars": 10, "mediaId": "v1", "mediaData": { "contentTitleNative": "物語" } })).await;
    assert_eq!(log["mediaId"], "v1");
    assert_eq!(get(&app, "/media/vn/v1").await["title"]["contentTitleNative"], "物語");
    assert_eq!(get(&app, "/media/vn/v1").await["jitenDifficulty"], Value::Null);
}

#[tokio::test]
async fn adds_a_missing_difficulty_with_the_next_log() {
    let (sources, config) = Sources::start().await;
    let file = std::env::temp_dir().join(format!("nihongotracker-{}", new_id())).join("test.db");
    fs::create_dir_all(file.parent().unwrap()).unwrap();
    sources.set_down(true);
    let body = json!({ "type": "vn", "chars": 5000, "mediaId": "v1", "mediaData": { "contentTitleNative": "物語" } });
    let first = add(&server_with(Store::open(&file).unwrap(), config.clone()), body.clone()).await;
    sources.set_down(false);
    let second = add(&server_with(Store::open(&file).unwrap(), config), body).await;
    assert!(first["xpBreakdown"]["difficulty"].is_null() && second["xpBreakdown"]["difficulty"].is_number());
    assert_eq!(Store::open(&file).unwrap().difficulty("v1"), Some(100.0));
    let _ = fs::remove_dir_all(file.parent().unwrap());
}

#[tokio::test]
async fn stores_a_title_with_its_difficulty_only_for_a_log() {
    let (_sources, app) = online().await;
    let page = get(&app, "/media/anime/1?username=Learner").await;
    assert_eq!((&page["jiten"]["mainDeck"]["deckId"], &page["jitenDifficulty"]), (&json!(5), &json!(5.0)));
    assert_eq!((&page["isCompleted"], &page["mediaStatus"], page.get("_id")), (&json!(false), &Value::Null, None));

    let body = json!({ "type": "anime", "episodes": 1, "mediaId": "1" });
    let (_, preview) = call(&app, "POST", "/logs/preview-xp", body.clone()).await;
    let log = add(&app, body).await;
    assert_eq!(preview["xp"], log["xp"], "the preview knows the difficulty of a new title");
    assert_eq!(log["xpBreakdown"]["multiplier"], 1.3, "the difficulty gives the first log its bonus");
    let page = get(&app, "/media/anime/1?username=learner").await;
    assert!(page["_id"].is_string());
    assert_eq!((&page["mediaStatus"], &page["episodes"], &page["genres"]), (&json!("in_progress"), &json!(4), &json!(["Drama"])));
    let stats = get(&app, "/logs/stats/media?mediaId=1&type=anime").await;
    assert_eq!((&stats["total"]["episodes"], &stats["today"]["logs"], &stats["total"]["minutes"]), (&json!(1), &json!(1), &json!(24)));
    assert_eq!(get(&app, "/logs/media/recent?mediaId=1&type=anime").await[0]["user"]["username"], "learner");

    add(&app, json!({ "type": "anime", "episodes": 3, "mediaId": "1" })).await;
    assert_eq!(get(&app, "/media/anime/1?username=learner").await["isCompleted"], true);
    assert_eq!(get(&app, "/media/tv%20show/tvmaze-2").await["episodes"], 2);
    assert_eq!(error(&app, "GET", "/media/anime/999", json!({})).await, (404, "media.notFound".into()));
    assert_eq!(error(&app, "GET", "/media/nothing/1", json!({})).await.0, 404);
}

#[tokio::test]
async fn lists_the_characters_of_a_vn() {
    let (sources, app) = online().await;
    assert_eq!(get(&app, "/media/vn/v1").await["isAdult"], true);
    assert_eq!(ids(&get(&app, "/vn-routes/media/v1").await["characters"], "characterId"), ["c9", "c10"]);
    get(&app, "/vn-routes/media/v1").await;
    assert_eq!(sources.take("/vndb/character"), 1);
    assert_eq!(error(&app, "GET", "/vn-routes/media/x", json!({})).await.1, "vnRoute.mediaNotFound");
}

#[tokio::test]
async fn shows_the_relations_and_recommendations_of_a_title() {
    let (sources, app) = online().await;
    let found = get(&app, "/media/anime/1/related").await;
    let types = |list: &Value| ids(list, "type");
    assert_eq!(ids(&found["relations"], "relation"), ["source", "summary", "character"], "the closest one comes first");
    assert_eq!(ids(&found["relations"], "contentId"), ["21", "30", "3"]);
    assert_eq!(types(&found["relations"]), ["light-novel", "movie", "anime"]);
    assert_eq!(ids(&found["recommendations"], "contentId"), ["2"], "a title that the users vote down does not show");
    assert_eq!(found["recommendations"][0]["votes"], 40);
    assert_eq!(found["facts"], json!({
        "score": 82.0, "votes": null, "format": "tv", "status": "finished", "season": "summer", "year": 2020,
        "source": "light_novel", "minutes": null, "genres": ["Drama"], "tags": ["Cats"],
        "makers": [{ "id": "ast5", "name": "Neko Studio" }], "directors": [{ "id": "as6", "name": "Taro Neko" }], "writers": [],
    }), "a spoiler does not show");
    // The user has the movie as an anime.
    let movie = json!({ "type": "anime", "episodes": 1, "mediaId": "30", "mediaData": { "contentTitleNative": "猫の映画" } });
    add(&app, movie).await;
    sources.take("");
    assert_eq!(types(&get(&app, "/media/anime/1/related").await["relations"]), ["light-novel", "anime", "anime"]);
    assert_eq!(sources.take("/anilist"), 0, "the server keeps the answer");

    let found = get(&app, "/media/vn/v1/related").await;
    assert_eq!(ids(&found["relations"], "relation"), ["sequel", "character"]);
    let first = &found["relations"][0];
    assert_eq!((&first["contentId"], &first["isUnofficial"], &first["isAdultImage"]), (&json!("v2"), &json!(true), &json!(true)));
    assert_eq!(found["recommendations"], json!([]));
    assert_eq!(found["facts"], json!({
        "score": 75.5, "votes": 100, "format": null, "status": "finished", "season": null, "year": 2004,
        "source": null, "minutes": 3000, "genres": ["Drama"], "tags": ["Cats"],
        "makers": [{ "id": "p1", "name": "Neko Soft" }],
        "directors": [], "writers": [],
    }));

    let nothing = json!({ "relations": [], "recommendations": [], "facts": null });
    assert_eq!(get(&app, "/media/anime/999/related").await, nothing);
    sources.set_down(true);
    assert_eq!(get(&app, "/media/book/olib-OL5W/related").await, nothing, "only AniList and VNDB have relations");
    assert_eq!(get(&app, "/media/movie/jiten-70/related").await, nothing);
    let failed = error(&app, "GET", "/media/manga/20/related", json!({})).await;
    assert_eq!(failed, (502, "media.sourceUnavailable".into()));
}

#[tokio::test]
async fn shows_the_works_of_a_maker() {
    let (sources, app) = online().await;
    let roles_of = |found: &Value| found["titles"].as_array().unwrap().iter().map(|title| title["roles"].clone()).collect::<Vec<_>>();

    // The page shows the name of the credits, and not the real name.
    let writer = get(&app, "/makers/s5").await;
    assert_eq!((&writer["original"], roles_of(&writer)), (&json!("猫太郎"), vec![json!(["Writer", "Director"])]));
    assert_eq!((&writer["titles"][0]["contentId"], &writer["titles"][0]["year"]), (&json!("v1"), &json!(2004)));
    assert_eq!(get(&app, "/makers/p1").await["name"], "Neko Soft");

    let person = get(&app, "/makers/as6").await;
    assert_eq!((&person["name"], &person["original"], &person["hasMore"]), (&json!("Taro Neko"), &json!("猫太郎"), &json!(true)));
    assert_eq!(roles_of(&person), [json!(["Director"]), json!(["Script (eps 1-3)"]), json!(["Director"])]);
    assert_eq!(ids(&person["titles"], "contentId"), ["1", "1", "60"], "a music video is no title of the app");
    let form = "--x\r\ncontent-disposition: form-data; name=\"hideAdultFromSearch\"\r\n\r\ntrue\r\n--x--\r\n";
    let request = Request::put("/api/users").header("content-type", "multipart/form-data; boundary=x");
    crate::common::send(&app, request.body(form.into()).unwrap()).await;
    assert_eq!(ids(&get(&app, "/makers/as6").await["titles"], "contentId"), ["1", "1"], "the settings hide adult titles");
    assert_eq!((&person["titles"][0]["type"], &person["titles"][0]["year"]), (&json!("anime"), &json!(2020)));
    let second = get(&app, "/makers/as6?page=2").await;
    assert_eq!((ids(&second["titles"], "type"), &second["hasMore"]), (vec!["movie".to_string()], &json!(false)));
    let studio = get(&app, "/makers/ast5").await;
    assert_eq!((&studio["name"], &studio["original"], roles_of(&studio)), (&json!("Neko Studio"), &Value::Null, vec![json!([])]));

    // Open Library answers first without a key.
    sources.take("");
    let author = get(&app, "/makers/author:%E7%8C%AB%E7%94%B0").await;
    assert_eq!((&author["name"], ids(&author["titles"], "contentId")), (&json!("猫田"), vec!["olib-OL5W".to_string()]));
    get(&app, "/makers/author:%E7%8C%AB%E7%94%B0").await;
    assert_eq!(sources.take("/open/"), 1, "the server keeps the answer");

    let unknown = (404, "media.makerNotFound".to_string());
    for id in ["as7", "ast7", "s7", "v1", "author:"] {
        assert_eq!(error(&app, "GET", &format!("/makers/{id}"), json!({})).await, unknown, "{id}");
    }
    sources.set_down(true);
    assert_eq!(error(&app, "GET", "/makers/as8", json!({})).await, (502, "media.sourceUnavailable".into()));
}

#[tokio::test]
async fn reads_youtube_videos() {
    let (_sources, app) = online().await;
    let found = get(&app, "/media/youtube/video?url=https%3A%2F%2Fyoutu.be%2FdQw4w9WgXcQ").await;
    assert_eq!((&found["video"]["episodeDuration"], &found["channel"]["contentId"]), (&json!(63), &json!("UC1")));
    let list = get(&app, "/media/youtube/playlist?url=youtube.com%2Fplaylist%3Flist%3DPL123").await;
    assert_eq!((&list["playlistTitle"], list["videos"].as_array().unwrap().len()), (&json!("猫集"), 1));
    add(&app, json!({ "type": "video", "time": 63, "mediaId": "UC1" })).await;
    assert_eq!(get(&app, "/users/learner/logs").await[0]["media"]["title"]["contentTitleNative"], "猫チャンネル");
    let offline = new_server();
    let path = "/media/youtube/video?url=youtu.be%2FdQw4w9WgXcQ";
    assert_eq!(error(&offline, "GET", path, json!({})).await, (502, "media.youtubeUnavailable".into()));
}

const VIDEO: &str = "/media/youtube/video?url=youtu.be%2FdQw4w9WgXcQ";

#[tokio::test]
async fn reads_youtube_videos_from_innertube() {
    let (sources, app) = online().await;
    let found = get(&app, VIDEO).await;
    let video = &found["video"];
    assert_eq!((&video["title"]["contentTitleNative"], &video["episodeDuration"]), (&json!("動画"), &json!(63)));
    assert_eq!(video["contentImage"], "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
    assert_eq!(video["description"], json!([{ "description": "猫の動画", "language": "eng" }]));
    assert_eq!(found["channel"]["contentImage"], "https://yt3.ggpht.com/cat=s900");
    assert_eq!(sources.take("\"clientVersion\":\"2.20261201.01.00\""), 2, "the version comes from the page");
    get(&app, VIDEO).await;
    let requests = (sources.take("/yt/?hl=en"), sources.take("/youtube/"));
    assert_eq!(requests, (0, 0), "the server keeps the version, and the Data API is not asked");
}

#[tokio::test]
async fn reads_youtube_videos_from_oembed() {
    let (sources, app) = online().await;
    sources.refuse("/youtubei/v1/player", 500);
    let found = get(&app, VIDEO).await;
    let video = &found["video"];
    assert_eq!((&video["title"]["contentTitleNative"], &video["episodeDuration"]), (&json!("動画"), &Value::Null));
    let channel = &found["channel"];
    assert_eq!((&channel["contentId"], &channel["title"]["contentTitleNative"]), (&json!("@neko"), &json!("猫")));
    assert_eq!(sources.take("/youtube/"), 0);
}

#[tokio::test]
async fn reads_youtube_videos_from_the_data_api() {
    let (sources, app) = online().await;
    sources.refuse("/youtubei/v1/player", 500);
    sources.refuse("/oembed", 500);
    let found = get(&app, VIDEO).await;
    assert_eq!((&found["video"]["episodeDuration"], &found["channel"]["contentId"]), (&json!(63), &json!("UC1")));
    assert_eq!(sources.take("/youtube/videos"), 1);
}

#[tokio::test]
async fn reads_youtube_playlists_from_innertube() {
    let (sources, app) = online().await;
    let list = get(&app, "/media/youtube/playlist?url=youtube.com%2Fplaylist%3Flist%3DPL2").await;
    assert_eq!((&list["playlistTitle"], &list["truncated"]), (&json!("続き"), &json!(false)));
    let videos = list["videos"].as_array().unwrap();
    let found: Vec<_> = videos.iter().map(|item| item["video"]["contentId"].clone()).collect();
    assert_eq!(found, ["dQw4w9WgXcQ", "abcdefghijk"]);
    let (second, channel) = (&videos[1]["video"], &videos[1]["channel"]);
    assert_eq!((&second["episodeDuration"], &channel["title"]["contentTitleNative"]), (&json!(10), &json!("猫チャンネル")));
    assert_eq!(sources.take("\"browseId\":\"UC1\""), 1, "the playlist reads each channel once");
}

#[tokio::test]
async fn fails_clearly_when_youtube_does_not_answer() {
    let (sources, mut config) = Sources::start().await;
    config.youtube_key = None;
    let app = server_with(Store::in_memory().unwrap(), config);
    sources.set_down(true);
    assert_eq!(error(&app, "GET", VIDEO, json!({})).await, (502, "media.youtubeUnavailable".into()));
    let playlist = "/media/youtube/playlist?url=youtube.com%2Fplaylist%3Flist%3DPL123";
    assert_eq!(error(&app, "GET", playlist, json!({})).await, (502, "media.youtubeUnavailable".into()));
    assert_eq!(sources.take("/youtube/"), 0, "the Data API needs a key");

    sources.set_down(false);
    let unknown = "/media/youtube/video?url=youtu.be%2Fzzzzzzzzzzz";
    assert_eq!(error(&app, "GET", unknown, json!({})).await, (404, "media.videoNotFound".into()));
    add(&app, json!({ "type": "video", "time": 10, "mediaId": "UC1" })).await;
    assert_eq!(get(&app, "/users/learner/logs").await[0]["media"]["title"]["contentTitleNative"], "猫チャンネル");
}

#[tokio::test]
async fn changes_the_immersion_list() {
    let (_sources, app) = online().await;
    let status = |id: &str, status: &str| json!({ "type": "vn", "mediaId": id, "status": status });
    let (code, saved) = call(&app, "POST", "/users/media/status", status("v1", "planning")).await;
    assert_eq!((code, &saved["status"], &saved["isCompleted"]), (200, &json!("planning"), &json!(false)));
    let list = get(&app, "/users/learner/immersionlist").await;
    assert_eq!(list["vn"][0]["title"]["contentTitleNative"], "物語v1", "a title without a log is in the cache");
    assert_eq!(get(&app, "/users/learner/immersionlist/stats").await["characterCounts"], json!({ "vn:v1": 9000 }));
    call(&app, "POST", "/users/media/status", status("v1", "dropped")).await;
    assert_eq!(get(&app, "/users/learner/immersionlist/stats").await["characterCounts"], json!({ "vn:v1": 9000 }));
    assert_eq!(error(&app, "POST", "/users/media/status", status("v1", "asleep")).await.1, "immersionList.invalidStatus");

    let (_, removed) = call(&app, "DELETE", "/users/media/vn/v1", json!({})).await;
    assert_eq!((&removed["removedStatus"], &removed["hidden"]), (&json!(true), &json!(false)));
    assert_eq!(error(&app, "DELETE", "/users/media/vn/v1", json!({})).await, (404, "immersionList.mediaNotFound".into()));

    add(&app, json!({ "type": "vn", "chars": 100, "mediaId": "v1" })).await;
    let (_, removed) = call(&app, "DELETE", "/users/media/vn/v1", json!({})).await;
    assert_eq!((&removed["hidden"], &removed["deletedLogs"]), (&json!(true), &json!(0)));
    assert_eq!(get(&app, "/users/learner/immersionlist").await["vn"], json!([]));
    assert_eq!(get(&app, "/users/learner/logs").await.as_array().unwrap().len(), 1);
    let (_, removed) = call(&app, "DELETE", "/users/media/vn/v1?deleteLogs=true", json!({})).await;
    assert_eq!(removed["deletedLogs"], 1);
    assert_eq!(get(&app, "/users/learner/logs").await, json!([]));
}

#[tokio::test]
async fn manages_media_lists() {
    let (_sources, app) = online().await;
    assert_eq!(error(&app, "POST", "/lists", json!({ "title": " " })).await.1, "mediaList.titleRequired");
    let entry = |kind: &str, id: &str, note: &str| json!({ "mediaType": kind, "mediaId": id, "note": note });
    let body = json!({ "title": "Cats", "entries": [entry("vn", "v1", "First "), entry("vn", "v1", ""), entry("anime", "1", "")] });
    let (status, created) = call(&app, "POST", "/lists", body).await;
    assert_eq!((status, &created["list"]["entryCount"]), (201, &json!(2)), "a title is in a list once");
    let path = format!("/lists/{}", created["list"]["_id"].as_str().unwrap());

    let add_entry = entry("anime", "2", "Later");
    assert_eq!(call(&app, "POST", &format!("{path}/entries"), add_entry.clone()).await.0, 200);
    assert_eq!(error(&app, "POST", &format!("{path}/entries"), add_entry).await.1, "mediaList.alreadyInList");
    let list = get(&app, &path).await["list"].clone();
    assert_eq!(ids(&list["entries"], "mediaId"), ["v1", "1", "2"]);
    assert_eq!((&list["entries"][0]["note"], &list["entries"][0]["media"]["contentId"]), (&json!("First"), &json!("v1")));
    assert_eq!((&list["entryTypeCounts"], &list["user"]["username"]), (&json!({ "vn": 1, "anime": 2 }), &json!("learner")));

    let order = json!({ "entries": [entry("anime", "2", ""), entry("vn", "v1", "")], "isPublic": false });
    assert_eq!(call(&app, "PUT", &path, order).await.0, 200);
    let list = get(&app, &path).await["list"].clone();
    assert_eq!((ids(&list["entries"], "mediaId"), &list["title"]), (vec!["2".into(), "v1".into()], &json!("Cats")));
    assert_eq!(get(&app, "/lists").await["total"], 1, "the lists page shows the private lists of the owner");
    let mine = get(&app, "/lists/mine?mediaId=v1&mediaType=vn").await;
    assert_eq!(mine["lists"][0]["containsMedia"], true);
    assert_eq!(get(&app, "/lists/user/learner").await["lists"][0]["preview"][0]["contentId"], "2");
    assert_eq!(call(&app, "POST", &format!("{path}/clone"), json!({})).await.0, 404, "a list has no copy");
    assert_eq!(call(&app, "POST", &format!("{path}/like"), json!({})).await.0, 404);

    assert_eq!(call(&app, "DELETE", &format!("{path}/entries/vn/v1"), json!({})).await.1["list"]["entryCount"], 1);
    assert_eq!(error(&app, "DELETE", &format!("{path}/entries/vn/v1"), json!({})).await.1, "mediaList.entryNotFound");
    assert_eq!(call(&app, "DELETE", &path, json!({})).await.0, 200);
    assert_eq!(error(&app, "GET", &path, json!({})).await, (404, "mediaList.notFound".into()));
}

#[tokio::test]
async fn keeps_the_titles_of_a_list_outside_the_database() {
    let (sources, config) = Sources::start().await;
    let folder = std::env::temp_dir().join("nihongotracker-tests").join(new_id());
    fs::create_dir_all(&folder).unwrap();
    let start = || server_with(Store::open(&folder.join("test.db")).unwrap(), config.clone());
    let app = start();
    // The list works while the source does not answer.
    sources.set_down(true);
    let body = json!({ "title": "Cats", "entries": [{ "mediaType": "vn", "mediaId": "v1" }, { "mediaType": "vn", "mediaId": "v2" }] });
    let (status, created) = call(&app, "POST", "/lists", body).await;
    assert_eq!(status, 201);
    let path = format!("/lists/{}", created["list"]["_id"].as_str().unwrap());
    assert_eq!(get(&app, &path).await["list"]["entries"][0]["media"], Value::Null);

    // The next start reads both titles with one search and one check for adults.
    sources.set_down(false);
    sources.take("");
    assert_eq!(get(&start(), &path).await["list"]["entries"][1]["media"]["contentId"], "v2");
    assert_eq!(sources.take("/vndb/vn"), 2);
    sources.set_down(true);
    let app = start();
    assert_eq!(get(&app, &path).await["list"]["entries"][0]["media"]["contentId"], "v1", "the cache has the title");
    assert_eq!(sources.take(""), 0);

    // A logged title moves back to the cache when its last log is gone.
    let log = add(&app, json!({ "type": "vn", "chars": 10, "mediaId": "v1" })).await;
    assert!(get(&app, "/users/learner/logs").await[0]["media"].is_object());
    call(&app, "DELETE", &format!("/logs/{}", log["_id"].as_str().unwrap()), json!({})).await;
    let app = start();
    assert_eq!(get(&app, &path).await["list"]["entries"][0]["media"]["contentId"], "v1");

    fs::write(folder.join("cache/titles.db"), "This is not a database. ".repeat(200)).unwrap();
    sources.set_down(false);
    assert_eq!(get(&start(), &path).await["list"]["entries"][0]["media"]["contentId"], "v1", "a lost cache fills again");
    let _ = fs::remove_dir_all(&folder);
}

#[tokio::test]
async fn shows_logs_in_the_feed() {
    let (_sources, app) = online().await;
    let mut logs = Vec::new();
    for days in [3, 2, 1] {
        let date = date_text(&(Utc::now() - Duration::days(days)));
        let body = json!({ "type": "vn", "chars": 100, "mediaId": "v1", "date": date });
        logs.push(add(&app, body).await["_id"].as_str().unwrap().to_string());
    }
    let hidden = add(&app, json!({ "type": "audio", "time": 5, "unknownDate": true })).await;

    let feed = get(&app, "/activities").await;
    assert_eq!(ids(&feed["activities"], "_id"), [logs[2].as_str(), logs[1].as_str(), logs[0].as_str()], "the newest entry is first");
    assert_eq!(call(&app, "POST", "/media/vn/v1/reviews", json!({})).await.0, 404, "titles have no reviews");
    let entry = &feed["activities"][0];
    assert_eq!((&entry["metadata"]["mediaTitle"], &entry["log"]["media"]["contentId"]), (&json!("Monogatari"), &json!("v1")));
    assert_eq!((&entry["actor"]["username"], &entry["type"]), (&json!("learner"), &json!("immersion_log")));
    assert_eq!(get(&app, "/activities?scope=global").await["activities"].as_array().unwrap().len(), 3);
    assert_eq!(get(&app, "/activities?types=media_review").await["activities"], json!([]));
    assert_eq!(get(&app, "/activities?excludeTypes=media_review,post").await["activities"].as_array().unwrap().len(), 3);

    let first = get(&app, "/activities?limit=2").await;
    let cursor = first["nextCursor"].as_str().unwrap().replace('|', "%7C");
    let second = get(&app, &format!("/activities?limit=2&before={cursor}")).await;
    assert_eq!((ids(&second["activities"], "_id"), &second["nextCursor"]), (vec![logs[0].clone()], &Value::Null));
    assert_eq!(error(&app, "GET", "/activities?before=x", json!({})).await.1, "activity.invalidCursor");
    assert_eq!(error(&app, "GET", "/activities?types=x", json!({})).await.1, "activity.invalidType");

    assert_eq!(call(&app, "PUT", &format!("/activities/{}/pin", logs[0]), json!({})).await.0, 200);
    let profile = get(&app, "/activities?scope=user&username=learner").await;
    assert_eq!((&profile["pinned"]["_id"], profile["activities"].as_array().unwrap().len()), (&json!(logs[0]), 2));
    let path = format!("/activities/logs/{}", hidden["_id"].as_str().unwrap());
    assert_eq!(error(&app, "POST", &path, json!({})).await.1, "activity.unavailable");
    assert_eq!(call(&app, "POST", &format!("/activities/logs/{}", logs[0]), json!({})).await.1["activityId"], json!(logs[0]));

    call(&app, "DELETE", &format!("/logs/{}", logs[0]), json!({})).await;
    let profile = get(&app, "/activities?scope=user&username=learner").await;
    assert_eq!((&profile["pinned"], profile["activities"].as_array().unwrap().len()), (&Value::Null, 2));
}

#[tokio::test]
async fn gives_log_cards_their_feed_entry() {
    let app = new_server();
    let log = add(&app, json!({ "type": "audio", "time": 5 })).await["_id"].clone();
    add(&app, json!({ "type": "audio", "time": 3, "unknownDate": true })).await;
    let logs = get(&app, "/users/learner/logs?sortBy=time").await;
    assert_eq!((&logs[0]["social"], &logs[1]["social"]), (&json!({ "activityId": log }), &Value::Null));
    let entry = &get(&app, "/activities").await["activities"][0];
    assert!(entry.get("reactionCounts").is_none() && entry.get("commentCount").is_none(), "{entry}");
    let id = log.as_str().unwrap();
    for (method, path) in [("PUT", format!("/activities/{id}/reaction")), ("GET", format!("/activities/{id}/comments"))] {
        assert_eq!(call(&app, method, &path, json!({ "type": "like" })).await.0, 404, "{path}");
    }
}

#[tokio::test]
async fn refuses_images_of_other_hosts() {
    let app = new_server();
    for address in ["http://s4.anilist.co/a.jpg", "https://example.com/a.jpg", "https://127.0.0.1/a", "https://s4.anilist.co:8080/a", "x"] {
        let address: String = form_urlencoded::byte_serialize(address.as_bytes()).collect();
        for path in [format!("/media/utils/card-image?url={address}"), format!("/media/utils/avgcolor?imageUrl={address}")] {
            assert_eq!(error(&app, "GET", &path, json!({})).await, (400, "media.imageFailed".into()), "{path}");
        }
    }
}

#[test]
fn averages_the_colors_of_an_image() {
    let mut bytes = std::io::Cursor::new(Vec::new());
    let image = image::RgbaImage::from_fn(4, 4, |x, _| if x < 2 { image::Rgba([200, 0, 100, 255]) } else { image::Rgba([0; 4]) });
    image.write_to(&mut bytes, image::ImageFormat::Png).unwrap();
    let color = nihongotracker::images::average_color(bytes.get_ref()).unwrap();
    assert_eq!((&color["hex"], &color["isDark"]), (&json!("#c80064"), &json!(true)), "clear pixels have no color");
    assert!(nihongotracker::images::average_color(b"text").is_err());
}

/// The frontend shows its own text for each error code.
#[test]
fn has_a_text_for_each_error_code() {
    fn read(folder: &std::path::Path, text: &mut String) {
        for entry in fs::read_dir(folder).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() { read(&path, text) } else { text.push_str(&fs::read_to_string(path).unwrap()) }
        }
    }
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    let mut code = String::new();
    read(&root.join("src"), &mut code);
    let file = root.join("../Frontend/src/text/errors.json");
    let texts: Value = serde_json::from_str(&fs::read_to_string(file).unwrap()).unwrap();
    let codes = code.split('"').filter_map(|word| word.split_once('.')).filter(|(group, name)| {
        let is_name = |text: &str| !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_alphabetic());
        // `stem.db` is a file.
        is_name(group) && is_name(name) && *name != "db" && texts[*group].is_object()
    });
    let missing: Vec<_> = codes.filter(|(group, name)| !texts[*group][*name].is_string()).collect();
    assert!(missing.is_empty(), "{missing:?}");
}
