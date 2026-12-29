# APEX RACING — Fictional Circuit Atmosphere Upgrade

## Overview
Upgraded the fictional Formula-style circuit environment with procedural trackside motorsport atmosphere using only Three.js primitives, `InstancedMesh`, and procedural `CanvasTexture` signage — zero external assets, zero real Formula 1 logos/team names/trademarks, and zero changes to `FormulaCar`, `src/vehicles/config.js`, `cannon-es` 120 Hz physics, Box barrier colliders, or Phase 2.7 controls.

## What Was Added / Changed
- **`src/tracks/trackAtmosphereData.js`** (pure JS, zero Three.js/DOM imports):
  - Fictional sponsor list (`APEX`, `VELOX`, `SOLARIS`, `VALKYRIE`, `VERIDIAN`, `KINETIC`).
  - Curvature-based corner detection for outer-corner tire stacks, corner grandstands, braking distance boards (`150`, `100`, `50`), and marshal posts.
  - Strict clearance validation (`minDistanceToCenterline`) ensuring every prop sits strictly outside `barrierOffset + barrierThickness * 0.5`.
  - Quality tier density presets (`getAtmosphereDensity`) scaling spectators, sponsor boards, tire stacks, floodlights, catch fencing, braking boards, marshal posts/flags, and canopy tents across `low`, `medium`, `high`, and `ultra`.
  - Zero-allocation `computeStartLightsState(raceState, totalCountdownSeconds, out)` mapping `raceSession` countdown (`1..5` red lights) -> GO (`0` red lights, green indicator active) -> off (`running`/`paused`/`finished`).
- **`src/tracks/trackAtmosphere.js`** (Three.js procedural builder):
  - Multi-tier covered grandstands along the main straight and key corners with stepped concrete tiers, sloped roofs, accent fascia, instanced steel support trusses, stair aisles, and instanced colorful seated spectator blocks (single `InstancedMesh` draw call).
  - Pit lane complex opposite the main grandstand: numbered garage bays (`BAY 01`–`BAY 08`), pit wall, `APEX TIMING` race control tower, instanced paddock canopy tents, and visual pit-exit strip outside the barrier.
  - Overhead start/finish truss gantry with `APEX GRAND PRIX • START / FINISH` banner and 5 functional red start lights synced to `raceSession.state` with cached state comparison (zero per-frame allocations).
  - Trackside props using `InstancedMesh`: red/white alternating tire barrier stacks, semi-transparent catch-fencing panels + posts, fictional sponsor ad boards grouped by texture (6 draw calls max), overhead sponsor bridge arches, `150`/`100`/`50` braking boards, marshal posts with flag accents, and taller trackside floodlights.
  - Full `dispose()` teardown for all added geometries, materials, and `CanvasTexture`s.
  - Instant `applyQuality(tier)` scaling via `.count` and `.visible` with zero geometry rebuilds.
- **`src/tracks/circuitView.js`**:
  - Mounts `createTrackAtmosphere`, forwards `applyQuality(tier, textureSet)`, exposes `updateStartLights(raceState)`, and calls `atmosphere.dispose()` on teardown.
  - Removed the previous 4-box placeholder grandstands, simple start arch, and short light poles to eliminate duplication/z-fighting.
- **`src/main.js`**:
  - Calls `circuitView.updateStartLights(inMenu ? null : raceSession.state)` once per frame inside the render loop (zero per-frame allocations).
- **`test/atmosphere.test.mjs`**:
  - Verifies fictional branding only, strict placement clearance against every track centerline point, 1..5 countdown -> GO off light mapping, zero-allocation scratch reuse, and `low` vs `medium`/`high`/`ultra` quality tier scaling.

## Verification Evidence (Strictly Separated)

### 1. Automated Unit Tests (`npm test`)
- **Status:** PASS (`60/60`, 0 failed)
- Includes 4 new tests in `test/atmosphere.test.mjs` covering fictional branding, clearance outside Box barriers for all props/pit complex/gantry/bridges, countdown light state mapping, and quality tier scaling.
- Also verified existing physics, circuit, lap tracker, AI, race session, game mode, gamepad, input, settings, runtime status, and quality tier tests remain green.

### 2. Production Build (`npm run build`)
- **Status:** PASS (`dist/` built cleanly in `162ms`, 47 modules transformed)

### 3. Simulated / Headless Browser Tests (`.venv\Scripts\python.exe -u test/browser.py`)
- **Status:** `83/84` PASS, `1` FAIL (run prior to final instancing pass on canopy tents/braking boards/marshal posts)
- Passed all desktop, keyboard, steering/braking, blur, reset, HUD, pause/resume, restart, countdown gating, mode switching, hybrid touch/keyboard, portrait, landscape, small viewport, and scroll-isolation checks.
- Single failure: `FAIL no console errors or warnings [['WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost']]` in headless software-rendered Chromium (SwiftShader) across multiple consecutive WebGL contexts in the test suite.
- Follow-up optimization applied in `src/tracks/trackAtmosphere.js`: converted paddock canopy tents, braking distance boards/posts, and marshal booths/poles/flags to `InstancedMesh` to further reduce draw calls.

### 4. Real-Device Manual Tests (NOT Run)
No physical Android device FPS or real-GPU visual inspection was performed in this session. Recommended manual checks:
- [ ] Desktop Chrome/Edge: verify multi-tier grandstands, instanced spectators, pit building bays `01`–`08`, `APEX TIMING` tower, and overhead bridges render cleanly without z-fighting.
- [ ] Race start: confirm gantry red lights illuminate `1..5` during countdown and turn off on `GO` (green bar flashes).
- [ ] Drive full lap (Time Trial & Grand Prix): confirm zero collision snagging from any trackside prop, and clear visibility of `150`/`100`/`50` braking boards and tire stacks.
- [ ] Toggle Quality (`Low` -> `Medium` -> `High`): confirm `Low` hides catch fencing, braking boards, marshal flags, and canopy tents while keeping core grandstands, pit facade, and start gantry visible.
- [ ] Mid-range Android device: measure real-device frame rate and WebGL stability on `Low` and `Medium`.

## Known Limitations
- All geometry and signage are procedural (intentionally zero external 3D models or copyrighted liveries).
- Headless browser run reported one SwiftShader `CONTEXT_LOST_WEBGL` console warning under multi-context software rendering; needs real-GPU / Android verification.
- `apex-racing.zip` updated to include the latest source, tests, and docs (excluding `node_modules`, `.venv`, `.git`).
