//! Tauri window management for the lyrics overlay.

use super::{
    pick_monitor, place_on_monitor, resolve_position, sanitize_size, MonitorInfo, OverlayConfig,
};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};

pub const LYRICS_LABEL: &str = "lyrics-overlay";
pub const AMBIENT_LABEL: &str = "ambient-overlay";
const MAIN_LABEL: &str = "main";

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

pub fn monitors(app: &AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let primary = app.primary_monitor().map_err(err)?;
    let list = app.available_monitors().map_err(err)?;
    Ok(list
        .iter()
        .enumerate()
        .map(|(index, m)| MonitorInfo {
            index,
            name: m
                .name()
                .map(|n| n.to_string())
                .unwrap_or_else(|| format!("Display {}", index + 1)),
            x: m.position().x,
            y: m.position().y,
            width: m.size().width,
            height: m.size().height,
            scale: m.scale_factor(),
            is_primary: primary
                .as_ref()
                .map(|p| p.position() == m.position() && p.size() == m.size())
                .unwrap_or(index == 0),
        })
        .collect())
}

fn apply_flags(win: &WebviewWindow, cfg: &OverlayConfig) -> Result<(), String> {
    win.set_always_on_top(cfg.always_on_top).map_err(err)?;
    win.set_ignore_cursor_events(cfg.click_through)
        .map_err(err)?;
    win.set_resizable(!cfg.locked).map_err(err)?;
    Ok(())
}

pub fn open_lyrics(app: &AppHandle, cfg: &OverlayConfig) -> Result<(), String> {
    let mons = monitors(app)?;
    let (w, h) = sanitize_size(cfg.width, cfg.height);
    let (x, y) = resolve_position(cfg, w, h, &mons);

    let win = match app.get_webview_window(LYRICS_LABEL) {
        Some(win) => win,
        None => {
            let win =
                WebviewWindowBuilder::new(app, LYRICS_LABEL, WebviewUrl::App("index.html".into()))
                    .title("SONIQ Lyrics")
                    .inner_size(f64::from(w), f64::from(h))
                    .decorations(false)
                    .transparent(true)
                    .shadow(false)
                    .always_on_top(cfg.always_on_top)
                    .skip_taskbar(true)
                    .resizable(!cfg.locked)
                    .focused(false)
                    .visible(false)
                    .build()
                    .map_err(err)?;
            let handle = app.clone();
            win.on_window_event(move |event| {
                if matches!(event, WindowEvent::Destroyed) {
                    let _ = handle.emit("overlay-state", false);
                }
            });
            win
        }
    };

    apply_flags(&win, cfg)?;
    win.set_size(PhysicalSize::new(w, h)).map_err(err)?;
    win.set_position(PhysicalPosition::new(x, y)).map_err(err)?;
    win.show().map_err(err)?;
    let _ = app.emit("overlay-state", true);
    Ok(())
}

/// Applies flags and size to an open overlay without moving it.
pub fn apply_lyrics(app: &AppHandle, cfg: &OverlayConfig) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(LYRICS_LABEL) {
        apply_flags(&win, cfg)?;
        let (w, h) = sanitize_size(cfg.width, cfg.height);
        win.set_size(PhysicalSize::new(w, h)).map_err(err)?;
    }
    Ok(())
}

pub fn move_lyrics_to_monitor(
    app: &AppHandle,
    index: usize,
    width: u32,
    height: u32,
) -> Result<(), String> {
    let mons = monitors(app)?;
    let monitor = mons
        .get(index)
        .ok_or_else(|| "That display is not available.".to_string())?;
    let win = app
        .get_webview_window(LYRICS_LABEL)
        .ok_or_else(|| "The lyrics overlay is not open.".to_string())?;
    let (w, h) = sanitize_size(width, height);
    let (x, y) = place_on_monitor(monitor, w, h);
    win.set_position(PhysicalPosition::new(x, y)).map_err(err)
}

pub fn close_lyrics(app: &AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(LYRICS_LABEL) {
        win.close().map_err(err)?;
    }
    Ok(())
}

pub fn is_lyrics_open(app: &AppHandle) -> bool {
    app.get_webview_window(LYRICS_LABEL).is_some()
}

/// Brings the dashboard back, recreating it if it was closed.
pub fn show_main(app: &AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(MAIN_LABEL) {
        let _ = win.unminimize();
        win.show().map_err(err)?;
        win.set_focus().map_err(err)?;
        return Ok(());
    }
    let cfg = app
        .config()
        .app
        .windows
        .first()
        .ok_or_else(|| "No dashboard window is configured.".to_string())?;
    WebviewWindowBuilder::from_config(app, cfg)
        .map_err(err)?
        .build()
        .map_err(err)?;
    Ok(())
}

/// Opens the full-screen lighting window over one monitor. It starts
/// click-through so it cannot block the desktop; see `set_ambient_interactive`.
pub fn open_ambient(
    app: &AppHandle,
    monitor_index: usize,
    always_on_top: bool,
) -> Result<(), String> {
    let mons = monitors(app)?;
    let monitor =
        pick_monitor(&mons, monitor_index).ok_or_else(|| "No display was found.".to_string())?;

    let win = match app.get_webview_window(AMBIENT_LABEL) {
        Some(win) => win,
        None => {
            let win =
                WebviewWindowBuilder::new(app, AMBIENT_LABEL, WebviewUrl::App("index.html".into()))
                    .title("SONIQ Lighting")
                    .inner_size(f64::from(monitor.width), f64::from(monitor.height))
                    .decorations(false)
                    .transparent(true)
                    .shadow(false)
                    .always_on_top(always_on_top)
                    .skip_taskbar(true)
                    .resizable(false)
                    .focused(false)
                    .visible(false)
                    .build()
                    .map_err(err)?;
            let handle = app.clone();
            win.on_window_event(move |event| {
                if matches!(event, WindowEvent::Destroyed) {
                    let _ = handle.emit("ambient-state", false);
                }
            });
            win
        }
    };

    win.set_always_on_top(always_on_top).map_err(err)?;
    win.set_ignore_cursor_events(true).map_err(err)?;
    win.set_position(PhysicalPosition::new(monitor.x, monitor.y))
        .map_err(err)?;
    win.set_size(PhysicalSize::new(monitor.width, monitor.height))
        .map_err(err)?;
    win.show().map_err(err)?;
    let _ = app.emit("ambient-state", true);
    Ok(())
}

pub fn close_ambient(app: &AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(AMBIENT_LABEL) {
        win.close().map_err(err)?;
    }
    Ok(())
}

/// Black screen hides the desktop, so it takes the mouse and keyboard to stay
/// closable (double-click or Esc). Turning it off restores click-through.
pub fn set_ambient_interactive(app: &AppHandle, on: bool) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(AMBIENT_LABEL) {
        win.set_ignore_cursor_events(!on).map_err(err)?;
        if on {
            win.set_focus().map_err(err)?;
        }
    }
    Ok(())
}

pub fn is_ambient_open(app: &AppHandle) -> bool {
    app.get_webview_window(AMBIENT_LABEL).is_some()
}
