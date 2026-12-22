//! System-audio capture and analysis.
//!
//! Audio is captured with WASAPI loopback (through the `cpal` crate), analysed
//! locally, and only the resulting numbers are sent to the UI. Raw audio is
//! never stored or transmitted.

use serde::Serialize;

pub mod analyzer;
pub mod capture;
pub mod fft;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDevice {
    pub name: String,
    pub is_default: bool,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioStatus {
    pub capturing: bool,
    pub device: Option<String>,
    pub sample_rate: u32,
    pub error: Option<String>,
}
