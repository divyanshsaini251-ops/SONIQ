//! Transparent desktop overlay windows.
//!
//! This file holds the plain data types and placement maths (unit-tested).
//! The Tauri window calls live in `window.rs`.

use serde::{Deserialize, Serialize};

pub mod window;

pub const MIN_WIDTH: u32 = 300;
pub const MAX_WIDTH: u32 = 4000;
pub const MIN_HEIGHT: u32 = 100;
pub const MAX_HEIGHT: u32 = 1500;

/// Overlay settings sent from the UI. Sizes and positions are physical pixels.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayConfig {
    pub x: Option<i32>,
    pub y: Option<i32>,
    pub width: u32,
    pub height: u32,
    pub always_on_top: bool,
    pub click_through: bool,
    pub locked: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub index: usize,
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub scale: f64,
    pub is_primary: bool,
}

pub fn sanitize_size(width: u32, height: u32) -> (u32, u32) {
    (
        width.clamp(MIN_WIDTH, MAX_WIDTH),
        height.clamp(MIN_HEIGHT, MAX_HEIGHT),
    )
}

/// Bottom-centre of a monitor, leaving a small margin above the taskbar area.
pub fn place_on_monitor(m: &MonitorInfo, width: u32, height: u32) -> (i32, i32) {
    let w = width.min(m.width);
    let h = height.min(m.height);
    let x = m.x + ((m.width - w) / 2) as i32;
    let margin = (m.height as f64 * 0.08) as i32;
    let y = m.y + m.height as i32 - h as i32 - margin;
    (x, y.max(m.y))
}

/// True when the window's centre lies on one of the monitors.
pub fn is_visible(x: i32, y: i32, w: u32, h: u32, monitors: &[MonitorInfo]) -> bool {
    let cx = x + (w / 2) as i32;
    let cy = y + (h / 2) as i32;
    monitors
        .iter()
        .any(|m| cx >= m.x && cx < m.x + m.width as i32 && cy >= m.y && cy < m.y + m.height as i32)
}

/// The requested monitor, else the primary one, else the first one.
pub fn pick_monitor(monitors: &[MonitorInfo], index: usize) -> Option<&MonitorInfo> {
    monitors
        .get(index)
        .or_else(|| monitors.iter().find(|m| m.is_primary))
        .or_else(|| monitors.first())
}

/// Uses the saved position when it is still on screen (for example the monitor
/// was not unplugged); otherwise falls back to the primary monitor.
pub fn resolve_position(
    cfg: &OverlayConfig,
    w: u32,
    h: u32,
    monitors: &[MonitorInfo],
) -> (i32, i32) {
    if let (Some(x), Some(y)) = (cfg.x, cfg.y) {
        if is_visible(x, y, w, h, monitors) {
            return (x, y);
        }
    }
    match monitors
        .iter()
        .find(|m| m.is_primary)
        .or_else(|| monitors.first())
    {
        Some(m) => place_on_monitor(m, w, h),
        None => (100, 100),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn monitor(index: usize, x: i32, w: u32, h: u32, primary: bool) -> MonitorInfo {
        MonitorInfo {
            index,
            name: format!("M{index}"),
            x,
            y: 0,
            width: w,
            height: h,
            scale: 1.0,
            is_primary: primary,
        }
    }

    fn two() -> Vec<MonitorInfo> {
        vec![
            monitor(0, 0, 1920, 1080, true),
            monitor(1, 1920, 1280, 1024, false),
        ]
    }

    fn cfg(x: Option<i32>, y: Option<i32>) -> OverlayConfig {
        OverlayConfig {
            x,
            y,
            width: 1000,
            height: 260,
            always_on_top: true,
            click_through: false,
            locked: false,
        }
    }

    #[test]
    fn sizes_are_clamped() {
        assert_eq!(sanitize_size(1, 1), (MIN_WIDTH, MIN_HEIGHT));
        assert_eq!(sanitize_size(99_999, 99_999), (MAX_WIDTH, MAX_HEIGHT));
        assert_eq!(sanitize_size(800, 200), (800, 200));
    }

    #[test]
    fn places_bottom_centre_of_a_monitor() {
        let m = &two()[0];
        assert_eq!(place_on_monitor(m, 1000, 260), (460, 734));
        let second = &two()[1];
        let (x, _) = place_on_monitor(second, 1000, 260);
        assert_eq!(x, 1920 + 140);
    }

    #[test]
    fn oversized_window_is_limited_to_the_monitor() {
        let m = &two()[0];
        let (x, y) = place_on_monitor(m, 5000, 5000);
        assert_eq!((x, y), (0, 0));
    }

    #[test]
    fn saved_position_is_kept_when_visible() {
        assert_eq!(
            resolve_position(&cfg(Some(2100), Some(300)), 1000, 260, &two()),
            (2100, 300)
        );
    }

    #[test]
    fn offscreen_or_missing_position_falls_back_to_primary() {
        let fallback = place_on_monitor(&two()[0], 1000, 260);
        assert_eq!(
            resolve_position(&cfg(Some(9000), Some(9000)), 1000, 260, &two()),
            fallback
        );
        assert_eq!(
            resolve_position(&cfg(None, None), 1000, 260, &two()),
            fallback
        );
        assert_eq!(
            resolve_position(&cfg(None, None), 1000, 260, &[]),
            (100, 100)
        );
    }

    #[test]
    fn picks_requested_then_primary_then_first_monitor() {
        let mons = two();
        assert_eq!(pick_monitor(&mons, 1).map(|m| m.index), Some(1));
        assert_eq!(pick_monitor(&mons, 7).map(|m| m.index), Some(0));
        assert!(pick_monitor(&[], 0).is_none());
        let no_primary = vec![monitor(0, 0, 800, 600, false)];
        assert_eq!(pick_monitor(&no_primary, 3).map(|m| m.index), Some(0));
    }

    #[test]
    fn config_deserializes_from_camel_case_without_position() {
        let json =
            r#"{"width":900,"height":200,"alwaysOnTop":true,"clickThrough":false,"locked":true}"#;
        let c: OverlayConfig = serde_json::from_str(json).unwrap();
        assert_eq!((c.x, c.y), (None, None));
        assert!(c.always_on_top && c.locked && !c.click_through);
    }
}
