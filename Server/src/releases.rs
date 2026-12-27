//! The years in which the titles of the owner came out, for the chart of the statistics.
use std::collections::BTreeMap;

use serde_json::{json, Value};

use crate::media::release_year;
use crate::own_titles::is_own;
use crate::stats::{minutes, number};
use crate::status::finished_titles;
use crate::store::Store;

/// The types with a release. A YouTube channel has none.
pub const TYPES: [&str; 8] = ["vn", "manga", "light-novel", "book", "game", "anime", "tv show", "movie"];

/// Whether a source can give the release year that a title does not have.
pub fn is_missing(media: &Value, kind: &str, id: &str) -> bool {
    TYPES.contains(&kind) && !is_own(id) && release_year(media).is_none()
}

#[derive(Default)]
struct Sum {
    titles: i64,
    minutes: f64,
}

/// The titles with a log or a finished pass, and their time, by release year and type. The titles
/// without a known year are in `without`.
pub fn report(store: &Store) -> Value {
    let mut titles: BTreeMap<(&str, &str), f64> = BTreeMap::new();
    for log in store.logs().filter(|log| TYPES.contains(&log.kind.as_str())) {
        if let Some(id) = log.media_id.as_deref().filter(|id| !id.is_empty()) {
            *titles.entry((&log.kind, id)).or_default() += minutes(log);
        }
    }
    for title in finished_titles(store).filter(|title| TYPES.contains(&title.kind)) {
        titles.entry((title.kind, title.id)).or_default();
    }
    let mut years: BTreeMap<(i64, &str), Sum> = BTreeMap::new();
    let mut without = Sum::default();
    for ((kind, id), time) in titles {
        let sum = match store.known(id, kind).and_then(release_year) {
            Some(year) => years.entry((year, kind)).or_default(),
            None => &mut without,
        };
        sum.titles += 1;
        sum.minutes += time;
    }
    let view = |sum: &Sum| json!({ "titles": sum.titles, "minutes": number(sum.minutes) });
    let rows = years.iter().map(|((year, kind), sum)| {
        let mut row = view(sum);
        (row["year"], row["type"]) = (json!(year), json!(kind));
        row
    });
    json!({ "years": rows.collect::<Vec<_>>(), "without": view(&without) })
}
