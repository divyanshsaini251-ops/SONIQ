//! Windows media-session (GSMTC) integration.
//!
//! The Windows part lives in `gsmtc.rs`. Everything in this file is plain Rust
//! so it can be unit-tested without a media player running.

use base64::prelude::*;
use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};

#[cfg(windows)]
mod gsmtc;
#[cfg(windows)]
pub use gsmtc::{artwork, control, get_sessions};

#[cfg(not(windows))]
pub fn artwork(_app_id: &str) -> Result<Option<String>, String> {
    Ok(None)
}

/// Cover images larger than this are ignored rather than sent to the UI.
pub const MAX_ARTWORK_BYTES: u64 = 4 * 1024 * 1024;

/// Wraps image bytes in a data URL the UI can show directly.
pub fn artwork_data_url(mime: &str, bytes: &[u8]) -> String {
    let mime = if mime.starts_with("image/") {
        mime
    } else {
        "image/jpeg"
    };
    format!("data:{mime};base64,{}", BASE64_STANDARD.encode(bytes))
}

#[cfg(not(windows))]
pub fn get_sessions() -> Result<Vec<MediaSession>, String> {
    Err("Media detection is only available on Windows.".into())
}

#[cfg(not(windows))]
pub fn control(
    _app_id: &str,
    _action: MediaAction,
    _position_sec: Option<f64>,
) -> Result<bool, String> {
    Err("Media controls are only available on Windows.".into())
}

const TICKS_PER_SEC: f64 = 10_000_000.0;
/// Seconds between 1601-01-01 (Windows epoch) and 1970-01-01 (Unix epoch).
const WINDOWS_TO_UNIX_SECS: u64 = 11_644_473_600;
/// Timestamps older than this are treated as garbage and ignored.
const MAX_PLAUSIBLE_ELAPSED_SEC: f64 = 6.0 * 60.0 * 60.0;

/// One media session as reported by Windows. Field names match the TypeScript
/// `MediaSession` interface (camelCase).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaSession {
    pub app_id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_sec: f64,
    pub position_sec: f64,
    pub playing: bool,
    pub can_play: bool,
    pub can_pause: bool,
    pub can_next: bool,
    pub can_previous: bool,
    pub can_seek: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MediaAction {
    PlayPause,
    Next,
    Previous,
    Seek,
}

pub fn ticks_to_seconds(ticks: i64) -> f64 {
    ticks.max(0) as f64 / TICKS_PER_SEC
}

/// Current time in Windows ticks (100 ns units since 1601-01-01).
pub fn now_windows_ticks() -> i64 {
    let d = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    ((d.as_secs() + WINDOWS_TO_UNIX_SECS) as i64) * 10_000_000 + (d.subsec_nanos() / 100) as i64
}

/// Windows reports a position snapshot plus the time it was taken. While a
/// track is playing, the real position is the snapshot plus the elapsed time.
pub fn live_position(
    position_sec: f64,
    last_updated_ticks: i64,
    now_ticks: i64,
    playing: bool,
    rate: f64,
    duration_sec: f64,
) -> f64 {
    let mut pos = position_sec.max(0.0);
    if playing && last_updated_ticks > 0 && now_ticks > last_updated_ticks {
        let elapsed = (now_ticks - last_updated_ticks) as f64 / TICKS_PER_SEC;
        if elapsed < MAX_PLAUSIBLE_ELAPSED_SEC {
            pos += elapsed * if rate > 0.0 { rate } else { 1.0 };
        }
    }
    if duration_sec > 0.0 {
        pos.min(duration_sec)
    } else {
        pos
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_ticks_and_clamps_negative() {
        assert_eq!(ticks_to_seconds(10_000_000), 1.0);
        assert_eq!(ticks_to_seconds(-5), 0.0);
    }

    #[test]
    fn paused_position_does_not_advance() {
        let p = live_position(30.0, 1_000, 1_000 + 50_000_000, false, 1.0, 200.0);
        assert_eq!(p, 30.0);
    }

    #[test]
    fn playing_position_adds_elapsed_time() {
        let p = live_position(30.0, 1_000, 1_000 + 20_000_000, true, 1.0, 200.0);
        assert!((p - 32.0).abs() < 1e-9);
    }

    #[test]
    fn position_is_clamped_to_duration() {
        let p = live_position(199.0, 1_000, 1_000 + 100_000_000, true, 1.0, 200.0);
        assert_eq!(p, 200.0);
    }

    #[test]
    fn missing_or_absurd_timestamps_are_ignored() {
        assert_eq!(live_position(10.0, 0, 99_999_999_999, true, 1.0, 0.0), 10.0);
        let far = 1_000 + (7.0 * 3600.0 * TICKS_PER_SEC) as i64;
        assert_eq!(live_position(10.0, 1_000, far, true, 1.0, 0.0), 10.0);
    }

    #[test]
    fn now_ticks_is_after_year_2020() {
        // 2020-01-01 in Windows ticks.
        assert!(now_windows_ticks() > 132_223_104_000_000_000);
    }

    #[test]
    fn session_serializes_with_camel_case_keys() {
        let s = MediaSession {
            app_id: "Spotify.exe".into(),
            title: "t".into(),
            artist: "a".into(),
            album: String::new(),
            duration_sec: 1.0,
            position_sec: 0.0,
            playing: true,
            can_play: true,
            can_pause: true,
            can_next: false,
            can_previous: false,
            can_seek: true,
        };
        let json = serde_json::to_string(&s).unwrap();
        assert!(json.contains("\"appId\":\"Spotify.exe\""));
        assert!(json.contains("\"durationSec\""));
        assert!(json.contains("\"canSeek\":true"));
    }

    #[test]
    fn artwork_becomes_a_data_url() {
        assert_eq!(
            artwork_data_url("image/png", b"hi"),
            "data:image/png;base64,aGk="
        );
        // Unknown or empty types fall back to JPEG, the common GSMTC format.
        assert!(artwork_data_url("", b"x").starts_with("data:image/jpeg;base64,"));
    }

    #[test]
    fn actions_deserialize_from_camel_case() {
        let a: MediaAction = serde_json::from_str("\"playPause\"").unwrap();
        assert_eq!(a, MediaAction::PlayPause);
    }
}
