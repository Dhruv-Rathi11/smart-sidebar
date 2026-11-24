pub struct SoundManager;

impl SoundManager {
    /// Plays the ding chime natively from Rust, respecting the soundEnabled setting.
    pub fn play_ding(sound_enabled: bool) {
        if !sound_enabled {
            return;
        }

        #[cfg(target_os = "windows")]
        unsafe {
            // Windows native notification chime (SystemAsterisk / MB_ICONASTERISK)
            let _ = windows::Win32::System::Diagnostics::Debug::MessageBeep(
                windows::Win32::UI::WindowsAndMessaging::MB_ICONASTERISK,
            );
        }
    }
}
