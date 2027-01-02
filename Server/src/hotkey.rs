//! Keys that work while another program has the focus. Only Windows has them.
use crate::error::ApiError;

/// A key with its modifiers, as Windows needs them.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Key {
    code: Code,
    modifiers: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Code {
    /// The number of the key in Windows.
    Virtual(u32),
    /// The place on the keyboard, because the layout decides which number the key there has.
    Place(u32),
}

impl Code {
    fn works_alone(self) -> bool {
        const F12: u32 = 0x7B;
        match self {
            // Space, the digits, the letters, and the keys at the side.
            Self::Virtual(0x20 | 0x30..=0x39 | 0x41..=0x5A | 0x60..=0x6F | 0xC2 | F12) | Self::Place(_) => false,
            Self::Virtual(_) => true,
        }
    }
}

const ALT: u32 = 1;
const CTRL: u32 = 2;
const SHIFT: u32 = 4;
const WIN: u32 = 8;

/// The names that the page takes from `KeyboardEvent.code`. `NAMED_KEYS` in `utils/keybindings.ts` has the same ones.
const NAMED: [(&str, Code); 39] = [
    ("Backspace", Code::Virtual(0x08)),
    ("Tab", Code::Virtual(0x09)),
    ("Enter", Code::Virtual(0x0D)),
    ("Pause", Code::Virtual(0x13)),
    ("Escape", Code::Virtual(0x1B)),
    ("Space", Code::Virtual(0x20)),
    ("PageUp", Code::Virtual(0x21)),
    ("PageDown", Code::Virtual(0x22)),
    ("End", Code::Virtual(0x23)),
    ("Home", Code::Virtual(0x24)),
    ("ArrowLeft", Code::Virtual(0x25)),
    ("ArrowUp", Code::Virtual(0x26)),
    ("ArrowRight", Code::Virtual(0x27)),
    ("ArrowDown", Code::Virtual(0x28)),
    ("PrintScreen", Code::Virtual(0x2C)),
    ("Insert", Code::Virtual(0x2D)),
    ("Delete", Code::Virtual(0x2E)),
    ("ContextMenu", Code::Virtual(0x5D)),
    ("NumpadMultiply", Code::Virtual(0x6A)),
    ("NumpadAdd", Code::Virtual(0x6B)),
    ("NumpadSubtract", Code::Virtual(0x6D)),
    ("NumpadDecimal", Code::Virtual(0x6E)),
    ("NumpadDivide", Code::Virtual(0x6F)),
    ("ScrollLock", Code::Virtual(0x91)),
    ("NumpadComma", Code::Virtual(0xC2)),
    ("Minus", Code::Place(0x0C)),
    ("Equal", Code::Place(0x0D)),
    ("BracketLeft", Code::Place(0x1A)),
    ("BracketRight", Code::Place(0x1B)),
    ("Semicolon", Code::Place(0x27)),
    ("Quote", Code::Place(0x28)),
    ("Backquote", Code::Place(0x29)),
    ("Backslash", Code::Place(0x2B)),
    ("Comma", Code::Place(0x33)),
    ("Period", Code::Place(0x34)),
    ("Slash", Code::Place(0x35)),
    ("IntlBackslash", Code::Place(0x56)),
    ("IntlRo", Code::Place(0x73)),
    ("IntlYen", Code::Place(0x7D)),
];

impl Key {
    /// Reads a text such as `Ctrl+Shift+F10`. A key that types a character needs another one with it, because
    /// the owner types it in a game. So does F12, because Windows keeps it alone for debuggers.
    pub fn parse(text: &str) -> Option<Self> {
        let mut parts: Vec<&str> = text.split('+').collect();
        let name = parts.pop()?;
        let mut modifiers = 0;
        for part in parts {
            modifiers |= match part {
                "Alt" => ALT,
                "Ctrl" => CTRL,
                "Shift" => SHIFT,
                "Win" => WIN,
                _ => return None,
            };
        }
        let code = match name.as_bytes() {
            [key @ (b'A'..=b'Z' | b'0'..=b'9')] => Code::Virtual(u32::from(*key)),
            [b'N', b'u', b'm', b'p', b'a', b'd', digit @ b'0'..=b'9'] => Code::Virtual(0x60 + u32::from(digit - b'0')),
            [b'F', b'1'..=b'9', ..] => {
                let number: u32 = name[1..].parse().ok().filter(|number| (1..=24).contains(number))?;
                Code::Virtual(0x6F + number)
            }
            _ => NAMED.iter().find(|(other, _)| *other == name)?.1,
        };
        (modifiers != 0 || code.works_alone()).then_some(Self { code, modifiers })
    }
}

pub fn invalid() -> ApiError {
    ApiError::new("pictures.invalidKey", 400, "Use this key with Ctrl, Alt, or Shift")
}

/// The key for pictures and the one of the small window must be different.
pub fn in_use() -> ApiError {
    ApiError::new("programs.keyInUse", 400, "The app already uses this key for something else")
}

#[cfg(windows)]
pub use windows::Hotkey;

#[cfg(windows)]
mod windows {
    use std::sync::mpsc::channel;
    use std::sync::{Arc, Mutex, PoisonError};

    use windows_sys::Win32::System::Threading::GetCurrentThreadId;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{MapVirtualKeyW, RegisterHotKey, UnregisterHotKey, MAPVK_VSC_TO_VK, MOD_NOREPEAT};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetMessageW, PeekMessageW, PostThreadMessageW, MSG, PM_NOREMOVE, WM_APP, WM_HOTKEY,
    };

    use super::{Code, Key};

    /// The ID counts only in one thread, and each key has a thread of its own.
    const ID: i32 = 1;

    #[derive(Default)]
    struct State {
        wanted: Option<Key>,
        /// Another program has the key.
        is_taken: bool,
    }

    /// A thread of its own, because Windows sends the press to the thread that asked for the key.
    pub struct Hotkey {
        thread: u32,
        state: Arc<Mutex<State>>,
    }

    impl Hotkey {
        pub fn start(on_press: impl Fn() + Send + 'static) -> std::io::Result<Self> {
            let state = Arc::new(Mutex::new(State::default()));
            let own = state.clone();
            let (sender, receiver) = channel();
            std::thread::Builder::new().name("hotkey".into()).spawn(move || {
                let mut message = MSG::default();
                // SAFETY: The calls get a valid local value. The first one makes the queue of this thread,
                // so no message is lost after the ID goes out.
                let thread = unsafe {
                    PeekMessageW(&mut message, std::ptr::null_mut(), 0, 0, PM_NOREMOVE);
                    GetCurrentThreadId()
                };
                let _ = sender.send(thread);
                // SAFETY: The calls get valid values, and this thread also made the key.
                while unsafe { GetMessageW(&mut message, std::ptr::null_mut(), 0, 0) } > 0 {
                    match message.message {
                        WM_HOTKEY => on_press(),
                        WM_APP => {
                            let mut state = own.lock().unwrap_or_else(PoisonError::into_inner);
                            // SAFETY: As above.
                            unsafe { UnregisterHotKey(std::ptr::null_mut(), ID) };
                            state.is_taken = state.wanted.is_some_and(|key| {
                                // SAFETY: As above.
                                unsafe {
                                    let code = match key.code {
                                        Code::Virtual(code) => code,
                                        Code::Place(place) => MapVirtualKeyW(place, MAPVK_VSC_TO_VK),
                                    };
                                    RegisterHotKey(std::ptr::null_mut(), ID, key.modifiers | MOD_NOREPEAT, code) == 0
                                }
                            });
                        }
                        _ => {}
                    }
                }
            })?;
            let thread = receiver.recv().map_err(std::io::Error::other)?;
            Ok(Self { thread, state })
        }

        /// Takes a key from the other programs, or gives it back with `None`.
        pub fn set(&self, key: Option<Key>) {
            let mut state = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            if state.wanted == key {
                return;
            }
            state.wanted = key;
            // SAFETY: The thread runs as long as the app. The message has no pointers.
            unsafe { PostThreadMessageW(self.thread, WM_APP, 0, 0) };
        }

        pub fn is_taken(&self) -> bool {
            self.state.lock().unwrap_or_else(PoisonError::into_inner).is_taken
        }
    }

    #[cfg(test)]
    mod tests {
        use std::time::Duration;

        use super::*;

        /// Presses F24 for real, so run it by hand: `cargo test presses_the_key -- --ignored`.
        #[test]
        #[ignore]
        fn presses_the_key() {
            use windows_sys::Win32::UI::Input::KeyboardAndMouse::{keybd_event, KEYEVENTF_KEYUP, VK_F24};

            let (sender, receiver) = channel();
            let hotkey = Hotkey::start(move || sender.send(()).unwrap_or_default()).unwrap();
            let press = || unsafe {
                keybd_event(VK_F24 as u8, 0, 0, 0);
                keybd_event(VK_F24 as u8, 0, KEYEVENTF_KEYUP, 0);
            };
            hotkey.set(Key::parse("F24"));
            std::thread::sleep(Duration::from_millis(200));
            assert!(!hotkey.is_taken());
            press();
            receiver.recv_timeout(Duration::from_secs(2)).expect("the press did not come");

            let second = Hotkey::start(|| {}).unwrap();
            second.set(Key::parse("F24"));
            std::thread::sleep(Duration::from_millis(200));
            assert!(second.is_taken());

            hotkey.set(None);
            std::thread::sleep(Duration::from_millis(200));
            press();
            assert!(receiver.recv_timeout(Duration::from_millis(500)).is_err(), "the key is free again");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_keys() {
        let key = |code, modifiers| Some(Key { code, modifiers });
        assert_eq!(Key::parse("Ctrl+F10"), key(Code::Virtual(0x79), CTRL));
        assert_eq!(Key::parse("Ctrl+Shift+S"), key(Code::Virtual(0x53), CTRL | SHIFT));
        assert_eq!(Key::parse("F9"), key(Code::Virtual(0x78), 0));
        assert_eq!(Key::parse("Shift+S"), key(Code::Virtual(0x53), SHIFT));
        assert_eq!(Key::parse("Win+Shift+7"), key(Code::Virtual(0x37), WIN | SHIFT));
        assert_eq!(Key::parse("Shift+Numpad7"), key(Code::Virtual(0x67), SHIFT));
        assert_eq!(Key::parse("PrintScreen"), key(Code::Virtual(0x2C), 0));
        assert_eq!(Key::parse("Alt+Semicolon"), key(Code::Place(0x27), ALT));
        assert!(Key::parse("Ctrl+F12").is_some());
        for wrong in ["", "S", "7", "Space", "Numpad7", "Semicolon", "F12", "F0", "F25", "Ctrl+", "Ctrl+SS", "Ctrl", "Hyper+S", "s", "Ctrl+é"] {
            assert_eq!(Key::parse(wrong), None, "{wrong}");
        }
    }
}
