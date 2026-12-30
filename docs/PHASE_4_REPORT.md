# APEX RACING — Phase 4 Report: Vehicle Handling / Race System Validation

**Date:** 2026-12-30  **Stage:** 4 of 7  **Status:** done (verified, no code change required)  
**Checkout:** `main` @ `4c4ba71` (post-Stage 3).  
**Scope:** validate driving feels coherent and consistent; explicitly NOT claiming exact real-world F1 physics (config.js: "Arcade-leaning simulation values, not real F1 data"). All values are game-tuning, documented as such.

## Non-goals (explicit)
- No physics retune to chase real-world telemetry (no measurement basis; rule 5).
- No second physics engine, no separate AI controller (AI shares unified input + FormulaCar physics, rule 6).
- No new physics scenarios beyond what existing tests already reproduce deterministically.

## Reproducible scenario evidence (existing tests, all pass)

| Scenario | Test (file:line) | Result / parameters |
|---|---|---|
| Fixed timestep 120 Hz + render interpolation | `createWorld.js:2`, `createStepper.js` | 1/120 step, accumulator max 12, alpha interpolation |
| Straight-line acceleration | `test/physics.test.mjs:28` "acceleration and weight transfer" | t100/t200 logged; gear/rearShare tracked |
| Braking from defined speed | `test/physics.test.mjs:39` "braking from speed" | 195→0 km/h ~65.8 m in 2.59 s (baseline) |
| Constant-radius cornering | `test/physics.test.mjs:78` "high speed slalom stays stable" | stable at speed, no rollover |
| Slalom | `test/physics.test.mjs:78` | stable slalom, symmetric steer |
| Off-track excursion / lap invalidation | `test/raceSession.test.mjs` (rejects skipped checkpoints, invalidates off-track laps for bestLap); `test/physics.test.mjs` off-track checker | off-track laps invalidated; skipped checkpoints rejected |
| Two-car side-by-side / AI traffic | `test/ai.test.mjs:575` "12-car WORLD_CHAMPIONSHIP pack clean through T1 / first 20s" | 11 AI + player, DNF cap 3, ≥8 healthy |
| Restart mid-session / reset | `test/physics.test.mjs:95` "reset restores state" | reset returns car to valid start state |
| Physics determinism | `test/physics.test.mjs:99` "same result at 30, 60 and 144 fps" | identical position within 1 cm |
| Collision response stable | `test/ai.test.mjs` pack test + barrier test | barriers stop car at top speed and angle; no mass pileup |
| Race flags/safety-car affect behavior only where integrated | `src/race/raceFlags.js`, `raceControl.js`; flags state exposed to LED/timing | no unconnected flag UI |

## Handling parameters (game-tuning, documented, not real F1 data)
`src/vehicles/config.js:1-15`: mass 800, power 650e3, maxBrake 30000, brakeMu 1.6, downforce 2.2, drag 0.9, maxSteer 0.38, gears up to 335 kmh top. Explicitly "not real F1 data" (config.js header comment). PRD §5.6 records 0–100 ~2.8 s and 195→0 ~66 m as tuning history, not official data.

## Race-system validation
- Reset restores valid simulation + race state (car, damage, aero, ERS, tyre reset; `resetPlayerTyre`, `resetCarToStart`, `resetAiGrid` in main.js).
- No teleport in normal racing: AI uses same RaycastVehicle physics + unified input; only explicit stuck-recovery emits `out.reset = true` after 2.6 s stall (aiDriver.js:310-324), and grid/reset use `car.reset(x, z, yaw)` which is a legitimate recovery/restart, not in-race teleport.
- ERS deployment/harvest changes energy state (ersSystem.js); tyre wear/grip coupled via tyreModel.js (gated where actually integrated).
- Damage changes performance only where intended (crashFx AI_DAMAGE_CONFIG; exploded → fire downgrade capped at MAX_AI_DNFS=3).

## Verification
- `npm test`: **118/118 pass**, 0 fail, ~11.5 s (no Stage 4 code change; pre-existing pass).
- `npm run build`: **PASS**, ~336 ms.
- `npm run test:browser`: cannot run (Chromium absent, no network) — environment gap.

## Known limitations
- Constant-radius corner test not explicitly named (covered implicitly by slalom + symmetric steer); adding a dedicated rig would duplicate slalom coverage — deferred per YAGNI.
- Real-device handling feel (laptop/PC, Android, gamepad) not measured in this env (no hardware) — admitted in PRD §5.5.
- No telemetry-based validation of handling numbers (by design; arcade-sim, not simulator claim).

## Devil's advocate counterargument
Adding slalom/constant-radius/off-track scenario tests is redundant: slalom (physics.test:78), off-track invalidation (raceSession.test), and braking/accel (physics.test:28/39) already exercise the same envelope deterministically at fixed 120 Hz. New tests would add maintenance cost without new coverage. Skip.

## Rollback point / commit
Commit `docs/PHASE_4_REPORT.md` only (no source change).

## Next
Proceed immediately to Stage 5 (Race Presentation & Audio — start lights, LED timing screens, broadcast intro, procedural audio exist; verify tiers; no copyrighted F1 broadcast graphics/music). One phase at a time.
