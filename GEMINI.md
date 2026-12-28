# APEX RACING - Project Rules

## Project Overview
APEX RACING is a 3D Formula-style racing game in the browser targeting desktop/PC, laptop, and Android using one shared codebase. Current baseline is Phase 2.6 (drivable procedural Formula car, keyboard + nipplejs touch controls, chase camera, test pad); next target is Phase 2.7 (Multi-Platform Control System). All teams, cars, drivers, and circuits must be fictional.

## Tech Stack & Environment
- Rendering: `three` 0.185.1, `postprocessing` 6.39.6
- Physics: `cannon-es` 0.20.0 (fixed 120 Hz timestep with render interpolation)
- Touch controls: `nipplejs` 1.0.4
- Build/dev: `vite` ^8.4.6, Node.js ^20.19.0 or >=22.12.0
- Tests: `npm test` (Node `.test.mjs`), `npm run test:browser` (Python 3 + Playwright + Chromium; Windows fallback: `python test/browser.py`)

## Architecture & Directory Structure
- `src/main.js` - app wiring and cleanup
- `src/core/Loop.js` - fixed-step simulation and render loop
- `src/physics/` - cannon-es world and 120 Hz stepper
- `src/vehicles/` - `FormulaCar.js` and `config.js` (single vehicle controller)
- `src/controls/` - unified input, keyboard, nipplejs joystick, touch mode, planned gamepad & settings
- `src/ui/` - `Hud.js`, `TouchControls.js`, planned settings/menus
- `src/tracks/` - test pad (current); planned spline track, box barriers, checkpoints
- `src/race/` - telemetry (current); planned countdown, lap validation, results
- `src/effects/` - postprocessing composer with quality tiers
- `test/` - unit tests and Playwright browser script
- `docs/` - phase audits and verification reports

## Coding & UI Standards
- Unified input contract: every device and AI must output `{ steer, throttle, brake, handbrake, reset, source }` with steer in `[-1, 1]` and pedals in `[0, 1]`.
- Clear all active inputs on `blur`, `pagehide`, `visibilitychange`, `orientationchange`, `pointercancel`, and `gamepaddisconnected`.
- Avoid per-frame allocations inside physics/render loops; clean up listeners, pointers, joystick instances, and GPU resources on teardown.
- UI style: high-contrast matte motorsport telemetry (`#0E1116`, `#181D25`, `#E1062C`, `#16C784`), tabular numerals, mobile-first safe areas, zero accidental page scroll on touch controls.
- Use `cannon-es` primitive Box barriers for track walls (do not rely on Trimesh wall collision against box chassis).

## Workflow & Token Efficiency
- Audit read-only first before editing source in a new phase; report findings and wait for approval.
- Work one phase or logical module per session with minimal diffs.
- Run verification separately (no `&&` in PowerShell): `npm test`, `npm run build`, `npm run test:browser` (or `python test/browser.py`).
- Separate evidence strictly into: (1) automated unit tests, (2) simulated/headless browser tests, and (3) real-device manual tests.
- Stop at the end of each phase with file diff summary, test results, known limitations, and manual checklist.

## Strict Guardrails
- DO NOT rebuild from scratch or remove working Phase 2.6 features.
- DO NOT upgrade `three` or `postprocessing` without checking peer dependency compatibility.
- DO NOT add a second physics engine or separate vehicle controller for gamepad/AI.
- DO NOT alter `src/vehicles/config.js` physics tuning during input/UI tasks.
- DO NOT claim test passes without actually running them, and NEVER claim physical Android/gamepad support from headless browser simulations.
- DO NOT use official Formula 1 trademarks, names, logos, or unlicensed third-party assets.
- DO NOT hardcode secrets or unverified assumptions.
