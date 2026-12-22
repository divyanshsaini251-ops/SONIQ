# SONIQ — Music, Made Atmospheric

Windows 11 desktop app (Tauri 2 + React + TypeScript + Rust) combining animated synced lyrics with audio-reactive ambient lighting.

## Status (honest)

| Area | State |
|---|---|
| Project scaffold, design system, 7-page dashboard | Written, **not yet compiled** |
| LRC / enhanced LRC parser, word timing, sync engine | 24 tests pass under a minimal Node test shim; **not yet run with real Vitest** |
| LRCLIB lookup + local cache, `.lrc` import | Written with unit tests (mocked network), not yet run |
| Settings + saved colour themes (localStorage) | Written with tests, not yet run |
| 5 of 8 lyric styles (Karaoke, Floating, Fade, Typewriter, Minimal) | Written |
| 3D Stack, Bounce Rhythm, Aurora Flow styles | Not built |
| GSMTC media detection + play/pause/next/previous/seek (Rust) | Written (Phase 2), **not yet compiled**; album artwork not included |
| WASAPI loopback capture (via cpal), FFT analysis, Visualizer page (bars, circular, waveform) | Written (Phase 3), **not yet compiled** |
| Ambient lighting modes | **Not built** |
| Lyrics overlay window (transparent, always-on-top, lock, click-through, opacity, size, monitor choice) | Written (Phase 4a), **not yet compiled** |
| Ambient Studio: 5 lighting modes (Aurora, Screen Edge, Pulse, Particle Flow, Ambient Screen), presets, full-screen click-through lighting overlay | Written (Phase 4b), **not yet compiled** |
| Tray, global shortcuts, startup, Gaming Mode | **Not built** |
| SQLite storage | **Not built** (localStorage for now) |
| Installers | Config present, **never built** |

Dependency versions are ranges chosen from memory, not checked against current docs. Review them.

## First run (on Windows 11)

Prerequisites: Node.js LTS, Rust (stable, MSVC toolchain), Visual Studio Build Tools (C++), WebView2 (preinstalled on Windows 11).

```
npm install
npm run tauri icon public/icons/soniq-1024.png   # generates src-tauri/icons
npm run typecheck
npm run lint
npm run test
npm run build
npm run cargo:fmt
npm run cargo:test
npm run tauri dev
npm run tauri build    # NSIS + MSI installers
```

## Notes
- Lyric timing: line-timed LRC gets *estimated* word timing and is labelled as such. Only enhanced LRC (`<mm:ss.xx>`) is shown as exact.
- Fonts are bundled through Fontsource (OFL licence).
- Lyrics come from LRCLIB; confirm its current API docs and terms before release.
