import test from 'node:test'
import assert from 'node:assert/strict'
import { createCircuitData } from '../src/tracks/circuitData.js'
import { createRaceSession, createOffTrackChecker, RACE_PHASES } from '../src/race/raceSession.js'

const circuit = createCircuitData()
const cps = circuit.checkpoints

function crossCheckpoint(session, cp, dt = 1) {
  session.seed(cp.x - cp.tx * 2, cp.z - cp.tz * 2)
  return session.step(cp.x + cp.tx * 2, cp.z + cp.tz * 2, dt)
}

function driveCompleteLap(session, lapDt = 5, { offTrackAt = null } = {}) {
  for (let i = 1; i < cps.length; i++) {
    crossCheckpoint(session, cps[i], lapDt)
    if (offTrackAt === i) session.markOffTrack()
  }
  return crossCheckpoint(session, cps[0], lapDt)
}

test('raceSession starts in countdown, gates driving until GO, then enters running', () => {
  const session = createRaceSession(cps, { totalLaps: 3, countdownSeconds: 3, goFlashSeconds: 0.8 })
  assert.equal(session.state.phase, RACE_PHASES.COUNTDOWN)
  assert.equal(session.state.countdownDisplay, '3')
  assert.equal(session.state.isDrivingAllowed, false)
  assert.equal(session.state.modeLabel, 'TIME TRIAL')
  assert.equal(session.state.positionLabel, 'P1/1')

  // Step 1.1s -> display '2', still gated, totalTime still 0
  session.step(cps[0].x, cps[0].z, 1.1)
  assert.equal(session.state.phase, RACE_PHASES.COUNTDOWN)
  assert.equal(session.state.countdownDisplay, '2')
  assert.equal(session.state.isDrivingAllowed, false)
  assert.equal(session.state.totalTime, 0)

  // Step 1.1s -> display '1'
  session.step(cps[0].x, cps[0].z, 1.1)
  assert.equal(session.state.countdownDisplay, '1')
  assert.equal(session.state.isDrivingAllowed, false)

  // Step 0.9s -> crosses 0 -> RUNNING with GO flash
  session.step(cps[0].x, cps[0].z, 0.9)
  assert.equal(session.state.phase, RACE_PHASES.RUNNING)
  assert.equal(session.state.countdownDisplay, 'GO')
  assert.equal(session.state.isDrivingAllowed, true)

  // Step 1.0s -> GO flash clears
  session.step(cps[0].x, cps[0].z, 1.0)
  assert.equal(session.state.countdownDisplay, '')
  assert.equal(session.state.totalTime, 1.0)
})

test('pause and resume freeze timers and preserve prior phase', () => {
  const session = createRaceSession(cps, { countdownSeconds: 3 })
  assert.equal(session.pause(), true)
  assert.equal(session.state.phase, RACE_PHASES.PAUSED)
  assert.equal(session.state.isDrivingAllowed, false)
  session.step(cps[0].x, cps[0].z, 5)
  assert.equal(session.state.countdownRemaining, 3)

  assert.equal(session.resume(), true)
  assert.equal(session.state.phase, RACE_PHASES.COUNTDOWN)
  assert.equal(session.state.isDrivingAllowed, false)

  // Advance to running
  session.step(cps[0].x, cps[0].z, 3)
  assert.equal(session.state.phase, RACE_PHASES.RUNNING)

  assert.equal(session.togglePause(), true)
  assert.equal(session.state.phase, RACE_PHASES.PAUSED)
  assert.equal(session.state.isDrivingAllowed, false)
  session.step(cps[0].x, cps[0].z, 10)
  assert.equal(session.state.totalTime, 0)

  assert.equal(session.togglePause(), true)
  assert.equal(session.state.phase, RACE_PHASES.RUNNING)
  assert.equal(session.state.isDrivingAllowed, true)
})

test('raceSession rejects skipped checkpoints and invalidates off-track laps for bestLap', () => {
  const session = createRaceSession(cps, { totalLaps: 3, countdownSeconds: 0 })

  // Attempt start/finish immediately -> ignored
  crossCheckpoint(session, cps[0], 5)
  assert.equal(session.state.completedLaps.length, 0)
  assert.equal(session.state.currentLap, 1)

  // Attempt skipping checkpoint 1 -> does not advance
  crossCheckpoint(session, cps[2], 5)
  assert.equal(session.state.checkpointsPassed, 0)
  assert.equal(session.state.nextCheckpoint, 1)

  // Complete Lap 1 validly (6 checkpoints * 5s = 30s + 10s above = 40s)
  driveCompleteLap(session, 5)
  assert.equal(session.state.lapJustCompleted, true)
  assert.equal(session.state.currentLap, 2)
  assert.equal(session.state.validLaps, 1)
  assert.equal(session.state.invalidLaps, 0)
  assert.equal(session.state.bestLapTime, 40)
  assert.equal(session.state.completedLaps[0].valid, true)

  // Complete Lap 2 faster (12s) but go off-track -> must NOT beat bestLapTime
  driveCompleteLap(session, 2, { offTrackAt: 2 })
  assert.equal(session.state.currentLap, 3)
  assert.equal(session.state.validLaps, 1)
  assert.equal(session.state.invalidLaps, 1)
  assert.equal(session.state.bestLapTime, 40)
  assert.equal(session.state.completedLaps[1].valid, false)
  assert.equal(session.state.completedLaps[1].offTrack, true)

  // Complete Lap 3 validly (3s * 6 = 18s) -> updates bestLapTime & finishes session
  driveCompleteLap(session, 3)
  assert.equal(session.state.phase, RACE_PHASES.FINISHED)
  assert.equal(session.state.isDrivingAllowed, false)
  assert.equal(session.state.validLaps, 2)
  assert.equal(session.state.invalidLaps, 1)
  assert.equal(session.state.bestLapTime, 18)
  assert.equal(session.state.completedLaps.length, 3)

  // Cannot pause once finished
  assert.equal(session.pause(), false)
  assert.equal(session.state.phase, RACE_PHASES.FINISHED)

  // Restart returns cleanly to running (countdownSeconds: 0) with fresh state
  session.restart(cps[0].x, cps[0].z)
  assert.equal(session.state.phase, RACE_PHASES.RUNNING)
  assert.equal(session.state.currentLap, 1)
  assert.equal(session.state.totalTime, 0)
  assert.equal(session.state.completedLaps.length, 0)
  assert.equal(session.state.bestLapTime, null)
  assert.equal(session.state.validLaps, 0)
  assert.equal(session.state.invalidLaps, 0)
})

test('createOffTrackChecker detects centerline vs beyond kerb width', () => {
  const isOffTrack = createOffTrackChecker(circuit)
  const p0 = circuit.points[0]
  // On centerline -> valid
  assert.equal(isOffTrack(p0.x, p0.z), false)
  // Far outside kerbOffset -> off-track
  const outDist = circuit.kerbOffset + 2.5
  assert.equal(isOffTrack(p0.x + p0.nx * outDist, p0.z + p0.nz * outDist), true)
})
