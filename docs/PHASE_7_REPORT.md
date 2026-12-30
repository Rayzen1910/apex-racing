# APEX RACING — Phase 7 Report (Documentation & Final Delivery)

**Date:** 2026-12-30  
**Branch:** `main`  
**Verification Run:** End-to-end Stages 0–7 audit & hardening pass (no AAA/F1-simulator parity claimed).

## Scope & Non-Goals
- **Implemented & committed in this pass:**
  - **Stage 1 (`05ac6b1`):** Architectural stepped tower crowns (`InstancedMesh`) on `skylineGroup` in `src/tracks/trackAtmosphere.js` (breaking up boxy silhouettes with 1 extra draw call), preserved working-tree 256×512 curtain-wall facade texture, layered procedural 2D fBM clouds in `src/rendering/skyEnvironment.js`, `NormalBlending` restrained fire flames in `src/effects/crashFx.js`, and Ultra Bloom dial-back (`intensity: 0.44 → 0.28`, `luminanceThreshold: 0.86 → 0.94`) in `src/effects/createComposer.js`.
  - **Stage 2 (`61dd5b6`):** Calibrated `FormulaCarView.js` emissive intensities across `computeBrakeLightState`, `computeRearLedState`, `headlightMat`, `tailLightMat`, `evGlowMat`, and `medicalLedMat` to eliminate rear-end bloom blowout under Ultra postprocessing (e.g., critical blink `4.4 → 2.1`, braking max `4.4 → 2.3`, disc glow cap `2.4 → 1.45`).
  - **Stage 3 (`1152ac7`):** Unified AI `handbrake` input contract to boolean (`false`) across `src/ai/aiDriver.js` and `src/main.js` (`GATED_AI_INPUT`, `CRASH_CUT_AI_INPUT`) matching player keyboard/gamepad/touch input shapes.
  - **Stage 4 (validated):** Re-verified 120 Hz fixed-timestep determinism (30/60/144 fps identical), acceleration (`0–100` 2.79 s, `0–200` 6.18 s), braking (`195→0` km/h in 65.83 m / 2.59 s), reverse gear, slalom, barriers, race control (VSC/SC/Red Flag/Stewards), and lap validation via unit tests.
  - **Stage 5 (`7a93a2d`):** Shifted `#flag-banner`, `#impact-toast`, `#stewards-toast`, `#damage-pill`, and `#track-limits-toast` down 40 px in `index.html` to prevent overlap with the top HUD.
  - **Stage 6 (measured static/build; real-device pending):** Recorded exact Vite production bundle breakdown and test runtime; documented headless browser environment block honestly.
- **Non-goals / untouched:** No rebuild, no dependency changes, no external/licensed assets, no `src/main.js` rewrite, no dynamic weather before real-device GPU budgets are measured. Untracked `Microsoft/` and `docs/APEX_RACING_PHASE1.md` left untouched per user-file protection rule.

## Exact Verification Results

### Unit Tests — `npm test` (`node --test test/*.test.mjs`)
- **Result:** `118 pass / 0 fail / 0 cancelled / 0 skipped` (`duration_ms 15727.14`)
- Covers: AI determinism/racecraft/pack safety, atmosphere density & layout, broadcast intro, circuit physics/ribbon, crash FX, F1 Pack 1 & 2 (active aero, rear LED, ERS, tyres, flags), game modes, gamepad, garage (5 fictional classes), input arbiter, quality tiers (Low/Medium/High/Ultra), procedural textures, particle/skidmark pools, physics 120 Hz determinism, race control (VSC/SC/Red Flag/Stewards/DNF), race session, touch mode.

### Production Build — `npm run build` (`vite build`)
- **Result:** PASS in `465 ms` (63 modules transformed)
- `dist/index.html`: `63.17 kB` (gzip `10.90 kB`)
- `dist/assets/vendor-touch-aU1wvOk-.js`: `20.64 kB` (gzip `6.06 kB`)
- `dist/assets/vendor-physics-BTVQPgZL.js`: `92.20 kB` (gzip `26.24 kB`)
- `dist/assets/index-DGsMMThA.js`: `323.90 kB` (gzip `106.15 kB`)
- `dist/assets/vendor-three-dvhbSrVr.js`: `727.34 kB` (gzip `215.70 kB`) — pre-existing Vite `>500 kB` chunk warning.

### Browser Tests — `test/browser.py`
- **Status:** BLOCKED BY ENVIRONMENT (not a code failure). `.venv\Scripts\python.exe` references missing base interpreter `C:\Users\HP 445 G9\AppData\Roaming\uv\python\cpython-3.11-windows-x86_64-none\python.exe`, and system `python` is inaccessible. Therefore live WebGL screenshots, draw-call counts, GPU memory, and real-device FPS (desktop 60 FPS / Android 30 FPS targets) remain **unverified** in this environment.

## Devil's Advocate Counterarguments & Known Limitations
- **Visual sign-off without screenshots:** Emissive dial-backs (`FormulaCarView.js`), stepped skyline crowns (`trackAtmosphere.js`), and fBM clouds (`skyEnvironment.js`) are verified by code inspection, unit tests, and build — NOT visually inspected in a running browser/GPU here. Final visual tuning should be confirmed on real hardware.
- **Difficulty tuning (`aiDriver.js`):** Difficulty tiers still partly scale raw `maxSpeed` / `paceScale` rather than purely driving precision, braking confidence, and mistake rate.
- **Hairpin nearest-index lookup:** Windowed nearest-point tracking (`aiDriver.js`) still has a theoretical crossover risk on ultra-tight loops compared to pure arc-length progression.
- **Terrain vs. physics:** Outer contoured terrain in `circuitView.js` is visual-only; `circuitPhysics.js` still uses a flat ground slab.
- **Unverified performance targets:** Real-device GPU frame times, draw calls across 1/3/5/9/11 AI, thermal throttling on Android, and 5-minute sustained memory stability must be measured on actual target hardware.

## Rollback Points
- Pre-pass HEAD: `00ba528`
- Stage 1 (visual world & restrained fire/bloom): `05ac6b1`
- Stage 2 (car emissives & rear/medical LEDs): `61dd5b6`
- Stage 3 (boolean AI `handbrake` contract): `1152ac7`
- Stage 5 (HUD toast clearance): `7a93a2d`
