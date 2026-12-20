//! Reviews of titles. A title can have one review.
use chrono::Utc;
use serde_json::{json, Value};

use crate::activity;
use crate::error::{ApiError, Result};
use crate::log::{date_text, new_id};
use crate::media::author;
use crate::store::{Change, Kind, Store};
use crate::user::owner_id;

const MIN_SUMMARY: usize = 20;
const MAX_SUMMARY: usize = 150;
const MAX_CONTENT: usize = 5000;

fn length(text: &str) -> usize {
    text.encode_utf16().count()
}

/// Copies the fields of the form to a review.
fn edit(review: &mut Value, body: &Value) -> Result<()> {
    let fail = |code, message: String, params: Value| Err(ApiError::new(code, 400, message).params(params));
    let text = |field: &str| body[field].as_str().map(str::trim).unwrap_or_default();
    let (summary, content) = (text("summary"), text("content"));
    if !(MIN_SUMMARY..=MAX_SUMMARY).contains(&length(summary)) {
        let message = format!("The summary must have {MIN_SUMMARY} to {MAX_SUMMARY} characters");
        return fail("review.summaryLength", message, json!({ "min": MIN_SUMMARY, "max": MAX_SUMMARY }));
    }
    if !(1..=MAX_CONTENT).contains(&length(content)) {
        let message = format!("The review must have 1 to {MAX_CONTENT} characters");
        return fail("review.contentLength", message, json!({ "max": MAX_CONTENT }));
    }
    let rating = &body["rating"];
    let is_valid = |rating: f64| (0.5..=5.0).contains(&rating) && (rating * 2.0).fract() == 0.0;
    // The form leaves out a rating that the user removed.
    if !rating.is_null() && !rating.as_f64().is_some_and(is_valid) {
        return fail("review.invalidRating", "The rating must be between 0.5 and 5 in steps of 0.5".into(), json!({}));
    }
    review["rating"] = rating.clone();
    review["summary"] = json!(summary);
    review["content"] = json!(content);
    review["hasSpoilers"] = json!(body["hasSpoilers"] == true);
    Ok(())
}

fn present(store: &Store, review: &Value) -> Value {
    let mut view = review.clone();
    view["user"] = author(store);
    view["likes"] = if review["liked"] == true { json!([owner_id(store)]) } else { json!([]) };
    if let Some(fields) = view.as_object_mut() {
        fields.retain(|name, value| name != "liked" && !value.is_null());
    }
    view
}

/// All reviews, the newest first.
fn sorted(store: &Store) -> Vec<&Value> {
    let mut reviews: Vec<&Value> = store.documents(Kind::Review).collect();
    reviews.sort_by_key(|review| std::cmp::Reverse((review["createdAt"].as_str(), review["_id"].as_str())));
    reviews
}

fn is_of(review: &Value, kind: &str, media_id: &str) -> bool {
    review["mediaType"] == kind && review["mediaContentId"] == media_id
}

/// The raw reviews of one title.
pub fn of_title<'a>(store: &'a Store, kind: &'a str, media_id: &'a str) -> impl Iterator<Item = &'a Value> {
    store.documents(Kind::Review).filter(move |review| is_of(review, kind, media_id))
}

pub fn list_of_title(store: &Store, kind: &str, media_id: &str) -> Value {
    let reviews = sorted(store).into_iter().filter(|review| is_of(review, kind, media_id));
    json!({ "reviews": reviews.map(|review| present(store, review)).collect::<Vec<_>>() })
}

pub fn list(store: &Store, page: usize, limit: usize) -> Value {
    let (page, limit) = (page.max(1), limit.clamp(1, 50));
    let reviews = sorted(store);
    let shown = reviews.iter().skip((page - 1).saturating_mul(limit)).take(limit);
    json!({
        "reviews": shown.map(|review| present(store, review)).collect::<Vec<_>>(),
        "total": reviews.len(), "page": page, "limit": limit, "hasMore": page.saturating_mul(limit) < reviews.len(),
    })
}

fn missing() -> ApiError {
    ApiError::new("review.notFound", 404, "Review not found")
}

/// A review with the title that it is about.
pub fn read(store: &Store, id: &str) -> Result<Value> {
    let review = store.document(Kind::Review, id).ok_or_else(missing)?;
    let text = |field: &str| review[field].as_str().unwrap_or_default();
    let media = store.known(text("mediaContentId"), text("mediaType"));
    Ok(json!({ "review": present(store, review), "media": media }))
}

fn find(store: &Store, kind: &str, media_id: &str, id: &str) -> Result<Value> {
    let review = store.document(Kind::Review, id).filter(|review| is_of(review, kind, media_id));
    review.cloned().ok_or_else(missing)
}

fn save(store: &mut Store, review: Value) -> Result<Value> {
    let id = review["_id"].as_str().unwrap_or_default().to_string();
    store.apply(vec![Change::Put(Kind::Review, id, review.clone())])?;
    Ok(present(store, &review))
}

pub fn create(store: &mut Store, kind: &str, media_id: &str, body: &Value) -> Result<Value> {
    let now = date_text(&Utc::now());
    let mut review = json!({
        "_id": new_id(), "user": owner_id(store), "mediaContentId": media_id, "mediaType": kind, "rating": null,
        "liked": false, "createdAt": now, "updatedAt": now,
    });
    edit(&mut review, body)?;
    if of_title(store, kind, media_id).next().is_some() {
        return Err(ApiError::new("review.exists", 400, "You have already reviewed this title"));
    }
    Ok(json!({ "message": "Review added successfully", "review": save(store, review)? }))
}

pub fn update(store: &mut Store, kind: &str, media_id: &str, id: &str, body: &Value) -> Result<Value> {
    let mut review = find(store, kind, media_id, id)?;
    edit(&mut review, body)?;
    review["editedAt"] = json!(date_text(&Utc::now()));
    review["updatedAt"] = review["editedAt"].clone();
    Ok(json!({ "message": "Review updated successfully", "review": save(store, review)? }))
}

pub fn toggle_like(store: &mut Store, kind: &str, media_id: &str, id: &str) -> Result<Value> {
    let mut review = find(store, kind, media_id, id)?;
    let liked = review["liked"] != true;
    review["liked"] = json!(liked);
    save(store, review)?;
    let message = if liked { "Review liked" } else { "Review unliked" };
    Ok(json!({ "message": message, "liked": liked, "likesCount": i64::from(liked) }))
}

pub fn delete(store: &mut Store, kind: &str, media_id: &str, id: &str) -> Result<Value> {
    find(store, kind, media_id, id)?;
    let mut changes: Vec<Change> = activity::forget(store, &[id]).into_iter().collect();
    changes.push(Change::Delete(Kind::Review, id.into()));
    store.apply(changes)?;
    Ok(json!({ "message": "Review deleted successfully" }))
}
