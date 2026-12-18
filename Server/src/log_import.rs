//! Reads log files of other trackers and of the CSV export. Each format becomes `Row`s, and `build`
//! turns the rows into logs.
use std::collections::{BTreeMap, HashMap, HashSet};

use chrono::{DateTime, Duration, NaiveDate, NaiveDateTime, TimeZone, Utc};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::day::DayRule;
use crate::error::{ApiError, Result};
use crate::languages;
use crate::log::{date_text, new_id, Log, LOG_TYPES};
use crate::store::{Change, Kind, Store};
use crate::user::owner_id;
use crate::xp::{self, Amounts};

pub const MAX_BYTES: usize = 5 * 1024 * 1024;
pub const FORMATS: [&str; 5] = ["tmw", "manabe", "vncr", "other", "kechimochi"];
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
    pub language: Option<String>,
    pub tags: Vec<String>,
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
    let day = ["%Y-%m-%d", "%Y/%m/%d"].iter().find_map(|format| NaiveDate::parse_from_str(text, format).ok())?;
    Some(rule.start_of(day) + Duration::hours(12))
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

fn is_youtube(text: &str) -> bool {
    ["https://www.youtube.com/", "http://www.youtube.com/", "https://youtube.com/", "http://youtube.com/", "https://youtu.be/", "http://youtu.be/"]
        .iter()
        .any(|start| text.starts_with(start))
}

fn is_digits(text: &str) -> bool {
    !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit())
}

fn is_vn_id(text: &str) -> bool {
    text.strip_prefix('v').is_some_and(is_digits)
}

/// TheMoeWay exports.
fn tmw(text: &str, rule: &DayRule) -> Result<Vec<Row>> {
    let rows = table(text, b',')?;
    if rows.is_empty() {
        return Err(fail("import.emptyCsv", "No data found in the CSV file"));
    }
    let found = rows.iter().filter_map(|row| {
        let media_type = cell(row, "Media Type");
        let kind = match media_type {
            "Listening Time" => "audio",
            "Reading Time" | "Book" | "Reading" => "reading",
            "Anime" => "anime",
            "Manga" => "manga",
            "VN" | "Visual Novel" => "vn",
            _ => return None,
        };
        let amount = number(cell(row, "Amount Logged")).map(f64::round);
        let name = cell(row, "Media Name");
        let comment = cell(row, "Comment");
        let has_comment = !comment.is_empty() && !comment.eq_ignore_ascii_case("no comment");
        let mut result = Row { kind: kind.into(), date: read_date(cell(row, "Log Date"), rule), description: name.into(), ..Row::default() };
        if name.eq_ignore_ascii_case("N/A") && has_comment {
            result.description = comment.into();
        }
        if kind == "audio" && is_youtube(name) {
            result.kind = "video".into();
        }
        match (kind, media_type) {
            ("audio", _) => result.time = amount,
            ("anime", _) => result.episodes = amount,
            ("manga", _) | (_, "Book") => result.pages = amount,
            (_, "Reading") | ("vn", _) => result.chars = amount,
            _ => result.time = amount,
        }
        if matches!(media_type, "Anime" | "Manga") && is_digits(name) || kind == "vn" && is_vn_id(name) {
            result.media_id = Some(name.into());
        }
        if has_comment && (is_digits(name.trim_start_matches('v')) || is_youtube(comment)) {
            result.description = comment.into();
        }
        Some(result)
    });
    Ok(found.collect())
}

/// Manabe TSV exports. The column names are Spanish.
fn manabe(text: &str, rule: &DayRule) -> Result<Vec<Row>> {
    let rows = table(text, b'\t')?;
    if rows.is_empty() {
        return Err(fail("import.emptyTsv", "No data found in the TSV file"));
    }
    let found = rows.iter().filter_map(|row| {
        let (kind, field) = match cell(row, "Medio") {
            "ANIME" => ("anime", "episodes"),
            "MANGA" => ("manga", "pages"),
            "LECTURA" => ("reading", "chars"),
            "TIEMPOLECTURA" => ("reading", "time"),
            "VN" => ("vn", "chars"),
            "VIDEO" => ("video", "time"),
            "AUDIO" => ("audio", "time"),
            "OUTPUT" | "JUEGO" => ("other", "time"),
            "LIBRO" => ("reading", "pages"),
            _ => return None,
        };
        let description = cell(row, "Descripción");
        let mut result = Row {
            kind: kind.into(),
            date: read_date(cell(row, "Fecha"), rule),
            description: if description.is_empty() { "No description".into() } else { description.into() },
            ..Row::default()
        };
        let amount = number(cell(row, "Cantidad"));
        match field {
            "episodes" => result.episodes = amount,
            "pages" => result.pages = amount,
            "chars" => result.chars = amount,
            _ => result.time = amount,
        }
        result.time = number(cell(row, "Tiempo")).or(result.time);
        result.chars = number(cell(row, "Caracteres")).or(result.chars);
        Some(result)
    });
    Ok(found.collect())
}

/// VN Club Resurrection JSONL exports. One JSON object on each line, with seconds of time.
fn vncr(text: &str) -> Result<Vec<Row>> {
    let lines: Vec<Value> = text.lines().filter_map(|line| serde_json::from_str(line.trim()).ok()).collect();
    if lines.is_empty() {
        return Err(fail("import.emptyJsonl", "No valid data found in the JSONL file"));
    }
    let found = lines.iter().filter_map(|line| {
        let kind = match line["media_type"].as_str()? {
            "anime" => "anime",
            "manga" => "manga",
            "visual_novel" => "vn",
            "book" => "reading",
            _ => return None,
        };
        let meta = &line["meta"];
        let positive = |value: &Value| value.as_f64().filter(|value| *value > 0.0);
        let id = meta["anilist_id"].as_i64().map(|id| id.to_string()).or_else(|| meta["vn"]["id"].as_str().map(String::from));
        Some(Row {
            kind: kind.into(),
            date: line["date"].as_str().and_then(|date| DateTime::parse_from_rfc3339(date).ok()).map(|date| date.with_timezone(&Utc)),
            description: line["name"].as_str().unwrap_or_default().into(),
            media_id: id,
            time: line["duration"].as_f64().map(|seconds| (seconds / 60.0).round()).filter(|minutes| *minutes > 0.0),
            chars: positive(&meta["characters"]),
            pages: positive(&meta["pages"]),
            episodes: positive(&meta["episodes"]),
            ..Row::default()
        })
    });
    Ok(found.collect())
}

/// The CSV export of this app, and other files with the same columns.
fn own_csv(text: &str, rule: &DayRule) -> Result<Vec<Row>> {
    let rows = table(text, b',')?;
    if rows.is_empty() {
        return Err(fail("import.emptyCsv", "No data found in the CSV file"));
    }
    if rows.iter().any(|row| cell(row, "date").is_empty() || cell(row, "type").is_empty()) {
        return Err(fail("import.rowMissingFields", "Each row must have at least a \"date\" and \"type\" field"));
    }
    let found = rows.iter().filter_map(|row| {
        let kind = cell(row, "type").to_lowercase();
        if !LOG_TYPES.contains(&kind.as_str()) {
            return None;
        }
        let mut media_id = Some(cell(row, "mediaId").to_string()).filter(|id| !id.is_empty());
        if kind == "vn" {
            media_id = media_id.map(|id| format!("v{}", id.strip_prefix(['v', 'V']).unwrap_or(&id)));
        }
        let tags = cell(row, "tags").split(';').map(str::trim).filter(|tag| !tag.is_empty()).map(String::from).collect();
        Some(Row {
            date: read_date(cell(row, "date"), rule),
            description: cell(row, "description").into(),
            media_id,
            time: rounded(cell(row, "time")),
            chars: rounded(cell(row, "characters")),
            episodes: rounded(cell(row, "episodes")),
            pages: rounded(cell(row, "pages")),
            language: languages::parse(cell(row, "language")),
            tags,
            kind,
        })
    });
    Ok(found.collect())
}

/// Kechimochi activity exports. The medium can be in one of four columns, as the export version
/// changes. The first column that names a known type wins.
fn kechimochi_type(row: &HashMap<String, String>) -> &'static str {
    let columns = ["Media Variant", "Media Type", "Activity Type", "Default Activity Type"];
    for column in columns {
        let label = cell(row, column).to_lowercase().replace(['_', '-'], " ");
        let label = label.split_whitespace().collect::<Vec<_>>().join(" ");
        if label.is_empty() {
            continue;
        }
        let kind = match label.replace(' ', "").as_str() {
            "anime" => "anime",
            "manga" => "manga",
            "vn" | "visualnovel" => "vn",
            "movie" => "movie",
            "drama" | "tvshow" | "tvseries" => "tv show",
            "youtubevideo" | "youtube" | "livestream" | "video" | "watching" => "video",
            "reading" | "novel" | "lightnovel" | "ln" | "webnovel" | "nonfiction" | "book" => "reading",
            "audio" | "listening" | "podcast" => "audio",
            "videogame" | "game" | "playing" => "game",
            "none" | "unknown" => "other",
            _ => continue,
        };
        return kind;
    }
    "other"
}

fn kechimochi(text: &str, rule: &DayRule) -> Result<Vec<Row>> {
    let rows = table(text, b',')?;
    if rows.is_empty() {
        return Err(fail("import.emptyCsv", "No data found in the CSV file"));
    }
    let medium = |row: &HashMap<String, String>| {
        ["Media Variant", "Activity Type", "Default Activity Type", "Media Type"].iter().any(|column| !cell(row, column).is_empty())
    };
    if rows.iter().any(|row| cell(row, "Date").is_empty() || cell(row, "Log Name").is_empty() || cell(row, "Duration").is_empty() || !medium(row)) {
        let message = "Each row must have \"Date\", \"Log Name\", \"Duration\", and an activity or media type column";
        return Err(fail("import.rowMissingColumns", message));
    }
    let found = rows.iter().filter_map(|row| {
        let (time, chars) = (rounded(cell(row, "Duration")), rounded(cell(row, "Characters")));
        // A row without time or characters has nothing to count.
        if time.is_none() && chars.is_none() {
            return None;
        }
        Some(Row {
            kind: kechimochi_type(row).into(),
            date: Some(read_date(cell(row, "Date"), rule)?),
            description: cell(row, "Log Name").into(),
            time,
            chars,
            ..Row::default()
        })
    });
    Ok(found.collect())
}

/// Reads a file of one of `FORMATS`.
pub fn read(format: &str, bytes: &[u8], rule: &DayRule) -> Result<Vec<Row>> {
    if bytes.len() > MAX_BYTES {
        return Err(fail("import.fileTooLarge", "File size exceeds the 5MB limit"));
    }
    let text = String::from_utf8_lossy(bytes);
    let text = text.trim_start_matches('\u{feff}');
    match format {
        "tmw" => tmw(text, rule),
        "manabe" => manabe(text, rule),
        "vncr" => vncr(text),
        "other" => own_csv(text, rule),
        "kechimochi" => kechimochi(text, rule),
        _ => Err(fail("import.invalidType", "Import type is invalid")),
    }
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
}

/// Turns rows into new logs with XP, tags, and title statuses. Rows that an earlier import added
/// are skipped. Rows without a valid date or amount fail. `titles` holds the titles that the store
/// did not have, from the sources.
pub fn build(store: &Store, rows: Vec<Row>, titles: &[Value]) -> Built {
    let now = Utc::now();
    let existing: HashSet<&str> = store.logs().filter_map(|log| log.client_operation_id.as_deref()).collect();
    let mut tag_ids: HashMap<String, String> =
        store.documents(Kind::Tag).filter_map(|tag| Some((tag["name"].as_str()?.to_string(), tag["_id"].as_str()?.to_string()))).collect();
    let mut changes = Vec::new();
    let mut logs = Vec::new();
    let (mut skipped, mut failed) = (0, 0);
    let mut copies: HashMap<String, usize> = HashMap::new();
    for row in rows {
        let first = row_key(&row, 0);
        let copy = copies.entry(first).or_default();
        let key = row_key(&row, *copy);
        *copy += 1;
        if existing.contains(key.as_str()) {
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
        let mut log = Log {
            id: new_id(),
            user: owner_id(store),
            kind: row.kind,
            media_id: row.media_id,
            client_operation_id: Some(key),
            description: row.description,
            date,
            time: row.time,
            chars: row.chars,
            episodes: row.episodes,
            pages: row.pages,
            tags,
            created_at: now,
            updated_at: now,
            ..Log::default()
        };
        if log.validate().is_err() {
            failed += 1;
            continue;
        }
        let language = row.language.unwrap_or_else(|| languages::for_new_log(store, log.media_id.as_deref()));
        log.language = languages::stored(language);
        let media = log.media_id.as_deref().and_then(|id| {
            store.title(id, &log.kind).or_else(|| titles.iter().find(|title| title["contentId"] == id && title["type"] == log.kind.as_str()))
        });
        log.is_adult = media.is_some_and(|media| media["isAdult"] == true);
        let difficulty = xp::normalize_jiten(media.and_then(|media| media["jitenDifficulty"].as_f64()));
        // XP uses the history before the import, as the TypeScript server did.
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
    for ((kind, id), title_logs) in &by_title {
        let found = titles.iter().find(|title| title["contentId"] == id.as_str() && title["type"] == kind.as_str());
        if store.title(id, kind).is_none() {
            if let Some(title) = found {
                changes.push(Change::PutMedia(title.clone()));
            }
        }
        let media = store.title(id, kind).or(found);
        changes.extend(crate::status::after_new_logs(store, title_logs, media));
    }
    changes.extend(logs.iter().map(|log| Change::PutLog(Box::new(log.clone()))));
    Built { changes, logs, skipped, failed }
}

/// The text that the Settings screen shows after an import.
pub fn message(imported: usize, skipped: usize, failed: usize) -> String {
    if imported + skipped + failed == 0 {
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
    fn reads_the_moe_way() {
        let text = "Log Date,Media Type,Media Name,Comment,Amount Logged\n\
            2026-01-02,Anime,12345,Ep 3,2\n\
            2026-01-02,Listening Time,https://youtu.be/abc,No comment,30\n\
            2026-01-02,Reading,N/A,a blog,4000\n\
            2026-01-02,Unknown,x,,1\n";
        let rows = tmw(text, &rule()).unwrap();
        assert_eq!(rows.len(), 3);
        assert_eq!((rows[0].kind.as_str(), rows[0].episodes, rows[0].media_id.as_deref(), rows[0].description.as_str()), ("anime", Some(2.0), Some("12345"), "Ep 3"));
        assert_eq!((rows[1].kind.as_str(), rows[1].time), ("video", Some(30.0)));
        assert_eq!((rows[2].chars, rows[2].description.as_str()), (Some(4000.0), "a blog"));
    }

    #[test]
    fn reads_kechimochi_types_from_any_column() {
        let text = "Date,Log Name,Duration,Characters,Media Variant,Activity Type\n\
            2026/01/02,Book,60,12000,Light Novel,Reading\n\
            2026/01/02,Show,30,,,Watching\n\
            2026/01/02,Nothing,0,0,,Reading\n";
        let rows = kechimochi(text, &rule()).unwrap();
        assert_eq!(rows.iter().map(|row| row.kind.as_str()).collect::<Vec<_>>(), ["reading", "video"]);
        assert_eq!((rows[0].time, rows[0].chars), (Some(60.0), Some(12000.0)));
    }

    #[test]
    fn reads_manabe_and_vn_club_files() {
        let text = "Fecha\tMedio\tCantidad\tDescripción\tTiempo\tCaracteres\n2026-01-02\tVN\t5000\tUn VN\t45\t\n";
        let rows = manabe(text, &rule()).unwrap();
        assert_eq!((rows[0].kind.as_str(), rows[0].chars, rows[0].time), ("vn", Some(5000.0), Some(45.0)));
        let line = r#"{"date":"2026-01-02T10:00:00Z","media_type":"visual_novel","name":"VN","duration":3600,"meta":{"characters":9000,"vn":{"id":"v17"}}}"#;
        let rows = vncr(&format!("{line}\nnot json\n")).unwrap();
        assert_eq!((rows[0].media_id.as_deref(), rows[0].time, rows[0].chars), (Some("v17"), Some(60.0), Some(9000.0)));
    }

    #[test]
    fn refuses_files_without_rows() {
        assert_eq!(read("other", b"date,type\n", &rule()).unwrap_err().code, "import.emptyCsv");
        assert_eq!(read("vncr", b"nope", &rule()).unwrap_err().code, "import.emptyJsonl");
        assert_eq!(read("other", b"date,type\n,anime\n", &rule()).unwrap_err().code, "import.rowMissingFields");
        assert_eq!(read("csv", b"", &rule()).unwrap_err().code, "import.invalidType");
    }
}
