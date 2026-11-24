/// Sound player for alarms and notifications.
/// Can emit sound events or play system audio.
pub struct SoundManager;

impl SoundManager {
    pub fn play_ding() {
        // Safe Ding: Windows Beep or fallback
        #[cfg(target_os = "windows")]
        unsafe {
            let _ = windows::Win32::System::Diagnostics::Debug::MessageBeep(
                windows::Win32::UI::WindowsAndMessaging::MB_OK,
            );
        }
    }
}
