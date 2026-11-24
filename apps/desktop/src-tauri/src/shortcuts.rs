use tauri::AppHandle;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

pub struct ShortcutsManager;

impl ShortcutsManager {
    pub fn register_shortcut<F>(app: &AppHandle, accelerator: &str, handler: F) -> Result<(), String>
    where
        F: Fn() + Send + Sync + 'static,
    {
        let shortcut = accelerator
            .parse::<Shortcut>()
            .map_err(|e| format!("Invalid shortcut accelerator {}: {:?}", accelerator, e))?;

        let _ = app.global_shortcut().on_shortcut(shortcut, move |_app, _shortcut, event| {
            if event.state() == ShortcutState::Pressed {
                handler();
            }
        });

        Ok(())
    }
}
