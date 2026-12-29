//! The titles of free reading, such as an article or a web novel. No source has them, so the name or the
//! link of a log makes one. Each is an own title (`own_titles.rs`), so it has a page and a place in the
//! immersion list. The ID comes from the name or the link, so all computers make the same one.
use std::collections::BTreeMap;

use reqwest::Url;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::covers;
use crate::error::Result;
use crate::languages;
use crate::log::{date_text, new_id, Log};
use crate::log_view::typed_name;
use crate::media;
use crate::own_titles::{ID_PREFIX, MAX_NAME};
use crate::status;
use crate::store::{Change, Kind, Store};

pub const READING: &str = "reading";

/// Reads a text that is only the link of a page. The parts that do not name the page go away, so the same
/// page gives the same link.
pub fn read_link(text: &str) -> Option<Url> {
    let text = text.trim();
    let start = text.get(..8)?.to_ascii_lowercase();
    if !(start.starts_with("http://") || start == "https://") || text.contains(char::is_whitespace) {
        return None;
    }
    let mut url = Url::parse(text).ok().filter(|url| url.host_str().is_some())?;
    url.set_fragment(None);
    if url.query().is_some() {
        let is_tracking = |part: &&str| part.is_empty() || part.starts_with("utm_") || part.starts_with("fbclid=");
        let kept: Vec<&str> = url.query().unwrap_or_default().split('&').filter(|part| !is_tracking(part)).collect();
        let query = kept.join("&");
        url.set_query(Some(query.as_str()).filter(|query| !query.is_empty()));
    }
    Some(url)
}

/// A name in one line, with a length that a title can have.
fn clean(name: &str) -> String {
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    name.chars().take(MAX_NAME).collect()
}

/// What the owner typed for a log of free reading.
#[derive(Clone, Debug, PartialEq)]
pub struct Typed {
    name: String,
    link: Option<String>,
}

impl Typed {
    /// `None` means that the log has neither a name nor a link. A link in place of the name also counts.
    pub fn new(name: &str, link: Option<&str>) -> Option<Self> {
        let link = read_link(name).or_else(|| read_link(link?)).map(String::from);
        let name = Some(clean(name)).filter(|name| !name.is_empty()).or_else(|| link.as_deref().map(clean))?;
        Some(Self { name, link })
    }

    pub fn link(&self) -> Option<&str> {
        self.link.as_deref()
    }

    fn id(&self) -> String {
        let hash = format!("{:x}", Sha256::digest(format!("{READING}:{}", self.link.as_deref().unwrap_or(&self.name))));
        format!("{ID_PREFIX}{}", &hash[..24])
    }

    /// The title that the owner already has for this name or link.
    pub fn find<'a>(&self, store: &'a Store) -> Option<&'a Value> {
        let all = || store.documents(Kind::OwnTitle).filter(|title| title["type"] == READING);
        let has_link = |title: &&Value| self.link.is_some() && title["link"].as_str() == self.link.as_deref();
        // Two pages can have the same name, such as the one of their site.
        let has_name = |title: &&Value| {
            media::name(Some(title)) == Some(&self.name) && (self.link.is_none() || title["link"].is_null())
        };
        let renamed = || store.document(Kind::OwnTitle, &self.id()).filter(|title| title["type"] == READING);
        all().find(has_link).or_else(|| all().find(has_name)).or_else(renamed)
    }

    pub fn title(&self, language: &str) -> Value {
        let mut title = json!({
            "_id": new_id(), "contentId": self.id(), "type": READING, "isAdult": false,
            "createdAt": date_text(&chrono::Utc::now()), "title": { "contentTitleNative": self.name },
            "originalLanguage": language,
        });
        if let Some(link) = &self.link {
            title["link"] = json!(link);
            title["authors"] = json!(site(link).into_iter().collect::<Vec<_>>());
        }
        title
    }
}

/// The domain of a link, which is the author until the owner types one.
pub fn site(link: &str) -> Option<String> {
    let url = Url::parse(link).ok()?;
    let host = url.host_str()?;
    Some(host.strip_prefix("www.").unwrap_or(host).to_string())
}

/// Writes the author that the owner typed. An empty text removes it.
pub fn set_author(title: &mut Value, author: &str) {
    title["authors"] = json!(Some(clean(author)).filter(|author| !author.is_empty()).into_iter().collect::<Vec<_>>());
}

/// Finds the title of a link that the owner logged before.
pub fn of_link<'a>(store: &'a Store, link: &str) -> Option<&'a Value> {
    store.documents(Kind::OwnTitle).find(|title| title["type"] == READING && title["link"] == link)
}

/// Gives a log its title. The name stays on the log, so an export has it.
pub fn attach(log: &mut Log, id: &str) {
    let name = typed_name(log).to_string();
    if log.description.trim() == name {
        log.description.clear();
    }
    log.media_title = Some(name).filter(|name| !name.is_empty());
    log.media_id = Some(id.into());
}

/// Gives a title to each log of free reading that has only a name. Such logs come from older versions,
/// imports, backups, and edits of the type.
pub fn add_missing(store: &mut Store) -> Result<()> {
    let mut groups: BTreeMap<String, (Value, Vec<Log>)> = BTreeMap::new();
    let untitled = |log: &&Log| log.kind == READING && log.media_id.as_deref().unwrap_or_default().is_empty();
    let mut logs: Vec<&Log> = store.logs().filter(untitled).collect();
    // The newest log gives the language of a new title.
    logs.sort_by(|a, b| b.date.cmp(&a.date).then_with(|| b.id.cmp(&a.id)));
    for log in logs {
        let Some(typed) = Typed::new(typed_name(log), None) else { continue };
        let title = typed.find(store).cloned().unwrap_or_else(|| typed.title(languages::of_log(log)));
        let id = title["contentId"].as_str().unwrap_or_default().to_string();
        let mut log = log.clone();
        attach(&mut log, &id);
        log.set_pass(status::pass_on(status::track(store, READING, &id, languages::of_log(&log)).as_ref(), log.date));
        groups.entry(id).or_insert_with(|| (title, Vec::new())).1.push(log);
    }
    let mut changes = Vec::new();
    for (id, (title, logs)) in groups {
        changes.extend(status::after_new_logs(store, &logs, Some(&title)));
        if store.document(Kind::OwnTitle, &id).is_none() {
            changes.push(Change::Put(Kind::OwnTitle, id, title));
        }
        changes.extend(logs.into_iter().map(|log| Change::PutLog(Box::new(log))));
    }
    if changes.is_empty() { Ok(()) } else { store.apply(changes) }
}

/// The titles that still have their link as the name, because nobody read the page yet.
pub fn unread(store: &Store) -> Vec<(String, String)> {
    let titles = store.documents(Kind::OwnTitle).filter(|title| title["type"] == READING);
    let unread = titles.filter_map(|title| {
        let link = title["link"].as_str()?;
        let is_unread = read_link(media::name(Some(title))?).is_some_and(|name| name.as_str() == link);
        is_unread.then(|| Some((title["contentId"].as_str()?.to_string(), link.to_string())))?
    });
    unread.collect()
}

/// Puts the name of the page on a title that still has its link as the name, and the picture of the page on
/// a title without a cover.
pub fn after_reading(store: &Store, title: &Value, name: &str, picture: Option<&str>) -> Vec<Change> {
    let id = title["contentId"].as_str().unwrap_or_default();
    let mut changes = Vec::new();
    let has_name = media::name(Some(title)).is_some_and(|name| read_link(name).is_none());
    if !has_name && !clean(name).is_empty() {
        let mut title = title.clone();
        title["title"] = json!({ "contentTitleNative": clean(name) });
        changes.push(Change::Put(Kind::OwnTitle, id.into(), title));
    }
    if let Some(picture) = picture.filter(|_| covers::of(store, READING, id).is_none()) {
        changes.push(covers::record(READING, id, picture, false));
    }
    changes
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_only_links() {
        let read = |text| read_link(text).map(String::from);
        assert_eq!(read(" https://example.com/a?id=1&utm_source=x#top "), Some("https://example.com/a?id=1".into()));
        assert_eq!(read("HTTP://example.com?utm_source=x"), Some("http://example.com/".into()));
        for text in ["example.com", "ftp://example.com", "https://example.com の記事", "記事", "https://", ""] {
            assert_eq!(read(text), None, "{text}");
        }
    }

    #[test]
    fn a_link_wins_over_a_name() {
        let link = "https://example.com/a";
        let typed = Typed::new("記事", Some(link)).unwrap();
        assert_eq!((typed.name.as_str(), typed.link()), ("記事", Some(link)));
        let only_link = Typed::new(link, None).unwrap();
        assert_eq!(only_link.id(), typed.id());
        assert_ne!(Typed::new("記事", None).unwrap().id(), typed.id());
        assert_eq!(Typed::new("  ", None), None);
        assert_eq!(Typed::new(&"あ".repeat(400), None).unwrap().name.chars().count(), MAX_NAME);
    }
}
