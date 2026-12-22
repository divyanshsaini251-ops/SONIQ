//! WASAPI loopback capture (via cpal) and the analysis thread.
//!
//! Threads: the capture thread owns the audio stream (streams are not always
//! `Send`); the analysis thread runs the FFT and emits frames to the UI.
//! Nothing runs while capture is stopped.

use super::analyzer::{downmix_to_mono, push_samples, Analyzer, AudioConfig, FFT_SIZE};
use super::{AudioDevice, AudioStatus};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{FromSample, Sample, SampleFormat, SizedSample};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender, SyncSender};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

struct Capture {
    stop_tx: Sender<()>,
    capture_thread: JoinHandle<()>,
    analysis_thread: JoinHandle<()>,
}

struct StreamInfo {
    device: String,
    sample_rate: u32,
}

#[derive(Default)]
pub struct AudioState {
    capture: Mutex<Option<Capture>>,
    config: Arc<Mutex<AudioConfig>>,
    status: Mutex<AudioStatus>,
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn error_status(message: String) -> AudioStatus {
    AudioStatus {
        capturing: false,
        device: None,
        sample_rate: 0,
        error: Some(message),
    }
}

/// Lists output devices. Loopback captures whatever a chosen output plays.
pub fn list_devices() -> Result<Vec<AudioDevice>, String> {
    let host = cpal::default_host();
    let default_name = host.default_output_device().and_then(|d| d.name().ok());
    let devices = host
        .output_devices()
        .map_err(|e| format!("Could not list audio devices: {e}"))?;
    Ok(devices
        .filter_map(|d| d.name().ok())
        .map(|name| AudioDevice {
            is_default: default_name.as_deref() == Some(name.as_str()),
            name,
        })
        .collect())
}

pub fn status(state: &AudioState) -> AudioStatus {
    lock(&state.status).clone()
}

pub fn set_config(state: &AudioState, sensitivity: f32, smoothing: f32, fps: u32) {
    *lock(&state.config) = AudioConfig {
        sensitivity,
        smoothing,
        fps,
    }
    .sanitized();
}

fn build_stream<T>(
    device: &cpal::Device,
    config: &cpal::StreamConfig,
    channels: usize,
    tx: SyncSender<Vec<f32>>,
    app: AppHandle,
) -> Result<cpal::Stream, String>
where
    T: SizedSample,
    f32: FromSample<T>,
{
    device
        .build_input_stream(
            config,
            move |data: &[T], _| {
                let floats: Vec<f32> = data.iter().map(|s| f32::from_sample(*s)).collect();
                // Dropping a chunk when the analyser is behind is fine.
                let _ = tx.try_send(downmix_to_mono(&floats, channels));
            },
            move |e| {
                let _ = app.emit(
                    "audio-status",
                    error_status(format!("Audio device error: {e}")),
                );
            },
            None,
        )
        .map_err(|e| format!("Could not open the audio device: {e}"))
}

fn open_stream(
    device_name: Option<&str>,
    tx: SyncSender<Vec<f32>>,
    app: AppHandle,
) -> Result<(cpal::Stream, StreamInfo), String> {
    let host = cpal::default_host();
    let device = match device_name {
        Some(name) => host
            .output_devices()
            .map_err(|e| format!("Could not list audio devices: {e}"))?
            .find(|d| d.name().ok().as_deref() == Some(name))
            .ok_or_else(|| format!("Audio device \"{name}\" is not available."))?,
        None => host
            .default_output_device()
            .ok_or_else(|| "No audio output device was found.".to_string())?,
    };
    let name = device.name().unwrap_or_else(|_| "Unknown device".into());
    let supported = device
        .default_output_config()
        .map_err(|e| format!("Could not read the device format: {e}"))?;
    let sample_rate = supported.sample_rate().0;
    let channels = supported.channels() as usize;
    let format = supported.sample_format();
    let config: cpal::StreamConfig = supported.into();

    let stream = match format {
        SampleFormat::F32 => build_stream::<f32>(&device, &config, channels, tx, app)?,
        SampleFormat::I16 => build_stream::<i16>(&device, &config, channels, tx, app)?,
        SampleFormat::U16 => build_stream::<u16>(&device, &config, channels, tx, app)?,
        other => return Err(format!("Unsupported audio format: {other:?}")),
    };
    stream
        .play()
        .map_err(|e| format!("Could not start capture: {e}"))?;
    Ok((
        stream,
        StreamInfo {
            device: name,
            sample_rate,
        },
    ))
}

fn analysis_loop(
    app: AppHandle,
    rx: Receiver<Vec<f32>>,
    sample_rate: u32,
    cfg: Arc<Mutex<AudioConfig>>,
) {
    let mut analyzer = Analyzer::new(sample_rate as f32);
    let mut window = vec![0.0f32; FFT_SIZE];
    let mut last_emit = Instant::now();
    let mut last_silent = false;

    loop {
        let config = *lock(&cfg);
        let interval = Duration::from_micros(1_000_000 / u64::from(config.fps.max(1)));
        // While silent, wake rarely to keep idle CPU use near zero.
        let due = if last_silent {
            Duration::from_millis(100)
        } else {
            interval
        };

        match rx.recv_timeout(due) {
            Ok(chunk) => push_samples(&mut window, &chunk),
            Err(RecvTimeoutError::Timeout) => {
                // Loopback sends nothing during silence: feed zeros so levels fall.
                let zeros = ((f64::from(sample_rate) * due.as_secs_f64()) as usize).min(FFT_SIZE);
                push_samples(&mut window, &vec![0.0; zeros]);
            }
            Err(RecvTimeoutError::Disconnected) => break,
        }
        while let Ok(chunk) = rx.try_recv() {
            push_samples(&mut window, &chunk);
        }

        if last_emit.elapsed() < due {
            continue;
        }
        last_emit = Instant::now();
        let frame = analyzer.analyze(&window, &config);
        let silent = frame.is_silent();
        if silent && last_silent {
            continue;
        }
        last_silent = silent;
        let _ = app.emit("audio-frame", &frame);
    }
}

fn stop_inner(state: &AudioState) {
    let capture = lock(&state.capture).take();
    if let Some(c) = capture {
        let _ = c.stop_tx.send(());
        let _ = c.capture_thread.join();
        let _ = c.analysis_thread.join();
    }
    *lock(&state.status) = AudioStatus::default();
}

/// Starts (or restarts) capture. Blocking: call from a blocking thread.
pub fn start(app: &AppHandle, device: Option<String>) -> Result<AudioStatus, String> {
    let state = app.state::<AudioState>();
    stop_inner(&state);

    let (sample_tx, sample_rx) = mpsc::sync_channel::<Vec<f32>>(64);
    let (info_tx, info_rx) = mpsc::channel::<Result<StreamInfo, String>>();
    let (stop_tx, stop_rx) = mpsc::channel::<()>();

    let stream_app = app.clone();
    let capture_thread = thread::Builder::new()
        .name("soniq-capture".into())
        .spawn(
            move || match open_stream(device.as_deref(), sample_tx, stream_app) {
                Ok((stream, info)) => {
                    let _ = info_tx.send(Ok(info));
                    let _ = stop_rx.recv();
                    drop(stream);
                }
                Err(e) => {
                    let _ = info_tx.send(Err(e));
                }
            },
        )
        .map_err(|e| format!("Could not start the capture thread: {e}"))?;

    let info = match info_rx.recv_timeout(Duration::from_secs(5)) {
        Ok(Ok(info)) => info,
        Ok(Err(e)) => {
            let _ = capture_thread.join();
            return Err(e);
        }
        Err(_) => return Err("Timed out while opening the audio device.".into()),
    };

    let cfg = state.config.clone();
    let analysis_app = app.clone();
    let rate = info.sample_rate;
    let analysis_thread = thread::Builder::new()
        .name("soniq-analysis".into())
        .spawn(move || analysis_loop(analysis_app, sample_rx, rate, cfg))
        .map_err(|e| format!("Could not start the analysis thread: {e}"))?;

    let status = AudioStatus {
        capturing: true,
        device: Some(info.device),
        sample_rate: info.sample_rate,
        error: None,
    };
    *lock(&state.status) = status.clone();
    *lock(&state.capture) = Some(Capture {
        stop_tx,
        capture_thread,
        analysis_thread,
    });
    let _ = app.emit("audio-status", &status);
    Ok(status)
}

/// Stops capture and joins both threads. Blocking.
pub fn stop(app: &AppHandle) -> AudioStatus {
    let state = app.state::<AudioState>();
    stop_inner(&state);
    let status = AudioStatus::default();
    let _ = app.emit("audio-status", &status);
    status
}
