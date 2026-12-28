# Phase 2: Formula vehicle controller

## Files
**Created:** src/vehicles/{config,FormulaCar,FormulaCarView}.js, src/controls/createInput.js, src/physics/createStepper.js, src/rendering/ChaseCamera.js, src/tracks/{testPad,testPadView}.js, src/race/telemetry.js, src/ui/Hud.js, test/physics.test.mjs, docs/PHASE2.md
**Modified:** src/main.js (replaces the setup check), src/physics/createWorld.js (step 1/60 to 1/120 s), index.html (HUD), package.json (`test` script), README.md

## Physics
- cannon-es RaycastVehicle, 800 kg, rear-wheel drive, fixed 120 Hz step with render interpolation.
- Engine: 650 kW, force capped at 9 kN, throttle and brake ramp in. Brakes: 30 kN, 58% front.
- Steering: rate-limited, lock shrinks with speed according to available grip.
- Grip: friction slip 2.1 front, 2.3 rear. Weight transfer comes from tire forces acting below the center of mass.
- Downforce 2.2·v² N (44% front), drag 0.9·v² N plus rolling resistance.
- Gear and RPM are a simulated 8-speed automatic; only the brief shift torque cut affects motion.
- All tunables are in src/vehicles/config.js. Values are tuned for feel, not real F1 data.

## Test results
`npm test`: 8 of 8 pass.

| Check | Measured |
|---|---|
| Rest | level, 0 km/h |
| 0-100 / 0-200 km/h | 2.8 s / 6.2 s |
| Braking 195 to 0 km/h | 1.5 s, 42 m (strong; likely to need softening) |
| Weight on rear under throttle | 62% |
| Steering left and right | symmetric, no roll-over |
| High-speed slalom | stayed upright, yaw settled |
| Barriers: end, side, angled | contained, stayed upright |
| Reset | restored |
| 30 / 60 / 144 fps stepping | same position within 1 cm |

Production build: 781 kB (235 kB gzipped). Headless Chromium with keyboard input: accelerate, steer both ways, brake and reset worked, no console errors (GPU-stall driver warnings filtered out).

## Known limits and bugs
- No reverse gear: press R if stuck against a barrier.
- Side marker posts have no collision.
- Exposed wheels collide through two simple axle boxes, not per wheel.
- No visual wheelspin or lock-up.
- Suspension movement is drawn from the latest physics step, not interpolated.
- Keyboard input is on/off, so fine steering is limited.
- Behavior has not been judged by a human driver.

## Performance
About 150-185 draw calls, mostly separate car parts and pad markers; merging them is the obvious saving. Headless software rendering ran at about 45-55 ms per frame, which says nothing about real GPUs. Phone and PC frame rates are untested.
