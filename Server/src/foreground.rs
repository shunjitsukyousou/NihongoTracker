//! The program that has the focus on this computer, and the time since the last input.
//! Only Windows has an implementation. On other systems the tracker stays off.

/// The focused program and the seconds since the user last used the keyboard or the mouse.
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
fn describe(window: windows_sys::Win32::Foundation::HWND) -> Option<Focus> {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetClassNameW, GetWindowTextW, GetWindowThreadProcessId};

    // SAFETY: Each call gets valid pointers to local values. The process handle closes before the return.
    unsafe {
        if window.is_null() {
            return None;
        }
        let mut process_id = 0u32;
        GetWindowThreadProcessId(window, &mut process_id);
        if process_id == 0 {
            return None;
        }
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, process_id);
        if handle.is_null() {
            return None;
        }
        let mut buffer = [0u16; 1024];
        let mut length = buffer.len() as u32;
        let found = QueryFullProcessImageNameW(handle, PROCESS_NAME_WIN32, buffer.as_mut_ptr(), &mut length);
        CloseHandle(handle);
        if found == 0 {
            return None;
        }
        let path = String::from_utf16_lossy(&buffer[..length as usize]);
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
        Some(focus)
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

pub const CAN_PICK: bool = cfg!(all(windows, feature = "file-dialog"));

#[cfg(not(all(windows, feature = "file-dialog")))]
pub fn pick_program() -> Option<String> {
    None
}
