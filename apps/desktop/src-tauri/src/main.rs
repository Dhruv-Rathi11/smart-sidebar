// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bar;
mod config;
mod edge;
mod fullscreen;
mod media;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{Emitter, Manager, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use bar::init_window_styles;
use edge::HotEdgeController;
use media::{MediaController, MediaPayload};

struct AppState {
    hot_edge: Arc<HotEdgeController>,
}

#[tauri::command]
fn get_current_media() -> MediaPayload {
    MediaController::get_current_media()
}

#[tauri::command]
fn media_play_pause() {
    MediaController::play_pause();
}

#[tauri::command]
fn media_next() {
    MediaController::next();
}

#[tauri::command]
fn media_prev() {
    MediaController::previous();
}

#[tauri::command]
fn toggle_bar(state: State<AppState>) {
    state.hot_edge.toggle();
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            let window = app.get_webview_window("main").expect("main window not found");

            // 1. Configure Win32 styles (WS_EX_NOACTIVATE and initial click-through state)
            init_window_styles(&window);

            let is_open = Arc::new(AtomicBool::new(false));
            let hot_edge = Arc::new(HotEdgeController::new(window.clone(), is_open.clone()));

            // 2. Set initial state: hidden & click-through
            hot_edge.set_visible(false);

            // 3. Register global shortcut Alt+S
            let hot_edge_for_shortcut = hot_edge.clone();
            let alt_s = "Alt+S".parse::<Shortcut>().expect("Failed to parse Alt+S shortcut");
            let _ = app.global_shortcut().on_shortcut(alt_s, move |_app, _shortcut, event| {
                if event.state() == ShortcutState::Pressed {
                    hot_edge_for_shortcut.toggle();
                }
            });

            // 4. Start hot-edge background polling (~60ms)
            hot_edge.clone().start_polling();

            // 5. Start background media polling thread (detects song/play/pause changes)
            let window_for_media = window.clone();
            std::thread::spawn(move || {
                let mut last_title = String::new();
                let mut last_playing = false;

                loop {
                    std::thread::sleep(Duration::from_millis(500));
                    let current = MediaController::get_current_media();

                    if current.title != last_title || current.is_playing != last_playing {
                        last_title = current.title.clone();
                        last_playing = current.is_playing;
                        let _ = window_for_media.emit("media:update", current);
                    }
                }
            });

            // 6. Manage state for commands
            app.manage(AppState { hot_edge });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_current_media,
            media_play_pause,
            media_next,
            media_prev,
            toggle_bar,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
