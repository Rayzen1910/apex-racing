# Phase 2.6: validation fixes

Vehicle physics, tuning, cannon-es, nipplejs and Three.js versions are unchanged. Physics runs at a **fixed 120 Hz** step with render interpolation.

## Changes
- **Touch detection** (`src/controls/touchMode.js`): a coarse primary pointer (phone, tablet) shows touch controls at once. Otherwise the keyboard layout stays until the screen is touched; a driving key switches back.
- **Release:** blur, page hide, tab hide and rotation clear all input and rebuild the joystick, so a lost touch-end cannot leave it busy.
- **Cleanup:** keyboard source, touch mode and touch controls have `destroy()`. HUD, resize and window release listeners live as long as the page and are added once.
- **Scrolling:** `touch-action: none` on the canvas and controls, `overscroll-behavior: none` on the page.
- **Docs:** the audit now says 120 Hz, not 60 Hz.
- **Tests:** `test/browser.py` now asserts and exits non-zero on failure; `test/touchMode.test.mjs` added.

## Automated results
| Command | Result |
|---|---|
| `npm test` | 19/19 |
| `npm run build` | succeeds |
| `npm run test:browser` | 67/67 |

Later clean-extract runs failed one reset-related check (the car had coasted to a stop, or was nosed into a wall from earlier turns); the test now starts that check from a reset position. The first browser run was 61/64: headless Chromium reported the touch-laptop setup as having a coarse primary pointer. The test now stubs `(pointer: coarse)` to false for that case only, so **laptop detection is verified against a simulated media query, not a real laptop**.

`test:browser` needs Python 3, Playwright and Chromium (`pip install playwright`, `playwright install chromium`), which are not npm dependencies. On Windows, if `python3` is not found, run `python test/browser.py`.

## Manual device tests (none done yet)
- [ ] Android Chrome: steer and Gas together, lift one finger at a time.
- [ ] Android: rotate mid-press, switch apps mid-press, pull down and pinch while driving.
- [ ] Android browser and system gestures near screen edges.
- [ ] Windows touch laptop: keyboard layout at start, touch shows controls, W hides them.
- [ ] Handling and braking feel on PC and phone.
- [ ] Frame rate on real hardware.

## Known limitations
- A device whose primary pointer is reported as fine (possibly some stylus phones) shows touch controls only after the first touch, with the keyboard help still visible.
- A tablet whose primary pointer is coarse keeps touch controls when a keyboard is attached; keys still drive.
- The touch that first reveals the controls on a laptop does not steer or accelerate.
- No reverse gear, gamepad support or touch handbrake.
- Keyboard input is on/off, smoothed by the car.
- Marker posts have no collision; wheels collide through axle boxes; no visual lock-up; gears are simulated.
