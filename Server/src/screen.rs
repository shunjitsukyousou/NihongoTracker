//! A picture of the window that has the focus. Only Windows has it.
use image::codecs::jpeg::JpegEncoder;
use image::RgbImage;

use crate::foreground::Focus;

const QUALITY: u8 = 90;
/// Pixels that differ less than this look the same.
#[cfg(any(windows, test))]
const SAME_COLOR: u8 = 8;

/// The focused window with its picture. The picture is `None` when Windows gave only one color, as it
/// does for some games in full screen.
pub struct Shot {
    pub focus: Focus,
    pub picture: Option<RgbImage>,
}

#[cfg(any(windows, test))]
fn is_blank(picture: &RgbImage) -> bool {
    let mut pixels = picture.pixels();
    let Some(first) = pixels.next() else { return true };
    pixels.all(|pixel| pixel.0.iter().zip(first.0).all(|(a, b)| a.abs_diff(b) < SAME_COLOR))
}

pub fn jpeg(picture: &RgbImage) -> image::ImageResult<Vec<u8>> {
    let mut bytes = Vec::new();
    JpegEncoder::new_with_quality(&mut bytes, QUALITY).encode_image(picture)?;
    Ok(bytes)
}

#[cfg(not(windows))]
pub fn capture() -> Option<Shot> {
    None
}

/// Copies what the screen shows of the window. When this gives one color, the window draws itself.
#[cfg(windows)]
pub fn capture() -> Option<Shot> {
    use windows_sys::Win32::Foundation::{POINT, RECT};
    use windows_sys::Win32::Graphics::Gdi::ClientToScreen;
    use windows_sys::Win32::UI::HiDpi::{SetThreadDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2};
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetClientRect, GetForegroundWindow};

    // SAFETY: The calls get valid pointers to local values, and `copy` frees what it makes.
    unsafe {
        // Without this, a screen with a scale gives the wrong place of the window.
        let old = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let window = GetForegroundWindow();
        let shot = crate::foreground::describe(window).map(|focus| {
            let (mut area, mut corner) = (RECT::default(), POINT::default());
            let is_known = GetClientRect(window, &mut area) != 0 && ClientToScreen(window, &mut corner) != 0;
            let (width, height) = (area.right, area.bottom);
            let picture = (is_known && width > 0 && height > 0).then(|| {
                [Source::Screen(corner), Source::Window(window)]
                    .into_iter()
                    .filter_map(|source| copy(source, width, height))
                    .find(|picture| !is_blank(picture))
            });
            Shot { focus, picture: picture.flatten() }
        });
        SetThreadDpiAwarenessContext(old);
        shot
    }
}

#[cfg(windows)]
enum Source {
    Screen(windows_sys::Win32::Foundation::POINT),
    Window(windows_sys::Win32::Foundation::HWND),
}

/// # Safety
/// The window of the source must come from Windows.
#[cfg(windows)]
unsafe fn copy(source: Source, width: i32, height: i32) -> Option<RgbImage> {
    use std::ptr::null_mut;

    use windows_sys::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC, GetDIBits, ReleaseDC, SelectObject,
        BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, SRCCOPY,
    };
    use windows_sys::Win32::Storage::Xps::{PrintWindow, PW_CLIENTONLY};

    /// Also copies what the graphics card draws. The bindings do not have its name.
    const PW_RENDERFULLCONTENT: u32 = 2;

    let screen = GetDC(null_mut());
    let memory = CreateCompatibleDC(screen);
    let bitmap = CreateCompatibleBitmap(screen, width, height);
    let old = SelectObject(memory, bitmap);
    let is_copied = match source {
        Source::Screen(corner) => BitBlt(memory, 0, 0, width, height, screen, corner.x, corner.y, SRCCOPY) != 0,
        Source::Window(window) => PrintWindow(window, memory, PW_CLIENTONLY | PW_RENDERFULLCONTENT) != 0,
    };
    SelectObject(memory, old);
    let mut info = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: width,
            // A negative height puts the first line at the top.
            biHeight: -height,
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB,
            ..Default::default()
        },
        ..Default::default()
    };
    let mut pixels = vec![0u8; width as usize * height as usize * 4];
    let lines = GetDIBits(memory, bitmap, 0, height as u32, pixels.as_mut_ptr().cast(), &mut info, DIB_RGB_COLORS);
    DeleteObject(bitmap);
    DeleteDC(memory);
    ReleaseDC(null_mut(), screen);
    if !is_copied || lines != height {
        return None;
    }
    let colors = pixels.as_chunks::<4>().0.iter().flat_map(|pixel| [pixel[2], pixel[1], pixel[0]]).collect();
    RgbImage::from_raw(width as u32, height as u32, colors)
}

/// A short sound, because a message on the screen would be in the next picture.
pub fn beep() {
    #[cfg(windows)]
    // SAFETY: The call has no pointers.
    unsafe {
        use windows_sys::Win32::System::Diagnostics::Debug::MessageBeep;
        MessageBeep(windows_sys::Win32::UI::WindowsAndMessaging::MB_ICONASTERISK);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_a_picture_of_one_color() {
        let mut picture = RgbImage::from_pixel(40, 30, image::Rgb([0, 0, 0]));
        assert!(is_blank(&picture));
        picture.put_pixel(20, 20, image::Rgb([3, 3, 3]));
        assert!(is_blank(&picture));
        picture.put_pixel(20, 20, image::Rgb([200, 0, 0]));
        assert!(!is_blank(&picture));
        assert_eq!(image::guess_format(&jpeg(&picture).unwrap()).unwrap(), image::ImageFormat::Jpeg);
    }

    /// Reads the real screen and keeps nothing, so run it by hand:
    /// `cargo test captures_the_focused_window -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn captures_the_focused_window() {
        let shot = capture().expect("no window has the focus");
        let picture = shot.picture.expect("the picture has one color");
        println!("{} x {}", picture.width(), picture.height());
    }
}
