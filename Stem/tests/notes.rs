//! The notes on topics through their routes.
mod common;

use common::{computer, with};
use nihongotracker_stem::Store;
use serde_json::json;

#[tokio::test]
async fn keeps_a_note_on_each_topic() {
    let app = computer();
    let (algebra, functions) = (app.topic("Math/Algebra").await, app.topic("Math/Functions").await);
    assert_eq!(app.get("/notes").await, json!({}));
    let path = format!("/topics/{algebra}/note");
    app.call("PUT", &path, json!({ "text": "  $a^2-b^2=(a-b)(a+b)$\n" })).await;
    let notes = app.call("PUT", &format!("/topics/{functions}/note"), json!({ "text": "One output" })).await;
    assert_eq!(notes, json!({ &algebra: "$a^2-b^2=(a-b)(a+b)$", &functions: "One output" }));

    app.call("PATCH", &format!("/topics/{algebra}"), json!({ "name": "Algebra I" })).await;
    assert_eq!(app.call("PUT", &path, json!({ "text": " " })).await, json!({ &functions: "One output" }), "an empty text removes it");
    assert_eq!(app.fails("PUT", "/topics/nope/note", json!({ "text": "x" })).await, (404, "stem.topicNotFound".into()));
    assert_eq!(app.fails("PUT", &path, json!({ "text": "x".repeat(20_001) })).await, (400, "stem.textTooLong".into()));
    assert_eq!(app.get("/notes").await, json!({ &functions: "One output" }));
}

#[tokio::test]
async fn a_merge_keeps_both_notes() {
    let app = computer();
    let (functions, sequences) = (app.topic("Math/Functions").await, app.topic("Math/Sequences").await);
    for (topic, text) in [(&sequences, "Terms"), (&functions, "Domain")] {
        app.call("PUT", &format!("/topics/{topic}/note"), json!({ "text": text })).await;
    }
    app.call("POST", &format!("/topics/{sequences}/merge"), json!({ "into": functions })).await;
    assert_eq!(app.get("/notes").await, json!({ &functions: "Domain\n\nTerms" }));
    let path = format!("/topics/{functions}/note");
    assert_eq!(app.call("PUT", &path, json!({ "text": "Both" })).await, json!({ &functions: "Both" }), "the old text does not come back");
    app.call("DELETE", &format!("/topics/{functions}"), json!({})).await;
    assert_eq!(app.get("/notes").await, json!({}));
}

#[tokio::test]
async fn a_backup_and_the_sync_have_the_notes() {
    let (one, two) = (computer(), computer());
    let algebra = one.topic("Math/Algebra").await;
    one.call("PUT", &format!("/topics/{algebra}/note"), json!({ "text": "Factor first" })).await;

    let file = std::env::temp_dir().join(format!("stem-notes-{:016x}.db", rand::random::<u64>()));
    one.stem.store().copy_to(&file).unwrap();
    let copy = with(Store::open(&file).unwrap());
    assert_eq!(copy.get("/notes").await, one.get("/notes").await);
    drop(copy);
    std::fs::remove_file(file).unwrap();

    let entries: Vec<_> = {
        let mut store = one.stem.store();
        store.start_sending().unwrap();
        store.pending(10_000).unwrap().into_iter().map(|(_, entry)| serde_json::from_str(&entry).unwrap()).collect()
    };
    two.stem.store().apply_file("one/1", &entries).unwrap();
    assert_eq!(two.get("/notes").await, json!({ &algebra: "Factor first" }));
}
