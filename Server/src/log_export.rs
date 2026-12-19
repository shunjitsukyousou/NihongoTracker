//! The CSV export of all logs. The import reads it back as the "other" format.
use std::collections::HashMap;

use crate::error::{ApiError, Result};
use crate::languages;
use crate::log::{date_text, Log};
use crate::store::{Kind, Store};

/// New columns go at the end, so files of older versions stay valid.
const HEADERS: [&str; 15] = [
    "date", "type", "mediaId", "time", "characters", "episodes", "pages", "description", "tags", "language", "volume",
    "mediaTitle", "private", "unknownDate", "vnRoute",
];

fn flag(value: bool) -> String {
    if value { "true".into() } else { String::new() }
}

fn amount(value: Option<f64>) -> String {
    value.map(|value| value.to_string()).unwrap_or_default()
}

/// All logs, newest first. The date keeps its time, so an import puts each log back on its hour.
pub fn csv(store: &Store) -> Result<String> {
    let tags: HashMap<&str, &str> =
        store.documents(Kind::Tag).filter_map(|tag| Some((tag["_id"].as_str()?, tag["name"].as_str()?))).collect();
    let mut logs: Vec<&Log> = store.logs().collect();
    logs.sort_by(|a, b| b.date.cmp(&a.date).then_with(|| a.id.cmp(&b.id)));
    let mut writer = csv::Writer::from_writer(Vec::new());
    let failed = |error: csv::Error| ApiError::new("common.internal", 500, format!("Cannot write the CSV file: {error}"));
    writer.write_record(HEADERS).map_err(failed)?;
    for log in logs {
        let names: Vec<&str> = log.tags.iter().filter_map(|id| tags.get(id.as_str()).copied()).collect();
        writer
            .write_record([
                date_text(&log.date),
                log.kind.clone(),
                log.media_id.clone().unwrap_or_default(),
                amount(log.time),
                amount(log.chars),
                amount(log.episodes),
                amount(log.pages),
                log.description.clone(),
                names.join(";"),
                languages::of_log(log).to_string(),
                amount(log.volume),
                log.media_title.clone().unwrap_or_default(),
                flag(log.private),
                flag(log.unknown_date),
                log.vn_route.clone().unwrap_or_default(),
            ])
            .map_err(failed)?;
    }
    let bytes = writer.into_inner().map_err(|error| failed(error.into_error().into()))?;
    Ok(String::from_utf8(bytes).unwrap_or_default())
}
