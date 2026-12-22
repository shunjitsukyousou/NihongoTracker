//! XP: what a try gives, and how the tree adds it up.
mod common;

use common::{computer, id, Computer};
use serde_json::{json, Value};

/// Logs one exercise and returns the XP of the log.
async fn solve(app: &Computer, day: u32, row: Value) -> f64 {
    let resource = row["resource"].clone();
    let log = json!({ "resourceId": resource, "date": format!("2026-03-{day:02}T12:00:00.000Z"), "exercises": [row] });
    app.call("POST", "/logs", log).await["xp"].as_f64().unwrap()
}

fn near(found: f64, wanted: f64) {
    assert!((found - wanted).abs() < 1e-9, "{found} is not {wanted}");
}

#[tokio::test]
async fn a_right_try_gives_xp_and_the_level_of_the_resource_multiplies_it() {
    let app = computer();
    let algebra = app.topic("Math/Algebra").await;
    let book = app.add_book(&[&algebra]).await;
    let row = |number: i64, result: &str| json!({
        "resource": book, "where": { "number": number }, "topics": [algebra], "difficulty": 4, "result": result,
    });
    assert_eq!(solve(&app, 1, row(1, "right")).await, 8.0, "2 XP for each point of difficulty");
    assert_eq!(solve(&app, 1, row(2, "wrong")).await, 0.0);
    let next = app.get(&format!("/exercises?resource={book}")).await;
    assert_eq!((next[0]["nextXp"].as_f64(), next[1]["nextXp"].as_f64()), (Some(2.0), Some(6.0)), "the XP of the next two tries");
    assert_eq!(solve(&app, 2, row(2, "right")).await, 6.0, "a later try gives the difficulty of FSRS");
    assert_eq!(solve(&app, 2, row(1, "right")).await, 2.0, "a first try counts only once");

    let list = app.get("/resources").await;
    assert_eq!(list[0]["xpMultiplier"], 1.0);
    assert_eq!(list[0]["xpAtLevels"], json!([8.0, 12.0, 16.0, 24.0, 32.0]));
    app.call("PATCH", &format!("/resources/{book}"), json!({ "level": 5 })).await;
    near(app.stem.xp().total, 32.0);
    let logs = app.get("/logs").await;
    let xp: f64 = logs["logs"].as_array().unwrap().iter().map(|log| log["xp"].as_f64().unwrap()).sum();
    near(xp, 32.0);

    // An older log becomes the first try, and an exercise without a resource has no multiplier.
    assert_eq!(solve(&app, 20, json!({ "topics": [algebra], "difficulty": 1, "result": "right" })).await, 2.0);
    let exercise = app.get(&format!("/exercises?resource={book}")).await[0].clone();
    let detail = app.get(&format!("/exercises/{}", id(&exercise))).await;
    let of = |index: usize| (detail["attempts"][index]["source"].clone(), detail["attempts"][index]["xp"].clone());
    assert_eq!((of(0), of(1)), ((json!("first"), json!(16)), (json!("redo"), json!(4))));
}

#[tokio::test]
async fn each_topic_is_the_sum_of_its_parts() {
    let app = computer();
    let (math, algebra, calculus) = (app.topic("Math").await, app.topic("Math/Algebra").await, app.topic("Math/Calculus").await);
    let (physics, dynamics) = (app.topic("Physics").await, app.topic("Physics/Dynamics").await);
    let groups = app.add_topic("Groups", &[&algebra]).await;
    let vectors = app.add_topic("Vectors", &[&algebra, &calculus]).await;
    let row = |topics: Value| json!({ "topics": topics, "difficulty": 5, "result": "right" });

    // Algebra is above Groups, so it takes no part. Vectors gives a half to each parent.
    solve(&app, 1, row(json!([algebra, groups]))).await;
    solve(&app, 1, row(json!([vectors]))).await;
    solve(&app, 1, row(json!([math]))).await;
    solve(&app, 1, row(json!([algebra]))).await;
    let mut mixed = row(json!([groups, calculus, dynamics]));
    mixed["shares"] = json!({ math.clone(): 40, physics.clone(): 60 });
    solve(&app, 1, mixed).await;

    let xp = app.stem.xp();
    let of = |id: &String| xp.topics[id];
    near(xp.total, 50.0);
    near(of(&groups).total, 12.0);
    near(of(&vectors).total, 10.0);
    near(of(&algebra).total, 10.0 + 5.0 + 10.0 + 2.0);
    near(of(&algebra).own, 10.0);
    near(of(&calculus).total, 5.0 + 2.0);
    near(of(&math).total, 44.0);
    near(of(&math).own, 10.0);
    near(of(&physics).total, 6.0);
    near(of(&math).total + of(&physics).total, xp.total);

    // A deleted topic gives its XP to its parent, and the sum stays.
    app.call("DELETE", &format!("/topics/{groups}"), json!({})).await;
    let xp = app.stem.xp();
    near(xp.topics[&algebra].own, 22.0);
    near(xp.topics[&math].total, 44.0);
}

#[tokio::test]
async fn one_log_can_have_two_tries_of_an_exercise() {
    let app = computer();
    let algebra = app.topic("Math/Algebra").await;
    let book = app.add_book(&[&algebra]).await;
    // The timer measured exercise 1 twice. Only the first row names its topics and its difficulty.
    let rows = json!([
        { "where": { "number": 1 }, "topics": [algebra], "difficulty": 4, "result": "wrong" },
        { "where": { "number": 1 }, "result": "right" },
    ]);
    let log = app.call("POST", "/logs", json!({ "resourceId": book, "exercises": rows })).await;
    let of = |index: usize| (log["exercises"][index]["result"].clone(), log["exercises"][index]["source"].clone());
    assert_eq!((of(0), of(1)), ((json!("wrong"), json!("first")), (json!("right"), json!("redo"))));
    assert!(log["xp"].as_f64().unwrap() > 0.0);
    assert_eq!(app.get(&format!("/exercises?resource={book}")).await[0]["tries"], 2);
}
