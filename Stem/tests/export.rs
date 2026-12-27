//! The CSV files through their routes.
mod common;

use axum::body::Body;
use axum::http::Request;
use common::{computer, id, Computer};
use http_body_util::BodyExt;
use serde_json::json;
use tower::ServiceExt;

async fn file(app: &Computer, name: &str) -> String {
    let request = Request::get(format!("/export/{name}")).body(Body::empty()).unwrap();
    let answer = app.app.clone().oneshot(request).await.unwrap();
    assert_eq!((answer.status().as_u16(), &answer.headers()["content-type"]), (200, &"text/csv; charset=utf-8".parse().unwrap()));
    String::from_utf8(answer.into_body().collect().await.unwrap().to_bytes().to_vec()).unwrap()
}

#[tokio::test]
async fn writes_the_logs_and_the_tries() {
    let app = computer();
    let (algebra, dynamics) = (app.topic("Math/Algebra").await, app.topic("Physics/Dynamics").await);
    let book = app.add_book(&[&algebra]).await;
    let (one, two) = (app.add_section(&book, "1").await, app.add_section(&book, "2").await);
    let row = |number: i64, result: &str| json!({
        "where": { "sectionId": one, "number": number }, "topics": [algebra], "difficulty": 4, "result": result, "seconds": 90,
    });
    app.call("POST", "/logs", json!({
        "date": "2026-03-01T12:30:00.000Z", "dayOnly": true, "resourceId": book, "sections": [one, two], "minutes": 45, "pages": { "from": 3, "to": 9 },
        "note": "Hard, \"very\" hard\nstill", "exercises": [row(1, "right"), row(2, "wrong")],
    })).await;
    app.call("POST", "/logs", json!({ "date": "2026-03-02T08:00:00.000Z", "topics": [algebra, dynamics], "minutes": 12.5,
        "startedAt": "2026-03-02T07:40:00.000Z", "endedAt": "2026-03-02T07:58:00.000Z" })).await;
    let second = id(&app.get(&format!("/exercises?section={one}")).await[1]);
    let review = json!({ "result": "right", "date": "2026-03-05T09:00:00.000Z" });
    app.call("POST", &format!("/exercises/{second}/attempts"), review).await;
    let wrong = app.get(&format!("/exercises/{second}")).await["attempts"][0]["_id"].as_str().unwrap().to_string();
    app.call("PATCH", &format!("/attempts/{wrong}"), json!({ "cause": "misread" })).await;
    app.call("PATCH", &format!("/exercises/{second}"), json!({ "unsure": true, "note": "Sign", "problem": "Solve x, then y" })).await;

    assert_eq!(file(&app, "logs").await, "\
date,resource,kind,sections,subjects,topics,minutes,firstPage,lastPage,pages,units,exercises,right,xp,note,startedAt,endedAt,dayOnly
2026-03-02T08:00:00.000Z,,,,Math;Physics,Algebra;Dynamics,12.5,,,,,,,0,,2026-03-02T07:40:00.000Z,2026-03-02T07:58:00.000Z,
2026-03-01T12:30:00.000Z,Concrete Mathematics,textbook,1;2,Math,Algebra,45,3,9,7,,2,1,8,\"Hard, \"\"very\"\" hard
still\",,,true
");
    let tries = file(&app, "tries").await;
    let lines: Vec<&str> = tries.lines().collect();
    assert_eq!(lines[0], "date,resource,section,number,text,subjects,topics,difficulty,result,source,seconds,xp,unsure,retired,note,cause,problem");
    assert_eq!(lines[1], "2026-03-05T09:00:00.000Z,Concrete Mathematics,1,2,,Math,Algebra,4,right,review,,6,true,,Sign,,\"Solve x, then y\"");
    assert_eq!(lines[2], "2026-03-01T12:30:00.000Z,Concrete Mathematics,1,1,,Math,Algebra,4,right,first,90,8,,,,,");
    assert_eq!((lines.len(), &lines[3][..24]), (4, "2026-03-01T12:30:00.000Z"));
    assert!(lines[3].ends_with(",Sign,misread,\"Solve x, then y\""));
}

#[tokio::test]
async fn a_file_without_data_has_the_names_of_the_columns() {
    let app = computer();
    assert_eq!((file(&app, "logs").await.lines().count(), file(&app, "tries").await.lines().count()), (1, 1));
}

#[tokio::test]
async fn writes_the_resources() {
    let app = computer();
    let algebra = app.topic("Math/Algebra").await;
    let book = app.add_book(&[&algebra]).await;
    for (date, minutes) in [("2026-03-01T12:30:00.000Z", 45), ("2026-03-04T12:30:00.000Z", 15)] {
        app.call("POST", "/logs", json!({ "date": date, "resourceId": book, "minutes": minutes })).await;
    }
    let text = file(&app, "resources").await;
    assert!(text.starts_with("title,kind,authors,status,level,subjects,topics,minutes,logs,firstLog,lastLog,finishedAt,link\n"), "{text}");
    assert!(text.contains(",Math,Algebra,60,2,2026-03-01T12:30:00.000Z,2026-03-04T12:30:00.000Z,,"), "{text}");
}
