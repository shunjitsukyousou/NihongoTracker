//! Reads the program of a Windows shortcut (`.lnk`). The focus tracker compares the file name of the focused
//! program, and a shortcut never has the focus itself. The format is [MS-SHLLINK].
use std::path::Path;

/// The files that start another program. Their own name never has the focus.
const STARTERS: [&str; 4] = [".lnk", ".url", ".bat", ".cmd"];
const MAX_BYTES: u64 = 1024 * 1024;

const HAS_ID_LIST: u32 = 1;
const HAS_LINK_INFO: u32 = 1 << 1;
const HAS_NAME: u32 = 1 << 2;
const HAS_RELATIVE_PATH: u32 = 1 << 3;
const IS_UNICODE: u32 = 1 << 7;

pub fn is_starter(name: &str) -> bool {
    let name = name.to_lowercase();
    STARTERS.iter().any(|end| name.ends_with(end))
}

/// The file name of the program that a shortcut starts.
pub fn program_of(path: &str) -> Option<String> {
    let is_small = std::fs::metadata(Path::new(path)).is_ok_and(|file| file.len() <= MAX_BYTES);
    if !path.to_lowercase().ends_with(".lnk") || !is_small {
        return None;
    }
    target(&std::fs::read(path).ok()?)
}

fn number<const N: usize>(bytes: &[u8], at: usize) -> Option<usize> {
    let bytes = bytes.get(at..at.checked_add(N)?)?;
    Some(bytes.iter().rev().fold(0, |sum, byte| (sum << 8) | usize::from(*byte)))
}

fn wide(bytes: &[u8]) -> String {
    let units = bytes.as_chunks().0.iter().map(|pair| u16::from_le_bytes(*pair)).take_while(|unit| *unit != 0);
    String::from_utf16_lossy(&units.collect::<Vec<u16>>())
}

/// A text in the code page of Windows, which this file does not name. So only ASCII is safe.
fn narrow(bytes: &[u8]) -> Option<String> {
    let text: Vec<u8> = bytes.iter().copied().take_while(|byte| *byte != 0).collect();
    text.is_ascii().then(|| String::from_utf8_lossy(&text).into_owned())
}

fn target(bytes: &[u8]) -> Option<String> {
    if number::<4>(bytes, 0)? != 0x4c {
        return None;
    }
    let flags = number::<4>(bytes, 0x14)? as u32;
    let has = |flag: u32| flags & flag != 0;
    let mut at = 0x4c;
    if has(HAS_ID_LIST) {
        at += 2 + number::<2>(bytes, at)?;
    }
    let mut found = None;
    if has(HAS_LINK_INFO) {
        let size = number::<4>(bytes, at)?;
        let info = bytes.get(at..at.checked_add(size)?)?;
        found = name_in(info);
        at += size;
    }
    // The relative path comes after the name of the shortcut.
    for flag in [HAS_NAME, HAS_RELATIVE_PATH] {
        if found.is_some() || !has(flag) {
            continue;
        }
        let unit = if has(IS_UNICODE) { 2 } else { 1 };
        let length = number::<2>(bytes, at)? * unit;
        let text = bytes.get(at + 2..at + 2 + length)?;
        at += 2 + length;
        if flag == HAS_RELATIVE_PATH {
            found = if has(IS_UNICODE) { Some(wide(text)) } else { narrow(text) };
        }
    }
    let name = crate::programs::file_name(&found?).to_string();
    (!name.is_empty() && !is_starter(&name)).then_some(name)
}

/// The path in the part with the place of the file. The place has two parts when the file is on a network.
fn name_in(info: &[u8]) -> Option<String> {
    let text = |at: usize, is_wide: bool| -> Option<String> {
        let bytes = info.get(number::<4>(info, at).filter(|start| *start > 0)?..)?;
        if is_wide { Some(wide(bytes)) } else { narrow(bytes) }
    };
    let has_wide = number::<4>(info, 4)? >= 0x24;
    let whole = |base: usize, end: usize, is_wide: bool| {
        let (base, end) = (text(base, is_wide), text(end, is_wide));
        end.filter(|end| !end.is_empty()).or(base.filter(|base| !base.is_empty()))
    };
    if has_wide { whole(28, 32, true) } else { whole(16, 24, false) }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn header(flags: u32) -> Vec<u8> {
        let mut bytes = vec![0; 0x4c];
        bytes[0] = 0x4c;
        bytes[0x14..0x18].copy_from_slice(&flags.to_le_bytes());
        bytes
    }

    fn utf16(text: &str) -> Vec<u8> {
        text.encode_utf16().flat_map(u16::to_le_bytes).collect()
    }

    /// The part with the place: the header, and then the two texts.
    fn info(base: &[u8], is_wide: bool) -> Vec<u8> {
        let header: u32 = if is_wide { 0x24 } else { 0x1c };
        let end = header + base.len() as u32 + 2;
        let mut bytes = vec![0; header as usize];
        let places: &[(usize, u32)] = if is_wide { &[(28, header), (32, end)] } else { &[(16, header), (24, end)] };
        for (at, value) in [(4, header)].iter().chain(places) {
            bytes[*at..at + 4].copy_from_slice(&value.to_le_bytes());
        }
        bytes.extend_from_slice(base);
        bytes.extend([0; 4]);
        let size = bytes.len() as u32;
        bytes[0..4].copy_from_slice(&size.to_le_bytes());
        bytes
    }

    fn sized(text: &str) -> Vec<u8> {
        [&(text.encode_utf16().count() as u16).to_le_bytes()[..], &utf16(text)].concat()
    }

    #[test]
    fn finds_the_program_of_a_shortcut() {
        let ids = [3, 0, 1, 2, 3];
        let ansi = [header(HAS_ID_LIST | HAS_LINK_INFO), ids.to_vec(), info(b"C:\\games\\Game.exe", false)].concat();
        assert_eq!(target(&ansi).as_deref(), Some("Game.exe"));
        let unicode = [header(HAS_LINK_INFO), info(&utf16("C:\\ゲーム\\桜の詩.exe"), true)].concat();
        assert_eq!(target(&unicode).as_deref(), Some("桜の詩.exe"));
        // The name is in Shift JIS in the first place, so the relative path has to tell it.
        let flags = HAS_LINK_INFO | HAS_NAME | HAS_RELATIVE_PATH | IS_UNICODE;
        let relative = [header(flags), info(b"C:\\\x8d\xf7.exe", false), sized("A game"), sized("..\\games\\桜.exe")].concat();
        assert_eq!(target(&relative).as_deref(), Some("桜.exe"));
    }

    #[test]
    fn refuses_what_is_not_a_shortcut_to_a_program() {
        for bytes in [&b""[..], b"MZ", &header(HAS_ID_LIST), &header(HAS_LINK_INFO), &header(0), &[0x4c; 200]] {
            assert_eq!(target(bytes), None);
        }
        let script = [header(HAS_LINK_INFO), info(b"C:\\start.bat", false)].concat();
        assert_eq!(target(&script), None);
        assert!(is_starter("Game.LNK") && !is_starter("game.exe"));
    }
}
