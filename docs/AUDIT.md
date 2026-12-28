# APEX RACING: audit, architecture and roadmap (28 Dec 2026)

## 1. Repositories
| Repo | Architecture and useful parts | License | Dependencies | Mobile risks | Three.js integration |
|---|---|---|---|---|---|
| postprocessing 6.39.6 | Composer, passes, merged effects. Use RenderPass, EffectPass, SMAA, Vignette, ToneMapping, later Bloom | Zlib | peer: three >=0.168 <0.188 | Fill rate. SSAO, DoF, god rays are too costly for phones | Composer replaces renderer.render |
| nipplejs 1.0.4 | Monorepo; only `packages/nipplejs` is the library | MIT | none installed by the app | Low. Zone needs `touch-action:none` | None: DOM input only |
| cannon-es 0.20.0 | World, bodies, broadphase, RaycastVehicle | MIT | none | CPU; trimesh tracks. Last npm change 2022 | None built in: copy positions to meshes |
| raycast-vehicle | Demo app (main.js, Vehicle.js, World.js), not a library | MIT, (c) 2026 Ian Curtis | three, cannon-es, lil-gui | about 20 MB of GLBs; large monolithic files | Already Three + cannon-es |

Licenses: MIT needs the copyright and permission notice kept in distributed copies. Zlib forbids misrepresenting authorship and altered source must be marked. Add a third-party notices file before release. The MIT file in raycast-vehicle may not cover its models or textures; confirm provenance before reusing any (none are used here). This is not legal advice.

## 2. Compatibility
- **Three.js is pinned to 0.185.1.** Latest (0.188.0) is outside postprocessing's peer range. 0.185.x is also what the reference uses.
- cannon-es `Trimesh` collides only with spheres and planes. A box chassis passes through trimesh walls: use box barriers, or add spheres to the chassis.
- Per the reference notes: rays can miss rotated `Plane` bodies, and moved static bodies need `updateAABB()`. Use boxes or a heightfield for the track.
- RaycastVehicle wheels are rays, with a simple tire model. Downforce, drag, load-sensitive grip and gears must be custom.
- Not reused from the reference: jump, boost, upright assist, tire-mark tuning, lil-gui. Ideas worth adapting: grip load cap, fixed step, inertia scaling.

## 3. Architecture
Flow each frame: controls/ai produce `{steer, throttle, brake}` -> vehicles apply forces -> physics fixed 120 Hz step -> race reads positions -> rendering interpolates -> effects draw.

| Folder | Responsibility |
|---|---|
| core | loop, game state, events |
| rendering | renderer, scene, cameras, quality tiers |
| physics | cannon world, materials, collision groups |
| vehicles | F1 controller on RaycastVehicle, visuals |
| controls | keyboard, gamepad, nipplejs, one shared input shape |
| ai | racing line, look-ahead steering, speed targets, overtaking |
| tracks | spline-defined track, barriers, checkpoints |
| race | countdown, laps, positions, results |
| ui, audio, effects, assets | HUD; Web Audio; composer; models |

AI cars use the same input shape as the player. Start with 5 opponents and measure.

## 4. Dependencies
three 0.185.1, cannon-es 0.20.0, postprocessing 6.39.6, nipplejs 1.0.4, vite 8 (dev, Node ^20.19 or >=22.12). All from npm; no repository source copied.

## 5. Tested and not tested
Tested: install (0 audit findings), production build (about 754 kB, 227 kB gzipped), headless Chromium with software WebGL: scene renders, box settles under cannon-es, joystick responds to a mouse drag.
Not tested: real Android or Windows hardware, real touch, frame rate, RaycastVehicle handling.

## 6. Roadmap
1. Formula vehicle controller and keyboard input on a flat test pad.
2. Spline track, barriers, chase camera.
3. Touch controls (steering stick, throttle and brake buttons), tested on a phone.
4. Checkpoints, laps, HUD.
5. AI opponents.
6. Effects with quality tiers, audio.
7. Performance pass (target 60 fps, floor 30 on mid-range Android), code splitting, notices file.
