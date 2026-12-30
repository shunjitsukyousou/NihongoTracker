//! The CSV exports. The import reads the file of the logs back as the "other" format. No import reads the
//! file of the titles.
use std::collections::HashMap;

use chrono::{DateTime, Utc};

use serde_json::Value;

use crate::error::{ApiError, Result};
use crate::log::{date_text, parse_date, Log};
use crate::store::{Kind, Store};
use crate::user::day_rule;
use crate::{immersion_list, languages, own_titles};

/// The import finds columns by name, so the order is free. Put new columns at the end.
const HEADERS: [&str; 17] = [
    "date", "type", "mediaId", "time", "characters", "episodes", "pages", "description", "tags", "language", "volume",
    "mediaTitle", "unknownDate", "vnRoute", "startedAt", "endedAt", "dayOnly",
];

/// The table of the list has the first columns with the same names. Put new columns at the end.
const TITLE_HEADERS: [&str; 18] = [
    "Title", "Type", "Status", "Characters per hour", "Hours", "Characters", "First log", "Last log", "Logs", "XP",
    "Times finished", "Last finished", "Romaji title", "English title", "Original language", "Source", "ID", "Score",
];

fn flag(value: bool) -> String {
    if value { "true".into() } else { String::new() }
}

fn moment(value: Option<DateTime<Utc>>) -> String {
    value.as_ref().map(date_text).unwrap_or_default()
}

fn amount(value: Option<f64>) -> String {
    value.map(|value| value.to_string()).unwrap_or_default()
}

type TagNames<'a> = HashMap<&'a str, &'a str>;

fn tag_names(store: &Store) -> TagNames<'_> {
    store.documents(Kind::Tag).filter_map(|tag| Some((tag["_id"].as_str()?, tag["name"].as_str()?))).collect()
}

/// The name of a title that the owner added. No source has it, so an import needs it from the file.
fn own_name<'a>(store: &'a Store, log: &Log) -> Option<&'a str> {
    let id = log.media_id.as_deref().filter(|id| own_titles::is_own(id))?;
    crate::media::name(store.title(id, &log.kind))
}

/// The row of a log, in the order of `HEADERS`.
fn row(store: &Store, log: &Log, tags: &TagNames) -> [String; HEADERS.len()] {
    let names: Vec<&str> = log.tags.iter().filter_map(|id| tags.get(id.as_str()).copied()).collect();
    [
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
        log.media_title.as_deref().or_else(|| own_name(store, log)).unwrap_or_default().to_string(),
        flag(log.unknown_date),
        log.vn_route.clone().unwrap_or_default(),
        moment(log.started_at),
        moment(log.ended_at),
        flag(log.day_only),
    ]
}

/// The rows that the export has for the saved logs, as the import reads them: by the names of the columns.
pub fn cells(store: &Store) -> impl Iterator<Item = HashMap<String, String>> + '_ {
    let tags = tag_names(store);
    store.logs().map(move |log| {
        let cells = HEADERS.iter().zip(row(store, log, &tags));
        cells.map(|(name, value)| (name.to_string(), value.trim().to_string())).collect()
    })
}

/// All logs, newest first. The date keeps its time, so an import puts each log back on its hour.
pub fn csv(store: &Store) -> Result<String> {
    let tags = tag_names(store);
    let mut logs: Vec<&Log> = store.logs().collect();
    logs.sort_by(|a, b| b.date.cmp(&a.date).then_with(|| a.id.cmp(&b.id)));
    write(HEADERS, logs.into_iter().map(|log| row(store, log, &tags)))
}

fn write<const N: usize>(headers: [&str; N], rows: impl Iterator<Item = [String; N]>) -> Result<String> {
    let failed = |error: csv::Error| ApiError::new("common.internal", 500, format!("Cannot write the CSV file: {error}"));
    let mut writer = csv::Writer::from_writer(Vec::new());
    writer.write_record(headers).map_err(failed)?;
    for row in rows {
        writer.write_record(row).map_err(failed)?;
    }
    let bytes = writer.into_inner().map_err(|error| failed(error.into_error().into()))?;
    Ok(String::from_utf8(bytes).unwrap_or_default())
}

/// Where the ID of a title comes from. Empty when the ID does not show it.
fn source(kind: &str, id: &str) -> &'static str {
    const PREFIXES: [(&str, &str); 5] = [
        ("olib-", "Open Library"), ("gbooks-", "Google Books"), ("igdb-", "IGDB"), ("jiten-", "Jiten"), ("tvmaze-", "TVmaze"),
    ];
    let is_number = |id: &str| !id.is_empty() && id.bytes().all(|byte| byte.is_ascii_digit());
    if own_titles::is_own(id) {
        return "Own title";
    }
    if let Some((_, name)) = PREFIXES.iter().find(|(prefix, _)| id.starts_with(prefix)) {
        return name;
    }
    match kind {
        "vn" if id.strip_prefix('v').is_some_and(is_number) => "VNDB",
        "anime" | "manga" | "light-novel" | "movie" if is_number(id) => "AniList",
        "video" => "YouTube",
        _ => "",
    }
}

/// The titles of the list, by type. The numbers count all passes, and the days are the ones of the owner.
pub fn titles(store: &Store) -> Result<String> {
    let rule = day_rule(store);
    let text = |value: &Value| value.as_str().unwrap_or_default().to_string();
    // A title without an amount has an empty cell, as in the table.
    let amount = |value: &Value| amount(value.as_f64().filter(|value| *value > 0.0));
    let day = |value: Option<&str>| value.and_then(parse_date).map(|date| rule.day_of(date).to_string()).unwrap_or_default();
    let list = immersion_list::list(store, "all");
    let rows = list.as_object().into_iter().flatten().flat_map(|(kind, titles)| {
        titles.as_array().into_iter().flatten().map(move |title| {
            let id = text(&title["contentId"]);
            let names = &title["title"];
            // The repeats leave out the first time.
            let times = |track: &Value| {
                let is_finished = track["finishDates"].as_array().is_some_and(|dates| !dates.is_empty());
                track["repeatCount"].as_i64().unwrap_or(0) + i64::from(is_finished)
            };
            // Each language has times of its own.
            let tracks = title["tracks"].as_array().map_or(std::slice::from_ref(title), Vec::as_slice);
            let finished: i64 = tracks.iter().map(times).sum();
            let last = tracks.iter().filter_map(|track| track["finishDates"].as_array()?.last()?.as_str()).max();
            let hours = title["allMinutes"].as_f64().filter(|minutes| *minutes > 0.0);
            [
                crate::media::name(Some(title)).unwrap_or_default().to_string(),
                kind.clone(),
                text(&title["mediaStatus"]),
                amount(&title["charsPerHour"]),
                hours.map(|minutes| format!("{:.2}", minutes / 60.0)).unwrap_or_default(),
                amount(&title["allChars"]),
                day(title["firstLogDate"].as_str()),
                day(title["lastLogDate"].as_str()),
                title["logCount"].to_string(),
                title["totalXp"].to_string(),
                finished.to_string(),
                day(last),
                text(&names["contentTitleRomaji"]),
                text(&names["contentTitleEnglish"]),
                text(&title["originalLanguage"]),
                source(kind, &id).into(),
                id,
                amount(&title["score"]),
            ]
        })
    });
    write(TITLE_HEADERS, rows)
}

#[cfg(test)]
mod tests {
    use super::source;

    #[test]
    fn names_the_source_of_an_id() {
        let cases = [
            ("vn", "v17", "VNDB"), ("vn", "own-1", "Own title"), ("anime", "7", "AniList"), ("book", "olib-OL1W", "Open Library"),
            ("movie", "jiten-4", "Jiten"), ("video", "UCabc", "YouTube"), ("vn", "test", ""), ("book", "7", ""),
        ];
        for (kind, id, expected) in cases {
            assert_eq!(source(kind, id), expected, "{kind} {id}");
        }
    }
}
