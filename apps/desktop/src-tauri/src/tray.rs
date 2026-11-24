use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

pub static HOT_EDGE_PAUSED: AtomicBool = AtomicBool::new(false);

pub fn setup_tray(app: &AppHandle) -> Result<TrayIcon, Box<dyn std::error::Error>> {
    let show_bar = MenuItem::with_id(app, "show_bar", "Open Bar", true, None::<&str>)?;
    let open_settings = MenuItem::with_id(app, "open_settings", "Settings", true, None::<&str>)?;
    let pause_1h = MenuItem::with_id(app, "pause_1h", "Pause hot-edge (1 hour)", true, None::<&str>)?;
    let pause_restart = MenuItem::with_id(app, "pause_restart", "Pause hot-edge (Until restart)", true, None::<&str>)?;
    let updates = MenuItem::with_id(app, "check_updates", "Check for Updates", true, None::<&str>)?;
    let about = MenuItem::with_id(app, "about", "About SlimBar", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit SlimBar", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &show_bar,
            &open_settings,
            &pause_1h,
            &pause_restart,
            &updates,
            &about,
            &quit,
        ],
    )?;

    let tray = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("SlimBar (Idle)")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show_bar" => {
                if let Some(bar) = app.get_webview_window("bar") {
                    let _ = bar.show();
                    let _ = bar.set_focus();
                }
            }
            "open_settings" => {
                if let Some(settings) = app.get_webview_window("settings") {
                    let _ = settings.show();
                    let _ = settings.set_focus();
                }
            }
            "pause_1h" => {
                HOT_EDGE_PAUSED.store(true, Ordering::SeqCst);
                let _ = app.emit("tray://pause-hotedge", 3600);
            }
            "pause_restart" => {
                HOT_EDGE_PAUSED.store(true, Ordering::SeqCst);
                let _ = app.emit("tray://pause-hotedge", -1);
            }
            "check_updates" => {
                let _ = app.emit("tray://check-updates", ());
            }
            "about" => {
                if let Some(settings) = app.get_webview_window("settings") {
                    let _ = settings.show();
                    let _ = settings.set_focus();
                    let _ = app.emit("settings://navigate", "about");
                }
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(bar) = app.get_webview_window("bar") {
                    let _ = bar.show();
                    let _ = bar.set_focus();
                }
            }
        })
        .build(app)?;

    Ok(tray)
}

pub fn update_tray_tooltip(tray: &TrayIcon, tooltip: &str) {
    let _ = tray.set_tooltip(Some(tooltip));
}
