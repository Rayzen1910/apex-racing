# APEX RACING - Atomic Development Roadmap

Aligned with actual code status (post-Stage 7). Checkboxes marked `[x]` are implemented and verified; `[ ]` remain pending.

## Status summary

All core features from Phases 2.7–7 are implemented and verified with 118/118 Node unit tests passing and a passing Vite production build. Real-device GPU/FPS profiling (Phase 8.1) and Career Mode (Phase 6.3) remain deferred pending hardware availability and product confirmation. No licensed F1 assets/names are used.

## Phase 2.7 - Multi-Platform Control System

- [x] **2.7.1 Read-only audit:** Repo inspected, baseline `npm test` (118/118) + `npm run build` pass. `npm run test:browser` cannot run (Chromium absent, no network — environment gap, not code failure).
- [x] **2.7.2 Gamepad module:** `src/controls/createGamepad.js` exists with feature detection, deadzone, trigger/axis normalization, connect/disconnect cleanup.
- [x] **2.7.3 Input settings store:** Settings persisted in `localStorage`; defaults and reset-to-default present.
- [x] **2.7.4 Unified arbiter integration:** `src/controls/createInput.js` arbitrates keyboard/touch/gamepad into one `{steer,throttle,brake,handbrake}` shape; clears on disconnect/blur/visibilitychange.
- [x] **2.7.5 Active source & settings UI:** HUD shows active input source; SettingsPanel for deadzone/sensitivity/profile.
- [ ] **2.7.6 Real-device manual checklist:** Android, laptop, physical gamepad — deferred (no hardware in this env).

## Phase 3 - Circuit & Collision System

- [x] **3.1 Spline track generator:** Fictional Circuit 01 with visual road mesh (asphalt, kerb, grass, gravel/runoff) separate from collision geometry.
- [x] **3.2 Barrier collision:** `cannon-es` Box barriers along track edges; car cannot pass through or clip under walls.
- [x] **3.3 Start/finish & ordered checkpoints:** Gate definitions + sequential validation (`src/tracks/`, `src/race/lapTracker.js`, `raceSession.js`).
- [x] **3.4 Camera & props:** Chase camera tuned; grandstands/pit building/timing tower/bridges/tecpro/catch fencing/skyline (tier-gated).

## Phase 4 - Race Rules, Lap & HUD

- [x] **4.1 Race state machine:** countdown/running/paused/finished (`src/race/raceSession.js`, `raceFlags.js`, `raceControl.js`).
- [x] **4.2 Lap counter & timer:** lap timer, best lap, off-track lap invalidation, Time Trial result summary.
- [x] **4.3 UI screens:** pause menu, restart, results table wired to real race state.

## Phase 5 - AI Opponents

- [x] **5.1 AI driver:** `src/ai/aiDriver.js` racing-line driver emitting unified `{steer,throttle,brake,handbrake}` input (same physics path as player; no teleport except explicit stuck recovery).
- [x] **5.2 Grid test:** 1–11 AI opponents; DNF cap (3) prevents Turn-1 pileups; pace shuffle seeded (`createSeededRng`, deterministic/repeatable).

## Phase 6 - Game Modes

- [x] **6.1 Time Trial mode:** standalone hot-lap loop with best-lap persistence (`localStorage`).
- [x] **6.2 Grand Prix mode:** race against AI grid with finishing positions (1/3/5/9/11 AI, default 3).
- [ ] **6.3 Career mode:** Deferred until core race loop stable and product scope confirmed (`gameModes.js` Career `status:'ROADMAP'`).

## Phase 7 - Visual, Audio & Feedback

- [x] **7.1 Postprocessing tiers:** Low/Medium/High/Ultra presets (pixel ratio, shadows, composer, particles, bloom opt-in Ultra only).
- [x] **7.2 Procedural/original audio:** Engine pitch/RPM synthesis, tyre scrub, collision thuds, countdown beeps; no licensed audio. Gesture unlock + pause/blur/context-loss silencing.

## Phase 8 - Optimization & Release Readiness

- [ ] **8.1 Profiling:** Real FPS on physical Android (>=30) and desktop/PC (>=60); draw calls, shadows, geometries — deferred (no Chromium/GPU/physical device in this env).
- [x] **8.2 Release hygiene:** Loading/error states, `webglcontextlost`/`webglcontextrestored` handling, THIRD_PARTY_NOTICES.md, final build checkpoint.

## Pending Product Decisions (Confirm Before Building Affected Milestone)

- Cockpit camera in v1 or deferred?
- Career Mode required for v1 release?
- Minimum target browser and Android device tier?
- Fully fictional circuit layout (already implemented as Circuit 01).
