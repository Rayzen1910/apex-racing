# APEX RACING — Phase 8: Optimization & Release Readiness

Date: 2026-12-29  
Baseline: Phase 7 (`52a1d66`)  
Release Scope: Loading/error/WebGL-context resilience, vendor chunk splitting, license notices, README alignment, and Devil's Advocate release audit. No physics, vehicle config, or gameplay feature changes.

## 1. Bundle Optimization Summary

Configured `build.rollupOptions.output.manualChunks` in `vite.config.js` to separate vendor libraries from application code:

| Artifact | Before (Phase 7) | After (Phase 8) | Delta |
| --- | ---: | ---: | ---: |
| `dist/index.html` | 9.86 kB (gzip 2.77 kB) | 11.95 kB (gzip 3.34 kB) | +2.09 kB (inline loading/error overlay UI + CSS) |
| App chunk (`index-*.js`) | 836.69 kB (gzip 253.46 kB) | **69.67 kB (gzip 24.67 kB)** | **-91.7%** (app updates no longer invalidate vendor cache) |
| `vendor-touch-*.js` (`nipplejs`) | bundled | 20.64 kB (gzip 6.06 kB) | Split |
| `vendor-physics-*.js` (`cannon-es`) | bundled | 92.20 kB (gzip 26.24 kB) | Split |
| `vendor-three-*.js` (`three` + `postprocessing`) | bundled | 656.68 kB (gzip 198.20 kB) | Split (remains >500 kB minified due to Three.js core) |

> Note: Under Vite 8.4.6 (Rolldown), returning separate names for `three` and `postprocessing` via `manualChunks(id)` merged `three` into `postprocessing`'s chunk. Grouping them explicitly under `vendor-three` keeps the chunk name accurate and isolates rendering dependencies from app code. `chunkSizeWarningLimit` was intentionally left at its default (500 kB) rather than silenced.

## 2. Devil's Advocate Release Audit (Max 5 Risks)

1. **Zero real-device hardware verification (HIGH — Release Blocker for mobile sign-off):**  
   All browser tests ran on desktop headless Chromium with SwiftShader software rendering. Actual Android/iOS GPU frame times, thermal throttling, `devicePixelRatio` memory spikes, iOS Safari Web Audio unlock behavior, and physical gamepad axis/button mappings remain **unverified**.
2. **`vendor-three` chunk exceeds 500 kB minified (MEDIUM):**  
   `vendor-three-*.js` is 656.68 kB minified (198.20 kB gzip) because `three` 0.185.1 core + `postprocessing` 6.39.6 are loaded eagerly on boot. Cold-start download and JS parse time on slow 3G/4G mid-range phones may be noticeable despite HTTP caching.
3. **WebGL context-loss under memory pressure (MEDIUM):**  
   Headless Chromium/SwiftShader logged `WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost` while running the multi-context browser suite (which opens 6 concurrent browser contexts without closing prior ones). Phase 8 adds `webglcontextlost`/`webglcontextrestored` handling and prevents unhandled blank screens, **but** full post-processing FBO recovery after a real GPU reset on mobile drivers has not been stress-tested on hardware.
4. **No automated tests for WebGL/audio rendering paths or full race completion (MEDIUM):**  
   `test/phase8.test.mjs` covers pure-JS `runtimeStatus` state transitions and error formatting, and `test/browser.py` covers launch, menus, controls, pause, restart, mode switching, touch, and scroll-locking — but neither verifies actual GPU pixel output, Web Audio output waveform, or a full 3-lap AI race finish in a real browser.
5. **Client-side-only persistence & single circuit scope (LOW):**  
   Best laps and settings live only in `localStorage` (lost if site storage is cleared or in private browsing). There is one fictional circuit, no Career Mode, and no online multiplayer (documented honestly in `README.md`).

## 3. Verification Status (Strictly Separated)

### (1) Automated Unit Tests — `npm test`
- **Status:** PASS (**52 / 52** passed, 0 failed, 1.26 s)
- Includes new `test/phase8.test.mjs` (4 tests covering `formatFatalError`, `isWebGLError`, `createRuntimeStatus` transitions, and sticky fatal error handling) plus all existing Phase 2.6–7 unit tests.

### (2) Production Build — `npm run build`
- **Status:** PASS (built in 263 ms)
- Expected Vite >500 kB chunk reporter notice applies **only** to `vendor-three-*.js` (656.68 kB minified / 198.20 kB gzip); app chunk is 69.67 kB (24.67 kB gzip).

### (3) Simulated / Headless Browser Tests — `.venv\Scripts\python.exe -u test/browser.py`
- **Status:** **83 / 84 passed** (1 console-warning check failed)
  - All 83 functional checks passed: Main Menu, lap selector, Controls/Settings, desktop keyboard driving/braking/reset, Pause/Resume/Restart, countdown launch gating, Time Trial ↔ Grand Prix mode switching, hybrid touchscreen laptop switching, portrait/landscape/small emulated touch controls, and scroll-lock probes.
  - 1 check failed: `no console errors or warnings` reported `['WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost']` from Chromium/SwiftShader across the 6 unclosed browser contexts. No JS exceptions, unhandled promise rejections, or app errors occurred.

### (4) Real-Device Manual Tests
- **Status:** **NOT RUN** in this environment.
- Required before broad public release:
  - [ ] Physical Android phone (portrait + landscape): loading overlay dismissal, touch steering/pedals, safe-area inset layout, audio unlock & mute toggle, Low/Medium FPS stability.
  - [ ] Desktop/laptop real GPU: High/Medium/Low switching, shadow clarity, full 1-lap and 3-lap Time Trial + Grand Prix finish flow.
  - [ ] Physical USB/Bluetooth gamepad: steering deadzone, throttle/brake triggers, reset button, disconnect mid-turn clears inputs.
  - [ ] Background/tab-switch & orientation change: audio silences, inputs clear, WebGL resumes cleanly without blank screen.

## 4. License Hygiene
- Created `THIRD_PARTY_NOTICES.md` with versions and licenses verified directly from `node_modules/*/package.json` (`three` 0.185.1 MIT, `cannon-es` 0.20.0 MIT, `postprocessing` 6.39.6 Zlib, `nipplejs` 1.0.4 MIT, `vite` 8.4.6 MIT).

## 5. Final Release Readiness Verdict

**Verdict: CONDITIONAL GO (v1.0 Release Candidate — Desktop/Web Ready, Mobile Sign-Off Pending)**

The codebase is clean, modular, license-audited, vendor-chunked, and protected by loading/error/context-loss fallbacks with 52/52 unit tests passing and 83/83 functional headless browser checks passing. **Before announcing production Android/gamepad support**, complete the real-device manual checklist in Section 3.4 and investigate the SwiftShader `CONTEXT_LOST_WEBGL` console warning under multi-context teardown.
