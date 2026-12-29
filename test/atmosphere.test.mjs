import test from 'node:test'
import assert from 'node:assert/strict'
import { createCircuitData } from '../src/tracks/circuitData.js'
import {
  FICTIONAL_SPONSORS,
  BRAKING_DISTANCES,
  getAtmosphereDensity,
  computeStartLightsState,
  minDistanceToCenterline,
  buildAtmosphereLayout,
} from '../src/tracks/trackAtmosphereData.js'

const BANNED_REAL_BRANDS = [
  'FORMULA 1', 'F1', 'FIA', 'PIRELLI', 'ROLEX', 'ARAMCO', 'HEINEKEN',
  'DHL', 'PETRONAS', 'RED BULL', 'FERRARI', 'MERCEDES', 'MCLAREN',
  'ASTON MARTIN', 'ALPINE', 'WILLIAMS', 'SHELL', 'SANTANDER', 'AWS',
  'CRYPTO.COM', 'MICHELIN', 'BRIDGESTONE', 'GOOD YEAR', 'GOODYEAR',
]

test('atmosphere uses only fictional motorsport sponsor branding', () => {
  assert.ok(FICTIONAL_SPONSORS.length >= 6)
  for (const name of FICTIONAL_SPONSORS) {
    const upper = name.toUpperCase()
    for (const banned of BANNED_REAL_BRANDS) {
      assert.equal(
        upper.includes(banned),
        false,
        `Sponsor "${name}" must not contain real trademark "${banned}"`
      )
    }
  }

  const circuit = createCircuitData()
  const layout = buildAtmosphereLayout(circuit)
  assert.ok(layout.sponsorBoards.length > 0)
  for (const sb of layout.sponsorBoards) {
    assert.ok(
      FICTIONAL_SPONSORS.includes(sb.sponsor),
      `Unexpected sponsor board brand: ${sb.sponsor}`
    )
  }
  for (const br of layout.bridges) {
    assert.ok(
      FICTIONAL_SPONSORS.includes(br.sponsor),
      `Unexpected bridge brand: ${br.sponsor}`
    )
  }
})

test('all trackside props remain strictly outside collision barriers', () => {
  const circuit = createCircuitData()
  const layout = buildAtmosphereLayout(circuit)
  const barrierOuter = circuit.barrierOffset + circuit.cfg.barrierThickness * 0.5
  const pts = circuit.points

  const assertClear = (label, item, extraPad = 0.0) => {
    const d = minDistanceToCenterline(pts, item.x, item.z)
    assert.ok(
      d >= barrierOuter + extraPad,
      `${label} at (${item.x.toFixed(1)}, ${item.z.toFixed(1)}) too close to track: ${d.toFixed(2)}m < ${(barrierOuter + extraPad).toFixed(2)}m`
    )
  }

  assert.ok(layout.grandstands.length >= 3, 'should have main straight + corner grandstands')
  for (const gs of layout.grandstands) {
    assertClear(gs.id, gs, gs.depth * 0.5)
  }

  // Pit complex
  const { building, pitWall, timingTower, canopyTents, pitExitLine } = layout.pitComplex
  assertClear('pitBuilding', building, building.depth * 0.5)
  assertClear('pitWall', pitWall, pitWall.thickness * 0.5)
  assertClear('timingTower', timingTower, timingTower.depth * 0.5)
  assertClear('pitExitLine', pitExitLine, pitExitLine.width * 0.5)
  for (let i = 0; i < canopyTents.length; i++) {
    assertClear(`canopyTent-${i}`, canopyTents[i], 2.0)
  }

  // Gantry & overhead bridge pillars must sit outside barriers with safe height clearance
  assert.ok(layout.startGantry.pillarOffset > barrierOuter)
  assert.ok(layout.startGantry.height >= 8.0)
  assert.equal(layout.startGantry.lightCount, 5)
  assert.ok(layout.bridges.length >= 2)
  for (const br of layout.bridges) {
    assert.ok(br.pillarOffset > barrierOuter, `${br.id} pillars must be outside barriers`)
    assert.ok(br.clearanceY >= 8.5, `${br.id} clearance must be >= 8.5m`)
  }

  // Trackside instanced props
  assert.ok(layout.tireStacks.length > 0)
  for (let i = 0; i < layout.tireStacks.length; i++) {
    assertClear(`tireStack-${i}`, layout.tireStacks[i], 0.4)
  }
  assert.ok(layout.catchFencePanels.length > 0)
  for (let i = 0; i < layout.catchFencePanels.length; i++) {
    assertClear(`catchFence-${i}`, layout.catchFencePanels[i], 0.2)
  }
  for (let i = 0; i < layout.sponsorBoards.length; i++) {
    assertClear(`sponsorBoard-${i}`, layout.sponsorBoards[i], 0.5)
  }
  assert.ok(layout.brakingBoards.length >= 6)
  for (let i = 0; i < layout.brakingBoards.length; i++) {
    const bb = layout.brakingBoards[i]
    assert.ok(BRAKING_DISTANCES.includes(bb.distance))
    assertClear(`brakingBoard-${bb.label}-${i}`, bb, 0.5)
  }
  assert.ok(layout.marshalPosts.length > 0)
  for (let i = 0; i < layout.marshalPosts.length; i++) {
    assertClear(`marshalPost-${i}`, layout.marshalPosts[i], 1.0)
  }
  assert.ok(layout.floodlights.length > 0)
  for (let i = 0; i < layout.floodlights.length; i++) {
    assertClear(`floodlight-${i}`, layout.floodlights[i], 1.0)
  }
})

test('start gantry lights progress 1..5 during countdown and turn off on GO', () => {
  const scratch = { litCount: -1, goActive: false, phase: '' }

  // Countdown progression from 3.0 -> 0.0
  const samples = [
    { remaining: 3.0, expected: 1 },
    { remaining: 2.35, expected: 2 },
    { remaining: 1.75, expected: 3 },
    { remaining: 1.15, expected: 4 },
    { remaining: 0.55, expected: 5 },
    { remaining: 0.05, expected: 5 },
  ]
  for (const s of samples) {
    const res = computeStartLightsState(
      { phase: 'countdown', countdownRemaining: s.remaining, goFlashRemaining: 0 },
      3,
      scratch
    )
    assert.equal(res, scratch, 'should reuse optional scratch object without allocating')
    assert.equal(res.litCount, s.expected, `remaining=${s.remaining} should light ${s.expected} red lights`)
    assert.equal(res.goActive, false)
  }

  // GO flash -> all 5 red off, goActive true
  const goState = computeStartLightsState(
    { phase: 'running', countdownRemaining: 0, goFlashRemaining: 0.6 },
    3,
    scratch
  )
  assert.equal(goState.litCount, 0)
  assert.equal(goState.goActive, true)

  // Running after GO flash -> all off
  const runState = computeStartLightsState(
    { phase: 'running', countdownRemaining: 0, goFlashRemaining: 0 },
    3,
    scratch
  )
  assert.equal(runState.litCount, 0)
  assert.equal(runState.goActive, false)

  // Paused / Finished / null -> all off
  for (const st of [{ phase: 'paused' }, { phase: 'finished' }, null]) {
    const res = computeStartLightsState(st, 3, scratch)
    assert.equal(res.litCount, 0)
    assert.equal(res.goActive, false)
  }
})

test('quality tier density scales cleanly from low to medium/high/ultra', () => {
  const low = getAtmosphereDensity('low')
  const med = getAtmosphereDensity('medium')
  const high = getAtmosphereDensity('high')
  const ultra = getAtmosphereDensity('ultra')

  assert.ok(low.spectatorScale < med.spectatorScale)
  assert.ok(med.spectatorScale <= high.spectatorScale)
  assert.ok(high.spectatorScale <= ultra.spectatorScale)

  assert.equal(low.catchFencing, false)
  assert.equal(low.brakingBoards, false)
  assert.equal(low.marshalFlags, false)
  assert.equal(low.canopyTents, false)

  for (const tier of [med, high, ultra]) {
    assert.equal(tier.catchFencing, true)
    assert.equal(tier.brakingBoards, true)
    assert.equal(tier.marshalFlags, true)
    assert.equal(tier.marshalPosts, true)
    assert.equal(tier.canopyTents, true)
  }
})
