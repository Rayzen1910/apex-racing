import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AERO_CONFIG,
  createAeroState,
  evaluateAeroEffects,
} from '../src/race/aeroEffects.js'
import {
  ERS_CONFIG,
  ERS_MODES,
  createErsState,
  resetErsState,
  stepErsState,
} from '../src/race/ersSystem.js'
import {
  RACE_FLAGS,
  FLAG_CONFIG,
  FLAG_PRIORITY,
  createRaceFlagState,
  resolveFlagPriority,
  stepRaceFlags,
} from '../src/race/raceFlags.js'
import {
  ACTIVE_AERO_CONFIG,
  computeActiveAeroTarget,
  stepActiveAero,
  computeRearLedState,
} from '../src/vehicles/FormulaCarView.js'

test('aeroEffects detects straight-line slipstream within 4..26m and 2.4m lateral cutoff', () => {
  const out = createAeroState()
  const ego = { x: 0, z: 0, fx: 0, fz: 1, speed: 60, steer: 0, yawRate: 0 }

  // Too close (< 4m): ignored.
  evaluateAeroEffects(ego, [{ x: 0, z: 3.5, fx: 0, fz: 1, speed: 58 }], out)
  assert.equal(out.active, false)
  assert.equal(out.boostForce, 0)

  // Inside tow window on straight (10m ahead, dead center).
  evaluateAeroEffects(ego, [{ x: 0, z: 10, fx: 0, fz: 1, speed: 58 }], out)
  assert.equal(out.active, true)
  assert.equal(out.dirtyAirActive, false)
  assert.ok(out.boostForce > 300 && out.boostForce <= AERO_CONFIG.maxBoostForceN)
  const nearForce = out.boostForce

  // Further back within range (22m) produces weaker tow than 10m.
  evaluateAeroEffects(ego, [{ x: 0, z: 22, fx: 0, fz: 1, speed: 58 }], out)
  assert.equal(out.active, true)
  assert.ok(out.boostForce > 0 && out.boostForce < nearForce)

  // Beyond 26m cutoff: inactive.
  evaluateAeroEffects(ego, [{ x: 0, z: 26.5, fx: 0, fz: 1, speed: 58 }], out)
  assert.equal(out.active, false)
  assert.equal(out.boostForce, 0)

  // Lateral offset > 2.4m cutoff: inactive.
  evaluateAeroEffects(ego, [{ x: 2.5, z: 12, fx: 0, fz: 1, speed: 58 }], out)
  assert.equal(out.active, false)

  // Lateral offset <= 2.4m (e.g. 2.0m) still active with tapered force.
  evaluateAeroEffects(ego, [{ x: 2.0, z: 10, fx: 0, fz: 1, speed: 58 }], out)
  assert.equal(out.active, true)
  assert.ok(out.boostForce < nearForce)

  // Opposite heading ignored.
  evaluateAeroEffects(ego, [{ x: 0, z: 12, fx: 0, fz: -1, speed: 58 }], out)
  assert.equal(out.active, false)

  // High-steer corner behind rival triggers subtle dirty air indicator and trims boost.
  const cornerEgo = { x: 0, z: 0, fx: 0, fz: 1, speed: 55, steer: 0.65, yawRate: 0.45 }
  evaluateAeroEffects(cornerEgo, [{ x: 0, z: 9, fx: 0, fz: 1, speed: 54 }], out)
  assert.equal(out.active, true)
  assert.equal(out.dirtyAirActive, true)
  assert.ok(out.dirtyAir > 0 && out.dirtyAir <= AERO_CONFIG.dirtyAirMaxPenalty)
  assert.ok(out.boostForce < nearForce)

  // Above speed cap, boost safely tapers to 0.
  const fastEgo = { x: 0, z: 0, fx: 0, fz: 1, speed: AERO_CONFIG.maxSpeedMs + 2, steer: 0, yawRate: 0 }
  evaluateAeroEffects(fastEgo, [{ x: 0, z: 10, fx: 0, fz: 1, speed: 95 }], out)
  assert.equal(out.boostForce, 0)
})

test('ersSystem starts full, deploys OV down to 0% floor, enforces 10% re-arm, and regens on brake/lift', () => {
  const ers = createErsState()
  assert.equal(ers.charge, 100)
  assert.equal(ers.mode, ERS_MODES.IDLE)

  // Gated during countdown / not racing.
  stepErsState(ers, { wantOvertake: true, throttle: 1, brake: 0, speed: 60, racing: false }, 1.0)
  assert.equal(ers.charge, 100)
  assert.equal(ers.active, false)
  assert.equal(ers.boostForce, 0)

  // Deploy OV while racing.
  stepErsState(ers, { wantOvertake: true, throttle: 1, brake: 0, speed: 60, racing: true }, 1.0)
  assert.equal(ers.mode, ERS_MODES.OV)
  assert.equal(ers.active, true)
  assert.equal(ers.boostForce, ERS_CONFIG.boostForceN)
  assert.equal(ers.charge, 100 - ERS_CONFIG.drainRatePerSec)

  // Drain all the way to floor: clamps cleanly at 0% and cuts boost.
  stepErsState(ers, { wantOvertake: true, throttle: 1, brake: 0, speed: 60, racing: true }, 10.0)
  assert.equal(ers.charge, 0)
  assert.equal(ers.active, false)
  assert.equal(ers.boostForce, 0)
  assert.equal(ers.mode, ERS_MODES.IDLE)

  // Below 10% cannot re-engage OV.
  ers.charge = 9.9
  stepErsState(ers, { wantOvertake: true, throttle: 1, brake: 0, speed: 60, racing: true }, 0.2)
  assert.equal(ers.active, false)
  assert.equal(ers.boostForce, 0)

  // Regen on braking at speed.
  const beforeBrake = ers.charge
  stepErsState(ers, { wantOvertake: false, throttle: 0, brake: 1, speed: 50, racing: true }, 0.5)
  assert.equal(ers.mode, ERS_MODES.RCH)
  assert.equal(ers.harvesting, true)
  assert.ok(ers.charge > beforeBrake)

  // Regen on lift-and-coast at speed.
  const beforeLift = ers.charge
  stepErsState(ers, { wantOvertake: false, throttle: 0, brake: 0, speed: 60, racing: true }, 0.5)
  assert.equal(ers.mode, ERS_MODES.RCH)
  assert.ok(ers.charge > beforeLift)

  // Ceiling clamps strictly at 100%.
  stepErsState(ers, { wantOvertake: false, throttle: 0, brake: 1, speed: 70, racing: true }, 20.0)
  assert.equal(ers.charge, 100)
  assert.equal(ers.harvesting, false)
  assert.equal(ers.mode, ERS_MODES.IDLE)

  // Reset restores initial full state.
  ers.charge = 25
  resetErsState(ers)
  assert.equal(ers.charge, 100)
  assert.equal(ers.mode, ERS_MODES.IDLE)
})

test('raceFlags enforces priority DOUBLE_YELLOW > YELLOW > BLACK_ORANGE > BLUE > GREEN and CHECKERED', () => {
  assert.ok(FLAG_PRIORITY.DOUBLE_YELLOW > FLAG_PRIORITY.YELLOW)
  assert.ok(FLAG_PRIORITY.YELLOW > FLAG_PRIORITY.BLACK_ORANGE)
  assert.ok(FLAG_PRIORITY.BLACK_ORANGE > FLAG_PRIORITY.BLUE)
  assert.ok(FLAG_PRIORITY.BLUE > FLAG_PRIORITY.GREEN)

  assert.equal(resolveFlagPriority({ doubleYellow: true, yellow: true, blackOrange: true, blue: true, green: true }), RACE_FLAGS.DOUBLE_YELLOW)
  assert.equal(resolveFlagPriority({ yellow: true, blackOrange: true, blue: true, green: true }), RACE_FLAGS.YELLOW)
  assert.equal(resolveFlagPriority({ blackOrange: true, blue: true, green: true }), RACE_FLAGS.BLACK_ORANGE)
  assert.equal(resolveFlagPriority({ blue: true, green: true }), RACE_FLAGS.BLUE)
  assert.equal(resolveFlagPriority({ green: true }), RACE_FLAGS.GREEN)
  assert.equal(resolveFlagPriority({ checkered: true }), RACE_FLAGS.CHECKERED)
  assert.equal(resolveFlagPriority({}), RACE_FLAGS.NONE)

  // Stateful race flag lifecycle: green start -> hazard -> green clear -> final lap checkered -> finish checkered.
  const fs = createRaceFlagState()
  const baseCtx = {
    phase: 'running',
    totalTime: 0.1,
    currentLap: 1,
    totalLaps: 2,
    playerDamageStage: 'healthy',
    playerSpeed: 50,
    playerProgress: 100,
    playerLap: 1,
    playerCompletedLaps: 0,
    playerX: 0,
    playerZ: 0,
    playerFx: 0,
    playerFz: 1,
    circuitLength: 1000,
    rivals: [],
  }

  stepRaceFlags(baseCtx, fs, 0.1)
  assert.equal(fs.flag, RACE_FLAGS.GREEN)

  // Let start green flash expire.
  stepRaceFlags({ ...baseCtx, totalTime: 3.0 }, fs, FLAG_CONFIG.greenFlashSec + 0.1)
  assert.equal(fs.flag, RACE_FLAGS.NONE)

  // Rival on fire triggers DOUBLE_YELLOW even if player is also critical and lap-ahead rival closes.
  stepRaceFlags({
    ...baseCtx,
    totalTime: 10,
    playerDamageStage: 'fire',
    rivals: [
      { isPlayer: false, x: 0, z: 40, speed: 0, damageStage: 'fire', offTrack: false, lap: 1, completedLaps: 0, progress: 140 },
      { isPlayer: false, x: 0, z: -20, speed: 65, damageStage: 'healthy', offTrack: false, lap: 2, completedLaps: 1, progress: 1080 },
    ],
  }, fs, 0.016)
  assert.equal(fs.flag, RACE_FLAGS.DOUBLE_YELLOW)

  // Single slow/off-track car ahead + player critical -> YELLOW beats BLACK_ORANGE.
  stepRaceFlags({
    ...baseCtx,
    totalTime: 10,
    playerDamageStage: 'fire',
    rivals: [
      { isPlayer: false, x: 0, z: 45, speed: 8, damageStage: 'smoke', offTrack: true, lap: 1, completedLaps: 0, progress: 145 },
    ],
  }, fs, 0.016)
  assert.equal(fs.flag, RACE_FLAGS.YELLOW)

  // Clear rivals, player still critical -> BLACK_ORANGE beats BLUE.
  stepRaceFlags({
    ...baseCtx,
    totalTime: 12,
    playerDamageStage: 'fire',
    rivals: [
      { isPlayer: false, x: 0, z: -20, speed: 65, damageStage: 'healthy', offTrack: false, lap: 2, completedLaps: 1, progress: 1080 },
    ],
  }, fs, 0.016)
  assert.equal(fs.flag, RACE_FLAGS.BLACK_ORANGE)

  // Player healthy, lap-ahead rival closing behind -> BLUE.
  stepRaceFlags({
    ...baseCtx,
    totalTime: 14,
    rivals: [
      { isPlayer: false, x: 0, z: -18, speed: 68, damageStage: 'healthy', offTrack: false, lap: 2, completedLaps: 1, progress: 1082 },
    ],
  }, fs, 0.016)
  assert.equal(fs.flag, RACE_FLAGS.BLUE)

  // Hazard clears with no blue -> brief GREEN flash.
  stepRaceFlags({ ...baseCtx, totalTime: 15, rivals: [] }, fs, 0.016)
  assert.equal(fs.flag, RACE_FLAGS.GREEN)

  // Final lap with no active hazard/green -> CHECKERED.
  stepRaceFlags({ ...baseCtx, totalTime: 40, currentLap: 2, totalLaps: 2, rivals: [] }, fs, FLAG_CONFIG.greenFlashSec + 0.5)
  assert.equal(fs.flag, RACE_FLAGS.CHECKERED)

  // Finish always shows CHECKERED finish banner.
  stepRaceFlags({ ...baseCtx, phase: 'finished' }, fs, 0.016)
  assert.equal(fs.flag, RACE_FLAGS.CHECKERED)
  assert.match(fs.label, /FINISH/)
})

test('active aero flap animation and 4-6 Hz rear harvest LED helpers behave accurately', () => {
  assert.equal(computeActiveAeroTarget({ speed: 20, brake: 0, steer: 0 }), 0)
  assert.equal(computeActiveAeroTarget({ speed: 75, brake: 0, steer: 0 }), 1)
  assert.equal(computeActiveAeroTarget({ speed: 75, brake: 0.3, steer: 0 }), 0)
  assert.equal(computeActiveAeroTarget({ speed: 75, brake: 0, steer: 0.4 }), 0)
  assert.equal(computeActiveAeroTarget({ speed: 30, brake: 0, steer: 0 }, { overtakeActive: true }), 1)

  const opening = stepActiveAero(0, 1, 0.05)
  const closing = stepActiveAero(1, 0, 0.05)
  assert.ok(opening > 0 && opening < 1)
  assert.ok((1 - closing) > opening, 'closing must snap faster than opening')
  assert.ok(ACTIVE_AERO_CONFIG.rearOpenX < ACTIVE_AERO_CONFIG.rearClosedX)

  const ledOn = computeRearLedState({ harvesting: true, phaseSec: 0.02 })
  const ledOff = computeRearLedState({ harvesting: true, phaseSec: 0.14 })
  assert.ok(ledOn.blinkHz >= 4 && ledOn.blinkHz <= 6)
  assert.ok(ledOn.intensity > ledOff.intensity)

  const crit = computeRearLedState({ damageStage: 'fire', phaseSec: 0.01 })
  assert.equal(crit.critical, true)
  assert.ok(crit.blinkHz >= 4 && crit.blinkHz <= 6)
})
