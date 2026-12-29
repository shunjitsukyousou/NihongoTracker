//! Books from Open Library. It needs no key, and it asks for few requests, so one request looks for
//! all languages of a search. An answer is a work with the edition that fits the language best.
use serde_json::{json, Value};

use super::{items, text, title, Sources};
use crate::error::Result;

const ID_PREFIX: &str = "olib-";
const FIELDS: &str = "key,title,subtitle,author_name,cover_i,number_of_pages_median,first_publish_year,\
                      editions,editions.key,editions.title,editions.subtitle,editions.cover_i";

/// Open Library has the MARC code of a language, which is not always the ISO 639-3 code.
fn marc(code: &str) -> Option<&'static str> {
    Some(match code {
        "ja" => "jpn",
        "zh" | "yue" => "chi",
        "ko" => "kor",
        "en" => "eng",
        "es" => "spa",
        "pt" => "por",
        "fr" => "fre",
        "de" => "ger",
        "it" => "ita",
        "ru" => "rus",
        "uk" => "ukr",
        "pl" => "pol",
        "nl" => "dut",
        "sv" => "swe",
        "tr" => "tur",
        "ar" => "ara",
        "fa" => "per",
        "he" => "heb",
        "hi" => "hin",
        "th" => "tha",
        "vi" => "vie",
        "id" => "ind",
        "ms" => "may",
        "tl" => "tgl",
        "el" => "gre",
        _ => return None,
    })
}

/// The words of a search with the languages that a book must have. `None` means that no word is left.
/// Signs and large letters can be operators there, such as `C++` and `AND`.
fn query(words: &str, languages: &[String]) -> Option<String> {
    let plain: String = words.chars().map(|c| if c.is_alphanumeric() || c == '\'' { c } else { ' ' }).collect();
    let words = plain.to_lowercase().split_whitespace().collect::<Vec<_>>().join(" ");
    (!words.is_empty()).then(|| in_languages(words, languages))
}

/// The books of an author. Between quotation marks, no sign is an operator.
fn author_query(name: &str, languages: &[String]) -> String {
    in_languages(format!("author:\"{}\"", name.replace(['"', '\\'], " ").trim()), languages)
}

fn in_languages(words: String, languages: &[String]) -> String {
    // A language without a code here must not hide its books.
    let codes: Option<Vec<&str>> = languages.iter().map(|code| marc(code)).collect();
    let mut wanted: Vec<String> = codes.unwrap_or_default().iter().map(|code| format!("language:{code}")).collect();
    wanted.dedup();
    match wanted.as_slice() {
        [] => words,
        [one] => format!("{words} {one}"),
        many => format!("{words} ({})", many.join(" OR ")),
    }
}

fn first_language(languages: &[String]) -> Option<&str> {
    languages.first().map(String::as_str).filter(|code| code.len() == 2)
}

fn is_japanese(text: &str) -> bool {
    text.chars().any(|c| matches!(c, '\u{3040}'..='\u{30ff}' | '\u{3400}'..='\u{9fff}'))
}

pub fn convert(work: &Value) -> Option<Value> {
    let edition = &work["editions"]["docs"][0];
    let id = text(work, "key")?.strip_prefix("/works/")?;
    let book = if text(edition, "title").is_some() { edition } else { work };
    let name = text(book, "title")?;
    let name = text(book, "subtitle").map_or_else(|| name.to_string(), |subtitle| format!("{name}: {subtitle}"));
    let cover = [edition, work].iter().find_map(|book| book["cover_i"].as_u64().filter(|id| *id > 0));
    let image = cover.map(|id| format!("https://covers.openlibrary.org/b/id/{id}-L.jpg"));
    let authors: Vec<&Value> = items(&work["author_name"]).collect();
    Some(title(json!({
        "contentId": format!("{ID_PREFIX}{id}"),
        "title": {
            "contentTitleNative": name,
            "contentTitleEnglish": (!is_japanese(&name)).then_some(&name),
        },
        "contentImage": image,
        "coverImage": image,
        "type": "book",
        "isAdult": false,
        "pageCount": work["number_of_pages_median"].as_u64().filter(|pages| *pages > 0),
        "authors": (!authors.is_empty()).then_some(authors),
        "publishedDate": work["first_publish_year"].as_i64().map(|year| year.to_string()),
    })))
}

impl Sources {
    async fn open_library(&self, query: &str, language: Option<&str>) -> Result<Vec<Value>> {
        let mut params = vec![("q", query), ("fields", FIELDS), ("limit", "20")];
        // This selects the edition of each work.
        params.extend(language.map(|code| ("lang", code)));
        let found = self.get(&self.config.open_library, &params).await?.unwrap_or_default();
        Ok(items(&found["docs"]).filter_map(convert).collect())
    }

    pub async fn search_open_library(&self, words: &str, languages: &[String]) -> Result<Vec<Value>> {
        let Some(query) = query(words, languages) else { return Ok(Vec::new()) };
        self.open_library(&query, first_language(languages)).await
    }

    pub async fn open_library_author(&self, name: &str, languages: &[String]) -> Result<Vec<Value>> {
        self.open_library(&author_query(name, languages), first_language(languages)).await
    }

    /// Reads one work. The search has all fields of the app, and the page of a work has no authors.
    pub async fn open_library_book(&self, content_id: &str) -> Result<Option<Value>> {
        let Some(id) = work_id(content_id) else { return Ok(None) };
        Ok(self.open_library(&format!("key:\"/works/{id}\""), None).await?.into_iter().next())
    }
}

/// The ID of a work, such as `OL27258W`. `None` means that the title is not from Open Library.
pub fn work_id(content_id: &str) -> Option<&str> {
    let id = content_id.strip_prefix(ID_PREFIX)?;
    let number = id.strip_prefix("OL")?.strip_suffix('W')?;
    (!number.is_empty() && number.bytes().all(|c| c.is_ascii_digit())).then_some(id)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn asked(words: &str, languages: &[&str]) -> Option<String> {
        query(words, &languages.iter().map(|code| code.to_string()).collect::<Vec<_>>())
    }

    #[test]
    fn asks_for_words_and_languages() {
        assert_eq!(asked("Spivak  Calculus", &["en"]).as_deref(), Some("spivak calculus language:eng"));
        assert_eq!(asked("猫", &["ja", "zh"]).as_deref(), Some("猫 (language:jpn OR language:chi)"));
        assert_eq!(asked("猫", &["zh", "yue"]).as_deref(), Some("猫 language:chi"));
        assert_eq!(asked("cats", &["en", "eo"]).as_deref(), Some("cats"), "an unknown language has no filter");
        assert_eq!(asked("C++: \"AND\" (key:x)", &[]).as_deref(), Some("c and key x"), "no operator stays");
        assert_eq!(asked("??", &["en"]), None);
        assert_eq!(author_query("J. R. R. \"T\" Tolkien", &["en".into()]), "author:\"J. R. R.  T  Tolkien\" language:eng");
    }

    #[test]
    fn prefers_the_edition_of_the_language() {
        let work = json!({
            "key": "/works/OL1W", "title": "Kokoro", "author_name": ["Natsume Sōseki"], "cover_i": 1,
            "number_of_pages_median": 248, "first_publish_year": 1914,
            "editions": { "docs": [{ "key": "/books/OL2M", "title": "こころ", "cover_i": 7 }] },
        });
        let found = convert(&work).unwrap();
        assert_eq!(found["contentId"], "olib-OL1W");
        assert_eq!(found["title"], json!({ "contentTitleNative": "こころ" }));
        assert_eq!(found["coverImage"], "https://covers.openlibrary.org/b/id/7-L.jpg");
        assert_eq!((&found["pageCount"], &found["publishedDate"]), (&json!(248), &json!("1914")));

        let plain = json!({ "key": "/works/OL3W", "title": "Calculus", "subtitle": "One", "cover_i": -1, "editions": { "docs": [] } });
        let found = convert(&plain).unwrap();
        assert_eq!(found["title"]["contentTitleEnglish"], "Calculus: One");
        assert!(found["coverImage"].is_null() && found["pageCount"].is_null() && found["authors"].is_null());
        assert_eq!(convert(&json!({ "title": "No key" })), None);
    }

    #[test]
    fn reads_only_ids_of_works() {
        assert_eq!(work_id("olib-OL12W"), Some("OL12W"));
        for id in ["olib-OL12M", "olib-OLW", "olib-OL1\" OR xW", "gbooks-OL12W"] {
            assert_eq!(work_id(id), None, "{id}");
        }
    }
}
