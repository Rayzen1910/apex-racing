# APEX RACING — Phase 6 Report: Performance / Platform QA

**Date:** 2026-12-30  **Stage:** 6 of 7  **Status:** done (budget documented; real-device/GPU measurement deferred — environment gap)  
**Checkout:** `main` @ `4904bd6` (post-Stage 5).  
**Scope:** define measurable perf budget, confirm existing safeguards, record unmeasured items honestly. No blind quality reduction; no core gameplay feature disabled without documented tradeoff.

## Non-goals (explicit)
- No claim of real-device FPS without measurement (PRD §8 / README §53).
- No instrumentation that cannot be verified (no unmeasured draw-call/FPS telemetry).
- No blind image-quality reduction or disabling core gameplay.

## Measured (this env: Node + Vite, headless — NOT real GPU/device)

| Metric | Value | Source |
|---|---|---|
| Unit tests | 118/118 pass, 0 fail, ~16.4 s | `npm test` |
| Build time | ~1.13 s | `npm run build` |
| JS bundle (minified) | ≈ 1.16 MB: vendor-three 727 kB + index 321 kB + physics 92 kB + touch 21 kB | `npm run build` |
| vendor-three chunk | 727.34 kB (>500 kB Vite warning — pre-existing, documented cold-start risk) | `npm run build` |

## Quality-tier performance budget (already defined, source of truth)

| Tier | pixelRatio | shadows | shadowMap | composer | particles max | bloom | default for |
|---|---|---|---|---|---|---|---|
| low | 1.0 | off | 0 | direct renderer (no composer) | 0 | off | touch/mobile |
| medium | 1.5 | off | 0 | EffectComposer + SMAA + vignette | 96 | off | desktop |
| high | 2.0 | PCF | 1024² | EffectComposer + SMAA + vignette | 160 | off | — |
| ultra | 2.0 | PCF | 2048² | + bloom/color/haze/god-rays/motion-blur/CSM | 240 | on | — |

Source: `src/effects/qualityTiers.js`. Low deliberately minimal for mid-range Android (30 FPS starting floor per PRD §8).

## Existing safeguards verified by source inspection

| Safeguard | Location |
|---|---|
| Fixed 120 Hz physics timestep independent of render FPS | `src/physics/createWorld.js`, `createStepper.js` |
| Render interpolation (alpha = acc/step) | `createStepper.js`, `Loop.js` |
| Spiral-of-death guard (accumulator dump at max 12 steps = 100 ms) | `createStepper.js` |
| dt clamped to 0.1 after long tab background | `Loop.js:4` |
| WebGL context lost / restored handling | renderer (main.js lifecycle) |
| Resize handling | renderer (main.js) |
| Input release on blur/pagehide/visibilitychange/orientationchange/pointercancel/gamepaddisconnected/webglcontextlost | `src/controls/createInput.js`, settings, `release()` |
| Audio unlocked on first gesture; silenced on pause/blur/context loss | `src/audio/engineAudio.js`, README §38 |
| Repeated start/pause/restart/return-to-menu state reset | `resetCarToStart`, `resetAiGrid`, `resetDamageState` (main.js) |
| Shared geometry/material across AI cars (draw-call/memory) | `FormulaCarView.js` sharedCache |
| InstancedMesh for barriers/foliage/grandstands | `circuitView.js`, `trackAtmosphere.js` |
| LED CanvasTexture redrawn only on `key` change | `trackAtmosphereData.js:formatLedScreenState` |
| Zero per-frame allocation in AI output + pure helpers | `aiDriver.js`, `FormulaCarView.js` helpers |

## Unmeasured (DEFERRED to real device — NOT code failure)

| Item | Reason |
|---|---|
| Real GPU frame time (60 FPS desktop, 30 FPS Android floor) | No Chromium/GPU/physical Android in this env; `test:browser` cannot run |
| Draw-call count on full circuit | No GPU runtime |
| GPU memory / texture memory | No GPU runtime |
| Draw calls per AI car | No GPU runtime |
| Physical gamepad mappings | No physical gamepad |
| Mobile Web Audio playback | No physical device |

These are recorded as environment gaps per project evidence rules (automated unit tests ≠ simulated browser ≠ real-device tests). Not claimed as passed.

## Optimization order (documented, to be applied when metrics available)
1. identify measured bottleneck → 2. reduce unnecessary draw calls/materials → 3. InstancedMesh + shared assets → 4. LOD/culling → 5. shadow budgets → 6. procedural texture resolution → 7. particle caps → 8. quality-tier effects → 9. code splitting only where beneficial.

## Tradeoffs documented
- Low tier: no composer, no shadows, no particles, pixelRatio 1.0 — intentional Android perf floor; track remains playable, less dressing.
- Medium (desktop default): composer + SMAA, pixelRatio 1.5, no shadows; now includes skyline (Stage 1) for coherent horizon at negligible cost (16 distant low-poly buildings).
- Ultra: bloom/color/haze/god-rays/motion-blur/CSM — opt-in high tier only; never used to hide weak geometry (rule 4).

## Devil's advocate counterargument
Adding runtime draw-call/FPS instrumentation would violate "no unmeasured instrumentation" and add per-frame allocation (rule 11) with no GPU to validate it against. Better to ship the defined quality tiers + lifecycle safeguards and measure on real devices in Stage 6 follow-up. No core gameplay feature was disabled.

## Verification
- `npm test`: **118/118 pass**, 0 fail.
- `npm run build`: **PASS**, ~1.13 s.
- `npm run test:browser`: cannot run (Chromium absent, no network).

## Rollback point / commit
Commit `docs/PHASE_6_REPORT.md` only (no source change).

## Next
Proceed immediately to Stage 7 (Documentation & Delivery — update README/PRD/ROADMAP/ARCHITECTURE to actual status, finalize audit doc status, write remaining phase reports). One phase at a time.
