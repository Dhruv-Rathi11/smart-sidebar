use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{Emitter, PhysicalPosition, PhysicalSize, WebviewWindow};
use windows::Win32::Foundation::POINT;
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;

use crate::bar::{set_click_through, show_without_activate};
use crate::config::CONFIG;
use crate::fullscreen::is_fullscreen_active;

pub struct HotEdgeController {
    window: WebviewWindow,
    is_open: Arc<AtomicBool>,
}

impl HotEdgeController {
    pub fn new(window: WebviewWindow, is_open: Arc<AtomicBool>) -> Self {
        Self { window, is_open }
    }

    /// Toggles the bar open or closed manually (e.g. from Alt+S shortcut)
    pub fn toggle(&self) {
        let currently_open = self.is_open.load(Ordering::SeqCst);
        self.set_visible(!currently_open);
    }

    /// Sets the visibility state of the bar, handling window styles and positioning
    pub fn set_visible(&self, visible: bool) {
        self.is_open.store(visible, Ordering::SeqCst);

        if visible {
            // Position on current monitor
            self.reposition_to_cursor_monitor();
            // Allow cursor interaction
            set_click_through(&self.window, false);
            // Show without stealing focus
            show_without_activate(&self.window);
        } else {
            // Click-through when collapsed/hidden
            set_click_through(&self.window, true);
        }

        // Notify frontend to trigger slide animation
        let _ = self.window.emit("bar:visibility", visible);
    }

    /// Positions the bar at the top-center of the monitor where the cursor is currently located
    pub fn reposition_to_cursor_monitor(&self) {
        unsafe {
            let mut pt = POINT::default();
            if GetCursorPos(&mut pt).is_ok() {
                let hmonitor = MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST);
                let mut mi = MONITORINFO {
                    cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                    ..Default::default()
                };

                if GetMonitorInfoW(hmonitor, &mut mi).as_bool() {
                    let scale = self.window.scale_factor().unwrap_or(1.0);
                    let physical_width = (CONFIG.window_width as f64 * scale) as i32;
                    let physical_height = (CONFIG.window_height as f64 * scale) as i32;

                    let monitor_width = mi.rcMonitor.right - mi.rcMonitor.left;
                    let center_x = mi.rcMonitor.left + (monitor_width - physical_width) / 2;
                    let top_y = mi.rcMonitor.top;

                    let _ = self.window.set_size(PhysicalSize::new(physical_width as u32, physical_height as u32));
                    let _ = self.window.set_position(PhysicalPosition::new(center_x, top_y));
                }
            }
        }
    }

    /// Starts the background hot-edge cursor polling loop (~60 ms)
    pub fn start_polling(self: Arc<Self>) {
        std::thread::spawn(move || {
            let mut dwell_start: Option<Instant> = None;
            let mut leave_start: Option<Instant> = None;

            loop {
                std::thread::sleep(Duration::from_millis(CONFIG.poll_interval_ms));

                let currently_open = self.is_open.load(Ordering::SeqCst);

                unsafe {
                    let mut pt = POINT::default();
                    if GetCursorPos(&mut pt).is_err() {
                        continue;
                    }

                    // Check if left mouse button is pressed (window drag suppression)
                    let lbutton_down = (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0;

                    let hmonitor = MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST);
                    let mut mi = MONITORINFO {
                        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                        ..Default::default()
                    };

                    if !GetMonitorInfoW(hmonitor, &mut mi).as_bool() {
                        continue;
                    }

                    let scale = self.window.scale_factor().unwrap_or(1.0);
                    let monitor_width = mi.rcMonitor.right - mi.rcMonitor.left;
                    let monitor_center_x = mi.rcMonitor.left + monitor_width / 2;

                    let physical_trigger_w = (CONFIG.trigger_width as f64 * scale) as i32;
                    let physical_trigger_h = (CONFIG.trigger_height as f64 * scale).max(2.0) as i32;

                    let trigger_left = monitor_center_x - physical_trigger_w / 2;
                    let trigger_right = monitor_center_x + physical_trigger_w / 2;
                    let trigger_top = mi.rcMonitor.top;
                    let trigger_bottom = mi.rcMonitor.top + physical_trigger_h;

                    let in_trigger_zone = pt.x >= trigger_left
                        && pt.x <= trigger_right
                        && pt.y >= trigger_top
                        && pt.y <= trigger_bottom;

                    let physical_bar_w = (CONFIG.window_width as f64 * scale) as i32;
                    let physical_bar_h = (CONFIG.window_height as f64 * scale) as i32;
                    let bar_left = monitor_center_x - physical_bar_w / 2;
                    let bar_right = monitor_center_x + physical_bar_w / 2;
                    let bar_top = mi.rcMonitor.top;
                    let bar_bottom = mi.rcMonitor.top + physical_bar_h;

                    let in_bar_rect = pt.x >= bar_left
                        && pt.x <= bar_right
                        && pt.y >= bar_top
                        && pt.y <= bar_bottom;

                    if !currently_open {
                        // Suppress if left button is down (dragging) or a fullscreen app is active
                        if lbutton_down || is_fullscreen_active() {
                            dwell_start = None;
                            continue;
                        }

                        if in_trigger_zone {
                            match dwell_start {
                                None => {
                                    dwell_start = Some(Instant::now());
                                }
                                Some(start) => {
                                    if start.elapsed() >= Duration::from_millis(CONFIG.dwell_time_ms) {
                                        // Dwell threshold met! Open bar
                                        dwell_start = None;
                                        self.set_visible(true);
                                    }
                                }
                            }
                        } else {
                            dwell_start = None;
                        }
                    } else {
                        // Bar is currently open
                        dwell_start = None;

                        if in_bar_rect || in_trigger_zone {
                            // Reset leave timer when cursor is within bar
                            leave_start = None;
                        } else {
                            match leave_start {
                                None => {
                                    leave_start = Some(Instant::now());
                                }
                                Some(start) => {
                                    if start.elapsed() >= Duration::from_millis(CONFIG.leave_delay_ms) {
                                        // Left bar for >= 400ms: close bar
                                        leave_start = None;
                                        self.set_visible(false);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        });
    }
}
