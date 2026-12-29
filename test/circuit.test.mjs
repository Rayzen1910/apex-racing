import test from 'node:test'
import assert from 'node:assert/strict'
import { createCircuitData, TRACK_SCALE, TRACK_CONFIG } from '../src/tracks/circuitData.js'
import { createCircuitPhysics } from '../src/tracks/circuitPhysics.js'
import { createLapTracker } from '../src/race/lapTracker.js'
import { createWorld } from '../src/physics/createWorld.js'

test('circuitData generates a closed loop with valid dimensions and start point', () => {
  const circuit = createCircuitData()
  assert.ok(circuit.points.length >= 100, 'circuit should have >= 100 samples')
  assert.ok(circuit.length > 800, 'circuit length should be > 800m')
  assert.equal(circuit.width, 18)
  assert.ok(circuit.barrierOffset > circuit.kerbOffset)
  assert.ok(circuit.kerbOffset > circuit.halfWidth)

  const first = circuit.points[0]
  const last = circuit.points[circuit.points.length - 1]
  const gap = Math.hypot(first.x - last.x, first.z - last.z)
  assert.ok(gap < 30, `loop closure gap should be reasonable, got ${gap.toFixed(1)}`)

  assert.equal(circuit.start.x, first.x)
  assert.equal(circuit.start.z, first.z)
  assert.ok(Number.isFinite(circuit.start.yaw))
})

test('circuitData generates left and right barrier segments with no zero lengths', () => {
  const circuit = createCircuitData()
  assert.equal(circuit.segments.length, circuit.points.length * 2)
  for (const seg of circuit.segments) {
    assert.ok(seg.side === -1 || seg.side === 1)
    assert.ok(seg.halfX > 0 && seg.halfY > 0 && seg.halfZ > 0)
    assert.ok(Number.isFinite(seg.x) && Number.isFinite(seg.z) && Number.isFinite(seg.yaw))
  }
})

test('circuitPhysics adds ground and primitive Box barriers and cleans them up', () => {
  const world = createWorld()
  const circuit = createCircuitData()
  const physics = createCircuitPhysics(world, circuit)
  assert.equal(world.bodies.length, 1 + circuit.segments.length)
  assert.equal(physics.barriers.length, circuit.segments.length)

  physics.destroy()
  assert.equal(world.bodies.length, 0)
})

test('lapTracker rejects skipped checkpoints and completes valid laps', () => {
  const circuit = createCircuitData()
  const tracker = createLapTracker(circuit.checkpoints)
  const cps = circuit.checkpoints

  const cross = (cp, dt = 1) => {
    tracker.seed(cp.x - cp.tx * 2, cp.z - cp.tz * 2)
    return tracker.step(cp.x + cp.tx * 2, cp.z + cp.tz * 2, dt)
  }

  // Try crossing start/finish immediately without checkpoints -> must NOT complete lap
  let state = cross(cps[0], 5)
  assert.equal(state.lap, 1)
  assert.equal(state.lapJustCompleted, false)
  assert.equal(state.bestLapTime, null)

  // Try skipping checkpoint 1 and crossing checkpoint 2 -> must NOT advance
  state = cross(cps[2], 5)
  assert.equal(state.checkpointsPassed, 0)
  assert.equal(state.nextCheckpoint, 1)

  // Now cross all intermediate checkpoints in order
  for (let i = 1; i < cps.length; i++) {
    state = cross(cps[i], 10)
    assert.equal(state.checkpointsPassed, i)
  }

  // Cross start/finish -> completes lap 1
  state = cross(cps[0], 10)
  assert.equal(state.lapJustCompleted, true)
  assert.equal(state.lap, 2)
  assert.ok(state.lastLapTime > 0)
  assert.equal(state.bestLapTime, state.lastLapTime)
  assert.equal(state.checkpointsPassed, 0)

  // Soft reset clears active timer and checkpoints but keeps lap and bestLapTime
  const best = state.bestLapTime
  tracker.reset(false)
  assert.equal(tracker.state.currentLapTime, 0)
  assert.equal(tracker.state.checkpointsPassed, 0)
  assert.equal(tracker.state.nextCheckpoint, 1)
  assert.equal(tracker.state.lap, 2)
  assert.equal(tracker.state.bestLapTime, best)
})

test('circuitData scales track geometry 2x while preserving realistic track width and 240 samples', () => {
  assert.equal(TRACK_SCALE, 2.0)
  assert.equal(TRACK_CONFIG.samples, 240)

  const scaled = createCircuitData()
  const base = createCircuitData({ scale: 1.0 })

  assert.equal(scaled.points.length, 240)
  assert.equal(scaled.width, 18)
  assert.equal(scaled.cfg.kerbWidth, 1.2)
  assert.equal(scaled.cfg.runoffWidth, 5.0)
  assert.ok(scaled.length > 2000, `2x track length should exceed 2000m, got ${scaled.length.toFixed(1)}`)
  assert.ok(Math.abs(scaled.length - base.length * 2.0) < 1e-3, '2x circuit length must double 1x baseline')
  assert.ok(Math.abs(scaled.start.x - base.start.x * 2.0) < 1e-6)
  assert.ok(Math.abs(scaled.start.z - base.start.z * 2.0) < 1e-6)
})
