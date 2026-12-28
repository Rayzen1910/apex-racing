# APEX RACING - Atomic Development Roadmap

Aligned strictly with `PRD.md` v1.0 (starting from existing Phase 2.6 foundation).

## Phase 2.7 - Multi-Platform Control System
- [ ] **2.7.1 Read-only audit:** Inspect current repo, git status, `package.json`, `src/controls/*`, `test/*`, and run baseline `npm test` + `npm run build` + `npm run test:browser`. Report gaps vs PRD.
- [ ] **2.7.2 Gamepad module:** Create `src/controls/gamepad.js` (feature detection, standard/xbox/playstation/custom profiles, deadzone, trigger/axis normalization, connect/disconnect cleanup).
- [ ] **2.7.3 Input settings store:** Create `src/controls/inputSettings.js` (`localStorage` persistence under `apex_racing_settings_v1`, defaults, reset-to-default).
- [ ] **2.7.4 Unified arbiter integration:** Update `src/controls/createInput.js` to arbitrate keyboard/touch/gamepad deterministically without summing opposing inputs; clear state on disconnect/blur/visibilitychange.
- [ ] **2.7.5 Active source & settings UI:** Update `src/ui/Hud.js` to show active input source; add minimal `src/ui/SettingsPanel.js` for deadzone, sensitivity, and profile switching.
- [ ] **2.7.6 Tests & hardware checklist:** Extend `test/input.test.mjs` and `test/browser.py` (simulated gamepad + disconnect). Deliver real-device manual checklist (Android, laptop, physical gamepad).

## Phase 3 - Circuit & Collision System
- [ ] **3.1 Spline track generator:** Build fictional circuit 01 spline data separating visual road mesh (asphalt, kerb, grass, gravel/runoff) from collision geometry.
- [ ] **3.2 Barrier collision:** Generate `cannon-es` Box barriers along track edges; verify car cannot pass through or clip under walls.
- [ ] **3.3 Start/finish & ordered checkpoints:** Add gate definitions and sequential validation module under `src/tracks/`.
- [ ] **3.4 Camera & props:** Tune chase camera for corners; add lightweight fictional trackside structures/grandstands.
- [ ] **3.5 Tests:** Automated tests for track generation, barrier containment, checkpoint order, and safe reset state.

## Phase 4 - Race Rules, Lap & HUD
- [ ] **4.1 Race state machine:** Add countdown start, running, paused, and finished states under `src/race/`.
- [ ] **4.2 Lap counter & timer:** Implement lap timer, best lap tracking, off-track lap invalidation, and Time Trial result summary.
- [ ] **4.3 UI screens:** Add pause menu, restart action, and results table wired to real race state.

## Phase 5 - AI Opponents
- [ ] **5.1 AI driver:** Create `src/ai/` look-ahead racing line driver (target speed + braking points) emitting unified `{ steer, throttle, brake, handbrake }` input.
- [ ] **5.2 Small grid test:** Spawn 3-5 AI opponents sharing `FormulaCar`; test collisions, basic overtaking, and frame stability.

## Phase 6 - Game Modes
- [ ] **6.1 Time Trial mode:** Complete standalone loop with best-lap persistence.
- [ ] **6.2 Grand Prix mode:** Race against AI grid with finishing positions.
- [ ] **6.3 Career mode:** Deferred until core race loop is verified stable and user confirms product scope.

## Phase 7 - Visual, Audio & Feedback
- [ ] **7.1 Postprocessing tiers:** Add Low/Medium/High quality presets (disable heavy effects on mobile by default).
- [ ] **7.2 Procedural/licensed audio:** Engine pitch, tire scrub, collision impact, and UI cues with mute toggle.

## Phase 8 - Optimization & Release Readiness
- [ ] **8.1 Profiling:** Measure real FPS on physical Android (target >=30 FPS) and desktop/PC (target 60 FPS); optimize draw calls, shadows, and geometries.
- [ ] **8.2 Release hygiene:** Loading/error states, third-party dependency license notices, browser compatibility check, final build & ZIP checkpoint.

## Pending Product Decisions (Confirm Before Building Affected Milestone)
- Cockpit camera in v1 or deferred?
- Exact AI opponent count (3-5) for v1?
- Career Mode required for v1 release?
- Gamepad profiles: Xbox/PlayStation/Generic presets or manual rebind only?
- Minimum target browser and Android device tier?
- Fully fictional circuit layout or general inspiration?
