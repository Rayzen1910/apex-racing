# APEX RACING — Devil's Advocate Stage 0 Audit

**Date:** 2026-12-30  
**Checkout:** `main` @ `e1e47b1` (HEAD == origin/local).  
**Working tree:** `src/tracks/circuitView.js` modified (unstaged — contoured grass terrain + removed green checkpoint dev planes; matches Stage 1 intent, left uncommitted until Stage 1 checkpoint). Untracked: empty `Microsoft/`, `docs/APEX_RACING_PHASE1.md`, prior `docs/DEVILS_ADVOCATE_AUDIT.md` (overwritten by this file).  
**Scope:** read-only audit. No source edited in Stage 0. Baseline measured from current checkout.  
**Environment limit:** `test:browser` CANNOT run (Chromium not installed, no network to install). All GPU/visual/behavior claims below are source inspection + Node unit tests, not played builds. Nothing claims AAA/F1-simulator parity.

---

## Executive verdict

The codebase is **real, coherent, and past prototype**: 120 Hz cannon-es RaycastVehicle Formula car, unified keyboard/touch/gamepad/AI input sharing one input shape, 11-slot fictional grid, AI racecraft (racing line, backward braking pass, avoidance, blocking, stuck recovery), ERS, tyres, damage, flags/VSC/safety-car/red flag, championship, Time Trial + Grand Prix, 4 quality tiers, postprocessing composer, procedural sky/terrain/cars, broadcast intro, start lights, LED timing screens, grandstands/pit building/timing tower/bridges/tecpro/catch fencing/skyline (tier-gated). **117/117 Node unit tests pass; Vite production build passes.**

It is **not yet** a polished, believable 3D Formula racing game. Real gaps: terrain is flat XZ-only; default desktop tier (Medium) has no skyline/horizon; AI pace shuffle is unseeded (`Math.random`); difficulty is expressed partly as a raw top-speed cap; browser/GPU/perf claims are unverifiable in this environment. All fixable with measured, small changes. No rebuild, no engine swap, no licensed assets.

---

## 1. Repository integrity

| Check | Result |
|---|---|
| `git status --short --branch` | `## main...origin/main`; `src/tracks/circuitView.js` modified (unstaged); untracked `Microsoft/` (empty), `docs/APEX_RACING_PHASE1.md`, `docs/DEVILS_ADVOCATE_AUDIT.md` |
| `git log -8 --oneline --decorate` | 8 commits, latest `fix(ai): prevent lap-1 pack pileups and mass AI DNFs` |
| `git diff --stat` | `src/tracks/circuitView.js | 55 ++++...` (terrain contour + checkpoint removal) |
| Lockfile | `package-lock.json` present, matches `package.json` |
| `npm test` | 117/117 pass, 0 fail, ~12.9 s |
| `npm run build` | PASS, ~404 ms; vendor-three 727 kB + index 321 kB + physics 92 kB + touch 21 kB ≈ 1.16 MB |
| `npm run test:browser` | CANNOT RUN — Chromium absent, no network (environment failure, not code failure) |

**Stale / contradictory docs (confirmed against code):**
- `PRD.md` §5: describes foundation as Phase 2.6, AI/circuit/laps/GP "not yet present." Code already has AI, full circuit, checkpoints/laps, Grand Prix. PRD out of date.
- `ROADMAP.md`: Phase 2.7 gamepad unchecked, but `src/controls/createGamepad.js`, settings, and gamepad unit tests exist. Roadmap out of date.
- `docs/AUDIT.md` §4: reports ~754 kB / 227 kB gzip build. Actual: vendor-three alone 727 kB + app 321 kB. Stale.
- `README.md` §33-35: GP = 3 AI, Career disabled. Code `validateAiCount` allows [1,3,5,9,11], default 3; Career `status:'ROADMAP'`. Roughly consistent.

---

## 2. Source & test inventory

**Source (56 `.js`):** `src/main.js` (1,524 lines, monolithic assembly), `src/core/{Loop,runtimeStatus}.js`, `src/controls/{createInput,createKeyboardSource,createTouchSource,createGamepad,settings,touchMode,createJoystick}.js`, `src/physics/{createWorld,createStepper}.js`, `src/vehicles/{FormulaCar,FormulaCarView,config,carCatalog,carBodyBuilders,SafetyCarView}.js`, `src/tracks/{circuitData,circuitView,circuitPhysics,trackAtmosphere,trackAtmosphereData,testPad,testPadView}.js`, `src/ai/{aiDriver,gridConfig,standings}.js`, `src/race/{raceSession,raceFlags,raceControl,lapTracker,tyreModel,ersSystem,championship,gameModes,telemetry,trackLimits,aeroEffects}.js`, `src/rendering/{createRenderer,ChaseCamera,proceduralTextures,skyEnvironment}.js`, `src/effects/{createComposer,qualityTiers,trackParticles,skidmarks,crashFx}.js`, `src/ui/{Hud,MainMenu,RaceOverlays,TimingTower,RivalMarkers,Minimap,SettingsPanel,TouchControls}.js`, `src/audio/engineAudio.js`, `src/camera/broadcastIntro.js`.

**Tests (19 `*.test.mjs` + `test/browser.py`):** ai, atmosphere, broadcast, circuit, crashFx, f1Pack1, f1Pack2, gameModes, gamepad, garage, input, phase7, phase8, phase9, phase9_2, physics, raceControl, raceSession, touchMode.

**Dead code / dubious spots:**
- `carBodyBuilders.js` builds GT_SPORT / PROTOTYPE / MUSCLE_COUPE / HYPER_EV bodies (5 catalog classes) but the driven car is always `FORMULA` via `FormulaCarView`. Non-formula builders are bundle weight with no track driving use (VEH-P3).
- `main.js` holds inline scratch objects; standings + AI loop inside the physics stepper callback — tight coupling, not dead code.
- `handbrake` typed `false` (boolean) in GATED_INPUT/CRASH_CUT_INPUT but `0` (number) in AI path — mixed types in the same input shape.

---

## 3. Runtime architecture map (actual, traced)

```
[1] bootstrap
    main.js boot(): loadControlSettings -> createRenderer -> scene (skyDome, sunGlare, lights)
        -> createWorld (cannon-es, SAPBroadphase, 1/120 step, allowSleep)
        -> createCircuitData + createCircuitPhysics (flat Box ground slab + Box barrier segments)
        -> createCircuitView (grass/gravel/asphalt/kerb ribbons, InstancedMesh barriers, foliage,
           grandstands/crowd via trackAtmosphere; contour + checkpoint removal in working tree)
        -> createFormulaCar (player) + ensureAiPool (N x FormulaCar + AiDriver + LapTracker)
        -> createRaceSession, lapTracker, raceFlags, raceControl, tyreModel, ersSystem, damage, aero
        -> createComposer (RenderPass + SMAA/vignette; ultra adds bloom/color/haze/god-rays/motion-blur)
        -> createInput([keyboard, touch, gamepad]) -> unified {steer,throttle,brake,handbrake,reset,source}
        -> createChaseCamera, Hud, TimingTower, RivalMarkers, Minimap, SettingsPanel, engineAudio

[2] input -> physics
    controls.read() each frame -> activeInput -> car.update(input, dt) (RaycastVehicle forces)
    AI: aiDriver.update(pose, rivals, dt) -> same unified input -> ai.car.update(...)  (no teleport except explicit stuck recovery)

[3] fixed step
    createStepper(1/120, fn, maxSteps=12): accumulator; n===maxSteps dumps acc (spiral-of-death guard)
    per substep: player update -> AI update -> world.step(dt) -> raceSession.step -> stepRaceFlags -> stepRaceControl -> standings
    render interpolation alpha = acc/step applied to prev/pos and prevQ/quat

[4] render
    Loop.js animation loop -> update(dt) -> composer.render(dt) (or renderer.render for Low)
    HUD/overlays/minimap/timing-tower/rival-markers updated each frame; chase camera follows interpolated chassis

[5] lifecycle
    dispose() on beforeunload: disposes renderer listeners, audio, composer, particles, skidmarks, crashFx,
    textures, env maps, skyDome, circuitView, safetyCar, car views, AI views; removes resize/keydown listeners
    webglcontextlost/webglcontextrestored handled; release() clears all inputs on blur/pagehide/visibilitychange/orientationchange
```

---

## 4. Baseline verification results

### 4.1 Unit tests — `npm test` (`node --test test/*.test.mjs`)
```
# tests 117   # pass 117   # fail 0   # cancelled 0   # skipped 0   # duration_ms 12933
```
Covered: AI full-lap completion (Hard, World Championship) without resets/barrier hits; 12-car World Championship pack clean through T1 / first 20 s; physics determinism at 30/60/144 fps (identical within 1 cm); braking 195→0 km/h ~65.8 m in 2.59 s; 0–100 km/h ~2.79 s; 0–200 km/h ~6.18 s; AI grid slots non-overlapping for all 11 AI; circuit barrier segments nonzero, physics cleanup OK; raceSession rejects skipped checkpoints / invalidates off-track laps.

### 4.2 Production build — `npm run build`
```
PASS, built in 404 ms
dist/index.html 63.17 kB (gzip 10.91 kB)
vendor-touch 20.64 kB (gzip 6.06 kB)
vendor-physics 92.20 kB (gzip 26.24 kB)
index app chunk 320.91 kB (gzip 104.98 kB)
vendor-three (three + postprocessing) 727.34 kB (gzip 215.70 kB)  <-- >500 kB Vite chunk warning (pre-existing)
```

### 4.3 Browser tests — CANNOT RUN (environment)
Playwright 1.66.1 available but Chromium not installed; `npx playwright install chromium` produced no download (no network). Per project evidence rules: simulated/headless browser tests are a separate evidence category from real-device tests; this absence is an environment gap, not a code regression. Real-device Android / physical GPU / physical gamepad: not verified (admitted in docs).

---

## 5. Findings

Severity: **P0** blocks release/credibility, **P1** significant quality gap, **P2** polish/risk, **P3** minor.

### 5.1 Visual / environment

| ID | Sev | Finding | Evidence | Impact | Repro |
|---|---|---|---|---|---|
| V-P0 | P0 | No playable browser build verifiable here; all visual/GPU claims source-derived. | `test/browser.py` needs Chromium; absent, no network | Release readiness unverified | Try `npm run test:browser` |
| V-P1 | P1 | Terrain flat: circuit control points XZ-only, no elevation/y anywhere. | `circuitData.js:16-34` (RAW_CONTROL_POINTS), `:36` (x,z only) | Empty/flat background; matches "terrain datar" | Source inspection |
| V-P1 | P1 | Default desktop tier Medium has NO skyline/horizon (skyline only high/ultra). | `trackAtmosphereData.js:48-73` (medium.skyline=false), `:126-151` (high/ultra skyline=true) | Empty horizon at default tier | Source inspection |
| V-P1 | P1 | Sky is gradient dome only; no skyline/landmarks/atmospheric perspective; horizon is empty green plane. | `skyEnvironment.js:61` (radius 820 dome), `:20-26` palette | No circuit identity | Source inspection |
| V-P2 | P2 | Barriers single repeating InstancedMesh of white/red boxes at low tier; catch fencing/tecpro/tire stacks tier-gated. | `circuitView.js:326-345` (barrierMesh); `trackAtmosphereData.js:48-73` | Trackside looks like repeating boxes at low | Source inspection |
| V-P2 | P2 | Crowd = alpha-cutout billboard strip; convincing at distance, repeating strip up close. | `trackAtmosphere.js:376-634` (createCrowdStripTexture), `:1052-1123` | Mid-stance OK; close-up repetition risk | Source inspection |
| V-P3 | P3 | Checkpoint ground planes were bright green dev aids — REMOVED in working tree `circuitView.js` (no data impact). | `circuitView.js` diff (deleted InstancedMesh 0x16c784) | Presentation improved | Working tree diff |
| V-P3 | P3 | Pit garage bays exist only as data (`TEAM_GARAGE_BAYS`), no visible garage facade from track at low/medium. | `trackAtmosphereData.js:31-42` | Pit area lacks identity | Source inspection |

### 5.2 Vehicle visuals

| ID | Sev | Finding | Evidence | Impact | Repro |
|---|---|---|---|---|---|
| VEH-P1 | P3 (resolved) | Geometry/material duplication feared — **refuted**: `sharedCache` ref-counted shared geometries + textures across all cars (`acquireSharedAssets`/`releaseSharedAssets`). | `FormulaCarView.js:818-848`, `:1021`, `:1802` | None; geometry shared, draw-call efficient | Source inspection |
| VEH-P2 | P2 | "Fireball cars" = damage fire/exploded VFX (emissive up to 4.4 blinking + scorch), NOT normal brake lights. Normal brake glow gated by `activePreset.brakeGlow` + `computeBrakeLightState` (max 2.4+1.8=4.2 only under heavy brake+speed). | `FormulaCarView.js:59-68` (computeBrakeLightState), `:113-151` (computeRearLedState critical 4.4), `:1696-1764` (sync), `:205-216` (triggerBodyExplode) | Symptom explained; damage VFX dominates glow | Source inspection |
| VEH-P3 | P3 | Wheels animated from physics (`updateWheelTransform` + quaternion copy) + contact shadow blob; contact patch present. | `FormulaCarView.js:1766-1776`, `:1443-1456` | None | Source inspection |
| VEH-P3 | P3 | `dispose()` cleans materials, textures, shared assets. | `FormulaCarView.js:1789-1803` | None | Source inspection |
| VEH-P4 | P3 | 5 body classes in catalog/builders not driven on track — bundle weight, no gameplay use. | `carCatalog.js:71-237`, `carBodyBuilders.js` | Bundle size | Source inspection |

### 5.3 AI / physics

| ID | Sev | Finding | Evidence | Impact | Repro |
|---|---|---|---|---|---|
| AI-P1 | P1 | AI pace shuffle **unseeded**: `shuffleAiPacePool(count, rng = Math.random)`; `main.js:716` calls with no rng. Race outcomes/rival order not repeatable; conflicts with "seeded tests are stable." | `aiDriver.js:145-162`, `main.js:716-738` | Flaky AI tests; non-deterministic races | Source inspection |
| AI-P2 | P2 | Nearest-point track indexing with ±14-sample window + full-scan fallback (>900 m²) can jump across close hairpin/opposite sections; arc-length `s` in lapTracker is a separate system — possible index/progress mismatch near tight loops. | `aiDriver.js:229-275`, `circuitData.js` hairpin `[215,-175]*2` | AI could cut/mis-target near hairpin | Source inspection |
| AI-P3 | P2 | Difficulty expressed partly as raw speed cap: `maxSpeed` 64→98, `paceScale` 0.90→1.12 (World Championship). Risk of "magical top speed" vs rule (difficulty should alter quality/risk, not just speed). | `aiDriver.js:12-103` | Balance/credibility risk | Source inspection |
| AI-P4 | P3 | Stuck recovery emits `out.reset = true` (explicit recovery pulse) after `stuckTimeout` 2.6 s — allowed (explicit recovery, not normal teleport) but gated behind stall detection. | `aiDriver.js:310-324` | Acceptable; document | Source inspection |
| PHY-P1 | P2 | Physics = cannon-es RaycastVehicle (4 ray wheels) + 2 axle Box contacts + 1 Box chassis. Downforce/drag/load transfer custom force applications — believable arcade-sim, **not** measured against real telemetry (correct per rules). | `FormulaCar.js`, `config.js:1-15` ("Arcade-leaning simulation values, not real F1 data") | Do not claim realistic physics | Code inspection |
| PHY-P2 | P2 | `createStepper` dumps accumulator at `n===maxSteps` (12 substeps = 100 ms). After long background tab, up to ~100 ms simulated time lost in one frame — visible jump. | `createStepper.js`, `Loop.js:4` (dt clamped to 0.1 mitigates) | Rare frame jump after tab switch | Source inspection |

### 5.4 Race / session

| ID | Sev | Finding | Evidence | Impact |
|---|---|---|---|---|
| RC-P1 | P3 | Career `status:'ROADMAP'`, menu disabled — consistent, not a bug; docs drift only. | `gameModes.js:78-84` | Documentation |
| RC-P2 | P3 | Start lights (5-light gantry), LED timing screens, broadcast intro exist; presentation functional but not "pro broadcast" feel. | `trackAtmosphereData.js:327-358` (computeStartLightsState), `:378-420` (formatLedScreenState), `src/camera/broadcastIntro.js` | Presentation gap vs target |

### 5.5 Performance / asset budget

| Metric | Measured | Source |
|---|---|---|
| Unit tests | 117/117 pass, ~12.9 s | `npm test` |
| Build time | ~404 ms | `npm run build` |
| JS bundle (minified) | ≈ 1.16 MB (vendor-three 727 kB largest) | `npm run build` |
| Draw calls / frame time / GPU memory | **UNMEASURED** (no Chromium/GPU in env) | — |
| Shadow map | High 1024², Ultra 2048²; Medium/Low shadows off | `qualityTiers.js` |
| Pixel ratio cap | Low 1.0 / Med 1.5 / High 2.0 / Ultra 2.0 | `qualityTiers.js` |
| Particles max | Low 0 / Med 96 / High 160 / Ultra 240 | `qualityTiers.js` |
| Fixed physics | 120 Hz, render interpolation, accumulator max 12 steps | `createWorld.js`, `createStepper.js` |

---

## 6. Visual gap checklist (user-reported symptoms)

| Symptom | Status | Evidence |
|---|---|---|
| Background empty / flat | Confirmed | Flat grass plane + flat asphalt ribbon; no elevation in `circuitData.js` |
| Skyline of simple buildings | Not present at Medium default | Gradient dome only; skyline gated to high/ultra |
| Terrain flat | Confirmed | XZ-only control points; no y/elevation |
| Trackside dressing unconvincing | Confirmed at Low | `ATMOSPHERE_DENSITY.low` disables crowds/fences/boards; barriers repeating boxes |
| Cars glow like fireballs | Explained (not a bug) | Damage fire/exploded VFX emissive up to 4.4; normal brake glow controlled |
| Race presentation not pro | Partially | Start lights + LED screens + broadcast intro exist; green checkpoint planes removed (working tree) |

Missing layered depth (Stage 1 spec): no foreground marshalling/fences/drainage at Low; midground pit garage facades weak; background skyline/horizon absent at Medium; no intentional horizon treatment.

---

## 7. Doc contradictions summary

| Document | Claim | Reality in code | Action |
|---|---|---|---|
| `PRD.md` §5 | Foundation Phase 2.6; AI/circuit/laps/GP not present | AI + circuit + laps + GP all present | Update PRD to actual status |
| `ROADMAP.md` | Phase 2.7 gamepad unchecked | `createGamepad.js` + settings + tests exist | Update roadmap checkboxes |
| `docs/AUDIT.md` §4 | Build ~754 kB / 227 kB gzip | vendor-three alone 727 kB + app 321 kB | Update build numbers |
| `README.md` §33-35 | GP = 3 AI; Career disabled placeholder | `validateAiCount` allows [1,3,5,9,11], default 3; Career `status:'ROADMAP'` | Roughly consistent; keep |

---

## 8. Recommended phase plan (Stages 1–7)

1. **Stage 1 — Visual world:** adopt one fictional circuit identity (coastal GP). Keep existing rich atmosphere; enable skyline at Medium tier (cheap: 16 distant silhouette buildings) to fix empty horizon at default tier. Confirm contoured terrain + checkpoint removal (in working tree). No bloom/glow to hide weak geometry.
2. **Stage 2 — Formula car visual:** verify shared geometry (done), PBR/livery (done), controlled emissive (done), wheel animation (done). Add unit tests for pure view helpers if gaps. No physics change.
3. **Stage 3 — AI racecraft:** seed AI RNG (export `createSeededRng`, pass seeded rng from `main.js:716`); re-express difficulty more as quality/risk than raw top speed; repeat 1/3/5/9/11 AI logic review.
4. **Stage 4 — Handling/race validation:** reproducible scenario tests (accel/brake/corner/slalom/off-track/restart) — mostly covered; add gaps. No teleport in normal racing.
5. **Stage 5 — Presentation/audio:** start lights, LED screens, broadcast intro, engine audio exist; verify tiers; no copyrighted broadcast graphics/music.
6. **Stage 6 — Perf/Platform QA:** measurable profiles per tier × AI count × resolution — **deferred to real device** (no Chromium/GPU here); document budget, context-loss/resize/reset handling exists.
7. **Stage 7 — Documentation:** README/PRD/ROADMAP/ARCHITECTURE aligned to actual code; phase reports per stage.

---

## 9. What NOT to build yet (Devil's Advocate)

- Dynamic weather: no perf budget measured; wet reflections/grip require tyre-physics coupling verification first.
- Bloom/glow/haze to cover weak geometry: prohibited (rule 4); fix materials/geometry instead.
- Second physics engine or separate AI vehicle controller: prohibited (rules 1, 6).
- Real F1 assets/logos/names: prohibited (all content fictional).
- Multi-circuit / Career / online multiplayer: out of scope until single circuit stable.
- Rewrite of `src/main.js`: prohibited unless audit proves need (rule 3).
- Claiming realistic F1 physics / AAA-F1 equivalence: unsupported by any measurement (rule 5).

---

## 10. Confidence level per finding

| Finding | Confidence | Basis |
|---|---|---|
| 117/117 tests pass; build passes | High | Directly executed |
| test:browser cannot run (environment) | High | Directly attempted; Chromium absent, no network |
| Flat terrain / flat sky / no Medium skyline | High | Source inspection of `circuitData.js`, `skyEnvironment.js`, `trackAtmosphereData.js` |
| Unseeded AI RNG | High | `aiDriver.js:145` default `Math.random`; `main.js:716` no rng arg |
| Geometry shared (VEH-P1 refuted) | High | `FormulaCarView.js:818-848` sharedCache |
| "Fireball" = damage VFX, not brake lights | High | `FormulaCarView.js:59-68`, `:113-151`, `:205-216` |
| Difficulty as raw speed cap (AI-P3) | High | `aiDriver.js:12-103` presets |
| Draw-call / frame-time / GPU numbers | Low | Not measured; no Chromium/GPU in env |
| AI nearest-index hairpin jump | Medium | Code logic; unit test passes but doesn't cover crossover |

---

## Stage 0 end

Audit complete. No source was edited in Stage 0. The working tree already contains a Stage-1-aligned change to `src/tracks/circuitView.js` (contoured terrain + checkpoint plane removal), left uncommitted. Proceeding immediately to Stage 1.
