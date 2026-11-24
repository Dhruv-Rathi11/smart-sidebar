use std::collections::HashMap;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
use tokio::sync::Mutex;

pub struct ShortcutsManager {
    registered: Arc<Mutex<HashMap<String, Shortcut>>>,
}

impl ShortcutsManager {
    pub fn new() -> Self {
        Self {
            registered: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub async fn register(
        &self,
        app: &AppHandle,
        action: String,
        accelerator: &str,
    ) -> Result<(), String> {
        let shortcut = accelerator
            .parse::<Shortcut>()
            .map_err(|e| format!("Invalid shortcut accelerator '{}': {:?}", accelerator, e))?;

        let app_handle = app.clone();
        let act = action.clone();

        let mut map = self.registered.lock().await;

        // Unregister previous if exists
        if let Some(prev) = map.remove(&action) {
            let _ = app.global_shortcut().unregister(prev);
        }

        app.global_shortcut()
            .on_shortcut(shortcut, move |_app, _shortcut, event| {
                if event.state() == ShortcutState::Pressed {
                    let _ = app_handle.emit("shortcut://triggered", &act);
                }
            })
            .map_err(|e| format!("Shortcut registration conflict or error: {:?}", e))?;

        map.insert(action, shortcut);
        Ok(())
    }

    pub async fn unregister(&self, app: &AppHandle, action: &str) -> Result<(), String> {
        let mut map = self.registered.lock().await;
        if let Some(s) = map.remove(action) {
            let _ = app.global_shortcut().unregister(s);
        }
        Ok(())
    }
}
