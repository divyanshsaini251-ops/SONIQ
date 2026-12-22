//! SONIQ native layer.
//!
//! Implemented: media/ (GSMTC media sessions and controls) and audio/
//! (WASAPI loopback capture, FFT analysis).
//! overlay/ (transparent lyrics overlay and full-screen lighting windows).
//! Not implemented yet, and registering no commands:
//!   system/, shortcuts/, storage/ - tray, hotkeys, startup, SQLite (Phase 5)

pub mod audio;
pub mod media;
pub mod overlay;

use audio::capture::AudioState;
use tauri::{Manager, State};

/// Application name, exposed for tests and future About screens.
pub fn app_name() -> &'static str {
    "SONIQ"
}

#[tauri::command]
async fn media_get_sessions() -> Result<Vec<media::MediaSession>, String> {
    tauri::async_runtime::spawn_blocking(media::get_sessions)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn media_control(
    app_id: String,
    action: media::MediaAction,
    position_sec: Option<f64>,
) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || media::control(&app_id, action, position_sec))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn audio_list_devices() -> Result<Vec<audio::AudioDevice>, String> {
    tauri::async_runtime::spawn_blocking(audio::capture::list_devices)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn audio_start(
    app: tauri::AppHandle,
    device: Option<String>,
) -> Result<audio::AudioStatus, String> {
    tauri::async_runtime::spawn_blocking(move || audio::capture::start(&app, device))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn audio_stop(app: tauri::AppHandle) -> Result<audio::AudioStatus, String> {
    tauri::async_runtime::spawn_blocking(move || audio::capture::stop(&app))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn audio_status(state: State<'_, AudioState>) -> audio::AudioStatus {
    audio::capture::status(&state)
}

#[tauri::command]
fn audio_set_config(state: State<'_, AudioState>, sensitivity: f32, smoothing: f32, fps: u32) {
    audio::capture::set_config(&state, sensitivity, smoothing, fps);
}

#[tauri::command]
fn overlay_list_monitors(app: tauri::AppHandle) -> Result<Vec<overlay::MonitorInfo>, String> {
    overlay::window::monitors(&app)
}

#[tauri::command]
async fn overlay_open(app: tauri::AppHandle, config: overlay::OverlayConfig) -> Result<(), String> {
    overlay::window::open_lyrics(&app, &config)
}

#[tauri::command]
async fn overlay_apply(
    app: tauri::AppHandle,
    config: overlay::OverlayConfig,
) -> Result<(), String> {
    overlay::window::apply_lyrics(&app, &config)
}

#[tauri::command]
async fn overlay_move_to_monitor(
    app: tauri::AppHandle,
    index: usize,
    width: u32,
    height: u32,
) -> Result<(), String> {
    overlay::window::move_lyrics_to_monitor(&app, index, width, height)
}

#[tauri::command]
async fn overlay_close(app: tauri::AppHandle) -> Result<(), String> {
    overlay::window::close_lyrics(&app)
}

#[tauri::command]
fn overlay_is_open(app: tauri::AppHandle) -> bool {
    overlay::window::is_lyrics_open(&app)
}

#[tauri::command]
async fn ambient_open(
    app: tauri::AppHandle,
    monitor_index: usize,
    always_on_top: bool,
) -> Result<(), String> {
    overlay::window::open_ambient(&app, monitor_index, always_on_top)
}

#[tauri::command]
async fn ambient_close(app: tauri::AppHandle) -> Result<(), String> {
    overlay::window::close_ambient(&app)
}

#[tauri::command]
fn ambient_is_open(app: tauri::AppHandle) -> bool {
    overlay::window::is_ambient_open(&app)
}

#[tauri::command]
async fn show_main_window(app: tauri::AppHandle) -> Result<(), String> {
    overlay::window::show_main(&app)
}

pub fn run() {
    tauri::Builder::default()
        .manage(AudioState::default())
        // The lighting window ignores the mouse, so it must not outlive the
        // dashboard until tray support gives you a way back to it.
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { .. } = event {
                    let _ = overlay::window::close_ambient(window.app_handle());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            media_get_sessions,
            media_control,
            audio_list_devices,
            audio_start,
            audio_stop,
            audio_status,
            audio_set_config,
            overlay_list_monitors,
            overlay_open,
            overlay_apply,
            overlay_move_to_monitor,
            overlay_close,
            overlay_is_open,
            show_main_window,
            ambient_open,
            ambient_close,
            ambient_is_open
        ])
        .run(tauri::generate_context!())
        .expect("error while running SONIQ");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_name_is_stable() {
        assert_eq!(app_name(), "SONIQ");
    }
}
