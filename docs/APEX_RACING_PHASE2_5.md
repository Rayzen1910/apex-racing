# Phase 2.5: handling, mobile controls, input

## Files
**Created:** src/ui/TouchControls.js, test/input.test.mjs, test/browser.py, docs/APEX_RACING_PHASE2_5.md
**Modified:** src/controls/{createInput,createJoystick}.js, src/vehicles/{FormulaCar,config}.js, src/ui/Hud.js, src/rendering/ChaseCamera.js, src/main.js, index.html

Physics runs at a fixed 120 Hz. Current test results and limitations are in APEX_RACING_PHASE2_6.md.

## Input architecture
Keyboard and touch sources each fill a frame `{steer -1..1 (+ right), throttle 0..1, brake 0..1, handbrake, reset}`. `createInput` merges them (strongest pedal wins, steering adds) and records the last one used. The one vehicle controller does all smoothing. Touch: nipplejs steering (8% deadzone, 1.4 curve), pointer-captured Gas and Brake, Reset. Detection and release behavior were revised in Phase 2.6 (see APEX_RACING_PHASE2_6.md). Keyboard pedals are 0 or 1, ramped by the car.

## Braking investigation
Phase 2: 195 to 0 km/h in 1.46 s and 42 m. Average deceleration v²/2d = 54.2²/(2×41.9) = 35 m/s² (3.6 g).

Causes:
1. Brake force was a flat 30 kN at any speed: 30000/800 = 37.5 m/s² (3.8 g), plus drag.
2. It ignored load. 30 kN is 3.8 times the car's weight, against about 2.1 times weight plus downforce at 195 km/h.
3. cannon-es weights longitudinal impulse by 0.5 in its tire limit and only enforces that limit when there is side impulse, so straight-line braking was effectively uncapped by grip.

Change: `brake force = pedal × min(30 kN, 1.6 × (m·g + 2.2·v²))`. The 1.6 is a design choice, not tire data.
Prediction: a = 15.7 + 0.0055·v², giving d = ln(1 + 0.0055·54.2²/15.7)/(2×0.0055) = 64 m, plus the pedal ramp.
Measured: **2.59 s, 66 m** (about 2.3 g average).
No reliable Formula 1 reference data was used, so this is not a claim of realism. If it feels weak, raise `brakeMu`.

## Other handling changes
| Item | Before | After |
|---|---|---|
| Steering smoothing | wheel angle limited to 1.2 rad/s; near-instant full lock at speed | normalized input ramps 4/s (2.5/s at speed), returns 6/s |
| Throttle | ramp 4/s both ways | up 4/s, release 8/s |
| Brake pedal | 6/s both ways | up 5/s, release 10/s |
| Handbrake | none | Space, rear wheels, below 30 km/h only (avoids high-speed spins) |

Tire grip, suspension, downforce, power and speed-sensitive steering lock are unchanged; no test showed a reason to change them. There is no touch handbrake.

## Test results
- `npm test`: 16/16 (8 existing physics, 8 input).
- 0-100 km/h 2.8 s (unchanged). Both-direction steering symmetric. Stayed upright through rapid left-right input and braking while turning.
- Production build: 804 kB (242 kB gzipped).
- Headless Chromium (`python3 test/browser.py`): keyboard, plus touch at 390×844, 844×390 and 320×568: stick with Gas together, half stick 0.44, full 1.00, release to neutral, brake, touch cancel, reset, no page scroll, no console errors.

**Not tested automatically:** real Android touch and browser gestures, rotating a real device mid-press, Windows touch laptops, gamepad (not implemented), handling feel, real frame rate.

## Known bugs and limits
- No reverse gear.
- Marker posts have no collision; wheels collide through axle boxes.
- Keyboard steering remains on/off, only smoothed.
- Gears are simulated; no visual wheel lock-up.

## Performance
One animation loop; listeners are registered once. HUD writes only changed values and the debug text updates at 10 Hz. Input frames are reused; cannon-es still allocates internally each step. Touch controls are DOM elements and add no 3D draw calls. No real-device FPS has been measured.

## Manual testing
1. `npm install && npm run dev`.
2. PC: open the local URL. Hold W to top speed, tap A/D, brake with S, try Space when nearly stopped, press R.
3. Phone on the same Wi-Fi: open the network URL. Steer with the left thumb while holding Gas; slide off a button and lift; rotate the phone; switch apps and return.
4. Note whether steering feels slow or twitchy and braking weak or strong (`src/vehicles/config.js`).
