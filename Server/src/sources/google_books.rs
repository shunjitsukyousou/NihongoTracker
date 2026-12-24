//! Books from Google Books, in the language of the search. Without a key, Google refuses
//! most requests, so the search asks Open Library first then.
use std::time::Duration;

use serde_json::{json, Value};

use super::{description, items, text, title, Sources};
use crate::error::Result;
use crate::languages;

const ID_PREFIX: &str = "gbooks-";
const RETRY_DELAY: Duration = Duration::from_millis(400);

pub fn convert(volume: &Value) -> Option<Value> {
    let info = &volume["volumeInfo"];
    let name = text(info, "title")?;
    let name = text(info, "subtitle").map_or_else(|| name.to_string(), |subtitle| format!("{name}: {subtitle}"));
    let is_japanese = info["language"] == "ja";
    let sizes = ["extraLarge", "large", "medium", "thumbnail", "small", "smallThumbnail"];
    let image = sizes.iter().find_map(|size| text(&info["imageLinks"], size)).map(|url| {
        let url = url.replacen("&edge=curl", "", 1);
        url.strip_prefix("http://").map(|rest| format!("https://{rest}")).unwrap_or(url)
    });
    let authors: Vec<&Value> = items(&info["authors"]).collect();
    Some(title(json!({
        "contentId": format!("{ID_PREFIX}{}", volume["id"].as_str()?),
        "title": {
            "contentTitleNative": name,
            "contentTitleEnglish": (!is_japanese).then_some(&name),
        },
        "contentImage": image,
        "coverImage": image,
        "type": "book",
        "isAdult": false,
        "description": description(text(info, "description"), if is_japanese { "jpn" } else { "eng" }),
        "pageCount": info["pageCount"].as_u64(),
        "authors": (!authors.is_empty()).then_some(authors),
        "publishedDate": text(info, "publishedDate"),
        "originalLanguage": text(info, "language").and_then(languages::parse),
    })))
}

impl Sources {
    fn with_key<'a>(&'a self, mut query: Vec<(&'a str, &'a str)>) -> Vec<(&'a str, &'a str)> {
        query.extend(self.config.google_books_key.as_deref().map(|key| ("key", key)));
        query
    }

    pub fn has_google_books_key(&self) -> bool {
        self.config.google_books_key.is_some()
    }

    pub async fn search_google_books(&self, query: &str, language: &str) -> Result<Vec<Value>> {
        let query = self.with_key(vec![
            ("q", query), ("langRestrict", language), ("maxResults", "20"), ("printType", "books"), ("orderBy", "relevance"),
        ]);
        let mut found = self.get(&self.config.google_books, &query).await;
        if found.is_err() {
            // Google Books refuses fast requests for a moment.
            tokio::time::sleep(RETRY_DELAY).await;
            found = self.get(&self.config.google_books, &query).await;
        }
        Ok(items(&found?.unwrap_or_default()["items"]).filter_map(convert).collect())
    }

    pub async fn google_book(&self, content_id: &str) -> Result<Option<Value>> {
        let valid = |id: &&str| !id.is_empty() && id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-');
        let Some(id) = content_id.strip_prefix(ID_PREFIX).filter(valid) else { return Ok(None) };
        let url = format!("{}/{id}", self.config.google_books);
        Ok(self.get(&url, &self.with_key(Vec::new())).await?.as_ref().and_then(convert))
    }
}
