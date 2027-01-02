//! A small copy of the media sources. It answers with a few titles and counts the requests.
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use axum::extract::{Request, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::{Json, Router};
use nihongotracker::sources::Config;
use serde_json::{json, Value};

/// VNDB gives this VN only for its ID, so no search finds it.
pub const CHINESE_VN: &str = "v7";

#[derive(Clone, Default)]
pub struct Sources {
    requests: Arc<Mutex<Vec<String>>>,
    down: Arc<AtomicBool>,
    /// The number of volumes of each series.
    volumes: Arc<AtomicUsize>,
    /// Texts of requests that get an error status once.
    refused: Arc<Mutex<Vec<(String, u16)>>>,
}

fn adult_anime() -> Value {
    let mut media = anime(60, "夜の猫", "Yoru no Neko", json!(2));
    (media["isAdult"], media["genres"]) = (json!(true), json!(["Hentai"]));
    media
}

fn anime(id: i64, native: &str, romaji: &str, episodes: Value) -> Value {
    json!({
        "id": id, "title": { "romaji": romaji, "native": native, "english": null }, "type": "ANIME", "format": "TV",
        "coverImage": { "large": "https://s4.anilist.co/a.jpg" }, "episodes": episodes, "duration": 24, "synonyms": [],
        "genres": ["Drama"], "isAdult": false, "description": "About", "startDate": { "year": 2020 }, "endDate": {},
    })
}

fn vn(id: &str) -> Value {
    let language = if id == CHINESE_VN { "zh-Hans" } else { "ja" };
    json!({ "id": id, "olang": language, "titles": [{ "lang": language, "title": format!("物語{id}"), "latin": "Monogatari" }] })
}

/// A video of an InnerTube playlist page.
fn playlist_video(id: &str, name: &str, length: Value) -> Value {
    json!({ "playlistVideoRenderer": {
        "videoId": id, "title": { "runs": [{ "text": name }] }, "lengthSeconds": length,
        "shortBylineText": { "runs": [{ "text": "猫", "navigationEndpoint": { "browseEndpoint": { "browseId": "UC1" } } }] },
    } })
}

/// The first page of an InnerTube playlist, nested as on YouTube.
fn playlist_page(name: &str, mut videos: Vec<Value>, next: Option<&str>) -> Value {
    if let Some(token) = next {
        let command = json!({ "continuationCommand": { "token": token } });
        videos.push(json!({ "continuationItemRenderer": { "continuationEndpoint": command } }));
    }
    let list = json!({ "itemSectionRenderer": { "contents": [{ "playlistVideoListRenderer": { "contents": videos } }] } });
    json!({
        "contents": { "twoColumnBrowseResultsRenderer": { "tabs": [{ "tabRenderer": { "content": {
            "sectionListRenderer": { "contents": [list] },
        } } }] } },
        "metadata": { "playlistMetadataRenderer": { "title": name } },
    })
}

fn answer(path: &str, query: &str, body: &Value) -> Value {
    match path {
        // The type of one title.
        "/anilist" if body["query"].as_str().is_some_and(|query| query.contains("Media(id: $id) { type format }")) => {
            let (kind, format) = match body["variables"]["id"].as_i64() {
                Some(1) => ("ANIME", "TV"),
                Some(30) => ("ANIME", "MOVIE"),
                Some(20) => ("MANGA", "MANGA"),
                Some(21) => ("MANGA", "NOVEL"),
                _ => return Value::Null,
            };
            json!({ "data": { "Media": { "type": kind, "format": format } } })
        }
        // The search of Browse. The server must take out what does not fit.
        "/anilist" if body["query"].as_str().is_some_and(|query| query.contains("page0: Page(") || query.contains("nodes { ...card")) => {
            let tag = |name: &str, rank: i64, spoils: bool| json!({ "name": name, "rank": rank, "isMediaSpoiler": spoils });
            let title = |id: i64, name: &str, episodes: i64, tags: Value| {
                let mut media = anime(id, name, "Neko", json!(episodes));
                (media["tags"], media["averageScore"], media["countryOfOrigin"]) = (tags, json!(80), json!("JP"));
                (media["season"], media["source"]) = (json!("FALL"), json!("WEB_NOVEL"));
                media["studios"] = json!({ "nodes": [{ "id": 5 }] });
                media
            };
            let mut movie = title(30, "猫の映画", 1, json!([tag("Cats", 90, false)]));
            movie["format"] = json!("MOVIE");
            let mut chinese = title(50, "斗罗大陆", 26, json!([]));
            chinese["countryOfOrigin"] = json!("CN");
            let book = |id: i64, name: &str, format: &str, volumes: Value, role: &str| {
                let mut media = title(id, name, 0, json!([]));
                (media["type"], media["format"], media["episodes"]) = (json!("MANGA"), json!(format), Value::Null);
                media["status"] = json!(if volumes.is_null() { "RELEASING" } else { "FINISHED" });
                media["volumes"] = volumes;
                media["staff"] = json!({ "edges": [{ "role": role, "node": { "id": 7 } }] });
                media
            };
            let all = vec![
                book(20, "猫の漫画", "MANGA", json!(12), "Story & Art (vols 1-3)"),
                book(21, "猫の本", "NOVEL", json!(3), "Story"),
                book(22, "犬の漫画", "MANGA", Value::Null, "Assistant"),
                title(1, "猫物語", 4, json!([tag("Cats", 90, false), tag("Dogs", 10, false)])),
                title(3, "犬物語", 20, json!([tag("Cats", 90, true), tag("Dogs", 80, false)])),
                movie, chinese,
            ];
            let ids = &body["variables"]["id_in"];
            let all: Vec<Value> = all.into_iter().filter(|media| ids.as_array().is_none_or(|ids| ids.contains(&media["id"]))).collect();
            let info = json!({ "hasNextPage": false });
            let maker = ["Studio", "Staff"].into_iter().find(|name| body["query"].as_str().is_some_and(|query| query.contains(&format!("{name}("))));
            if let Some(maker) = maker {
                return json!({ "data": { maker: { "page1": { "pageInfo": info, "nodes": all }, "page2": { "pageInfo": info, "nodes": [] } } } });
            }
            json!({ "data": { "page0": { "pageInfo": info, "media": all } } })
        }
        "/anilist" if body["query"].as_str().is_some_and(|query| query.contains("MediaTagCollection")) => {
            json!({ "data": { "MediaTagCollection": [
                { "name": "Big Cats", "isAdult": false }, { "name": "Cats", "isAdult": false }, { "name": "Cat Costume", "isAdult": true },
            ] } })
        }
        "/anilist" if body["query"].as_str().is_some_and(|query| query.contains("staff(search") || query.contains("staff(id_in")) => {
            json!({ "data": { "Page": { "staff": [{ "id": 7, "name": { "full": "Neko Tarou", "native": "猫太郎" } }] } } })
        }
        "/anilist" if body["query"].as_str().is_some_and(|query| query.contains("studios(search")) => json!({ "data": { "Page": { "studios": [
            { "id": 5, "name": "Neko Studio", "isAnimationStudio": true }, { "id": 9, "name": "Neko TV", "isAnimationStudio": false },
        ] } } }),
        // Chinese titles: one donghua and one manhua.
        "/anilist" if body["variables"]["country"] == "CN" => {
            let format = body["variables"]["formats"][0].clone();
            let mut media = match format.as_str() {
                Some("TV") => vec![anime(50, "斗罗大陆", "Douluo Dalu", json!(26))],
                Some("MANGA") => vec![anime(51, "斗破苍穹", "Doupo Cangqiong", Value::Null)],
                _ => vec![],
            };
            for media in &mut media {
                (media["popularity"], media["averageScore"]) = (json!(500), json!(75));
                if format == "MANGA" {
                    (media["type"], media["format"]) = (json!("MANGA"), json!("MANGA"));
                }
            }
            json!({ "data": { "Page": { "pageInfo": { "hasNextPage": false }, "media": media } } })
        }
        "/anilist" if body["variables"]["formats"].is_array() && body["variables"]["isAdult"] == true => {
            let mut media = adult_anime();
            (media["popularity"], media["averageScore"]) = (json!(90), json!(70));
            let media = if body["variables"]["formats"][0] == "TV" { vec![media] } else { vec![] };
            json!({ "data": { "Page": { "pageInfo": { "hasNextPage": false }, "media": media } } })
        }
        "/anilist" if body["variables"]["isAdult"] == true => json!({ "data": { "Page": { "media": [adult_anime()] } } }),
        "/anilist" if body["variables"]["formats"].is_array() => {
            let is_anime = body["variables"]["formats"][0] == "TV";
            let mut media = vec![anime(1, "猫物語", "Nekomonogatari", json!(4)), anime(3, "犬物語", "Inumonogatari", json!(12))];
            for (media, popularity) in media.iter_mut().zip([900, 9000]) {
                media["popularity"] = json!(popularity);
                media["averageScore"] = json!(80);
                media["tags"] = json!([{ "id": 1, "name": "Cats", "rank": 90 }]);
            }
            media.truncate(if is_anime { 2 } else { 0 });
            json!({ "data": { "Page": { "pageInfo": { "hasNextPage": false }, "media": media } } })
        }
        // The works of the person 6 and the studio 5. The second page of the person has one title.
        "/anilist" if body["query"].as_str().is_some_and(|query| query.contains("staffRole") || query.contains("Studio(")) => {
            let is_studio = body["query"].as_str().is_some_and(|query| query.contains("Studio("));
            let work = |role: &str, media: Value| json!({ "staffRole": role, "node": media });
            let mut movie = anime(30, "猫の映画", "Neko Movie", json!(1));
            movie["format"] = json!("MOVIE");
            let mut song = anime(99, "歌", "Uta", json!(1));
            song["format"] = json!("MUSIC");
            let first = body["variables"]["page"] == 1;
            let edges = match (is_studio, first) {
                (true, _) => json!([{ "node": anime(1, "猫物語", "Nekomonogatari", json!(4)) }]),
                (_, true) => json!([
                    work("Director", anime(1, "猫物語", "Nekomonogatari", json!(4))),
                    work("Script (eps 1-3)", anime(1, "猫物語", "Nekomonogatari", json!(4))),
                    work("Director", song),
                    work("Director", adult_anime()),
                ]),
                _ => json!([work("Storyboard", movie)]),
            };
            let list = json!({ "pageInfo": { "hasNextPage": first && !is_studio }, "edges": edges });
            let id = &body["variables"]["id"];
            json!({ "data": if is_studio {
                json!({ "Studio": if *id == 5 { json!({ "name": "Neko Studio", "media": list }) } else { Value::Null } })
            } else {
                let name = json!({ "full": "Taro Neko", "native": "猫太郎" });
                let mut popular = anime(2, "猫", "Neko", Value::Null);
                popular["popularity"] = json!(9);
                let voiced = json!({ "pageInfo": { "hasNextPage": false }, "edges": if first {
                    json!([{ "characters": [{ "name": { "full": "Neko 11", "native": "猫 11" } }], "node": popular }])
                } else { json!([]) } });
                json!({ "Staff": if *id == 6 { json!({ "name": name, "staffMedia": list, "characterMedia": voiced }) } else { Value::Null } })
            } })
        }
        // The anime 1 has a sequel, a movie, and the novel 21. The anime 3 only has the same characters.
        "/anilist" if body["query"].as_str().is_some_and(|query| query.contains("node { id format }")) => {
            let title = |id: i64, format: &str, year: i64, links: &[(&str, i64)]| {
                let mut media = anime(id, &format!("猫{id}"), "Neko", Value::Null);
                (media["format"], media["startDate"]) = (json!(format), json!({ "year": year, "month": 4, "day": null }));
                if format == "NOVEL" {
                    media["type"] = json!("MANGA");
                }
                let edges = links.iter().map(|(relation, id)| json!({ "relationType": relation, "node": { "id": id, "format": "TV" } }));
                let song = json!({ "relationType": "SEQUEL", "node": { "id": 99, "format": "MUSIC" } });
                media["relations"] = json!({ "edges": edges.chain([song]).collect::<Vec<_>>() });
                media
            };
            let all = [
                title(1, "TV", 2020, &[("SEQUEL", 2), ("CHARACTER", 3), ("SUMMARY", 30), ("SOURCE", 21)]),
                title(2, "TV", 2022, &[("PREQUEL", 1)]),
                title(3, "TV", 2023, &[("CHARACTER", 1)]),
                title(21, "NOVEL", 2015, &[("ADAPTATION", 1)]),
                title(30, "MOVIE", 2021, &[("PARENT", 1)]),
            ];
            let ids = &body["variables"]["ids"];
            let found = all.into_iter().filter(|media| ids.as_array().is_some_and(|ids| ids.contains(&media["id"])));
            json!({ "data": { "Page": { "media": found.collect::<Vec<_>>() } } })
        }
        "/anilist" if body["query"].as_str().is_some_and(|query| query.contains("relations")) => {
            let mut movie = anime(30, "猫の映画", "Neko Movie", json!(1));
            movie["format"] = json!("MOVIE");
            let mut novel = anime(21, "猫の本", "Neko no Hon", Value::Null);
            (novel["type"], novel["format"]) = (json!("MANGA"), json!("NOVEL"));
            let tag = |id: i64, name: &str, spoils: bool| {
                json!({ "id": id, "name": name, "rank": 90, "category": "Theme", "isMediaSpoiler": spoils })
            };
            let media = json!({
                "format": "TV", "status": "FINISHED", "season": "SUMMER", "seasonYear": 2020, "source": "LIGHT_NOVEL",
                "averageScore": 82, "genres": ["Drama"], "tags": [tag(1, "Cats", false), tag(2, "Secret", true)],
                "studios": { "nodes": [{ "id": 5, "name": "Neko Studio", "isAnimationStudio": true }] },
                "staff": { "edges": [
                    { "role": "Director", "node": { "id": 6, "name": { "full": "Taro Neko" } } },
                    { "role": "Character Design", "node": { "id": 7, "name": { "full": "Jiro Inu" } } },
                    { "role": "Art Director", "node": { "id": 8, "name": { "full": "Tori" } } },
                ] },
                "relations": { "edges": [
                    { "relationType": "CHARACTER", "node": anime(3, "犬物語", "Inumonogatari", json!(12)) },
                    { "relationType": "SUMMARY", "node": movie },
                    { "relationType": "SOURCE", "node": novel },
                ] },
                "recommendations": { "nodes": [
                    { "rating": 40, "mediaRecommendation": anime(2, "猫", "Neko", Value::Null) },
                    { "rating": 9, "mediaRecommendation": null },
                    { "rating": -3, "mediaRecommendation": anime(4, "鳥", "Tori", Value::Null) },
                ] },
            });
            let is_known = body["variables"]["ids"][0] == 1;
            json!({ "data": { "Page": { "media": if is_known { vec![media] } else { vec![] } } } })
        }
        "/anilist" if body["query"].as_str().is_some_and(|query| query.contains("CharacterConnection")) => {
            // The actor of the VNs has two characters here too. The character 12 is c2 of the VN v1.
            let actor = |id: i64, name: &str, language: &str| json!({ "id": id, "name": { "full": "Voice", "native": name }, "languageV2": language });
            let actors = |id: i64| if id == 13 { json!([]) } else { json!([actor(77, "声", "Japanese"), actor(78, "Dub", "English")]) };
            let role = |id: i64, role: &str, about: &str| json!({ "role": role, "voiceActors": actors(id), "node": {
                "id": id, "name": { "full": format!("Neko {id}"), "native": format!("猫 {id}") }, "age": "17-",
                "image": { "large": format!("https://s4.anilist.co/{id}.jpg") }, "description": about,
            } });
            let first = role(11, "MAIN", "__Height:__ 160 cm. ~!She is a [cat](https://anilist.co/1).!~");
            let media = json!({
                "isAdult": false, "page1": { "edges": [first, role(12, "SUPPORTING", "")] },
                "page2": { "edges": [role(12, "BACKGROUND", ""), role(13, "BACKGROUND", "")] },
            });
            json!({ "data": { "Media": if body["variables"]["id"] == 1 { media } else { Value::Null } } })
        }
        // The makers of the anime 1. Its writer also wrote the VN v1, with another ID.
        "/anilist" if body["query"].as_str().is_some_and(|query| query.contains("full native")) => {
            let staff = |id: i64, role: &str, full: &str, native: &str| {
                json!({ "role": role, "node": { "id": id, "name": { "full": full, "native": native } } })
            };
            let media = json!({
                "id": 1,
                "staff": { "edges": [
                    staff(7, "Script (eps 1-3)", "Neko Tarou", "猫 太郎"),
                    staff(8, "Director", "Inu Jirou", "犬次郎"),
                    staff(9, "Key Animation", "Tori", "鳥"),
                ] },
                "studios": { "nodes": [{ "id": 3, "name": "Neko Studio", "isAnimationStudio": true }] },
            });
            let is_known = body["variables"]["ids"].as_array().is_some_and(|ids| ids.contains(&json!(1)));
            json!({ "data": { "Page": { "media": if is_known { vec![media] } else { vec![] } } } })
        }
        "/anilist" => {
            let variables = &body["variables"];
            let manga = |id, format| {
                let mut media = anime(id, "猫の本", "Neko no Hon", Value::Null);
                (media["type"], media["format"]) = (json!("MANGA"), json!(format));
                media
            };
            let all = match variables["type"].as_str() {
                Some("ANIME") if variables["format"] == "MOVIE" => vec![anime(30, "猫の映画", "Neko Movie", json!(1))],
                Some("ANIME") => vec![anime(1, "猫物語", "Nekomonogatari", json!(4)), anime(2, "猫", "Neko", Value::Null)],
                _ => vec![manga(20, "MANGA"), manga(21, "NOVEL")],
            };
            let wanted = |media: &Value| {
                let by_id = variables["ids"].as_array().is_none_or(|ids| ids.contains(&media["id"]));
                by_id && (variables["format"] != "NOVEL" || media["format"] == "NOVEL")
            };
            let mut data = json!({ "Page": { "media": all.into_iter().filter(wanted).collect::<Vec<_>>() } });
            if variables["other"].is_string() {
                data["other"] = json!({ "media": [anime(50, "斗罗大陆", "Douluo Dalu", json!(26))] });
            }
            json!({ "data": data })
        }
        // The person s5 and the developer p1 made v1.
        "/vndb/tag" => json!({ "results": [
            { "id": "g9", "name": "Cats at Sea", "category": "cont", "searchable": true },
            { "id": "g7", "name": "Cats", "category": "cont", "searchable": true },
            { "id": "g8", "name": "Cats in Bed", "category": "ero", "searchable": true },
        ] }),
        "/vndb/trait" => json!({ "results": [{ "id": "i3", "name": "Tsundere", "group_name": "Personality", "searchable": true, "sexual": false }] }),
        "/vndb/staff" if body["sort"] == "searchrank" => json!({ "results": [
            { "id": "s5", "name": "Neko Tarou", "original": "猫太郎" }, { "id": "s5", "name": "Inu", "original": null },
        ] }),
        "/vndb/staff" => json!({ "results": if body["filters"].to_string().contains("\"s5\"") {
            json!([{ "id": "s5", "name": "Real Name", "original": "本名" }])
        } else { json!([]) } }),
        "/vndb/producer" => json!({ "results": [{ "id": "p1", "name": "Neko Soft", "original": null }] }),
        "/vndb/vn" if body["filters"][0] == "staff" || body["filters"][0] == "developer" => {
            let mut vn = vn("v1");
            vn["released"] = json!("2004-04-28");
            let role = |id: &str, role: &str| json!({ "id": id, "role": role, "name": "Neko Tarou", "original": "猫太郎" });
            vn["staff"] = json!([role("s5", "staff"), role("s5", "scenario"), role("s6", "art"), role("s5", "director"), role("s5", "scenario")]);
            let voiced = |id: &str, spoiler: i64| json!({
                "staff": { "id": "s1", "name": "Voice", "original": "声" },
                "character": { "id": id, "name": id, "original": format!("猫{id}"), "vns": [{ "id": "v1", "role": "main", "spoiler": spoiler }] },
            });
            vn["va"] = json!([voiced("c1", 0), voiced("c4", 2)]);
            let is_known = ["\"s1\"", "\"s5\"", "\"p1\""].iter().any(|id| body["filters"].to_string().contains(id));
            json!({ "results": if is_known { vec![vn] } else { vec![] }, "more": false })
        }
        "/vndb/vn" if body["sort"] == "votecount" && body["filters"].to_string().contains("zh-Hans") => {
            json!({ "results": [{ "id": "v2" }], "more": false })
        }
        "/vndb/vn" if body["sort"] == "votecount" => json!({ "results": [{ "id": "v1" }, { "id": "v2" }], "more": false }),
        // v1 is fully voiced, and v2 partially.
        "/vndb/vn" if body["fields"].is_null() && body["filters"].to_string().contains("voiced") => {
            let text = body["filters"].to_string();
            let has = |id: &str, level: i64| text.contains(&format!("\"{id}\"")) && text.contains(&format!("[\"voiced\",\"=\",{level}]"));
            let found = [("v1", 4), ("v2", 3)].into_iter().filter(|(id, level)| has(id, *level));
            json!({ "results": found.map(|(id, _)| json!({ "id": id })).collect::<Vec<_>>() })
        }
        "/vndb/vn" if body["fields"].is_null() => json!({ "results": [{ "id": "v1" }] }),
        // The VN v3 is an unofficial sequel of v1.
        "/vndb/vn" if body["fields"].as_str().is_some_and(|fields| fields.contains("released,titles.lang") && fields.contains("relations")) => {
            let text = body["filters"].to_string();
            let title = |id: &str| {
                let mut vn = vn(id);
                let link = |id: &str, relation: &str, official: bool| json!({ "id": id, "relation": relation, "relation_official": official });
                (vn["released"], vn["relations"]) = match id {
                    "v1" => (json!("2004-01-30"), json!([link("v2", "seq", true), link("v3", "seq", false)])),
                    _ => (json!("TBA"), json!([link("v1", "preq", true)])),
                };
                vn
            };
            let ids = ["v1", "v2", "v3"].into_iter().filter(|id| text.contains(&format!("\"{id}\"")));
            json!({ "results": ids.map(title).collect::<Vec<_>>() })
        }
        "/vndb/vn" if body["fields"].as_str().is_some_and(|fields| fields.contains("relations")) => {
            let relation = |id: &str, relation: &str, official: bool| {
                let mut vn = vn(id);
                (vn["relation"], vn["relation_official"]) = (json!(relation), json!(official));
                vn["image"] = json!({ "url": "https://t.vndb.org/cv/1.jpg", "sexual": 2 });
                vn
            };
            let tag = |id: &str, name: &str, spoiler: i64| {
                json!({ "id": id, "name": name, "category": "cont", "rating": 3, "spoiler": spoiler, "lie": false })
            };
            let member = |id: &str, role: &str| json!({ "id": id, "name": format!("Person {id}"), "role": role });
            json!({ "results": [{
                "staff": [
                    member("s11", "scenario"), member("s12", "scenario"), member("s13", "scenario"), member("s14", "scenario"),
                    member("s15", "chardesign"), member("s15", "art"), member("s16", "art"), member("s16", "art"), member("s17", "music"), member("s18", "songs"),
                ],
                "va": [
                    { "staff": { "id": "s20", "name": "Side" }, "character": { "vns": [{ "id": "v1", "role": "side" }] } },
                    { "staff": { "id": "s19", "name": "Main", "original": "声" }, "character": { "vns": [{ "id": "v1", "role": "main" }] } },
                ],
                "id": "v1", "relations": [relation("v3", "char", true), relation("v2", "seq", false)],
                "released": "2004-04-28", "devstatus": 0, "length_minutes": 3000, "votecount": 100, "rating": 75.5,
                "tags": [tag("g1", "Drama", 0), tag("g2", "Cats", 0), tag("g3", "Secret", 1)],
                "developers": [{ "id": "p1", "name": "Neko Soft" }],
            }] })
        }
        // The makers. One person wrote and directed both VNs, with another name in v2.
        "/vndb/vn" if body["fields"].as_str().is_some_and(|fields| fields.contains("developers.original")) => {
            let text = body["filters"].to_string();
            let person = |id: &str, name: &str, original: &str| json!({ "id": id, "name": name, "original": original });
            let role = |id: &str, vns: &[(&str, i64)]| {
                let vns: Vec<Value> = vns.iter().map(|(id, spoiler)| json!({ "id": id, "role": "main", "spoiler": spoiler })).collect();
                let original = if id == "c2" { json!("猫12") } else { Value::Null };
                json!({ "staff": person("s1", "Voice", "声"), "character": { "id": id, "name": id, "original": original, "vns": vns } })
            };
            let details = |id: &str| {
                let name = if id == "v1" { "猫太郎" } else { "ねこ" };
                let member = |role: &str| {
                    let mut member = person("s5", "Neko Tarou", name);
                    member["role"] = json!(role);
                    member
                };
                json!({
                    "id": id, "staff": [member("scenario"), member("director"), member("scenario"), member("art")],
                    "developers": [person("p1", "Neko Soft", "猫ソフト")],
                    "va": match id {
                        // The actor has two characters in v1, and c1 is in both VNs. In v2, one more character is a spoiler.
                        "v1" => json!([role("c1", &[("v1", 0), ("v2", 0)]), role("c2", &[("v1", 0)])]),
                        _ => json!([role("c1", &[("v1", 0), ("v2", 0)]), role("c3", &[("v2", 0)]), role("c4", &[("v2", 2)])]),
                    },
                })
            };
            let ids = ["v1", "v2"].into_iter().filter(|id| text.contains(&format!("\"{id}\"")));
            json!({ "results": ids.map(details).collect::<Vec<_>>() })
        }
        "/vndb/vn" => {
            let text = body["filters"].to_string();
            let is_asked = |id: &&str| text.contains(&format!("\"{id}\""));
            let ids = ["v1", "v2", CHINESE_VN].into_iter();
            let ids = ids.filter(|id| text.contains("search") && *id != CHINESE_VN || is_asked(id));
            let details = |id: &str| {
                let mut vn = vn(id);
                (vn["votecount"], vn["rating"]) = (json!(100), json!(75.5));
                vn["tags"] = json!([{ "id": "g1", "name": "Drama", "category": "cont", "rating": 3, "spoiler": 0, "lie": false }]);
                vn["va"] = json!([{ "staff": { "id": "s1", "name": "Voice" }, "character": { "vns": [] } }]);
                vn
            };
            json!({ "results": ids.map(details).collect::<Vec<_>>() })
        }
        "/vndb/character" => json!({
            "results": [
                { "id": "c10", "name": "B", "vns": [{ "id": "v1", "role": "side", "spoiler": 0 }] },
                { "id": "c9", "name": "A", "vns": [{ "id": "v1", "role": "main", "spoiler": 0 }] },
                { "id": "c8", "name": "C", "vns": [{ "id": "v2", "role": "main", "spoiler": 0 }] },
            ],
            "more": false,
        }),
        "/jiten/media-deck/get-media-decks-by-type/4" => json!([
            { "difficultyRaw": 4.5, "links": [{ "linkType": 4, "url": "https://anilist.co/manga/21" }] },
        ]),
        "/jiten/media-deck/get-media-decks-by-type/9" => json!([
            { "difficultyRaw": 1.2, "links": [{ "linkType": 4, "url": "https://anilist.co/manga/20" }] },
        ]),
        "/jiten/media-deck/get-media-decks-by-type/1" => json!([
            { "difficultyRaw": 2.5, "links": [{ "linkType": 4, "url": "https://anilist.co/anime/3/" }] },
            { "difficultyRaw": 1.5, "isTrending": true, "popularityRank": 8, "links": [{ "linkType": 2, "url": "https://vndb.org/v2" }] },
            { "difficultyRaw": -1, "links": null },
        ]),
        "/jiten/media-deck/get-media-decks" if query.contains("mediaType=2") => json!({ "data": [
            { "deckId": 70, "mediaType": 2, "originalTitle": "猫の店", "releaseDate": "2020-01-01", "childrenDeckCount": 8, "links": [] },
        ] }),
        "/jiten/media-deck/get-media-decks" if query.contains("sortBy") => json!({ "data": [], "totalItems": 0 }),
        "/jiten/media-deck/by-link-id/4/1" | "/jiten/media-deck/by-link-id/2/v1" => json!([5]),
        "/jiten/media-deck/6/detail" => json!({ "data": { "mainDeck": {
            "deckId": 6, "mediaType": 7, "links": [{ "linkType": 2, "url": "https://vndb.org/v2" }],
        } } }),
        "/jiten/media-deck/7/detail" => json!({ "data": { "mainDeck": { "deckId": 7, "mediaType": 2, "originalTitle": "猫の店", "links": [] } } }),
        "/jiten/media-deck/5/detail" => {
            json!({ "data": { "mainDeck": { "deckId": 5, "mediaType": 1, "difficultyRaw": 5, "characterCount": 9000 } } })
        }
        "/mangaupdates/series/search" => json!({ "results": [
            { "hit_title": body["search"], "record": { "series_id": 8, "type": "Manga", "title": "Neko" } },
            { "hit_title": format!("{} （小説）", body["search"].as_str().unwrap()), "record": { "series_id": 9, "type": "Novel" } },
        ] }),
        "/tvmaze/search/shows" => json!([
            { "show": { "id": 1, "name": "猫の店", "language": "Japanese", "premiered": "2020-04-01" } },
            { "show": { "id": 2, "name": "猫の国", "language": "Japanese" } },
            { "show": { "id": 3, "name": "Cats", "language": "English" } },
            { "show": { "id": 4, "name": "猫的国度", "language": "Chinese" } },
        ]),
        "/tvmaze/shows/2/seasons" => json!([
            { "number": 1, "premiereDate": "2020-01-05" }, { "number": 2, "premiereDate": "2022-03-10" }, { "number": 3, "premiereDate": null },
        ]),
        "/tvmaze/shows/2" => {
            json!({ "id": 2, "name": "猫の国", "language": "Japanese", "_embedded": { "episodes": [{ "season": 1 }, { "season": 1 }] } })
        }
        "/books" => json!({ "items": [{ "id": "abc", "volumeInfo": { "title": "猫", "language": "ja" } }] }),
        "/open/search.json" if query.contains("nothing") => json!({ "docs": [] }),
        "/open/search.json" => json!({ "docs": [{
            "key": "/works/OL5W", "title": "猫の本", "author_name": ["猫田"], "number_of_pages_median": 120,
        }] }),
        "/youtube/videos" => json!({ "items": [{
            "id": "dQw4w9WgXcQ", "contentDetails": { "duration": "PT1H2M40S" },
            "snippet": { "title": "動画", "channelId": "UC1", "channelTitle": "猫", "thumbnails": {} },
        }] }),
        "/youtube/channels" => json!({ "items": [{ "id": "UC1", "snippet": { "title": "猫チャンネル" } }] }),
        "/youtube/playlistItems" => json!({ "items": [{ "snippet": { "resourceId": { "videoId": "dQw4w9WgXcQ" } } }] }),
        "/youtube/playlists" => json!({ "items": [{ "id": "PL123", "snippet": { "title": "猫集" } }] }),
        "/yt/youtubei/v1/player" if body["videoId"] == "dQw4w9WgXcQ" => json!({
            "playabilityStatus": { "status": "OK" },
            "videoDetails": {
                "videoId": "dQw4w9WgXcQ", "title": "動画", "lengthSeconds": "3760", "channelId": "UC1", "author": "猫",
                "shortDescription": "猫の動画",
                "thumbnail": { "thumbnails": [
                    { "url": "https://i.ytimg.com/vi/dQw4w9WgXcQ/default.jpg", "width": 120 },
                    { "url": "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg", "width": 480 },
                    { "url": "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg", "width": 1920 },
                ] },
            },
        }),
        "/yt/youtubei/v1/player" => json!({ "playabilityStatus": { "status": "ERROR", "reason": "This video is unavailable" } }),
        "/yt/youtubei/v1/browse" if body["browseId"] == "UC1" => json!({ "metadata": { "channelMetadataRenderer": {
            "title": "猫チャンネル", "description": "猫", "externalId": "UC1",
            "avatar": { "thumbnails": [{ "url": "https://yt3.ggpht.com/cat=s900", "width": 900 }] },
        } } }),
        "/yt/youtubei/v1/browse" if body["browseId"] == "VLPL123" => {
            playlist_page("猫集", vec![playlist_video("dQw4w9WgXcQ", "動画", json!("3760"))], None)
        }
        "/yt/youtubei/v1/browse" if body["browseId"] == "VLPL2" => {
            playlist_page("続き", vec![playlist_video("dQw4w9WgXcQ", "動画", json!("3760"))], Some("page2"))
        }
        "/yt/youtubei/v1/browse" if body["continuation"] == "page2" => {
            let mut video = playlist_video("abcdefghijk", "二本目", Value::Null);
            video["playlistVideoRenderer"]["lengthText"] = json!({ "simpleText": "10:00" });
            json!({ "onResponseReceivedActions": [{ "appendContinuationItemsAction": { "continuationItems": [video] } }] })
        }
        "/yt/oembed" if query.contains("dQw4w9WgXcQ") => json!({
            "title": "動画", "author_name": "猫", "author_url": "https://www.youtube.com/@neko",
            "thumbnail_url": "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
        }),
        _ => Value::Null,
    }
}

async fn handle(State(sources): State<Sources>, request: Request) -> Response {
    let (path, query) = (request.uri().path().to_string(), request.uri().query().unwrap_or_default().to_string());
    let bytes = axum::body::to_bytes(request.into_body(), 1 << 20).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap_or_default();
    sources.requests.lock().unwrap().push(format!("{path}?{query} {body}"));
    if sources.down.load(Ordering::SeqCst) {
        return StatusCode::BAD_GATEWAY.into_response();
    }
    let text = format!("{path}?{query} {body}");
    {
        let mut refused = sources.refused.lock().unwrap();
        if let Some(place) = refused.iter().position(|(part, _)| text.contains(part)) {
            let code = refused.remove(place).1;
            return StatusCode::from_u16(code).unwrap().into_response();
        }
    }
    if path == "/jiten/media-deck/5/download" {
        return "\"Word\",\"Occurences\"\n\"の\",\"90\"\n\"猫\",\"6\"\n\"犬\",\"2\"\n".into_response();
    }
    if path == "/page" {
        let html = r#"<title>Site</title><meta property="og:title" content="猫の記事"><meta property="og:image" content="/cover.png">"#;
        return ([("content-type", "text/html; charset=utf-8")], html).into_response();
    }
    if path == "/moved" {
        return (StatusCode::FOUND, [("location", "/page")]).into_response();
    }
    if path == "/cover.png" {
        return b"\x89PNG\r\n\x1a\n".into_response();
    }
    if path.starts_with("/mangaupdates/series/") && path != "/mangaupdates/series/search" {
        let count = sources.volumes.load(Ordering::SeqCst);
        return Json(json!({ "status": format!("{count} Volumes (Ongoing)") })).into_response();
    }
    if path == "/yt/" {
        return r#"<script>ytcfg.set({"INNERTUBE_CLIENT_VERSION":"2.20261201.01.00"});</script>"#.into_response();
    }
    match answer(&path, &query, &body) {
        Value::Null => StatusCode::NOT_FOUND.into_response(),
        answer => Json(answer).into_response(),
    }
}

impl Sources {
    pub async fn start() -> (Self, Config) {
        let sources = Self::default();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let app = Router::new().fallback(handle).with_state(sources.clone());
        tokio::spawn(async move { axum::serve(listener, app).await });
        let config = Config {
            anilist: format!("{base}/anilist"),
            vndb: format!("{base}/vndb"),
            jiten: format!("{base}/jiten"),
            tvmaze: format!("{base}/tvmaze"),
            manga_updates: format!("{base}/mangaupdates"),
            google_books: format!("{base}/books"),
            open_library: format!("{base}/open/search.json"),
            youtube: format!("{base}/youtube"),
            youtube_web: format!("{base}/yt"),
            youtube_key: Some("secret".into()),
            local_links: true,
            ..Config::default()
        };
        (sources, config)
    }

    pub fn set_volumes(&self, count: usize) {
        self.volumes.store(count, Ordering::SeqCst);
    }

    pub fn set_down(&self, down: bool) {
        self.down.store(down, Ordering::SeqCst);
    }

    /// Answers the next request that contains a text with an error status.
    pub fn refuse(&self, text: &str, status: u16) {
        self.refused.lock().unwrap().push((text.into(), status));
    }

    /// All requests since the last call. It forgets them.
    pub fn all(&self) -> Vec<String> {
        std::mem::take(&mut *self.requests.lock().unwrap())
    }

    /// Counts the requests that contain a text, and forgets all requests.
    pub fn take(&self, text: &str) -> usize {
        std::mem::take(&mut *self.requests.lock().unwrap()).iter().filter(|request| request.contains(text)).count()
    }
}
