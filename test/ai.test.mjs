import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { Vec3 } from 'cannon-es'
import { createCircuitData } from '../src/tracks/circuitData.js'
import { createCircuitPhysics } from '../src/tracks/circuitPhysics.js'
import { createWorld, FIXED_STEP } from '../src/physics/createWorld.js'
import { createFormulaCar } from '../src/vehicles/FormulaCar.js'
import { createLapTracker } from '../src/race/lapTracker.js'
import { DIFFICULTY_IDS } from '../src/race/gameModes.js'
import { createAiDriver, getAiDifficultyPreset, shuffleAiPacePool, createSeededRng } from '../src/ai/aiDriver.js'
import { buildGridSlots, DEFAULT_GRID_ROSTER } from '../src/ai/gridConfig.js'
import { createStandingsTracker } from '../src/ai/standings.js'
import {
  createDamageState,
  applyCollisionDamage,
  stepDamageState,
  AI_DAMAGE_CONFIG,
} from '../src/effects/crashFx.js'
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

test('aiDriver prefers overtaking at 10m and scales braking smoothly when closely blocked', () => {
  const p = circuit.points[2]
  const yaw = Math.atan2(p.tx, p.tz)

  const clearDriver = createAiDriver(circuit, { preferredLineOffset: 0, difficulty: DIFFICULTY_IDS.MEDIUM })
  const farRivalDriver = createAiDriver(circuit, { preferredLineOffset: 0, difficulty: DIFFICULTY_IDS.MEDIUM })
  const midBlockDriver = createAiDriver(circuit, { preferredLineOffset: 0, difficulty: DIFFICULTY_IDS.MEDIUM })
  const closeBlockDriver = createAiDriver(circuit, { preferredLineOffset: 0, difficulty: DIFFICULTY_IDS.MEDIUM })

  const rivalOvertake = [{ x: p.x + p.tx * 10.0, z: p.z + p.tz * 10.0 }]
  const rivalMid = [{ x: p.x + p.tx * 4.5, z: p.z + p.tz * 4.5 }]
  const rivalClose = [{ x: p.x + p.tx * 2.0, z: p.z + p.tz * 2.0 }]

  const clearOut = clearDriver.update({ x: p.x, z: p.z, yaw, speed: 30 }, [], 1 / 120)
  const overtakeOut = farRivalDriver.update({ x: p.x, z: p.z, yaw, speed: 30 }, rivalOvertake, 1 / 120)
  const midOut = midBlockDriver.update({ x: p.x, z: p.z, yaw, speed: 30 }, rivalMid, 1 / 120)
  const closeOut = closeBlockDriver.update({ x: p.x, z: p.z, yaw, speed: 30 }, rivalClose, 1 / 120)

  assert.equal(clearOut.brake, 0)
  assert.equal(overtakeOut.brake, 0, 'rival 10m ahead should trigger lane change instead of braking')
  assert.ok(overtakeOut.throttle > 0, 'rival 10m ahead should not cut throttle to 0')
  assert.ok(midOut.brake > 0, `expected braking when rival 4.5m ahead, got ${midOut.brake}`)
  assert.ok(closeOut.brake > midOut.brake, `closer rival should brake harder: ${closeOut.brake} vs ${midOut.brake}`)
  assert.ok(midOut.throttle < clearOut.throttle, 'should lift throttle when closely blocked ahead')
  assert.equal(closeOut.throttle, 0, 'bumper-close forward block should cut throttle completely')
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
  assert.ok(minPace >= 0.84 && maxPace <= 1.0, `unexpected pace range: ${minPace}..${maxPace}`)
  assert.ok(maxPace - minPace >= 0.10 && maxPace - minPace <= 0.16, `unexpected pace spread: ${minPace}..${maxPace}`)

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

test('aiDriver.setDifficulty updates preset and targetSpeeds in place with safe pace clamping', () => {
  const driver = createAiDriver(circuit, { pace: 0.98, difficulty: DIFFICULTY_IDS.EASY })
  const easySpeeds = Float32Array.from(driver.targetSpeeds)
  assert.equal(driver.cfg.difficulty, DIFFICULTY_IDS.EASY)
  assert.equal(driver.cfg.maxSpeed, getAiDifficultyPreset(DIFFICULTY_IDS.EASY).maxSpeed)

  driver.setDifficulty(DIFFICULTY_IDS.WORLD_CHAMPIONSHIP)
  assert.equal(driver.cfg.difficulty, DIFFICULTY_IDS.WORLD_CHAMPIONSHIP)
  assert.equal(driver.cfg.maxSpeed, getAiDifficultyPreset(DIFFICULTY_IDS.WORLD_CHAMPIONSHIP).maxSpeed)
  assert.ok(driver.cfg.pace <= 1.0 && driver.cfg.pace >= 0.98, `expected safe clamped pace, got ${driver.cfg.pace}`)
  assert.ok(driver.targetSpeeds[0] > easySpeeds[0], 'expected higher straight-line target speed on world_championship')

  // Invalid difficulty falls back cleanly to medium.
  driver.setDifficulty('bogus_tier')
  assert.equal(driver.cfg.difficulty, DIFFICULTY_IDS.MEDIUM)
  assert.equal(driver.cfg.maxSpeed, getAiDifficultyPreset(DIFFICULTY_IDS.MEDIUM).maxSpeed)
})

function simulateSingleAiLap(difficulty, slot) {
  const world = createWorld()
  createCircuitPhysics(world, circuit)
  const car = createFormulaCar(world)
  car.reset(circuit.start.x, circuit.start.z, circuit.start.yaw)
  const driver = createAiDriver(circuit, { ...slot.aiConfig, difficulty })
  const tracker = createLapTracker(circuit.checkpoints)
  tracker.seed(car.body.position.x, car.body.position.z)

  const fwdAxis = new Vec3(0, 0, 1)
  const fwd = new Vec3()
  let elapsed = 0
  let topSpeed = 0
  let resets = 0
  let hardHits = 0
  let lapTime = null

  car.body.addEventListener('collide', (e) => {
    const iv = Math.abs(e?.contact?.getImpactVelocityAlongNormal?.() || 0)
    if (iv > 1.0) hardHits++
  })

  for (let step = 0; step < 120 * 90; step++) {
    car.body.quaternion.vmult(fwdAxis, fwd)
    const inp = driver.update(
      { x: car.body.position.x, z: car.body.position.z, yaw: Math.atan2(fwd.x, fwd.z), speed: car.state.speed },
      [],
      FIXED_STEP
    )
    if (inp.reset) {
      resets++
      const rec = driver.getRecoveryPose(car.body.position.x, car.body.position.z)
      car.reset(rec.x, rec.z, rec.yaw)
      tracker.seed(car.body.position.x, car.body.position.z)
    } else {
      car.update(inp, FIXED_STEP)
    }
    world.step(FIXED_STEP)
    elapsed += FIXED_STEP
    if (car.state.speed > topSpeed) topSpeed = car.state.speed
    if (tracker.step(car.body.position.x, car.body.position.z, FIXED_STEP).lapJustCompleted) {
      lapTime = elapsed
      break
    }
  }
  return { lapTime, topKmh: topSpeed * 3.6, resets, hardHits }
}

test('aiDriver completes clean full laps at hard and world_championship without resets or barrier hits', () => {
  const leadAi = DEFAULT_GRID_ROSTER[1]
  const hard = simulateSingleAiLap(DIFFICULTY_IDS.HARD, leadAi)
  const wc = simulateSingleAiLap(DIFFICULTY_IDS.WORLD_CHAMPIONSHIP, leadAi)

  assert.ok(hard.lapTime !== null && hard.lapTime < 55, `hard DNF or too slow: ${hard.lapTime}`)
  assert.equal(hard.resets, 0, 'hard AI should not stall/reset')
  assert.equal(hard.hardHits, 0, 'hard AI should not hit barriers')

  assert.ok(wc.lapTime !== null && wc.lapTime < 52, `world_championship DNF or too slow: ${wc.lapTime}`)
  assert.equal(wc.resets, 0, 'world_championship AI should not stall/reset')
  assert.equal(wc.hardHits, 0, 'world_championship AI should not hit barriers')
  assert.ok(wc.lapTime < hard.lapTime, `expected WC (${wc.lapTime.toFixed(2)}s) faster than hard (${hard.lapTime.toFixed(2)}s)`)
  assert.ok(wc.topKmh > hard.topKmh, `expected WC top (${wc.topKmh.toFixed(1)}) faster than hard (${hard.topKmh.toFixed(1)})`)
})

test('aiDriver scales closing braking by speed and picks open lane instead of ramming at hard/world_championship', () => {
  const p = circuit.points[2]
  const yaw = Math.atan2(p.tx, p.tz)

  for (const [difficulty, speed] of [
    [DIFFICULTY_IDS.HARD, 68],
    [DIFFICULTY_IDS.WORLD_CHAMPIONSHIP, 82],
  ]) {
    // Slower rival 15m directly ahead with open lanes on both sides -> AI lifts/brakes & steers out.
    const slowAhead = [{ x: p.x + p.tx * 15, z: p.z + p.tz * 15, vx: p.tx * 28, vz: p.tz * 28, speed: 28 }]
    const dOpen = createAiDriver(circuit, { preferredLineOffset: 0, difficulty, launchHoldDuration: 0 })
    const outOpen = dOpen.update({ x: p.x, z: p.z, yaw, speed }, slowAhead, 1 / 60)
    assert.ok(outOpen.brake > 0, `${difficulty}: expected progressive brake closing on slow rival 15m ahead, got ${outOpen.brake}`)
    assert.ok(outOpen.throttle < 0.88, `${difficulty}: expected throttle lift below 0.88, got ${outOpen.throttle}`)

    // Boxed in: slow rival 18m ahead AND cars occupying left & right lanes -> strong lift & progressive brake.
    const boxedRivals = [
      { x: p.x + p.tx * 18, z: p.z + p.tz * 18, vx: p.tx * 30, vz: p.tz * 30, speed: 30 },
      { x: p.x + p.tx * 14 + p.nx * 3.5, z: p.z + p.tz * 14 + p.nz * 3.5, vx: p.tx * 30, vz: p.tz * 30, speed: 30 },
      { x: p.x + p.tx * 14 - p.nx * 3.5, z: p.z + p.tz * 14 - p.nz * 3.5, vx: p.tx * 30, vz: p.tz * 30, speed: 30 },
    ]
    const dBoxed = createAiDriver(circuit, { preferredLineOffset: 0, difficulty, launchHoldDuration: 0 })
    const outBoxed = dBoxed.update({ x: p.x, z: p.z, yaw, speed }, boxedRivals, 1 / 60)
    assert.ok(outBoxed.brake > 0, `${difficulty}: boxed-in AI must brake at 18m, got ${outBoxed.brake}`)
    assert.ok(outBoxed.throttle < 0.75, `${difficulty}: boxed-in AI must lift throttle, got ${outBoxed.throttle}`)
    const outBoxedCloser = createAiDriver(circuit, { preferredLineOffset: 0, difficulty, launchHoldDuration: 0 }).update(
      { x: p.x, z: p.z, yaw, speed },
      [
        { x: p.x + p.tx * 8, z: p.z + p.tz * 8, vx: p.tx * 30, vz: p.tz * 30, speed: 30 },
        { x: p.x + p.tx * 6 + p.nx * 3.5, z: p.z + p.tz * 6 + p.nz * 3.5, vx: p.tx * 30, vz: p.tz * 30, speed: 30 },
        { x: p.x + p.tx * 6 - p.nx * 3.5, z: p.z + p.tz * 6 - p.nz * 3.5, vx: p.tx * 30, vz: p.tz * 30, speed: 30 },
      ],
      1 / 60
    )
    assert.ok(outBoxedCloser.brake > outBoxed.brake, `${difficulty}: closer boxed-in rival must brake harder`)
    assert.equal(outBoxedCloser.throttle, 0, `${difficulty}: very close boxed-in rival must cut throttle to 0`)
  }

  // Open-lane selection: right side blocked by another car -> pick left; left blocked -> pick right.
  const rightOccupied = [
    { x: p.x + p.tx * 12, z: p.z + p.tz * 12, speed: 30 },
    { x: p.x + p.tx * 11 + p.nx * 3.8, z: p.z + p.tz * 11 + p.nz * 3.8, speed: 30 },
  ]
  const leftOccupied = [
    { x: p.x + p.tx * 12, z: p.z + p.tz * 12, speed: 30 },
    { x: p.x + p.tx * 11 - p.nx * 3.8, z: p.z + p.tz * 11 - p.nz * 3.8, speed: 30 },
  ]
  const dPickLeft = createAiDriver(circuit, { preferredLineOffset: 0, difficulty: DIFFICULTY_IDS.HARD, launchHoldDuration: 0 })
  const dPickRight = createAiDriver(circuit, { preferredLineOffset: 0, difficulty: DIFFICULTY_IDS.HARD, launchHoldDuration: 0 })
  let steerLeft, steerRight
  for (let i = 0; i < 40; i++) {
    steerLeft = dPickLeft.update({ x: p.x, z: p.z, yaw, speed: 55 }, rightOccupied, 1 / 60).steer
    steerRight = dPickRight.update({ x: p.x, z: p.z, yaw, speed: 55 }, leftOccupied, 1 / 60).steer
  }
  assert.ok(steerLeft < -0.02, `expected left pass when right lane occupied, got ${steerLeft}`)
  assert.ok(steerRight > 0.02, `expected right pass when left lane occupied, got ${steerRight}`)

  // Near right wall: right maxSafeOffset space is tight -> pick wider left side.
  const nearRightWall = [{ x: p.x + p.tx * 12 + p.nx * 4.0, z: p.z + p.tz * 12 + p.nz * 4.0, speed: 30 }]
  const dWall = createAiDriver(circuit, { preferredLineOffset: 3.8, difficulty: DIFFICULTY_IDS.WORLD_CHAMPIONSHIP, launchHoldDuration: 0 })
  let wallSteer
  for (let i = 0; i < 40; i++) {
    wallSteer = dWall.update({ x: p.x + p.nx * 3.8, z: p.z + p.nz * 3.8, yaw, speed: 65 }, nearRightWall, 1 / 60).steer
  }
  assert.ok(wallSteer < -0.02, `expected AI to choose wider left lane instead of squeezing right wall, got ${wallSteer}`)
})

test('aiDriver respects expanded sideBySideBlock envelope (-5.5 < ahead <= 4.5, lateral >= 3.4m)', () => {
  // Pick a straight spline sample so curve bias doesn't mask side-by-side steering checks.
  const n = circuit.points.length
  let straightIdx = 0
  let bestAbs = Infinity
  for (let i = 0; i < n; i++) {
    const p0 = circuit.points[i]
    const p1 = circuit.points[(i + 3) % n]
    const dtx = Math.abs(p1.tx - p0.tx) + Math.abs(p1.tz - p0.tz)
    if (dtx < bestAbs) {
      bestAbs = dtx
      straightIdx = i
    }
  }
  const p = circuit.points[straightIdx]
  const yaw = Math.atan2(p.tx, p.tz)

  // Rival rear-quarter behind on right (ahead = -4.5m, right = +3.1m) must block steering right.
  const rearQuarterRight = [{ x: p.x - p.tx * 4.5 + p.nx * 3.1, z: p.z - p.tz * 4.5 + p.nz * 3.1 }]
  // Rival overlapping front-left (ahead = +3.8m, left = -3.1m) must block steering left.
  const frontQuarterLeft = [{ x: p.x + p.tx * 3.8 - p.nx * 3.1, z: p.z + p.tz * 3.8 - p.nz * 3.1 }]

  const dBaseRight = createAiDriver(circuit, { preferredLineOffset: 2.5, launchHoldDuration: 0 })
  const dBaseLeft = createAiDriver(circuit, { preferredLineOffset: -2.5, launchHoldDuration: 0 })
  const dAvoidRight = createAiDriver(circuit, { preferredLineOffset: 2.5, launchHoldDuration: 0 })
  const dAvoidLeft = createAiDriver(circuit, { preferredLineOffset: -2.5, launchHoldDuration: 0 })
  let baseRight, baseLeft, outRight, outLeft
  for (let i = 0; i < 30; i++) {
    baseRight = dBaseRight.update({ x: p.x, z: p.z, yaw, speed: 45 }, [], 1 / 60)
    baseLeft = dBaseLeft.update({ x: p.x, z: p.z, yaw, speed: 45 }, [], 1 / 60)
    outRight = dAvoidRight.update({ x: p.x, z: p.z, yaw, speed: 45 }, rearQuarterRight, 1 / 60)
    outLeft = dAvoidLeft.update({ x: p.x, z: p.z, yaw, speed: 45 }, frontQuarterLeft, 1 / 60)
  }
  assert.ok(outRight.steer < 0 && outRight.steer < baseRight.steer - 0.1, `must steer left away from rear-quarter right rival, got ${outRight.steer} (base ${baseRight.steer})`)
  assert.ok(outLeft.steer > 0 && outLeft.steer > baseLeft.steer + 0.1, `must steer right away from front-quarter left rival, got ${outLeft.steer} (base ${baseLeft.steer})`)
})

test('12-car WORLD_CHAMPIONSHIP pack stays clean through Turn 1 / first 20s (no mass AI DNF pileup)', () => {
  const world = createWorld()
  createCircuitPhysics(world, circuit)
  const slots = buildGridSlots(circuit, DEFAULT_GRID_ROSTER)
  const paces = shuffleAiPacePool(11)

  const racers = []
  const FWD_AXIS = new Vec3(0, 0, 1)
  const fwd = new Vec3()

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]
    const car = createFormulaCar(world)
    car.reset(slot.x, slot.z, slot.yaw)
    const driver = createAiDriver(circuit, {
      ...(slot.aiConfig || {}),
      difficulty: DIFFICULTY_IDS.WORLD_CHAMPIONSHIP,
      pace: i === 0 ? 0.95 : paces[i - 1],
    })
    const damage = createDamageState()
    const r = { id: slot.id, slot, car, driver, damage, dnf: false, inWorld: true, removePending: false }
    car.body.addEventListener('collide', (e) => {
      if (!r.inWorld) return
      const impactSpeed = Math.abs(Number(e?.contact?.getImpactVelocityAlongNormal?.()) || 0)
      const hit = applyCollisionDamage(r.damage, impactSpeed, AI_DAMAGE_CONFIG)
      if (hit.exploded) {
        r.dnf = true
        r.removePending = true
      }
    })
    racers.push(r)
  }

  // AI must stay fast (98 m/s tier), not slowed back to 62 m/s.
  for (let i = 1; i < racers.length; i++) {
    assert.equal(racers[i].driver.cfg.maxSpeed, 98, `${racers[i].id} must not be slowed below 98 m/s`)
  }

  for (let step = 0; step < 120 * 20; step++) {
    const activeRacers = racers.filter((r) => !r.dnf && r.inWorld)
    const poses = activeRacers.map((r) => {
      r.car.body.quaternion.vmult(FWD_AXIS, fwd)
      return {
        id: r.id,
        x: r.car.body.position.x,
        z: r.car.body.position.z,
        vx: r.car.body.velocity.x,
        vz: r.car.body.velocity.z,
        yaw: Math.atan2(fwd.x, fwd.z),
        speed: r.car.state.speed,
      }
    })
    for (const r of racers) {
      if (r.removePending && r.inWorld) {
        r.car.vehicle.removeFromWorld(world)
        r.inWorld = false
        r.removePending = false
      }
      if (r.dnf) continue
      const pose = poses.find((p) => p.id === r.id)
      const rivals = poses.filter((p) => p.id !== r.id)
      const inp = r.driver.update(pose, rivals, FIXED_STEP)
      r.car.update(inp, FIXED_STEP)
      stepDamageState(r.damage, FIXED_STEP)
    }
    world.step(FIXED_STEP)
  }

  const dnfs = racers.slice(1).filter((r) => r.dnf)
  const exploded = racers.slice(1).filter((r) => r.damage.stage === 'exploded')
  const aiHealthy = racers.slice(1).filter((r) => r.damage.stage === 'healthy' && !r.dnf)

  // Cap active AI DNFs (max 3 in an 11-AI race); vast majority survive Lap 1.
  assert.ok(dnfs.length <= 3, `AI DNF cap exceeded: ${dnfs.length} DNFs`)
  assert.ok(exploded.length <= 3, `mass explosion pileup: ${exploded.length} exploded`)
  assert.ok(aiHealthy.length >= 8, `fewer than 8 of 11 AI healthy/running: ${aiHealthy.length}`)
  // Player damage / VFX path untouched: player stays healthy.
  assert.equal(racers[0].damage.stage, 'healthy', 'player should remain healthy')
})

test('createSeededRng is deterministic per seed; shuffleAiPacePool repeatable with seeded RNG', () => {
  const a = createSeededRng(0xC0FFEE)
  const b = createSeededRng(0xC0FFEE)
  for (let i = 0; i < 100; i++) {
    const v = a()
    assert.ok(v >= 0 && v < 1, `RNG value out of [0,1): ${v}`)
    assert.equal(v, b(), 'same seed must produce identical stream')
  }

  const c = createSeededRng(0x1234)
  let differs = false
  for (let i = 0; i < 100; i++) {
    if (a() !== c()) differs = true
  }
  assert.ok(differs, 'different seeds must produce different streams')

  const pool1 = shuffleAiPacePool(11, createSeededRng(42))
  const pool2 = shuffleAiPacePool(11, createSeededRng(42))
  const pool3 = shuffleAiPacePool(11, createSeededRng(43))
  assert.deepStrictEqual(pool1, pool2, 'same seed must yield identical pace order')
  assert.equal(pool1.length, 11)
  assert.ok(pool1.every((p) => p >= 0.88 && p <= 0.98), 'pace pool within expected bounds')
  assert.equal(pool3.length, 11)
})
