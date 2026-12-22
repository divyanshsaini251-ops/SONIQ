//! Turns raw audio samples into the numbers the visualizer needs.
//! Pure computation: no device access, so it is fully unit-tested.

use super::fft::Fft;
use serde::Serialize;
use std::f32::consts::PI;

pub const FFT_SIZE: usize = 2048;
pub const BAR_COUNT: usize = 64;
pub const WAVE_POINTS: usize = 128;

const MIN_FREQ: f32 = 30.0;
const MAX_FREQ: f32 = 16_000.0;
/// Levels span from -70 dB (0.0) to 0 dB (1.0).
const DB_RANGE: f32 = 70.0;
/// Music has less energy at high frequencies; this tilt keeps treble visible.
const TILT_DB_PER_OCTAVE: f32 = 3.0;
const TILT_START_HZ: f32 = 200.0;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct AudioConfig {
    pub sensitivity: f32,
    pub smoothing: f32,
    pub fps: u32,
}

impl Default for AudioConfig {
    fn default() -> Self {
        Self {
            sensitivity: 1.0,
            smoothing: 0.6,
            fps: 60,
        }
    }
}

impl AudioConfig {
    /// Clamps every value into a safe range and replaces NaN with defaults.
    pub fn sanitized(self) -> Self {
        let d = Self::default();
        let fix = |v: f32, lo: f32, hi: f32, fallback: f32| {
            if v.is_finite() {
                v.clamp(lo, hi)
            } else {
                fallback
            }
        };
        Self {
            sensitivity: fix(self.sensitivity, 0.1, 4.0, d.sensitivity),
            smoothing: fix(self.smoothing, 0.0, 0.95, d.smoothing),
            fps: self.fps.clamp(15, 120),
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioFrame {
    /// Log-spaced frequency bars, each 0..1.
    pub bars: Vec<f32>,
    /// Peak-preserving downsample of the waveform, each -1..1.
    pub waveform: Vec<f32>,
    pub bass: f32,
    pub mid: f32,
    pub treble: f32,
    pub volume: f32,
    /// Energy-based beat intensity, 0..1. Rises on sudden bass hits.
    pub beat: f32,
    pub sample_rate: u32,
}

impl AudioFrame {
    pub fn is_silent(&self) -> bool {
        self.volume < 0.002 && self.bars.iter().all(|b| *b < 0.002)
    }
}

/// Appends `chunk` to a rolling window, keeping only the newest samples.
pub fn push_samples(window: &mut [f32], chunk: &[f32]) {
    let n = window.len();
    if chunk.len() >= n {
        window.copy_from_slice(&chunk[chunk.len() - n..]);
    } else if !chunk.is_empty() {
        window.rotate_left(chunk.len());
        window[n - chunk.len()..].copy_from_slice(chunk);
    }
}

/// Averages interleaved channels into mono.
pub fn downmix_to_mono(samples: &[f32], channels: usize) -> Vec<f32> {
    if channels <= 1 {
        return samples.to_vec();
    }
    samples
        .chunks_exact(channels)
        .map(|frame| frame.iter().sum::<f32>() / channels as f32)
        .collect()
}

pub struct Analyzer {
    sample_rate: f32,
    fft: Fft,
    window: Vec<f32>,
    window_sum: f32,
    edges: Vec<(usize, usize)>,
    centers: Vec<f32>,
    buf: Vec<f32>,
    re: Vec<f32>,
    im: Vec<f32>,
    bars: Vec<f32>,
    volume: f32,
    bass_avg: f32,
    beat: f32,
}

impl Analyzer {
    pub fn new(sample_rate: f32) -> Self {
        let n = FFT_SIZE;
        let window: Vec<f32> = (0..n)
            .map(|i| 0.5 - 0.5 * (2.0 * PI * i as f32 / (n - 1) as f32).cos())
            .collect();
        let window_sum = window.iter().sum();

        let max_freq = MAX_FREQ.min(sample_rate / 2.0 * 0.98);
        let ratio = max_freq / MIN_FREQ;
        let to_bin = |f: f32| f * n as f32 / sample_rate;
        let mut edges = Vec::with_capacity(BAR_COUNT);
        let mut centers = Vec::with_capacity(BAR_COUNT);
        for b in 0..BAR_COUNT {
            let f0 = MIN_FREQ * ratio.powf(b as f32 / BAR_COUNT as f32);
            let f1 = MIN_FREQ * ratio.powf((b + 1) as f32 / BAR_COUNT as f32);
            let lo = (to_bin(f0).floor() as usize).clamp(1, n / 2 - 1);
            let hi = (to_bin(f1).ceil() as usize).clamp(lo, n / 2 - 1);
            edges.push((lo, hi));
            centers.push((f0 * f1).sqrt());
        }

        Self {
            sample_rate,
            fft: Fft::new(n),
            window,
            window_sum,
            edges,
            centers,
            buf: vec![0.0; n],
            re: vec![0.0; n],
            im: vec![0.0; n],
            bars: vec![0.0; BAR_COUNT],
            volume: 0.0,
            bass_avg: 0.0,
            beat: 0.0,
        }
    }

    fn band(&self, values: &[f32], lo_hz: f32, hi_hz: f32) -> f32 {
        let (mut sum, mut count) = (0.0, 0);
        for (v, f) in values.iter().zip(&self.centers) {
            if *f >= lo_hz && *f < hi_hz {
                sum += v;
                count += 1;
            }
        }
        if count == 0 {
            0.0
        } else {
            sum / count as f32
        }
    }

    /// Analyses the newest `FFT_SIZE` samples (zero-padded if fewer).
    pub fn analyze(&mut self, samples: &[f32], cfg: &AudioConfig) -> AudioFrame {
        let cfg = cfg.sanitized();
        let n = FFT_SIZE;
        let tail = if samples.len() >= n {
            &samples[samples.len() - n..]
        } else {
            samples
        };
        let pad = n - tail.len();
        for i in 0..n {
            let s = if i < pad { 0.0 } else { tail[i - pad] };
            self.buf[i] = s;
            self.re[i] = s * self.window[i];
            self.im[i] = 0.0;
        }
        self.fft.forward(&mut self.re, &mut self.im);

        // Raw (unsmoothed) level of each bar.
        let mut raw = vec![0.0f32; BAR_COUNT];
        for (b, &(lo, hi)) in self.edges.iter().enumerate() {
            let mut sum = 0.0;
            for k in lo..=hi {
                let mag = (self.re[k] * self.re[k] + self.im[k] * self.im[k]).sqrt();
                sum += 2.0 * mag / self.window_sum;
            }
            let amp = sum / (hi - lo + 1) as f32 * cfg.sensitivity;
            let c = self.centers[b];
            let tilt = if c > TILT_START_HZ {
                TILT_DB_PER_OCTAVE * (c / TILT_START_HZ).log2()
            } else {
                0.0
            };
            let db = 20.0 * (amp + 1e-9).log10() + tilt;
            raw[b] = ((db + DB_RANGE) / DB_RANGE).clamp(0.0, 1.0);
        }

        // Fast attack, slower release.
        let rise = cfg.smoothing * 0.4;
        let fall = cfg.smoothing;
        for (smoothed, v) in self.bars.iter_mut().zip(&raw) {
            let k = if *v > *smoothed { rise } else { fall };
            *smoothed = *smoothed * k + v * (1.0 - k);
        }

        let rms = (self.buf.iter().map(|s| s * s).sum::<f32>() / n as f32).sqrt();
        let vol_db = 20.0 * (rms * cfg.sensitivity + 1e-9).log10();
        let vol_raw = ((vol_db + 60.0) / 60.0).clamp(0.0, 1.0);
        let vk = if vol_raw > self.volume { rise } else { fall };
        self.volume = self.volume * vk + vol_raw * (1.0 - vk);

        // Beat: bass jumping above its own recent average.
        let bass_raw = self.band(&raw, 0.0, 250.0);
        self.bass_avg = self.bass_avg * 0.94 + bass_raw * 0.06;
        let onset = (bass_raw - self.bass_avg * 1.15 - 0.03).max(0.0);
        self.beat = (self.beat * 0.88).max((onset * 5.0).min(1.0));

        let chunk = n / WAVE_POINTS;
        let waveform = (0..WAVE_POINTS)
            .map(|i| {
                let slice = &self.buf[i * chunk..(i + 1) * chunk];
                let peak =
                    slice
                        .iter()
                        .copied()
                        .fold(0.0f32, |a, s| if s.abs() > a.abs() { s } else { a });
                (peak * cfg.sensitivity).clamp(-1.0, 1.0)
            })
            .collect();

        AudioFrame {
            bass: self.band(&self.bars, 0.0, 250.0),
            mid: self.band(&self.bars, 250.0, 4000.0),
            treble: self.band(&self.bars, 4000.0, f32::MAX),
            bars: self.bars.clone(),
            waveform,
            volume: self.volume,
            beat: self.beat,
            sample_rate: self.sample_rate as u32,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SR: f32 = 48_000.0;

    fn sine(freq: f32, amp: f32, n: usize) -> Vec<f32> {
        (0..n)
            .map(|i| amp * (2.0 * PI * freq * i as f32 / SR).sin())
            .collect()
    }

    fn settle(a: &mut Analyzer, signal: &[f32]) -> AudioFrame {
        let cfg = AudioConfig {
            smoothing: 0.0,
            ..Default::default()
        };
        let mut frame = a.analyze(signal, &cfg);
        for _ in 0..5 {
            frame = a.analyze(signal, &cfg);
        }
        frame
    }

    #[test]
    fn silence_is_all_zero() {
        let mut a = Analyzer::new(SR);
        let f = settle(&mut a, &vec![0.0; FFT_SIZE]);
        assert!(f.is_silent());
        assert_eq!(f.beat, 0.0);
        assert_eq!(f.bars.len(), BAR_COUNT);
        assert_eq!(f.waveform.len(), WAVE_POINTS);
    }

    #[test]
    fn midrange_tone_lights_the_matching_bar() {
        let mut a = Analyzer::new(SR);
        let f = settle(&mut a, &sine(1000.0, 0.5, FFT_SIZE));
        let peak = (0..BAR_COUNT)
            .max_by(|x, y| f.bars[*x].partial_cmp(&f.bars[*y]).unwrap())
            .unwrap();
        let freq = a.centers[peak];
        assert!(
            (800.0..1250.0).contains(&freq),
            "peak bar centre was {freq} Hz"
        );
        assert!(f.mid > f.bass && f.mid > f.treble);
    }

    #[test]
    fn bass_tone_raises_bass_and_triggers_a_beat() {
        let mut a = Analyzer::new(SR);
        settle(&mut a, &vec![0.0; FFT_SIZE]);
        let cfg = AudioConfig {
            smoothing: 0.0,
            ..Default::default()
        };
        let f = a.analyze(&sine(60.0, 0.8, FFT_SIZE), &cfg);
        assert!(f.bass > f.treble);
        assert!(f.beat > 0.3, "beat was {}", f.beat);
    }

    #[test]
    fn steady_sound_does_not_keep_beating() {
        let mut a = Analyzer::new(SR);
        let sig = sine(60.0, 0.8, FFT_SIZE);
        let f = settle(&mut a, &sig);
        let cfg = AudioConfig {
            smoothing: 0.0,
            ..Default::default()
        };
        let mut last = f.beat;
        for _ in 0..80 {
            last = a.analyze(&sig, &cfg).beat;
        }
        assert!(last < 0.1, "beat was {last}");
    }

    #[test]
    fn sensitivity_scales_levels() {
        let sig = sine(1000.0, 0.05, FFT_SIZE);
        let low = settle(&mut Analyzer::new(SR), &sig);
        let cfg = AudioConfig {
            sensitivity: 3.0,
            smoothing: 0.0,
            ..Default::default()
        };
        let mut a = Analyzer::new(SR);
        let mut high = a.analyze(&sig, &cfg);
        for _ in 0..3 {
            high = a.analyze(&sig, &cfg);
        }
        assert!(high.volume > low.volume);
    }

    #[test]
    fn short_input_is_zero_padded_without_panicking() {
        let mut a = Analyzer::new(SR);
        let f = a.analyze(&[0.5, -0.5, 0.25], &AudioConfig::default());
        assert_eq!(f.bars.len(), BAR_COUNT);
        let _ = a.analyze(&[], &AudioConfig::default());
    }

    #[test]
    fn bar_edges_are_ordered_and_in_range() {
        for rate in [44_100.0, 48_000.0, 96_000.0] {
            let a = Analyzer::new(rate);
            let mut prev_lo = 0;
            for &(lo, hi) in &a.edges {
                assert!(lo >= prev_lo && hi >= lo && hi < FFT_SIZE / 2);
                prev_lo = lo;
            }
        }
    }

    #[test]
    fn config_is_clamped_and_nan_safe() {
        let c = AudioConfig {
            sensitivity: 99.0,
            smoothing: f32::NAN,
            fps: 1,
        }
        .sanitized();
        assert_eq!(c.sensitivity, 4.0);
        assert_eq!(c.smoothing, AudioConfig::default().smoothing);
        assert_eq!(c.fps, 15);
    }

    #[test]
    fn rolling_window_keeps_newest_samples() {
        let mut w = vec![0.0; 4];
        push_samples(&mut w, &[1.0, 2.0]);
        assert_eq!(w, vec![0.0, 0.0, 1.0, 2.0]);
        push_samples(&mut w, &[3.0, 4.0, 5.0]);
        assert_eq!(w, vec![2.0, 3.0, 4.0, 5.0]);
        push_samples(&mut w, &[9.0, 8.0, 7.0, 6.0, 5.0, 4.0]);
        assert_eq!(w, vec![7.0, 6.0, 5.0, 4.0]);
    }

    #[test]
    fn downmix_averages_channels() {
        assert_eq!(downmix_to_mono(&[1.0, 3.0, 2.0, 4.0], 2), vec![2.0, 3.0]);
        assert_eq!(downmix_to_mono(&[1.0, 2.0], 1), vec![1.0, 2.0]);
    }
}
