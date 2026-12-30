# APEX RACING — Phase 2 Report: Formula Car Visual Quality

**Date:** 2026-12-30  **Stage:** 2 of 7  **Status:** done (verified, no code change required)  
**Checkout:** `main` @ `a26ac4a` (post-Stage 1).  
**Scope:** Formula car visual audit + confirmation that existing implementation meets acceptance criteria. No physics change, no engine swap, no new dependency.

## Non-goals (explicit)
- No rewrite of `FormulaCarView.js` / `FormulaCar.js` (already detailed and well-structured).
- No new geometry/texture dependency; all textures are procedural canvas (zero external assets).
- No claim of realistic F1 physics (config.js: "Arcade-leaning simulation values, not real F1 data").

## Verification findings (accepted as-is)

| Acceptance criterion | Status | Evidence |
|---|---|---|
| Mesh hierarchy + transform audited | OK | `FormulaCarView.js:1218-1788` (chassis > bodyVisual > bodyRoot > parts; wheels as Groups synced to wheelInfos) |
| Formula single-seater silhouette: front wing, nose, suspension, sidepods, floor, engine cover, rear wing, diffuser, tyres, rims, brake details, cockpit/halo | OK | Lofted stations (nose/monocoque/engineCover/airbox), sidepod L/R, floor/diffuser/strakes, front/rear mainplanes/flaps/endplates, brakeDuct, exhaust, halo, cockpitWell, headrest, helmet, visor (`buildSharedAssets`, `FormulaCarView.js:896-977`) |
| Bevel/edge treatment, not blocky | OK | ExtrudeGeometry with bevelEnabled on wings/endplates/floor; lofted sculpted body; superPow cross-sections |
| PBR MeshStandard/MeshPhysicalMaterial; roughness varies, clearcoat moderate, subtle metallic | OK | `paintMat()` (clearcoat/clearcoatRoughness/envMapIntensity), carbonMat (metalness 0.28/roughness 0.42), tyreMat (roughness 0.88), titaniumMat (metalness 0.90), glass/visor/mirrorGlass (`FormulaCarView.js:1033-1131`) |
| Livery decals via generated canvas texture; each team identity + readable number | OK | `createNumberDecalTexture()` (`FormulaCarView.js:761-815`), decalMat with polygonOffset, `setLoadout()` overrides primary/accent/rim/number/code |
| Wheels: contact patch visual + rotational animation correct | OK | `wheels[i].quaternion.copy(t.quaternion)` from `vehicle.updateWheelTransform(i)`; contact shadow blob quad (`FormulaCarView.js:1766-1776`, `:1443-1456`) |
| Emissive controlled: rear/brake lights not "fireball"; bloom threshold/intensity/exposure measured | OK | `computeBrakeLightState()` (max lightIntensity 4.0 under heavy brake+speed, gated by `activePreset.brakeGlow`); `computeRearLedState()` critical (fire/exploded) up to 4.4 blinking = **damage VFX, not normal lights**; headlight/tailLight emissive constant 1.5-1.6 (`FormulaCarView.js:59-68`, `:113-151`, `:1059-1086`, `:1696-1764`) |
| No mesh/material duplication per AI car; shared geometry + per-car livery override | OK | `sharedCache` ref-counted shared geometries/textures keyed by wheelRadius; `acquireSharedAssets`/`releaseSharedAssets`; per-car decalTex + livery colors (`FormulaCarView.js:818-848`, `:1021`, `:1447-1451`, `:1621-1661`) |
| All material/texture/geometry disposed properly | OK | `dispose()` disposes materials, localTextures, medicalLedGeo, releases shared assets, removes scene meshes (`FormulaCarView.js:1789-1803`) |
| Player + AI vehicles consistent | OK | Both use `createCarView(scene, aiCar.cfg, slot.livery, {...})` in `ensureAiPool` (`main.js:312`, `:425`) |

## Pure helper test coverage (already present)
- `computeBrakeLightState`: `test/phase9_2.test.mjs:79-95`
- `computeActiveAeroTarget`, `stepActiveAero`, `computeRearLedState`: `test/f1Pack1.test.mjs:240-257`

## "Fireball cars" symptom (user-reported)
Explained, not a bug: normal brake/rear glow is controlled and tier-gated. The bright blinking emissive (up to 4.4) + scorch occurs only in `damageStage === 'fire'`/`'exploded'` (collision damage), plus `medicalLed` red alert. Root cause = damage VFX, not brake lights. No change needed; documented.

## Verification
- `npm test`: **117/117 pass**, 0 fail, ~13.2 s (no Stage 2 code change; pre-existing pass).
- `npm run build`: **PASS**, ~430 ms (no bundle change; vendor-three 727 kB pre-existing chunk warning).
- `npm run test:browser`: cannot run (Chromium absent, no network) — environment gap, not code failure.

## Known limitations
- Wheel suspension drawn from latest physics step, not interpolated (documented limit from docs/PHASE2.md §Known limits) — minor visual judder on wheel spin, acceptable.
- No cockpit camera (out of scope per PRD §12).
- 4 non-Formula body classes (GT/prototype/muscle/hyper-EV) exist in catalog/builders but are not driven on track — bundle weight with no gameplay use (VEH-P3, documented; removing them is deletion-candidate but out of scope for this phase).

## Devil's advocate counterargument
Adding more car detail (brake cooling ducts animated, tyre flex, wheel spokes, reflection probes per car) would increase per-car draw calls and geometry. Rejected for now: shared geometry already keeps AI cars cheap, silhouette/material fundamentals are good, and detail beyond that has diminishing returns without GPU metrics (unavailable here). Revisit if per-car cost becomes a bottleneck (Stage 6).

## Rollback point / commit
Commit `docs/PHASE_2_REPORT.md` only (no source change).

## Next
Proceed immediately to Stage 3 (AI racecraft: seed AI RNG so races are deterministic/repeatable; re-examine difficulty as quality/risk not just raw top speed). One phase at a time.
