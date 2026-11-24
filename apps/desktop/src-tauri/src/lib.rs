pub mod config;
pub mod hotedge;
pub mod media;
pub mod oauth;
pub mod scheduler;
pub mod secrets;
pub mod shortcuts;
pub mod sound;
pub mod storage;
pub mod tray;
pub mod util;

use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use std::time::Duration;
use tauri::tray::TrayIcon;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
use tauri_plugin_log::{RotationStrategy, Target, TargetKind};
use tokio::sync::Mutex;

use hotedge::{init_window_styles, HotEdgeController};
use media::{MediaController, MediaState};
use oauth::{OAuthLoopback, PkceChallenge};
use scheduler::SchedulerManager;
use secrets::SecretsManager;
use shortcuts::ShortcutsManager;
use sound::SoundManager;
use storage::StorageManager;
use tray::{setup_tray, update_tray_tooltip};

pub struct AppState {
    pub hot_edge: Arc<HotEdgeController>,
    pub storage: Arc<StorageManager>,
    pub scheduler: Arc<SchedulerManager>,
    pub shortcuts: Arc<ShortcutsManager>,
    pub tray: Arc<Mutex<Option<TrayIcon>>>,
}

#[tauri::command]
fn get_current_media() -> Option<MediaState> {
    let now_ms = scheduler::SchedulerManager::current_time_ms();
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
    state.storage.set(key, value).await
}

#[tauri::command]
async fn storage_remove(key: String, state: State<'_, AppState>) -> Result<(), String> {
    state.storage.remove(&key).await
}

#[tauri::command]
async fn storage_wipe_all(state: State<'_, AppState>) -> Result<(), String> {
    state.storage.wipe_all_data().await
}

#[tauri::command]
async fn storage_export_all(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    state.storage.export_all_data().await
}

#[tauri::command]
fn secret_get(key: String) -> Result<Option<String>, String> {
    Ok(SecretsManager::get(&key))
}

#[tauri::command]
fn secret_set(key: String, value: String) -> Result<(), String> {
    SecretsManager::set(&key, &value)
}

#[tauri::command]
fn secret_remove(key: String) -> Result<(), String> {
    SecretsManager::remove(&key)
}

#[tauri::command]
fn secret_wipe_all() -> Result<(), String> {
    SecretsManager::wipe_all()
}

#[tauri::command]
async fn scheduler_schedule_at(
    id: String,
    when_ms: u64,
    interval_ms: Option<u64>,
    job_type: Option<String>,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state
        .scheduler
        .schedule(
            id.clone(),
            when_ms,
            interval_ms,
            job_type.unwrap_or_else(|| id.clone()),
        )
        .await;
    Ok(())
}

#[tauri::command]
async fn scheduler_cancel(id: String, state: State<'_, AppState>) -> Result<(), String> {
    state.scheduler.cancel(&id).await;
    Ok(())
}

#[tauri::command]
fn sound_play(name: String, sound_enabled: Option<bool>) {
    if name == "ding" {
        SoundManager::play_ding(sound_enabled.unwrap_or(true));
    }
}

#[tauri::command]
fn oauth_generate_pkce() -> PkceChallenge {
    OAuthLoopback::generate_pkce()
}

#[tauri::command]
async fn oauth_listen(port: u16, state: String) -> Result<String, String> {
    OAuthLoopback::listen_for_code(port, state).await
}

#[tauri::command]
async fn shortcut_register(
    app: AppHandle,
    action: String,
    accelerator: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.shortcuts.register(&app, action, &accelerator).await
}

#[tauri::command]
async fn shortcut_unregister(
    app: AppHandle,
    action: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.shortcuts.unregister(&app, &action).await
}

#[tauri::command]
async fn update_tray_status(text: String, state: State<'_, AppState>) -> Result<(), String> {
    let guard = state.tray.lock().await;
    if let Some(ref tray) = *guard {
        update_tray_tooltip(tray, &text);
    }
    Ok(())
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
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(bar) = app.get_webview_window("bar") {
                let _ = bar.show();
                let _ = bar.set_focus();
            }
        }))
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
            let tray_icon = setup_tray(app.handle()).ok();
            let tray_lock = Arc::new(Mutex::new(tray_icon));

            // Media polling loop
            let window_for_media = window.clone();
            std::thread::spawn(move || {
                let mut last_title: Option<String> = None;
                let mut last_playing = false;

                loop {
                    std::thread::sleep(Duration::from_millis(500));
                    let now_ms = scheduler::SchedulerManager::current_time_ms();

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
            let storage_clone = storage.clone();
            let app_handle = app.handle().clone();
            tokio::spawn(async move {
                storage_clone.set_app_handle(app_handle).await;
            });

            let scheduler = Arc::new(SchedulerManager::new());
            let scheduler_clone = scheduler.clone();
            let app_handle2 = app.handle().clone();
            tokio::spawn(async move {
                scheduler_clone.init(app_handle2).await;
            });

            let shortcuts = Arc::new(ShortcutsManager::new());

            app.manage(AppState {
                hot_edge,
                storage,
                scheduler,
                shortcuts,
                tray: tray_lock,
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
            storage_wipe_all,
            storage_export_all,
            secret_get,
            secret_set,
            secret_remove,
            secret_wipe_all,
            scheduler_schedule_at,
            scheduler_cancel,
            sound_play,
            oauth_generate_pkce,
            oauth_listen,
            shortcut_register,
            shortcut_unregister,
            update_tray_status
        ])
        .run(tauri::generate_context!())
        .expect("error while running SlimBar desktop application");
}
