//! System tray icon and menu.

use crate::overlay::window::show_main;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter};

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "Open SONIQ", true, None::<&str>)?;
    // These ids are handled by the dashboard (see useSystemIntegration.ts).
    let lyrics = MenuItem::with_id(
        app,
        "lyrics",
        "Show / hide lyrics overlay",
        true,
        None::<&str>,
    )?;
    let lighting = MenuItem::with_id(app, "lighting", "Show / hide lighting", true, None::<&str>)?;
    let gaming = MenuItem::with_id(app, "gaming", "Gaming Mode on / off", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit SONIQ", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &show,
            &PredefinedMenuItem::separator(app)?,
            &lyrics,
            &lighting,
            &gaming,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id("soniq")
        .tooltip("SONIQ")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let id: &str = event.id().as_ref();
            match id {
                "show" => {
                    let _ = show_main(app);
                }
                "quit" => app.exit(0),
                other => {
                    let _ = app.emit("tray-action", other);
                }
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let _ = show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}
