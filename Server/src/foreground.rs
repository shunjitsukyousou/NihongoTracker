//! The program that has the focus on this computer, and the time since the last input.
//! Only Windows has an implementation. On other systems the tracker stays off.

/// The focused program and the seconds since the user last used the keyboard, the mouse, or a
/// controller.
#[derive(Clone, Debug, Default)]
pub struct Focus {
    /// The file name of the program, such as `game.exe`.
    pub process: String,
    /// The full path of the program file.
    pub path: String,
    /// The text in the title bar of the window.
    pub title: String,
    /// The window class. Game engines often have a class of their own.
    pub class: String,
    pub idle_seconds: u64,
}

pub const SUPPORTED: bool = cfg!(windows);

/// Reads the program, title, and class of a window.
#[cfg(windows)]
pub(crate) fn describe(window: windows_sys::Win32::Foundation::HWND) -> Option<Focus> {
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetClassNameW, GetWindowTextW, GetWindowThreadProcessId};

    // SAFETY: Each call gets valid pointers to local values.
    unsafe {
        if window.is_null() {
            return None;
        }
        let mut process_id = 0u32;
        GetWindowThreadProcessId(window, &mut process_id);
        if process_id == 0 {
            return None;
        }
        let path = path_of(process_id)?;
        let process = path.rsplit(['\\', '/']).next().unwrap_or_default().to_string();

        let mut text = [0u16; 512];
        let length = GetWindowTextW(window, text.as_mut_ptr(), text.len() as i32).max(0) as usize;
        let title = String::from_utf16_lossy(&text[..length]);
        let length = GetClassNameW(window, text.as_mut_ptr(), text.len() as i32).max(0) as usize;
        let class = String::from_utf16_lossy(&text[..length]);
        Some(Focus { process, path, title, class, idle_seconds: 0 })
    }
}

#[cfg(windows)]
pub fn current() -> Option<Focus> {
    use windows_sys::Win32::System::SystemInformation::GetTickCount;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    use windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow;

    // SAFETY: The calls get valid pointers to local values.
    unsafe {
        let mut focus = describe(GetForegroundWindow())?;
        let mut input = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        // The tick count wraps after 49 days, so the difference must also wrap.
        if GetLastInputInfo(&mut input) != 0 {
            focus.idle_seconds = u64::from(GetTickCount().wrapping_sub(input.dwTime) / 1000);
        }
        if let Some(seconds) = gamepads::idle_seconds() {
            focus.idle_seconds = focus.idle_seconds.min(seconds);
        }
        Some(focus)
    }
}

/// Controller input does not change the input time of Windows, so games and emulators that the
/// user plays with a gamepad seem idle. A thread reads the XInput controllers instead.
#[cfg(windows)]
mod gamepads {
    use std::sync::{Mutex, Once, PoisonError};
    use std::time::{Duration, Instant};

    use windows_sys::Win32::UI::Input::XboxController::{XInputGetState, XINPUT_GAMEPAD, XINPUT_STATE};

    const SLOTS: usize = 4;
    /// A short press, such as a press to show the next line of text, takes about 100 milliseconds.
    const STEP: Duration = Duration::from_millis(50);
    /// `XInputGetState` is slow for an empty slot, so the thread reads an empty slot every 2 seconds.
    const EMPTY_SLOT_ROUNDS: u32 = 40;
    /// The dead zones of the XInput documentation. A stick at rest moves a little inside them.
    /// The packet number changes with these small movements, so it does not show input.
    const LEFT_STICK_DEAD_ZONE: i64 = 7849;
    const RIGHT_STICK_DEAD_ZONE: i64 = 8689;
    const TRIGGER_THRESHOLD: u8 = 30;

    static LAST_INPUT: Mutex<Option<Instant>> = Mutex::new(None);

    fn in_use(pad: &XINPUT_GAMEPAD) -> bool {
        let outside = |x: i16, y: i16, dead_zone: i64| {
            let (x, y) = (i64::from(x), i64::from(y));
            x * x + y * y > dead_zone * dead_zone
        };
        pad.wButtons != 0
            || pad.bLeftTrigger > TRIGGER_THRESHOLD
            || pad.bRightTrigger > TRIGGER_THRESHOLD
            || outside(pad.sThumbLX, pad.sThumbLY, LEFT_STICK_DEAD_ZONE)
            || outside(pad.sThumbRX, pad.sThumbRY, RIGHT_STICK_DEAD_ZONE)
    }

    fn poll() {
        let mut connected = [true; SLOTS];
        let mut round: u32 = 0;
        loop {
            for (slot, connected) in connected.iter_mut().enumerate() {
                if !*connected && !round.is_multiple_of(EMPTY_SLOT_ROUNDS) {
                    continue;
                }
                let mut state = XINPUT_STATE::default();
                // SAFETY: The call writes only into the local value.
                let found = unsafe { XInputGetState(slot as u32, &mut state) } == 0;
                *connected = found;
                if found && in_use(&state.Gamepad) {
                    *LAST_INPUT.lock().unwrap_or_else(PoisonError::into_inner) = Some(Instant::now());
                }
            }
            round = round.wrapping_add(1);
            std::thread::sleep(STEP);
        }
    }

    /// The seconds since the last input of a controller, or `None` before the first input.
    pub fn idle_seconds() -> Option<u64> {
        static POLLER: Once = Once::new();
        POLLER.call_once(|| {
            if let Err(error) = std::thread::Builder::new().name("gamepads".into()).spawn(poll) {
                crate::problems::report(format!("The controllers are not read: {error}"));
            }
        });
        LAST_INPUT.lock().unwrap_or_else(PoisonError::into_inner).map(|time| time.elapsed().as_secs())
    }
}

/// The visible windows with a title, one for each program file. The user picks a program from them.
#[cfg(windows)]
pub fn windows() -> Vec<Focus> {
    use windows_sys::core::BOOL;
    use windows_sys::Win32::Foundation::{HWND, LPARAM};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowLongW, GetWindowTextLengthW, IsWindowVisible, GWL_EXSTYLE, WS_EX_TOOLWINDOW,
    };

    unsafe extern "system" fn add(window: HWND, list: LPARAM) -> BOOL {
        // SAFETY: `list` is the vector that `windows` gives to `EnumWindows`, and it lives during the call.
        unsafe {
            let list = &mut *(list as *mut Vec<HWND>);
            let is_tool = GetWindowLongW(window, GWL_EXSTYLE) as u32 & WS_EX_TOOLWINDOW != 0;
            if IsWindowVisible(window) != 0 && GetWindowTextLengthW(window) > 0 && !is_tool {
                list.push(window);
            }
        }
        1
    }

    let mut handles: Vec<HWND> = Vec::new();
    // SAFETY: The callback reads only the vector, and `EnumWindows` returns before the vector goes away.
    unsafe {
        EnumWindows(Some(add), &mut handles as *mut Vec<HWND> as LPARAM);
    }
    let mut seen = std::collections::HashSet::new();
    handles
        .into_iter()
        .filter_map(describe)
        .filter(|window| seen.insert(window.path.to_lowercase()))
        .collect()
}

/// Puts a window that stays on top above the others that do, such as a game without borders. It changes only the
/// order, and the focus stays where it is.
#[cfg(windows)]
pub fn raise(window: isize) {
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, HWND_TOPMOST, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    };

    // SAFETY: The call gets no pointers. Windows refuses the handle of a window that is gone.
    unsafe {
        SetWindowPos(window as HWND, HWND_TOPMOST, 0, 0, 0, 0, SWP_ASYNCWINDOWPOS | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE);
    }
}

/// Leaves a window of this program out of the pictures of the screen. Before Windows 10 version 2004, the pictures
/// have a black area in its place.
#[cfg(windows)]
pub fn hide_from_pictures(window: isize, hides: bool) {
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::UI::WindowsAndMessaging::{SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE, WDA_NONE};

    // SAFETY: The call gets no pointers. Windows refuses the handle of a window that is gone.
    unsafe {
        SetWindowDisplayAffinity(window as HWND, if hides { WDA_EXCLUDEFROMCAPTURE } else { WDA_NONE });
    }
}

/// The path of the file of a process.
#[cfg(windows)]
fn path_of(process_id: u32) -> Option<String> {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };

    // SAFETY: Each call gets valid pointers to local values. The process handle closes before the return.
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, process_id);
        if handle.is_null() {
            return None;
        }
        let mut buffer = [0u16; 1024];
        let mut length = buffer.len() as u32;
        let found = QueryFullProcessImageNameW(handle, PROCESS_NAME_WIN32, buffer.as_mut_ptr(), &mut length);
        CloseHandle(handle);
        (found != 0).then(|| String::from_utf16_lossy(&buffer[..length as usize]))
    }
}

/// Tells whether a program with this file name runs. With a path, a program with the same name in another
/// folder does not count.
#[cfg(windows)]
pub fn is_running(name: &str, path: &str) -> bool {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };

    // SAFETY: The calls get a valid handle and a valid local value. The handle closes before the return.
    unsafe {
        let list = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if list == INVALID_HANDLE_VALUE {
            return false;
        }
        let mut entry = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut more = Process32FirstW(list, &mut entry) != 0;
        let mut found = false;
        while more && !found {
            let length = entry.szExeFile.iter().position(|unit| *unit == 0).unwrap_or(entry.szExeFile.len());
            found = String::from_utf16_lossy(&entry.szExeFile[..length]).to_lowercase() == name.to_lowercase()
                && (path.is_empty() || path_of(entry.th32ProcessID).is_none_or(|own| own.to_lowercase() == path.to_lowercase()));
            more = Process32NextW(list, &mut entry) != 0;
        }
        CloseHandle(list);
        found
    }
}

#[cfg(not(windows))]
pub fn is_running(_name: &str, _path: &str) -> bool {
    false
}

#[cfg(not(windows))]
pub fn windows() -> Vec<Focus> {
    Vec::new()
}

#[cfg(not(windows))]
pub fn current() -> Option<Focus> {
    None
}

/// Shows the dialog to select a program file. It gives `None` when the user cancels.
#[cfg(all(windows, feature = "file-dialog"))]
pub fn pick_program() -> Option<String> {
    rfd::FileDialog::new()
        .set_title("Select the program")
        .add_filter("Programs", &["exe", "bat", "cmd", "lnk"])
        .add_filter("All files", &["*"])
        .pick_file()
        .map(|path| path.display().to_string())
}

/// Shows the dialog to select a folder. It gives `None` when the user cancels.
#[cfg(all(windows, feature = "file-dialog"))]
pub fn pick_folder() -> Option<String> {
    rfd::FileDialog::new().set_title("Select the folder").pick_folder().map(|path| path.display().to_string())
}

/// Shows the dialog to select some files. It gives none when the user cancels.
#[cfg(all(windows, feature = "file-dialog"))]
pub fn pick_files() -> Vec<String> {
    let files = rfd::FileDialog::new().set_title("Select the files").pick_files().unwrap_or_default();
    files.into_iter().map(|path| path.display().to_string()).collect()
}

pub const CAN_PICK: bool = cfg!(all(windows, feature = "file-dialog"));

#[cfg(not(all(windows, feature = "file-dialog")))]
pub fn pick_program() -> Option<String> {
    None
}

#[cfg(not(all(windows, feature = "file-dialog")))]
pub fn pick_folder() -> Option<String> {
    None
}

#[cfg(not(all(windows, feature = "file-dialog")))]
pub fn pick_files() -> Vec<String> {
    Vec::new()
}

/// Why an address did not open.
#[derive(Debug)]
pub enum OpenError {
    /// No program of this computer opens this kind of address.
    NoProgram,
    Failed(std::io::Error),
}

/// Opens an address in the program that the system has for it. Explorer reads some characters of an address as its
/// own options, so this does not use it.
#[cfg(windows)]
pub fn open_address(address: &str) -> Result<(), OpenError> {
    use windows_sys::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE};
    use windows_sys::Win32::UI::Shell::{ShellExecuteW, SE_ERR_NOASSOC};
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let wide = |text: &str| -> Vec<u16> { text.encode_utf16().chain([0]).collect() };
    let (verb, address) = (wide("open"), wide(address));
    // SAFETY: The texts end with a zero and live during the call. Each start of COM that worked has its end.
    let code = unsafe {
        let started = CoInitializeEx(std::ptr::null(), (COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE) as u32);
        let none = std::ptr::null();
        let code = ShellExecuteW(std::ptr::null_mut(), verb.as_ptr(), address.as_ptr(), none, none, SW_SHOWNORMAL) as isize;
        if started >= 0 {
            CoUninitialize();
        }
        code
    };
    match code {
        33.. => Ok(()),
        code if code == SE_ERR_NOASSOC as isize => Err(OpenError::NoProgram),
        code => Err(OpenError::Failed(std::io::Error::other(format!("Windows answered {code}")))),
    }
}

#[cfg(not(windows))]
pub fn open_address(address: &str) -> Result<(), OpenError> {
    let program = if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
    std::process::Command::new(program).arg(address).spawn().map(drop).map_err(OpenError::Failed)
}
