//! The lines that the owner saved on a title.
use axum::body::Body;
use axum::http::Request;
use serde_json::json;

use crate::common::{call, get, new_server, send};

#[tokio::test]
async fn saves_changes_and_deletes_a_line() {
    let page = new_server();
    // The tests share a data folder, so the title is new each time.
    let id = nihongotracker::log::new_id();
    let place = format!("/saved-lines/title/vn/{id}");
    assert_eq!(get(&page, &place).await, json!([]));
    assert_eq!(call(&page, "POST", &place, json!({ "text": "  " })).await.1["code"], "savedLine.textRequired");
    assert_eq!(call(&page, "POST", &place, json!({ "text": "あ".repeat(2001) })).await.1["code"], "savedLine.tooLong");
    assert_eq!(call(&page, "POST", "/saved-lines/title/nothing/v1", json!({ "text": "a" })).await.0, 400);

    let mut picture = Vec::new();
    image::RgbImage::new(4, 4).write_to(&mut std::io::Cursor::new(&mut picture), image::ImageFormat::Jpeg).unwrap();
    let upload = |bytes: Vec<u8>| {
        let request = Request::post(format!("/api/game-pictures/vn/{id}")).body(Body::from(bytes)).unwrap();
        send(&page, request)
    };
    assert_eq!(upload(b"no picture".to_vec()).await.0, 400);
    let (status, uploaded) = upload(picture).await;
    assert_eq!(status, 201, "{uploaded}");

    let body = json!({ "text": " 空が青い。 ", "note": "chapter 2", "picture": uploaded["name"] });
    let (status, line) = call(&page, "POST", &place, body).await;
    assert_eq!((status, &line["text"], &line["picture"]), (201, &json!("空が青い。"), &uploaded["name"]));
    let own = format!("/saved-lines/{}", line["_id"].as_str().unwrap());
    assert_eq!(call(&page, "PATCH", &own, json!({ "picture": "../x.jpg" })).await.0, 404);
    let (_, changed) = call(&page, "PATCH", &own, json!({ "note": "" })).await;
    assert_eq!((&changed["note"], &changed["picture"]), (&json!(""), &uploaded["name"]));

    let name = uploaded["name"].as_str().unwrap();
    call(&page, "DELETE", &format!("/game-pictures/vn/{id}/{name}"), json!({})).await;
    assert_eq!(get(&page, &place).await[0]["picture"], json!(null), "a line stays when its picture is gone");
    assert_eq!(call(&page, "DELETE", &own, json!({})).await.0, 204);
    assert_eq!(call(&page, "DELETE", &own, json!({})).await.0, 404);
    assert_eq!(get(&page, &format!("{place}/texthooker")).await, json!([]));
}
