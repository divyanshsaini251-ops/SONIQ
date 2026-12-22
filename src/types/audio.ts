export interface AudioFrame {
  bars: number[];
  waveform: number[];
  bass: number;
  mid: number;
  treble: number;
  volume: number;
  beat: number;
  sampleRate: number;
}

export interface AudioDevice {
  name: string;
  isDefault: boolean;
}

export interface AudioStatus {
  capturing: boolean;
  device: string | null;
  sampleRate: number;
  error: string | null;
}

export interface AudioConfig {
  sensitivity: number;
  smoothing: number;
  fps: number;
}
