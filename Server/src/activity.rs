//! The feed. Its entries come from the logs and the reviews on each request, so they always match
//! them. The database stores only likes and comments. An entry has the ID of its log or review.
use chrono::{DateTime, Utc};
use serde_json::{json, Value};

use crate::error::{ApiError, Result};
use crate::log::{date_text, is_id, new_id, parse_date, Log};
use crate::log_view::{present, LIST_MEDIA};
use crate::media::{author, latin_name};
use crate::store::{Change, Kind, Store};
use crate::user::{self, owner};

const MAX_PAGE: usize = 50;
const DEFAULT_PAGE: usize = 20;
const MAX_COMMENT: usize = 1000;
const LOG: &str = "immersion_log";
const NOTABLE_LOG: &str = "notable_immersion_session";
const REVIEW: &str = "media_review";
/// The types that the frontend can ask for. Only the first three have entries.
const TYPES: [&str; 13] = [
    LOG, NOTABLE_LOG, REVIEW, "media_started", "media_completed", "journal_entry", "level_milestone",
    "streak_milestone", "achievement_unlocked", "personal_record", "goal_completed", "post", "duel_won",
];

fn fail<T>(code: &'static str, status: u16, message: &str) -> Result<T> {
    Err(ApiError::new(code, status, message))
}

#[derive(Clone, Copy)]
enum Source<'a> {
    Log(&'a Log),
    Review(&'a Value),
}

impl<'a> Source<'a> {
    fn id(&self) -> &'a str {
        match self {
            Source::Log(log) => &log.id,
            Source::Review(review) => review["_id"].as_str().unwrap_or_default(),
        }
    }

    fn date(&self) -> DateTime<Utc> {
        match self {
            Source::Log(log) => log.date,
            Source::Review(review) => review["createdAt"].as_str().and_then(parse_date).unwrap_or_default(),
        }
    }

    fn kind(&self) -> &'static str {
        match self {
            Source::Log(log) if is_notable(log) => NOTABLE_LOG,
            Source::Log(_) => LOG,
            Source::Review(_) => REVIEW,
        }
    }

    /// The type and the ID of the title.
    fn title(&self) -> (&'a str, &'a str) {
        match self {
            Source::Log(log) => (&log.kind, log.media_id.as_deref().unwrap_or_default()),
            Source::Review(review) => {
                let text = |field: &str| review[field].as_str().unwrap_or_default();
                (text("mediaType"), text("mediaContentId"))
            }
        }
    }

    fn visibility(&self, store: &'a Store) -> &'a str {
        match self {
            Source::Log(log) if log.private => "private",
            Source::Log(_) => owner(store)["settings"]["socialPrivacy"]["immersionActivity"].as_str().unwrap_or("public"),
            Source::Review(_) => "public",
        }
    }
}

fn is_notable(log: &Log) -> bool {
    let reaches = |value: Option<f64>, least: f64| value.unwrap_or(0.0) >= least;
    let is_long = reaches(log.time, 30.0)
        || reaches(log.episodes, 2.0)
        || reaches(log.pages, 25.0)
        || reaches(log.chars, 3000.0);
    log.xp >= 250 && is_long
}

/// All entries in no order. A log with an unknown date has no place in the feed.
fn sources(store: &Store) -> impl Iterator<Item = Source<'_>> {
    let logs = store.logs().filter(|log| !log.unknown_date).map(Source::Log);
    logs.chain(store.documents(Kind::Review).map(Source::Review))
}

fn find<'a>(store: &'a Store, id: &str) -> Result<Source<'a>> {
    if !is_id(id) {
        return fail("activity.invalidId", 400, "Invalid activity ID");
    }
    let log = store.log(id).filter(|log| !log.unknown_date).map(Source::Log);
    let source = log.or_else(|| store.document(Kind::Review, id).map(Source::Review));
    source.ok_or_else(|| ApiError::new("activity.notFound", 404, "Activity not found"))
}

fn comments<'a>(store: &'a Store, id: &'a str) -> impl Iterator<Item = &'a Value> {
    store.documents(Kind::Comment).filter(move |comment| comment["activity"] == id)
}

fn metadata(store: &Store, source: Source) -> Value {
    let (kind, media_id) = source.title();
    let mut data = match source {
        Source::Log(log) => json!({
            "logType": kind, "mediaType": kind, "mediaId": log.media_id, "mediaTitle": log.media_title,
            "xp": log.xp, "sourcePrivate": log.private, "description": log.description,
        }),
        Source::Review(review) => json!({
            "mediaType": kind, "mediaId": media_id, "summary": review["summary"], "rating": review["rating"],
        }),
    };
    if let Source::Log(log) = source {
        for (field, value) in [("time", log.time), ("chars", log.chars), ("pages", log.pages), ("episodes", log.episodes)] {
            data[field] = json!(value);
        }
    }
    if let Some(media) = store.known(media_id, kind) {
        let image = [&media["contentImage"], &media["coverImage"]].into_iter().find(|image| image.is_string());
        data["mediaImage"] = json!(image);
        data["isAdult"] = media["isAdult"].clone();
        data["isAdultImage"] = media["isAdultImage"].clone();
        if let Some(name) = latin_name(media) {
            data["mediaTitle"] = json!(name);
        }
    }
    if let Some(fields) = data.as_object_mut() {
        fields.retain(|_, value| !value.is_null());
    }
    data
}

fn present_entry(store: &Store, source: Source) -> Result<Value> {
    let (id, kind, date) = (source.id(), source.kind(), date_text(&source.date()));
    let reaction = store.document(Kind::Reaction, id).map(|reaction| &reaction["type"]);
    let (target, log, updated) = match source {
        Source::Log(log) => ("log", Some(present(store, log, Some(&LIST_MEDIA))?), json!(date_text(&log.updated_at))),
        Source::Review(review) => ("mediaReview", None, review["updatedAt"].clone()),
    };
    Ok(json!({
        "_id": id,
        "actor": author(store),
        "type": kind,
        "targetType": target,
        "targetId": id,
        "metadata": metadata(store, source),
        "visibility": source.visibility(store),
        "importance": if kind == NOTABLE_LOG { "important" } else { "normal" },
        "reactionCounts": { "like": i64::from(reaction.is_some()) },
        "currentReaction": reaction,
        "commentCount": comments(store, id).count(),
        "canComment": true,
        "log": log,
        "occurredAt": date,
        "createdAt": date,
        "updatedAt": updated,
    }))
}

/// The likes and comments of a log card. Null means that the log has no place in the feed.
pub fn summary(store: &Store, log: &Log) -> Value {
    if log.unknown_date {
        return Value::Null;
    }
    let reaction = store.document(Kind::Reaction, &log.id).map(|reaction| &reaction["type"]);
    json!({
        "activityId": log.id,
        "likes": i64::from(reaction.is_some()),
        "commentCount": comments(store, &log.id).count(),
        "currentReaction": reaction,
        "canComment": true,
    })
}

/// The part of the feed that a request asks for.
#[derive(Default)]
pub struct Query<'a> {
    pub scope: Option<&'a str>,
    pub types: Option<&'a str>,
    pub exclude_types: Option<&'a str>,
    /// The date and the ID of the last entry on the page before.
    pub before: Option<&'a str>,
    pub limit: usize,
}

fn read_types(list: Option<&str>) -> Result<Option<Vec<&str>>> {
    let Some(list) = list else { return Ok(None) };
    let types: Vec<&str> = list.split(',').map(str::trim).collect();
    if types.iter().all(|kind| TYPES.contains(kind)) {
        Ok(Some(types))
    } else {
        fail("activity.invalidType", 400, "Invalid activity type")
    }
}

fn read_cursor(text: &str) -> Result<(DateTime<Utc>, &str)> {
    let (date, id) = text.rsplit_once('|').unwrap_or((text, ""));
    match parse_date(date) {
        Some(date) if id.is_empty() || is_id(id) => Ok((date, id)),
        _ => fail("activity.invalidCursor", 400, "Invalid activity cursor"),
    }
}

fn page_size(limit: usize) -> usize {
    if limit == 0 { DEFAULT_PAGE } else { limit.min(MAX_PAGE) }
}

/// The feed has three scopes: `global` shows only public entries, `following` shows all, and
/// `user` puts the pinned entry first.
pub fn feed(store: &Store, query: &Query) -> Result<Value> {
    let scope = query.scope.unwrap_or("following");
    if !["global", "following", "user"].contains(&scope) {
        return fail("activity.invalidScope", 400, "Invalid feed scope");
    }
    let (types, excluded) = (read_types(query.types)?, read_types(query.exclude_types)?.unwrap_or_default());
    let before = query.before.map(read_cursor).transpose()?;
    let limit = page_size(query.limit);
    let pinned = owner(store)["pinnedActivity"].as_str().filter(|_| scope == "user");
    let pinned = pinned.and_then(|id| find(store, id).ok());

    let mut entries: Vec<(DateTime<Utc>, &str, Source)> = sources(store)
        .filter(|source| types.as_ref().is_none_or(|types| types.contains(&source.kind())))
        .filter(|source| !excluded.contains(&source.kind()))
        .filter(|source| scope != "global" || source.visibility(store) == "public")
        .filter(|source| pinned.is_none_or(|pinned| pinned.id() != source.id()))
        .map(|source| (source.date(), source.id(), source))
        .filter(|(date, id, _)| before.is_none_or(|before| (*date, *id) < before))
        .collect();
    entries.sort_by(|a, b| (b.0, b.1).cmp(&(a.0, a.1)));
    let next = (entries.len() > limit).then(|| {
        let (date, id, _) = &entries[limit - 1];
        format!("{}|{id}", date_text(date))
    });
    let page = entries.iter().take(limit).map(|(_, _, source)| present_entry(store, *source));
    // Only the first page has the pinned entry.
    let pinned = pinned.filter(|_| before.is_none()).map(|source| present_entry(store, source)).transpose()?;
    Ok(json!({ "pinned": pinned, "activities": page.collect::<Result<Vec<_>>>()?, "nextCursor": next }))
}

/// The newest entries of one title.
pub fn of_title(store: &Store, kind: &str, id: &str, limit: usize) -> Result<Vec<Value>> {
    let mut entries: Vec<Source> = sources(store).filter(|source| source.title() == (kind, id)).collect();
    entries.sort_by_key(|source| std::cmp::Reverse((source.date(), source.id())));
    entries.into_iter().take(limit).map(|source| present_entry(store, source)).collect()
}

/// Checks that a log can have likes and comments.
pub fn check_log(store: &Store, id: &str) -> Result<()> {
    if !is_id(id) {
        return fail("activity.invalidId", 400, "Invalid activity ID");
    }
    match store.log(id) {
        None => fail("log.notFound", 404, "Log not found"),
        Some(log) if log.unknown_date => fail("activity.unavailable", 400, "This log cannot appear in the feed"),
        Some(_) => Ok(()),
    }
}

pub fn pin(store: &mut Store, id: Option<&str>) -> Result<()> {
    if let Some(id) = id {
        find(store, id)?;
    }
    store.apply(vec![user::change(store, |user| user["pinnedActivity"] = json!(id))])
}

pub fn react(store: &mut Store, id: &str, body: &Value) -> Result<Value> {
    find(store, id)?;
    if body["type"] != "like" {
        return fail("activity.invalidReaction", 400, "Invalid reaction");
    }
    let reaction = json!({ "_id": id, "type": "like", "createdAt": date_text(&Utc::now()) });
    store.apply(vec![Change::Put(Kind::Reaction, id.into(), reaction)])?;
    Ok(json!({ "reaction": "like" }))
}

pub fn unreact(store: &mut Store, id: &str) -> Result<()> {
    find(store, id)?;
    store.apply(vec![Change::Delete(Kind::Reaction, id.into())])
}

/// A comment with its author and the comment that it answers.
fn present_comment(store: &Store, comment: &Value) -> Value {
    let mut view = comment.clone();
    view["user"] = author(store);
    let parent = comment["parentComment"].as_str().and_then(|id| store.document(Kind::Comment, id));
    view["parentCommentPreview"] = json!(parent.map(|parent| {
        json!({ "_id": parent["_id"], "user": author(store), "content": parent["content"] })
    }));
    view["likeCount"] = json!(i64::from(comment["liked"] == true));
    view["currentUserLiked"] = json!(comment["liked"] == true);
    if let Some(fields) = view.as_object_mut() {
        fields.remove("liked");
    }
    view
}

pub fn list_comments(store: &Store, id: &str, page: usize, limit: usize) -> Result<Value> {
    find(store, id)?;
    let (page, limit) = (page.max(1), page_size(limit));
    let mut found: Vec<&Value> = comments(store, id).collect();
    found.sort_by_key(|comment| std::cmp::Reverse((comment["createdAt"].as_str(), comment["_id"].as_str())));
    let shown = found.iter().skip((page - 1).saturating_mul(limit)).take(limit);
    Ok(json!({
        "comments": shown.map(|comment| present_comment(store, comment)).collect::<Vec<_>>(),
        "total": found.len(), "canComment": true, "page": page, "limit": limit,
    }))
}

fn read_content(body: &Value) -> Result<&str> {
    let content = body["content"].as_str().map(str::trim).unwrap_or_default();
    if content.is_empty() {
        return fail("activity.commentRequired", 400, "Comment is required");
    }
    if content.encode_utf16().count() > MAX_COMMENT {
        return fail("activity.commentTooLong", 400, "Comment must be 1000 characters or less");
    }
    Ok(content)
}

fn find_comment(store: &Store, activity: &str, id: &str) -> Result<Value> {
    if !is_id(id) {
        return fail("activity.invalidCommentId", 400, "Invalid comment ID");
    }
    let comment = store.document(Kind::Comment, id).filter(|comment| comment["activity"] == activity);
    comment.cloned().ok_or_else(|| ApiError::new("activity.commentNotFound", 404, "Comment not found"))
}

fn save_comment(store: &mut Store, comment: Value) -> Result<Value> {
    let id = comment["_id"].as_str().unwrap_or_default().to_string();
    store.apply(vec![Change::Put(Kind::Comment, id, comment.clone())])?;
    Ok(present_comment(store, &comment))
}

pub fn add_comment(store: &mut Store, activity: &str, body: &Value) -> Result<Value> {
    find(store, activity)?;
    let content = read_content(body)?;
    let parent = match &body["parentCommentId"] {
        Value::Null => Value::Null,
        id => find_comment(store, activity, id.as_str().unwrap_or_default())?["_id"].clone(),
    };
    let now = date_text(&Utc::now());
    let comment = json!({
        "_id": new_id(), "activity": activity, "parentComment": parent, "content": content, "liked": false,
        "createdAt": now, "updatedAt": now,
    });
    save_comment(store, comment)
}

pub fn edit_comment(store: &mut Store, activity: &str, id: &str, body: &Value) -> Result<Value> {
    let mut comment = find_comment(store, activity, id)?;
    comment["content"] = json!(read_content(body)?);
    comment["editedAt"] = json!(date_text(&Utc::now()));
    comment["updatedAt"] = comment["editedAt"].clone();
    save_comment(store, comment)
}

pub fn like_comment(store: &mut Store, activity: &str, id: &str, liked: bool) -> Result<Value> {
    let mut comment = find_comment(store, activity, id)?;
    comment["liked"] = json!(liked);
    let comment = save_comment(store, comment)?;
    Ok(json!({ "liked": liked, "likeCount": comment["likeCount"] }))
}

/// Deletes a comment. Its answers stay.
pub fn delete_comment(store: &mut Store, activity: &str, id: &str) -> Result<()> {
    find_comment(store, activity, id)?;
    let answers = comments(store, activity).filter(|comment| comment["parentComment"] == id);
    let mut changes: Vec<Change> = answers
        .filter_map(|answer| {
            let mut answer = answer.clone();
            answer["parentComment"] = Value::Null;
            Some(Change::Put(Kind::Comment, answer["_id"].as_str()?.into(), answer))
        })
        .collect();
    changes.push(Change::Delete(Kind::Comment, id.into()));
    store.apply(changes)
}

/// Removes the likes, the comments, and the pin of deleted logs and reviews.
pub fn forget(store: &Store, ids: &[&str]) -> Vec<Change> {
    let is_gone = |id: &Value| id.as_str().is_some_and(|id| ids.contains(&id));
    let comments = store.documents(Kind::Comment).filter(|comment| is_gone(&comment["activity"]));
    let comments = comments.filter_map(|comment| comment["_id"].as_str());
    let mut changes: Vec<Change> = comments.map(|id| Change::Delete(Kind::Comment, id.into())).collect();
    let reactions = ids.iter().filter(|id| store.document(Kind::Reaction, id).is_some());
    changes.extend(reactions.map(|id| Change::Delete(Kind::Reaction, id.to_string())));
    if is_gone(&owner(store)["pinnedActivity"]) {
        changes.push(user::change(store, |user| user["pinnedActivity"] = Value::Null));
    }
    changes
}
