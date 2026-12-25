export type AmbientMode = 'aurora' | 'edge' | 'pulse' | 'particles' | 'screen' | 'album' | 'concert';

export interface AmbientSettings {
  mode: AmbientMode;
  primary: string;
  secondary: string;
  accent: string;
  /** 0..100 */
  intensity: number;
  /** 10..100, whole-overlay opacity */
  opacity: number;
  /** 0.2..3 */
  speed: number;
  /** 0..60 px of CSS blur */
  blur: number;
  /** 0..100 */
  glow: number;
  /** Extra gain on top of the audio engine's sensitivity, 0.2..3 */
  sensitivity: number;
  bassResponse: number;
  midResponse: number;
  trebleResponse: number;
  /** 0..0.95 */
  smoothing: number;
  /** Drawing frame-rate cap, 15..60 */
  fps: number;
  /** Internal resolution, 0.3..1. Lower is lighter on the GPU. */
  renderScale: number;
  /** Screen-edge glow depth in px, 20..400 */
  edgeWidth: number;
  /** Solid black behind the lighting. */
  blackout: boolean;
  /** Concert timing in ms; negative fires earlier. */
  beatOffset: number;
}

export interface AmbientPreset {
  id: string;
  name: string;
  settings: AmbientSettings;
}

export interface AmbientPrefs {
  settings: AmbientSettings;
  customPresets: AmbientPreset[];
  /** Index into the monitor list. */
  monitor: number;
  alwaysOnTop: boolean;
}

export const AMBIENT_MODE_LABELS: Record<AmbientMode, string> = {
  aurora: 'Aurora Glow',
  edge: 'Screen Edge',
  pulse: 'Pulse',
  particles: 'Particle Flow',
  screen: 'Ambient Screen',
  album: 'Album Colours',
  concert: 'Concert Beams',
};
