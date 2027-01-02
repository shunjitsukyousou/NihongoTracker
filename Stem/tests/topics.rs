//! The topic tree through its routes.
mod common;

use std::slice::from_ref;

use common::{computer, id, names};
use serde_json::json;

#[tokio::test]
async fn starts_with_subjects_and_fields() {
    let app = computer();
    let topics = app.get("/topics").await;
    let topics = topics.as_array().unwrap();
    let subjects: Vec<&str> =
        topics.iter().filter(|topic| topic["level"] == 1).map(|topic| topic["name"].as_str().unwrap()).collect();
    assert_eq!(subjects, ["Math", "Physics", "Chemistry", "Biology"]);
    assert_eq!(topics.iter().filter(|topic| topic["level"] == 2).count(), 50);
    let algebra = topics.iter().find(|topic| topic["name"] == "Algebra").unwrap();
    assert_eq!(algebra["_id"], "57e000000000010000000001", "the IDs of the first topics never change");
}

#[tokio::test]
async fn a_topic_can_have_two_parents() {
    let app = computer();
    let (algebra, acids) = (app.topic("Math/Algebra").await, app.topic("Chemistry/Acids and bases").await);
    let logarithms = app.add_topic("Logarithms", &[&algebra, &acids]).await;
    let logs = app.call("POST", "/logs", json!({ "topics": [logarithms], "minutes": 10 })).await;
    let all = logs["allTopics"].as_array().unwrap();
    assert_eq!(all.len(), 5, "the topic, both fields, and both subjects");
    for topic in ["Math", "Chemistry", "Math/Algebra"] {
        let topic = app.topic(topic).await;
        assert_eq!(app.get(&format!("/logs?topic={topic}")).await["total"], 1);
    }
    let physics = app.topic("Physics").await;
    assert_eq!(app.get(&format!("/logs?topic={physics}")).await["total"], 0);

    // The subject adds nothing beside the field below it.
    let math = app.topic("Math").await;
    let changed = app.call("PATCH", &format!("/topics/{logarithms}"), json!({ "parents": [math, algebra] })).await;
    assert_eq!(changed["parents"], json!([algebra]));
    assert_eq!(changed["level"], 3);
}

#[tokio::test]
async fn refuses_loops_and_a_fourth_level() {
    let app = computer();
    let (math, algebra) = (app.topic("Math").await, app.topic("Math/Algebra").await);
    let equations = app.add_topic("Equations", &[&algebra]).await;
    let too_deep = json!({ "name": "Linear equations", "parents": [equations] });
    assert_eq!(app.fails("POST", "/topics", too_deep).await, (400, "stem.topicTooDeep".into()));
    for parent in [&math, &algebra, &equations] {
        let body = json!({ "parents": [parent] });
        let path = format!("/topics/{math}");
        if parent == &math {
            // A topic that names itself has no parent.
            assert_eq!(app.call("PATCH", &path, body).await["parents"], json!([]));
        } else {
            assert_eq!(app.fails("PATCH", &path, body).await, (400, "stem.topicLoop".into()));
        }
    }
    // Algebra has a topic, so it cannot go below another field.
    let functions = app.topic("Math/Functions").await;
    let body = json!({ "parents": [functions] });
    assert_eq!(app.fails("PATCH", &format!("/topics/{algebra}"), body).await, (400, "stem.topicTooDeep".into()));
    // A subject with fields that have topics cannot become a field.
    let physics = app.topic("Physics").await;
    let body = json!({ "parents": [physics] });
    assert_eq!(app.fails("PATCH", &format!("/topics/{math}"), body).await, (400, "stem.topicTooDeep".into()));
}

#[tokio::test]
async fn names_are_unique_only_among_siblings() {
    let app = computer();
    let equilibrium = app.topic("Chemistry/Chemical equilibrium").await;
    let (algebra, dynamics) = (app.topic("Math/Algebra").await, app.topic("Physics/Dynamics").await);
    app.add_topic("Equilibrium", &[&equilibrium]).await;
    let physical = app.add_topic("Equilibrium", &[&dynamics]).await;
    let twin = json!({ "name": " EQUILIBRIUM ", "parents": [algebra, dynamics] });
    let (status, error) = app.send("POST", "/topics", None, twin).await;
    assert_eq!((status, &error["code"]), (409, &json!("stem.topicExists")));
    let body = json!({ "parents": [equilibrium] });
    assert_eq!(app.fails("PATCH", &format!("/topics/{physical}"), body).await.1, "stem.topicExists");
    assert_eq!(app.fails("POST", "/topics", json!({ "name": "Math" })).await.1, "stem.topicExists");
    assert_eq!(app.fails("POST", "/topics", json!({ "name": "  " })).await.1, "stem.topicNameRequired");
}

#[tokio::test]
async fn a_deleted_topic_gives_its_records_and_children_to_its_parents() {
    let app = computer();
    let math = app.topic("Math").await;
    let (combinatorics, kinetics) = (app.topic("Math/Combinatorics").await, app.topic("Chemistry/Kinetics").await);
    let counting = app.add_topic("Counting", &[&combinatorics]).await;
    let rates = app.add_topic("Rates", &[&combinatorics, &kinetics]).await;
    let row = json!({ "topics": [counting, combinatorics], "difficulty": 2, "result": "right" });
    let log = app.call("POST", "/logs", json!({ "topics": [combinatorics], "exercises": [row] })).await;

    app.call("DELETE", &format!("/topics/{combinatorics}"), json!({})).await;
    let topics = app.get("/topics").await;
    let parents = |topic: &str| topics.as_array().unwrap().iter().find(|found| found["_id"] == topic).unwrap()["parents"].clone();
    assert!(!names(&topics, "name").contains(&"Combinatorics".into()));
    assert_eq!(parents(&counting), json!([math]), "a child moves up");
    assert_eq!(parents(&rates), json!([math, kinetics]), "a child keeps its other parent");
    let log = app.get(&format!("/logs/{}", id(&log))).await;
    assert_eq!(log["topics"], json!([math]), "the log keeps its subject");
    assert_eq!(log["exercises"][0]["topics"], json!([counting]), "the parent adds nothing beside the topic below it");
}

#[tokio::test]
async fn a_deletion_cannot_make_twins_or_free_the_fields_of_a_subject() {
    let app = computer();
    let (algebra, functions) = (app.topic("Math/Algebra").await, app.topic("Math/Functions").await);
    app.add_topic("Functions", &[&algebra]).await;
    assert_eq!(app.fails("DELETE", &format!("/topics/{algebra}"), json!({})).await, (409, "stem.topicExists".into()));
    app.call("DELETE", &format!("/topics/{functions}"), json!({})).await;
    app.call("DELETE", &format!("/topics/{algebra}"), json!({})).await;

    let math = app.topic("Math").await;
    assert_eq!(app.fails("DELETE", &format!("/topics/{math}"), json!({})).await, (409, "stem.subjectHasFields".into()));
    let programming = app.add_topic("Programming", &[]).await;
    app.call("DELETE", &format!("/topics/{programming}"), json!({})).await;
    assert_eq!(app.fails("DELETE", &format!("/topics/{programming}"), json!({})).await, (404, "stem.topicNotFound".into()));
}

#[tokio::test]
async fn merges_two_topics() {
    let app = computer();
    let algebra = app.topic("Math/Algebra").await;
    let (functions, sequences) = (app.topic("Math/Functions").await, app.topic("Math/Sequences").await);
    let series = app.add_topic("Series", &[&sequences]).await;
    let log = app.call("POST", "/logs", json!({ "topics": [sequences], "minutes": 30 })).await;
    app.call("POST", &format!("/topics/{sequences}/merge"), json!({ "into": functions })).await;
    assert_eq!(app.get(&format!("/logs/{}", id(&log))).await["topics"], json!([functions]));
    let topics = app.get("/topics").await;
    let moved = topics.as_array().unwrap().iter().find(|topic| topic["_id"] == series.as_str()).unwrap().clone();
    assert_eq!(moved["parents"], json!([functions]));
    let into_child = json!({ "into": series });
    assert_eq!(app.fails("POST", &format!("/topics/{functions}/merge"), into_child).await.1, "stem.topicLoop");
    let itself = json!({ "into": algebra });
    assert_eq!(app.fails("POST", &format!("/topics/{algebra}/merge"), itself).await.1, "stem.topicLoop");

    // An older copy of the form can name the topic from before the merge.
    let late = app.call("POST", "/logs", json!({ "topics": [sequences], "minutes": 5 })).await;
    assert_eq!(late["topics"], json!([functions]));
    let unknown = json!({ "topics": ["nope"], "minutes": 5 });
    // After the deletion of the target, both go to its parent.
    app.call("DELETE", &format!("/topics/{functions}"), json!({})).await;
    assert_eq!(app.get(&format!("/logs/{}", id(&log))).await["topics"], json!([app.topic("Math").await]));
    assert_eq!(app.fails("POST", "/logs", unknown).await, (404, "stem.topicNotFound".into()));
}

#[tokio::test]
async fn archives_and_sorts() {
    let app = computer();
    let algebra = app.topic("Math/Algebra").await;
    let changed = app.call("PATCH", &format!("/topics/{algebra}"), json!({ "archived": true, "color": "#112233" })).await;
    assert_eq!((&changed["archived"], &changed["color"]), (&json!(true), &json!("#112233")));
    assert_eq!(changed["name"], "Algebra", "other fields stay");
    assert_eq!(app.fails("PATCH", &format!("/topics/{algebra}"), json!({ "color": "red" })).await.0, 400);
    let last = app.add_topic("Logic", &[&app.topic("Math").await]).await;
    let topics = app.get("/topics").await;
    let math: Vec<_> = topics.as_array().unwrap().iter().filter(|topic| topic["parents"] == changed["parents"]).collect();
    assert_eq!(math.last().unwrap()["_id"], last.as_str(), "a new topic comes last");
}

#[tokio::test]
async fn a_log_of_quizzes_has_the_lowest_topics() {
    let app = computer();
    let (math, algebra, calculus) = (app.topic("Math").await, app.topic("Math/Algebra").await, app.topic("Math/Calculus").await);
    let (roots, powers) = (app.topic("Math/Algebra/Roots and rational exponents").await, app.topic("Math/Algebra/Integer powers").await);
    let of = |ids: &[&String]| app.stem.quiz_topics(&ids.iter().map(|id| id.to_string()).collect::<Vec<_>>());
    assert_eq!(of(&[&math, &roots, &algebra, &powers, &roots]), [roots.clone(), powers.clone()]);
    assert_eq!(of(&[&math]), from_ref(&math));
    assert_eq!(of(&[&"gone".to_string()]), [""; 0]);

    // The field takes the place of a deleted skill.
    app.call("DELETE", &format!("/topics/{powers}"), json!({})).await;
    assert_eq!(of(&[&powers]), from_ref(&algebra));

    // With more than 10 topics, the fields say enough.
    let topics = app.get("/topics").await;
    let skills = topics.as_array().unwrap().iter().filter(|topic| topic["parents"] == json!([algebra])).map(id);
    let mut skills: Vec<String> = skills.take(10).collect();
    assert_eq!(of(&skills.iter().collect::<Vec<_>>()).len(), 10);
    skills.extend([calculus.clone(), math]);
    assert_eq!(of(&skills.iter().collect::<Vec<_>>()), [algebra, calculus]);
}
