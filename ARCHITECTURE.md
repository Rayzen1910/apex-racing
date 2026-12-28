# APEX RACING - Architecture Overview

## 1. High-Level Simulation Flow

All platforms share one codebase and one physics engine (`cannon-es`). Every input device (keyboard, touch, gamepad, and future AI) produces the exact same normalized input object before reaching the vehicle controller.

```
[Keyboard] [Touch / nipplejs] [Gamepad API] [AI Driver (Phase 5)]
     \             |                /                  /
      v            v               v                  v
          Unified Input Arbiter (src/controls/)
    Output: { steer, throttle, brake, handbrake, reset }
                         |
                         v
      Vehicle Controller (src/vehicles/FormulaCar.js)
                         |
                         v
     Physics World - Fixed 120 Hz (src/physics/)
     (cannon-es RaycastVehicle + Box barriers)
                         |
            +------------+------------+
            v                         v
  Race / Telemetry State       Render Interpolation
    (src/race/, src/tracks/)   (src/core/Loop.js)
            |                         |
            v                         v
   HUD & UI Overlays          Three.js + Postprocessing
      (src/ui/)                (src/rendering/, src/effects/)
```

## 2. Directory Structure

| Path | Responsibility | Status |
|---|---|---|
| `src/main.js` | App entry point, lifecycle wiring, listener cleanup | Existing (Phase 2.6) |
| `src/core/Loop.js` | Fixed-timestep accumulator + render loop | Existing (Phase 2.6) |
| `src/physics/createWorld.js` | `cannon-es` world setup, materials, ground/barrier bodies | Existing (Phase 2.6) |
| `src/physics/createStepper.js` | Fixed 120 Hz physics stepping & interpolation alpha | Existing (Phase 2.6) |
| `src/vehicles/FormulaCar.js` | `RaycastVehicle` wrapper, input application, reset state | Existing (Phase 2.6) |
| `src/vehicles/config.js` | Vehicle tuning constants (`brakeMu`, mass, wheel params) | Existing (Phase 2.6) |
| `src/controls/createInput.js` | Unified input coordinator, keyboard & reset listeners | Existing (Phase 2.6) |
| `src/controls/createJoystick.js` | `nipplejs` wrapper and touch vector normalization | Existing (Phase 2.6) |
| `src/controls/touchMode.js` | Touch capability & mode detection | Existing (Phase 2.6) |
| `src/controls/gamepad.js` | Browser Gamepad API polling, deadzone, mapping profiles | Planned (Phase 2.7) |
| `src/controls/inputSettings.js` | Control preferences store (`localStorage` + defaults) | Planned (Phase 2.7) |
| `src/tracks/` | Test pad (current); spline geometry, surfaces, barriers, checkpoints | Test pad existing; circuit planned (Phase 3) |
| `src/race/` | Telemetry (current); countdown, lap timer, checkpoint validator | Telemetry existing; rules planned (Phase 4) |
| `src/ai/` | AI racing line driver emitting unified input object | Planned (Phase 5) |
| `src/rendering/` | Three.js renderer, scene lights, chase camera | Existing (Phase 2.6) |
| `src/effects/` | `postprocessing` composer & mobile quality tiers | Existing (Phase 2.6) |
| `src/ui/Hud.js` | Telemetry readout (speed, gear, RPM, input bars) | Existing (Phase 2.6) |
| `src/ui/TouchControls.js` | On-screen throttle, brake, reset, joystick mount | Existing (Phase 2.6) |
| `src/ui/SettingsPanel.js` | Controls, gamepad calibration, graphics tier UI | Planned (Phase 2.7 / 8) |
| `test/physics.test.mjs` | Unit tests for physics stepper & vehicle behavior | Existing (Phase 2.6) |
| `test/input.test.mjs` | Unit tests for unified input normalization & clearing | Existing (Phase 2.6) |
| `test/touchMode.test.mjs` | Unit tests for touch mode detection | Existing (Phase 2.6) |
| `test/browser.py` | Headless Playwright browser verification (Chromium) | Existing (Phase 2.6) |
| `docs/` | Audits, phase reports, release notes | Existing (Phase 2.6) |

## 3. Architectural Boundaries & Integration Points

1. **Input-Physics Separation:** `src/controls/` never imports `cannon-es` or `three`. It only emits normalized plain objects.
2. **Track Separation (Phase 3+):** Keep four distinct concerns separated: visual mesh geometry, simplified collision bodies (box barriers, never rely on Trimesh wall collision against box chassis), visual props, and checkpoint/lap trigger math.
3. **Single Vehicle Implementation:** Player and future AI opponents both drive instances of `FormulaCar` through the same unified input shape.
4. **Postprocessing Compatibility:** `postprocessing` (`6.39.6`) has strict peer compatibility with `three` (`0.185.1`). Do not upgrade either independently.
