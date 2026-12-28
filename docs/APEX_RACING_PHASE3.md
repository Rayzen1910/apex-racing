# APEX RACING - Phase 3: Circuit & Collision System

## Summary
Phase 3 upgrades APEX RACING from the flat test pad to a playable closed-loop fictional 3D Formula circuit while preserving the existing `FormulaCar`, `cannon-es` 120 Hz stepper, postprocessing composer, and Phase 2.7 unified control system (`settings.js`, `createGamepad.js`, `createInput.js`, `SettingsPanel.js`, `TouchControls.js`).

## Files Changed / Added
- `src/tracks/circuitData.js` (new): Pure-JS closed-loop Catmull-Rom spline generator (`140` uniform arc-length samples, `18 m` asphalt width, `1.2 m` kerbs, `5.0 m` gravel runoff, `6` ordered checkpoints including start/finish, and left/right Box barrier segment descriptors).
- `src/tracks/circuitPhysics.js` (new): Wide flat ground `Box` slab + primitive `Box` barrier colliders (`friction: 0.12`, `restitution: 0.12`) with `destroy()` cleanup. No Trimesh wall collision.
- `src/tracks/circuitView.js` (new): Merged ribbon `BufferGeometry` meshes (asphalt, gravel runoff, vertex-colored alternating red/white kerbs), checkered start/finish line + gantry arch, green checkpoint ground markers, and `InstancedMesh` for barriers, grandstands, light poles, and stylized low-poly trees with `dispose()` cleanup.
- `src/race/lapTracker.js` (new): 2D line-segment intersection checkpoint crossing detection with forward direction check, ordered checkpoint validation (rejects skipped checkpoints), lap time / best lap tracking, and safe soft `reset(false)`.
- `src/rendering/ChaseCamera.js` (modified): Tuned corner follow damping (`6.5`) and clamped vertical drift to reduce shake while keeping the car visible.
- `src/ui/Hud.js` (modified): Added compact `Lap`, `CP`, and `laptime` readout with existing DOM IDs preserved.
- `src/main.js` (modified): Wired circuit data, physics, view, and lap tracker; seeded start position from `circuit.start`.
- `test/circuit.test.mjs` (new): 4 unit tests covering spline closure, barrier generation, cannon-es body add/destroy lifecycle, and lap validation / reset behavior.

## Automated Verification
1. **Unit tests (`npm test`)**: **PASS** — `28/28` passed (including `4` new Phase 3 tests).
2. **Production build (`npm run build`)**: **PASS** — `vite build` succeeded in `855ms` (`dist/assets/index-gDZJCRZB.js` 799.51 kB).
3. **Headless browser tests (`.venv\Scripts\python.exe test/browser.py`)**: **64/67 passed** (exit code 1).
   - `FAIL keyboard: D turns the car the right way [0.0]` — car reached the circuit barrier after prolonged `A` turn during the test script.
   - `FAIL keyboard: moving again [{'speed': 0.0, 'thr': 100.0, 'brk': 0.0, 'steer': 0.0}]` — car was stopped against the barrier after braking without resetting between test Pad maneuvers.
   - `FAIL no console errors or warnings [['WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost']]` — same prior known headless Chromium warning.

## Real-Device Manual Test Checklist (Not Run in Headless Environment)
- [ ] Physical Android mid-range phone: frame pacing, thermal stability, touch steering + throttle comfort across full lap.
- [ ] Physical gamepad (Xbox / PlayStation / generic HID): cornering deadzone, barrier glance recovery, and reset button.
- [ ] Full manual lap completion on desktop keyboard confirming all 5 intermediate checkpoints + start/finish line increment lap cleanly.
- [ ] Attempt cutting across start/finish without checkpoints to verify rejection in live play.

## Known Limitations
- Flat circuit elevation (`y = 0`) for maximum RaycastVehicle stability; elevation changes deferred.
- No AI opponents or championship/race countdown systems yet (Phase 4+).
- Procedural placeholder geometry only; no textures or copyrighted assets.
- Real-device Android FPS and physical gamepad behavior are **not** verified by headless Chromium tests.
