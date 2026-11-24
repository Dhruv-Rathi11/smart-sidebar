use windows::Win32::UI::Shell::{
    SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE,
    QUNS_RUNNING_D3D_FULL_SCREEN, QUERY_USER_NOTIFICATION_STATE,
};

/// Checks if a fullscreen application, video, game, or presentation is active.
/// Uses Windows Shell SHQueryUserNotificationState.
///
/// NOTE: Certain borderless-windowed players or non-standard overlay video players
/// may not always report QUNS_RUNNING_D3D_FULL_SCREEN depending on Windows version.
/// TODO: In production, supplement this with GetForegroundWindow() rect == GetMonitorInfo() rect check.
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
