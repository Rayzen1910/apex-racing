# APEX RACING

3D Formula-style browser racing game built with Three.js, `cannon-es` (120 Hz fixed-step physics), `postprocessing`, and `nipplejs` on a single shared codebase for desktop/PC, laptop, and mobile touch devices. All teams, cars, liveries, and circuits are fictional.

## Requirements
- Node.js `^20.19.0 || >=22.12.0`
- Optional for browser checks: Python 3 + Playwright + Chromium (`.venv\Scripts\python.exe` on Windows)

## Setup & Commands
```powershell
npm install
npm run dev          # Dev server with --host for LAN testing
npm run build        # Production build into dist/
npm run preview      # Preview dist/ locally
npm test             # Node unit tests (test/*.test.mjs)
```

Browser verification (build first, run separately in PowerShell):
```powershell
npm run build
npm run test:browser
# Windows venv Playwright command:
.venv\Scripts\python.exe -u test/browser.py
```

## Controls
- **Keyboard:** `W` / `Up` throttle, `S` / `Down` brake/reverse, `A`/`D` or `Left`/`Right` steer, `R` reset to start, `P` / `Esc` pause/resume.
- **Touch / Mobile:** Left-side `nipplejs` analog steering stick, right-side Throttle / Brake buttons, top-right Reset & Pause buttons. Automatically activates on touch devices and switches dynamically with keyboard on hybrid touchscreen laptops.
- **Gamepad:** Standard Gamepad API polling with deadzone normalization and automatic disconnect clearing.
- **Safety:** Active inputs clear on `blur`, `pagehide`, `visibilitychange`, `orientationchange`, `pointercancel`, `gamepaddisconnected`, and `webglcontextlost`.

## Game Modes
- **Time Trial:** Solo hot-lapping (1, 3, or 5 laps) with lap validity tracking and `localStorage` best-lap persistence.
- **Grand Prix:** Race against 3 AI opponents on a staggered starting grid with live standings and race results.
- **Career:** Displayed as a disabled roadmap placeholder (not implemented in v1).

## Quality Tiers & Audio
Configurable in the **Settings** panel (persisted in `localStorage`):
- **Low:** Pixel ratio cap `1.0`, shadows off, direct renderer path (no composer). Default on touch/mobile devices.
- **Medium:** Pixel ratio cap `1.5`, shadows off, `EffectComposer` with SMAA + vignette. Default on desktop.
- **High:** Pixel ratio cap `2.0`, PCF shadows (`1024x1024`), `EffectComposer` with SMAA + vignette.
- **Procedural Web Audio:** Engine pitch/RPM synthesis, countdown beeps, lap/finish cues, and collision thuds (unlocked on first user gesture, silenced on pause/blur/context loss).

## Release & License Hygiene
- Runtime error / WebGL fallback overlay and `webglcontextlost` / `webglcontextrestored` handling.
- Loading overlay dismissed automatically once the first frame renders.
- Vendor bundle splitting configured via `vite.config.js` (`manualChunks`).
- See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for verified dependency versions and licenses.
- See [docs/APEX_RACING_PHASE8.md](docs/APEX_RACING_PHASE8.md) for the Phase 8 Devil's Advocate audit and release readiness verdict.

## Known Limitations
- Single fictional circuit; no Career Mode, track selector, or online multiplayer.
- Real-device Android/iOS GPU frame times, physical gamepad mappings, and mobile Web Audio playback have **not** been hardware-verified in this environment (automated checks use headless Chromium with SwiftShader).
- `three` (`vendor-three`) remains a single library chunk >500 kB minified before gzip (expected for Three.js).
- Build artifacts and `localStorage` records are client-side only; clearing site storage resets saved settings and personal bests.
