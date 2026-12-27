//! Reads the name and the picture that a web page gives for its links (Open Graph), for a log of free
//! reading. The owner can type any address, so the client refuses the addresses of the home network.
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;

use encoding_rs::{Encoding, UTF_8};
use reqwest::dns::{Addrs, Name, Resolve, Resolving};
use reqwest::{header, redirect, Client, Response, Url};

use crate::expiring::Expiring;
use crate::uploads;

const TIMEOUT: Duration = Duration::from_secs(8);
const KEEP: Duration = Duration::from_secs(10 * 60);
const MAX_REDIRECTS: usize = 5;
/// The names are at the start of a page, so the rest of a longer one does not matter.
const MAX_PAGE: usize = 2 * 1024 * 1024;
/// Some sites refuse a client that does not look like a browser.
const AGENT: &str = "Mozilla/5.0 (compatible; NihongoTracker)";

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Page {
    pub name: String,
    pub picture: Option<String>,
}

fn is_public_v4(ip: Ipv4Addr) -> bool {
    let [a, b, ..] = ip.octets();
    let is_shared = a == 100 && (64..128).contains(&b);
    !(ip.is_private() || ip.is_loopback() || ip.is_link_local() || ip.is_multicast() || a == 0 || a >= 240 || is_shared)
}

fn is_public(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => is_public_v4(ip),
        IpAddr::V6(ip) => match ip.to_ipv4_mapped() {
            Some(ip) => is_public_v4(ip),
            None => is_public_v6(ip),
        },
    }
}

/// Only the global addresses, without the ones that hold an IPv4 address (6to4 and Teredo).
fn is_public_v6(ip: Ipv6Addr) -> bool {
    let [a, b, ..] = ip.segments();
    a & 0xe000 == 0x2000 && a != 0x2002 && !(a == 0x2001 && b == 0)
}

/// Gives the client only public addresses, also when a name changes its address between two requests.
struct PublicOnly;

impl Resolve for PublicOnly {
    fn resolve(&self, name: Name) -> Resolving {
        Box::pin(async move {
            let found = tokio::net::lookup_host((name.as_str(), 0)).await?;
            let public: Vec<SocketAddr> = found.filter(|address| is_public(address.ip())).collect();
            if public.is_empty() {
                return Err("the address is not public".into());
            }
            Ok(Box::new(public.into_iter()) as Addrs)
        })
    }
}

pub struct Pages {
    http: Client,
    /// Tests read pages of this computer.
    with_local: bool,
    /// The last answers, so the save of a log does not read the page of its form again.
    read: Expiring<Page>,
}

impl Pages {
    pub fn new(with_local: bool) -> Self {
        // `get` checks each redirect.
        let mut client = Client::builder().redirect(redirect::Policy::none()).timeout(TIMEOUT).user_agent(AGENT);
        if !with_local {
            client = client.dns_resolver(Arc::new(PublicOnly));
        }
        let http = client.build().expect("the settings of the client are valid");
        Self { http, with_local, read: Expiring::new(50) }
    }

    /// The resolver does not see an address that is already a number.
    fn is_allowed(&self, url: &Url) -> bool {
        let host = url.host_str().unwrap_or_default().trim_matches(['[', ']']);
        let is_public = host.parse::<IpAddr>().map_or(true, is_public);
        matches!(url.scheme(), "http" | "https") && (self.with_local || is_public)
    }

    async fn get(&self, mut url: Url) -> Option<Response> {
        for _ in 0..=MAX_REDIRECTS {
            if !self.is_allowed(&url) {
                return None;
            }
            let response = self.http.get(url.clone()).header(header::ACCEPT_LANGUAGE, "ja,zh;q=0.8,en;q=0.5").send().await.ok()?;
            if !response.status().is_redirection() {
                return response.status().is_success().then_some(response);
            }
            url = url.join(response.headers().get(header::LOCATION)?.to_str().ok()?).ok()?;
        }
        None
    }

    /// `None` means that the page did not answer, or that it has no name.
    pub async fn read(&self, link: &Url) -> Option<Page> {
        if let Some(page) = self.read.get(link.as_str()) {
            return Some(page);
        }
        let mut response = self.get(link.clone()).await?;
        let kind = response.headers().get(header::CONTENT_TYPE).and_then(|kind| kind.to_str().ok()).unwrap_or_default();
        let kind = kind.to_ascii_lowercase();
        if !kind.contains("html") {
            return None;
        }
        let address = response.url().clone();
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.ok()? {
            bytes.extend_from_slice(&chunk);
            if bytes.len() > MAX_PAGE {
                break;
            }
        }
        let page = parse(&decode(&bytes, &kind), &address)?;
        self.read.set(link.to_string(), page.clone(), KEEP);
        Some(page)
    }

    /// The bytes of a picture that the app can keep as a cover.
    pub async fn picture(&self, address: &str) -> Option<Vec<u8>> {
        let mut response = self.get(Url::parse(address).ok()?).await?;
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.ok()? {
            bytes.extend_from_slice(&chunk);
            if bytes.len() > uploads::MAX_BYTES {
                return None;
            }
        }
        uploads::photo_extension(&bytes).is_ok().then_some(bytes)
    }
}

/// The encoding after `charset=`. Older Japanese pages use Shift_JIS or EUC-JP.
fn charset(text: &str) -> Option<&'static Encoding> {
    let name = text.split_once("charset=")?.1.trim_start_matches(['"', '\'']);
    let end = name.find(|letter: char| !(letter.is_ascii_alphanumeric() || "-_".contains(letter)));
    Encoding::for_label(&name.as_bytes()[..end.unwrap_or(name.len())])
}

fn decode(bytes: &[u8], kind: &str) -> String {
    let start = String::from_utf8_lossy(&bytes[..bytes.len().min(4096)]).to_ascii_lowercase();
    let encoding = charset(kind).or_else(|| charset(&start)).unwrap_or(UTF_8);
    encoding.decode(bytes).0.into_owned()
}

/// Replaces the entities of HTML that names and addresses use. An unknown one stays.
fn unescape(text: &str) -> String {
    let mut result = String::new();
    let mut rest = text;
    while let Some(start) = rest.find('&') {
        result.push_str(&rest[..start]);
        rest = &rest[start..];
        let entity = rest.find(';').filter(|end| *end <= 10).map(|end| &rest[1..end]);
        let letter = entity.and_then(|entity| match entity {
            "amp" => Some('&'),
            "lt" => Some('<'),
            "gt" => Some('>'),
            "quot" => Some('"'),
            "apos" => Some('\''),
            "nbsp" => Some(' '),
            _ => {
                let number = entity.strip_prefix('#')?;
                let code = match number.strip_prefix(['x', 'X']) {
                    Some(hex) => u32::from_str_radix(hex, 16),
                    None => number.parse(),
                };
                char::from_u32(code.ok()?)
            }
        });
        let length = letter.and(entity).map_or(1, |entity| entity.len() + 2);
        match letter {
            Some(letter) => result.push(letter),
            None => result.push('&'),
        }
        rest = &rest[length..];
    }
    result + rest
}

/// The attributes of a tag, from the text after its name, and the text after the tag.
fn attributes(mut rest: &str) -> (Vec<(String, String)>, &str) {
    let mut found = Vec::new();
    loop {
        rest = rest.trim_start_matches(|letter: char| letter.is_whitespace() || letter == '/');
        if rest.is_empty() {
            return (found, rest);
        }
        if let Some(after) = rest.strip_prefix('>') {
            return (found, after);
        }
        let end = rest.find(|letter: char| letter.is_whitespace() || "=>/".contains(letter)).unwrap_or(rest.len());
        let name = rest[..end].to_ascii_lowercase();
        rest = rest[end..].trim_start();
        let mut value = "";
        if let Some(after) = rest.strip_prefix('=') {
            let after = after.trim_start();
            let quote = after.chars().next().filter(|letter| ['"', '\''].contains(letter));
            (value, rest) = match quote {
                Some(quote) => after[1..].split_once(quote).unwrap_or((&after[1..], "")),
                None => after.split_at(after.find(|letter: char| letter.is_whitespace() || letter == '>').unwrap_or(after.len())),
            };
        }
        found.push((name, unescape(value)));
    }
}

fn parse(html: &str, address: &Url) -> Option<Page> {
    // This keeps the places of the bytes, so a place in one text is valid in the other.
    let lower = html.to_ascii_lowercase();
    let mut meta: Vec<(String, String)> = Vec::new();
    for (start, _) in lower.match_indices("<meta") {
        let (fields, _) = attributes(&html[start + "<meta".len()..]);
        let field = |wanted: &str| fields.iter().find(|(name, _)| name == wanted).map(|(_, value)| value.trim());
        if let (Some(name), Some(content)) = (field("property").or_else(|| field("name")), field("content")) {
            meta.push((name.to_ascii_lowercase(), content.to_string()));
        }
    }
    let first = |names: &[&str]| {
        let of = |wanted: &&str| meta.iter().find(|(name, value)| name == wanted && !value.is_empty());
        names.iter().find_map(of).map(|(_, value)| value.clone())
    };
    let title = || {
        let start = lower.find("<title")?;
        let start = start + lower[start..].find('>')? + 1;
        let end = start + lower[start..].find("</title")?;
        Some(unescape(&html[start..end]))
    };
    let name = first(&["og:title", "twitter:title"]).or_else(title)?;
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    let picture = first(&["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"]);
    let picture = picture.and_then(|picture| address.join(&picture).ok()).filter(|url| matches!(url.scheme(), "http" | "https"));
    (!name.is_empty()).then(|| Page { name, picture: picture.map(String::from) })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(html: &str) -> Option<Page> {
        parse(html, &Url::parse("https://example.com/news/1").unwrap())
    }

    #[test]
    fn prefers_the_names_for_links() {
        let page = read(
            "<html><head><TITLE>Site</TITLE><meta content='猫 &amp; 犬&#39;s &#x72AC; &copy; > 1' property=\"og:title\">\
             <meta property=og:image content=/a.png?x=1&amp;y=2 /></head>",
        );
        let picture = Some("https://example.com/a.png?x=1&y=2".into());
        assert_eq!(page, Some(Page { name: "猫 & 犬's 犬 &copy; > 1".into(), picture }));
    }

    #[test]
    fn falls_back_to_the_title() {
        let html = "<meta charset=utf-8><meta property=\"og:title\" content=\"\"><title lang=ja>\n 記事 \n 一 </title>";
        assert_eq!(read(html), Some(Page { name: "記事 一".into(), picture: None }));
        for html in ["", "<title> </title>", "<title>", "<meta property=", "<meta property='og:title' content='"] {
            assert_eq!(read(html), None, "{html}");
        }
        assert_eq!(read("<title>A</title><meta property=og:image content='data:image/png;base64,AA'>").unwrap().picture, None);
    }

    #[test]
    fn reads_old_japanese_encodings() {
        let html = "<meta http-equiv=\"Content-Type\" content=\"text/html; charset=Shift_JIS\"><title>物語</title>";
        let (bytes, ..) = encoding_rs::SHIFT_JIS.encode(html);
        assert_eq!(read(&decode(&bytes, "text/html")).unwrap().name, "物語");
        let (bytes, ..) = encoding_rs::EUC_JP.encode("<title>物語</title>");
        assert_eq!(read(&decode(&bytes, "text/html; charset=euc-jp")).unwrap().name, "物語");
    }

    #[test]
    fn knows_the_addresses_of_the_home_network() {
        for address in ["8.8.8.8", "100.128.0.1", "2606:4700::1111"] {
            assert!(is_public(address.parse().unwrap()), "{address}");
        }
        let home = [
            "127.0.0.1", "10.0.0.1", "192.168.1.1", "172.16.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::",
            "fe80::1", "fd00::1", "::ffff:192.168.1.1", "2002:7f00:1::", "64:ff9b::7f00:1",
        ];
        for address in home {
            assert!(!is_public(address.parse().unwrap()), "{address}");
        }
    }

    #[tokio::test]
    async fn asks_no_address_of_the_home_network() {
        let pages = Pages::new(false);
        for link in ["http://127.0.0.1:1/", "http://[::1]:1/", "http://2130706433/", "file:///c:/a.html"] {
            assert!(!pages.is_allowed(&Url::parse(link).unwrap()), "{link}");
        }
        let failed = pages.http.get("http://localhost:1/").send().await.unwrap_err();
        assert!(format!("{failed:?}").contains("not public"), "{failed:?}");
    }
}
