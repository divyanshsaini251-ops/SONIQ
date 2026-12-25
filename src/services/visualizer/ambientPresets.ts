import type { AmbientPreset, AmbientSettings } from '../../types/ambient';

export const BASE_SETTINGS: AmbientSettings = {
  mode: 'aurora',
  primary: '#8b5cf6',
  secondary: '#22d3ee',
  accent: '#c4a1ff',
  intensity: 70,
  opacity: 90,
  speed: 1,
  blur: 12,
  glow: 60,
  sensitivity: 1.2,
  bassResponse: 1,
  midResponse: 1,
  trebleResponse: 1,
  smoothing: 0.6,
  fps: 30,
  renderScale: 0.5,
  edgeWidth: 120,
  blackout: false,
  beatOffset: 0,
};

const make = (id: string, name: string, patch: Partial<AmbientSettings>): AmbientPreset => ({
  id, name, settings: { ...BASE_SETTINGS, ...patch },
});

export const BUILTIN_PRESETS: AmbientPreset[] = [
  make('violet-aurora', 'Violet Aurora', {}),
  make('midnight-pulse', 'Midnight Pulse', { mode: 'pulse', primary: '#3b82f6', secondary: '#1e3a8a', accent: '#8ab4ff' }),
  make('neon-cyber', 'Neon Cyber', { mode: 'edge', primary: '#22d3ee', secondary: '#ff2bd6', accent: '#7c3aed', glow: 75 }),
  make('arctic-waves', 'Arctic Waves', { mode: 'aurora', primary: '#a5f3fc', secondary: '#7dd3fc', accent: '#ffffff', speed: 0.6, smoothing: 0.75 }),
  make('emerald-flow', 'Emerald Flow', { mode: 'particles', primary: '#10b981', secondary: '#34d399', accent: '#a7f3d0' }),
  make('rose-glow', 'Rose Glow', { mode: 'screen', primary: '#fb7185', secondary: '#f472b6', accent: '#ffd1dc', intensity: 60 }),
  make('solar-flare', 'Solar Flare', { mode: 'edge', primary: '#f97316', secondary: '#ef4444', accent: '#facc15', edgeWidth: 160 }),
  make('custom-spectrum', 'Custom Spectrum', { mode: 'particles', primary: '#ef4444', secondary: '#22d3ee', accent: '#a3e635', speed: 1.4 }),
  make('live-concert', 'Live Concert', { mode: 'concert', primary: '#38bdf8', secondary: '#e879f9', accent: '#ffffff', blur: 2, fps: 45, renderScale: 0.6, smoothing: 0.4 }),
];
