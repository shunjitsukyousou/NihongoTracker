//! Simplified, traditional, and Japanese forms of Chinese characters. The data is in `data/`.
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

const FIRST: u32 = 0x3400;
const LAST: u32 = 0x9fff;

struct Forms {
    /// The simplified form of each character from `FIRST` to `LAST`. A search reads it for each
    /// letter of all titles.
    simplified: Vec<char>,
    /// The traditional form that a simplified character most often stands for.
    traditional: HashMap<char, char>,
    /// Forms that Chinese does not use.
    japanese: HashSet<char>,
}

static FORMS: LazyLock<Forms> = LazyLock::new(|| {
    let groups = |text: &'static str| {
        let lines = text.lines().filter(|line| !line.starts_with('#'));
        lines.filter_map(|line| Some((line.chars().next()?, line.chars().skip(1))))
    };
    let mut simplified: Vec<char> = (FIRST..=LAST).filter_map(char::from_u32).collect();
    let mut set = |form: char, simple: char| simplified[(form as u32 - FIRST) as usize] = simple;
    let (mut traditional, mut japanese) = (HashMap::new(), HashSet::new());
    for (simple, forms) in groups(include_str!("data/simplified.txt")) {
        traditional.extend(forms.clone().next().filter(|form| *form != simple).map(|form| (simple, form)));
        forms.for_each(|form| set(form, simple));
    }
    for (simple, forms) in groups(include_str!("data/japanese.txt")) {
        japanese.extend(forms.clone());
        forms.for_each(|form| set(form, simple));
    }
    Forms { simplified, traditional, japanese }
});

fn is_chinese_character(letter: char) -> bool {
    (FIRST..=LAST).contains(&(letter as u32))
}

/// Turns traditional and Japanese forms into simplified ones. `None` means that the text has no
/// Chinese characters.
pub fn simplified(text: &str) -> Option<String> {
    if !text.chars().any(is_chinese_character) {
        return None;
    }
    let forms = &FORMS.simplified;
    let simplify = |letter: char| if is_chinese_character(letter) { forms[(letter as u32 - FIRST) as usize] } else { letter };
    Some(text.chars().map(simplify).collect())
}

/// A Chinese text in the other kind of characters: simplified for a text with traditional ones, or
/// else traditional. `None` means that both are the same, or that the text is Japanese.
pub fn other_kind(text: &str) -> Option<String> {
    let is_kana = |letter: char| matches!(letter, '\u{3041}'..='\u{30ff}' | '\u{ff66}'..='\u{ff9f}');
    if text.chars().any(|letter| is_kana(letter) || FORMS.japanese.contains(&letter)) {
        return None;
    }
    let simplified = simplified(text)?;
    if simplified != text {
        return Some(simplified);
    }
    let traditional: String = text.chars().map(|letter| *FORMS.traditional.get(&letter).unwrap_or(&letter)).collect();
    (traditional != text).then_some(traditional)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gives_the_other_kind_of_a_chinese_text() {
        let other = |text: &str| other_kind(text);
        assert_eq!(other("天官賜福").as_deref(), Some("天官赐福"));
        assert_eq!(other("天官赐福").as_deref(), Some("天官賜福"));
        assert_eq!(other("皇后").as_deref(), Some("皇後"), "one simplified character stands for more");
        assert_eq!(other("Cyberpunk 2077"), None);
        assert_eq!(other("三体"), Some("三體".into()));
        assert_eq!(other("活着"), Some("活著".into()));
        assert_eq!(other("山河"), None);
        for japanese in ["機動戦士", "猫の恩返し", "竜とそばかすの姫", "ガンダム"] {
            assert_eq!(other(japanese), None, "{japanese}");
        }
    }

    #[test]
    fn each_form_has_one_simplified_character() {
        for form in (FIRST..=LAST).filter_map(char::from_u32) {
            let simple = simplified(&form.to_string()).unwrap();
            assert_eq!(simplified(&simple).unwrap(), simple, "{form}");
        }
        for (forms, simple) in [("國国", "国"), ("發髮発髪", "发"), ("圖図图", "图"), ("氣気气", "气"), ("龍竜龙", "龙"), ("愼慎", "慎")] {
            assert!(simplified(forms).unwrap().chars().all(|form| simple.starts_with(form)), "{forms}");
        }
        assert_eq!(simplified("芸弁余").as_deref(), Some("芸弁余"), "characters of Chinese stay");
        assert_eq!(simplified("Re:ゼロ"), None);
    }
}
