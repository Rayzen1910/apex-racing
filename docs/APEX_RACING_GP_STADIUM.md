# APEX RACING — Grade 1 Grand Prix Stadium Atmosphere

## Scope
Upgraded `src/tracks/trackAtmosphereData.js` and `src/tracks/trackAtmosphere.js` (plus `test/atmosphere.test.mjs`) to deliver procedural Grade 1 Formula Grand Prix stadium vibes using only procedural geometry, `InstancedMesh` batching, and cached `CanvasTexture` signage. Zero external/copyrighted assets, zero real Formula 1 logos/brands, zero new npm packages, and zero physics/control changes.

## What Changed
### `src/tracks/trackAtmosphereData.js`
- **Two-tier main pit grandstand** (`main-grandstand-1..3`): elevated lower + upper concourse tiers spanning the starting grid.
- **Curved/angled corner stadiums**: multi-segment stadium blocks overlooking Turn 1, a mid-lap fast sweeping corner, and the final corner.
- **Team-clustered crowds**: `TEAM_FAN_CLUSTERS` (crimson, emerald, solar-amber, cyan, white) and `getClusterFanColor(blockIndex, seed)` replace random confetti with cohesive block colors.
- **Grade 1 pit complex**: expanded to `GARAGE_BAY_COUNT = 10` fictional team-colored bays (`TEAM_GARAGE_BAYS`), upper glass hospitality suites flag, cantilevered roof overhang, rooftop parapet flag, race-control timing tower with mast height, crisp pit-lane exit blend line, and pit speed-limit sign (`80`).
- **Painted starting grid & repeater bar**: `startingGrid` aligned strictly to `buildGridSlots(circuit)` with distinct pole-position marker (`isPole: true`), plus `repeaterBar` behind the main cantilevered start gantry.
- **Giant LED timing screens & digital marshal panels**: `ledScreens` (3 trackside screens), `formatLedScreenState(raceState, out)` whose `key` changes only on integer second / lap / mode / leader / phase change, and `computeMarshalFlagState(raceState)` (`GREEN` / `YELLOW`).
- **Grade 1 safety & skyline props**: alternating red/white and blue/white `tecproBarriers`, angled-top `catchFencePanels`, white tensile `fanZoneCanopies`, and distant low-poly `skylineBuildings`. All props verified clear of Box barriers.
- **Quality tier gating**:
  - `low`: minimal (`InstancedMesh` batching, emissive marshal LED panels, reduced counts, no `CanvasTexture` LED updates, no painted grid decals, no glass hospitality facade, no angled catch-fence top, no Fan Zone canopies, no skyline).
  - `medium`: enables `CanvasTexture` LED screens, painted grid decals, team-clustered crowds, glass hospitality facade, angled catch fencing (paired with existing `ACESFilmicToneMapping` in `createRenderer.js`).
  - `high` / `ultra`: full stadium props, Fan Zone canopies, and distant skyline silhouette.

### `src/tracks/trackAtmosphere.js`
- Renders all upgraded Grade 1 structures using shared unit `BoxGeometry(1, 1, 1)` scaled across grandstand elements to minimize GPU buffer allocations.
- Downsized signage `CanvasTexture` resolutions (`256×64` sponsors, `128×96` garage bays, `128×224` timing tower, `512×64` gantry banner, `384×192` LED screen, `128×128` pit speed sign, `128×80` braking boards) for lower mobile VRAM usage.
- Zero per-frame allocations inside `updateStartLights(raceState)` (reuses scratch objects for start lights, marshal flag panels, and LED screen formatting; redraws LED `CanvasTexture` only when `key` changes and `canvasLedScreens` is enabled).
- Full `dispose()` teardown for every geometry, material, and texture.

### `test/atmosphere.test.mjs`
- Extended coverage for fictional sponsor + 10 garage bay team names, strict Box barrier clearance across every new prop, starting grid decal & pole alignment, team-clustered crowd colors, LED screen formatting & change-key gating, marshal flag states, 5-light gantry progression, and `low` / `medium` / `high` / `ultra` density gating.

## Verification Evidence

### 1. Automated Unit Tests (`npm test`)
- **PASS**: `68/68` tests passed (`node --test test/*.test.mjs`).

### 2. Production Build (`npm run build`)
- **PASS**: Vite built cleanly in `282ms` (`dist/assets/index-Cl3k6ryn.js 122.09 kB | gzip: 41.64 kB`).

### 3. Simulated / Headless Browser Tests (`.venv\Scripts\python.exe -u test/browser.py`)
- **83/84 passed** under headless Chromium SwiftShader (2 runs; max 2 auto-fix attempts respected):
  - All functional checks passed: menu, mode switching, lap selector, controls settings, keyboard driving/braking/reset/blur, pause/resume/countdown gating, hybrid touch laptop, portrait/landscape/small emulated touch viewports, and zero accidental scroll.
  - **1 failure**: `no console errors or warnings` reported `['WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost']` under SwiftShader after keeping 6 simultaneous WebGL contexts open across the full script run.

### 4. Real-Device Manual Tests (NOT performed)
- Headless Chromium SwiftShader is **not** a substitute for real hardware. Physical Android / laptop FPS, thermal throttling, VRAM headroom, visual readability of the `80` pit speed sign / LED screens / starting grid brackets, and physical gamepad checks remain pending manual testing.

## Manual QA Checklist
- [ ] Desktop/laptop Chrome & Edge: verify two-tier main grandstand, Turn 1/sweeping/final corner stadiums, 10 garage bays, glass hospitality facade, pit speed sign `80`, and painted starting grid brackets align with car wheels.
- [ ] Countdown & race start: verify all 5 red gantry lights + mid-grid repeater bar illuminate sequentially, marshal panels show `YELLOW` during countdown and switch to `GREEN` on GO, and giant LED screens update once per second/lap.
- [ ] Quality tiers (`low` → `medium` → `high` → `ultra`): confirm `low` hides grid decals, glass facade, angled fence top, Fan Zone canopies, skyline, and dynamic LED redraws; confirm `high`/`ultra` show Fan Zone canopies and skyline with no console errors.
- [ ] Physical Android device: check frame rate and memory stability on `low` and `medium` tiers.
