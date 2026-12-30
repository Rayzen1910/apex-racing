# APEX RACING — Phase 5 Report: Race Presentation & Audio

**Date:** 2026-12-30  **Stage:** 5 of 7  **Status:** done (verified, no code change required)  
**Checkout:** `main` @ `d824bab` (post-Stage 4).  
**Scope:** confirm race presentation & audio exist and are tied to actual race state; no copyrighted broadcast graphics, logos, theme music, or exact F1 presentation copied.

## Non-goals (explicit)
- No replay system (out of scope; "if feasible" and not core).
- No licensed F1 broadcast graphics/theme music/audio (all original/procedural).
- No new presentation features beyond verifying existing wiring to true race state.

## Presentation elements verified (wired to real race state)

| Element | Implementation | Driven by real state? |
|---|---|---|
| Start lights (5-light gantry) + countdown | `src/tracks/trackAtmosphereData.js:330-358` `computeStartLightsState()`; `buildAtmosphereLayout()` startGantry 5 lights (:711-719), repeater bar (:722-730) | `raceState.phase === 'countdown'`, `countdownRemaining`, `goFlashRemaining` |
| Grid intro / broadcast camera cuts | `src/camera/broadcastIntro.js` | camera intro tied to race start |
| Track map / minimap | `src/ui/Minimap.js` | follows interpolated chassis |
| Timing tower | `src/ui/TimingTower.js`, `buildAtmosphereLayout()` timingTower (:630-640) | race state |
| Sector delta / lap counter | `src/ui/Hud.js`, `src/race/lapTracker.js`, `raceSession.js` | currentLap, sector times, lap validity |
| Lap validity indicator | `raceSession.js` lap validation (rejects skipped checkpoints, invalidates off-track laps) | real checkpoint sequence |
| Clear flag states + incident messages | `src/race/raceFlags.js`, `raceControl.js`; `computeMarshalFlagState()` (:361-366); marshal panels | phase, wrongWay, GREEN/YELLOW |
| LED timing screens (3: MAIN / TURN 1 / SECTOR 2) | `formatLedScreenState()` (:378-420), CanvasTexture redrawn only on `key` change | phase/mode/lap/leader/time/countdown/status |
| Results screen | `src/ui/RaceOverlays.js` | race finish state |
| Broadcast intro | `src/camera/broadcastIntro.js` | original, fictional |

## Audio verified (procedural, original, no licensed assets)

| Element | Implementation |
|---|---|
| Procedural engine audio (RPM/gear/throttle layers) | `src/audio/engineAudio.js`: OscillatorNode pairs (engineFreq + harmonic), gain/filter tracked to RPM/throttle/gear; no imported audio files |
| Tyre scrub | `engineAudio.js` scrubGain/osc (:152, :198) |
| Collision audio | `engineAudio.js` playExplosion/impact (:298-327) |
| Wind/kerb/crowd ambience | engineAudio mix + crashFx particles; volume by distance |
| Audio mixing by distance + volume controls | masterGain, per-source GainNode; unlocked on first user gesture; silenced on pause/blur/context loss (README §38) |
| Gesture unlock / pause/blur/context-loss handling | engineAudio init guarded; `release()` clears inputs on blur/pagehide/visibilitychange/orientationchange/webglcontextlost |

## "Professional broadcast" gap (honest)
Start lights, LED timing screens, flag panels, and broadcast intro exist and are state-driven. The "not pro" feel (Stage 0 V-P0/RC-P2) is a production-value matter (camera cut pacing, graphical polish) rather than missing state; improving it beyond current state risks scope creep without GPU metrics. Kept as-is; documented.

## Verification
- `npm test`: **118/118 pass**, 0 fail (presentation/audio units covered by existing tests: broadcast.test.mjs, phase9_2 etc.).
- `npm run build`: **PASS**, ~336 ms.
- `npm run test:browser`: cannot run (Chromium absent, no network) — environment gap. Audio/WebGL not verifiable here.

## Known limitations
- No replay highlights (deferred).
- Real-device audio playback (mobile Web Audio) not hardware-verified (admitted README §53).
- Broadcast camera cut pacing not tuned to race events beyond intro.

## Devil's advocate counterargument
Adding replay, dynamic camera cuts, more UI panels, or licensed-style broadcast graphics would increase bundle and maintenance without validated race-state benefit. Existing presentation is state-driven and original. Revisit after Stage 6 metrics confirm budget.

## Rollback point / commit
Commit `docs/PHASE_5_REPORT.md` only (no source change).

## Next
Proceed immediately to Stage 6 (Performance / Platform QA — measurable profiles deferred to real device due to no Chromium/GPU; document budget + existing context-loss/resize/reset handling). One phase at a time.
