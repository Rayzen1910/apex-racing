import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { createCircuitData } from '../src/tracks/circuitData.js'
import { buildGridSlots, DEFAULT_GRID_ROSTER } from '../src/ai/gridConfig.js'
import { createStandingsTracker } from '../src/ai/standings.js'
import { computeRankDelta, getContrastTextColor } from '../src/ui/TimingTower.js'
import {
  INTRO_MODES,
  INTRO_SHOT1_DURATION,
  INTRO_SHOT2_DURATION,
  INTRO_FULL_DURATION,
  INTRO_SHORT_HERO_DURATION,
  INTRO_SHORT_DURATION,
  evaluateBroadcastIntroPose,
  createBroadcastIntro,
} from '../src/camera/broadcastIntro.js'
import { BASE_FOV } from '../src/rendering/ChaseCamera.js'

const circuit = createCircuitData()

test('standings entries carry code, number, and livery primary hex color without breaking existing fields', () => {
  const slots = buildGridSlots(circuit, DEFAULT_GRID_ROSTER)
  const tracker = createStandingsTracker(circuit, slots)

  assert.equal(tracker.entries.length, 12)
  assert.equal(tracker.entries[0].code, 'APX')
  assert.equal(tracker.entries[0].number, 1)
  assert.equal(tracker.entries[0].color, '#D7263D')
  assert.equal(tracker.entries[1].code, 'VOS')
  assert.equal(tracker.entries[1].number, 7)
  assert.equal(tracker.entries[1].color, '#00A8E8')
  assert.equal(tracker.entries[2].code, 'MRT')
  assert.equal(tracker.entries[2].number, 14)
  assert.equal(tracker.entries[2].color, '#F59E0B')

  // Verify update() preserves entry object identity (zero per-frame allocation) and carries metadata
  const ref0 = tracker.entries[0]
  const refSorted = tracker.sorted
  const states = slots.map((s) => ({
    x: s.x,
    z: s.z,
    lap: 1,
    completedLaps: 0,
    checkpointsPassed: 0,
    finished: false,
    finishTime: Infinity,
  }))
  const sorted = tracker.update(states)
  assert.equal(sorted, refSorted)
  assert.equal(sorted[0], ref0)
  assert.equal(sorted[0].id, 'player')
  assert.equal(sorted[0].code, 'APX')
  assert.equal(sorted[0].number, 1)
  assert.equal(sorted[0].color, '#D7263D')

  // Verify fallback metadata derivation when code/number/livery are omitted
  const fallbackTracker = createStandingsTracker(circuit, [
    { id: 'custom-1', name: 'Alex Storm', team: 'Independent', isPlayer: true },
  ])
  assert.equal(fallbackTracker.entries[0].code, 'ALE')
  assert.equal(fallbackTracker.entries[0].number, 1)
  assert.equal(fallbackTracker.entries[0].color, '#E1062C')
})

test('TimingTower contrast ink and rank-change helpers behave accurately', () => {
  // Bright liveries need dark ink; dark/saturated crimson & violet need light ink
  assert.equal(getContrastTextColor('#E2E8F0'), '#0E1116')
  assert.equal(getContrastTextColor('#F59E0B'), '#0E1116')
  assert.equal(getContrastTextColor('#EAB308'), '#0E1116')
  assert.equal(getContrastTextColor('#84CC16'), '#0E1116')
  assert.equal(getContrastTextColor('#00A8E8'), '#0E1116')
  assert.equal(getContrastTextColor('#D7263D'), '#F3F5F8')
  assert.equal(getContrastTextColor('#8B5CF6'), '#F3F5F8')
  assert.equal(getContrastTextColor('#64748B'), '#F3F5F8')
  assert.equal(getContrastTextColor(0xf59e0b), '#0E1116')

  // Rank delta: lower rank index = overtake gain, higher index = drop
  assert.equal(computeRankDelta(-1, 0), '')
  assert.equal(computeRankDelta(2, 2), '')
  assert.equal(computeRankDelta(3, 1), 'gain')
  assert.equal(computeRankDelta(0, 4), 'drop')
})

test('broadcastIntro choreographs 3 shots and blends seamlessly into ChaseCamera idle pose', () => {
  const carPose = { x: 12, y: 0.65, z: -240, yaw: 0.35 }
  const out = {}

  // Full intro covers Shots 1, 2, 3 and finishes at 3.5s
  const s1 = evaluateBroadcastIntroPose(0.2, INTRO_MODES.FULL, carPose, 16 / 9, out)
  assert.equal(s1.shot, 1)
  assert.equal(s1.done, false)
  assert.ok(s1.py > 10, `Shot 1 should be elevated above start gantry, got ${s1.py}`)

  const s2 = evaluateBroadcastIntroPose(INTRO_SHOT1_DURATION + 0.4, INTRO_MODES.FULL, carPose, 16 / 9, out)
  assert.equal(s2.shot, 2)
  assert.equal(s2.done, false)
  assert.ok(s2.py < 3.0, `Shot 2 should be a low hero shot, got ${s2.py}`)

  const s3Mid = evaluateBroadcastIntroPose(INTRO_SHOT1_DURATION + INTRO_SHOT2_DURATION + 0.45, INTRO_MODES.FULL, carPose, 16 / 9, out)
  assert.equal(s3Mid.shot, 3)
  assert.equal(s3Mid.done, false)
  // Arc clearance ensures camera never cuts straight through the car chassis at midpoint
  const midDist = Math.hypot(s3Mid.px - carPose.x, s3Mid.pz - carPose.z)
  assert.ok(midDist > 3.5, `Shot 3 midpoint should clear chassis by >3.5m, got ${midDist.toFixed(2)}m`)

  for (const aspect of [16 / 9, 9 / 16]) {
    const portraitScale = Math.min(1.6, Math.max(1, 1 / Math.sqrt(aspect)))
    const chaseDist = 6.5 * portraitScale
    const expectedX = carPose.x - Math.sin(carPose.yaw) * chaseDist
    const expectedZ = carPose.z - Math.cos(carPose.yaw) * chaseDist
    const expectedY = carPose.y + 2.35
    const endFull = evaluateBroadcastIntroPose(INTRO_FULL_DURATION, INTRO_MODES.FULL, carPose, aspect, out)
    assert.equal(endFull.done, true)
    assert.ok(Math.abs(endFull.px - expectedX) < 1e-4)
    assert.ok(Math.abs(endFull.py - expectedY) < 1e-4)
    assert.ok(Math.abs(endFull.pz - expectedZ) < 1e-4)
    assert.equal(endFull.fov, BASE_FOV)

    const endShort = evaluateBroadcastIntroPose(INTRO_SHORT_DURATION, INTRO_MODES.SHORT, carPose, aspect, out)
    assert.equal(endShort.done, true)
    assert.ok(Math.abs(endShort.px - expectedX) < 1e-4)
    assert.ok(Math.abs(endShort.pz - expectedZ) < 1e-4)
  }

  const shortHero = evaluateBroadcastIntroPose(INTRO_SHORT_HERO_DURATION * 0.5, INTRO_MODES.SHORT, carPose, 16 / 9, out)
  assert.equal(shortHero.shot, 2)
})

test('createBroadcastIntro handles natural completion, instant skip, and silent cancel cleanly', () => {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.2, 2400)
  const intro = createBroadcastIntro(camera)

  let calls = 0
  intro.start(INTRO_MODES.FULL, () => { calls++ })
  assert.equal(intro.active, true)
  assert.equal(intro.duration, INTRO_FULL_DURATION)
  assert.equal(intro.step(1.0, 0, 0.65, 0, 0), true)
  assert.equal(calls, 0)
  assert.equal(intro.step(3.0, 0, 0.65, 0, 0), false)
  assert.equal(intro.active, false)
  assert.equal(calls, 1)

  // Skip fires completion once immediately
  calls = 0
  intro.start(INTRO_MODES.SHORT, () => { calls++ })
  assert.equal(intro.skip(), true)
  assert.equal(intro.active, false)
  assert.equal(calls, 1)
  assert.equal(intro.skip(), false)
  assert.equal(calls, 1)

  // Cancel suppresses completion callback (Pause / Main Menu / dispose)
  calls = 0
  intro.start(INTRO_MODES.FULL, () => { calls++ })
  assert.equal(intro.cancel(), true)
  assert.equal(intro.active, false)
  assert.equal(calls, 0)
})
