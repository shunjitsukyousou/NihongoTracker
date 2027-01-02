//! Resources and sections through their routes.
mod common;

use common::{computer, id, names};
use serde_json::{json, Value};

#[tokio::test]
async fn keeps_a_resource() {
    let app = computer();
    let combinatorics = app.topic("Math/Combinatorics").await;
    let book = json!({
        "kind": "textbook", "title": " Concrete Mathematics ", "authors": ["Graham", "Knuth"], "level": 4,
        "link": "https://example.com/book", "length": { "unit": "pages", "total": 640 }, "topics": [combinatorics],
    });
    let book = app.call("POST", "/resources", book).await;
    assert_eq!((&book["title"], &book["status"], &book["level"]), (&json!("Concrete Mathematics"), &json!("active"), &json!(4)));
    let path = format!("/resources/{}", id(&book));
    let changed = app.call("PATCH", &path, json!({ "level": 5, "link": null })).await;
    assert_eq!((&changed["level"], &changed["link"], &changed["length"]["total"]), (&json!(5), &json!(null), &json!(640)));

    let no_level = json!({ "kind": "textbook", "title": "A" });
    assert_eq!(app.fails("POST", "/resources", no_level).await, (400, "stem.levelRequired".into()));
    let no_title = json!({ "kind": "textbook", "level": 1 });
    assert_eq!(app.fails("POST", "/resources", no_title).await, (400, "stem.titleRequired".into()));
    assert_eq!(app.fails("PATCH", &path, json!({ "link": "javascript:alert(1)" })).await.1, "stem.invalidLink");
    assert_eq!(app.fails("PATCH", &path, json!({ "level": 6 })).await.1, "stem.levelRequired");
    assert_eq!(app.fails("PATCH", &path, json!({ "kind": "scroll" })).await.0, 400);
}

#[tokio::test]
async fn a_deleted_resource_stays_in_its_logs() {
    let app = computer();
    let book = app.add_book(&[&app.topic("Math/Algebra").await]).await;
    let section = app.add_section(&book, "1 Recurrent problems").await;
    let row = json!({ "where": { "sectionId": section, "number": 1 }, "topics": [app.topic("Math").await], "difficulty": 1, "result": "right" });
    let log = app.call("POST", "/logs", json!({ "resourceId": book, "sections": [section], "minutes": 20, "exercises": [row] })).await;
    app.call("DELETE", &format!("/resources/{book}"), json!({})).await;
    assert_eq!(app.get("/resources").await, json!([]));
    assert_eq!(app.fails("GET", &format!("/resources/{book}"), json!({})).await, (404, "stem.resourceNotFound".into()));
    let path = format!("/logs/{}", id(&log));
    let log = app.get(&path).await;
    assert_eq!(log["resource"]["title"], "Concrete Mathematics");
    assert_eq!(log["sectionNames"], json!(["1 Recurrent problems"]));
    assert_eq!(app.call("PATCH", &path, json!({ "minutes": 25 })).await["minutes"], 25, "the log can still change");
}

#[tokio::test]
async fn reads_a_table_of_contents() {
    let app = computer();
    let book = app.add_book(&[]).await;
    let text = "  1 Sums\n    1.1 Notation\n\t  1.2 Sums and recurrences\n\n  2 Binomial coefficients\n    2.1 Basic identities\n";
    let answer = app.call("POST", &format!("/resources/{book}/sections/bulk"), json!({ "text": text })).await;
    let sections = &answer["sections"];
    assert_eq!(
        names(sections, "name"),
        ["1 Sums", "1.1 Notation", "1.2 Sums and recurrences", "2 Binomial coefficients", "2.1 Basic identities"]
    );
    assert_eq!(sections[0]["parent"], json!(null));
    assert_eq!((&sections[1]["parent"], &sections[2]["parent"]), (&sections[0]["_id"], &sections[0]["_id"]));
    assert_eq!(sections[4]["parent"], sections[3]["_id"]);

    let ids = names(sections, "_id");
    let order = json!({ "sections": [ids[3], ids[4], ids[0], ids[2], ids[1]] });
    let answer = app.call("PUT", &format!("/resources/{book}/sections/order"), order).await;
    assert_eq!(names(&answer["sections"], "_id"), [&*ids[3], &*ids[4], &*ids[0], &*ids[2], &*ids[1]]);
    let missing = json!({ "sections": [ids[0]] });
    assert_eq!(app.fails("PUT", &format!("/resources/{book}/sections/order"), missing).await, (409, "stem.sectionsChanged".into()));

    // The sections of a deleted chapter move to the first level.
    let answer = app.call("DELETE", &format!("/sections/{}", ids[0]), json!({})).await;
    assert_eq!(answer["sections"].as_array().unwrap().len(), 4);
    assert!(answer["sections"].as_array().unwrap().iter().filter(|section| section["parent"].is_null()).count() == 3);
}

#[tokio::test]
async fn sections_have_two_levels_and_one_resource() {
    let app = computer();
    let (book, other) = (app.add_book(&[]).await, app.add_book(&[]).await);
    let (chapter, section, single) =
        (app.add_section(&book, "5").await, app.add_section(&book, "5.1").await, app.add_section(&book, "6").await);
    let path = format!("/sections/{section}");
    let body = json!({ "parent": chapter, "pages": { "from": 153, "to": 174 }, "exerciseCount": 46, "status": "in-progress" });
    let answer = app.call("PATCH", &path, body).await;
    assert_eq!(answer["sections"][1]["exercises"], json!({ "tried": 0, "right": 0, "count": 46, "lastNumber": null }));
    let too_deep = |parent: &str| json!({ "parent": parent });
    assert_eq!(app.fails("PATCH", &format!("/sections/{single}"), too_deep(&section)).await.1, "stem.sectionTooDeep");
    assert_eq!(app.fails("PATCH", &format!("/sections/{chapter}"), too_deep(&single)).await.1, "stem.sectionTooDeep");
    assert_eq!(app.fails("PATCH", &path, too_deep(&section)).await.1, "stem.sectionTooDeep");
    let foreign = app.add_section(&other, "1").await;
    assert_eq!(app.fails("PATCH", &path, too_deep(&foreign)).await.1, "stem.sectionOfOtherResource");
    assert_eq!(app.fails("PATCH", &path, json!({ "pages": { "from": 5, "to": 4 } })).await.1, "stem.invalidPages");
    let log = json!({ "resourceId": book, "sections": [foreign], "minutes": 5 });
    assert_eq!(app.fails("POST", "/logs", log).await.1, "stem.sectionOfOtherResource");
}

#[tokio::test]
async fn shows_the_numbers_of_sections_and_resources() {
    let app = computer();
    let binomials = app.topic("Math/Combinatorics").await;
    let book = app.add_book(&[&binomials]).await;
    let (one, two) = (app.add_section(&book, "5.1").await, app.add_section(&book, "5.2").await);
    let row = |number: i64, result: &str| json!({ "where": { "sectionId": one, "number": number }, "topics": [binomials], "difficulty": 3, "result": result });
    app.call("POST", "/logs", json!({
        "resourceId": book, "sections": [one, two], "minutes": 60, "date": "2026-12-01T10:00:00Z",
        "exercises": [row(1, "right"), row(2, "wrong"), row(5, "right")],
    })).await;
    app.call("POST", "/logs", json!({
        "resourceId": book, "sections": [one], "minutes": 30, "date": "2026-12-02T10:00:00Z", "exercises": [row(2, "right")],
    })).await;
    let view = app.get(&format!("/resources/{book}")).await;
    assert_eq!((&view["minutes"], &view["logs"]), (&json!(90), &json!(2)));
    assert_eq!(view["lastSections"], json!([one]), "the form selects the sections of the newest log");
    let first = &view["sections"][0];
    assert_eq!(first["minutes"], 90, "a log on two sections shows its full time on each one");
    assert_eq!(
        first["exercises"],
        json!({ "tried": 3, "right": 2, "count": 5, "lastNumber": 5 }),
        "a redo does not raise the accuracy, and the highest number is the count"
    );
    assert_eq!((&view["sections"][1]["minutes"], &view["sections"][1]["exercises"]["tried"]), (&json!(60), &json!(0)));
}

#[tokio::test]
async fn logs_and_sections_change_the_status() {
    let app = computer();
    let book = app.add_book(&[&app.topic("Math").await]).await;
    let text = "1\n  1.1\n  1.2\n2";
    let answer = app.call("POST", &format!("/resources/{book}/sections/bulk"), json!({ "text": text })).await;
    let ids = names(&answer["sections"], "_id");
    let (chapter, one, two, other) = (&ids[0], &ids[1], &ids[2], &ids[3]);
    let path = |id: &str| format!("/sections/{id}");
    let statuses = || async { names(&app.get(&format!("/resources/{book}")).await["sections"], "status").join(" ") };
    let log = |fields: Value| {
        let mut log = json!({ "resourceId": book, "minutes": 5 });
        log.as_object_mut().unwrap().extend(fields.as_object().unwrap().clone());
        log
    };

    // A log starts its section, and the section starts its chapter.
    let first = app.call("POST", "/logs", log(json!({ "sections": [one] }))).await;
    assert_eq!(statuses().await, "in-progress in-progress not-started not-started");
    app.call("POST", "/logs", log(json!({ "sections": [one], "doneSections": [one] }))).await;
    assert_eq!(statuses().await, "in-progress done not-started not-started");
    // The last section finishes the chapter. The other section of the log is in progress.
    app.call("POST", "/logs", log(json!({ "sections": [two, other], "doneSections": [two] }))).await;
    assert_eq!(statuses().await, "done done done in-progress");
    // A later log or an edit without the list keeps a section that is done.
    app.call("POST", "/logs", log(json!({ "sections": [one] }))).await;
    let first = format!("/logs/{}", id(&first));
    app.call("PATCH", &first, json!({ "minutes": 9 })).await;
    assert_eq!(statuses().await, "done done done in-progress");
    app.call("PATCH", &first, json!({ "doneSections": [] })).await;
    assert_eq!(statuses().await, "in-progress in-progress done in-progress");
    app.call("PATCH", &path(one), json!({ "status": "done" })).await;
    assert_eq!(statuses().await, "done done done in-progress");

    // A new section opens the chapter again, and the chapter is done when that section goes.
    let new = json!({ "name": "1.3", "parent": chapter });
    let new = app.call("POST", &format!("/resources/{book}/sections"), new).await["sectionId"].as_str().unwrap().to_string();
    assert_eq!(statuses().await, "in-progress done done not-started in-progress");
    app.call("DELETE", &path(&new), json!({})).await;
    assert_eq!(statuses().await, "done done done in-progress");
    // The same for a section that moves in and out.
    app.call("PATCH", &path(other), json!({ "parent": chapter })).await;
    assert_eq!(statuses().await, "in-progress done done in-progress");
    app.call("PATCH", &path(other), json!({ "parent": null })).await;
    assert_eq!(statuses().await, "done done done in-progress");

    // The user can set a chapter by hand. A change of only the name keeps it.
    app.call("PATCH", &path(chapter), json!({ "status": "not-started" })).await;
    app.call("PATCH", &path(one), json!({ "name": "1.1 Sums" })).await;
    assert_eq!(statuses().await, "not-started done done in-progress");

    let wrong = log(json!({ "sections": [one], "doneSections": [two] }));
    assert_eq!(app.fails("POST", "/logs", wrong).await.0, 400, "only sections of the log");
}

#[tokio::test]
async fn a_deleted_log_takes_its_status_back() {
    let app = computer();
    let book = app.add_book(&[&app.topic("Math").await]).await;
    let answer = app.call("POST", &format!("/resources/{book}/sections/bulk"), json!({ "text": "1\n  1.1\n  1.2" })).await;
    let ids = names(&answer["sections"], "_id");
    let (chapter, one, two) = (&ids[0], &ids[1], &ids[2]);
    let statuses = || async { names(&app.get(&format!("/resources/{book}")).await["sections"], "status").join(" ") };
    let add = |day: u8, sections: Value, done: Value| {
        let date = format!("2026-12-{day:02}T10:00:00Z");
        let log = json!({ "resourceId": book, "minutes": 5, "date": date, "sections": sections, "doneSections": done });
        let app = &app;
        async move { id(&app.call("POST", "/logs", log).await) }
    };
    let delete = |log: String| {
        let app = &app;
        async move { app.call("DELETE", &format!("/logs/{log}"), json!({})).await }
    };
    let none = "not-started not-started not-started";

    // The only log.
    delete(add(1, json!([one]), json!([])).await).await;
    assert_eq!(statuses().await, none);
    delete(add(1, json!([one]), json!([one])).await).await;
    assert_eq!(statuses().await, none);

    // The log that finished the section, with an older log.
    let first = add(1, json!([one]), json!([])).await;
    let last = add(2, json!([one, two]), json!([one, two])).await;
    assert_eq!(statuses().await, "done done done");
    delete(last).await;
    assert_eq!(statuses().await, "in-progress in-progress not-started");
    // A log that did not finish the section keeps it done.
    let last = add(2, json!([one]), json!([one])).await;
    delete(first).await;
    assert_eq!(statuses().await, "in-progress done not-started");
    // The section was opened and finished again, so the older log does not count.
    add(3, json!([one]), json!([])).await;
    add(4, json!([one]), json!([one])).await;
    delete(last).await;
    assert_eq!(statuses().await, "in-progress done not-started");
    // All logs together.
    let logs = names(&app.get("/logs").await["logs"], "_id");
    app.call("DELETE", "/logs/bulk", json!({ "ids": logs })).await;
    assert_eq!(statuses().await, none);

    // A chapter keeps the status that its own log or another section gives.
    let whole = add(1, json!([chapter]), json!([chapter])).await;
    let part = add(2, json!([one]), json!([])).await;
    assert_eq!(statuses().await, "in-progress in-progress not-started");
    delete(part).await;
    assert_eq!(statuses().await, "in-progress not-started not-started");
    let part = add(2, json!([one]), json!([])).await;
    delete(whole).await;
    assert_eq!(statuses().await, "in-progress in-progress not-started");

    // An edit that moves the log to another section.
    app.call("PATCH", &format!("/logs/{part}"), json!({ "sections": [two] })).await;
    assert_eq!(statuses().await, "in-progress not-started in-progress");
    // A status that the user set by hand stays.
    app.call("PATCH", &format!("/sections/{two}"), json!({ "status": "done" })).await;
    delete(part).await;
    assert_eq!(statuses().await, "in-progress not-started done");
}

#[tokio::test]
async fn a_restored_log_brings_its_tries_and_status_back() {
    let app = computer();
    let book = app.add_book(&[&app.topic("Math").await]).await;
    let section = app.add_section(&book, "1 Recurrent problems").await;
    let row = json!({ "where": { "sectionId": section, "number": 1 }, "topics": [app.topic("Math/Algebra").await], "difficulty": 2, "result": "wrong" });
    let log = json!({ "resourceId": book, "sections": [section], "doneSections": [section], "minutes": 20, "exercises": [row] });
    let id = id(&app.call("POST", "/logs", log).await);
    let shown = || async { (app.get("/logs").await, app.get("/exercises").await, app.get(&format!("/resources/{book}")).await) };
    let before = shown().await;
    assert_eq!(before.2["sections"][0]["status"], "done");

    app.call("DELETE", &format!("/logs/{id}"), json!({})).await;
    assert_eq!(app.get(&format!("/resources/{book}")).await["sections"][0]["status"], "not-started");
    let deleted = app.get("/logs/deleted").await;
    assert_eq!((&deleted[0]["_id"], &deleted[0]["resource"], &deleted[0]["tries"]), (&json!(id), &json!("Concrete Mathematics"), &json!(1)));
    let answer = app.call("POST", "/logs/deleted/restore", json!({ "ids": [id] })).await;
    assert_eq!(answer, json!({ "restoredCount": 1 }));
    let after = shown().await;
    assert_eq!((after.0, after.1), (before.0, before.1));
    assert_eq!(after.2["sections"], before.2["sections"]);
    assert_eq!(app.get("/logs/deleted").await, json!([]));
    let again = app.fails("POST", "/logs/deleted/restore", json!({ "ids": [id] })).await;
    assert_eq!(again, (404, "stem.deletedLogNotFound".into()));
}

#[tokio::test]
async fn the_first_log_of_quizzes_makes_their_resource() {
    let app = computer();
    let (roots, powers) = (app.topic("Math/Algebra/Roots and rational exponents").await, app.topic("Math/Algebra/Integer powers").await);
    let (math, algebra) = (app.topic("Math").await, app.topic("Math/Algebra").await);
    let quizzes = "57e100000000000000000001";
    assert_eq!(app.fails("GET", &format!("/resources/{quizzes}"), json!({})).await.0, 404);
    // A log without study saves nothing, and so makes no resource.
    assert_eq!(app.fails("POST", "/logs", json!({ "resourceId": quizzes, "topics": [roots] })).await.1, "stem.logEmpty");
    assert_eq!(app.get("/resources").await, json!([]));

    let study = json!({ "resourceId": quizzes, "topics": [roots, powers], "minutes": 20 });
    let log = app.call("POST", "/logs", study.clone()).await;
    assert_eq!((&log["resource"]["kind"], &log["resource"]["title"]), (&json!("quiz"), &json!("Quizzes")));
    let resource = app.get("/resources").await[0].clone();
    assert_eq!((&resource["_id"], &resource["minutes"], &resource["topics"]), (&json!(quizzes), &json!(20), &json!([])));

    // The time counts once for the subject and the field, and each topic shows all of it.
    let stats = app.get("/stats?kind=quiz").await;
    assert_eq!((&stats["totals"]["minutes"], &stats["days"][0]["subjects"]), (&json!(20), &json!({ math.clone(): 20.0 })));
    for topic in [&math, &algebra, &roots, &powers] {
        let found = stats["topics"].as_array().unwrap().iter().find(|found| found["_id"] == **topic).unwrap();
        assert_eq!(found["minutes"], 20);
    }

    // The next log keeps the changes of the user, and a deleted resource comes back only for a new log.
    let path = format!("/resources/{quizzes}");
    app.call("PATCH", &path, json!({ "title": "My quizzes" })).await;
    app.call("POST", "/logs", study.clone()).await;
    assert_eq!(names(&app.get("/resources").await, "title"), ["My quizzes"]);
    app.call("DELETE", &path, json!({})).await;
    app.call("PATCH", &format!("/logs/{}", id(&log)), json!({ "resourceId": quizzes, "minutes": 25, "topics": [powers] })).await;
    assert_eq!(app.get("/resources").await, json!([]));
    app.call("POST", "/logs", study).await;
    assert_eq!(names(&app.get("/resources").await, "title"), ["My quizzes"]);
}
