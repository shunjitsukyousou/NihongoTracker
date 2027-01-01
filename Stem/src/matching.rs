//! Finds the skills that the sections of a book teach, from their names in English, Portuguese, or
//! Chinese. It only suggests: the user confirms the skills before the app saves them.
//!
//! `maps/math.names.txt` has the usual headings of each skill. A longer name wins over a shorter one
//! in it, so "Limits at infinity" is not "Limits". When two skills have the same name, the chapter and
//! the other sections decide.
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::sync::OnceLock;

use serde_json::Value;
use unicode_normalization::{char::is_combining_mark, UnicodeNormalization};

use crate::error::{Error, Result};
use crate::model::Section;
use crate::resources;
use crate::skills::{self, SkillMap};
use crate::store::Store;
use crate::topics::Tree;
use crate::views::SectionMatch;

const NAMES: [&str; 1] = [include_str!("../maps/math.names.txt")];

/// A suggestion has at most this many skills. A heading with more is a summary of a chapter.
const MAX_SKILLS: usize = 4;
/// The part of the heading that a name must cover, so "Applications of limits in economics" has none.
const MIN_COVER: f64 = 0.35;
/// The parts of the name and of the heading that must be equal when the name is not whole.
const MIN_NAME: f64 = 0.75;
const MIN_TITLE: f64 = 0.6;
/// The weight of a word that says little, such as "method".
const WEAK: f64 = 0.4;

const STOP_WORDS: [&str; 60] = [
    "a", "an", "and", "the", "of", "in", "on", "for", "to", "with", "by", "from", "at", "as", "or", "its", "their", "s", "l", "d",
    "o", "os", "as", "um", "uma", "e", "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas", "ao", "aos", "com", "para",
    "por", "pelo", "pela", "que", "chapter", "section", "part", "unit", "lecture", "lesson", "appendix", "review", "capitulo",
    "secao", "parte", "unidade", "aula", "apendice", "introduction", "introducao",
];
const WEAK_WORDS: [&str; 24] = [
    "function", "equation", "method", "theorem", "rule", "formula", "test", "problem", "property", "number", "application", "some",
    "funcao", "equacao", "metodo", "teorema", "regra", "teste", "problema", "propriedade", "numero", "aplicacao", "using", "more",
];

fn is_han(char: char) -> bool {
    matches!(char, '\u{3400}'..='\u{9fff}' | '\u{f900}'..='\u{faff}')
}

/// Lower case without accents and without differences of width.
fn fold(text: &str) -> String {
    text.nfkd().filter(|char| !is_combining_mark(*char)).collect::<String>().to_lowercase()
}

/// The singular of a word in English or Portuguese. It only has to give the same form for both sides.
fn singular(word: &str) -> String {
    const ENDINGS: [(&str, &str); 12] = [
        ("trices", "trix"), ("trizes", "triz"), ("ices", "ex"), ("oes", "ao"), ("aes", "ao"), ("ais", "al"), ("eis", "el"),
        ("ores", "or"), ("izes", "iz"), ("ies", "y"), ("sses", "ss"), ("ns", "n"),
    ];
    if word.len() <= 3 || ["ss", "us", "is"].iter().any(|end| word.ends_with(end) && !word.ends_with("ais") && !word.ends_with("eis")) {
        return word.into();
    }
    let known = ENDINGS.iter().find_map(|(end, new)| word.strip_suffix(end).map(|stem| format!("{stem}{new}")));
    known.unwrap_or_else(|| word.strip_suffix('s').unwrap_or(word).into())
}

/// The words of a text with the letters of Europe, without the ones that say nothing.
fn words(text: &str) -> BTreeSet<String> {
    let folded = fold(text);
    let words = folded.split(|char: char| !char.is_alphanumeric() || is_han(char));
    let has_letter = |word: &&str| word.chars().any(char::is_alphabetic);
    words.filter(has_letter).filter(|word| !STOP_WORDS.contains(word)).map(singular).collect()
}

fn weight<'a>(words: impl IntoIterator<Item = &'a String>) -> f64 {
    words.into_iter().map(|word| if WEAK_WORDS.contains(&word.as_str()) { WEAK } else { 1.0 }).sum()
}

/// The Chinese part of a text as one string, without the number of the chapter. Empty without any.
fn chinese(text: &str) -> Vec<char> {
    let mut chars: Vec<char> = fold(text).chars().collect();
    if !chars.iter().any(|char| is_han(*char)) {
        return Vec::new();
    }
    if let Some(start) = chars.iter().position(|char| *char == '第') {
        let is_count = |char: &char| char.is_numeric() || char.is_whitespace() || "一二三四五六七八九十百零".contains(*char);
        let count = chars[start + 1..].iter().take_while(|char| is_count(char)).count();
        if count > 0 && chars.get(start + 1 + count).is_some_and(|char| "章节節篇讲部单".contains(*char)) {
            chars.drain(start..start + count + 2);
        }
    }
    let first = chars.iter().position(|char| char.is_alphabetic()).unwrap_or(chars.len());
    chars.drain(..first);
    chars.into_iter().filter(|char| char.is_alphanumeric() && *char != '的').collect()
}

/// A name of a skill or of a field, for the lines of a names file.
struct Line {
    key: &'static str,
    is_field: bool,
    names: Vec<&'static str>,
}

/// The lines of all names files.
fn lines() -> &'static [Line] {
    static LINES: OnceLock<Vec<Line>> = OnceLock::new();
    LINES.get_or_init(|| {
        let read = |file: &'static str| {
            let lines = file.lines().skip_while(|line| !line.starts_with("# ")).filter(|line| !line.trim().is_empty());
            lines.map(|line| {
                let (key, names) = line.split_once('|').unwrap_or((line, ""));
                let names = names.split(['|', ';']).map(str::trim).filter(|name| !name.is_empty()).collect();
                Line { key: key.trim_start_matches("# ").trim(), is_field: line.starts_with("# "), names }
            })
        };
        NAMES.into_iter().flat_map(read).collect()
    })
}

/// The other names of a skill of the app, by its key.
pub fn names_of(skill: &str) -> &'static [&'static str] {
    lines().iter().find(|line| !line.is_field && line.key == skill).map_or(&[], |line| &line.names)
}

/// Names with what they stand for: the IDs of skills, or the IDs of fields.
#[derive(Default)]
struct Index<'a> {
    names: Vec<(&'a str, BTreeSet<String>)>,
    by_word: HashMap<String, Vec<usize>>,
    by_chinese: HashMap<Vec<char>, Vec<&'a str>>,
    longest: usize,
}

/// The things that have one part of a heading as their name. More than one needs a decision.
#[derive(Debug)]
struct Found<'a> {
    ids: Vec<&'a str>,
    /// Whether the name has one word, or two characters. Such a name also has other meanings.
    is_short: bool,
}

impl<'a> Index<'a> {
    fn add(&mut self, id: &'a str, name: &str) {
        let han = chinese(name);
        if !han.is_empty() {
            self.longest = self.longest.max(han.len());
            let ids = self.by_chinese.entry(han).or_default();
            if !ids.contains(&id) {
                ids.push(id);
            }
            return;
        }
        let words = words(name);
        for word in &words {
            self.by_word.entry(word.clone()).or_default().push(self.names.len());
        }
        self.names.push((id, words));
    }

    fn find(&self, title: &str) -> Vec<Found<'a>> {
        let mut found = self.find_chinese(&chinese(title));
        found.extend(self.find_words(&words(title)));
        found
    }

    fn find_words(&self, title: &BTreeSet<String>) -> Vec<Found<'a>> {
        let candidates: BTreeSet<usize> = title.iter().filter_map(|word| self.by_word.get(word)).flatten().copied().collect();
        let mut whole: Vec<(&BTreeSet<String>, &str)> = Vec::new();
        let mut best: (f64, Vec<&str>) = (0.0, Vec::new());
        for (id, name) in candidates.into_iter().map(|index| (self.names[index].0, &self.names[index].1)) {
            let common = weight(name.intersection(title));
            let (of_name, of_title) = (common / weight(name), common / weight(title));
            if name.is_subset(title) {
                whole.push((name, id));
            } else if of_name >= MIN_NAME && of_title >= MIN_TITLE {
                let score = of_name * of_title;
                if score > best.0 {
                    best = (score, Vec::new());
                }
                if score == best.0 && !best.1.contains(&id) {
                    best.1.push(id);
                }
            }
        }
        let names: BTreeSet<&BTreeSet<String>> = whole.iter().map(|(name, _)| *name).collect();
        let strong = |name: &BTreeSet<String>| -> BTreeSet<String> { name.iter().filter(|word| !WEAK_WORDS.contains(&word.as_str())).cloned().collect() };
        // "Derivatives of polynomials and exponential functions" has no "polynomial functions".
        let explains = |other: &BTreeSet<String>, name: &BTreeSet<String>| {
            let (own, others) = (strong(name), strong(other));
            other.len() > name.len() && name.is_subset(other) || !own.is_empty() && others.len() > own.len() && own.is_subset(&others)
        };
        let is_longest = |name: &BTreeSet<String>| !names.iter().any(|other| explains(other, name));
        let covers = |name: &BTreeSet<String>| weight(name) / weight(title) >= MIN_COVER || weight(name) >= 2.0;
        let mut found: Vec<Found> = Vec::new();
        for name in names.iter().filter(|name| is_longest(name) && covers(name)) {
            let mut ids: Vec<&str> = Vec::new();
            for (_, id) in whole.iter().filter(|(other, _)| other == name) {
                if !ids.contains(id) {
                    ids.push(id);
                }
            }
            found.push(Found { ids, is_short: name.len() == 1 });
        }
        if found.is_empty() && !best.1.is_empty() {
            found.push(Found { ids: best.1, is_short: false });
        }
        found
    }

    /// The longest names in a Chinese heading that do not overlap.
    fn find_chinese(&self, title: &[char]) -> Vec<Found<'a>> {
        let mut taken = vec![false; title.len()];
        let mut found: Vec<(usize, Found)> = Vec::new();
        for length in (1..=self.longest.min(title.len())).rev() {
            // One character is in too many other words.
            let covers = length == title.len() || length >= 4 || (length >= 2 && length as f64 / title.len() as f64 >= MIN_COVER);
            for start in 0..=title.len() - length {
                let part = start..start + length;
                let Some(ids) = self.by_chinese.get(&title[part.clone()]).filter(|_| !taken[part.clone()].contains(&true)) else { continue };
                // A short name that says too little still stops the shorter ones in it.
                taken[part].fill(true);
                if covers {
                    found.push((start, Found { ids: ids.clone(), is_short: length <= 2 }));
                }
            }
        }
        found.sort_by_key(|(start, _)| *start);
        found.into_iter().map(|(_, found)| found).collect()
    }
}

/// The part of each field in what is known about a section.
type Votes<'a> = HashMap<&'a str, f64>;

/// Suggests skills for the sections of a resource that have none.
pub fn suggest(store: &Store, resource: &str) -> Result<Vec<SectionMatch>> {
    let resource = resources::find(store, resource)?;
    let tree = Tree::new(store.topics());
    let map = SkillMap::new(store, &tree);
    let (skills, fields) = indexes(&tree, &map);
    let fields_of = |id: &str| tree.parents(id).to_vec();

    let sections = resources::lowest(store, &resource.id);
    let parent = |section: &Section| resources::parent_of(store, section).and_then(|id| store.sections().get(id));
    let has_skill = |section: &Section| resources::section_topics(store, &section.id).iter().any(|id| tree.stands_for(id).is_some_and(|id| map.has(id)));
    let found: Vec<(&Section, Vec<Found>)> = sections.into_iter().map(|section| (section, skills.find(&section.name))).collect();

    // What the resource and its other sections say about the field.
    let mut of_book = Votes::new();
    let own_topics = tree.with_above(&resource.topics);
    own_topics.iter().for_each(|id| *of_book.entry(id).or_default() += 1.0);
    fields.find(&resource.title).iter().flat_map(|found| &found.ids).for_each(|id| *of_book.entry(id).or_default() += 2.0);
    let shares = |sections: &mut dyn Iterator<Item = &Vec<Found<'_>>>| {
        let mut votes: HashMap<String, f64> = HashMap::new();
        let mut all = 0.0;
        for found in sections.flatten().filter(|found| found.ids.len() == 1) {
            all += 1.0;
            fields_of(found.ids[0]).into_iter().for_each(|id| *votes.entry(id.into()).or_default() += 1.0);
        }
        votes.values_mut().for_each(|votes| *votes /= f64::max(all, 1.0));
        votes
    };
    let book_shares = shares(&mut found.iter().map(|(_, found)| found));
    let mut chapters: BTreeMap<&str, HashMap<String, f64>> = BTreeMap::new();
    for chapter in found.iter().filter_map(|(section, _)| parent(section)) {
        chapters.entry(&chapter.id).or_insert_with(|| {
            let own = |section: &Section| parent(section).is_some_and(|other| other.id == chapter.id);
            let mut votes = shares(&mut found.iter().filter(|(section, _)| own(section)).map(|(_, found)| found));
            fields.find(&chapter.name).iter().flat_map(|found| &found.ids).for_each(|id| *votes.entry(id.to_string()).or_default() += 4.0);
            let skills = skills.find(&chapter.name);
            let of_skills = skills.iter().filter(|found| found.ids.len() == 1).flat_map(|found| fields_of(found.ids[0]));
            of_skills.for_each(|id| *votes.entry(id.into()).or_default() += 2.0);
            votes
        });
    }

    let subjects = tree.subjects(&resource.topics);
    let matches = found.iter().filter(|(section, _)| !has_skill(section)).filter_map(|(section, found)| {
        let chapter = parent(section).and_then(|chapter| chapters.get(chapter.id.as_str()));
        let votes = |id: &str| -> f64 {
            let of = |field: &str| {
                let near = chapter.and_then(|votes| votes.get(field)).copied().unwrap_or(0.0);
                near + of_book.get(field).copied().unwrap_or(0.0) + book_shares.get(field).copied().unwrap_or(0.0)
            };
            fields_of(id).into_iter().map(of).fold(0.0, f64::max)
        };
        let is_other_subject = |id: &str| !subjects.is_empty() && tree.subjects(&[id.to_string()]).is_disjoint(&subjects);
        let mut chosen: Vec<&str> = Vec::new();
        for found in found {
            // The first one wins when nothing else decides.
            let best = found.ids.iter().copied().reduce(|best, id| if votes(id) > votes(best) { id } else { best });
            // "Work" in a book of physics is no skill of Math.
            let best = best.filter(|id| !(found.is_short && is_other_subject(id)));
            chosen.extend(best.filter(|id| !chosen.contains(id)).into_iter().collect::<Vec<_>>());
        }
        if chosen.is_empty() || chosen.len() > MAX_SKILLS {
            return None;
        }
        let topics: Vec<String> = section.topics.iter().cloned().chain(chosen.into_iter().map(String::from)).collect();
        // A skill says more than its field.
        let topics = tree.lowest(&topics).into_iter().map(String::from).collect();
        Some(SectionMatch { section: section.id.clone(), topics })
    });
    Ok(matches.collect())
}

/// The names of the skills and of the fields. A topic of the user has the name that it shows.
fn indexes<'a>(tree: &Tree<'a>, map: &SkillMap<'a>) -> (Index<'a>, Index<'a>) {
    let (mut skills, mut fields) = (Index::default(), Index::default());
    let ids: HashMap<&str, &str> = skills::all().filter_map(|skill| Some((skill.key, tree.stands_for(&skill.id).filter(|id| map.has(id))?))).collect();
    let mut field_ids: HashMap<&str, Vec<&str>> = HashMap::new();
    for skill in skills::all() {
        for parent in tree.stands_for(&skill.id).into_iter().flat_map(|id| tree.parents(id)) {
            let known = field_ids.entry(skill.field).or_default();
            if !known.contains(parent) {
                known.push(parent);
            }
        }
    }
    for id in map.ids() {
        skills.add(id, tree.name(id));
        tree.parents(id).iter().for_each(|field| fields.add(field, tree.name(field)));
    }
    for line in lines() {
        let (index, ids) = if line.is_field {
            (&mut fields, field_ids.get(line.key).cloned().unwrap_or_default())
        } else {
            (&mut skills, ids.get(line.key).copied().into_iter().collect())
        };
        for id in ids {
            line.names.iter().for_each(|name| index.add(id, name));
        }
    }
    (skills, fields)
}

/// Saves the skills of sections in one change.
pub fn save(store: &mut Store, resource: &str, body: &Value) -> Result<()> {
    let sections = body["sections"].as_array().ok_or_else(|| Error::invalid("sections"))?;
    let topics = sections.iter().map(|section| Ok((section["section"].as_str().unwrap_or_default().into(), crate::topics::read(store, &section["topics"])?)));
    let topics = topics.collect::<Result<BTreeMap<String, Vec<String>>>>()?;
    resources::set_topics(store, resource, &topics)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn each_skill_has_names_in_three_languages() {
        let keys: Vec<&str> = lines().iter().filter(|line| !line.is_field).map(|line| line.key).collect();
        assert_eq!(keys, skills::all().map(|skill| skill.key).collect::<Vec<_>>());
        for key in keys {
            let names = names_of(key);
            assert!(names.iter().any(|name| !chinese(name).is_empty()), "{key} has no Chinese name");
            assert!(names.iter().filter(|name| chinese(name).is_empty()).count() >= 2, "{key} has no English or no Portuguese name");
            assert!(names.iter().all(|name| !chinese(name).is_empty() || !words(name).is_empty()), "{key} has a name without a word");
        }
        let fields: BTreeSet<&str> = lines().iter().filter(|line| line.is_field).map(|line| line.key).collect();
        assert_eq!(fields, skills::all().map(|skill| skill.field).collect());
    }

    /// Reads the cases as a book with the expected keys of each section.
    fn books() -> Vec<(&'static str, Vec<(&'static str, &'static str)>)> {
        let mut books: Vec<(&str, Vec<(&str, &str)>)> = Vec::new();
        for line in include_str!("matching.cases.txt").lines().filter(|line| !line.trim().is_empty()) {
            if let Some(title) = line.strip_prefix("= ") {
                books.push((title, Vec::new()));
            } else if let Some((_, sections)) = books.last_mut() {
                sections.push(line.split_once(" | ").unwrap_or((line, "")));
            }
        }
        books
    }

    #[test]
    fn finds_the_skills_of_real_books() {
        let keys: HashMap<&str, &str> = skills::all().map(|skill| (skill.id.as_str(), skill.key)).collect();
        let mut wrong = Vec::new();
        for (title, sections) in books() {
            let mut store = Store::in_memory().unwrap();
            let id = resources::create(&mut store, &json!({ "title": title, "kind": "textbook", "level": 3 })).unwrap();
            let text = sections.iter().map(|(name, _)| *name).collect::<Vec<_>>().join("\n");
            resources::add_sections(&mut store, &id, &json!({ "text": text })).unwrap();
            let found = suggest(&store, &id).unwrap();
            for section in resources::lowest(&store, &id) {
                let expected = sections.iter().filter(|(name, _)| name.trim() == section.name).map(|(_, keys)| *keys).collect::<Vec<_>>();
                let topics = found.iter().find(|found| found.section == section.id).map_or(&[][..], |found| &found.topics);
                let own: BTreeSet<&str> = topics.iter().map(|id| keys[id.as_str()]).collect();
                let is_right = expected.iter().any(|keys| own == keys.split(", ").filter(|key| !key.is_empty()).collect());
                if !is_right {
                    wrong.push(format!("{title}: {}: {own:?}, not {expected:?}", section.name));
                }
            }
        }
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }
}
