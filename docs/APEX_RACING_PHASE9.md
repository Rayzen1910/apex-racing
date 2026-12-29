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

## Phase 9.1 - Ultra Tier
- **Quality tier (`src/effects/qualityTiers.js`)**: added `ultra` to `QUALITY_TIERS` (`['low', 'medium', 'high', 'ultra']`) and `QUALITY_PRESETS.ultra` with `pixelRatioCap: 2.0`, `shadows: true`, `shadowMapSize: 2048`, `anisotropy: 16` (clamped by device max anisotropy), `maxParticles: 240`, `clearcoat: true`, `envMap: true`, `bloom: true`, `colorGrading: true`, `toneMappingExposure: 1.15`, `fogNear: 190`, `fogFar: 860`. Defaults remain unchanged (`low` on mobile/touch, `medium` on desktop).
- **Settings & UI (`src/controls/settings.js`, `src/ui/SettingsPanel.js`)**: `qualityTier` normalization automatically accepts/persists `ultra` and `resetControlSettings()` restores the platform default; added `<option value="ultra">Ultra</option>` to `#set-quality`.
- **Live tier wiring (`src/effects/createComposer.js`, `src/rendering/createRenderer.js`, `src/main.js`)**: added lazy `ultraPass` (`BloomEffect` + `BrightnessContrastEffect` + `HueSaturationEffect`, allocated only when `ultra` is selected and toggled in-place via `enabled`), set `shadowMap.needsUpdate = true` when shadows toggle on, and increased `trackParticles` pool cap to `QUALITY_PRESETS.ultra.maxParticles` (`240`) with zero rebuilds or leaks. No SSAO, DOF, god rays, volumetric smoke, heat haze, or planar reflections.
- **Tests**: updated `test/phase7.test.mjs` and extended `test/phase9.test.mjs` to cover `ultra` preset fields, anisotropy clamping, settings persistence, and reset defaults.

## Phase 9.2 - Visual Polish Pass
- **Tier feature flags (`src/effects/qualityTiers.js`)**: added explicit flags `contactShadow`, `brakeLight` (all tiers), `trackWeathering` (`medium+`), `speedFovWarp`, `brakeGlow`, `skidmarks` (`high+`), and `cameraRoll`, `windSway`, `sunGlare` (`ultra` only).
- **Low+ car polish (`src/vehicles/FormulaCarView.js`)**: added cheap fake contact shadow blob quad (`transparent`, `depthWrite: false`, hidden when real shadows are enabled) and reactive emissive rear brake light (`brake > 0.1`), plus `computeBrakeLightState()` helper.
- **Medium+ track weathering (`src/rendering/proceduralTextures.js`, `src/tracks/circuitView.js`)**: added subtle racing-line center rubber darkening on asphalt and light curb paint wear/scuffing without altering collision geometry.
- **High+ dynamic realism (`src/rendering/ChaseCamera.js`, `src/vehicles/FormulaCarView.js`, `src/effects/skidmarks.js`)**: added clamped speed-reactive FOV warp (`computeSpeedFov`, `60`–`74`), emissive orange-red brake disc glow during hard braking, and fixed-size zero-allocation skidmark quad pool (`createSkidmarkPool` / `createSkidmarks`, cleared on restart/menu/mode switch).
- **Ultra only (`src/rendering/ChaseCamera.js`, `src/tracks/circuitView.js`, `src/rendering/skyEnvironment.js`)**: added smoothed corner camera roll (`computeCameraRoll`, capped at `±0.055 rad`), lightweight vertex-shader wind sway on instanced tree crowns (`onBeforeCompile`, gated by `uWindStrength`), and additive sun glare sprite (`createSunGlareSprite`, no god rays shader).
- **Tests (`test/phase9_2.test.mjs`)**: added 4 unit tests covering tier feature flags, FOV warp and camera roll clamping, brake light/glow mapping, and skidmark pool ring-buffer reuse/clearing.

### Phase 9.1 / 9.2 Verification Results
- **Automated unit tests (`npm test`)**: **65/65 PASS** (0 failures, ~1.3s).
- **Production build (`npm run build`)**: **PASS** (`dist/` built cleanly in 856 ms after lazy `ultraPass` fix, 48 modules transformed).
- **Headless browser tests (`.venv\Scripts\python.exe -u test/browser.py`)**: **83/84 PASS** (same single known SwiftShader warning `[['WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost']]` when 6 contexts stay open simultaneously under software WebGL; 0 functional failures).
- **Real-device manual tests**: **NOT RUN** (do not claim physical Android/desktop Ultra FPS without hardware testing).
