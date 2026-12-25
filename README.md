# SONIQ — Music, Made Atmospheric

[![CI](https://github.com/divyanshsaini251-ops/SONIQ/actions/workflows/ci.yml/badge.svg)](https://github.com/divyanshsaini251-ops/SONIQ/actions/workflows/ci.yml)

Animated, synced lyrics and audio-reactive lighting for your music.

Created and owned by **[@divyanshsaini251-ops](https://github.com/divyanshsaini251-ops)**.

SONIQ comes in two forms built from the same code:

| | **Web app** | **Windows app** |
|---|---|---|
| Get it | Open **https://divyanshsaini251-ops.github.io/SONIQ/** | Download the installer from [Releases](https://github.com/divyanshsaini251-ops/SONIQ/releases/latest) |
| Install | Nothing to install. In Chrome or Edge you can also click the install icon in the address bar to get it as an app. | Run `SONIQ_x.y.z_x64-setup.exe` (no admin rights needed) |
| Music source | Songs you open from your device (drag and drop works) | Detects whatever is playing: Spotify, YouTube in Brave/Chrome/Edge, VLC and more |
| Synced lyrics (LRCLIB), 8 animated styles | ✅ | ✅ |
| Album artwork | ✅ from the song file's cover picture | ✅ from the playing app |
| Visualizer | ✅ from the SONIQ player, a shared browser tab or screen, or the microphone | ✅ from everything your PC plays |
| Ambient lighting, including album colours and concert beams | ✅ inside the page, with a full screen mode | ✅ over your whole desktop, click-through |
| Black screen behind the lighting (turns a display into a light show) | ❌ | ✅ double-click or `Esc` to close |
| Floating lyrics overlay above other apps | ❌ | ✅ |
| Media keys / play, pause, skip, seek | ✅ for the SONIQ player | ✅ for the detected app |
| Keyboard shortcuts | ✅ while the page is focused | ✅ everywhere, even in games |
| Gaming Mode (lower GPU use) | ✅ | ✅ also makes the lyrics overlay click-through |
| Tray icon, start with Windows | ❌ | ✅ |

Everything runs on your device. Audio is analysed locally and never uploaded; the only network request is the song title and artist sent to [LRCLIB](https://lrclib.net) to find lyrics.

> **Windows SmartScreen:** the installer is not code-signed yet, so Windows may say "Windows protected your PC". Click **More info → Run anyway**.

## Using the web app

1. Open the link above in Chrome, Edge or Firefox, on a computer or phone. (Sharing tab or screen audio needs Chrome or Edge.)
2. Click **Open music files**, or drop songs anywhere on the page.
3. Lyrics appear on **Home**. If they are not found, fix the title or artist in the **SONIQ player** panel.
4. **Visualizer** and **Ambient Studio** react to the song automatically. To visualise Spotify or YouTube instead, choose *Browser tab or screen audio* in the Visualizer, press **Start capture**, pick the tab (or your entire screen on Windows) and tick **Share audio**.

## Keyboard shortcuts

Turn them on or off in **Settings**. On Windows they work even while a game or another app has focus.

| Shortcut | Action |
|---|---|
| `Ctrl + Alt + Space` | Play / pause |
| `Ctrl + Alt + →` / `←` | Next / previous track |
| `Ctrl + Alt + G` | Gaming Mode on / off |
| `Ctrl + Alt + L` | Show / hide the lyrics overlay (Windows app) |
| `Ctrl + Alt + A` | Show / hide the lighting (Windows app) |
| `Ctrl + Alt + S` | Open SONIQ (Windows app) |

In the Windows app, closing the window keeps SONIQ running in the tray next to the clock. Right-click the tray icon for the overlay, lighting, Gaming Mode and **Quit**. You can switch this off, and turn on **Start with Windows**, in Settings.

## Developing

Requirements: [Node.js](https://nodejs.org) 20 or newer. For the Windows app you also need [Rust](https://rustup.rs) (stable, MSVC toolchain) and the [Visual Studio C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/); WebView2 ships with Windows 11.

```sh
git clone https://github.com/divyanshsaini251-ops/SONIQ.git
cd SONIQ
npm install

npm run dev          # web app at http://localhost:1420
npm run tauri dev    # Windows app with hot reload

npm run typecheck && npm run lint && npm test
npm run cargo:fmt && npm run cargo:test   # Rust checks (needs a build first: npm run build)
npm run tauri build                       # installers in src-tauri/target/release/bundle
```

### How the two builds differ

`src/services/platform.ts` detects whether the code runs inside Tauri. The audio and media services then use either the Rust commands (WASAPI loopback, Windows media sessions, overlay windows) or the browser versions:

- `src/services/audio/webAudio.ts` — Web Audio capture from the player, a shared tab/screen or the microphone
- `src/services/audio/webAnalyzer.ts` — TypeScript port of the Rust FFT analyser, so both builds produce identical visuals
- `src/services/media/webPlayer.ts` — local-file player that stands in for Windows media detection

### Automation (GitHub Actions)

| Workflow | When | What |
|---|---|---|
| `ci.yml` | every push and pull request | typecheck, lint, tests and web build on Linux; Rust format check and tests on Windows |
| `pages.yml` | every push to `main` | builds and publishes the web app to GitHub Pages |
| `release.yml` | pushing a tag like `v0.1.0` | builds the Windows installers (`.exe` and `.msi`) and attaches them to a GitHub Release |

**One-time setup:** in the repository go to *Settings → Pages* and set **Source** to **GitHub Actions**. After that the web app deploys on every push.

**Releasing a new version:** bump `version` in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, update **What's new** in `.github/workflows/release.yml`, commit, then:

```sh
git tag v0.2.1
git push origin v0.2.1
```

## Status

| Area | State |
|---|---|
| Dashboard, design system, settings and colour themes | Done |
| LRC / enhanced LRC parsing, word timing, sync engine, LRCLIB lookup and cache, `.lrc` import | Done, unit-tested |
| Lyric styles: Karaoke, Floating, Fade, Typewriter, Minimal, 3D Stack, Bounce Rhythm, Aurora Flow | Done |
| Windows media detection, controls and album artwork (GSMTC) | Done |
| WASAPI loopback capture, FFT analysis, Visualizer | Done |
| Lyrics overlay window and full-screen lighting overlay | Done (Windows app) |
| Ambient Studio: Aurora, Screen Edge, Pulse, Particle Flow, Ambient Screen, Album Colours, Concert Beams, presets | Done |
| Web app: local player, Web Audio capture, full screen modes, installable | Done |
| Tray icon, global shortcuts, start with Windows, Gaming Mode, single-instance launch | Done |
| Code-signed installer | Not yet |

## Notes

- Line-timed LRC gets *estimated* word timing and is labelled as such. Only enhanced LRC (`<mm:ss.xx>`) is shown as exact.
- Fonts are bundled through Fontsource (OFL licence).
- Lyrics come from LRCLIB; check its API terms before a public launch.

## Owner

SONIQ is created and owned by **[@divyanshsaini251-ops](https://github.com/divyanshsaini251-ops)**. Contributions are welcome through pull requests; the owner decides what gets merged and released.

## Licence

[MIT](LICENSE) © divyanshsaini251-ops. You may use, copy, modify and share the code, as long as the copyright and licence notice stay with it.
