//! Tray icon, close-to-tray and start-up behaviour.
//!
//! Global shortcuts and "start with Windows" use the official Tauri plugins;
//! the dashboard registers the shortcuts and handles every tray action, so the
//! logic for each action lives in one place (the frontend).

use std::sync::atomic::{AtomicBool, Ordering};

pub mod tray;

/// Passed by the autostart entry so SONIQ starts hidden in the tray.
pub const MINIMIZED_ARG: &str = "--minimized";

/// True when SONIQ was launched by Windows at sign-in.
pub fn started_minimized<I: IntoIterator<Item = String>>(args: I) -> bool {
    args.into_iter().any(|a| a == MINIMIZED_ARG)
}

pub struct SystemState {
    close_to_tray: AtomicBool,
}

impl Default for SystemState {
    fn default() -> Self {
        Self {
            close_to_tray: AtomicBool::new(true),
        }
    }
}

impl SystemState {
    pub fn close_to_tray(&self) -> bool {
        self.close_to_tray.load(Ordering::Relaxed)
    }

    pub fn set_close_to_tray(&self, enabled: bool) {
        self.close_to_tray.store(enabled, Ordering::Relaxed);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_the_minimized_flag() {
        let args = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert!(started_minimized(args(&["soniq.exe", "--minimized"])));
        assert!(!started_minimized(args(&["soniq.exe"])));
        assert!(!started_minimized(args(&["soniq.exe", "--minimize"])));
    }

    #[test]
    fn close_to_tray_defaults_on_and_can_change() {
        let s = SystemState::default();
        assert!(s.close_to_tray());
        s.set_close_to_tray(false);
        assert!(!s.close_to_tray());
    }
}
