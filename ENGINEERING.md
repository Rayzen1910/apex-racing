# APEX RACING - Engineering Contracts & Data Schemas

*Note: APEX RACING is currently a client-side browser game with no backend API or database. Contracts below define internal data structures, browser storage schemas, and module boundaries.*

## 1. Unified Input Contract (`src/controls/`)

Every input device must output this exact shape before entering `FormulaCar`:

```js
/** @typedef {'keyboard' | 'touch' | 'gamepad' | 'ai' | 'none'} InputSource */
{
  steer: 0.0,     // number, clamped [-1.0, +1.0] (left = -1, neutral = 0, right = +1)
  throttle: 0.0,  // number, clamped [0.0, 1.0]
  brake: 0.0,     // number, clamped [0.0, 1.0]
  handbrake: 0.0, // number, clamped [0.0, 1.0]
  reset: false,   // boolean pulse for reset action
  source: 'none'  // InputSource active for current frame
}
```

### Conflict Resolution & Safety Policy
- **No blind summing:** Opposite inputs from different devices must never add together unexpectedly. Use deterministic priority: explicit user override (`policy !== 'auto'`) or most-recently-active non-neutral input source.
- **Zero-state guarantee:** Force `{ steer: 0, throttle: 0, brake: 0, handbrake: 0 }` immediately on: `window.blur`, `pagehide`, `visibilitychange` (hidden), `orientationchange`, `pointercancel`, and `gamepaddisconnected`.
- **Feature detection:** Wrap `navigator.getGamepads()` safely; gracefully fall back to keyboard when unavailable.

## 2. Client Configuration Schema (`localStorage`: `apex_racing_settings_v1`)

| Field | Type | Default | Constraint / Purpose |
|---|---|---|---|
| `schemaVersion` | `number` | `1` | Migration guard for stored settings |
| `inputPolicy` | `'auto' \| 'keyboard' \| 'touch' \| 'gamepad'` | `'auto'` | Active source arbitration rule |
| `steeringSensitivity` | `number` | `1.0` | Range `0.5` to `2.0` |
| `gamepad.profile` | `'standard' \| 'xbox' \| 'playstation' \| 'custom'` | `'standard'` | Mapping preset identifier |
| `gamepad.steerDeadzone` | `number` | `0.10` | Range `0.00` to `0.25` |
| `gamepad.triggerDeadzone` | `number` | `0.05` | Range `0.00` to `0.20` |
| `gamepad.bindings` | `object` | Standard Gamepad indices | `{ steerAxis, throttleBtn, brakeBtn, handbrakeBtn, resetBtn }` |
| `graphics.quality` | `'low' \| 'medium' \| 'high'` | `'medium'` | Controls postprocessing, shadows, pixel ratio |

## 3. Physics & Collision Contracts

- **Fixed timestep:** `120 Hz` (`1 / 120` s) inside `createStepper.js` with render interpolation.
- **Current tuning reference (do not alter blindly):**
  - `brakeMu = 1.6` (tuning value, not claimed as real F1 telemetry)
  - Documented Phase 2/2.5 benchmarks: 0-100 km/h ~2.8 s; 195-0 km/h braking ~66 m.
- **Collision rule (Phase 3):** Use `cannon-es` primitive shapes (`Box` barriers / ground planes) for track walls. Do not assume `Trimesh` wall collision reliably stops a box chassis.
- **Reset invariant:** Resetting the vehicle must restore valid transform, zero linear/angular velocity, clear active inputs, and preserve valid race/checkpoint state (no skipped checkpoints).

## 4. Checkpoint & Lap State Contract (Phase 3-4)

| Field | Type | Purpose |
|---|---|---|
| `circuitId` | `string` | Fictional circuit identifier (e.g., `circuit_01`) |
| `currentLap` | `number` | 1-indexed active lap counter |
| `totalLaps` | `number` | Target laps for session |
| `nextCheckpointIndex` | `number` | Required next gate index (strict order enforcement) |
| `lapStartTimeMs` | `number` | Monotonic simulation time when current lap started |
| `lapValid` | `boolean` | False if car goes off-track beyond tolerance or skips gate |
| `completedLaps` | `Array<{ lap, timeMs, valid }>` | Completed lap records for HUD and results screen |

## 5. Verification & Evidence Categories

Keep these three categories strictly separate in every phase report:
1. **Automated unit/integration tests:** `npm test` (Node test runner).
2. **Simulated/headless browser tests:** `npm run test:browser` (or `python test/browser.py` on Windows).
3. **Real-device manual tests:** Physical Android phone/tablet, physical laptop/PC keyboard/touch, physical USB/Bluetooth gamepad.

*Note on Phase 2.6 baseline:* `docs/APEX_RACING_PHASE2_6.md` reports `19/19` unit tests, passing build, and `67/67` browser tests. Re-verify independently before citing as newly verified.

## 6. Security & Licensing Rules

- No secrets or API keys required (pure client-side bundle).
- Never embed official Formula 1 trademarks, real driver/team names, or unlicensed 3D assets/textures.
- Maintain third-party license notices for npm dependencies (`three`, `cannon-es`, `nipplejs`, `postprocessing`, `vite`) before public release (Phase 8).
