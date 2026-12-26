//! Scores titles against a search text. There is no search index, because the app has few titles.
use crate::chinese;
use unicode_normalization::UnicodeNormalization;
use unicode_properties::{GeneralCategoryGroup, UnicodeGeneralCategory};

const MIN_LENGTH_ONE_TYPO: usize = 4;
/// Two swapped letters count as two edits.
const MIN_LENGTH_TWO_TYPOS: usize = 7;
/// A title with the characters of the text comes before one with other forms of them. One simplified
/// character can stand for several others, such as 机 for 機.
const OTHER_FORMS: f64 = 0.05;

/// Makes titles comparable: full-width and half-width forms, letter case, Latin accents, and
/// katakana or hiragana do not matter.
pub fn normalize(text: &str) -> String {
    let lower = text.nfkc().collect::<String>().to_lowercase();
    let mut plain = String::with_capacity(lower.len());
    for letter in lower.chars() {
        match letter {
            '\u{c0}'..='\u{24f}' => {
                plain.extend(std::iter::once(letter).nfd().filter(|part| !('\u{300}'..='\u{36f}').contains(part)));
            }
            '\u{30a1}'..='\u{30f6}' => plain.extend(char::from_u32(letter as u32 - 0x60)),
            _ => plain.push(letter),
        }
    }
    let is_text = |letter: char| {
        matches!(
            letter.general_category_group(),
            GeneralCategoryGroup::Letter | GeneralCategoryGroup::Number | GeneralCategoryGroup::Mark
        )
    };
    plain.split(|letter| !is_text(letter)).filter(|word| !word.is_empty()).collect::<Vec<_>>().join(" ")
}

/// Returns true when at most `max` edits turn `a` into `b`.
fn within_edits(a: &[char], b: &[char], max: usize) -> bool {
    if a.len().abs_diff(b.len()) > max {
        return false;
    }
    let mut previous: Vec<usize> = (0..=b.len()).collect();
    for (row, left) in a.iter().enumerate() {
        let mut current = vec![row + 1];
        for (column, right) in b.iter().enumerate() {
            let cost = usize::from(left != right);
            current.push((previous[column + 1] + 1).min(current[column] + 1).min(previous[column] + cost));
        }
        if current.iter().all(|edits| *edits > max) {
            return false;
        }
        previous = current;
    }
    previous[b.len()] <= max
}

fn allowed_typos(word: &str) -> usize {
    // One wrong character changes the meaning of a Japanese word.
    if !word.bytes().all(|byte| byte.is_ascii_alphanumeric()) {
        return 0;
    }
    match word.len() {
        MIN_LENGTH_TWO_TYPOS.. => 2,
        MIN_LENGTH_ONE_TYPO.. => 1,
        _ => 0,
    }
}

fn matches_with_typos(word: &str, title_words: &[&str]) -> bool {
    let typos = allowed_typos(word);
    let letters: Vec<char> = word.chars().collect();
    title_words.iter().any(|title_word| {
        let title: Vec<char> = title_word.chars().collect();
        title_word.starts_with(word)
            || typos > 0
                && (within_edits(&letters, &title, typos)
                    // The user can still be typing the word.
                    || within_edits(&letters, &title[..title.len().min(letters.len())], typos))
    })
}

/// Scores one normalized title against a normalized text, from 0 to 1.
fn score_title(query: &str, title: &str) -> f64 {
    if title.is_empty() {
        return 0.0;
    }
    let (compact_query, compact_title) = (query.replace(' ', ""), title.replace(' ', ""));
    if compact_query == compact_title {
        return 1.0;
    }
    // Short titles rank first among equal matches.
    let length = |text: &str| text.encode_utf16().count() as f64;
    let coverage = (length(&compact_query) / length(&compact_title)).min(1.0) * 0.09;
    if compact_title.starts_with(&compact_query) {
        return 0.85 + coverage;
    }
    if format!(" {title}").contains(&format!(" {query}")) {
        return 0.75 + coverage;
    }
    if compact_title.contains(&compact_query) {
        return 0.65 + coverage;
    }
    if query.split(' ').all(|word| title.contains(word)) {
        return 0.5 + coverage;
    }
    let title_words: Vec<&str> = title.split(' ').collect();
    if query.split(' ').all(|word| matches_with_typos(word, &title_words)) {
        return 0.4 + coverage;
    }
    0.0
}

/// A search text that is ready to compare with many titles.
pub struct Wanted {
    typed: String,
    text: String,
    /// `None` when the text has no Chinese characters, because other forms cannot match then.
    simplified: Option<String>,
}

impl Wanted {
    pub fn new(text: &str) -> Self {
        let typed = text.trim().to_lowercase();
        let text = normalize(text);
        Self { typed, simplified: chinese::simplified(&text), text }
    }

    fn score_one(&self, title: &str) -> f64 {
        let title = normalize(title);
        let score = score_title(&self.text, &title);
        let forms = self.simplified.as_deref().zip(chinese::simplified(&title));
        forms.map_or(score, |(text, title)| score.max(score_title(text, &title) - OTHER_FORMS))
    }

    /// The best score of all titles of one item, from 0 (no match) to 1 (equal).
    pub fn score<'a>(&self, titles: impl Iterator<Item = &'a str>) -> f64 {
        if self.text.is_empty() {
            return 0.0;
        }
        titles.map(|title| self.score_one(title)).fold(0.0, f64::max)
    }

    /// Whether a text contains this one. A filter of a list uses it, so typing errors do not match.
    pub fn is_in(&self, text: &str) -> bool {
        // Only signs, such as "!!".
        if self.text.is_empty() {
            return text.to_lowercase().contains(&self.typed);
        }
        let contains = |text: &str, part: &str| text.replace(' ', "").contains(&part.replace(' ', ""));
        let text = normalize(text);
        contains(&text, &self.text)
            || self.simplified.as_deref().zip(chinese::simplified(&text)).is_some_and(|(part, text)| contains(&text, part))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn score(text: &str, title: &str) -> f64 {
        Wanted::new(text).score(std::iter::once(title))
    }

    #[test]
    fn finds_both_kinds_of_chinese_characters() {
        for (text, title) in [("天官賜福", "天官赐福"), ("天官赐福", "天官賜福"), ("头发", "頭髮"), ("活著", "活着")] {
            assert_eq!(score(text, title), 0.95, "{text} {title}");
            assert!(Wanted::new(text).is_in(&format!("《{title}》 第一季")), "{text} {title}");
        }
        assert_eq!(score("天官赐福", "天官赐福"), 1.0);
        assert_eq!(score("赐福", "山河令"), 0.0);
    }

    #[test]
    fn keeps_japanese_titles_apart() {
        // The forms of the text come first, also when Chinese has one character for both.
        for (text, same, other) in [("机", "僕の机", "僕の機"), ("里", "人里", "人裏"), ("皇后", "皇后の犬", "皇後の犬"), ("竜", "竜の国", "龍の国")] {
            assert!(score(text, same) > score(text, other), "{text}");
        }
        for (text, title) in [("国", "國の話"), ("発", "發見"), ("龍", "竜とそばかすの姫"), ("剣", "魔法劍士"), ("気", "天气")] {
            assert!(score(text, title) > 0.0, "{text} {title}");
        }
        // Characters of Japanese that are another word in Chinese.
        assert_eq!(score("弁当", "辨当"), 0.0);
        assert_eq!(score("芸能", "艺能"), 0.0);
    }

    #[test]
    fn filters_without_typing_errors() {
        let is_in = |part: &str, text: &str| Wanted::new(part).is_in(text);
        assert!(is_in("ガンダム", "機動戦士がんだむ"));
        assert!(is_in("rezero", "Re:Zero"));
        assert!(is_in("!!", "K-ON!!"));
        assert!(!is_in("!!", "K-ON"));
        assert!(!is_in("steins gaet", "Steins;Gate"));
    }
}
