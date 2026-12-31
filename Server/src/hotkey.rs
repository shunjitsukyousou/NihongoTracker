//! Keys that work while another program has the focus. Only Windows has them.
use crate::error::ApiError;

/// A key with its modifiers, as Windows needs them.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Key {
    code: u32,
    modifiers: u32,
}

const ALT: u32 = 1;
const CTRL: u32 = 2;
const SHIFT: u32 = 4;

impl Key {
    /// Reads a text such as `Ctrl+Shift+F10`. A letter or a digit needs Ctrl or Alt, because the owner
    /// types it in a game. Windows keeps F12 for debuggers.
    pub fn parse(text: &str) -> Option<Self> {
        let mut parts: Vec<&str> = text.split('+').collect();
        let name = parts.pop()?;
        let mut modifiers = 0;
        for part in parts {
            modifiers |= match part {
                "Alt" => ALT,
                "Ctrl" => CTRL,
                "Shift" => SHIFT,
                _ => return None,
            };
        }
        let mut chars = name.chars();
        let code = match (chars.next()?, chars.as_str()) {
            (key @ ('A'..='Z' | '0'..='9'), "") if modifiers & (ALT | CTRL) != 0 => u32::from(key),
            ('F', number) => {
                let number: u32 = number.parse().ok().filter(|number| (1..=24).contains(number) && *number != 12)?;
                0x6F + number
            }
            _ => return None,
        };
        Some(Self { code, modifiers })
    }
}

pub fn invalid() -> ApiError {
    ApiError::new("pictures.invalidKey", 400, "Use a key from F1 to F11, or a letter or digit with Ctrl or Alt")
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
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{RegisterHotKey, UnregisterHotKey, MOD_NOREPEAT};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetMessageW, PeekMessageW, PostThreadMessageW, MSG, PM_NOREMOVE, WM_APP, WM_HOTKEY,
    };

    use super::Key;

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
                                unsafe { RegisterHotKey(std::ptr::null_mut(), ID, key.modifiers | MOD_NOREPEAT, key.code) == 0 }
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
        assert_eq!(Key::parse("Ctrl+F10"), Some(Key { code: 0x79, modifiers: CTRL }));
        assert_eq!(Key::parse("Ctrl+Shift+S"), Some(Key { code: 0x53, modifiers: CTRL | SHIFT }));
        assert_eq!(Key::parse("F9"), Some(Key { code: 0x78, modifiers: 0 }));
        for wrong in ["", "S", "Shift+S", "F12", "Ctrl+F12", "F25", "Win+S", "Ctrl+", "Ctrl+SS"] {
            assert_eq!(Key::parse(wrong), None, "{wrong}");
        }
    }
}
