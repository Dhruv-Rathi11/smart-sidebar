pub mod config;
pub mod hotedge;
pub mod media;
pub mod oauth;
pub mod scheduler;
pub mod shortcuts;
pub mod sound;
pub mod storage;
pub mod tray;
pub mod util;

use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use std::time::Duration;
use tauri::{Emitter, Manager, State, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
use tauri_plugin_log::{Target, TargetKind, RotationStrategy};

use hotedge::{init_window_styles, HotEdgeController};
use media::{MediaController, MediaState};
use scheduler::SchedulerManager;
use sound::SoundManager;
use storage::StorageManager;
use tray::setup_tray;

pub struct AppState {
    pub hot_edge: Arc<HotEdgeController>,
    pub storage: Arc<StorageManager>,
    pub scheduler: Arc<SchedulerManager>,
}

#[tauri::command]
fn get_current_media() -> Option<MediaState> {
    let now_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64;
    MediaController::get_active_media(now_ms)
}

#[tauri::command]
fn media_toggle() {
    MediaController::toggle();
}

#[tauri::command]
fn media_play() {
    MediaController::play();
}

#[tauri::command]
fn media_pause() {
    MediaController::pause();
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
fn media_seek(position_sec: f64) {
    MediaController::seek(position_sec);
}

#[tauri::command]
fn toggle_bar(state: State<AppState>) {
    state.hot_edge.toggle();
}

#[tauri::command]
fn force_show_bar(state: State<AppState>) {
    state.hot_edge.set_visible(true);
}

#[tauri::command]
async fn storage_get(key: String, state: State<'_, AppState>) -> Result<Option<serde_json::Value>, String> {
    Ok(state.storage.get(&key).await)
}

#[tauri::command]
async fn storage_set(key: String, value: serde_json::Value, state: State<'_, AppState>) -> Result<(), String> {
    state.storage.set(key, value).await;
    Ok(())
}

#[tauri::command]
async fn storage_remove(key: String, state: State<'_, AppState>) -> Result<(), String> {
    state.storage.remove(&key).await;
    Ok(())
}

#[tauri::command]
async fn scheduler_schedule_at(
    window: WebviewWindow,
    id: String,
    when_ms: u64,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.scheduler.schedule_at(window, id, when_ms).await;
    Ok(())
}

#[tauri::command]
async fn scheduler_cancel(id: String, state: State<'_, AppState>) -> Result<(), String> {
    state.scheduler.cancel(&id).await;
    Ok(())
}

#[tauri::command]
fn sound_play(name: String) {
    if name == "ding" {
        SoundManager::play_ding();
    }
}

#[tauri::command]
async fn oauth_listen(port: u16) -> Result<String, String> {
    oauth::OAuthLoopback::listen_for_code(port).await
}

pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::new()
                .targets([Target::new(TargetKind::LogDir {
                    file_name: Some("slimbar".into()),
                })])
                .rotation_strategy(RotationStrategy::KeepSome {
                    max_files: 3,
                    max_file_size: 5 * 1024 * 1024,
                })
                .build(),
        )
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--autostart"]),
        ))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let window = app.get_webview_window("bar").expect("bar window not found");

            init_window_styles(&window);

            let is_open = Arc::new(AtomicBool::new(false));
            let hot_edge = Arc::new(HotEdgeController::new(window.clone(), is_open.clone()));

            hot_edge.set_visible(false);

            // Alt+S global shortcut
            let hot_edge_for_shortcut = hot_edge.clone();
            let alt_s = "Alt+S".parse::<Shortcut>().expect("Failed to parse Alt+S shortcut");
            let _ = app
                .global_shortcut()
                .on_shortcut(alt_s, move |_app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        hot_edge_for_shortcut.toggle();
                    }
                });

            // Start hot edge cursor polling loop
            hot_edge.clone().start_polling();

            // Setup system tray
            let _ = setup_tray(app.handle());

            // Media polling loop: emits media://changed whenever state updates
            let window_for_media = window.clone();
            std::thread::spawn(move || {
                let mut last_title: Option<String> = None;
                let mut last_playing = false;

                loop {
                    std::thread::sleep(Duration::from_millis(500));
                    let now_ms = std::time::SystemTime::now()
                        .duration_since(std::time::UNIX_EPOCH)
                        .unwrap_or_default()
                        .as_millis() as u64;

                    if let Some(current) = MediaController::get_active_media(now_ms) {
                        if current.title != last_title || current.playing != last_playing {
                            last_title = current.title.clone();
                            last_playing = current.playing;
                            let _ = window_for_media.emit("media://changed", current);
                        }
                    }
                }
            });

            let storage = Arc::new(StorageManager::new());
            let scheduler = Arc::new(SchedulerManager::new());

            app.manage(AppState {
                hot_edge,
                storage,
                scheduler,
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_current_media,
            media_toggle,
            media_play,
            media_pause,
            media_next,
            media_prev,
            media_seek,
            toggle_bar,
            force_show_bar,
            storage_get,
            storage_set,
            storage_remove,
            scheduler_schedule_at,
            scheduler_cancel,
            sound_play,
            oauth_listen
        ])
        .run(tauri::generate_context!())
        .expect("error while running SlimBar desktop application");
}
