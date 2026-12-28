# APEX RACING - Coding Rules & Agent Workflow

## 1. Naming & Code Conventions
- **Modules & files:** `camelCase.js` for helpers/factories (`createInput.js`, `touchMode.js`); `PascalCase.js` for class/UI components (`FormulaCar.js`, `Hud.js`, `TouchControls.js`).
- **Tests:** `*.test.mjs` for Node unit tests under `test/`; Playwright checks in `test/browser.py`.
- **Constants:** `UPPER_SNAKE_CASE` for physics/tuning limits and storage keys.
- **No unverified math claims:** Label tuned parameters as game-tuning values, never "realistic F1 physics".

## 2. Mandatory Patterns vs Anti-Patterns
- **DO** keep a single `cannon-es` physics engine and a single `FormulaCar` controller.
- **DO** normalize every input source (keyboard, touch, gamepad, AI) to `{ steer, throttle, brake, handbrake, reset, source }`.
- **DO** reuse scratch vectors/quaternions outside the frame loop to avoid GC stutter on mid-range Android.
- **DO** clean up all DOM listeners, `pointer` handlers, `nipplejs` instances, and GPU geometries/materials on teardown.
- **DON'T** allocate new arrays/objects (`new THREE.Vector3()`, etc.) per frame inside `Loop.js` or render/physics ticks.
- **DON'T** modify `src/vehicles/config.js` physics parameters during an input or UI task.
- **DON'T** upgrade `three` or `postprocessing` without checking peer dependency compatibility.
- **DON'T** claim hardware/gamepad/mobile FPS success from headless browser tests.
- **DON'T** rewrite from scratch or remove working Phase 2.6 features.

## 3. Context Isolation & Session Discipline
- **One phase or one logical module per chat session.** Start a fresh session between phases to prevent context drift.
- Before editing code, inspect only the relevant files for the current phase.
- Stop at the end of each phase, report actual test results (including failures/blockers), and wait for user approval before starting the next phase.

## 4. Verification Commands (PowerShell-safe, no `&&`)
```powershell
npm test
npm run build
npm run test:browser
# Fallback if python3 is missing on Windows:
python test/browser.py
```

## 5. Atomic Commits (Conventional Commits)
Use one small commit per completed unit:
- `feat(controls): add gamepad api polling and deadzone normalization`
- `feat(track): add spline circuit geometry and box barrier colliders`
- `fix(input): clear steering state on gamepaddisconnected`
- `test(controls): cover input source arbitration and reset clearing`
- `docs(phase2.7): record automated vs hardware test results`
