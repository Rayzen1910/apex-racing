# APEX RACING — Phase 4 Verification (Race Rules, Lap & HUD)

## Scope
Implemented Phase 4 Time Trial race rules on top of the verified Phase 3 circuit and Phase 2.7 multi-platform control system without modifying `src/vehicles/config.js`, `FormulaCar`, `cannon-es` 120 Hz physics, or circuit geometry/barriers.

### Files Added / Modified
- **Added `src/race/raceSession.js`**: Pure-JS race state machine (`countdown`, `running`, `paused`, `finished`), 3-2-1-GO countdown with driving input gating until GO, configurable `totalLaps` (default `3`), pause/resume/restart transitions, off-track checker (`createOffTrackChecker`), ordered checkpoint reuse via `src/race/lapTracker.js`, valid vs invalid lap tracking, `bestLapTime` (valid laps only), `totalTime`, `completedLaps`, and `TIME TRIAL` / `P1/1` labels.
- **Added `src/ui/RaceOverlays.js`**: Countdown overlay (`3`, `2`, `1`, `GO`), compact `#pause-btn` (desktop + touch), Pause modal (`Resume`, `Restart`, `Controls`), Session Complete results modal (`Best Lap`, `Total Time`, `Valid Laps`, lap table, `Retry`), and `formatRaceTime()`.
- **Modified `src/ui/Hud.js`**: Added mode/position row (`TIME TRIAL · P1/1`), lap validity badge (`VALID` / `OFF-TRACK` / `INVALID`), total laps (`/3`), best lap, and total time while preserving all existing Phase 2.6/2.7/3 telemetry element IDs.
- **Modified `src/ui/SettingsPanel.js`**: Added `open()` method so Pause → Controls opens the control settings panel.
- **Modified `src/main.js`**: Wired `raceSession`, `overlays`, `P`/`Escape` pause toggle, input clearing (`release()`) on pause/finish/restart, physics pause freeze, and `GATED_INPUT` during `countdown`/`finished`.
- **Modified `index.html`**: Matte motorsport styling (`#0E1116`, `#181D25`, `#E1062C`, `#16C784`, tabular numerals), touch-safe pause button, countdown/pause/results overlays, and `#overlays` mount point.
- **Added `test/raceSession.test.mjs`**: Unit tests for countdown gating, pause/resume timer freeze, restart reset, skipped checkpoint rejection, off-track invalidation, best-lap filtering, finish transition, and `createOffTrackChecker`.
- **Modified `test/browser.py`**: Added Phase 4 desktop checks (HUD mode/validity, `P`/`Escape` pause modal, Controls/Resume/Restart buttons, countdown launch gating) and reset between steering checks so the car is not pinned against the circuit barrier.

---

## 1. Automated Unit Tests & Production Build

- **`npm test`** (`node --test test/*.test.mjs`): **PASS — 32/32 tests passed** (0 failed).
  - Includes 4 new suites in `test/raceSession.test.mjs` covering countdown gating, pause/resume, skipped checkpoints, off-track invalidation, valid-only best lap, finish state, restart, and off-track distance check.
- **`npm run build`** (`vite build`): **PASS** (34 modules transformed, `dist/assets/index-DmUDN5gh.js` built in 363 ms).

> Note: Existing Vite chunk-size warning (>500 kB) remains unchanged.

---

## 2. Simulated / Headless Browser Tests

- **`.venv\Scripts\python.exe -u test/browser.py`** (Headless Chromium + SwiftShader WebGL, emulated touch): **76/77 PASS, 1 FAIL**.
  - All desktop driving, steering, braking, blur, and reset checks: **PASS** (after resetting between `A`/`D` steering checks to avoid staying pinned on the Phase 3 barrier).
  - All 7 new Phase 4 checks (`race HUD`, `P` pause, `Controls`, `Resume`, `Escape` pause, `Restart` → countdown, countdown launch gating): **PASS**.
  - Hybrid laptop layout switching: **PASS**.
  - Portrait (`390x844`), landscape (`844x390`), and small (`320x568`) emulated touch controls: **PASS**.
  - Touch scroll prevention (stick, gas, brake, canvas): **PASS**.
  - Failed check: `no console errors or warnings` — reported `['WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost']` after creating 6 sequential SwiftShader WebGL contexts across a ~5-minute software-rendered run.

---

## 3. Real-Device Manual Tests (Not Executed)

Physical device and hardware tests are **not** covered by headless browser simulation. Checklist for manual verification:

- [ ] Desktop browser: complete a full 3-lap Time Trial, verify `SESSION COMPLETE` modal displays `Best Lap`, `Total Time`, `Valid Laps`, lap table, and `Retry`.
- [ ] Desktop browser: cut a corner beyond the kerb and verify HUD switches to `OFF-TRACK` / `INVALID` and does not overwrite `Best Lap`.
- [ ] Physical Android phone (portrait & landscape): verify Pause button does not overlap Reset or HUD telemetry and never causes accidental page scroll.
- [ ] Physical Android phone: test backgrounding/app-switching while paused and during countdown to confirm no stuck inputs.
- [ ] Physical Bluetooth/USB gamepad: verify pause/restart clears steering/throttle/brake inputs cleanly.

---

## Known Limitations
- No AI opponents or Career/Grand Prix modes yet (per Phase 4 scope).
- Off-track detection checks distance to nearest centerline sample points (`kerbOffset` threshold); high-speed corner cutting between sparse points is bounded by the 140-sample spline and primitive Box barriers.
- Pressing `R` mid-lap performs a soft reset (clears current lap timer/checkpoints and restores `lapValid = true`); full restart resets the entire session to countdown.
- Headless SwiftShader run emitted `WebGL: CONTEXT_LOST_WEBGL` during long multi-context teardown; no JS runtime errors occurred.
