# APEX RACING — Phase 2.7: Multi-Platform Control System

## Scope & Changes
- **Control Settings (`src/controls/settings.js`)**: Persistent, clamped control settings (`keyboardSensitivity`, `steeringSensitivity`, `gamepadDeadzone`, `devicePreference`, and configurable gamepad axis/button indices) stored under `APEX_RACING_CONTROL_SETTINGS_V1` with safe fallback when `localStorage` is unavailable.
- **Gamepad API (`src/controls/createGamepad.js`)**: Normalized Gamepad polling (`steer`, `throttle`, `brake`, `handbrake`, edge-triggered `reset`), configurable mapping, `applyDeadzone` with sensitivity scaling, multi-controller safety (ignores disconnected/null pads), and clean disconnect clearing.
- **Unified Input Arbitration (`src/controls/createInput.js`)**: Deterministic source arbitration without blind summing of opposing steering. Honors `devicePreference` (`auto | keyboard | mobile | gamepad`) with automatic fallback to `keyboard` when a preferred gamepad is disconnected.
- **Settings UI (`src/ui/SettingsPanel.js`, `index.html`)**: Collapsible motorsport-styled Settings panel displaying the active input device, device selector, keyboard sensitivity, steering sensitivity, gamepad deadzone, and Reset Defaults button.
- **App Wiring (`src/main.js`)**: Wired keyboard, touch (`nipplejs`), and gamepad sources into the single existing `FormulaCar` controller without modifying `src/vehicles/config.js` or `cannon-es` physics.
- **Automated Tests (`test/gamepad.test.mjs`, `test/input.test.mjs`)**: Added tests for deadzone rescaling, analog triggers, edge-triggered reset, disconnect fallback, custom mapping, settings persistence/clamping, and deterministic steering arbitration.

## Verification Results

### 1. Automated Unit Tests (`npm test`)
- **Status:** PASS (`24/24` tests passing, `0` failed, `1095ms`)
- Covers: keyboard drive/steer/reset, touch joystick/pedals/release, handbrake, physics stability, touch mode switching, gamepad deadzone/axes/triggers/disconnect/mapping, settings normalization/persistence, and deterministic source arbitration.

### 2. Production Build (`npm run build`)
- **Status:** PASS (`vite build` succeeded in `305ms`, output `dist/assets/index-zaM8-38x.js` 812.73 kB)
- Note: standard Vite chunk-size advisory (>500 kB) remains unchanged.

### 3. Simulated / Headless Browser Tests (`python test/browser.py`)
- **Status:** NOT RUN (environment missing Python `playwright` package: `ModuleNotFoundError: No module named 'playwright'`)

### 4. Real-Device Manual Tests (Not Yet Verified)
- Physical Android phone (Chrome/Firefox): touch joystick responsiveness, portrait/landscape layout, zero accidental page scroll, app-switch release.
- Physical USB/Bluetooth gamepad (Xbox / DualSense / generic HID): Left Stick X deadzone, RT/LT analog triggers, LB handbrake, Start reset, disconnect/reconnect fallback to keyboard.
- Touchscreen laptop: automatic transition between keyboard and touch controls and Settings panel usability.

## Known Limitations
- Gamepad mapping customization is currently exposed in `src/controls/settings.js` (and persisted in `localStorage`) rather than interactive button-remapping UI.
- Headless Playwright verification requires installing Python `playwright` + Chromium in this environment.
