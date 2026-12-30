//! Reads the CSV export of this app back as logs. `read` makes `Row`s, and `build` turns them into
//! logs.
use std::collections::{BTreeMap, HashMap, HashSet};

use chrono::{DateTime, Duration, NaiveDate, NaiveDateTime, TimeZone, Utc};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::day::DayRule;
use crate::error::{ApiError, Result};
use crate::log::{date_text, is_id, new_id, Log, DIFFICULTY_PENDING, LOG_TYPES};
use crate::reading_titles::READING;
use crate::sources::jiten;
use crate::status::LISTED;
use crate::store::{Change, Kind, Store};
use crate::user::{day_rule, owner_id};
use crate::xp::{self, Amounts};
use crate::{languages, log_export, own_titles};

pub const MAX_BYTES: usize = 5 * 1024 * 1024;
/// The name of the format in the requests of the old server. It is the only one.
pub const FORMAT: &str = "other";
/// The color of a tag that an import creates.
const TAG_COLOR: &str = "#6b7280";
/// The prefix of the operation ID of an imported log. The rest is a hash of the row.
const KEY_PREFIX: &str = "import:";

/// One log of a file, before XP.
#[derive(Default, Debug, Clone, PartialEq)]
pub struct Row {
    pub kind: String,
    pub date: Option<DateTime<Utc>>,
    pub description: String,
    pub media_id: Option<String>,
    pub time: Option<f64>,
    pub chars: Option<f64>,
    pub episodes: Option<f64>,
    pub pages: Option<f64>,
    pub volume: Option<f64>,
    pub language: Option<String>,
    pub tags: Vec<String>,
    pub media_title: Option<String>,
    pub unknown_date: bool,
    pub vn_route: Option<String>,
    pub started_at: Option<DateTime<Utc>>,
    pub ended_at: Option<DateTime<Utc>>,
    pub day_only: bool,
}

fn fail(code: &'static str, message: &str) -> ApiError {
    ApiError::new(code, 400, message)
}

/// Reads a number. An empty, invalid, or negative value gives `None`.
fn number(text: &str) -> Option<f64> {
    text.trim().parse::<f64>().ok().filter(|value| value.is_finite() && *value > 0.0)
}

fn rounded(text: &str) -> Option<f64> {
    number(text).map(f64::round).filter(|value| *value > 0.0)
}

/// Reads a time in minutes. It keeps fractions, and zero is valid for some types.
fn minutes(text: &str) -> Option<f64> {
    text.trim().parse::<f64>().ok().filter(|value| value.is_finite() && *value >= 0.0)
}

fn yes(text: &str) -> bool {
    matches!(text.trim().to_lowercase().as_str(), "true" | "yes" | "1")
}

fn read_day(text: &str) -> Option<NaiveDate> {
    ["%Y-%m-%d", "%Y/%m/%d"].iter().find_map(|format| NaiveDate::parse_from_str(text.trim(), format).ok())
}

/// Reads a date. A date without a time is noon of that day of the user, so it stays on that day.
/// A time without a zone is a time of the user.
pub fn read_date(text: &str, rule: &DayRule) -> Option<DateTime<Utc>> {
    let text = text.trim();
    if let Ok(date) = DateTime::parse_from_rfc3339(text) {
        return Some(date.with_timezone(&Utc));
    }
    for format in ["%Y-%m-%d %H:%M:%S%.f", "%Y-%m-%d %H:%M", "%Y-%m-%dT%H:%M:%S%.f", "%Y/%m/%d %H:%M:%S", "%Y/%m/%d %H:%M"] {
        if let Ok(local) = NaiveDateTime::parse_from_str(text, format) {
            return rule.tz.from_local_datetime(&local).earliest().map(|date| date.with_timezone(&Utc));
        }
    }
    Some(rule.start_of(read_day(text)?) + Duration::hours(12))
}

/// The rows of a CSV or TSV file as maps from the header names.
fn table(text: &str, delimiter: u8) -> Result<Vec<HashMap<String, String>>> {
    let mut reader = csv::ReaderBuilder::new().delimiter(delimiter).flexible(true).from_reader(text.as_bytes());
    let headers: Vec<String> = reader
        .headers()
        .map_err(|error| ApiError::invalid(format!("Cannot read the file: {error}")))?
        .iter()
        .map(|name| name.trim().to_string())
        .collect();
    let mut rows = Vec::new();
    for record in reader.records() {
        let record = record.map_err(|error| ApiError::invalid(format!("Cannot read the file: {error}")))?;
        let row: HashMap<String, String> =
            headers.iter().cloned().zip(record.iter().map(|value| value.trim().to_string())).collect();
        if row.values().any(|value| !value.is_empty()) {
            rows.push(row);
        }
    }
    Ok(rows)
}

fn cell<'a>(row: &'a HashMap<String, String>, name: &str) -> &'a str {
    row.get(name).map_or("", String::as_str)
}

/// Reads one row. `None` means that the app does not have its type.
fn read_row(row: &HashMap<String, String>, rule: &DayRule) -> Option<Row> {
    let kind = cell(row, "type").to_lowercase();
    if !LOG_TYPES.contains(&kind.as_str()) {
        return None;
    }
    let mut media_id = Some(cell(row, "mediaId").to_string()).filter(|id| !id.is_empty());
    if kind == "vn" {
        media_id = media_id.map(|id| {
            let id = id.strip_prefix(['v', 'V']).unwrap_or(&id);
            // Only an ID of VNDB starts with v.
            if own_titles::is_own(id) { id.into() } else { format!("v{id}") }
        });
    }
    let tags = cell(row, "tags").split(';').map(str::trim).filter(|tag| !tag.is_empty()).map(String::from).collect();
    Some(Row {
        date: read_date(cell(row, "date"), rule),
        description: cell(row, "description").into(),
        media_id,
        time: minutes(cell(row, "time")),
        chars: rounded(cell(row, "characters")),
        episodes: rounded(cell(row, "episodes")),
        pages: rounded(cell(row, "pages")),
        volume: rounded(cell(row, "volume")),
        language: languages::parse(cell(row, "language")),
        tags,
        media_title: Some(cell(row, "mediaTitle").trim().to_string()).filter(|title| !title.is_empty()),
        unknown_date: yes(cell(row, "unknownDate")),
        vn_route: Some(cell(row, "vnRoute").trim().to_string()).filter(|id| is_id(id)),
        started_at: read_date(cell(row, "startedAt"), rule),
        ended_at: read_date(cell(row, "endedAt"), rule),
        // Only the time of a full date can be real.
        day_only: yes(cell(row, "dayOnly")) || read_day(cell(row, "date")).is_some(),
        kind,
    })
}

/// The logs of a file, and the number of rows with a type that this app does not have.
#[derive(Debug)]
pub struct File {
    pub rows: Vec<Row>,
    pub unknown: usize,
}

/// The CSV export of this app, and other files with the same columns.
fn own_csv(text: &str, rule: &DayRule) -> Result<File> {
    let rows = table(text, b',')?;
    if rows.is_empty() {
        return Err(fail("import.emptyCsv", "No data found in the CSV file"));
    }
    if rows.iter().any(|row| cell(row, "date").is_empty() || cell(row, "type").is_empty()) {
        return Err(fail("import.rowMissingFields", "Each row must have at least a \"date\" and \"type\" field"));
    }
    let found: Vec<Row> = rows.iter().filter_map(|row| read_row(row, rule)).collect();
    Ok(File { unknown: rows.len() - found.len(), rows: found })
}

/// Reads a file. A request of an old app can name the format, and only `FORMAT` is valid.
pub fn read(format: Option<&str>, bytes: &[u8], rule: &DayRule) -> Result<File> {
    if format.is_some_and(|format| !format.is_empty() && format != FORMAT) {
        return Err(fail("import.invalidType", "Import type is invalid"));
    }
    if bytes.len() > MAX_BYTES {
        return Err(fail("import.fileTooLarge", "File size exceeds the 5MB limit"));
    }
    let text = String::from_utf8_lossy(bytes);
    own_csv(text.trim_start_matches('\u{feff}'), rule)
}

/// The operation ID of a row. The same row of a later import gets the same ID, so it is skipped.
/// `copy` counts equal rows in one file, so they all stay.
fn row_key(row: &Row, copy: usize) -> String {
    let amount = |value: Option<f64>| value.map(|value| value.to_string()).unwrap_or_default();
    let text = [
        row.kind.clone(),
        row.date.map(|date| date_text(&date)).unwrap_or_default(),
        row.media_id.clone().unwrap_or_default(),
        row.description.clone(),
        amount(row.time),
        amount(row.chars),
        amount(row.episodes),
        amount(row.pages),
        copy.to_string(),
    ]
    .join("\u{1f}");
    let hash = Sha256::digest(text.as_bytes());
    let hex: String = hash.iter().take(16).map(|byte| format!("{byte:02x}")).collect();
    format!("{KEY_PREFIX}{hex}")
}

pub struct Built {
    pub changes: Vec<Change>,
    pub logs: Vec<Log>,
    pub skipped: usize,
    pub failed: usize,
    /// The titles that no source gave yet.
    pub untitled: usize,
}

/// The number of saved logs that each row of an export of this app stands for, by the key of the row.
fn saved_rows(store: &Store) -> HashMap<String, usize> {
    let rule = day_rule(store);
    let mut saved = HashMap::new();
    for row in log_export::cells(store).filter_map(|cells| read_row(&cells, &rule)) {
        *saved.entry(row_key(&row, 0)).or_default() += 1;
    }
    saved
}

/// The titles that the owner added in another copy of the app.
fn missing_own_titles(store: &Store, rows: &[Row]) -> Vec<Value> {
    let mut found: BTreeMap<&str, Value> = BTreeMap::new();
    for row in rows {
        let Some(id) = row.media_id.as_deref().filter(|id| store.title(id, &row.kind).is_none()) else { continue };
        let language = row.language.as_deref().unwrap_or(languages::JAPANESE);
        if let Some(title) = own_titles::from_import(&row.kind, id, row.media_title.as_deref(), language) {
            found.entry(id).or_insert(title);
        }
    }
    found.into_values().collect()
}

/// Turns rows into new logs with XP, tags, and title statuses. Rows that an earlier import added, and
/// rows of logs that the app has, are skipped. Rows without a valid date or amount fail. `titles` holds the titles that the store
/// did not have, from the sources.
pub fn build(store: &Store, rows: Vec<Row>, titles: &[Value]) -> Built {
    let now = Utc::now();
    let existing: HashSet<&str> = store.logs().filter_map(|log| log.client_operation_id.as_deref()).collect();
    let saved = saved_rows(store);
    let mut tag_ids: HashMap<String, String> =
        store.documents(Kind::Tag).filter_map(|tag| Some((tag["name"].as_str()?.to_string(), tag["_id"].as_str()?.to_string()))).collect();
    let titles: Vec<Value> = titles.iter().cloned().chain(missing_own_titles(store, &rows)).collect();
    let mut changes = Vec::new();
    let mut logs = Vec::new();
    let (mut skipped, mut failed) = (0, 0);
    let mut copies: HashMap<String, usize> = HashMap::new();
    for row in rows {
        let first = row_key(&row, 0);
        // Equal logs are equal rows, so the app has as many of these rows as it has of these logs.
        let known = saved.get(&first).copied().unwrap_or(0);
        let copy = copies.entry(first).or_default();
        let key = row_key(&row, *copy);
        *copy += 1;
        if *copy <= known || existing.contains(key.as_str()) {
            skipped += 1;
            continue;
        }
        let Some(date) = row.date else {
            failed += 1;
            continue;
        };
        let mut tags = Vec::new();
        for name in &row.tags {
            let id = tag_ids.entry(name.clone()).or_insert_with(|| {
                let id = new_id();
                let tag = json!({
                    "_id": id, "user": owner_id(store), "name": name, "color": TAG_COLOR,
                    "createdAt": date_text(&now), "updatedAt": date_text(&now),
                });
                changes.push(Change::Put(Kind::Tag, id.clone(), tag));
                id
            });
            tags.push(id.clone());
        }
        let is_reading = row.kind == READING;
        let is_own = row.media_id.as_deref().is_some_and(own_titles::is_own);
        let mut log = Log {
            id: new_id(),
            user: owner_id(store),
            kind: row.kind,
            media_id: row.media_id,
            // Only a log of free reading keeps the name beside its own title.
            media_title: row.media_title.filter(|_| is_reading || !is_own),
            client_operation_id: Some(key),
            description: row.description,
            unknown_date: row.unknown_date,
            date,
            time: row.time,
            chars: row.chars,
            episodes: row.episodes,
            pages: row.pages,
            volume: row.volume,
            day_only: row.day_only && !row.unknown_date,
            // A route of another database does not exist here.
            vn_route: row.vn_route.filter(|id| store.document(Kind::VnRoute, id).is_some()),
            tags,
            created_at: now,
            updated_at: now,
            ..Log::default()
        };
        if !log.unknown_date {
            log.set_moments(row.started_at, row.ended_at);
        }
        if log.validate().is_err() {
            failed += 1;
            continue;
        }
        let media = log.media_id.as_deref().and_then(|id| {
            store.title(id, &log.kind).or_else(|| titles.iter().find(|title| title["contentId"] == id && title["type"] == log.kind.as_str()))
        });
        let language = row.language.unwrap_or_else(|| languages::for_new_log(store, log.media_id.as_deref(), media));
        log.language = languages::stored(language);
        if let Some(id) = log.media_id.as_deref() {
            let track = crate::status::track(store, &log.kind, id, languages::of_log(&log));
            let pass = crate::status::pass_on(track.as_ref(), date);
            log.set_pass(pass);
        }
        log.is_adult = media.is_some_and(|media| media["isAdult"] == true);
        let difficulty = xp::normalize_jiten(media.and_then(|media| media["jitenDifficulty"].as_f64()));
        // XP uses the history before the import, as the TypeScript server did.
        if media.is_none() && log.media_id.as_deref().is_some_and(|id| jiten::deck_id(id).is_some()) {
            log.extra.insert(DIFFICULTY_PENDING.into(), json!(true));
        }
        let (xp, breakdown) = xp::for_new_log(store, &Amounts::from(&log), languages::of_log(&log), difficulty);
        log.xp = xp;
        log.xp_breakdown = Some(breakdown);
        logs.push(log);
    }

    // The store keeps the titles of logs, and each title gets its status.
    let mut by_title: BTreeMap<(String, String), Vec<Log>> = BTreeMap::new();
    for log in logs.iter().filter(|log| log.media_id.is_some()) {
        by_title.entry((log.kind.clone(), log.media_id.clone().unwrap_or_default())).or_default().push(log.clone());
    }
    let mut untitled = 0;
    for ((kind, id), title_logs) in &by_title {
        let found = titles.iter().find(|title| title["contentId"] == id.as_str() && title["type"] == kind.as_str());
        if store.title(id, kind).is_none() {
            if let Some(title) = found {
                changes.push(Change::PutMedia(title.clone()));
            }
        }
        let media = store.title(id, kind).or(found);
        untitled += usize::from(media.is_none() && LISTED.contains(&kind.as_str()));
        changes.extend(crate::status::after_new_logs(store, title_logs, media));
    }
    changes.extend(logs.iter().map(|log| Change::PutLog(Box::new(log.clone()))));
    Built { changes, logs, skipped, failed, untitled }
}

/// The text that the Settings screen shows after an import.
pub fn message(imported: usize, skipped: usize, failed: usize, unknown: usize, untitled: usize) -> String {
    if imported + skipped + failed + unknown == 0 {
        return "No logs to import, your logs are up to date".into();
    }
    let plural = |count: usize| if count == 1 { "" } else { "s" };
    let mut text = format!("{imported} log{} imported successfully", plural(imported));
    if skipped > 0 {
        text += &format!("\n{skipped} duplicate log{} skipped", plural(skipped));
    }
    if failed > 0 {
        text += &format!("\n{failed} log{} failed to import", plural(failed));
    }
    if unknown > 0 {
        text += &format!("\n{unknown} row{} left out, because the type is not known", plural(unknown));
    }
    if untitled > 0 {
        text += &format!("\n{untitled} title{} did not load, and the app looks for them again", plural(untitled));
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rule() -> DayRule {
        DayRule::new("America/Sao_Paulo", 0)
    }

    #[test]
    fn keeps_a_day_without_time_on_that_day() {
        let date = read_date("2026-03-05", &rule()).unwrap();
        assert_eq!(rule().day_of(date).to_string(), "2026-03-05");
        assert_eq!(date_text(&read_date("2026-03-05 21:30:00", &rule()).unwrap()), "2026-03-06T00:30:00.000Z");
        assert_eq!(read_date("2026/03/05", &rule()), read_date("2026-03-05", &rule()));
        assert!(read_date("yesterday", &rule()).is_none());
    }

    #[test]
    fn reads_the_export_columns() {
        let text = "date,type,mediaId,time,characters,episodes,pages,description,tags,language\n\
            2026-01-02T10:00:00Z,VN,17,30,9000.4,,,\"A, B\",fun; work,zh\n\
            2026-01-02,unknown,,10,,,,,,\n";
        let File { rows, unknown } = own_csv(text, &rule()).unwrap();
        assert_eq!((rows.len(), unknown), (1, 1), "an unknown type is left out and counted");
        assert_eq!((rows[0].kind.as_str(), rows[0].media_id.as_deref(), rows[0].chars), ("vn", Some("v17"), Some(9000.0)));
        assert_eq!((rows[0].description.as_str(), rows[0].tags.clone(), rows[0].language.as_deref()), ("A, B", vec!["fun".to_string(), "work".into()], Some("zh")));
    }

    #[test]
    fn refuses_files_without_rows() {
        assert_eq!(read(None, b"date,type\n", &rule()).unwrap_err().code, "import.emptyCsv");
        assert_eq!(read(Some("other"), b"date,type\n,anime\n", &rule()).unwrap_err().code, "import.rowMissingFields");
        assert_eq!(read(Some("tmw"), b"", &rule()).unwrap_err().code, "import.invalidType");
    }
}
