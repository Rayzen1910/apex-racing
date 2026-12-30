// Pure-JS Grade 1 Grand Prix atmosphere layout generator, density presets,
// starting-grid decal geometry, LED screen state formatter, and start-light mapping.
// Zero Three.js, cannon-es, or DOM imports so Node unit tests can run it directly.
import { buildGridSlots } from '../ai/gridConfig.js'

export const FICTIONAL_SPONSORS = Object.freeze([
  'APEX',
  'VELOX',
  'SOLARIS',
  'VALKYRIE',
  'VERIDIAN',
  'KINETIC',
])

export const BRAKING_DISTANCES = Object.freeze([150, 100, 50])

export const GARAGE_BAY_COUNT = 10

export const PIT_SPEED_LIMIT_KMH = 80

// Fictional team-fan crowd clusters (no random confetti).
export const TEAM_FAN_CLUSTERS = Object.freeze([
  Object.freeze({ id: 'crimson', team: 'APEX', color: 0xe1062c }),
  Object.freeze({ id: 'emerald', team: 'VERIDIAN', color: 0x16c784 }),
  Object.freeze({ id: 'amber', team: 'SOLARIS', color: 0xf59e0b }),
  Object.freeze({ id: 'cyan', team: 'VALKYRIE', color: 0x38bdf8 }),
  Object.freeze({ id: 'white', team: 'KINETIC', color: 0xf1f5f9 }),
])

// 10 fictional team-colored garage bays for the Grade 1 pit building.
export const TEAM_GARAGE_BAYS = Object.freeze([
  Object.freeze({ bay: 1, team: 'APEX', primary: '#e1062c', accent: '#f8fafc' }),
  Object.freeze({ bay: 2, team: 'APEX', primary: '#e1062c', accent: '#f8fafc' }),
  Object.freeze({ bay: 3, team: 'VELOX', primary: '#16c784', accent: '#0e1116' }),
  Object.freeze({ bay: 4, team: 'VELOX', primary: '#16c784', accent: '#0e1116' }),
  Object.freeze({ bay: 5, team: 'SOLARIS', primary: '#f59e0b', accent: '#181d25' }),
  Object.freeze({ bay: 6, team: 'SOLARIS', primary: '#f59e0b', accent: '#181d25' }),
  Object.freeze({ bay: 7, team: 'VALKYRIE', primary: '#38bdf8', accent: '#0f172a' }),
  Object.freeze({ bay: 8, team: 'VALKYRIE', primary: '#38bdf8', accent: '#0f172a' }),
  Object.freeze({ bay: 9, team: 'VERIDIAN', primary: '#10b981', accent: '#ecfdf5' }),
  Object.freeze({ bay: 10, team: 'KINETIC', primary: '#f1f5f9', accent: '#f43f5e' }),
])

// Density presets for trackside atmosphere scaling.
// 'low' stays minimal for mid-range Android; 'medium' unlocks CanvasTexture LEDs,
// painted grid decals, team-clustered crowds & glass hospitality; 'high'/'ultra' unlock full stadium & skyline.
export const ATMOSPHERE_DENSITY = Object.freeze({
  low: Object.freeze({
    tier: 'low',
    spectatorScale: 0.25,
    clusteredCrowds: false,
    canvasLedScreens: false,
    gridDecals: false,
    glassHospitality: false,
    catchFencing: false,
    angledCatchTop: false,
    brakingBoards: false,
    marshalFlags: false,
    marshalPosts: false,
    marshalPanels: true,
    sponsorBoards: true,
    sponsorScale: 0.45,
    tireStacks: true,
    tireStackScale: 0.5,
    tecproBarriers: true,
    tecproScale: 0.45,
    bridges: true,
    floodlights: true,
    floodlightScale: 0.5,
    canopyTents: false,
    fanZoneCanopies: false,
    skyline: false,
  }),
  medium: Object.freeze({
    tier: 'medium',
    spectatorScale: 0.72,
    clusteredCrowds: true,
    canvasLedScreens: true,
    gridDecals: true,
    glassHospitality: true,
    catchFencing: true,
    angledCatchTop: true,
    brakingBoards: true,
    marshalFlags: true,
    marshalPosts: true,
    marshalPanels: true,
    sponsorBoards: true,
    sponsorScale: 0.85,
    tireStacks: true,
    tireStackScale: 0.85,
    tecproBarriers: true,
    tecproScale: 0.85,
    bridges: true,
    floodlights: true,
    floodlightScale: 0.85,
    canopyTents: true,
    fanZoneCanopies: false,
    skyline: true, // default desktop tier deserves a coherent horizon; 16 distant low-poly silhouette buildings, negligible cost
  }),
  high: Object.freeze({
    tier: 'high',
    spectatorScale: 1.0,
    clusteredCrowds: true,
    canvasLedScreens: true,
    gridDecals: true,
    glassHospitality: true,
    catchFencing: true,
    angledCatchTop: true,
    brakingBoards: true,
    marshalFlags: true,
    marshalPosts: true,
    marshalPanels: true,
    sponsorBoards: true,
    sponsorScale: 1.0,
    tireStacks: true,
    tireStackScale: 1.0,
    tecproBarriers: true,
    tecproScale: 1.0,
    bridges: true,
    floodlights: true,
    floodlightScale: 1.0,
    canopyTents: true,
    fanZoneCanopies: true,
    skyline: true,
  }),
  ultra: Object.freeze({
    tier: 'ultra',
    spectatorScale: 1.0,
    clusteredCrowds: true,
    canvasLedScreens: true,
    gridDecals: true,
    glassHospitality: true,
    catchFencing: true,
    angledCatchTop: true,
    brakingBoards: true,
    marshalFlags: true,
    marshalPosts: true,
    marshalPanels: true,
    sponsorBoards: true,
    sponsorScale: 1.0,
    tireStacks: true,
    tireStackScale: 1.0,
    tecproBarriers: true,
    tecproScale: 1.0,
    bridges: true,
    floodlights: true,
    floodlightScale: 1.0,
    canopyTents: true,
    fanZoneCanopies: true,
    skyline: true,
  }),
})

export function getAtmosphereDensity(tier = 'medium') {
  return ATMOSPHERE_DENSITY[tier] ?? ATMOSPHERE_DENSITY.medium
}

// Deterministic team-fan color for a grandstand seating block.
// ~82% wear the block's primary team color, ~18% wear neutral white/charcoal for realism.
export function getClusterFanColor(blockIndex, seed = 0) {
  const cluster = TEAM_FAN_CLUSTERS[((blockIndex % TEAM_FAN_CLUSTERS.length) + TEAM_FAN_CLUSTERS.length) % TEAM_FAN_CLUSTERS.length]
  if (seed >= 0.88) return 0xf1f5f9
  if (seed >= 0.82) return 0x334155
  return cluster.color
}

// Natural varied skin-tone palette for low-poly spectator heads.
export const SPECTATOR_SKIN_TONES = Object.freeze([
  0xf5d0b5, // light warm
  0xe8bc9a, // fair peach
  0xd49e7a, // medium olive
  0xb97d56, // warm tan
  0x8d5524, // medium brown
  0x5c381f, // deep brown
])

// Deterministic head color: ~78% natural skin tone, ~22% team-colored cap/hood.
export function getSpectatorHeadColor(teamColor, seed = 0) {
  const s = ((seed % 1) + 1) % 1
  if (s >= 0.78) return teamColor
  const idx = Math.floor((s / 0.78) * SPECTATOR_SKIN_TONES.length) % SPECTATOR_SKIN_TONES.length
  return SPECTATOR_SKIN_TONES[idx]
}

// Quality-scaled procedural alpha-cutout crowd billboard strip configuration.
export const CROWD_STRIP_CONFIG = Object.freeze({
  alphaTest: 0.45,
  spectatorCount: 15,
  tileWorldWidth: 10.5,
  stripHeight: 1.42,
  low: Object.freeze({
    width: 512,
    height: 128,
    clustered: false,
    extraFlags: false,
    extraDepth: false,
  }),
  medium: Object.freeze({
    width: 1024,
    height: 128,
    clustered: true,
    extraFlags: true,
    extraDepth: false,
  }),
  high: Object.freeze({
    width: 1024,
    height: 128,
    clustered: true,
    extraFlags: true,
    extraDepth: true,
  }),
  ultra: Object.freeze({
    width: 1024,
    height: 128,
    clustered: true,
    extraFlags: true,
    extraDepth: true,
  }),
})

export function getCrowdStripConfig(tier = 'medium') {
  return CROWD_STRIP_CONFIG[tier] ?? CROWD_STRIP_CONFIG.medium
}

// Hanging grandstand railing banner slogans/colors (fictional teams only).
export const RAILING_BANNERS = Object.freeze([
  Object.freeze({ team: 'APEX', slogan: 'PUSH BEYOND', bg: '#0e1116', accent: '#e1062c', fg: '#f8fafc' }),
  Object.freeze({ team: 'VELOX', slogan: 'PURE SPEED', bg: '#0f172a', accent: '#16c784', fg: '#f8fafc' }),
  Object.freeze({ team: 'SOLARIS', slogan: 'CHASSIS LAB', bg: '#181d25', accent: '#f59e0b', fg: '#fef08a' }),
  Object.freeze({ team: 'VALKYRIE', slogan: 'AERO DYNAMICS', bg: '#0f172a', accent: '#38bdf8', fg: '#e2e8f0' }),
  Object.freeze({ team: 'VERIDIAN', slogan: 'FULL THROTTLE', bg: '#064e3b', accent: '#16c784', fg: '#ecfdf5' }),
])

// Pure-JS GPU crowd animation & fan-prop scaling per quality tier.
// Low stays completely static and clean (no flashes, no smoke, no extra flags).
export const CROWD_EFFECTS_CONFIG = Object.freeze({
  low: Object.freeze({
    animateCrowd: false,
    bounceAmp: 0,
    swayAmp: 0,
    waveFreq: 0,
    railingBanners: false,
    wavingFlags: false,
    flagScale: 0,
    cameraFlashes: false,
    flashScale: 0,
    flareSmoke: false,
    smokeCount: 0,
  }),
  medium: Object.freeze({
    animateCrowd: true,
    bounceAmp: 0.055,
    swayAmp: 0.045,
    waveFreq: 0.16,
    railingBanners: true,
    wavingFlags: true,
    flagScale: 0.5,
    cameraFlashes: true,
    flashScale: 0.55,
    flareSmoke: false,
    smokeCount: 0,
  }),
  high: Object.freeze({
    animateCrowd: true,
    bounceAmp: 0.065,
    swayAmp: 0.055,
    waveFreq: 0.16,
    railingBanners: true,
    wavingFlags: true,
    flagScale: 1.0,
    cameraFlashes: true,
    flashScale: 1.0,
    flareSmoke: true,
    smokeCount: 10,
  }),
  ultra: Object.freeze({
    animateCrowd: true,
    bounceAmp: 0.075,
    swayAmp: 0.06,
    waveFreq: 0.16,
    railingBanners: true,
    wavingFlags: true,
    flagScale: 1.0,
    cameraFlashes: true,
    flashScale: 1.0,
    flareSmoke: true,
    smokeCount: 14,
  }),
})

export function getCrowdEffectsConfig(tier = 'medium') {
  return CROWD_EFFECTS_CONFIG[tier] ?? CROWD_EFFECTS_CONFIG.medium
}

// Compute a decorrelated horizontal UV offset for a grandstand seating row
// so raised cheering arms never line up vertically across neighboring tiers.
export function computeCrowdRowUvOffset(standIdx, deckIdx, tierIdx, bayIdx, hashSeed = 0) {
  const golden = 0.61803398875
  const raw = hashSeed + standIdx * 0.173 + deckIdx * 0.419 + tierIdx * golden + bayIdx * 0.293
  return ((raw % 1) + 1) % 1
}

// Minor visual fix constants: nudge plastic seat backs behind and slightly lower
// than the alpha-cutout crowd strip planes so they never poke diagonally behind shoulders.
export const SEAT_BACK_OFFSET = Object.freeze({
  zDelta: -0.62,
  yOffset: 0.14,
  height: 0.34,
  depth: 0.12,
  tiltX: -0.03,
})

// Select up to `maxSections` outer corner grandstand sections for subtle flare smoke plumes.
export function selectFlareSmokeSections(grandstands, maxSections = 2) {
  if (!Array.isArray(grandstands) || maxSections <= 0) return []
  const corners = grandstands.filter((g) => !g.isMain)
  if (corners.length === 0) return grandstands.slice(0, maxSections)
  const picked = []
  // Spread picks across different corners (first and roughly middle/last)
  picked.push(corners[0])
  if (maxSections >= 2 && corners.length >= 2) {
    picked.push(corners[Math.floor(corners.length * 0.6)])
  }
  return picked.slice(0, maxSections)
}

// Map raceSession.state to 5-light start gantry state.
// Countdown illuminates 1..5 red lights sequentially; GO / running / paused / finished turns all 5 off.
// Optional `out` object allows zero-allocation reuse in the render loop.
export function computeStartLightsState(raceState, totalCountdownSeconds = 3, out = null) {
  const target = out ?? { litCount: 0, goActive: false, phase: 'idle' }
  if (!raceState || raceState.phase !== 'countdown') {
    const goActive = Boolean(
      raceState &&
      raceState.phase === 'running' &&
      Number(raceState.goFlashRemaining) > 0
    )
    target.litCount = 0
    target.goActive = goActive
    target.phase = raceState?.phase ?? 'idle'
    return target
  }

  const remaining = Math.max(0, Number(raceState.countdownRemaining) || 0)
  if (remaining <= 0) {
    target.litCount = 0
    target.goActive = true
    target.phase = 'running'
    return target
  }

  const total = Math.max(0.001, Number(totalCountdownSeconds) || 3)
  const progress = Math.min(1, Math.max(0, 1 - remaining / total))
  target.litCount = Math.min(5, Math.max(1, Math.floor(progress * 5) + 1))
  target.goActive = false
  target.phase = 'countdown'
  return target
}

// Digital marshal panel state ('GREEN' | 'YELLOW').
export function computeMarshalFlagState(raceState) {
  if (!raceState) return 'GREEN'
  if (raceState.phase === 'countdown' || raceState.phase === 'paused') return 'YELLOW'
  if (raceState.wrongWay) return 'YELLOW'
  return 'GREEN'
}

function formatWholeClock(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

// Format giant LED timing screen content from raceSession.state.
// `key` only changes on phase / mode / lap / leader / whole-second transitions so CanvasTexture
// is never redrawn every frame. Optional `out` object avoids per-frame allocations.
export function formatLedScreenState(raceState, out = null) {
  const target = out ?? { key: '', header: '', line1: '', line2: '', status: 'GREEN' }
  if (!raceState) {
    target.key = 'idle'
    target.header = 'APEX GRAND PRIX'
    target.line1 = 'TRACK READY'
    target.line2 = 'LIVE TIMING'
    target.status = 'GREEN'
    return target
  }

  const phase = String(raceState.phase ?? 'idle')
  const mode = String(raceState.modeLabel ?? 'TIME TRIAL').toUpperCase()
  const lap = Math.max(1, Number(raceState.currentLap) || 1)
  const totalLaps = Math.max(lap, Number(raceState.totalLaps) || 1)
  const wholeSec = Math.max(0, Math.floor(Number(raceState.totalTime) || 0))
  const cdLabel = phase === 'countdown' ? String(raceState.countdownDisplay || 'READY') : ''

  let leader = String(raceState.positionLabel ?? 'P1/1')
  if (Array.isArray(raceState.standings) && raceState.standings.length > 0) {
    const first = raceState.standings[0]
    leader = first?.name ? `LDR ${String(first.name).toUpperCase()}` : leader
  }

  const status = computeMarshalFlagState(raceState)
  target.key = `${phase}|${mode}|${lap}/${totalLaps}|${leader}|${wholeSec}|${cdLabel}|${status}`
  target.header = `APEX GP  •  ${mode}`
  if (phase === 'countdown') {
    target.line1 = `GRID START  ${cdLabel}`
    target.line2 = `LAPS ${totalLaps}  •  ${leader}`
  } else if (phase === 'finished') {
    target.line1 = 'CHEQUERED FLAG'
    target.line2 = `${leader}  •  ${formatWholeClock(wholeSec)}`
  } else if (phase === 'paused') {
    target.line1 = 'SESSION PAUSED'
    target.line2 = `LAP ${lap}/${totalLaps}  •  ${leader}`
  } else {
    target.line1 = `LAP ${lap}/${totalLaps}  •  ${formatWholeClock(wholeSec)}`
    target.line2 = `${leader}  •  FLAG ${status}`
  }
  target.status = status
  return target
}

export function minDistanceToCenterline(points, x, z) {
  let bestSq = Infinity
  for (let i = 0; i < points.length; i++) {
    const dx = x - points[i].x
    const dz = z - points[i].z
    const dSq = dx * dx + dz * dz
    if (dSq < bestSq) bestSq = dSq
  }
  return Math.sqrt(bestSq)
}

export function computeTrackCurvature(points) {
  const n = points.length
  const curvatures = new Array(n)
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n]
    const next = points[(i + 1) % n]
    const cross = prev.tx * next.tz - prev.tz * next.tx
    const dot = Math.max(-1, Math.min(1, prev.tx * next.tx + prev.tz * next.tz))
    const angle = Math.atan2(cross, dot)
    curvatures[i] = angle
  }
  return curvatures
}

function getBarrierOuterRadius(circuit) {
  return circuit.barrierOffset + (circuit.cfg?.barrierThickness ?? 1.0) * 0.5
}

function isClear(points, x, z, minClearance) {
  return minDistanceToCenterline(points, x, z) >= minClearance
}

function findMajorCorners(curvatures, maxCorners = 6, minSepSamples = 14) {
  const n = curvatures.length
  const candidates = []
  for (let i = 0; i < n; i++) {
    const mag = Math.abs(curvatures[i])
    if (mag > 0.08) {
      candidates.push({ index: i, mag, sign: curvatures[i] >= 0 ? 1 : -1 })
    }
  }
  candidates.sort((a, b) => b.mag - a.mag)

  const selected = []
  for (let i = 0; i < candidates.length && selected.length < maxCorners; i++) {
    const cand = candidates[i]
    let tooClose = false
    for (let j = 0; j < selected.length; j++) {
      const diff = Math.abs(cand.index - selected[j].index)
      const wrapDiff = Math.min(diff, n - diff)
      if (wrapDiff < minSepSamples) {
        tooClose = true
        break
      }
    }
    if (!tooClose) selected.push(cand)
  }
  return selected
}

function getArcPointBack(points, startIdx, distanceBack) {
  const n = points.length
  let acc = 0
  let idx = startIdx
  for (let step = 0; step < n; step++) {
    const prevIdx = (idx - 1 + n) % n
    const segLen = Math.hypot(points[idx].x - points[prevIdx].x, points[idx].z - points[prevIdx].z)
    acc += segLen
    idx = prevIdx
    if (acc >= distanceBack) return { point: points[idx], index: idx }
  }
  return { point: points[idx], index: idx }
}

function buildCurvedStadiumBlocks(points, centerIdx, outerSide, barrierOuter, standHalfDepth, blockIdPrefix, clusterBase) {
  const n = points.length
  const blocks = []
  const offsets = [-3, 0, 3]
  const cOffset = barrierOuter + standHalfDepth + 6.8
  for (let j = 0; j < offsets.length; j++) {
    const idx = (centerIdx + offsets[j] + n) % n
    const p = points[idx]
    const x = p.x + p.nx * cOffset * outerSide
    const z = p.z + p.nz * cOffset * outerSide
    if (isClear(points, x, z, barrierOuter + standHalfDepth + 1.8)) {
      const cluster = TEAM_FAN_CLUSTERS[(clusterBase + j) % TEAM_FAN_CLUSTERS.length]
      blocks.push({
        id: `${blockIdPrefix}-${j + 1}`,
        x,
        z,
        yaw: Math.atan2(-p.nx * outerSide, -p.nz * outerSide),
        width: 18,
        depth: standHalfDepth * 2,
        tiers: 6,
        upperTiers: 0,
        twoTier: false,
        isMain: false,
        clusterIndex: (clusterBase + j) % TEAM_FAN_CLUSTERS.length,
        accentColor: cluster.color,
      })
    }
  }
  return blocks
}

export function buildAtmosphereLayout(circuit, gridSlots = null) {
  const { points, barrierOffset, halfWidth, start } = circuit
  const n = points.length
  const barrierOuter = getBarrierOuterRadius(circuit)
  const curvatures = computeTrackCurvature(points)
  const majorCorners = findMajorCorners(curvatures, 6, 15)

  const p0 = points[0]
  const startYaw = start.yaw
  const resolvedSlots = Array.isArray(gridSlots) && gridSlots.length > 0
    ? gridSlots
    : buildGridSlots(circuit)

  // 1. Two-tier covered main pit grandstand spanning the grid (+1 side)
  const grandstands = []
  const standHalfDepth = 8.0
  const standOffset = barrierOuter + standHalfDepth + 5.8

  const mainStandOffsets = [-42, 0, 42]
  for (let i = 0; i < mainStandOffsets.length; i++) {
    const zOff = mainStandOffsets[i]
    const x = p0.x + p0.nx * standOffset + p0.tx * zOff
    const z = p0.z + p0.nz * standOffset + p0.tz * zOff
    if (isClear(points, x, z, barrierOuter + standHalfDepth + 1.5)) {
      const clusterIndex = i % TEAM_FAN_CLUSTERS.length
      grandstands.push({
        id: `main-grandstand-${i + 1}`,
        x,
        z,
        yaw: Math.atan2(-p0.nx, -p0.nz),
        width: 38,
        depth: standHalfDepth * 2,
        tiers: 5,
        upperTiers: 4,
        twoTier: true,
        isMain: true,
        clusterIndex,
        accentColor: TEAM_FAN_CLUSTERS[clusterIndex].color,
      })
    }
  }

  // Curved/angled stadium grandstands overlooking: Turn 1, a fast sweeping corner, and the final corner.
  const orderedByLap = [...majorCorners].sort((a, b) => a.index - b.index)
  const turn1 = orderedByLap[0] ?? majorCorners[0]
  const finalCorner = orderedByLap[orderedByLap.length - 1] ?? majorCorners[majorCorners.length - 1]
  // Pick a distinct mid-lap sweeping corner
  let sweeping = null
  for (let i = 0; i < orderedByLap.length; i++) {
    const c = orderedByLap[i]
    if (c !== turn1 && c !== finalCorner && c.index > n * 0.2 && c.index < n * 0.8) {
      sweeping = c
      break
    }
  }
  if (!sweeping && orderedByLap.length >= 2) {
    sweeping = orderedByLap[Math.floor(orderedByLap.length * 0.5)]
  }

  const cornerTargets = [
    { corner: turn1, prefix: 'corner-turn1-stadium', clusterBase: 0 },
    { corner: sweeping, prefix: 'corner-sweeping-stadium', clusterBase: 2 },
    { corner: finalCorner, prefix: 'corner-final-stadium', clusterBase: 3 },
  ]
  const usedCornerIndices = new Set()
  for (let i = 0; i < cornerTargets.length; i++) {
    const ct = cornerTargets[i]
    if (!ct.corner || usedCornerIndices.has(ct.corner.index)) continue
    usedCornerIndices.add(ct.corner.index)
    const outerSide = ct.corner.sign >= 0 ? -1 : 1
    const blocks = buildCurvedStadiumBlocks(
      points,
      ct.corner.index,
      outerSide,
      barrierOuter,
      7.2,
      ct.prefix,
      ct.clusterBase
    )
    for (let b = 0; b < blocks.length; b++) grandstands.push(blocks[b])
  }

  // 2. Grade 1 pit building (opposite main grandstand, side -1) with 10 team-colored garage bays
  const pitSide = -1
  const pitAnchor = points[4]
  const pitBuildingDepth = 11.0
  const pitBuildingLength = 76.0
  const pitBuildingOffset = barrierOuter + 8.5 + pitBuildingDepth * 0.5
  const pitCenterX = pitAnchor.x + pitAnchor.nx * pitBuildingOffset * pitSide
  const pitCenterZ = pitAnchor.z + pitAnchor.nz * pitBuildingOffset * pitSide
  const pitYaw = Math.atan2(-pitAnchor.nx * pitSide, -pitAnchor.nz * pitSide)

  const pitWallOffset = barrierOuter + 1.8
  const pitWall = {
    x: pitAnchor.x + pitAnchor.nx * pitWallOffset * pitSide,
    z: pitAnchor.z + pitAnchor.nz * pitWallOffset * pitSide,
    yaw: Math.atan2(pitAnchor.tx, pitAnchor.tz),
    length: pitBuildingLength + 16,
    height: 1.5,
    thickness: 0.7,
  }

  const towerAnchor = points[8]
  const timingTowerOffset = barrierOuter + 9.0
  const timingTower = {
    x: towerAnchor.x + towerAnchor.nx * timingTowerOffset * pitSide,
    z: towerAnchor.z + towerAnchor.nz * timingTowerOffset * pitSide,
    yaw: Math.atan2(-towerAnchor.nx * pitSide, -towerAnchor.nz * pitSide),
    width: 7.4,
    depth: 7.4,
    height: 16.5,
    mastHeight: 4.5,
  }

  const canopyTents = []
  for (let i = 0; i < 4; i++) {
    const tAnchor = points[1 + i * 2]
    const tOffset = pitBuildingOffset + pitBuildingDepth * 0.5 + 7.2
    const tx = tAnchor.x + tAnchor.nx * tOffset * pitSide
    const tz = tAnchor.z + tAnchor.nz * tOffset * pitSide
    if (isClear(points, tx, tz, barrierOuter + 4.5)) {
      canopyTents.push({
        x: tx,
        z: tz,
        yaw: Math.atan2(-tAnchor.nx * pitSide, -tAnchor.nz * pitSide),
        color: i % 2 === 0 ? 0xe1062c : 0xf1f5f9,
      })
    }
  }

  // Crisp pit-lane exit blend line & pit speed-limit sign (80) strictly outside barrier
  const exitAnchor = points[10]
  const pitExitLine = {
    x: exitAnchor.x + exitAnchor.nx * (barrierOuter + 3.2) * pitSide,
    z: exitAnchor.z + exitAnchor.nz * (barrierOuter + 3.2) * pitSide,
    yaw: Math.atan2(exitAnchor.tx, exitAnchor.tz),
    length: 30,
    width: 1.0,
  }

  const signAnchor = points[11]
  const pitSpeedSign = {
    x: signAnchor.x + signAnchor.nx * (barrierOuter + 2.8) * pitSide,
    z: signAnchor.z + signAnchor.nz * (barrierOuter + 2.8) * pitSide,
    yaw: Math.atan2(-signAnchor.nx * pitSide, -signAnchor.nz * pitSide),
    label: String(PIT_SPEED_LIMIT_KMH),
    limitKmh: PIT_SPEED_LIMIT_KMH,
  }

  const pitComplex = {
    building: {
      x: pitCenterX,
      z: pitCenterZ,
      yaw: pitYaw,
      length: pitBuildingLength,
      depth: pitBuildingDepth,
      height: 9.2,
      bays: GARAGE_BAY_COUNT,
      hasGlassSuites: true,
      hasParapet: true,
      hasCantilever: true,
    },
    pitWall,
    timingTower,
    canopyTents,
    pitExitLine,
    pitSpeedSign,
  }

  // 3. Painted starting grid brackets & pole-position marker (aligned strictly to gridSlots)
  const startingGrid = resolvedSlots.map((slot, idx) => ({
    gridIndex: slot.gridIndex ?? idx,
    x: slot.x,
    z: slot.z,
    yaw: slot.yaw,
    isPole: (slot.gridIndex ?? idx) === 0,
    boxWidth: 2.8,
    boxLength: 5.2,
    bracketThickness: 0.22,
  }))

  // 4. Cantilevered start/finish gantry with 5 lights + mid-grid repeater bar
  const gantryPillarOffset = barrierOuter + 1.8
  const startGantry = {
    x: p0.x,
    z: p0.z,
    yaw: startYaw,
    span: gantryPillarOffset * 2,
    height: 8.8,
    lightCount: 5,
    pillarOffset: gantryPillarOffset,
  }

  const { point: repPt } = getArcPointBack(points, 0, 14)
  const repeaterBar = {
    x: repPt.x,
    z: repPt.z,
    yaw: Math.atan2(repPt.tx, repPt.tz),
    span: gantryPillarOffset * 2,
    height: 7.4,
    lightCount: 5,
    pillarOffset: gantryPillarOffset,
  }

  // 5. Giant trackside LED timing screens (3 screens, CanvasTexture updated only on change)
  const screenIndices = [
    { idx: 6, side: 1, label: 'MAIN' },
    { idx: turn1 ? (turn1.index + 3) % n : Math.floor(n * 0.16), side: turn1 ? (turn1.sign >= 0 ? -1 : 1) : 1, label: 'TURN 1' },
    { idx: Math.floor(n * 0.56), side: 1, label: 'SECTOR 2' },
  ]
  const ledScreens = []
  for (let i = 0; i < screenIndices.length; i++) {
    const cfg = screenIndices[i]
    const sp = points[cfg.idx % n]
    const off = barrierOuter + 4.4
    const x = sp.x + sp.nx * off * cfg.side
    const z = sp.z + sp.nz * off * cfg.side
    if (isClear(points, x, z, barrierOuter + 2.6)) {
      ledScreens.push({
        id: `led-screen-${i + 1}`,
        label: cfg.label,
        x,
        z,
        yaw: Math.atan2(-sp.nx * cfg.side, -sp.nz * cfg.side),
        width: 12.0,
        height: 6.2,
        elevation: 4.8,
      })
    }
  }

  // 6. Overhead fictional sponsor bridge arches (strictly clear of track & barriers)
  const bridgeIndices = [Math.floor(n * 0.32), Math.floor(n * 0.72)]
  const bridges = []
  for (let i = 0; i < bridgeIndices.length; i++) {
    const bp = points[bridgeIndices[i]]
    const pillarOff = barrierOuter + 2.4
    bridges.push({
      id: `bridge-${i + 1}`,
      x: bp.x,
      z: bp.z,
      yaw: Math.atan2(bp.tx, bp.tz),
      span: pillarOff * 2,
      pillarOffset: pillarOff,
      clearanceY: 9.2,
      sponsor: FICTIONAL_SPONSORS[(i * 2 + 1) % FICTIONAL_SPONSORS.length],
    })
  }

  // 7. Tire barrier stacks at outer corner runoffs (red/white alternating)
  const tireStacks = []
  for (let i = 0; i < n; i++) {
    const mag = Math.abs(curvatures[i])
    if (mag < 0.055) continue
    const p = points[i]
    const outerSide = curvatures[i] >= 0 ? -1 : 1
    const tOffset = barrierOuter + 1.25
    const x = p.x + p.nx * tOffset * outerSide
    const z = p.z + p.nz * tOffset * outerSide
    if (isClear(points, x, z, barrierOuter + 0.65)) {
      tireStacks.push({
        x,
        z,
        yaw: Math.atan2(p.tx, p.tz),
        isRed: tireStacks.length % 2 === 0,
      })
    }
  }

  // 8. TECPRO-style modular alternating red/white and blue/white corner barriers
  const tecproBarriers = []
  for (let i = 0; i < majorCorners.length; i++) {
    const corner = majorCorners[i]
    const useBlue = i % 2 === 1
    const outerSide = corner.sign >= 0 ? -1 : 1
    for (let k = -3; k <= 3; k++) {
      const idx = (corner.index + k + n) % n
      const p = points[idx]
      const off = barrierOuter + 2.15
      const x = p.x + p.nx * off * outerSide
      const z = p.z + p.nz * off * outerSide
      if (isClear(points, x, z, barrierOuter + 1.0)) {
        const isWhite = (k + 3) % 2 === 1
        tecproBarriers.push({
          x,
          z,
          yaw: Math.atan2(p.tx, p.tz),
          length: 2.6,
          height: 1.15,
          depth: 0.9,
          color: isWhite ? 0xf1f5f9 : (useBlue ? 0x2563eb : 0xe1062c),
          scheme: useBlue ? 'blue-white' : 'red-white',
        })
      }
    }
  }

  // 9. Angled-top catch fencing panels behind barriers
  const catchFencePanels = []
  for (let i = 0; i < n; i += 2) {
    const p = points[i]
    const isCorner = Math.abs(curvatures[i]) > 0.05
    const sides = isCorner ? [-1, 1] : [i % 4 === 0 ? 1 : -1]
    for (let s = 0; s < sides.length; s++) {
      const side = sides[s]
      const fOffset = barrierOuter + 0.9
      const x = p.x + p.nx * fOffset * side
      const z = p.z + p.nz * fOffset * side
      if (isClear(points, x, z, barrierOuter + 0.4)) {
        catchFencePanels.push({
          x,
          z,
          yaw: Math.atan2(p.tx, p.tz),
          length: 9.5,
          height: 3.4,
          side,
        })
      }
    }
  }

  // 10. Glowing digital marshal flag panels along outer debris fencing
  const marshalPanels = []
  for (let i = 0; i < n; i += 10) {
    const p = points[i]
    const side = curvatures[i] >= 0 ? -1 : 1
    const off = barrierOuter + 1.15
    const x = p.x + p.nx * off * side
    const z = p.z + p.nz * off * side
    if (isClear(points, x, z, barrierOuter + 0.6)) {
      marshalPanels.push({
        x,
        z,
        yaw: Math.atan2(-p.nx * side, -p.nz * side),
        width: 1.4,
        height: 1.0,
        elevation: 4.1,
      })
    }
  }

  // 11. Fictional sponsor ad boards strictly outside barriers
  const sponsorBoards = []
  for (let i = 0; i < n; i += 5) {
    const p = points[i]
    const side = (i / 5) % 2 === 0 ? 1 : -1
    const bOffset = barrierOuter + 1.9
    const x = p.x + p.nx * bOffset * side
    const z = p.z + p.nz * bOffset * side
    if (isClear(points, x, z, barrierOuter + 1.1)) {
      sponsorBoards.push({
        x,
        z,
        yaw: Math.atan2(-p.nx * side, -p.nz * side),
        sponsor: FICTIONAL_SPONSORS[sponsorBoards.length % FICTIONAL_SPONSORS.length],
        width: 7.5,
        height: 1.8,
      })
    }
  }

  // 12. Braking distance boards (150, 100, 50) ahead of major corners
  const brakingBoards = []
  for (let i = 0; i < Math.min(4, majorCorners.length); i++) {
    const corner = majorCorners[i]
    const side = corner.sign >= 0 ? -1 : 1
    for (let b = 0; b < BRAKING_DISTANCES.length; b++) {
      const dist = BRAKING_DISTANCES[b]
      const arcDist = dist * 0.42
      const { point: bp } = getArcPointBack(points, corner.index, arcDist)
      const off = barrierOuter + 2.5
      const x = bp.x + bp.nx * off * side
      const z = bp.z + bp.nz * off * side
      if (isClear(points, x, z, barrierOuter + 1.4)) {
        brakingBoards.push({
          distance: dist,
          label: String(dist),
          x,
          z,
          yaw: Math.atan2(-bp.tx, -bp.tz),
        })
      }
    }
  }

  // 13. Marshal posts with small flag accents
  const marshalPosts = []
  for (let i = 0; i < majorCorners.length; i++) {
    const corner = majorCorners[i]
    const p = points[corner.index]
    const side = corner.sign >= 0 ? 1 : -1
    const off = barrierOuter + 3.1
    const x = p.x + p.nx * off * side
    const z = p.z + p.nz * off * side
    if (isClear(points, x, z, barrierOuter + 1.8)) {
      marshalPosts.push({
        x,
        z,
        yaw: Math.atan2(-p.nx * side, -p.nz * side),
        flagColor: i % 2 === 0 ? 0xfacc15 : 0x16c784,
      })
    }
  }

  // 14. White tensile Fan Zone canopy roofs behind main grandstand concourse
  const fanZoneCanopies = []
  const fzOffset = standOffset + standHalfDepth + 14
  for (let i = -2; i <= 2; i++) {
    const zOff = i * 16
    const x = p0.x + p0.nx * fzOffset + p0.tx * zOff
    const z = p0.z + p0.nz * fzOffset + p0.tz * zOff
    if (isClear(points, x, z, barrierOuter + 12)) {
      fanZoneCanopies.push({
        x,
        z,
        yaw: Math.atan2(-p0.nx, -p0.nz),
        radius: 6.0,
        height: 4.4,
      })
    }
  }

  // 15. Distant low-poly circuit hotel / paddock skyline silhouette
  const skylineBuildings = []
  const cx = circuit.bounds.centerX
  const cz = circuit.bounds.centerZ
  const baseRadius = Math.max(circuit.bounds.halfX, circuit.bounds.halfZ) + 75
  const count = 16
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + 0.12
    const r = baseRadius + ((i * 29) % 45)
    const x = cx + Math.cos(angle) * r
    const z = cz + Math.sin(angle) * r
    const width = 22 + ((i * 13) % 24)
    const depth = 16 + ((i * 11) % 18)
    const height = 28 + ((i * 19) % 46)
    if (isClear(points, x, z, barrierOuter + 40)) {
      skylineBuildings.push({
        x,
        z,
        yaw: -angle,
        width,
        depth,
        height,
        shade: i % 3 === 0 ? 0x1e293b : (i % 3 === 1 ? 0x263244 : 0x16202e),
      })
    }
  }

  // 16. Taller trackside floodlights around the circuit
  const floodlights = []
  for (let i = 0; i < n; i += 9) {
    const p = points[i]
    const side = (i / 9) % 2 === 0 ? 1 : -1
    const off = barrierOuter + 3.8
    const x = p.x + p.nx * off * side
    const z = p.z + p.nz * off * side
    if (isClear(points, x, z, barrierOuter + 2.2)) {
      floodlights.push({
        x,
        z,
        yaw: Math.atan2(-p.nx * side, -p.nz * side),
        height: 12.5,
      })
    }
  }

  return {
    barrierOffset,
    barrierOuter,
    halfWidth,
    grandstands,
    pitComplex,
    startingGrid,
    startGantry,
    repeaterBar,
    ledScreens,
    bridges,
    tireStacks,
    tecproBarriers,
    catchFencePanels,
    marshalPanels,
    sponsorBoards,
    brakingBoards,
    marshalPosts,
    fanZoneCanopies,
    skylineBuildings,
    floodlights,
  }
}
