import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { createCircuitData } from '../src/tracks/circuitData.js'
import { createAiDriver } from '../src/ai/aiDriver.js'
import { buildGridSlots, DEFAULT_GRID_ROSTER } from '../src/ai/gridConfig.js'
import { createStandingsTracker } from '../src/ai/standings.js'
import { computeRivalMarkerData, projectRivalMarkerToScreen, selectClosestSameLapRivals } from '../src/ui/RivalMarkers.js'
import { computeMinimapTransform, mapPointToMinimap } from '../src/ui/Minimap.js'

const circuit = createCircuitData()

test('aiDriver emits exact unified input shape with clamped values', () => {
  const driver = createAiDriver(circuit, { pace: 0.9 })
  const p = circuit.points[0]
  const out = driver.update(
    { x: p.x + p.nx * 50, z: p.z + p.nz * 50, yaw: Math.atan2(p.tx, p.tz), speed: 95 },
    [],
    1 / 120
  )
  assert.equal(out.source, 'ai')
  assert.equal(typeof out.reset, 'boolean')
  assert.ok(out.steer >= -1 && out.steer <= 1, `steer out of range: ${out.steer}`)
  assert.ok(out.throttle >= 0 && out.throttle <= 1, `throttle out of range: ${out.throttle}`)
  assert.ok(out.brake >= 0 && out.brake <= 1, `brake out of range: ${out.brake}`)
  assert.ok(out.handbrake >= 0 && out.handbrake <= 1, `handbrake out of range: ${out.handbrake}`)
})

test('aiDriver steers right when offset left of centerline and left when offset right', () => {
  const p = circuit.points[2]
  const yaw = Math.atan2(p.tx, p.tz)

  // Left of centerline is -nx, -nz (right normal is nx, nz) -> must steer RIGHT (+1)
  const leftDriver = createAiDriver(circuit, { preferredLineOffset: 0 })
  const leftOut = leftDriver.update(
    { x: p.x - p.nx * 5, z: p.z - p.nz * 5, yaw, speed: 20 },
    [],
    1 / 120
  )
  assert.ok(leftOut.steer > 0.04, `expected right steer (>0.04), got ${leftOut.steer}`)

  // Right of centerline is +nx, +nz -> must steer LEFT (-1)
  const rightDriver = createAiDriver(circuit, { preferredLineOffset: 0 })
  const rightOut = rightDriver.update(
    { x: p.x + p.nx * 5, z: p.z + p.nz * 5, yaw, speed: 20 },
    [],
    1 / 120
  )
  assert.ok(rightOut.steer < -0.04, `expected left steer (<-0.04), got ${rightOut.steer}`)
})

test('aiDriver brakes before high-curvature corners at high speed', () => {
  const driver = createAiDriver(circuit, { pace: 0.9 })
  let slowestIdx = 0
  for (let i = 1; i < driver.targetSpeeds.length; i++) {
    if (driver.targetSpeeds[i] < driver.targetSpeeds[slowestIdx]) slowestIdx = i
  }
  const approachIdx = (slowestIdx - 3 + circuit.points.length) % circuit.points.length
  const p = circuit.points[approachIdx]
  const out = driver.update(
    { x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz), speed: 60 },
    [],
    1 / 120
  )
  assert.ok(out.brake > 0, `expected braking > 0 approaching corner, got ${out.brake}`)
  assert.equal(out.throttle, 0)
})

test('aiDriver applies lateral avoidance offset when a rival is directly ahead', () => {
  const p = circuit.points[2]
  const yaw = Math.atan2(p.tx, p.tz)
  const rivalAheadRight = [{ x: p.x + p.tx * 8 + p.nx * 0.5, z: p.z + p.tz * 8 + p.nz * 0.5 }]
  const rivalAheadLeft = [{ x: p.x + p.tx * 8 - p.nx * 0.5, z: p.z + p.tz * 8 - p.nz * 0.5 }]

  const dLeft = createAiDriver(circuit, { preferredLineOffset: 0 })
  const dRight = createAiDriver(circuit, { preferredLineOffset: 0 })
  let outAvoidRight, outAvoidLeft
  for (let i = 0; i < 60; i++) {
    outAvoidLeft = dLeft.update({ x: p.x, z: p.z, yaw, speed: 25 }, rivalAheadRight, 1 / 60)
    outAvoidRight = dRight.update({ x: p.x, z: p.z, yaw, speed: 25 }, rivalAheadLeft, 1 / 60)
  }
  assert.ok(outAvoidLeft.steer < outAvoidRight.steer, 'should steer left when rival is slightly right, and right when slightly left')
})

test('aiDriver emits reset once after prolonged stall for safe stuck recovery', () => {
  const driver = createAiDriver(circuit, { stuckTimeout: 2.0, stuckSpeedThreshold: 1.0 })
  const p = circuit.points[0]
  const pose = { x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz), speed: 0.1 }

  let resetCount = 0
  for (let i = 0; i < 20; i++) {
    const out = driver.update(pose, [], 0.1)
    if (out.reset) resetCount++
  }
  assert.equal(resetCount, 1, 'should emit reset exactly once at timeout')

  const after = driver.update(pose, [], 0.1)
  assert.equal(after.reset, false, 'should not spam reset on subsequent tick')
})

test('buildGridSlots creates 12 staggered 2-by-2 non-overlapping on-track slots with player on start line', () => {
  assert.equal(DEFAULT_GRID_ROSTER.length, 12)
  const codes = new Set()
  const numbers = new Set()
  for (const r of DEFAULT_GRID_ROSTER) {
    assert.ok(typeof r.code === 'string' && r.code.length === 3, `bad code for ${r.id}`)
    assert.ok(Number.isInteger(r.number) && r.number > 0, `bad number for ${r.id}`)
    assert.equal(codes.has(r.code), false, `duplicate code ${r.code}`)
    assert.equal(numbers.has(r.number), false, `duplicate number ${r.number}`)
    codes.add(r.code)
    numbers.add(r.number)
  }

  const slots = buildGridSlots(circuit, DEFAULT_GRID_ROSTER)
  assert.equal(slots.length, 12)
  assert.equal(slots[0].isPlayer, true)
  assert.equal(slots[0].x, circuit.start.x)
  assert.equal(slots[0].z, circuit.start.z)

  for (let i = 0; i < slots.length; i++) {
    // Verify each slot sits safely inside the drivable asphalt width
    let minCenterDist = Infinity
    for (let k = 0; k < circuit.points.length; k++) {
      const p = circuit.points[k]
      const d = Math.hypot(slots[i].x - p.x, slots[i].z - p.z)
      if (d < minCenterDist) minCenterDist = d
    }
    assert.ok(minCenterDist <= circuit.halfWidth - 2.0, `slot ${i} too close to edge: ${minCenterDist.toFixed(2)}m`)

    if (i > 0) {
      // Behind start line in wrapped arc-length space and within safe straight length
      const behind = circuit.length - slots[i].s
      assert.ok(behind >= 8.0 && behind <= 70.0, `slot ${i} unexpected start distance: ${behind.toFixed(2)}m`)
    }

    for (let j = i + 1; j < slots.length; j++) {
      const dist = Math.hypot(slots[i].x - slots[j].x, slots[i].z - slots[j].z)
      assert.ok(dist >= 8.5, `slots ${i} and ${j} too close: ${dist.toFixed(2)}m`)
    }
  }
})

test('standingsTracker sorts live grid, mid-race laps, and finished cars correctly', () => {
  const slots = buildGridSlots(circuit, DEFAULT_GRID_ROSTER.slice(0, 4))
  const tracker = createStandingsTracker(circuit, slots)

  // Initial staggered grid: player at start (s=0) must be P1/4, AI behind start line must NOT wrap ahead!
  const gridStates = slots.map((s) => ({
    x: s.x,
    z: s.z,
    lap: 1,
    completedLaps: 0,
    checkpointsPassed: 0,
    finished: false,
    finishTime: Infinity,
  }))
  const sortedGrid = tracker.update(gridStates)
  assert.equal(sortedGrid[0].id, 'player')
  assert.equal(tracker.playerPosition, 1)
  assert.equal(tracker.playerPositionLabel, 'P1/4')

  // Mid-race: ai-2 is a lap ahead, ai-1 slightly ahead of player, ai-3 behind
  const p0 = circuit.points[0]
  const p5 = circuit.points[5]
  const p10 = circuit.points[10]
  const midStates = [
    { x: p5.x, z: p5.z, lap: 1, completedLaps: 0, checkpointsPassed: 1, finished: false, finishTime: Infinity }, // player
    { x: p10.x, z: p10.z, lap: 1, completedLaps: 0, checkpointsPassed: 1, finished: false, finishTime: Infinity }, // ai-1
    { x: p0.x, z: p0.z, lap: 2, completedLaps: 1, checkpointsPassed: 0, finished: false, finishTime: Infinity }, // ai-2
    { x: p0.x, z: p0.z, lap: 1, completedLaps: 0, checkpointsPassed: 0, finished: false, finishTime: Infinity }, // ai-3
  ]
  const sortedMid = tracker.update(midStates)
  assert.deepEqual(sortedMid.map((e) => e.id), ['ai-2', 'ai-1', 'player', 'ai-3'])
  assert.equal(tracker.playerPositionLabel, 'P3/4')

  // Finished: finishTime breaks ties and beats unfinished cars
  midStates[1].finished = true
  midStates[1].finishTime = 120.5
  midStates[0].finished = true
  midStates[0].finishTime = 118.2
  const sortedFin = tracker.update(midStates)
  assert.deepEqual(sortedFin.slice(0, 2).map((e) => e.id), ['player', 'ai-1'])
  assert.equal(tracker.playerPositionLabel, 'P1/4')
})

test('standingsTracker interpolates continuous sub-meter progress between spline samples and across wrap-around', () => {
  const slots = buildGridSlots(circuit, DEFAULT_GRID_ROSTER.slice(0, 2))
  const tracker = createStandingsTracker(circuit, slots)
  const p0 = circuit.points[0]
  const p1 = circuit.points[1]
  const segLen = p1.s - p0.s
  assert.ok(segLen > 5, `expected multi-meter segment, got ${segLen}`)

  let prevProgress = -Infinity
  for (const f of [0.15, 0.35, 0.55, 0.75, 0.90]) {
    const x = p0.x + (p1.x - p0.x) * f
    const z = p0.z + (p1.z - p0.z) * f
    const sorted = tracker.update([
      { x, z, lap: 1, completedLaps: 0, checkpointsPassed: 1, finished: false, finishTime: Infinity },
      { x: p0.x, z: p0.z, lap: 1, completedLaps: 0, checkpointsPassed: 1, finished: false, finishTime: Infinity },
    ])
    const player = sorted.find((e) => e.isPlayer)
    const expected = p0.s + segLen * f
    assert.ok(Math.abs(player.progress - expected) < 0.25, `fraction ${f}: got ${player.progress}, expected ~${expected}`)
    assert.ok(player.progress > prevProgress, `progress must strictly increase at ${f}`)
    if (Number.isFinite(prevProgress)) {
      const step = player.progress - prevProgress
      assert.ok(step > 0.5 && step < segLen * 0.4, `unexpected step size: ${step}`)
    }
    prevProgress = player.progress
  }

  // Wrap-around segment from last sample back to sample 0
  const last = circuit.points[circuit.points.length - 1]
  const wrapDs = (p0.s - last.s + circuit.length)
  const wx = last.x + (p0.x - last.x) * 0.5
  const wz = last.z + (p0.z - last.z) * 0.5
  const wrapSorted = tracker.update([
    { x: wx, z: wz, lap: 1, completedLaps: 0, checkpointsPassed: 0, finished: false, finishTime: Infinity },
    { x: p0.x, z: p0.z, lap: 1, completedLaps: 0, checkpointsPassed: 0, finished: false, finishTime: Infinity },
  ])
  const wrapPlayer = wrapSorted.find((e) => e.isPlayer)
  const expectedBehind = last.s + wrapDs * 0.5 - circuit.length
  assert.ok(Math.abs(wrapPlayer.progress - expectedBehind) < 0.25, `wrap got ${wrapPlayer.progress}, expected ~${expectedBehind}`)
  assert.ok(wrapPlayer.progress < 0 && wrapPlayer.progress > -wrapDs)
})

test('aiDriver lifts and scales braking smoothly when directly blocked ahead', () => {
  const p = circuit.points[2]
  const yaw = Math.atan2(p.tx, p.tz)

  const clearDriver = createAiDriver(circuit, { preferredLineOffset: 0 })
  const farBlockDriver = createAiDriver(circuit, { preferredLineOffset: 0 })
  const closeBlockDriver = createAiDriver(circuit, { preferredLineOffset: 0 })

  const rivalFar = [{ x: p.x + p.tx * 8.0, z: p.z + p.tz * 8.0 }]
  const rivalClose = [{ x: p.x + p.tx * 3.0, z: p.z + p.tz * 3.0 }]

  const clearOut = clearDriver.update({ x: p.x, z: p.z, yaw, speed: 30 }, [], 1 / 120)
  const farOut = farBlockDriver.update({ x: p.x, z: p.z, yaw, speed: 30 }, rivalFar, 1 / 120)
  const closeOut = closeBlockDriver.update({ x: p.x, z: p.z, yaw, speed: 30 }, rivalClose, 1 / 120)

  assert.equal(clearOut.brake, 0)
  assert.ok(farOut.brake > 0, `expected braking when rival 8m ahead, got ${farOut.brake}`)
  assert.ok(closeOut.brake > farOut.brake, `closer rival should brake harder: ${closeOut.brake} vs ${farOut.brake}`)
  assert.ok(closeOut.throttle < clearOut.throttle, 'should lift throttle when blocked ahead')
  assert.equal(closeOut.throttle, 0, 'close forward block should cut throttle completely')
})

test('aiDriver avoids side-by-side rivals instead of steering into them', () => {
  const p = circuit.points[2]
  const yaw = Math.atan2(p.tx, p.tz)
  // Rival right beside AI (ahead=0, right=+2.5m)
  const rivalRight = [{ x: p.x + p.nx * 2.5, z: p.z + p.nz * 2.5 }]
  // Rival left beside AI (ahead=-1.5m, left=-2.5m)
  const rivalLeft = [{ x: p.x - p.tx * 1.5 - p.nx * 2.5, z: p.z - p.tz * 1.5 - p.nz * 2.5 }]

  const dAvoidRight = createAiDriver(circuit, { preferredLineOffset: 0, launchHoldDuration: 0 })
  const dAvoidLeft = createAiDriver(circuit, { preferredLineOffset: 0, launchHoldDuration: 0 })
  let outRight, outLeft
  for (let i = 0; i < 60; i++) {
    outRight = dAvoidRight.update({ x: p.x, z: p.z, yaw, speed: 25 }, rivalRight, 1 / 60)
    outLeft = dAvoidLeft.update({ x: p.x, z: p.z, yaw, speed: 25 }, rivalLeft, 1 / 60)
  }
  assert.ok(outRight.steer < -0.02, `expected left steer away from right-side rival, got ${outRight.steer}`)
  assert.ok(outLeft.steer > 0.02, `expected right steer away from left-side rival, got ${outLeft.steer}`)
})

test('ai grid slots and preferred launch lines maintain safe clearance for all 11 AI', () => {
  const slots = buildGridSlots(circuit, DEFAULT_GRID_ROSTER)
  const aiSlots = slots.filter((s) => !s.isPlayer)
  assert.equal(aiSlots.length, 11)

  // Every preferred line stays cleanly inside asphalt width with balanced pace spread.
  let minPace = Infinity
  let maxPace = -Infinity
  for (let i = 0; i < aiSlots.length; i++) {
    const { pace, preferredLineOffset } = aiSlots[i].aiConfig
    assert.ok(Math.abs(preferredLineOffset) <= circuit.halfWidth - 2.5, `unsafe line offset for ${aiSlots[i].id}: ${preferredLineOffset}`)
    if (pace < minPace) minPace = pace
    if (pace > maxPace) maxPace = pace
    if (i > 0) {
      const prevOff = aiSlots[i - 1].aiConfig.preferredLineOffset
      assert.ok(Math.abs(preferredLineOffset - prevOff) >= 3.0, `consecutive slots ${aiSlots[i - 1].id}/${aiSlots[i].id} share line: ${prevOff} vs ${preferredLineOffset}`)
    }
  }
  assert.ok(maxPace - minPace >= 0.2, `pace spread too tight: ${minPace}..${maxPace}`)

  // Staggered 2-by-2 row spacing ensures every pair of slots has >= 9.0m separation.
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const dist = Math.hypot(slots[i].x - slots[j].x, slots[i].z - slots[j].z)
      assert.ok(dist >= 9.0, `slots ${i} and ${j} closer than 9.0m: ${dist.toFixed(2)}m`)
    }
  }
})

test('rivalMarkers prioritizes closest 5 same-lap rivals when more than 5 compete', () => {
  const player = { id: 'player', isPlayer: true, lap: 2, progress: 1000 }
  const standings = [
    player,
    { id: 'ai-1', isPlayer: false, lap: 2, progress: 1180 }, // 180m
    { id: 'ai-2', isPlayer: false, lap: 2, progress: 985 },  // 15m
    { id: 'ai-3', isPlayer: false, lap: 1, progress: 1001 }, // diff lap (must exclude)
    { id: 'ai-4', isPlayer: false, lap: 2, progress: 1040 }, // 40m
    { id: 'ai-5', isPlayer: false, lap: 2, progress: 910 },  // 90m
    { id: 'ai-6', isPlayer: false, lap: 2, progress: 1008 }, // 8m
    { id: 'ai-7', isPlayer: false, lap: 2, progress: 1025 }, // 25m
    { id: 'ai-8', isPlayer: false, lap: 2, progress: 860 },  // 140m
    { id: 'ai-9', isPlayer: false, lap: 3, progress: 999 },  // diff lap (must exclude)
    { id: 'ai-10', isPlayer: false, lap: 2, progress: 1260 }, // 260m
    { id: 'ai-11', isPlayer: false, lap: 2, progress: 968 }, // 32m
  ]
  const picks = selectClosestSameLapRivals(player, standings, 5)
  assert.deepEqual(picks.map((p) => p.id), ['ai-6', 'ai-2', 'ai-7', 'ai-11', 'ai-4'])
})

test('rivalMarkers strictly hides rivals on a different lap and formats same-lap distance', () => {
  const playerLap3 = { id: 'player', isPlayer: true, lap: 3, progress: 5100 }
  const rivalAheadSameLap = { id: 'ai-1', isPlayer: false, lap: 3, progress: 5142.4 }
  const rivalBehindSameLap = { id: 'ai-2', isPlayer: false, lap: 3, progress: 5065.1 }
  const rivalLapped = { id: 'ai-3', isPlayer: false, lap: 2, progress: 4980 }
  const rivalLapAhead = { id: 'ai-1', isPlayer: false, lap: 4, progress: 7300 }

  const out = {}
  computeRivalMarkerData(playerLap3, rivalAheadSameLap, out)
  assert.equal(out.visible, true)
  assert.equal(out.ahead, true)
  assert.equal(out.distanceMeters, 42)
  assert.equal(out.label, '^ 42m')

  computeRivalMarkerData(playerLap3, rivalBehindSameLap, out)
  assert.equal(out.visible, true)
  assert.equal(out.ahead, false)
  assert.equal(out.distanceMeters, 35)
  assert.equal(out.label, 'v 35m')

  // Strictly hidden when rival.lap !== player.lap or for player itself
  assert.equal(computeRivalMarkerData(playerLap3, rivalLapped, out).visible, false)
  assert.equal(computeRivalMarkerData(playerLap3, rivalLapAhead, out).visible, false)
  assert.equal(computeRivalMarkerData(playerLap3, playerLap3, out).visible, false)
})

test('rivalMarkers projects ahead cars on-screen and clamps behind cars to bottom edge', () => {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.2, 2400)
  camera.position.set(0, 2.5, -10)
  camera.lookAt(0, 1, 10)
  camera.updateMatrixWorld()

  const ahead = projectRivalMarkerToScreen(0, 1.5, 25, camera, 1280, 720)
  assert.equal(ahead.onScreen, true)
  assert.equal(ahead.inFront, true)
  assert.ok(ahead.x > 400 && ahead.x < 880)

  const behind = projectRivalMarkerToScreen(6, 1.5, -40, camera, 1280, 720)
  assert.equal(behind.onScreen, false)
  assert.equal(behind.inFront, false)
  assert.ok(behind.y >= 720 - 50)
})

test('minimap transform keeps all scaled circuit points inside canvas bounds', () => {
  const tx = computeMinimapTransform(circuit.points, 140, 140, 14)
  const pt = { x: 0, y: 0 }
  for (let i = 0; i < circuit.points.length; i++) {
    mapPointToMinimap(circuit.points[i].x, circuit.points[i].z, tx, pt)
    assert.ok(pt.x >= 13 && pt.x <= 127, `x out of padded bounds: ${pt.x}`)
    assert.ok(pt.y >= 13 && pt.y <= 127, `y out of padded bounds: ${pt.y}`)
  }
})
