use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager};

pub fn setup_tray(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let show_bar = MenuItem::with_id(app, "show_bar", "Show Bar (Alt+S)", true, None::<&str>)?;
    let open_settings = MenuItem::with_id(app, "open_settings", "Settings", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit SlimBar", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&show_bar, &open_settings, &quit])?;

    let _tray = TrayIconBuilder::new()
        .menu(&menu)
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

    Ok(())
}
