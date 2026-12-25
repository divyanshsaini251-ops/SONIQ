//! SONIQ native layer.
//!
//! Implemented: media/ (GSMTC media sessions and controls) and audio/
//! (WASAPI loopback capture, FFT analysis).
//! overlay/ (transparent lyrics overlay and full-screen lighting windows).
//! system/ (tray icon, close-to-tray, start minimized). Global shortcuts and
//! start-with-Windows use the official plugins and are driven by the UI.

pub mod audio;
pub mod media;
pub mod overlay;
pub mod system;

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
async fn media_get_artwork(app_id: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || media::artwork(&app_id))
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
async fn ambient_set_interactive(app: tauri::AppHandle, on: bool) -> Result<(), String> {
    overlay::window::set_ambient_interactive(&app, on)
}

#[tauri::command]
fn ambient_is_open(app: tauri::AppHandle) -> bool {
    overlay::window::is_ambient_open(&app)
}

#[tauri::command]
fn system_set_close_to_tray(state: State<'_, system::SystemState>, enabled: bool) {
    state.set_close_to_tray(enabled);
}

#[tauri::command]
async fn show_main_window(app: tauri::AppHandle) -> Result<(), String> {
    overlay::window::show_main(&app)
}

pub fn run() {
    tauri::Builder::default()
        // Must come first: a second launch just brings the running SONIQ forward.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            let _ = overlay::window::show_main(app);
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![system::MINIMIZED_ARG]),
        ))
        .manage(AudioState::default())
        .manage(system::SystemState::default())
        .setup(|app| {
            system::tray::create(app.handle())?;
            // The dashboard starts hidden so a sign-in launch can stay in the tray.
            if !system::started_minimized(std::env::args()) {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.state::<system::SystemState>().close_to_tray() {
                    // Overlays keep running; the tray brings the dashboard back.
                    api.prevent_close();
                    let _ = window.hide();
                } else {
                    window.app_handle().exit(0);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            media_get_sessions,
            media_control,
            media_get_artwork,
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
            system_set_close_to_tray,
            ambient_open,
            ambient_close,
            ambient_set_interactive,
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
