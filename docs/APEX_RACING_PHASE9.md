# APEX RACING — Phase 9: Lightweight PBR & Visual Polish

## Scope & Guardrails
Phase 9 upgrades visual quality on top of the verified Phase 8 release candidate using mobile-safe procedural techniques only:
- Zero external/copyrighted images, models, or HDRI downloads.
- Zero new npm packages (`three` `0.185.1`, `postprocessing` `6.39.6`, `cannon-es` `0.20.0` unchanged).
- Zero physics or control changes (`src/vehicles/FormulaCar.js` and `src/vehicles/config.js` untouched).
- Strict exclusions honored: no SSAO, depth of field, god rays, volumetric smoke/lighting, heat haze, planar reflections, or per-object motion blur.

## Files Added / Changed
- `src/effects/qualityTiers.js` — added Phase 9 tier-gated flags to `QUALITY_PRESETS` (`proceduralTextures`, `clearcoat`, `envMap`, `particles`, `maxParticles`, `anisotropy`, `toneMappingExposure`, `fogColor`, `fogNear`, `fogFar`).
- `src/rendering/proceduralTextures.js` — added cached, tileable offscreen `CanvasTexture` generator for `asphalt`, `gravel`, `grass`, and `kerb` (albedo noise, bump, roughness maps), clamped anisotropic filtering via `resolveAnisotropy()`, quality switching, and clean `dispose()`.
- `src/rendering/skyEnvironment.js` — added lightweight procedural sky gradient dome shader (`SKY_PALETTE`) and one-shot static `PMREMGenerator` environment map baker with immediate temp-resource cleanup.
- `src/rendering/createRenderer.js` — enabled `ACESFilmicToneMapping` and wired `toneMappingExposure` per quality tier.
- `src/tracks/circuitView.js` — added arc-length UVs to ribbon geometries, upgraded track/runoff/grass/kerb surfaces to `MeshStandardMaterial`, and added live `applyQuality(tier, textureSet)` switching.
- `src/vehicles/FormulaCarView.js` — upgraded body/accent/helmet materials to `MeshPhysicalMaterial` (clearcoat + metallic sheen, gated by tier), matte carbon/metal to `MeshStandardMaterial`, and added `applyQuality(tier)` and `dispose()`.
- `src/effects/trackParticles.js` — added fixed-size pooled `Points` particle system (`createParticlePool` + `createTrackParticles`) for off-track gravel dust and hard-brake tire smoke, single draw call, zero per-frame allocations, disabled on `low` tier.
- `src/main.js` — wired sky dome, lazy static PMREM `envMap` (skipped on `low` tier), procedural texture set, pooled track particles, tier-synced fog/background, and full `beforeunload` GPU disposal.
- `test/phase9.test.mjs` — added 4 unit tests covering Phase 9 tier flags, texture preset bounds & anisotropy clamping, texture set caching/disposal, and fixed particle pool ring-buffer reuse/clamping/expiration.

## Verification Results

### 1. Automated Unit Tests (Node)
- Command: `npm test`
- Result: **56/56 PASS** (including all 4 new Phase 9 tests in `test/phase9.test.mjs`, 0 failures, ~993 ms).

### 2. Production Build (Vite)
- Command: `npm run build`
- Result: **PASS** (`dist/` built cleanly in 166 ms, 45 modules transformed; existing `vendor-three` 663.93 kB chunk warning unchanged).

### 3. Simulated / Headless Browser Tests (Playwright + Chromium + SwiftShader)
- Command: `.venv\Scripts\python.exe -u test/browser.py`
- Result: **83/84 PASS** (1 failure: `no console errors or warnings`).
- Detail: Every functional check passed (Main Menu, keyboard controls, pause/resume/restart/countdown, Grand Prix vs Time Trial switching, hybrid laptop touch/keyboard, portrait/landscape/small emulated touch controls, and scroll-lock checks).
- Known test-harness failure: `[['WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost']]` occurred across 6 sequential browser contexts left open simultaneously inside `test/browser.py` under software WebGL (SwiftShader). `envMap` creation was made lazy so `low` tier mobile contexts never allocate a PMREM target, reducing GPU pressure; the single console warning remains when SwiftShader runs all 6 contexts at once.

### 4. Real-Device Manual Tests (NOT RUN)
The following were **not** executed and cannot be claimed from headless SwiftShader tests:
- Physical Android phone/tablet frame rate, thermal behavior, and GPU memory stability on `low` / `medium` / `high` tiers.
- Visual tuning check of clearcoat reflections, asphalt/gravel contrast, fog horizon match, and particle density on physical OLED/LCD displays.
- Physical USB/Bluetooth gamepad + simultaneous audio + WebGL rendering stress test.
- Live runtime switching between `Low`, `Medium`, and `High` quality tiers on mobile Safari/Chrome.

## Known Limitations
- `low` tier keeps flat colors, no clearcoat, no envMap, no particles, and no postprocessing composer to preserve headroom on constrained GPUs.
- `circuitView` uses `MeshStandardMaterial` across tiers (without texture maps or `envMap` on `low`), trading a slightly heavier base shader for zero-rebuild runtime tier switching.
- Headless Chromium (`SwiftShader`) takes ~5m40s to run `test/browser.py` because software rasterization renders all 6 open contexts sequentially.
