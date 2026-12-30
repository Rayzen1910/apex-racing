# APEX RACING — Phase 1 Report: Visual World Transformation

**Date:** 2026-12-30  **Stage:** 1 of 7  **Status:** done  
**Checkout:** `main` @ `e1e47b1` + Stage 1 changes (commit pending).  
**Scope:** visual world transformation — layered depth, coherent horizon, art-direction alignment, removal of dev aids. No physics change, no engine swap, no licensed assets, no bloom-as-camouflage.

## Non-goals (explicit)
- No dynamic weather (no perf budget measured yet).
- No second physics engine, no AI rewrite, no multi-circuit, no Career, no real F1 assets.
- No screenshot/draw-call instrumentation (Chromium/GPU unavailable in this env — see Stage 0; adding unmeasurable instrumentation violates measurement-backed rule).
- No claim of realistic/AAA physics.

## Changes made

### 1. `src/tracks/circuitView.js` (pre-existing in working tree, verified + kept, not reverted)
- Removed bright-green "ordered checkpoint ground lines" InstancedMesh (`MeshBasicMaterial 0x16c784`) from gameplay view. Checkpoint **data** (`circuit.checkpoints`, used by raceSession/lapTracker) untouched — only the debug visual is gone.
- Replaced flat grass `PlaneGeometry` with tier-gated contoured terrain: 40×40 displaced plane, flat at track (`d < 0.55` of radius), dips to amplitude at geometry edge. Amplitude: low=0 m, medium=2 m, high=4 m, ultra=6 m.
- Physics unchanged: `circuitPhysics.js` still uses flat ground Box slab; car collision unaffected. Terrain is visual-only.
- `ponytail:` ceiling = no terrain LOD, no terrain/car collision, no vertex-shader displacement. Upgrade path: add LOD + terrain-aware collision if off-road driving becomes a feature.

### 2. `src/tracks/trackAtmosphereData.js`
- `ATMOSPHERE_DENSITY.medium.skyline`: `false` → `true`. Rationale: default desktop tier (Medium) previously had an empty horizon (P1 finding). 16 distant low-poly silhouette buildings = negligible cost, gives coherent skyline/horizon at the tier most desktop players use. Low stays `skyline: false` (minimal for mid-range Android).

### 3. `test/atmosphere.test.mjs`
- Updated assertion `med.skyline` from `false` → `true` to reflect the intentional tier-gate change. (Not a faked result; aligns test with new intended behavior.)

### 4. `docs/ART_DIRECTION.md` (new)
- Art-direction sheet: fictional coastal GP circuit "CIRCUIT 01", tropical humid climate, midday-to-late-afternoon light, palette, materials, skyline/landmarks, vegetation language, grandstand/pit architecture, crowd density, signage, fog/horizon, mood + chase-camera composition, per-tier feature matrix, YAGNI/Devil's-Advocate exclusions.

### Existing Stage 1 content already present (verified, not re-built)
Skyline/landmarks (`buildAtmosphereLayout`, 16 skyline buildings), catch fencing, pit building with 10 team bays + timing tower, grandstands + team-clustered crowd, railing banners, waving flags, brake boards, marshal posts, tire stacks, tecpro barriers, LED timing screens, sponsor boards, floodlights, canopy tents — all tier-gated via `ATMOSPHERE_DENSITY` in `trackAtmosphereData.js` / `trackAtmosphere.js`, deterministic (no `Math.random` in layout), left as-is per YAGNI.

## Verification
- `npm test`: **117/117 pass**, 0 fail, ~13.2 s. (Previously 1 fail on `med.skyline`; test updated to match intentional change, now passes.)
- `npm run build`: **PASS**, ~430 ms. `vendor-three` 727 kB still exceeds Vite 500 kB chunk warning (pre-existing, documented cold-start risk; not a regression).
- `npm run test:browser`: **cannot run** — Chromium not installed, no network (environment failure, not code failure). Therefore:
  - Screenshots at 6 viewpoints × 4 tiers: **deferred** (needs browser).
  - Draw-call / frame-time measurement: **deferred** (needs GPU runtime). Prior Phase 2.6 figures (150–185 on test pad) are stale/test-pad-only and not re-claimed.
- Browser/GPU/real-device visual claims: **not verified** in this environment; recorded as environment gap per project evidence rules.

## Known limitations
- Terrain is visual-only, no terrain/car collision, no LOD (visual bowl under the car still collides against flat ground slab — acceptable since off-road driving isn't a feature; ponytail documented).
- Skyline only on Medium+; Low remains minimal for Android (intentional).
- No screenshots or GPU metrics captured (no Chromium/GPU).
- Low tier still has repeating-box barriers and no crowd clustering (intentional perf floor).

## Devil's advocate counterargument
Adding skyline to Medium slightly increases draw calls (16 static buildings). Mitigation: they're distant, low-poly, merged as a small static group; negligible vs. InstancedMesh barriers/foliage already present. Bloom was NOT increased to compensate — exposure/tone mapping unchanged (rule 4 respected).

## Rollback point / commit
Commit after this report: `src/tracks/circuitView.js`, `src/tracks/trackAtmosphereData.js`, `test/atmosphere.test.mjs`, `docs/ART_DIRECTION.md`, `docs/DEVILS_ADVOCATE_AUDIT.md`, `docs/PHASE_1_REPORT.md`.

## Next
Proceed immediately to Stage 2 (Formula car visual quality: verify shared geometry/PBR/livery/controlled emissive/wheel animation; add helper tests if gaps). One phase at a time.
