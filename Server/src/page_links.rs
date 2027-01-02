//! The pages of the app for the addresses of the sources. The browser extension (`Extension/`) sends an address
//! when the owner opens a title page of a source, and the desktop app then shows the page of the app.
use std::path::PathBuf;
use std::sync::Arc;

use reqwest::Url;

/// The origin of the browser extension. Its ID comes from the `key` in `Extension/manifest.json`.
pub const EXTENSION: &str = "chrome-extension://bdodjldlnhddaokohnmgknkkpdoediac";
/// The end of an address that must open the site. The extension knows it.
const STAY: &str = "nihongotracker";

/// What the desktop app gives for the links of the browser.
#[derive(Clone)]
pub struct BrowserLinks {
    /// Shows a page of the app in the main window, such as `/vn/v11`.
    pub show: Arc<dyn Fn(&str) + Send + Sync>,
    /// The folder of the extension, which the owner loads into the browser.
    pub extension: PathBuf,
}

/// What an address of a source names.
#[derive(Debug, PartialEq, Eq)]
pub enum Named {
    /// The address alone gives the page.
    Page(String),
    /// A title whose type the address gives. Not every one is a title of the app.
    Title(&'static str, String),
    /// An anime or an anime movie of AniList.
    Anime(u32),
    /// A manga or a light novel of AniList.
    Manga(u32),
    /// The name of a game in the address of IGDB.
    Game(String),
    /// The number of a deck of Jiten, which can be of each type.
    Deck(u64),
}

/// Reads only the main page of a title, a person, or a studio. The other pages have things that the app does not show.
/// YouTube is not here, because the owner watches the videos there.
pub fn read(address: &str) -> Option<Named> {
    let url = Url::parse(address).ok().filter(|url| matches!(url.scheme(), "http" | "https"))?;
    let host = url.host_str()?;
    let host = host.strip_prefix("www.").unwrap_or(host);
    let parts: Vec<&str> = url.path().split('/').filter(|part| !part.is_empty()).collect();
    let is_code = |text: &str| !text.is_empty() && text.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-');
    let book = |id: &str| is_code(id).then(|| Named::Title("book", format!("gbooks-{id}")));
    match (host, parts.as_slice()) {
        ("vndb.org", [id]) => {
            let (kind, number) = id.split_at_checked(1)?;
            number.parse::<u32>().ok()?;
            match kind {
                "v" => Some(Named::Page(format!("/vn/{id}"))),
                "s" | "p" => Some(Named::Page(format!("/makers/{id}"))),
                _ => None,
            }
        }
        // The name of the title is the last part, and the address also works without it.
        ("anilist.co", [kind, id] | [kind, id, _]) => {
            let id = id.parse::<u32>().ok()?;
            match *kind {
                "anime" => Some(Named::Anime(id)),
                "manga" => Some(Named::Manga(id)),
                "staff" => Some(Named::Page(format!("/makers/as{id}"))),
                "studio" => Some(Named::Page(format!("/makers/ast{id}"))),
                _ => None,
            }
        }
        ("igdb.com", ["games", name]) => is_code(name).then(|| Named::Game((*name).into())),
        ("jiten.moe", ["decks", "media", id, "detail"]) => id.parse().ok().map(Named::Deck),
        ("tvmaze.com", ["shows", id] | ["shows", id, _]) => {
            Some(Named::Title("tv show", format!("tvmaze-{}", id.parse::<u64>().ok()?)))
        }
        ("openlibrary.org", ["works", id] | ["works", id, _]) => {
            let id = format!("olib-{id}");
            crate::sources::open_library::work_id(&id).is_some().then_some(Named::Title("book", id))
        }
        (host, ["books"]) if host.starts_with("books.google.") => {
            book(&url.query_pairs().find(|(name, _)| name == "id")?.1)
        }
        (host, ["books", "edition", _, id]) if host.starts_with("google.") => book(id),
        _ => None,
    }
}

/// Marks a link of the app to a page that the extension would send back to the app.
pub fn to_site(address: &str) -> Option<String> {
    read(address)?;
    let mut url = Url::parse(address).ok()?;
    url.set_fragment(Some(STAY));
    Some(url.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use sha2::{Digest, Sha256};

    #[test]
    fn reads_the_main_pages_of_the_sources() {
        let page = |path: &str| Some(Named::Page(path.into()));
        for (address, named) in [
            ("https://vndb.org/v11", page("/vn/v11")),
            ("https://vndb.org/v11#main", page("/vn/v11")),
            ("https://vndb.org/s5", page("/makers/s5")),
            ("https://vndb.org/p24", page("/makers/p24")),
            ("https://anilist.co/anime/1", Some(Named::Anime(1))),
            ("https://anilist.co/anime/1/Cowboy-Bebop/", Some(Named::Anime(1))),
            ("https://anilist.co/manga/30002/Berserk", Some(Named::Manga(30002))),
            ("https://anilist.co/staff/95269/Name", page("/makers/as95269")),
            ("https://anilist.co/studio/11/Madhouse", page("/makers/ast11")),
            ("https://www.igdb.com/games/persona-4", Some(Named::Game("persona-4".into()))),
            ("https://jiten.moe/decks/media/5/detail", Some(Named::Deck(5))),
            ("https://www.tvmaze.com/shows/2/neko", Some(Named::Title("tv show", "tvmaze-2".into()))),
            ("https://openlibrary.org/works/OL27258W/Neko", Some(Named::Title("book", "olib-OL27258W".into()))),
            ("https://books.google.com.br/books?hl=pt&id=a_b-1", Some(Named::Title("book", "gbooks-a_b-1".into()))),
            ("https://www.google.com/books/edition/_/abc?hl=en", Some(Named::Title("book", "gbooks-abc".into()))),
        ] {
            assert_eq!(read(address), named, "{address}");
        }
    }

    #[test]
    fn leaves_the_other_pages_on_their_site() {
        for address in [
            "https://vndb.org/", "https://vndb.org/v", "https://vndb.org/v11/chars", "https://vndb.org/c5", "https://vndb.org/r5",
            "https://vndb.org/u5/ulist", "https://anilist.co/anime/1/Cowboy-Bebop/characters", "https://anilist.co/search/anime",
            "https://anilist.co/character/1/Name", "https://www.igdb.com/games/persona-4/reviews", "https://jiten.moe/decks/media",
            "https://www.youtube.com/channel/UC1", "https://www.youtube.com/watch?v=1", "https://books.google.com/books",
            "https://openlibrary.org/works/abc", "https://example.com/v11", "https://vndb.org.example.com/v11", "ftp://vndb.org/v11", "v11",
        ] {
            assert_eq!(read(address), None, "{address}");
        }
    }

    #[test]
    fn marks_only_the_links_that_would_come_back() {
        assert_eq!(to_site("https://vndb.org/v11").as_deref(), Some("https://vndb.org/v11#nihongotracker"));
        assert_eq!(to_site("https://vndb.org/v11/chars"), None);
    }

    #[test]
    fn knows_the_extension() {
        use base64::Engine;
        let manifest: serde_json::Value = serde_json::from_str(include_str!("../../Extension/manifest.json")).unwrap();
        let key = base64::engine::general_purpose::STANDARD.decode(manifest["key"].as_str().unwrap()).unwrap();
        let letter = |half: u8| char::from(b'a' + half);
        let id: String = Sha256::digest(key)[..16].iter().flat_map(|byte| [letter(byte >> 4), letter(byte & 15)]).collect();
        assert_eq!(EXTENSION, format!("chrome-extension://{id}"));
        assert!(include_str!("../../Extension/background.js").contains(&format!("'#{STAY}'")));
    }
}
