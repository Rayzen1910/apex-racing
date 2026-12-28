# APEX RACING — Phase 5 Verification (AI Opponents)

## Scope
Implemented Phase 5 AI opponents on top of the verified Phase 4 Time Trial, Phase 3 closed-loop circuit, and Phase 2.7 multi-platform control baseline without modifying `src/vehicles/config.js`, `FormulaCar`, or the `cannon-es` 120 Hz physics engine.

### Files Added / Modified
- **Added `src/ai/gridConfig.js`**: Pure-JS fictional 4-car roster (`YOU` / Apex Racing, `K. Voss` / Valkyrie Motorsport, `L. Moretti` / Solaris GP, `T. Sato` / Veridian Works) and `buildGridSlots(circuit, roster)` placing the player on `circuit.start` and 3 AI opponents on staggered grid slots behind/beside the start line along the spline.
- **Added `src/ai/aiDriver.js`**: Pure-JS look-ahead racing line driver using `circuit.points` with precomputed curvature and 2-pass backward corner-braking speed profile, speed-scaled look-ahead steering, gentle lateral overtaking/avoidance offset, safe stuck recovery (`reset: true` pulse once after timeout), zero per-frame allocations, and exact unified input shape `{ steer: -1..1, throttle: 0..1, brake: 0..1, handbrake: 0..1, reset, source: 'ai' }`.
- **Added `src/ai/standings.js`**: Pure-JS live position tracker (`P1/4`..`P4/4`) using lap/checkpoint/spline progress with start-line wraparound handling and finish-time ordering (zero per-frame allocations inside `update()`).
- **Modified `src/vehicles/FormulaCarView.js`**: Added optional `livery` argument (`{ primary, accent, helmet }`) defaulting to existing player colors so AI cars use distinct fictional team liveries with identical lightweight procedural geometry.
- **Modified `src/race/raceSession.js`**: Added `standings: null` field to `state` with zero breaking changes to Phase 4 behavior.
- **Modified `src/ui/RaceOverlays.js`**: Added optional Classification standings table inside `#results-overlay` rendered when `raceState.standings?.length > 1`.
- **Modified `index.html`**: Added minimal matte motorsport styles for `.race-subhead` and `.results-table tr.is-player`.
- **Modified `src/main.js`**: Spawned 3 AI cars on staggered grid slots reusing `createFormulaCar` + `createCarView` + `createLapTracker`, gated AI inputs identically with `GATED_AI_INPUT` during `countdown`, `paused`, and `finished`, handled safe AI stuck resets to the nearest spline point, wired live standings into `Hud.js` (`P1/4`..`P4/4`) and finish results, and reset AI cars/drivers/trackers/standings on full restart.
- **Added `test/ai.test.mjs`**: 7 unit test suites covering unified input shape & clamping, look-ahead steering direction, corner braking, lateral rival avoidance, stuck recovery, staggered grid slot spacing, and live standings sorting (including start-line wraparound and finish order).

---

## 1. Automated Unit Tests & Production Build

- **`npm test`** (`node --test test/*.test.mjs`): **PASS — 39/39 tests passed** (0 failed).
  - Includes 7 new AI suites in `test/ai.test.mjs` alongside all 32 existing Phase 2.6–4 tests.
- **`npm run build`** (`vite build`): **PASS** (37 modules transformed, `dist/assets/index-hLMj9zqe.js` 817.57 kB, gzip 247.30 kB, built in 343 ms).

> Note: Existing Vite chunk-size warning (>500 kB) remains unchanged.

---

## 2. Simulated / Headless Browser Tests

- **`.venv\Scripts\python.exe -u test/browser.py`** (Headless Chromium + SwiftShader WebGL, emulated touch): **76/77 PASS, 1 FAIL** (same baseline result as Phase 4).
  - Desktop driving, steering, braking, blur, and reset checks: **PASS**.
  - Race HUD, `P`/`Escape` pause modal, Controls, Resume, Restart → countdown, and countdown launch gating checks: **PASS**.
  - Hybrid laptop layout switching: **PASS**.
  - Portrait (`390x844`), landscape (`844x390`), and small (`320x568`) emulated touch controls: **PASS**.
  - Touch scroll prevention (stick, gas, brake, canvas): **PASS**.
  - Failed check: `no console errors or warnings` — reported `['WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost']` after 6 sequential SwiftShader WebGL contexts across a 4m40s software-rendered run (same known pre-existing SwiftShader warning from Phase 4; zero JS runtime errors).

---

## 3. Real-Device Manual Tests (Not Executed)

Physical device and hardware tests are **not** covered by headless browser simulation. No real-device FPS claims are made here. Checklist for manual verification:

- [ ] Desktop browser: watch the 3 AI cars launch cleanly on `GO`, brake into corners, and update live `P1/4`–`P4/4` standings on the HUD.
- [ ] Desktop browser: pause (`P`/`Esc`) and restart (`Restart`) mid-race to verify AI cars freeze during pause and return cleanly to staggered grid slots on restart.
- [ ] Desktop browser: complete a 3-lap race and confirm the `SESSION COMPLETE` modal displays both the lap table and the `CLASSIFICATION` standings table.
- [ ] Physical Android phone (mid-range): verify sustained frame rate, thermal behavior, and visual clarity with 4 Formula cars on track.
- [ ] Physical Android phone (portrait & landscape): verify touch controls remain responsive with zero accidental page scroll during 4-car racing.
- [ ] Physical Bluetooth/USB gamepad: verify racing against AI opponents and clean input gating on pause/finish/disconnect.

---

## Known Limitations
- No Grand Prix championship or Career mode UI yet (reserved for Phase 6).
- AI overtaking uses gentle lateral offset avoidance rather than full multi-car racing-line planning or slipstream modeling.
- Off-track/stuck AI recovery resets to the nearest spline centerline point facing forward.
- Headless SwiftShader emitted `WebGL: CONTEXT_LOST_WEBGL` during long sequential multi-context runs; no JS runtime errors occurred.
