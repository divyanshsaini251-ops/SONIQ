/**
 * Browser audio capture for the web build. Mirrors the native commands
 * (list/start/stop/status/config + frame and status events) so the UI code
 * does not care which platform it runs on.
 *
 * Sources: the built-in SONIQ player (default), a shared browser tab or
 * screen with audio, or a microphone. Audio is analysed in the page and is
 * never stored or sent anywhere.
 */
import type { AudioConfig, AudioDevice, AudioFrame, AudioStatus } from '../../types/audio';
import { connectPlayer } from '../media/webPlayer';
import { Analyzer, DEFAULT_AUDIO_CONFIG, FFT_SIZE, isSilent, sanitizeAudioConfig } from './webAnalyzer';

export const PLAYER_SOURCE = 'SONIQ player';
export const DISPLAY_SOURCE = 'Browser tab or screen audio';
export const MIC_SOURCE = 'Microphone';

const IDLE: AudioStatus = { capturing: false, device: null, sampleRate: 0, error: null };

let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let input: AudioNode | null = null;
let stream: MediaStream | null = null;
let timer = 0;
let config: AudioConfig = DEFAULT_AUDIO_CONFIG;
let status: AudioStatus = IDLE;
const frameListeners = new Set<(f: AudioFrame) => void>();
const statusListeners = new Set<(s: AudioStatus) => void>();

function setStatus(s: AudioStatus) {
  status = s;
  statusListeners.forEach((fn) => fn(s));
}

function context(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    analyser = ctx.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    // A silent path to the speakers keeps the analyser processing in every browser.
    const mute = ctx.createGain();
    mute.gain.value = 0;
    analyser.connect(mute).connect(ctx.destination);
  }
  return ctx;
}

export function listWebSources(): AudioDevice[] {
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  const out: AudioDevice[] = [];
  if (md && typeof md.getDisplayMedia === 'function') out.push({ name: DISPLAY_SOURCE, isDefault: false });
  if (md && typeof md.getUserMedia === 'function') out.push({ name: MIC_SOURCE, isDefault: false });
  return out;
}

function release() {
  window.clearTimeout(timer);
  timer = 0;
  input?.disconnect(analyser!);
  input = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

async function openStream(device: string): Promise<MediaStream> {
  const md = navigator.mediaDevices;
  if (device === MIC_SOURCE) {
    return md.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  }
  // Chrome and Edge require video in the request; it is stopped right away.
  const s = await md.getDisplayMedia({ video: true, audio: true });
  s.getVideoTracks().forEach((t) => t.stop());
  if (s.getAudioTracks().length === 0) {
    s.getTracks().forEach((t) => t.stop());
    throw new Error('No audio was shared. Choose a tab or your entire screen and turn on "Share audio".');
  }
  return new MediaStream(s.getAudioTracks());
}

function friendlyError(e: unknown): string {
  if (e instanceof DOMException && e.name === 'NotAllowedError') return 'Permission was denied or sharing was cancelled.';
  if (e instanceof DOMException && e.name === 'NotFoundError') return 'No matching audio device was found.';
  return e instanceof Error ? e.message : 'Could not start audio capture.';
}

function loop(analyzer: Analyzer) {
  const buf = new Float32Array(FFT_SIZE);
  let lastSilent = false;
  const tick = () => {
    if (!analyser) return;
    analyser.getFloatTimeDomainData(buf);
    const frame = analyzer.analyze(buf, config);
    const silent = isSilent(frame);
    if (!(silent && lastSilent)) frameListeners.forEach((fn) => fn(frame));
    lastSilent = silent;
    // While silent, wake rarely to keep idle CPU use near zero.
    timer = window.setTimeout(tick, silent ? 100 : 1000 / config.fps);
  };
  tick();
}

/** Must be called from a click: browsers only allow audio and sharing after a user gesture. */
export async function startWebCapture(device: string | null): Promise<AudioStatus> {
  release();
  const ac = context();
  try {
    await ac.resume();
    let label = PLAYER_SOURCE;
    if (device === DISPLAY_SOURCE || device === MIC_SOURCE) {
      stream = await openStream(device);
      stream.getAudioTracks()[0].addEventListener('ended', () => {
        release();
        setStatus({ ...IDLE, error: 'Audio sharing ended.' });
      });
      input = ac.createMediaStreamSource(stream);
      label = device;
    } else {
      input = connectPlayer(ac);
    }
    input.connect(analyser!);
    loop(new Analyzer(ac.sampleRate));
    const next = { capturing: true, device: label, sampleRate: ac.sampleRate, error: null };
    setStatus(next);
    return next;
  } catch (e) {
    release();
    throw new Error(friendlyError(e));
  }
}

export async function stopWebCapture(): Promise<AudioStatus> {
  release();
  setStatus(IDLE);
  return IDLE;
}

export const getWebStatus = async () => status;

export async function setWebConfig(c: AudioConfig): Promise<void> {
  config = sanitizeAudioConfig(c);
}

export async function subscribeWebFrames(cb: (f: AudioFrame) => void): Promise<() => void> {
  frameListeners.add(cb);
  return () => frameListeners.delete(cb);
}

export async function subscribeWebStatus(cb: (s: AudioStatus) => void): Promise<() => void> {
  statusListeners.add(cb);
  return () => statusListeners.delete(cb);
}
