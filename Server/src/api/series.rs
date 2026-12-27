//! The page of a series. See `series.rs`.
use std::collections::BTreeSet;

use axum::extract::{Path, State};
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use serde_json::{json, Value};

use super::{App, Body};
use crate::error::{ApiError, Result};
use crate::library::Ref;
use crate::media::parse_type;
use crate::series::{self, plain_title, Choices, Found, Nodes, Title};
use crate::status;

/// One more step reads the next titles of all branches. A long series needs one for each season.
const MAX_STEPS: usize = 40;

fn not_found() -> ApiError {
    ApiError::new("media.notFound", 404, "Media not found")
}

fn read_title(kind: &str, id: String) -> Result<Ref> {
    Ok((parse_type(kind).map_err(|_| not_found())?.to_string(), id))
}

impl App {
    /// Follows a series from one title, and reads the titles on the way.
    async fn walk(&self, start: &Ref) -> (Found, Nodes, Choices, bool) {
        let choices = Choices::read(&self.store());
        let place = series::place(&start.0, &start.1);
        let mut nodes = Nodes::new();
        let mut failed = false;
        for _ in 0..MAX_STEPS {
            let found = series::walk(&place, &nodes, &choices);
            if found.missing.is_empty() || failed {
                break;
            }
            failed = self.library.series_titles(&found.missing, &mut nodes).await;
        }
        let found = series::walk(&place, &nodes, &choices);
        let is_incomplete = !found.missing.is_empty();
        (found, nodes, choices, is_incomplete)
    }

    async fn series(&self, start: &Ref) -> Result<Value> {
        let place = series::place(&start.0, &start.1);
        let (found, nodes, choices, is_incomplete) = self.walk(start).await;
        let mut titles = Vec::new();
        for other in &found.places {
            if let Some(Some(node)) = nodes.get(other) {
                let mut card = node.card.clone();
                if *other == place {
                    card["type"] = json!(start.0);
                }
                titles.push(Title { place: other.clone(), card, released: node.released.clone() });
                continue;
            }
            let Some((kind, id)) = (if *other == place { Some(start) } else { choices.title(other) }) else { continue };
            // A title that no source has now stays out. The one of the address must be there.
            match self.title(kind, id).await {
                Ok(Some(media)) => titles.push(plain_title(other.clone(), &media)),
                answer if *other == place => return Err(answer.err().unwrap_or_else(not_found)),
                _ => {}
            }
        }
        let mut report = series::report(&self.store(), &place, titles, &choices);
        report["isIncomplete"] = json!(is_incomplete);
        report["hasMore"] = json!(found.has_more);
        Ok(report)
    }
}

async fn read(State(app): State<App>, Path((kind, id)): Path<(String, String)>) -> Result<Json<Value>> {
    Ok(Json(app.series(&read_title(&kind, id)?).await?))
}

/// Adds a title to the series of another one, or puts a removed one back.
async fn add(State(app): State<App>, Path((kind, id)): Path<(String, String)>, Body(body): Body) -> Result<Json<Value>> {
    let start = read_title(&kind, id)?;
    let (kind, id) = status::read_title(&body["type"], &body["mediaId"])?;
    let title = read_title(&kind, id)?;
    // A wrong ID must not come into the series.
    app.title(&title.0, &title.1).await?.ok_or_else(not_found)?;
    series::put_back(&mut app.store(), &title)?;
    let place = series::place(&title.0, &title.1);
    if !app.walk(&start).await.0.places.contains(&place) {
        series::join(&mut app.store(), &start, &title)?;
        // The series shows the title also when it has no log.
        app.restore().await;
    }
    Ok(Json(app.series(&start).await?))
}

async fn remove(
    State(app): State<App>,
    Path((kind, id, other_kind, other_id)): Path<(String, String, String, String)>,
) -> Result<Json<Value>> {
    let start = read_title(&kind, id)?;
    let title = read_title(&other_kind, other_id)?;
    series::leave(&mut app.store(), &title)?;
    // The relations can still have the title in the series.
    let places: BTreeSet<String> = app.walk(&start).await.0.places;
    if places.contains(&series::place(&title.0, &title.1)) {
        series::remove(&mut app.store(), &title)?;
    }
    Ok(Json(app.series(&start).await?))
}

pub(super) fn routes() -> Router<App> {
    Router::new()
        .route("/series/{type}/{id}", get(read))
        .route("/series/{type}/{id}/titles", post(add))
        .route("/series/{type}/{id}/titles/{other_type}/{other_id}", delete(remove))
}
