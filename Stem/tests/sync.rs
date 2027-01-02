//! The sync between computers, without `Server/`: a list of files in place of the repository.
mod common;

use std::collections::BTreeMap;
use std::time::Duration;

use common::{computer, id, names, with, Computer};
use nihongotracker_stem::Store;
use rand::rngs::StdRng;
use rand::{Rng, SeedableRng};
use serde_json::{json, Value};

/// The files of all computers by their path.
#[derive(Default)]
struct Repository(BTreeMap<String, Vec<Value>>);

impl Repository {
    /// One sync of a computer, as `Server/` does it.
    fn sync(&mut self, computer: &Computer) {
        let mut store = computer.stem.store();
        store.start_sending().unwrap();
        let own = store.device().to_string();
        let applied = store.applied().unwrap();
        for (path, entries) in &self.0 {
            if !path.starts_with(&own) && !applied.contains(path) {
                store.apply_file(path, entries).unwrap();
            }
        }
        while let Some((first, last, entries)) = pending(&store) {
            let path = format!("{own}/{first:012}-{last:012}");
            let known = self.0.insert(path.clone(), entries);
            assert!(known.is_none(), "a file never changes");
            store.sent(last, &path).unwrap();
        }
    }
}

/// Small files, so the tests also cover changes of one request in two files.
fn pending(store: &Store) -> Option<(i64, i64, Vec<Value>)> {
    let entries = store.pending(7).unwrap();
    let (first, last) = (entries.first()?.0, entries.last()?.0);
    Some((first, last, entries.iter().map(|(_, entry)| serde_json::from_str(entry).unwrap()).collect()))
}

/// Waits, so the next change is newer for all computers.
async fn later() {
    tokio::time::sleep(Duration::from_millis(3)).await;
}

/// All data that a computer shows.
async fn shown(computer: &Computer) -> Value {
    let mut books = Vec::new();
    for book in names(&computer.get("/resources").await, "_id") {
        books.push(computer.get(&format!("/resources/{book}")).await);
    }
    let mut exercises = Vec::new();
    for exercise in names(&computer.get("/exercises").await, "_id") {
        exercises.push(computer.get(&format!("/exercises/{exercise}")).await);
    }
    json!([computer.get("/topics").await, books, computer.get("/logs?limit=500").await, exercises])
}

async fn statuses(app: &Computer, book: &str) -> String {
    names(&app.get(&format!("/resources/{book}")).await["sections"], "status").join(" ")
}

async fn row(app: &Computer, section: &str, number: i64, result: &str) -> Value {
    let topic = app.topic("Math/Combinatorics").await;
    json!({ "where": { "sectionId": section, "number": number }, "topics": [topic], "difficulty": 3, "result": result })
}

/// Two computers that both have one book with one section.
async fn with_book(repository: &mut Repository) -> (Computer, Computer, String, String) {
    let (one, two) = (computer(), computer());
    let book = one.add_book(&[]).await;
    let section = one.add_section(&book, "5.1").await;
    repository.sync(&one);
    repository.sync(&two);
    (one, two, book, section)
}

#[tokio::test]
async fn the_first_topics_do_not_double_and_do_not_undo_a_change() {
    let mut repository = Repository::default();
    let (one, two) = (computer(), computer());
    let algebra = one.topic("Math/Algebra").await;
    one.call("PATCH", &format!("/topics/{algebra}"), json!({ "name": "Algebra 1" })).await;
    one.call("DELETE", &format!("/topics/{}", one.topic("Math/Trigonometry").await), json!({})).await;
    repository.sync(&one);
    later().await;
    // The second computer is newer, but its first topics are not a change of the user.
    let late = computer();
    for computer in [&two, &late, &one] {
        repository.sync(computer);
    }
    for computer in [&two, &late] {
        assert_eq!(shown(computer).await, shown(&one).await);
        let topics = names(&computer.get("/topics").await, "name");
        assert_eq!(topics.len(), 446);
        assert!(topics.contains(&"Algebra 1".into()));
    }
}

#[tokio::test]
async fn data_from_before_the_first_sync_joins_by_its_real_age() {
    let mut repository = Repository::default();
    let (one, two) = (computer(), computer());
    let algebra = one.topic("Math/Algebra").await;
    let path = format!("/topics/{algebra}");
    one.call("PATCH", &path, json!({ "name": "Old name" })).await;
    later().await;
    two.call("PATCH", &path, json!({ "name": "New name" })).await;
    // The computer with the older change connects last.
    for computer in [&two, &one, &two] {
        repository.sync(computer);
    }
    for computer in [&one, &two] {
        assert_eq!(computer.topic("Math/New name").await, algebra);
    }
}

#[tokio::test]
async fn two_computers_that_log_the_same_new_exercise_get_one() {
    let mut repository = Repository::default();
    let (one, two, book, section) = with_book(&mut repository).await;
    for (computer, day, result) in [(&one, 2, "right"), (&two, 1, "wrong")] {
        let rows = [row(computer, &section, 14, result).await, row(computer, &section, 14 + day, "right").await];
        let log = json!({ "resourceId": book, "date": format!("2026-12-0{day}T10:00:00Z"), "exercises": rows });
        computer.call("POST", "/logs", log).await;
    }
    for computer in [&one, &two, &one] {
        repository.sync(computer);
    }
    for computer in [&one, &two] {
        let list = computer.get(&format!("/exercises?section={section}")).await;
        assert_eq!(list.as_array().unwrap().len(), 3);
        let fourteen = computer.get(&format!("/exercises/{}", id(&list[0]))).await;
        assert_eq!(names(&fourteen["attempts"], "result"), ["wrong", "right"], "all attempts, in the order of their dates");
        assert_eq!(names(&fourteen["attempts"], "source"), ["first", "redo"], "only one is the first try");
        assert_eq!(computer.get("/logs").await["total"], 2);
    }
    assert_eq!(shown(&one).await, shown(&two).await);
}

#[tokio::test]
async fn a_chapter_follows_the_sections_of_two_computers() {
    let mut repository = Repository::default();
    let (one, two) = (computer(), computer());
    let book = one.add_book(&[]).await;
    let text = json!({ "text": "1\n  1.1\n  1.2" });
    let sections = one.call("POST", &format!("/resources/{book}/sections/bulk"), text).await["sections"].clone();
    let ids = names(&sections, "_id");
    repository.sync(&one);
    repository.sync(&two);
    one.call("PATCH", &format!("/sections/{}", ids[1]), json!({ "status": "done" })).await;
    later().await;
    two.call("PATCH", &format!("/sections/{}", ids[2]), json!({ "status": "done" })).await;
    for computer in [&one, &two, &one] {
        repository.sync(computer);
    }
    assert_eq!((statuses(&one, &book).await, statuses(&two, &book).await), ("done done done".into(), "done done done".into()));

    // The user can still set the chapter, and the form of a section that changes no status keeps it.
    later().await;
    one.call("PATCH", &format!("/sections/{}", ids[0]), json!({ "status": "in-progress" })).await;
    later().await;
    one.call("PATCH", &format!("/sections/{}", ids[1]), json!({ "name": "First", "status": "done" })).await;
    for computer in [&one, &two] {
        repository.sync(computer);
        assert_eq!(statuses(computer, &book).await, "in-progress done done");
    }
}

#[tokio::test]
async fn attempts_join_and_an_undo_stays() {
    let mut repository = Repository::default();
    let (one, two, book, section) = with_book(&mut repository).await;
    let log = json!({ "resourceId": book, "date": "2026-12-01T10:00:00Z", "exercises": [row(&one, &section, 1, "wrong").await] });
    let log = one.call("POST", "/logs", log).await;
    let path = format!("/exercises/{}", log["exercises"][0]["exerciseId"].as_str().unwrap());
    repository.sync(&one);
    repository.sync(&two);

    let review = |day: i64| json!({ "result": "right", "date": format!("2026-12-0{day}T10:00:00Z") });
    let undone = one.call("POST", &format!("{path}/attempts"), review(2)).await;
    repository.sync(&one);
    two.call("POST", &format!("{path}/attempts"), review(3)).await;
    // The first computer takes its answer back while the second one still has it.
    one.call("DELETE", &format!("/attempts/{}", id(&undone["attempts"][1])), json!({})).await;
    for _ in 0..2 {
        for computer in [&two, &one] {
            repository.sync(computer);
        }
    }
    for computer in [&one, &two] {
        let dates = names(&computer.get(&path).await["attempts"], "date");
        assert_eq!(dates, ["2026-12-01T10:00:00.000Z", "2026-12-03T10:00:00.000Z"], "the undo stays, the other review stays");
    }
}

#[tokio::test]
async fn a_review_survives_the_deletion_of_the_log_on_another_computer() {
    let mut repository = Repository::default();
    let (one, two, book, section) = with_book(&mut repository).await;
    let log = json!({ "resourceId": book, "exercises": [row(&one, &section, 1, "wrong").await] });
    let log = one.call("POST", "/logs", log).await;
    let path = format!("/exercises/{}", log["exercises"][0]["exerciseId"].as_str().unwrap());
    repository.sync(&one);
    repository.sync(&two);
    one.call("DELETE", &format!("/logs/{}", id(&log)), json!({})).await;
    two.call("POST", &format!("{path}/attempts"), json!({ "result": "right" })).await;
    for computer in [&one, &two, &one] {
        repository.sync(computer);
    }
    for computer in [&one, &two] {
        assert_eq!(computer.get(&path).await["tries"], 1);
        assert_eq!(computer.get("/logs").await["total"], 0);
    }
}

#[tokio::test]
async fn a_deleted_topic_does_not_undo_changes_of_its_records() {
    let mut repository = Repository::default();
    let (one, two) = (computer(), computer());
    let (math, algebra) = (one.topic("Math").await, one.topic("Math/Algebra").await);
    let log = one.call("POST", "/logs", json!({ "topics": [algebra], "minutes": 10 })).await;
    repository.sync(&one);
    repository.sync(&two);
    let path = format!("/logs/{}", id(&log));
    two.call("PATCH", &path, json!({ "note": "written offline" })).await;
    let offline = two.call("POST", "/logs", json!({ "topics": [algebra], "minutes": 20 })).await;
    later().await;
    one.call("DELETE", &format!("/topics/{algebra}"), json!({})).await;
    for computer in [&one, &two, &one] {
        repository.sync(computer);
    }
    for computer in [&one, &two] {
        let log = computer.get(&path).await;
        assert_eq!((&log["note"], &log["topics"]), (&json!("written offline"), &json!([math])));
        assert_eq!(computer.get(&format!("/logs/{}", id(&offline))).await["topics"], json!([math]));
    }
}

#[tokio::test]
async fn opposite_moves_give_the_same_tree_on_both_computers() {
    let mut repository = Repository::default();
    let (one, two) = (computer(), computer());
    let (gases, solutions) = (one.topic("Chemistry/Gases").await, one.topic("Chemistry/Solutions").await);
    let book = one.add_book(&[]).await;
    let (first, second) = (one.add_section(&book, "1").await, one.add_section(&book, "2").await);
    repository.sync(&one);
    repository.sync(&two);
    one.call("PATCH", &format!("/topics/{gases}"), json!({ "parents": [solutions] })).await;
    two.call("PATCH", &format!("/topics/{solutions}"), json!({ "parents": [gases] })).await;
    one.call("PATCH", &format!("/sections/{first}"), json!({ "parent": second })).await;
    two.call("PATCH", &format!("/sections/{second}"), json!({ "parent": first })).await;
    for computer in [&one, &two, &one] {
        repository.sync(computer);
    }
    assert_eq!(shown(&one).await, shown(&two).await);
    let topics = names(&one.get("/topics").await, "name");
    assert!(topics.contains(&"Gases".into()) && topics.contains(&"Solutions".into()), "no topic is lost");
    assert_eq!(one.get(&format!("/resources/{book}")).await["sections"].as_array().unwrap().len(), 2);
    // The user can repair the tree.
    let chemistry = one.topic("Chemistry").await;
    for topic in [&gases, &solutions] {
        one.call("PATCH", &format!("/topics/{topic}"), json!({ "parents": [chemistry] })).await;
    }
}

#[tokio::test]
async fn opposite_merges_keep_one_topic() {
    let mut repository = Repository::default();
    let (one, two) = (computer(), computer());
    let (gases, solutions) = (one.topic("Chemistry/Gases").await, one.topic("Chemistry/Solutions").await);
    let log = one.call("POST", "/logs", json!({ "topics": [solutions], "minutes": 10 })).await;
    repository.sync(&one);
    repository.sync(&two);
    one.call("POST", &format!("/topics/{gases}/merge"), json!({ "into": solutions })).await;
    two.call("POST", &format!("/topics/{solutions}/merge"), json!({ "into": gases })).await;
    for computer in [&one, &two, &one] {
        repository.sync(computer);
    }
    for computer in [&one, &two] {
        assert_eq!(computer.get(&format!("/logs/{}", id(&log))).await["topics"], json!([gases]));
        assert_eq!(computer.topic("Chemistry/Gases").await, gases);
    }
    one.call("DELETE", &format!("/topics/{gases}"), json!({})).await;
    let chemistry = one.topic("Chemistry").await;
    assert_eq!(one.get(&format!("/logs/{}", id(&log))).await["topics"], json!([chemistry]));
}

#[tokio::test]
async fn a_restored_copy_goes_to_the_other_computers() {
    let mut repository = Repository::default();
    let (one, two) = (computer(), computer());
    let algebra = one.topic("Math/Algebra").await;
    one.call("POST", "/logs", json!({ "topics": [algebra], "minutes": 10 })).await;
    let file = std::env::temp_dir().join(format!("stem-copy-{}.db", one.stem.store().device()));
    one.stem.store().copy_to(&file).unwrap();
    one.call("POST", "/logs", json!({ "topics": [algebra], "minutes": 20 })).await;
    repository.sync(&one);
    repository.sync(&two);
    let copy = Store::open(&file).unwrap();
    assert_ne!(copy.device(), one.stem.store().device(), "a copy has no values of the sync");
    one.stem.store().replace_with(&copy).unwrap();
    drop(copy);
    std::fs::remove_file(&file).unwrap();
    repository.sync(&one);
    repository.sync(&two);
    for computer in [&one, &two] {
        let logs = computer.get("/logs").await;
        assert_eq!((&logs["total"], &logs["logs"][0]["minutes"]), (&json!(1), &json!(10)));
    }
}

#[tokio::test]
async fn another_repository_gets_everything_again() {
    let (mut old, mut new) = (Repository::default(), Repository::default());
    let (one, two) = (computer(), computer());
    one.add_book(&[]).await;
    old.sync(&one);
    one.stem.store().forget_repository().unwrap();
    new.sync(&one);
    new.sync(&two);
    assert_eq!(shown(&one).await, shown(&two).await);
}

/// A new computer starts with a backup, and the first one went on since then.
#[tokio::test]
async fn an_older_copy_replaces_nothing_newer() {
    let mut files = Repository::default();
    let (one, two) = (computer(), computer());
    let algebra = one.topic("Math/Algebra").await;
    let log = |minutes: i64| json!({ "topics": [algebra], "minutes": minutes });
    let mut logs = Vec::new();
    for minutes in [60, 30, 20] {
        logs.push(id(&one.call("POST", "/logs", log(minutes)).await));
    }
    let folder = std::env::temp_dir().join(format!("stem-older-copy-{}", std::process::id()));
    std::fs::create_dir_all(&folder).unwrap();
    let file = folder.join("copy.db");
    let _ = std::fs::remove_file(&file);
    one.stem.store().copy_to(&file).unwrap();
    later().await;
    one.call("PATCH", &format!("/logs/{}", logs[0]), json!({ "minutes": 90 })).await;
    one.call("DELETE", &format!("/logs/{}", logs[1]), json!({})).await;
    one.call("PATCH", &format!("/topics/{algebra}"), json!({ "name": "My algebra" })).await;
    files.sync(&one);

    later().await;
    let copy = Store::open(&file).unwrap();
    two.stem.store().replace_with(&copy).unwrap();
    two.call("PATCH", &format!("/logs/{}", logs[2]), json!({ "minutes": 25 })).await;
    files.sync(&two);
    files.sync(&one);
    let new = with(copy);
    files.sync(&new);
    for computer in [&one, &two, &new] {
        let list = computer.get("/logs").await;
        let mut minutes: Vec<i64> = list["logs"].as_array().unwrap().iter().map(|log| log["minutes"].as_i64().unwrap()).collect();
        minutes.sort();
        assert_eq!(minutes, [25, 90]);
        let topics = computer.get("/topics").await;
        assert!(names(&topics, "name").contains(&"My algebra".to_string()));
    }
    std::fs::remove_dir_all(&folder).unwrap();
}

#[tokio::test]
async fn keeps_fields_of_a_newer_version_and_skips_broken_entries() {
    let app = computer();
    let algebra = app.topic("Math/Algebra").await;
    let entry = |kind: &str, id: &str, body: Value| json!({ "kind": kind, "id": id, "s": "8999999999999999-x", "b": body });
    let body = json!({ "_id": algebra, "name": "Algebra", "parents": [app.topic("Math").await], "icon": "sigma", "fieldTimes": { "name": "2026-12-22T00:00:00Z" } });
    let entries = [
        entry("topic", &algebra, body),
        entry("goal", "g", json!({ "_id": "g" })),
        entry("log", "a", json!({ "_id": "b" })),
        json!({ "kind": "topic" }),
        json!(7),
    ];
    assert_eq!(app.stem.store().apply_file("x/1", &entries).unwrap(), 1);
    assert!(app.stem.store().applied().unwrap().contains("x/1"));
    app.call("PATCH", &format!("/topics/{algebra}"), json!({ "order": 9 })).await;
    let mut store = app.stem.store();
    store.start_sending().unwrap();
    let sent = store.pending(1000).unwrap().into_iter().map(|(_, text)| serde_json::from_str::<Value>(&text).unwrap());
    let sent = sent.into_iter().find(|entry| entry["id"] == algebra.as_str()).unwrap();
    assert_eq!((&sent["b"]["icon"], &sent["b"]["order"]), (&json!("sigma"), &json!(9)));
    // An older version saved this field, and no version reads it now.
    assert!(sent["b"]["fieldTimes"].is_object());
    assert!(sent["s"].as_str().unwrap() > "8999999999999999-x", "a change is newer than all known changes");
}

#[test]
fn opens_a_file_again() {
    let folder = std::env::temp_dir().join(format!("stem-open-{}", std::process::id()));
    std::fs::create_dir_all(&folder).unwrap();
    let file = folder.join("stem.db");
    let device = Store::open(&file).unwrap().device().to_string();
    let store = Store::open(&file).unwrap();
    assert_eq!(store.device(), device);
    assert_eq!(store.pending_count(), 0);
    drop(store);
    std::fs::remove_dir_all(&folder).unwrap();
}

/// Random changes and syncs on three computers. In the end, all of them must show the same data.
#[test]
fn random_changes_give_the_same_data_everywhere() {
    let run = |seed| tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap().block_on(random_changes(seed));
    std::thread::scope(|threads| (0..6).for_each(|seed| drop(threads.spawn(move || run(seed)))));
}

async fn random_changes(seed: u64) {
    let mut random = StdRng::seed_from_u64(seed);
    let mut repository = Repository::default();
    let computers = [computer(), with(Store::in_memory().unwrap()), computer()];
    let book = computers[0].add_book(&[]).await;
    for name in ["1", "2", "3"] {
        computers[0].add_section(&book, name).await;
    }
    for computer in &computers {
        repository.sync(computer);
    }
    for step in 0..150 {
        let computer = &computers[random.random_range(0..3)];
        change(computer, &book, &mut random, step).await;
        if random.random_range(0..6) == 0 {
            repository.sync(&computers[random.random_range(0..3)]);
        }
    }
    for _ in 0..2 {
        for computer in &computers {
            repository.sync(computer);
        }
    }
    let first = shown(&computers[0]).await;
    assert!(first[2]["total"].as_i64().unwrap() > 5, "the changes made logs");
    for computer in &computers[1..] {
        assert_eq!(shown(computer).await, first, "seed {seed}");
    }
}

/// One random request. The server can refuse it, for example a loop in the tree.
async fn change(app: &Computer, book: &str, random: &mut StdRng, step: i64) {
    let mut pick = |list: Vec<String>| (!list.is_empty()).then(|| list[random.random_range(0..list.len())].clone());
    let topics = names(&app.get("/topics").await, "_id");
    let (topic, other) = (pick(topics.clone()).unwrap(), pick(topics).unwrap());
    let sections = names(&app.get(&format!("/resources/{book}")).await["sections"], "_id");
    let (section, chapter) = (pick(sections.clone()), pick(sections));
    let log = pick(names(&app.get("/logs?limit=500").await["logs"], "_id"));
    let exercise = pick(names(&app.get("/exercises").await, "_id"));
    let result = if random.random_range(0..2) == 0 { "right" } else { "wrong" };
    let number = random.random_range(1..12);
    let place = json!({ "sectionId": section, "number": number });
    let row = json!({ "where": place, "topics": [topic], "difficulty": 1 + number % 5, "result": result });
    let request = match (random.random_range(0..18), log, exercise) {
        (0, ..) => ("POST", "/topics".to_string(), json!({ "name": format!("T{step}"), "parents": [topic] })),
        (1, ..) => ("PATCH", format!("/topics/{topic}"), json!({ "parents": [other] })),
        (2, ..) => ("DELETE", format!("/topics/{topic}"), json!({})),
        (3, ..) => ("POST", format!("/topics/{topic}/merge"), json!({ "into": other })),
        (4, ..) => ("PATCH", format!("/sections/{}", section.unwrap_or_default()), json!({ "parent": chapter })),
        (5, Some(log), _) => ("DELETE", format!("/logs/{log}"), json!({})),
        (6, Some(log), _) => ("PATCH", format!("/logs/{log}"), json!({ "exercises": [row], "minutes": number })),
        (7 | 8, _, Some(exercise)) => ("POST", format!("/exercises/{exercise}/attempts"), json!({ "result": result })),
        (9, _, Some(exercise)) => ("PATCH", format!("/exercises/{exercise}"), json!({ "where": place, "join": true })),
        (10, _, Some(exercise)) => ("DELETE", format!("/exercises/{exercise}"), json!({})),
        (16, _, Some(exercise)) => ("POST", format!("/exercises/{exercise}/photos?kind=problem"), json!({})),
        (17, _, Some(exercise)) => ("PATCH", format!("/exercises/{exercise}"), json!({ "problem": format!("Problem {step}") })),
        (11 | 12, ..) => {
            let status = ["not-started", "in-progress", "done"][random.random_range(0..3)];
            ("PATCH", format!("/sections/{}", section.unwrap_or_default()), json!({ "status": status }))
        }
        _ => ("POST", "/logs".to_string(), json!({ "resourceId": book, "exercises": [row.clone(), row] })),
    };
    let (status, answer) = app.send(request.0, &request.1, None, request.2).await;
    assert!(status < 500, "{} {}: {answer}", request.0, request.1);
}

#[tokio::test]
async fn problems_of_two_computers_join() {
    let mut repository = Repository::default();
    let (one, two, book, section) = with_book(&mut repository).await;
    let log = json!({ "resourceId": book, "exercises": [row(&one, &section, 1, "wrong").await] });
    let log = one.call("POST", "/logs", log).await;
    let path = format!("/exercises/{}", log["exercises"][0]["exerciseId"].as_str().unwrap());
    repository.sync(&one);
    repository.sync(&two);

    one.call("POST", &format!("{path}/photos?kind=problem"), json!({})).await;
    one.call("PATCH", &path, json!({ "problem": "2 + 2" })).await;
    later().await;
    // This change of the exercise is newer, and the computer does not know the problem yet.
    two.call("PATCH", &path, json!({ "note": "newer" })).await;
    two.call("POST", &format!("{path}/photos?kind=work"), json!({})).await;
    for computer in [&one, &two, &one] {
        repository.sync(computer);
    }
    for computer in [&one, &two] {
        let exercise = computer.get(&path).await;
        assert_eq!((names(&exercise["photos"], "kind").join(" "), &exercise["note"], &exercise["problem"]), ("problem work".into(), &json!("newer"), &json!("2 + 2")));
    }
    assert_eq!(one.stem.pictures(), two.stem.pictures());

    // A new photo in place of the old one, and then the delete of the exercise.
    let old = id(&two.get(&path).await["photos"][0]);
    two.call("POST", &format!("{path}/photos?kind=problem"), json!({})).await;
    two.call("DELETE", &format!("/photos/{old}"), json!({})).await;
    repository.sync(&two);
    repository.sync(&one);
    assert_eq!(names(&one.get(&path).await["photos"], "kind"), ["work", "problem"]);
    assert_eq!(one.get(&path).await["photos"], two.get(&path).await["photos"]);
    one.call("DELETE", &path, json!({})).await;
    repository.sync(&one);
    repository.sync(&two);
    assert!(two.stem.pictures().is_empty());
}

#[tokio::test]
async fn an_update_reads_the_problems_that_the_older_version_skipped() {
    let folder = std::env::temp_dir().join(format!("stem-photos-update-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&folder);
    std::fs::create_dir_all(&folder).unwrap();
    let path = folder.join("stem.db");
    let exercise = json!({ "_id": "e", "where": { "text": "Page 3" }, "difficulty": 1 });
    let problem = json!({ "_id": "e", "text": "2 + 2" });
    let photo = json!({ "_id": "p", "exerciseId": "e", "kind": "problem", "url": "/files/a.jpg", "createdAt": "2026-12-26T00:00:00.000Z" });
    let entry = |kind: &str, id: &str, body: &Value| json!({ "kind": kind, "id": id, "s": "0000000000000001-x", "b": body });
    let file = [entry("exercise", "e", &exercise), entry("photo", "p", &photo), entry("problem", "e", &problem)];
    Store::open(&path).unwrap().apply_file("other/1", &file).unwrap();
    // Version 5 skipped the kinds that it did not know.
    let db = rusqlite::Connection::open(&path).unwrap();
    db.execute_batch(
        "DELETE FROM documents WHERE kind IN ('photo', 'problem'); DELETE FROM sync_stamps WHERE key IN ('photo/p', 'problem/e');
         UPDATE sync_info SET value = 'skipped' WHERE key = 'applied:other/1'; PRAGMA user_version = 5;",
    )
    .unwrap();
    drop(db);
    let mut store = Store::open(&path).unwrap();
    assert!(!store.applied().unwrap().contains("other/1"), "the update reads the file again");
    store.apply_file("other/1", &file).unwrap();
    let app = with(store);
    app.call("POST", "/logs", json!({ "exercises": [{ "exerciseId": "e", "topics": [app.topic("Math").await], "difficulty": 1, "result": "right" }] })).await;
    let shown = app.get("/exercises/e").await;
    assert_eq!((&shown["problem"], &shown["photos"][0]["url"]), (&json!("2 + 2"), &json!("/files/a.jpg")));
    drop(app);
    let _ = std::fs::remove_dir_all(&folder);
}

#[tokio::test]
async fn settings_sync_and_an_update_reads_the_old_files_again() {
    let mut repository = Repository::default();
    let folder = std::env::temp_dir().join(format!("stem-update-{}", std::process::id()));
    std::fs::create_dir_all(&folder).unwrap();
    let file = folder.join("stem.db");
    let one = computer();
    one.call("PATCH", "/settings", json!({ "desiredRetention": 0.85 })).await;
    repository.sync(&one);
    {
        let old = with(Store::open(&file).unwrap());
        repository.sync(&old);
        assert_eq!(old.get("/settings").await["desiredRetention"], 0.85);
    }
    // Version 1 skipped the settings of the file, because it did not know them.
    let db = rusqlite::Connection::open(&file).unwrap();
    db.execute_batch("DELETE FROM documents WHERE kind = 'settings'; DELETE FROM sync_stamps WHERE key = 'settings/settings'; PRAGMA user_version = 1;").unwrap();
    drop(db);
    let updated = with(Store::open(&file).unwrap());
    assert_eq!(updated.get("/settings").await["desiredRetention"], 0.9);
    repository.sync(&updated);
    assert_eq!(updated.get("/settings").await["desiredRetention"], 0.85);
    drop(updated);
    let _ = std::fs::remove_dir_all(&folder);
}

#[tokio::test]
async fn an_update_finds_the_goals_that_the_last_version_skipped() {
    let folder = std::env::temp_dir().join(format!("nihongotracker-stem-goals-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&folder);
    std::fs::create_dir_all(&folder).unwrap();
    let path = folder.join("stem.db");
    let mut store = Store::open(&path).unwrap();
    let goal = json!({ "_id": "g", "metric": "minutes", "period": "daily", "target": 30, "createdAt": "2026-12-22T00:00:00.000Z" });
    let file = [json!({ "kind": "goal", "id": "g", "s": "0000000000000001-x", "b": goal })];
    store.apply_file("other/1", &file).unwrap();
    drop(store);
    // Version 2 did not know the goals.
    let db = rusqlite::Connection::open(&path).unwrap();
    db.execute_batch("DELETE FROM documents WHERE kind = 'goal'; DELETE FROM sync_stamps WHERE key = 'goal/g'; PRAGMA user_version = 2;").unwrap();
    drop(db);
    let mut store = Store::open(&path).unwrap();
    assert!(store.applied().unwrap().is_empty());
    store.apply_file("other/1", &file).unwrap();
    assert_eq!(common::with(store).get("/goals").await[0]["target"], 30);
    let _ = std::fs::remove_dir_all(&folder);
}

#[test]
fn reads_a_file_with_unknown_records_again_after_a_start() {
    let path = std::env::temp_dir().join(format!("nihongotracker-stem-skip-{}.db", std::process::id()));
    let _ = std::fs::remove_file(&path);
    let mut store = Store::open(&path).unwrap();
    store.apply_file("other/1", &[json!({ "kind": "future", "id": "a", "s": "1-x", "b": {} }), Value::Null]).unwrap();
    store.apply_file("other/2", &[]).unwrap();
    assert_eq!(store.applied().unwrap().len(), 2, "one program reads a file only once");
    drop(store);
    let store = Store::open(&path).unwrap();
    assert_eq!(store.applied().unwrap().into_iter().collect::<Vec<_>>(), ["other/2"]);
    drop(store);
    std::fs::remove_file(path).unwrap();
}

#[tokio::test]
async fn a_restored_log_comes_back_on_the_other_computer() {
    let mut repository = Repository::default();
    let (one, two, book, section) = with_book(&mut repository).await;
    let log = json!({ "resourceId": book, "sections": [section], "doneSections": [section], "minutes": 5, "exercises": [row(&one, &section, 1, "right").await] });
    let log = id(&one.call("POST", "/logs", log).await);
    repository.sync(&one);
    repository.sync(&two);
    let before = shown(&two).await;
    later().await;
    one.call("DELETE", &format!("/logs/{log}"), json!({})).await;
    repository.sync(&one);
    repository.sync(&two);
    assert_eq!(two.get("/logs").await["total"], 0);
    assert_eq!(two.get("/logs/deleted").await, json!([]), "the computer of the delete keeps it");
    later().await;
    one.call("POST", "/logs/deleted/restore", json!({ "ids": [log] })).await;
    repository.sync(&one);
    repository.sync(&two);
    assert_eq!(shown(&two).await, before);
    assert_eq!(shown(&one).await, before);
}

#[tokio::test]
async fn a_deleted_log_stays_after_a_restart_for_30_days() {
    let file = std::env::temp_dir().join(format!("stem-deleted-{}.db", std::process::id()));
    let app = with(Store::open(&file).unwrap());
    let log = json!({ "topics": [app.topic("Math").await], "minutes": 5 });
    let log = id(&app.call("POST", "/logs", log).await);
    app.call("DELETE", &format!("/logs/{log}"), json!({})).await;
    drop(app);
    let app = with(Store::open(&file).unwrap());
    let now = chrono::Utc::now();
    app.stem.store().forget_deleted_logs(now + chrono::Duration::days(29)).unwrap();
    assert_eq!(app.get("/logs/deleted").await[0]["_id"], json!(log));
    app.stem.store().forget_deleted_logs(now + chrono::Duration::days(31)).unwrap();
    assert_eq!(app.get("/logs/deleted").await, json!([]));
    drop(app);
    let _ = std::fs::remove_file(&file);
}

/// Two computers change links and marks before a sync.
#[tokio::test]
async fn links_and_marks_of_skills_join() {
    let (one, two) = (computer(), computer());
    let chain = one.topic("Math/Calculus/Chain rule").await;
    let lines = one.topic("Math/Geometry/Equations of a line").await;
    let mean = one.topic("Math/Calculus/Mean value theorem").await;
    let path = |id: &str| format!("/skills/{id}");
    let needs = |skills: &Value, id: &str| skills.as_array().unwrap().iter().find(|skill| skill["_id"] == id).unwrap()["needs"].clone();
    let with = |list: Value, id: &str| json!([list.as_array().unwrap().clone(), vec![json!(id)]].concat());
    let before = one.get("/skills").await;
    // Together, these links make a loop.
    one.call("PATCH", &path(&chain), json!({ "needs": with(needs(&before, &chain), &mean), "known": true })).await;
    two.call("PATCH", &path(&mean), json!({ "needs": with(needs(&before, &mean), &chain) })).await;
    two.call("PATCH", &path(&lines), json!({ "known": false })).await;
    two.call("PATCH", &path(&mean), json!({ "known": true })).await;
    one.call("PUT", &format!("/targets/{chain}"), json!({})).await;
    later().await;
    two.call("PUT", &format!("/targets/{lines}"), json!({})).await;
    let mut repository = Repository::default();
    for computer in [&one, &two, &one, &two] {
        repository.sync(computer);
    }
    let (first, second) = (one.get("/skills").await, two.get("/skills").await);
    assert_eq!(first, second);
    let has = |id: &str, need: &str| needs(&first, id).as_array().unwrap().contains(&json!(need));
    assert!(has(&chain, &mean) != has(&mean, &chain), "one link of the loop stays");
    let known = |id: &str| first.as_array().unwrap().iter().find(|skill| skill["_id"] == id).unwrap()["known"].clone();
    assert_eq!((known(&chain), known(&mean)), (json!("marked"), json!("marked")));
    let next = one.get("/skills/next").await;
    assert_eq!(next, two.get("/skills/next").await);
    assert_eq!(names(&next["targets"], "_id"), [chain, lines]);
}
