//! The search of Browse for visual novels. VNDB checks each filter except the difficulty of Jiten, which
//! it does not know.
use futures_util::future::try_join_all;
use serde_json::{json, Value};

use super::vndb::{any, any_id, browsed_in, convert, has_voiced, is_adult_release, FULLY_VOICED, PAGE_SIZE};
use super::{items, text, year, Failure, Sources};
use crate::media::card;

const FIELDS: &str = "olang,released,titles.lang,titles.title,titles.latin,image.url,image.sexual,votecount,rating,length,length_minutes";
const OPTIONS: usize = 20;
/// An excluded tag also leaves out the VNs in which it is a spoiler.
const ANY_SPOILER: i64 = 2;

/// A kind of value that the owner searches by its name.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    Tag,
    Developer,
    Writer,
    Trait,
}

impl Kind {
    pub const ALL: [Kind; 4] = [Kind::Tag, Kind::Developer, Kind::Writer, Kind::Trait];

    /// The name in a request of the page.
    pub fn name(self) -> &'static str {
        match self {
            Self::Tag => "tags",
            Self::Developer => "developers",
            Self::Writer => "writers",
            Self::Trait => "traits",
        }
    }

    fn letter(self) -> char {
        match self {
            Self::Tag => 'g',
            Self::Developer => 'p',
            Self::Writer => 's',
            Self::Trait => 'i',
        }
    }

    pub fn is_id(self, id: &str) -> bool {
        id.strip_prefix(self.letter()).is_some_and(|id| !id.is_empty() && id.bytes().all(|byte| byte.is_ascii_digit()))
    }

    fn filter(self, id: &str, is_wanted: bool) -> Value {
        let sign = if is_wanted { "=" } else { "!=" };
        let spoiler = if is_wanted { 0 } else { ANY_SPOILER };
        match self {
            Self::Tag => json!(["tag", sign, [id, spoiler, 0]]),
            Self::Developer => json!(["developer", sign, ["id", "=", id]]),
            Self::Writer => json!(["staff", sign, ["and", ["id", "=", id], ["role", "=", "scenario"]]]),
            Self::Trait => json!(["character", sign, ["trait", "=", [id, spoiler]]]),
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Order {
    /// Only for a search with a text.
    Relevance,
    Votes,
    Rating,
    Newest,
}

/// What VNDB must check.
#[derive(Clone, Default, Debug)]
pub struct Wanted {
    /// A VN must match one of these. Empty means no search. Chinese has a text for each kind of characters.
    pub texts: Vec<String>,
    /// Each value must match, or must not match when the flag is false.
    pub values: Vec<(Kind, String, bool)>,
    /// From 1 (very short) to 5 (very long). One of them is enough.
    pub lengths: Vec<i64>,
    /// The best voicing of the releases. One of them is enough.
    pub voiced: Vec<i64>,
    pub from_year: Option<i64>,
    pub to_year: Option<i64>,
    pub is_adult: Option<bool>,
    pub languages: Vec<String>,
}

fn best_voiced(level: i64) -> Value {
    let better = (level + 1..=FULLY_VOICED).map(|better| json!(["release", "!=", ["voiced", "=", better]]));
    json!([json!("and"), has_voiced(level)].into_iter().chain(better).collect::<Vec<Value>>())
}

impl Wanted {
    fn filters(&self, text: Option<&str>, order: Order, ids: Option<&[&str]>) -> Value {
        let languages: Vec<&str> = self.languages.iter().map(String::as_str).collect();
        let mut filters = vec![json!("and")];
        filters.extend(text.map(|text| json!(["search", "=", text])));
        filters.extend(ids.map(any_id));
        filters.push(browsed_in(&languages));
        filters.extend(self.values.iter().map(|(kind, id, is_wanted)| kind.filter(id, *is_wanted)));
        if !self.lengths.is_empty() {
            filters.push(any(self.lengths.iter().map(|length| json!(["length", "=", length])).collect()));
        }
        if !self.voiced.is_empty() {
            filters.push(any(self.voiced.iter().map(|level| best_voiced(*level)).collect()));
        }
        // VNDB puts a date without a month after all dates of its year.
        filters.extend(self.from_year.map(|year| json!(["released", ">=", format!("{year:04}-01-01")])));
        filters.extend(self.to_year.map(|year| json!(["released", "<=", format!("{year:04}")])));
        if order == Order::Newest {
            filters.push(json!(["released", "<=", "today"]));
        }
        filters.extend(self.is_adult.map(is_adult_release));
        json!(filters)
    }
}

/// A VN as the cards of Browse show it. The server adds the difficulty.
fn item(vn: &Value, is_adult: bool) -> Value {
    let mut item = card(&convert(vn, is_adult));
    item["year"] = json!(year(text(vn, "released")));
    item["rating"] = vn["rating"].clone();
    item["genres"] = json!([]);
    item["length"] = vn["length"].clone();
    item["minutes"] = vn["length_minutes"].clone();
    item
}

impl Sources {
    /// One page of VNs, and whether more pages follow. With `ids`, only these VNs count, and they have one page.
    pub async fn find_vns(
        &self,
        wanted: &Wanted,
        order: Order,
        page: usize,
        ids: Option<&[&str]>,
    ) -> std::result::Result<(Vec<Value>, bool), Failure> {
        let sort = match order {
            Order::Relevance => "searchrank",
            Order::Votes => "votecount",
            Order::Rating => "rating",
            Order::Newest => "released",
        };
        let texts: Vec<Option<&str>> =
            if wanted.texts.is_empty() { vec![None] } else { wanted.texts.iter().map(|text| Some(text.as_str())).collect() };
        let answers = try_join_all(texts.into_iter().map(async |text| {
            let body = json!({
                "filters": wanted.filters(text, order, ids), "fields": FIELDS, "results": PAGE_SIZE, "page": page,
                "sort": sort, "reverse": order != Order::Relevance,
            });
            self.vndb_query("vn", &body).await
        }))
        .await?;
        let mut vns: Vec<&Value> = Vec::new();
        for vn in answers.iter().flat_map(|answer| items(&answer["results"])) {
            if !vns.iter().any(|known| known["id"] == vn["id"]) {
                vns.push(vn);
            }
        }
        let found: Vec<&str> = vns.iter().filter_map(|vn| vn["id"].as_str()).collect();
        let adult = match wanted.is_adult {
            None if !found.is_empty() => self.adult_vns(&found).await?,
            _ => Default::default(),
        };
        let is_adult = |vn: &Value| wanted.is_adult.unwrap_or_else(|| vn["id"].as_str().is_some_and(|id| adult.contains(id)));
        Ok((vns.iter().map(|vn| item(vn, is_adult(vn))).collect(), answers.iter().any(|answer| answer["more"] == true)))
    }

    /// The values of a kind that match a text, the best match first. Without `with_adult`, adult ones stay out.
    pub async fn vn_options(&self, kind: Kind, query: &str, with_adult: bool) -> std::result::Result<Vec<Value>, Failure> {
        let search = json!(["search", "=", query]);
        let (path, filters, fields) = match kind {
            Kind::Tag => ("tag", search, "name,category,searchable"),
            Kind::Developer => ("producer", search, "name,original"),
            Kind::Writer => ("staff", json!(["and", search, ["role", "=", "scenario"]]), "name,original"),
            Kind::Trait => ("trait", search, "name,group_name,searchable,sexual"),
        };
        let body = json!({ "filters": filters, "fields": fields, "sort": "searchrank", "results": OPTIONS });
        let found = self.vndb_query(path, &body).await?;
        let fits = |value: &&Value| {
            let is_adult = value["category"] == "ero" || value["sexual"] == true;
            value["searchable"] != false && (with_adult || !is_adult)
        };
        Ok(options(items(&found["results"]).filter(fits)))
    }

    /// The names of developers or writers, in the order of the IDs.
    pub async fn vn_maker_options(&self, kind: Kind, ids: &[&str]) -> std::result::Result<Vec<Value>, Failure> {
        if ids.is_empty() {
            return Ok(Vec::new());
        }
        let (path, filters) = match kind {
            Kind::Writer => ("staff", json!(["and", any_id(ids), ["ismain", "=", 1]])),
            _ => ("producer", any_id(ids)),
        };
        let body = json!({ "filters": filters, "fields": "name,original", "results": ids.len() });
        let found = self.vndb_query(path, &body).await?;
        let mut options = options(items(&found["results"]));
        options.sort_by_key(|option| ids.iter().position(|id| option["id"] == *id));
        Ok(options)
    }
}

/// A person has one result for each name, and the first one is the best match.
fn options<'a>(found: impl Iterator<Item = &'a Value>) -> Vec<Value> {
    let mut options: Vec<Value> = Vec::new();
    for value in found {
        if !options.iter().any(|known| known["id"] == value["id"]) {
            let name = text(value, "original").or_else(|| text(value, "name"));
            options.push(json!({ "id": value["id"], "name": name, "group": value["group_name"] }));
        }
    }
    options
}
