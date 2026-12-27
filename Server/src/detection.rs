//! Finds games that have the focus but no linked program. The window title gives the search text,
//! so most engines need no setup. The user confirms the title once, and then the program is linked.
use crate::foreground::Focus;

/// Window classes of game engines.
const ENGINE_CLASSES: [(&str, &str); 7] = [
    ("TTVPWindowForm", "KiriKiri"),
    ("TVPMainWindow", "KiriKiri Z"),
    ("SiglusEngine", "SiglusEngine"),
    ("RealLive", "RealLive"),
    ("BGI - Main window", "BGI"),
    ("UnityWndClass", "Unity"),
    ("SDL_app", "Ren'Py or SDL"),
];

/// File names of emulators. Their window title has the name of the game.
const EMULATORS: [&str; 13] = [
    "retroarch", "ppsspp", "citra", "lime3ds", "azahar", "yuzu", "ryujinx", "duckstation", "pcsx2", "dolphin",
    "melonds", "desmume", "vita3k",
];

/// Programs that are never games, also when their window shows Japanese text.
const NOT_GAMES: [&str; 37] = [
    "explorer.exe", "chrome.exe", "msedge.exe", "firefox.exe", "brave.exe", "opera.exe", "vivaldi.exe",
    "floorp.exe", "zen.exe", "discord.exe", "slack.exe", "telegram.exe", "line.exe", "code.exe", "notepad.exe",
    "notepad++.exe", "winword.exe", "excel.exe", "powerpnt.exe", "acrobat.exe", "sumatrapdf.exe", "anki.exe",
    "obs64.exe", "vlc.exe", "mpv.exe", "mpc-hc64.exe", "spotify.exe", "steam.exe", "steamwebhelper.exe",
    "nihongotracker.exe", "textractor.exe", "lunahook.exe", "lunatranslator.exe", "windowsterminal.exe",
    "cmd.exe", "powershell.exe", "taskmgr.exe",
];

pub fn engine(focus: &Focus) -> Option<&'static str> {
    if let Some((_, name)) = ENGINE_CLASSES.iter().find(|(class, _)| focus.class.starts_with(class)) {
        return Some(name);
    }
    let process = focus.process.to_lowercase();
    EMULATORS.iter().any(|name| process.starts_with(name)).then_some("Emulator")
}

fn is_japanese_or_chinese(c: char) -> bool {
    matches!(c,
        '\u{3040}'..='\u{30FF}' // kana
        | '\u{3400}'..='\u{4DBF}' | '\u{4E00}'..='\u{9FFF}' | '\u{F900}'..='\u{FAFF}' // kanji and hanzi
        | '\u{FF66}'..='\u{FF9F}') // half-width kana
}

fn cjk_count(text: &str) -> usize {
    text.chars().filter(|&c| is_japanese_or_chinese(c)).count()
}

/// Tells whether the focused window is probably a game that the user reads or plays.
pub fn looks_like_game(focus: &Focus) -> bool {
    let process = focus.process.to_lowercase();
    let path = focus.path.to_lowercase().replace('/', "\\");
    if process.is_empty() || NOT_GAMES.contains(&process.as_str()) || path.contains("\\windows\\") {
        return false;
    }
    engine(focus).is_some() || cjk_count(&focus.title) > 0
}

const OPEN: [char; 6] = ['[', '(', '【', '［', '（', '〔'];
const CLOSE: [char; 6] = [']', ')', '】', '］', '）', '〕'];

/// A version note such as `Ver1.02`, `v1.0`, or `1.0.3`.
fn is_version(text: &str) -> bool {
    let text = text.trim().to_lowercase();
    let rest = text.strip_prefix("ver").map(|rest| rest.trim_start_matches(['.', ' '])).or_else(|| text.strip_prefix('v'));
    // A bare number such as 428 can be the name of a game, so it needs a prefix or a dot.
    let number = rest.unwrap_or(&text);
    let looks_like_version = rest.is_some() || number.contains('.');
    looks_like_version
        && number.contains(|c: char| c.is_ascii_digit())
        && number.chars().all(|c| c.is_ascii_digit() || c == '.')
}

/// Removes bracket groups that hold only a version, an empty text, or a technical note.
fn without_notes(title: &str) -> String {
    let mut out = String::new();
    let mut chars = title.char_indices().peekable();
    while let Some((start, c)) = chars.next() {
        let Some(kind) = OPEN.iter().position(|&open| open == c) else {
            out.push(c);
            continue;
        };
        let end = title[start + c.len_utf8()..].find(CLOSE[kind]).map(|offset| start + c.len_utf8() + offset);
        let Some(end) = end else {
            out.push(c);
            continue;
        };
        let inner = &title[start + c.len_utf8()..end];
        let lower = inner.to_lowercase();
        let is_note = inner.trim().is_empty()
            || is_version(inner)
            || ["fps", "windowed", "fullscreen", "debug", "trial", "体験版"].iter().any(|note| lower.contains(note));
        if is_note {
            while chars.peek().is_some_and(|&(index, _)| index <= end) {
                chars.next();
            }
        } else {
            out.push(c);
        }
    }
    out.split_whitespace().filter(|word| !is_version(word)).collect::<Vec<_>>().join(" ")
}

/// The search text from a window title. Titles often join the game name, a chapter, an engine,
/// or an emulator with separators. The part with the most Japanese or Chinese text is the name.
pub fn search_text(title: &str) -> String {
    let mut parts = vec![without_notes(title)];
    for separator in [" - ", " | ", "||", " : ", " ～ ", "｜", "：", " — "] {
        parts = parts.iter().flat_map(|part| part.split(separator).map(str::to_string)).collect();
    }
    let best = parts
        .iter()
        .map(|part| part.trim().trim_matches(['|', ':']).trim().to_string())
        .filter(|part| !part.is_empty())
        .max_by_key(|part| (cjk_count(part), part.chars().count()));
    best.unwrap_or_default()
}

/// The search text from the name of the folder of a game, such as `[brand] title_v1.02`.
pub fn folder_search_text(name: &str) -> String {
    let mut rest = name.trim();
    // The first brackets have the date, the brand, or the group. A name of only brackets stays.
    while let Some(kind) = rest.chars().next().and_then(|c| OPEN.iter().position(|&open| open == c)) {
        let Some(after) = rest.find(CLOSE[kind]).map(|end| rest[end + CLOSE[kind].len_utf8()..].trim()) else { break };
        if after.is_empty() {
            rest = rest.trim_matches([OPEN[kind], CLOSE[kind]]);
            break;
        }
        rest = after;
    }
    let found = search_text(&rest.replace('_', " "));
    if found.is_empty() { name.trim().to_string() } else { found }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn focus(process: &str, title: &str, class: &str) -> Focus {
        Focus {
            process: process.into(),
            path: format!("C:\\Games\\x\\{process}"),
            title: title.into(),
            class: class.into(),
            idle_seconds: 0,
        }
    }

    #[test]
    fn finds_games() {
        assert!(looks_like_game(&focus("game.exe", "サクラノ詩", "")));
        assert!(looks_like_game(&focus("krkr.exe", "Title", "TTVPWindowForm")));
        assert_eq!(engine(&focus("PPSSPPWindows64.exe", "PPSSPP", "")), Some("Emulator"));
        assert!(!looks_like_game(&focus("chrome.exe", "日本語 - Google Chrome", "")));
        assert!(!looks_like_game(&focus("notes.exe", "English only", "")));
        let mut system = focus("app.exe", "設定", "");
        system.path = "C:\\Windows\\System32\\app.exe".into();
        assert!(!looks_like_game(&system));
    }

    #[test]
    fn cleans_titles() {
        assert_eq!(search_text("サクラノ詩 -櫻の森の上を舞う- Ver1.02"), "サクラノ詩 -櫻の森の上を舞う-");
        assert_eq!(search_text("【体験版】素晴らしき日々 [v1.0.3]"), "素晴らしき日々");
        assert_eq!(search_text("PPSSPP v1.17 - ULJM05432 : 428 〜封鎖された渋谷で〜"), "428 〜封鎖された渋谷で〜");
        assert_eq!(search_text("RetroArch || 街"), "街");
        assert_eq!(search_text("Muv-Luv"), "Muv-Luv");
        assert_eq!(folder_search_text("[120928] [Key] リトルバスターズ！_v1.02"), "リトルバスターズ！");
        assert_eq!(folder_search_text("【体験版】素晴らしき日々 (v1.0.3)"), "素晴らしき日々");
        assert_eq!(folder_search_text("[CLANNAD]"), "CLANNAD");
        assert_eq!(folder_search_text("Ver1.0"), "Ver1.0");
        assert_eq!(folder_search_text("[open"), "[open");
        assert_eq!(search_text("ひぐらしのなく頃に 祭 - 第一話 (60 FPS)"), "ひぐらしのなく頃に 祭");
    }
}
