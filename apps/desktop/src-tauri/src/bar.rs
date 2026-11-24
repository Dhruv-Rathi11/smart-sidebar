use tauri::WebviewWindow;
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::WindowsAndMessaging::{
    GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, HWND_TOPMOST,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, WS_EX_NOACTIVATE,
    WS_EX_TRANSPARENT,
};

/// Configures the HWND with Win32 extended styles:
/// - WS_EX_NOACTIVATE: Ensures the window never steals focus from the user's active app.
pub fn init_window_styles(window: &WebviewWindow) {
    if let Ok(raw_hwnd) = window.hwnd() {
        unsafe {
            let hwnd = HWND(raw_hwnd.0 as _);
            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            // Ensure WS_EX_NOACTIVATE is set
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex_style | WS_EX_NOACTIVATE.0 as isize);
        }
    }
}

/// Sets click-through mode for the window.
/// When click_through is true, the window completely ignores cursor events,
/// letting clicks pass directly through to underlying title-bar buttons (close, minimize, tabs).
pub fn set_click_through(window: &WebviewWindow, click_through: bool) {
    // 1. Tauri's native cursor events toggle
    let _ = window.set_ignore_cursor_events(click_through);

    // 2. Win32 WS_EX_TRANSPARENT extended style for guaranteed transparency to mouse hit-testing
    if let Ok(raw_hwnd) = window.hwnd() {
        unsafe {
            let hwnd = HWND(raw_hwnd.0 as _);
            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let new_style = if click_through {
                ex_style | (WS_EX_TRANSPARENT.0 as isize)
            } else {
                ex_style & !(WS_EX_TRANSPARENT.0 as isize)
            };
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, new_style);
        }
    }
}

/// Shows the window at the top of the monitor without taking focus.
pub fn show_without_activate(window: &WebviewWindow) {
    if let Ok(raw_hwnd) = window.hwnd() {
        unsafe {
            let hwnd = HWND(raw_hwnd.0 as _);
            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        }
    }
}
