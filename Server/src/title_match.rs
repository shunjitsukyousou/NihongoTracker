//! Scores titles against a search text. There is no search index, because the app has few titles.
use unicode_normalization::UnicodeNormalization;
use unicode_properties::{GeneralCategoryGroup, UnicodeGeneralCategory};

const MIN_LENGTH_ONE_TYPO: usize = 4;
/// Two swapped letters count as two edits.
const MIN_LENGTH_TWO_TYPOS: usize = 7;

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

/// The best score of all titles of one item, from 0 (no match) to 1 (equal).
pub fn score<'a>(query: &str, titles: impl Iterator<Item = &'a str>) -> f64 {
    let query = normalize(query);
    if query.is_empty() {
        return 0.0;
    }
    titles.map(|title| score_title(&query, &normalize(title))).fold(0.0, f64::max)
}
