/**
 * Local-file music player for the web build. Browsers cannot see other apps'
 * media sessions, so the web app plays songs itself and reports them in the
 * same MediaSession shape the Windows layer uses.
 */
import type { MediaAction, MediaSession } from './mediaService';
import { id3TagLength, isAudioFile, mergeTags, parseId3, type TrackTags } from './trackTags';

export const WEB_PLAYER_ID = 'soniq.player';
/** Tags with big embedded covers are read up to this size. */
const MAX_TAG_BYTES = 12 * 1024 * 1024;

interface QueueItem extends TrackTags {
  file: File;
  /** Object URL of the embedded cover picture, if the file has one. */
  artUrl: string | null;
}

let audio: HTMLAudioElement | null = null;
let url: string | null = null;
let node: MediaElementAudioSourceNode | null = null;
let nodeCtx: AudioContext | null = null;
let queue: QueueItem[] = [];
let index = -1;
let error: string | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((fn) => fn());

function element(): HTMLAudioElement {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'metadata';
  for (const ev of ['play', 'pause', 'seeked', 'loadedmetadata', 'durationchange', 'ratechange']) {
    audio.addEventListener(ev, emit);
  }
  audio.addEventListener('ended', () => {
    if (index < queue.length - 1) void playAt(index + 1);
    else emit();
  });
  audio.addEventListener('error', () => {
    error = 'This browser cannot play that file.';
    emit();
  });
  return audio;
}

async function readTags(file: File): Promise<TrackTags & { artUrl: string | null }> {
  try {
    const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    const length = Math.min(id3TagLength(head), MAX_TAG_BYTES);
    const tag = length ? parseId3(new Uint8Array(await file.slice(0, length).arrayBuffer())) : null;
    const pic = tag?.picture;
    const artUrl = pic ? URL.createObjectURL(new Blob([pic.data.slice()], { type: pic.mime })) : null;
    return { ...mergeTags(tag, file.name), artUrl };
  } catch {
    return { ...mergeTags(null, file.name), artUrl: null };
  }
}

function updateOsMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const item = queue[index];
  try {
    navigator.mediaSession.metadata = item
      ? new MediaMetadata({ title: item.title, artist: item.artist, album: item.album, artwork: item.artUrl ? [{ src: item.artUrl }] : [] })
      : null;
  } catch {
    /* MediaMetadata unsupported */
  }
}

function bindOsMediaKeys() {
  if (!('mediaSession' in navigator)) return;
  const set = (action: MediaSessionAction, fn: MediaSessionActionHandler) => {
    try {
      navigator.mediaSession.setActionHandler(action, fn);
    } catch {
      /* action unsupported */
    }
  };
  set('play', () => void element().play());
  set('pause', () => element().pause());
  set('nexttrack', () => void control('next'));
  set('previoustrack', () => void control('previous'));
  set('seekto', (d) => d.seekTime !== undefined && void control('seek', d.seekTime));
}

async function playAt(i: number): Promise<void> {
  const item = queue[i];
  if (!item) return;
  const el = element();
  index = i;
  error = null;
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(item.file);
  el.src = url;
  updateOsMediaSession();
  emit();
  try {
    await nodeCtx?.resume();
    await el.play();
  } catch {
    /* autoplay blocked: the user can press play */
  }
}

/** Replaces the queue with the audio files in `files` and starts the first one. */
export async function loadFiles(files: Iterable<File>): Promise<number> {
  const audioFiles = [...files].filter((f) => isAudioFile(f.name, f.type));
  if (audioFiles.length === 0) {
    error = 'No audio files found. Try MP3, M4A, FLAC, WAV or OGG.';
    emit();
    return 0;
  }
  queue.forEach((q) => q.artUrl && URL.revokeObjectURL(q.artUrl));
  queue = await Promise.all(audioFiles.map(async (file) => ({ file, ...(await readTags(file)) })));
  bindOsMediaKeys();
  await playAt(0);
  return queue.length;
}

/** Fixes a wrong or missing title/artist so the lyrics lookup can succeed. */
export function editCurrentTrack(patch: Partial<TrackTags>): void {
  const item = queue[index];
  if (!item) return;
  // A new array, so React's useSyncExternalStore sees the change.
  queue = queue.map((q, i) => (i === index ? { ...item, ...patch } : q));
  updateOsMediaSession();
  emit();
}

export async function control(action: MediaAction, positionSec?: number): Promise<boolean> {
  const el = element();
  if (index < 0) return false;
  switch (action) {
    case 'playPause':
      if (el.paused) {
        await nodeCtx?.resume();
        await el.play().catch(() => undefined);
      } else {
        el.pause();
      }
      return true;
    case 'next':
      if (index >= queue.length - 1) return false;
      await playAt(index + 1);
      return true;
    case 'previous':
      // Like most players: restart the song unless it has only just begun.
      if (el.currentTime > 3 || index === 0) el.currentTime = 0;
      else await playAt(index - 1);
      return true;
    case 'seek':
      if (positionSec === undefined || !Number.isFinite(el.duration)) return false;
      el.currentTime = Math.max(0, Math.min(el.duration, positionSec));
      return true;
  }
}

/** The current track as a MediaSession, or null when nothing is loaded. */
export function getPlayerSession(): MediaSession | null {
  const item = queue[index];
  if (!item || !audio) return null;
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  return {
    appId: WEB_PLAYER_ID,
    title: item.title,
    artist: item.artist,
    album: item.album,
    durationSec: duration,
    positionSec: audio.currentTime,
    playing: !audio.paused && !audio.ended && !error,
    canPlay: true,
    canPause: true,
    canNext: index < queue.length - 1,
    canPrevious: true,
    canSeek: duration > 0,
  };
}

export const getPlayerError = () => error;
export const getPlayerArtwork = () => queue[index]?.artUrl ?? null;
export const getQueue = (): readonly TrackTags[] => queue;
export const getQueueIndex = () => index;

export function subscribePlayer(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Routes the player through Web Audio so it can be analysed. A media element
 * can only be connected once, so the node is created once and kept.
 */
export function connectPlayer(ctx: AudioContext): AudioNode {
  if (!node) {
    node = ctx.createMediaElementSource(element());
    nodeCtx = ctx;
    node.connect(ctx.destination);
  }
  return node;
}
