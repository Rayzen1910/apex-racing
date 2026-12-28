# APEX RACING — Phase 6 Verification (Game Modes)

## Scope
Implemented Phase 6 Game Modes on top of the verified Phase 5 AI opponents, Phase 4 race loop, Phase 3 closed-loop circuit, and Phase 2.7 multi-platform controls without modifying `src/vehicles/config.js`, `FormulaCar`, or the `cannon-es` 120 Hz physics engine.

### Files Added / Modified
- **Added `src/race/gameModes.js`**: Pure-JS mode definitions (`time_trial`, `grand_prix`, disabled `career` marked `ROADMAP`), lap-count options (`1`, `3`, `5`; default `3`), validation helpers, and `localStorage` persistence (`APEX_RACING_RECORDS_V1`) storing valid-only, finite, strictly faster best laps (plus full-valid total times and best Grand Prix finish position).
- **Added `src/ui/MainMenu.js`**: Matte motorsport Main Menu overlay (`#0E1116`, `#181D25`, `#E1062C`, `#16C784`, tabular numerals) with `TIME TRIAL`, `GRAND PRIX`, and disabled `CAREER` (`ROADMAP`) mode cards, lap selector pills, persisted best-lap display, `CONTROLS` shortcut, and `PLAY` button. Includes touch/keyboard/gamepad event isolation, scroll prevention, and `AbortController` teardown.
- **Modified `src/race/raceSession.js`**: Added `configure({ totalLaps, modeLabel, positionLabel })` for clean session reconfiguration before `restart()`.
- **Modified `src/vehicles/FormulaCarView.js`**: Added `setVisible(visible)` to hide/show car meshes (chassis, arms, and wheels) when switching between Time Trial and Grand Prix.
- **Modified `src/ui/RaceOverlays.js`**: Added `onMainMenu` callback, `Main Menu` buttons on both Pause and Results overlays, dynamic mode kicker/results headings, and `setMenuOpen(open)` to hide in-race overlays while on the Main Menu.
- **Modified `index.html`**: Added `#main-menu-root`, matte motorsport Main Menu styles (responsive desktop/mobile/landscape), and raised `#settings` to `z-index: 50` so the Controls panel remains interactive above the Main Menu and Pause modals.
- **Modified `src/main.js`**: Loaded persisted records, defaulted to Main Menu (`inMenu = true`) on `TIME TRIAL` / `3` laps, gated inputs and simulation while on the menu, toggled AI visibility and physics bodies on mode switches (`world.removeBody` / `world.addBody` in `setAiActive` to avoid ghost collisions in Time Trial), released held inputs on every transition, and persisted valid lap/session records.
- **Added `test/gameModes.test.mjs`**: 4 unit test suites covering mode configs (including disabled `career` roadmap), lap count validation, valid-only best-lap/session persistence with corrupted-storage fallback, and clean `raceSession.configure()` + `restart()` mode switching.
- **Modified `test/browser.py`**: Minimally updated `page()` to dismiss the Main Menu via `#menu-play` and added Phase 6 assertions for Main Menu visibility, lap selector state, `CONTROLS` button, Pause -> `Main Menu`, and live `GRAND PRIX` (`P1/4`, 1 lap) <-> `TIME TRIAL` (`P1/1`, 3 laps) switching.

---

## 1. Automated Unit Tests & Production Build

- **`npm test`** (`node --test test/*.test.mjs`): **PASS — 43/43 tests passed** (0 failed).
  - Includes 4 new suites in `test/gameModes.test.mjs` alongside all 39 existing Phase 2.6–5 tests.
- **`npm run build`** (`vite build`): **PASS** (39 modules transformed, `dist/index.html` 9.23 kB, `dist/assets/index-VsoVWyU1.js` 826.03 kB, gzip 249.83 kB, built in 392 ms).

> Note: Existing Vite chunk-size warning (>500 kB) remains unchanged.

---

## 2. Simulated / Headless Browser Tests

- **`.venv\Scripts\python.exe -u test/browser.py`** (Headless Chromium + SwiftShader WebGL, emulated touch): **83/84 PASS, 1 FAIL** (same known baseline warning as Phase 4 and Phase 5).
  - Phase 6 Main Menu & mode switching checks (menu visible with `TIME TRIAL`, `GRAND PRIX`, disabled `CAREER`/`ROADMAP`; lap selector; `CONTROLS` opens settings panel; Pause `Main Menu` returns to menu; switch to `GRAND PRIX` 1 lap / `P1/4` and back to `TIME TRIAL` 3 laps / `P1/1`): **PASS (7/7)**.
  - Desktop keyboard driving, steering, braking, blur, and reset checks: **PASS**.
  - Race HUD, `P`/`Escape` pause modal, Controls, Resume, Restart → countdown, and countdown launch gating checks: **PASS**.
  - Hybrid laptop layout switching: **PASS**.
  - Portrait (`390x844`), landscape (`844x390`), and small (`320x568`) emulated touch controls: **PASS**.
  - Touch scroll prevention (stick, gas, brake, canvas): **PASS**.
  - Failed check: `no console errors or warnings` — reported `['WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost']` after 6 sequential SwiftShader WebGL contexts across a 5m04s software-rendered run (same pre-existing SwiftShader warning from Phase 4 and Phase 5; zero JS runtime errors).
  - Fix applied during verification: `#settings` `z-index` raised from `20` to `50` in `index.html` after the first browser run caught `.menu-overlay` (`z-index: 40`) intercepting clicks on `#settings-btn`.

---

## 3. Real-Device Manual Tests (Not Executed)

Physical device and hardware tests are **not** covered by headless browser simulation. No real-device FPS claims are made here. Checklist for manual verification:

- [ ] Desktop browser: launch into Main Menu, select `TIME TRIAL` (`1`/`3`/`5` laps), verify 0 AI cars appear and no invisible collisions occur on start line.
- [ ] Desktop browser: pause → `Main Menu` → select `GRAND PRIX`, verify 3 AI cars appear on staggered grid and `P1/4`–`P4/4` updates live.
- [ ] Desktop browser: complete a valid lap, return to Main Menu, reload page, and verify persisted best lap appears under the matching mode.
- [ ] Desktop browser: complete a race and verify `Main Menu` button on Results overlay cleanly switches modes without reloading.
- [ ] Physical Android phone (portrait & landscape): verify Main Menu readability, lap selector taps, `CONTROLS` panel access above the menu, and zero accidental page scroll.
- [ ] Physical Bluetooth/USB gamepad: verify no stuck steering/throttle inputs when switching modes from Pause/Results or reconnecting mid-session.

---

## Known Limitations
- `CAREER` is a disabled `ROADMAP` card only (no championship progression system yet).
- Online multiplayer and leaderboards are out of scope for Phase 6.
- Persisted records live in browser `localStorage` under `APEX_RACING_RECORDS_V1`.
- Headless SwiftShader emitted `WebGL: CONTEXT_LOST_WEBGL` during long sequential multi-context runs; no JS runtime errors occurred.
