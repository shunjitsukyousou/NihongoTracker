//! MangaUpdates gives the number of the published volumes of a manga or a novel, also while it still runs. Its
//! rules ask for a credit where the app shows its data, and for few requests.
use serde_json::{json, Value};

use super::jiten::compact;
use super::{items, text, Sources};
use crate::error::Result;

/// The marks of a novel that has the name of its manga.
const NOVEL_MARKS: [&str; 3] = ["（小説）", "(小説)", "(Novel)"];
/// Works that readers draw, and books of pictures.
const OTHER_TYPES: [&str; 3] = ["Novel", "Doujinshi", "Artbook"];

/// Reads a text such as `15 Volumes (Ongoing)`. Other lines can count chapters, the volumes of the web version, or
/// the ones of a part.
pub fn volumes(status: &str) -> Option<i64> {
    status.lines().find_map(|line| {
        let (count, rest) = line.trim().split_once(' ')?;
        let is_total = rest.trim_start().to_lowercase().starts_with("volume");
        count.parse().ok().filter(|count| is_total && *count > 0)
    })
}

fn name(title: &str) -> String {
    compact(NOVEL_MARKS.iter().fold(title.trim(), |title, mark| title.trim_end_matches(mark).trim_end()))
}

/// The series with exactly one of the names of a title. `kind` is `manga` or `light-novel`.
pub fn find(found: &Value, kind: &str, title: &str) -> Option<u64> {
    let wanted = name(title);
    let is_kind = |series: &Value| {
        let kind_of = series["type"].as_str().unwrap_or_default();
        if kind == "light-novel" { kind_of == "Novel" } else { !OTHER_TYPES.contains(&kind_of) }
    };
    let mut hits = items(&found["results"]).filter(|hit| is_kind(&hit["record"]));
    let is_same = |text: Option<&str>| text.is_some_and(|text| name(text) == wanted);
    hits.find(|hit| is_same(text(hit, "hit_title")) || is_same(text(&hit["record"], "title")))?["record"]["series_id"].as_u64()
}

impl Sources {
    pub async fn find_series(&self, kind: &str, title: &str) -> Result<Option<u64>> {
        let url = format!("{}/series/search", self.config.manga_updates);
        Ok(find(&self.post(&url, &json!({ "search": title, "perpage": 10 })).await?, kind, title))
    }

    /// The number of volumes. `None` means that MangaUpdates does not know it.
    pub async fn series_volumes(&self, id: u64) -> Result<Option<i64>> {
        let series = self.get(&format!("{}/series/{id}", self.config.manga_updates), &[]).await?;
        Ok(series.as_ref().and_then(|series| volumes(text(series, "status")?)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_number_of_volumes() {
        assert_eq!(volumes("17 Volumes (Ongoing)  \n94 Chapters (Ongoing)"), Some(17));
        assert_eq!(volumes("1 Volume (Complete)"), Some(1));
        assert_eq!(volumes("677 WN Chapters (Complete)  \n33 Volumes (Complete) \n\nPart 1: 3 Volumes"), Some(33));
        assert_eq!(volumes("10 Web Volumes (Ongoing)  \n16 Volumes (Ongoing)"), Some(16));
        assert_eq!(volumes("Part 1: 3 Volumes (Complete)"), None);
        assert_eq!(volumes(""), None);
    }

    #[test]
    fn finds_only_the_same_work() {
        let hit = |id: u64, kind: &str, title: &str| json!({ "hit_title": title, "record": { "series_id": id, "type": kind, "title": "x" } });
        let found = json!({ "results": [
            hit(1, "Manga", "猫の本　別譚"), hit(2, "Doujinshi", "猫の本"), hit(3, "Novel", "猫の本 （小説）"), hit(4, "Manga", "猫の本"),
        ] });
        assert_eq!((find(&found, "manga", "猫の本"), find(&found, "light-novel", "猫の本")), (Some(4), Some(3)));
        assert_eq!(find(&found, "manga", "猫"), None);
    }
}
