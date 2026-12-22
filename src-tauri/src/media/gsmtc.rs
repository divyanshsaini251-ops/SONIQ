//! Global System Media Transport Controls (GSMTC) access.
//!
//! These calls block, so callers must run them on a blocking thread.

use super::{
    artwork_data_url, live_position, now_windows_ticks, ticks_to_seconds, MediaAction,
    MediaSession, MAX_ARTWORK_BYTES,
};
use windows::core::Interface;
use windows::Foundation::IAsyncOperation;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Session,
    GlobalSystemMediaTransportControlsSessionManager as Manager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
};
use windows::Storage::Streams::DataReader;
use windows::Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED};

fn init_winrt() {
    // Safe to ignore: fails harmlessly if this thread is already initialised.
    let _ = unsafe { RoInitialize(RO_INIT_MULTITHREADED) };
}

fn err(e: windows::core::Error) -> String {
    format!("Windows media API error: {e}")
}

fn manager() -> Result<Manager, String> {
    Manager::RequestAsync().map_err(err)?.get().map_err(err)
}

fn read_session(s: &Session) -> Result<MediaSession, windows::core::Error> {
    let app_id = s.SourceAppUserModelId()?.to_string();

    // Some apps publish a session without any track information.
    let (title, artist, album) = match s.TryGetMediaPropertiesAsync().and_then(|op| op.get()) {
        Ok(p) => (
            p.Title()?.to_string(),
            p.Artist()?.to_string(),
            p.AlbumTitle()?.to_string(),
        ),
        Err(_) => (String::new(), String::new(), String::new()),
    };

    let info = s.GetPlaybackInfo()?;
    let playing = info.PlaybackStatus()? == Status::Playing;
    let controls = info.Controls()?;
    let rate = info
        .PlaybackRate()
        .ok()
        .and_then(|r| r.Value().ok())
        .unwrap_or(1.0);

    let timeline = s.GetTimelineProperties()?;
    let start = timeline.StartTime()?.Duration;
    let end = timeline.EndTime()?.Duration;
    let position = timeline.Position()?.Duration;
    let updated = timeline.LastUpdatedTime()?.UniversalTime;

    let duration_sec = ticks_to_seconds(end - start);
    let position_sec = live_position(
        ticks_to_seconds(position - start),
        updated,
        now_windows_ticks(),
        playing,
        rate,
        duration_sec,
    );

    Ok(MediaSession {
        app_id,
        title,
        artist,
        album,
        duration_sec,
        position_sec,
        playing,
        can_play: controls.IsPlayEnabled()?,
        can_pause: controls.IsPauseEnabled()?,
        can_next: controls.IsNextEnabled()?,
        can_previous: controls.IsPreviousEnabled()?,
        can_seek: controls.IsPlaybackPositionEnabled()?,
    })
}

/// Lists every media session Windows currently knows about.
pub fn get_sessions() -> Result<Vec<MediaSession>, String> {
    init_winrt();
    let sessions = manager()?.GetSessions().map_err(err)?;
    let mut out = Vec::new();
    for s in sessions {
        // A session that vanishes mid-read is skipped, not fatal.
        if let Ok(m) = read_session(&s) {
            out.push(m);
        }
    }
    Ok(out)
}

fn find_session(app_id: &str) -> Result<Session, String> {
    let sessions = manager()?.GetSessions().map_err(err)?;
    for s in sessions {
        if s.SourceAppUserModelId()
            .map(|h| h.to_string())
            .ok()
            .as_deref()
            == Some(app_id)
        {
            return Ok(s);
        }
    }
    Err(format!("No media session found for {app_id}."))
}

/// Sends a playback command to one session. Returns whether the app accepted it.
pub fn control(
    app_id: &str,
    action: MediaAction,
    position_sec: Option<f64>,
) -> Result<bool, String> {
    init_winrt();
    let s = find_session(app_id)?;
    let op = match action {
        MediaAction::PlayPause => s.TryTogglePlayPauseAsync(),
        MediaAction::Next => s.TrySkipNextAsync(),
        MediaAction::Previous => s.TrySkipPreviousAsync(),
        MediaAction::Seek => {
            let secs = position_sec.ok_or_else(|| "Seek needs a position.".to_string())?;
            let ticks = (secs.max(0.0) * 10_000_000.0) as i64;
            s.TryChangePlaybackPositionAsync(ticks)
        }
    }
    .map_err(err)?;
    op.get().map_err(err)
}

/// The current track's cover image as a data URL, or None when the app
/// shares no artwork.
pub fn artwork(app_id: &str) -> Result<Option<String>, String> {
    init_winrt();
    let s = find_session(app_id)?;
    let props = s
        .TryGetMediaPropertiesAsync()
        .and_then(|op| op.get())
        .map_err(err)?;
    // A missing thumbnail comes back as an error, not as an empty value.
    let Ok(thumb) = props.Thumbnail() else {
        return Ok(None);
    };
    let stream = thumb.OpenReadAsync().and_then(|op| op.get()).map_err(err)?;
    let size = stream.Size().map_err(err)?;
    if size == 0 || size > MAX_ARTWORK_BYTES {
        return Ok(None);
    }
    let mime = stream
        .ContentType()
        .map(|c| c.to_string())
        .unwrap_or_default();
    let reader = DataReader::CreateDataReader(&stream).map_err(err)?;
    let load: IAsyncOperation<u32> = reader
        .LoadAsync(size as u32)
        .map_err(err)?
        .cast()
        .map_err(err)?;
    let loaded = load.get().map_err(err)?;
    let mut bytes = vec![0u8; loaded as usize];
    reader.ReadBytes(&mut bytes).map_err(err)?;
    Ok(Some(artwork_data_url(&mime, &bytes)))
}
