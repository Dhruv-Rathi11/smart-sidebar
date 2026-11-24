use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{Emitter, PhysicalPosition, PhysicalSize, WebviewWindow};
use windows::Win32::Foundation::{HWND, POINT};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
use windows::Win32::UI::Shell::{
    SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE,
    QUNS_RUNNING_D3D_FULL_SCREEN, QUERY_USER_NOTIFICATION_STATE,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetCursorPos, GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, HWND_TOPMOST,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, WS_EX_NOACTIVATE, WS_EX_TRANSPARENT,
};

use crate::config::{BarConfig, CONFIG};

// ============================================================================
// PURE STATE MACHINE
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HotEdgeState {
    Hidden,
    Arming { started_at_ms: u64 },
    Visible,
    Leaving { started_at_ms: u64 },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HotEdgeEvent {
    Tick {
        now_ms: u64,
        in_trigger: bool,
        in_bar: bool,
        lbutton_down: bool,
        fullscreen: bool,
    },
    Toggle,
    ForceShow,
    ForceHide,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HotEdgeAction {
    Show,
    Hide,
    Leaving,
    StayVisible,
}

pub fn step_state(
    state: HotEdgeState,
    event: HotEdgeEvent,
    config: &BarConfig,
) -> (HotEdgeState, Option<HotEdgeAction>) {
    match event {
        HotEdgeEvent::ForceShow => (HotEdgeState::Visible, Some(HotEdgeAction::Show)),
        HotEdgeEvent::ForceHide => (HotEdgeState::Hidden, Some(HotEdgeAction::Hide)),
        HotEdgeEvent::Toggle => match state {
            HotEdgeState::Hidden | HotEdgeState::Arming { .. } => {
                (HotEdgeState::Visible, Some(HotEdgeAction::Show))
            }
            HotEdgeState::Visible | HotEdgeState::Leaving { .. } => {
                (HotEdgeState::Hidden, Some(HotEdgeAction::Hide))
            }
        },
        HotEdgeEvent::Tick {
            now_ms,
            in_trigger,
            in_bar,
            lbutton_down,
            fullscreen,
        } => {
            // Fullscreen or dragging suppresses reveal
            if lbutton_down || fullscreen {
                return match state {
                    HotEdgeState::Arming { .. } => (HotEdgeState::Hidden, None),
                    _ => (state, None),
                };
            }

            match state {
                HotEdgeState::Hidden => {
                    if in_trigger {
                        (HotEdgeState::Arming { started_at_ms: now_ms }, None)
                    } else {
                        (HotEdgeState::Hidden, None)
                    }
                }
                HotEdgeState::Arming { started_at_ms } => {
                    if !in_trigger {
                        (HotEdgeState::Hidden, None)
                    } else if now_ms.saturating_sub(started_at_ms) >= config.dwell_time_ms {
                        (HotEdgeState::Visible, Some(HotEdgeAction::Show))
                    } else {
                        (HotEdgeState::Arming { started_at_ms }, None)
                    }
                }
                HotEdgeState::Visible => {
                    if !in_bar {
                        (
                            HotEdgeState::Leaving { started_at_ms: now_ms },
                            Some(HotEdgeAction::Leaving),
                        )
                    } else {
                        (HotEdgeState::Visible, None)
                    }
                }
                HotEdgeState::Leaving { started_at_ms } => {
                    if in_bar {
                        (HotEdgeState::Visible, Some(HotEdgeAction::StayVisible))
                    } else if now_ms.saturating_sub(started_at_ms) >= config.leave_delay_ms {
                        (HotEdgeState::Hidden, Some(HotEdgeAction::Hide))
                    } else {
                        (HotEdgeState::Leaving { started_at_ms }, None)
                    }
                }
            }
        }
    }
}

// ============================================================================
// WIN32 RUNTIME INTEGRATION
// ============================================================================

pub struct HotEdgeController {
    window: WebviewWindow,
    is_open: Arc<AtomicBool>,
}

impl HotEdgeController {
    pub fn new(window: WebviewWindow, is_open: Arc<AtomicBool>) -> Self {
        Self { window, is_open }
    }

    pub fn toggle(&self) {
        let currently_open = self.is_open.load(Ordering::SeqCst);
        self.set_visible(!currently_open);
    }

    pub fn set_visible(&self, visible: bool) {
        self.is_open.store(visible, Ordering::SeqCst);

        if visible {
            self.reposition_to_cursor_monitor();
            set_click_through(&self.window, false);
            show_without_activate(&self.window);
            let _ = self.window.emit("bar://state", serde_json::json!({ "state": "visible" }));
        } else {
            set_click_through(&self.window, true);
            let _ = self.window.emit("bar://state", serde_json::json!({ "state": "hidden" }));
        }
    }

    pub fn set_leaving(&self) {
        let _ = self.window.emit("bar://state", serde_json::json!({ "state": "leaving" }));
    }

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

                    let _ = self
                        .window
                        .set_size(PhysicalSize::new(physical_width as u32, physical_height as u32));
                    let _ = self
                        .window
                        .set_position(PhysicalPosition::new(center_x, top_y));
                }
            }
        }
    }

    pub fn start_polling(self: Arc<Self>) {
        std::thread::spawn(move || {
            let mut current_state = HotEdgeState::Hidden;
            let start_time = Instant::now();

            loop {
                std::thread::sleep(Duration::from_millis(CONFIG.poll_interval_ms));

                let now_ms = start_time.elapsed().as_millis() as u64;

                unsafe {
                    let mut pt = POINT::default();
                    if GetCursorPos(&mut pt).is_err() {
                        continue;
                    }

                    let lbutton_down = (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0;
                    let fullscreen = is_fullscreen_active();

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

                    let in_trigger = pt.x >= trigger_left
                        && pt.x <= trigger_right
                        && pt.y >= trigger_top
                        && pt.y <= trigger_bottom;

                    let physical_bar_w = (CONFIG.window_width as f64 * scale) as i32;
                    let physical_bar_h = (CONFIG.window_height as f64 * scale) as i32;
                    let bar_left = monitor_center_x - physical_bar_w / 2;
                    let bar_right = monitor_center_x + physical_bar_w / 2;
                    let bar_top = mi.rcMonitor.top;
                    let bar_bottom = mi.rcMonitor.top + physical_bar_h;

                    let in_bar = pt.x >= bar_left
                        && pt.x <= bar_right
                        && pt.y >= bar_top
                        && pt.y <= bar_bottom;

                    let (new_state, action) = step_state(
                        current_state,
                        HotEdgeEvent::Tick {
                            now_ms,
                            in_trigger,
                            in_bar,
                            lbutton_down,
                            fullscreen,
                        },
                        &CONFIG,
                    );

                    current_state = new_state;

                    if let Some(act) = action {
                        match act {
                            HotEdgeAction::Show => {
                                self.set_visible(true);
                            }
                            HotEdgeAction::Hide => {
                                self.set_visible(false);
                            }
                            HotEdgeAction::Leaving => {
                                self.set_leaving();
                            }
                            HotEdgeAction::StayVisible => {
                                let _ = self.window.emit(
                                    "bar://state",
                                    serde_json::json!({ "state": "visible" }),
                                );
                            }
                        }
                    }
                }
            }
        });
    }
}

pub fn init_window_styles(window: &WebviewWindow) {
    if let Ok(raw_hwnd) = window.hwnd() {
        unsafe {
            let hwnd = HWND(raw_hwnd.0 as _);
            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex_style | WS_EX_NOACTIVATE.0 as isize);
        }
    }
}

pub fn set_click_through(window: &WebviewWindow, click_through: bool) {
    let _ = window.set_ignore_cursor_events(click_through);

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

pub fn is_fullscreen_active() -> bool {
    unsafe {
        let mut state: QUERY_USER_NOTIFICATION_STATE = QUERY_USER_NOTIFICATION_STATE(0);
        if SHQueryUserNotificationState(&mut state).is_ok() {
            match state {
                QUNS_RUNNING_D3D_FULL_SCREEN | QUNS_BUSY | QUNS_PRESENTATION_MODE => true,
                _ => false,
            }
        } else {
            false
        }
    }
}

// ============================================================================
// UNIT TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    fn test_config() -> BarConfig {
        BarConfig {
            window_width: 380,
            window_height: 72,
            trigger_width: 400,
            trigger_height: 2,
            dwell_time_ms: 200,
            leave_delay_ms: 400,
            animation_ms: 180,
            poll_interval_ms: 60,
        }
    }

    #[test]
    fn test_hidden_to_arming_on_trigger() {
        let cfg = test_config();
        let (state, action) = step_state(
            HotEdgeState::Hidden,
            HotEdgeEvent::Tick {
                now_ms: 1000,
                in_trigger: true,
                in_bar: false,
                lbutton_down: false,
                fullscreen: false,
            },
            &cfg,
        );
        assert_eq!(state, HotEdgeState::Arming { started_at_ms: 1000 });
        assert_eq!(action, None);
    }

    #[test]
    fn test_arming_dwell_completes_to_visible() {
        let cfg = test_config();
        let initial = HotEdgeState::Arming { started_at_ms: 1000 };

        // 100ms elapsed (< 200ms)
        let (state, action) = step_state(
            initial,
            HotEdgeEvent::Tick {
                now_ms: 1100,
                in_trigger: true,
                in_bar: false,
                lbutton_down: false,
                fullscreen: false,
            },
            &cfg,
        );
        assert_eq!(state, HotEdgeState::Arming { started_at_ms: 1000 });
        assert_eq!(action, None);

        // 200ms elapsed (>= 200ms)
        let (state2, action2) = step_state(
            initial,
            HotEdgeEvent::Tick {
                now_ms: 1200,
                in_trigger: true,
                in_bar: false,
                lbutton_down: false,
                fullscreen: false,
            },
            &cfg,
        );
        assert_eq!(state2, HotEdgeState::Visible);
        assert_eq!(action2, Some(HotEdgeAction::Show));
    }

    #[test]
    fn test_arming_aborts_when_cursor_leaves_trigger() {
        let cfg = test_config();
        let initial = HotEdgeState::Arming { started_at_ms: 1000 };

        let (state, action) = step_state(
            initial,
            HotEdgeEvent::Tick {
                now_ms: 1050,
                in_trigger: false,
                in_bar: false,
                lbutton_down: false,
                fullscreen: false,
            },
            &cfg,
        );
        assert_eq!(state, HotEdgeState::Hidden);
        assert_eq!(action, None);
    }

    #[test]
    fn test_suppression_on_lbutton_or_fullscreen() {
        let cfg = test_config();

        // Mouse button held down suppresses arming
        let (state1, _) = step_state(
            HotEdgeState::Hidden,
            HotEdgeEvent::Tick {
                now_ms: 1000,
                in_trigger: true,
                in_bar: false,
                lbutton_down: true,
                fullscreen: false,
            },
            &cfg,
        );
        assert_eq!(state1, HotEdgeState::Hidden);

        // Fullscreen active cancels arming
        let (state2, _) = step_state(
            HotEdgeState::Arming { started_at_ms: 1000 },
            HotEdgeEvent::Tick {
                now_ms: 1100,
                in_trigger: true,
                in_bar: false,
                lbutton_down: false,
                fullscreen: true,
            },
            &cfg,
        );
        assert_eq!(state2, HotEdgeState::Hidden);
    }

    #[test]
    fn test_visible_leaves_and_delays_to_hidden() {
        let cfg = test_config();

        // Cursor leaves bar
        let (state1, act1) = step_state(
            HotEdgeState::Visible,
            HotEdgeEvent::Tick {
                now_ms: 2000,
                in_trigger: false,
                in_bar: false,
                lbutton_down: false,
                fullscreen: false,
            },
            &cfg,
        );
        assert_eq!(state1, HotEdgeState::Leaving { started_at_ms: 2000 });
        assert_eq!(act1, Some(HotEdgeAction::Leaving));

        // Cursor returns to bar before delay expires -> back to Visible
        let (state_back, act_back) = step_state(
            state1,
            HotEdgeEvent::Tick {
                now_ms: 2200,
                in_trigger: false,
                in_bar: true,
                lbutton_down: false,
                fullscreen: false,
            },
            &cfg,
        );
        assert_eq!(state_back, HotEdgeState::Visible);
        assert_eq!(act_back, Some(HotEdgeAction::StayVisible));

        // Delay expires (400ms) -> transitions to Hidden
        let (state_hide, act_hide) = step_state(
            state1,
            HotEdgeEvent::Tick {
                now_ms: 2400,
                in_trigger: false,
                in_bar: false,
                lbutton_down: false,
                fullscreen: false,
            },
            &cfg,
        );
        assert_eq!(state_hide, HotEdgeState::Hidden);
        assert_eq!(act_hide, Some(HotEdgeAction::Hide));
    }

    #[test]
    fn test_toggle_event() {
        let cfg = test_config();

        let (s1, a1) = step_state(HotEdgeState::Hidden, HotEdgeEvent::Toggle, &cfg);
        assert_eq!(s1, HotEdgeState::Visible);
        assert_eq!(a1, Some(HotEdgeAction::Show));

        let (s2, a2) = step_state(HotEdgeState::Visible, HotEdgeEvent::Toggle, &cfg);
        assert_eq!(s2, HotEdgeState::Hidden);
        assert_eq!(a2, Some(HotEdgeAction::Hide));
    }
}
