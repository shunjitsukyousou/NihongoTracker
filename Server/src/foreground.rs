//! The program that has the focus on this computer, and the time since the last input.
//! Only Windows has an implementation. On other systems the tracker stays off.

/// The focused program and the seconds since the user last used the keyboard or the mouse.
pub struct Focus {
    /// The file name of the program, such as `game.exe`.
    pub process: String,
    pub idle_seconds: u64,
}

pub const SUPPORTED: bool = cfg!(windows);

#[cfg(windows)]
pub fn current() -> Option<Focus> {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::SystemInformation::GetTickCount;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};

    // SAFETY: Each call gets valid pointers to local values. The process handle closes before the return.
    unsafe {
        let window = GetForegroundWindow();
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

        let mut input = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        // The tick count wraps after 49 days, so the difference must also wrap.
        let idle_seconds = if GetLastInputInfo(&mut input) != 0 {
            u64::from(GetTickCount().wrapping_sub(input.dwTime) / 1000)
        } else {
            0
        };
        Some(Focus { process, idle_seconds })
    }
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
