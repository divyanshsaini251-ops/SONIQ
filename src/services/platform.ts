import { isTauri } from '@tauri-apps/api/core';

/**
 * True inside the Windows desktop app, false in a normal browser.
 * The web build swaps Windows-only features (media detection, loopback
 * capture, overlay windows) for browser equivalents.
 */
export const IS_DESKTOP = isTauri();

export const REPO_URL = 'https://github.com/divyanshsaini251-ops/SONIQ';
export const DOWNLOAD_URL = `${REPO_URL}/releases/latest`;
