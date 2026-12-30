import test from 'node:test'
import assert from 'node:assert/strict'
import { createCircuitData } from '../src/tracks/circuitData.js'
import { buildGridSlots } from '../src/ai/gridConfig.js'
import {
  FICTIONAL_SPONSORS,
  BRAKING_DISTANCES,
  GARAGE_BAY_COUNT,
  PIT_SPEED_LIMIT_KMH,
  TEAM_FAN_CLUSTERS,
  TEAM_GARAGE_BAYS,
  getAtmosphereDensity,
  getClusterFanColor,
  SPECTATOR_SKIN_TONES,
  getSpectatorHeadColor,
  CROWD_STRIP_CONFIG,
  getCrowdStripConfig,
  RAILING_BANNERS,
  CROWD_EFFECTS_CONFIG,
  getCrowdEffectsConfig,
  computeCrowdRowUvOffset,
  SEAT_BACK_OFFSET,
  selectFlareSmokeSections,
  computeStartLightsState,
  computeMarshalFlagState,
  formatLedScreenState,
  minDistanceToCenterline,
  buildAtmosphereLayout,
} from '../src/tracks/trackAtmosphereData.js'

const BANNED_REAL_BRANDS = [
  'FORMULA 1', 'F1', 'FIA', 'PIRELLI', 'ROLEX', 'ARAMCO', 'HEINEKEN',
  'DHL', 'PETRONAS', 'RED BULL', 'FERRARI', 'MERCEDES', 'MCLAREN',
  'ASTON MARTIN', 'ALPINE', 'WILLIAMS', 'SHELL', 'SANTANDER', 'AWS',
  'CRYPTO.COM', 'MICHELIN', 'BRIDGESTONE', 'GOOD YEAR', 'GOODYEAR',
]

test('atmosphere uses only fictional motorsport sponsor and team branding', () => {
  assert.ok(FICTIONAL_SPONSORS.length >= 6)
  for (const name of FICTIONAL_SPONSORS) {
    const upper = name.toUpperCase()
    for (const banned of BANNED_REAL_BRANDS) {
      assert.equal(upper.includes(banned), false, `Sponsor "${name}" must not contain "${banned}"`)
    }
  }
  assert.equal(GARAGE_BAY_COUNT, 10)
  assert.equal(TEAM_GARAGE_BAYS.length, 10)
  for (const bay of TEAM_GARAGE_BAYS) {
    const upper = bay.team.toUpperCase()
    for (const banned of BANNED_REAL_BRANDS) {
      assert.equal(upper.includes(banned), false, `Garage team "${bay.team}" must not contain "${banned}"`)
    }
  }

  const circuit = createCircuitData()
  const layout = buildAtmosphereLayout(circuit)
  assert.ok(layout.sponsorBoards.length > 0)
  for (const sb of layout.sponsorBoards) {
    assert.ok(FICTIONAL_SPONSORS.includes(sb.sponsor), `Unexpected sponsor board brand: ${sb.sponsor}`)
  }
  for (const br of layout.bridges) {
    assert.ok(FICTIONAL_SPONSORS.includes(br.sponsor), `Unexpected bridge brand: ${br.sponsor}`)
  }
})

test('all trackside Grade 1 stadium props remain strictly outside collision barriers', () => {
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

  // Two-tier main grandstands + curved corner stadiums
  const mainStands = layout.grandstands.filter((g) => g.isMain)
  const cornerStands = layout.grandstands.filter((g) => !g.isMain)
  assert.equal(mainStands.length, 3, 'should have 3 main pit grandstands spanning the grid')
  assert.ok(mainStands.every((g) => g.twoTier && g.upperTiers > 0), 'main grandstands must be two-tier')
  assert.ok(cornerStands.length >= 6, 'should have curved stadium blocks overlooking multiple corners')
  for (const gs of layout.grandstands) {
    assertClear(gs.id, gs, gs.depth * 0.5)
  }

  // Pit complex (10 bays, hospitality, parapet, timing tower, blend line, speed sign 80)
  const { building, pitWall, timingTower, canopyTents, pitExitLine, pitSpeedSign } = layout.pitComplex
  assert.equal(building.bays, 10)
  assert.equal(building.hasGlassSuites, true)
  assert.equal(building.hasParapet, true)
  assert.equal(building.hasCantilever, true)
  assert.equal(pitSpeedSign.label, '80')
  assert.equal(pitSpeedSign.limitKmh, PIT_SPEED_LIMIT_KMH)
  assertClear('pitBuilding', building, building.depth * 0.5)
  assertClear('pitWall', pitWall, pitWall.thickness * 0.5)
  assertClear('timingTower', timingTower, timingTower.depth * 0.5)
  assertClear('pitExitLine', pitExitLine, pitExitLine.width * 0.5)
  assertClear('pitSpeedSign', pitSpeedSign, 0.5)
  for (let i = 0; i < canopyTents.length; i++) {
    assertClear(`canopyTent-${i}`, canopyTents[i], 2.0)
  }

  // Start gantry, mid-grid repeater bar, and bridges
  assert.ok(layout.startGantry.pillarOffset > barrierOuter)
  assert.ok(layout.startGantry.height >= 8.0)
  assert.equal(layout.startGantry.lightCount, 5)
  assert.ok(layout.repeaterBar.pillarOffset > barrierOuter)
  assert.equal(layout.repeaterBar.lightCount, 5)
  assert.ok(layout.bridges.length >= 2)
  for (const br of layout.bridges) {
    assert.ok(br.pillarOffset > barrierOuter, `${br.id} pillars must be outside barriers`)
    assert.ok(br.clearanceY >= 8.5, `${br.id} clearance must be >= 8.5m`)
  }

  // Giant LED screens
  assert.ok(layout.ledScreens.length >= 2 && layout.ledScreens.length <= 3)
  for (const sc of layout.ledScreens) {
    assertClear(sc.id, sc, 1.5)
  }

  // TECPRO barriers (both red-white and blue-white schemes)
  assert.ok(layout.tecproBarriers.length > 0)
  assert.ok(layout.tecproBarriers.some((b) => b.scheme === 'red-white'))
  assert.ok(layout.tecproBarriers.some((b) => b.scheme === 'blue-white'))
  for (let i = 0; i < layout.tecproBarriers.length; i++) {
    assertClear(`tecpro-${i}`, layout.tecproBarriers[i], 0.5)
  }

  // Digital marshal panels & catch fencing
  assert.ok(layout.marshalPanels.length > 0)
  for (let i = 0; i < layout.marshalPanels.length; i++) {
    assertClear(`marshalPanel-${i}`, layout.marshalPanels[i], 0.3)
  }
  assert.ok(layout.catchFencePanels.length > 0)
  for (let i = 0; i < layout.catchFencePanels.length; i++) {
    assertClear(`catchFence-${i}`, layout.catchFencePanels[i], 0.2)
  }

  // Tire stacks, sponsor boards, braking boards, marshal posts, floodlights
  assert.ok(layout.tireStacks.length > 0)
  for (let i = 0; i < layout.tireStacks.length; i++) {
    assertClear(`tireStack-${i}`, layout.tireStacks[i], 0.4)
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

  // Fan Zone canopies & skyline silhouette
  assert.ok(layout.fanZoneCanopies.length >= 4)
  for (let i = 0; i < layout.fanZoneCanopies.length; i++) {
    assertClear(`fanZone-${i}`, layout.fanZoneCanopies[i], 5.0)
  }
  assert.ok(layout.skylineBuildings.length >= 12)
  for (let i = 0; i < layout.skylineBuildings.length; i++) {
    assertClear(`skyline-${i}`, layout.skylineBuildings[i], 30.0)
  }
})

test('painted starting grid brackets and pole marker align strictly to grid slots', () => {
  const circuit = createCircuitData()
  const slots = buildGridSlots(circuit)
  const layout = buildAtmosphereLayout(circuit, slots)

  assert.equal(layout.startingGrid.length, slots.length)
  for (let i = 0; i < slots.length; i++) {
    const decal = layout.startingGrid[i]
    assert.equal(decal.gridIndex, i)
    assert.equal(decal.isPole, i === 0)
    assert.ok(Math.abs(decal.x - slots[i].x) < 1e-6)
    assert.ok(Math.abs(decal.z - slots[i].z) < 1e-6)
    assert.ok(Math.abs(decal.yaw - slots[i].yaw) < 1e-6)
    assert.ok(decal.boxWidth > 2.0 && decal.boxLength > 4.0)
  }
})

test('team-clustered crowd colors group fans by seating block instead of confetti', () => {
  assert.equal(TEAM_FAN_CLUSTERS.length, 5)
  for (let blockIdx = 0; blockIdx < TEAM_FAN_CLUSTERS.length; blockIdx++) {
    const expected = TEAM_FAN_CLUSTERS[blockIdx].color
    let matchCount = 0
    const samples = 20
    for (let s = 0; s < samples; s++) {
      const seed = s / samples
      if (getClusterFanColor(blockIdx, seed) === expected) matchCount++
    }
    assert.ok(
      matchCount >= samples * 0.75,
      `Block ${blockIdx} should have >=75% matching team color, got ${matchCount}/${samples}`
    )
  }
})

test('crowd billboard strip config scales resolution and depth layer by quality tier', () => {
  assert.ok(CROWD_STRIP_CONFIG.alphaTest >= 0.45 && CROWD_STRIP_CONFIG.alphaTest <= 0.55)
  assert.ok(CROWD_STRIP_CONFIG.spectatorCount >= 14 && CROWD_STRIP_CONFIG.spectatorCount <= 16)
  assert.ok(CROWD_STRIP_CONFIG.tileWorldWidth > 8.0)
  assert.ok(CROWD_STRIP_CONFIG.stripHeight > 1.2)

  const low = getCrowdStripConfig('low')
  assert.equal(low.width, 512)
  assert.equal(low.height, 128)
  assert.equal(low.clustered, false)
  assert.equal(low.extraFlags, false)
  assert.equal(low.extraDepth, false)

  const med = getCrowdStripConfig('medium')
  assert.equal(med.width, 1024)
  assert.equal(med.height, 128)
  assert.equal(med.clustered, true)
  assert.equal(med.extraFlags, true)
  assert.equal(med.extraDepth, false)

  for (const tier of ['high', 'ultra']) {
    const cfg = getCrowdStripConfig(tier)
    assert.equal(cfg.width, 1024)
    assert.equal(cfg.height, 128)
    assert.equal(cfg.clustered, true)
    assert.equal(cfg.extraFlags, true)
    assert.equal(cfg.extraDepth, true)
  }
})

test('spectator head colors mix natural skin tones with occasional team caps', () => {
  assert.ok(SPECTATOR_SKIN_TONES.length >= 4)
  const teamColor = 0xe1062c
  let skinCount = 0
  let capCount = 0
  const samples = 25
  for (let i = 0; i < samples; i++) {
    const color = getSpectatorHeadColor(teamColor, i / samples)
    if (color === teamColor) capCount++
    else if (SPECTATOR_SKIN_TONES.includes(color)) skinCount++
    else assert.fail(`Unexpected head color: ${color.toString(16)}`)
  }
  assert.ok(skinCount >= samples * 0.65, `expected mostly skin tones, got ${skinCount}/${samples}`)
  assert.ok(capCount >= 2, `expected occasional team caps, got ${capCount}/${samples}`)
})

test('LED timing screen state formats live race data and only changes key on second/lap/mode/leader change', () => {
  const scratch = { key: '', header: '', line1: '', line2: '', status: '' }

  const idle = formatLedScreenState(null, scratch)
  assert.equal(idle, scratch)
  assert.equal(idle.header, 'APEX GRAND PRIX')
  assert.equal(idle.status, 'GREEN')

  const t1 = formatLedScreenState({
    phase: 'running',
    modeLabel: 'GRAND PRIX',
    currentLap: 2,
    totalLaps: 5,
    totalTime: 63.12,
    standings: [{ name: 'K. Voss' }],
  }, scratch)
  const key1 = t1.key
  assert.ok(t1.header.includes('GRAND PRIX'))
  assert.ok(t1.line1.includes('LAP 2/5'))
  assert.ok(t1.line1.includes('01:03'))
  assert.ok(t1.line2.includes('K. VOSS'))
  assert.equal(t1.status, 'GREEN')

  // Same whole second -> key MUST NOT change (prevents per-frame CanvasTexture redraws)
  const t1b = formatLedScreenState({
    phase: 'running',
    modeLabel: 'GRAND PRIX',
    currentLap: 2,
    totalLaps: 5,
    totalTime: 63.89,
    standings: [{ name: 'K. Voss' }],
  }, scratch)
  assert.equal(t1b.key, key1)

  // Next whole second -> key changes
  const t2 = formatLedScreenState({
    phase: 'running',
    modeLabel: 'GRAND PRIX',
    currentLap: 2,
    totalLaps: 5,
    totalTime: 64.05,
    standings: [{ name: 'K. Voss' }],
  }, scratch)
  const key2 = t2.key
  assert.notEqual(key2, key1)
  assert.ok(t2.line1.includes('01:04'))

  // Lap change -> key changes
  const t3 = formatLedScreenState({
    phase: 'running',
    modeLabel: 'GRAND PRIX',
    currentLap: 3,
    totalLaps: 5,
    totalTime: 64.05,
    standings: [{ name: 'K. Voss' }],
  }, scratch)
  assert.notEqual(t3.key, key2)
  assert.ok(t3.line1.includes('LAP 3/5'))

  // Countdown -> YELLOW marshal panel state
  assert.equal(computeMarshalFlagState({ phase: 'countdown' }), 'YELLOW')
  assert.equal(computeMarshalFlagState({ phase: 'paused' }), 'YELLOW')
  assert.equal(computeMarshalFlagState({ phase: 'running', wrongWay: true }), 'YELLOW')
  assert.equal(computeMarshalFlagState({ phase: 'running', wrongWay: false }), 'GREEN')
})

test('start gantry lights progress 1..5 during countdown and turn off on GO', () => {
  const scratch = { litCount: -1, goActive: false, phase: '' }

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
    assert.equal(res, scratch)
    assert.equal(res.litCount, s.expected)
    assert.equal(res.goActive, false)
  }

  const goState = computeStartLightsState(
    { phase: 'running', countdownRemaining: 0, goFlashRemaining: 0.6 },
    3,
    scratch
  )
  assert.equal(goState.litCount, 0)
  assert.equal(goState.goActive, true)

  const runState = computeStartLightsState(
    { phase: 'running', countdownRemaining: 0, goFlashRemaining: 0 },
    3,
    scratch
  )
  assert.equal(runState.litCount, 0)
  assert.equal(runState.goActive, false)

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

  // Low tier stays minimal
  assert.equal(low.clusteredCrowds, false)
  assert.equal(low.canvasLedScreens, false)
  assert.equal(low.gridDecals, false)
  assert.equal(low.glassHospitality, false)
  assert.equal(low.catchFencing, false)
  assert.equal(low.angledCatchTop, false)
  assert.equal(low.brakingBoards, false)
  assert.equal(low.marshalFlags, false)
  assert.equal(low.canopyTents, false)
  assert.equal(low.fanZoneCanopies, false)
  assert.equal(low.skyline, false)
  assert.equal(low.marshalPanels, true)

  // Medium enables CanvasTexture LEDs, grid decals, clustered crowds, glass hospitality
  assert.equal(med.clusteredCrowds, true)
  assert.equal(med.canvasLedScreens, true)
  assert.equal(med.gridDecals, true)
  assert.equal(med.glassHospitality, true)
  assert.equal(med.catchFencing, true)
  assert.equal(med.angledCatchTop, true)
  assert.equal(med.fanZoneCanopies, false)
  assert.equal(med.skyline, true) // Medium (default desktop) now ships a coherent horizon

  // High/Ultra enable full stadium props and skyline
  for (const tier of [high, ultra]) {
    assert.equal(tier.clusteredCrowds, true)
    assert.equal(tier.canvasLedScreens, true)
    assert.equal(tier.gridDecals, true)
    assert.equal(tier.glassHospitality, true)
    assert.equal(tier.catchFencing, true)
    assert.equal(tier.angledCatchTop, true)
    assert.equal(tier.fanZoneCanopies, true)
    assert.equal(tier.skyline, true)
  }
})

test('railing banners use fictional teams only and crowd effects scale cleanly by tier', () => {
  assert.ok(RAILING_BANNERS.length >= 5)
  for (const banner of RAILING_BANNERS) {
    const upperTeam = banner.team.toUpperCase()
    const upperSlogan = banner.slogan.toUpperCase()
    for (const banned of BANNED_REAL_BRANDS) {
      assert.equal(upperTeam.includes(banned), false, `Banner team "${banner.team}" must not contain "${banned}"`)
      assert.equal(upperSlogan.includes(banned), false, `Banner slogan "${banner.slogan}" must not contain "${banned}"`)
    }
  }

  // Low stays completely static and clean
  const low = getCrowdEffectsConfig('low')
  assert.equal(low.animateCrowd, false)
  assert.equal(low.bounceAmp, 0)
  assert.equal(low.swayAmp, 0)
  assert.equal(low.railingBanners, false)
  assert.equal(low.wavingFlags, false)
  assert.equal(low.flagScale, 0)
  assert.equal(low.cameraFlashes, false)
  assert.equal(low.flashScale, 0)
  assert.equal(low.flareSmoke, false)
  assert.equal(low.smokeCount, 0)

  // Medium enables crowd animation, banners, waving flags, and camera flashes; no smoke yet
  const med = getCrowdEffectsConfig('medium')
  assert.equal(med.animateCrowd, true)
  assert.ok(med.bounceAmp > 0 && med.swayAmp > 0 && med.waveFreq > 0)
  assert.equal(med.railingBanners, true)
  assert.equal(med.wavingFlags, true)
  assert.ok(med.flagScale > 0 && med.flagScale < 1)
  assert.equal(med.cameraFlashes, true)
  assert.ok(med.flashScale > 0 && med.flashScale < 1)
  assert.equal(med.flareSmoke, false)
  assert.equal(med.smokeCount, 0)

  // High/Ultra enable full flags, flashes, and subtle flare smoke plumes
  const high = getCrowdEffectsConfig('high')
  const ultra = getCrowdEffectsConfig('ultra')
  for (const fx of [high, ultra]) {
    assert.equal(fx.animateCrowd, true)
    assert.equal(fx.railingBanners, true)
    assert.equal(fx.wavingFlags, true)
    assert.equal(fx.flagScale, 1)
    assert.equal(fx.cameraFlashes, true)
    assert.equal(fx.flashScale, 1)
    assert.equal(fx.flareSmoke, true)
    assert.ok(fx.smokeCount >= 8)
  }
  assert.ok(ultra.smokeCount >= high.smokeCount)
  assert.ok(CROWD_EFFECTS_CONFIG.low.animateCrowd === false)
})

test('row UV offset helper decorrelates neighboring tiers and seat-back nudge stays behind strips', () => {
  const offsets = []
  for (let tier = 0; tier < 5; tier++) {
    const u = computeCrowdRowUvOffset(0, 0, tier, 0, 0.12)
    assert.ok(u >= 0 && u < 1, `UV offset must be in [0, 1), got ${u}`)
    offsets.push(u)
  }
  for (let i = 1; i < offsets.length; i++) {
    assert.ok(Math.abs(offsets[i] - offsets[i - 1]) > 0.1, 'neighboring tiers should not align vertically')
  }

  // Seat backs nudged behind (more negative zDelta) and lower than crowd strip height
  assert.ok(SEAT_BACK_OFFSET.zDelta <= -0.55)
  assert.ok(SEAT_BACK_OFFSET.height <= 0.36)
  assert.ok(SEAT_BACK_OFFSET.yOffset + SEAT_BACK_OFFSET.height * 0.5 < 0.35)

  // Smoke section picker chooses up to 2 distinct outer corner grandstands
  const circuit = createCircuitData()
  const layout = buildAtmosphereLayout(circuit)
  const picked = selectFlareSmokeSections(layout.grandstands, 2)
  assert.equal(picked.length, 2)
  assert.notEqual(picked[0].id, picked[1].id)
  assert.equal(picked[0].isMain, false)
  assert.equal(picked[1].isMain, false)
})
