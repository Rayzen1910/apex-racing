// Pure-JS trackside atmosphere layout generator, density presets, and start-light mapping.
// Zero Three.js, cannon-es, or DOM imports so Node unit tests can run it directly.

export const FICTIONAL_SPONSORS = Object.freeze([
  'APEX',
  'VELOX',
  'SOLARIS',
  'VALKYRIE',
  'VERIDIAN',
  'KINETIC',
])

export const BRAKING_DISTANCES = Object.freeze([150, 100, 50])

export const GARAGE_BAY_COUNT = 8

// Density presets for trackside atmosphere scaling.
// 'low' stays minimal for mid-range Android; 'medium'/'high'/'ultra' unlock full detail.
export const ATMOSPHERE_DENSITY = Object.freeze({
  low: Object.freeze({
    tier: 'low',
    spectatorScale: 0.28,
    catchFencing: false,
    brakingBoards: false,
    marshalFlags: false,
    marshalPosts: false,
    sponsorBoards: true,
    sponsorScale: 0.45,
    tireStacks: true,
    tireStackScale: 0.5,
    bridges: true,
    floodlights: true,
    floodlightScale: 0.5,
    canopyTents: false,
  }),
  medium: Object.freeze({
    tier: 'medium',
    spectatorScale: 0.72,
    catchFencing: true,
    brakingBoards: true,
    marshalFlags: true,
    marshalPosts: true,
    sponsorBoards: true,
    sponsorScale: 0.85,
    tireStacks: true,
    tireStackScale: 0.85,
    bridges: true,
    floodlights: true,
    floodlightScale: 0.85,
    canopyTents: true,
  }),
  high: Object.freeze({
    tier: 'high',
    spectatorScale: 1.0,
    catchFencing: true,
    brakingBoards: true,
    marshalFlags: true,
    marshalPosts: true,
    sponsorBoards: true,
    sponsorScale: 1.0,
    tireStacks: true,
    tireStackScale: 1.0,
    bridges: true,
    floodlights: true,
    floodlightScale: 1.0,
    canopyTents: true,
  }),
  ultra: Object.freeze({
    tier: 'ultra',
    spectatorScale: 1.0,
    catchFencing: true,
    brakingBoards: true,
    marshalFlags: true,
    marshalPosts: true,
    sponsorBoards: true,
    sponsorScale: 1.0,
    tireStacks: true,
    tireStackScale: 1.0,
    bridges: true,
    floodlights: true,
    floodlightScale: 1.0,
    canopyTents: true,
  }),
})

export function getAtmosphereDensity(tier = 'medium') {
  return ATMOSPHERE_DENSITY[tier] ?? ATMOSPHERE_DENSITY.medium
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

// Compute outer edge clearance radius required so prop never overlaps Box barriers.
function getBarrierOuterRadius(circuit) {
  return circuit.barrierOffset + (circuit.cfg?.barrierThickness ?? 1.0) * 0.5
}

// Helper to verify a prop center (x, z) with footprint radius stays strictly outside barriers.
function isClear(points, x, z, minClearance) {
  return minDistanceToCenterline(points, x, z) >= minClearance
}

// Find top corner peaks separated by at least minSepSamples.
function findMajorCorners(curvatures, maxCorners = 5, minSepSamples = 14) {
  const n = curvatures.length
  const candidates = []
  for (let i = 0; i < n; i++) {
    const mag = Math.abs(curvatures[i])
    if (mag > 0.085) {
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

export function buildAtmosphereLayout(circuit) {
  const { points, barrierOffset, halfWidth, start } = circuit
  const n = points.length
  const barrierOuter = getBarrierOuterRadius(circuit)
  const curvatures = computeTrackCurvature(points)
  const majorCorners = findMajorCorners(curvatures, 5, 16)

  // Start/finish straight orientation (points[0] heads +Z, nx=-1, nz=0 -> side +1 is -X, side -1 is +X)
  const p0 = points[0]
  const startYaw = start.yaw

  // 1. Multi-tier covered grandstands along main straight (+1 side) and selected corner outsides
  const grandstands = []
  const standHalfDepth = 7.5
  const standWidth = 34
  const standOffset = barrierOuter + standHalfDepth + 5.5

  // Main straight grandstands (3 large covered stands along start/finish)
  const mainStandOffsets = [-40, 0, 42]
  for (let i = 0; i < mainStandOffsets.length; i++) {
    const zOff = mainStandOffsets[i]
    const x = p0.x + p0.nx * standOffset + p0.tx * zOff
    const z = p0.z + p0.nz * standOffset + p0.tz * zOff
    if (isClear(points, x, z, barrierOuter + standHalfDepth + 1.5)) {
      grandstands.push({
        id: `main-grandstand-${i + 1}`,
        x,
        z,
        yaw: Math.atan2(-p0.nx, -p0.nz), // face toward track
        width: standWidth,
        depth: standHalfDepth * 2,
        tiers: 6,
        isMain: true,
        accentColor: i % 2 === 0 ? 0xe1062c : 0x16c784,
      })
    }
  }

  // Corner grandstands outside top 2 corners
  for (let i = 0; i < Math.min(2, majorCorners.length); i++) {
    const c = majorCorners[i]
    const p = points[c.index]
    const outerSide = c.sign >= 0 ? -1 : 1
    const cOffset = barrierOuter + standHalfDepth + 6.5
    const x = p.x + p.nx * cOffset * outerSide
    const z = p.z + p.nz * cOffset * outerSide
    if (isClear(points, x, z, barrierOuter + standHalfDepth + 2.0)) {
      grandstands.push({
        id: `corner-grandstand-${i + 1}`,
        x,
        z,
        yaw: Math.atan2(-p.nx * outerSide, -p.nz * outerSide),
        width: 26,
        depth: standHalfDepth * 2,
        tiers: 5,
        isMain: false,
        accentColor: i === 0 ? 0x3b82f6 : 0xf59e0b,
      })
    }
  }

  // 2. Pit lane complex opposite the main grandstand (side -1 on main straight)
  const pitSide = -1
  const pitAnchor = points[4]
  const pitBuildingDepth = 10
  const pitBuildingLength = 68
  const pitBuildingOffset = barrierOuter + 8.5 + pitBuildingDepth * 0.5
  const pitCenterX = pitAnchor.x + pitAnchor.nx * pitBuildingOffset * pitSide
  const pitCenterZ = pitAnchor.z + pitAnchor.nz * pitBuildingOffset * pitSide
  const pitYaw = Math.atan2(-pitAnchor.nx * pitSide, -pitAnchor.nz * pitSide)

  const pitWallOffset = barrierOuter + 1.8
  const pitWall = {
    x: pitAnchor.x + pitAnchor.nx * pitWallOffset * pitSide,
    z: pitAnchor.z + pitAnchor.nz * pitWallOffset * pitSide,
    yaw: Math.atan2(pitAnchor.tx, pitAnchor.tz),
    length: pitBuildingLength + 12,
    height: 1.5,
    thickness: 0.7,
  }

  const towerAnchor = points[8]
  const timingTowerOffset = barrierOuter + 8.5
  const timingTower = {
    x: towerAnchor.x + towerAnchor.nx * timingTowerOffset * pitSide,
    z: towerAnchor.z + towerAnchor.nz * timingTowerOffset * pitSide,
    yaw: Math.atan2(-towerAnchor.nx * pitSide, -towerAnchor.nz * pitSide),
    width: 7,
    depth: 7,
    height: 15,
  }

  const canopyTents = []
  for (let i = 0; i < 4; i++) {
    const tAnchor = points[1 + i * 2]
    const tOffset = pitBuildingOffset + pitBuildingDepth * 0.5 + 6.5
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

  // Kerbed pit-exit visual strip placed strictly on pit side outside barrier
  const exitAnchor = points[10]
  const pitExitLine = {
    x: exitAnchor.x + exitAnchor.nx * (barrierOuter + 3.2) * pitSide,
    z: exitAnchor.z + exitAnchor.nz * (barrierOuter + 3.2) * pitSide,
    yaw: Math.atan2(exitAnchor.tx, exitAnchor.tz),
    length: 26,
    width: 1.0,
  }

  const pitComplex = {
    building: {
      x: pitCenterX,
      z: pitCenterZ,
      yaw: pitYaw,
      length: pitBuildingLength,
      depth: pitBuildingDepth,
      height: 8.5,
      bays: GARAGE_BAY_COUNT,
    },
    pitWall,
    timingTower,
    canopyTents,
    pitExitLine,
  }

  // 3. Overhead start/finish gantry with 5 functional red start lights
  const gantryPillarOffset = barrierOuter + 1.8
  const startGantry = {
    x: p0.x,
    z: p0.z,
    yaw: startYaw,
    span: gantryPillarOffset * 2,
    height: 8.6,
    lightCount: 5,
    pillarOffset: gantryPillarOffset,
  }

  // 4. Overhead fictional sponsor bridge arches (strictly clear of track & barriers)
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

  // 5. Tire barrier stacks at outer corner runoffs (red/white alternating)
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

  // 6. Catch fencing panels behind barriers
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
        })
      }
    }
  }

  // 7. Fictional sponsor ad boards strictly outside barriers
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

  // 8. Braking distance boards (150, 100, 50) ahead of major corners
  const brakingBoards = []
  for (let i = 0; i < Math.min(4, majorCorners.length); i++) {
    const corner = majorCorners[i]
    const side = corner.sign >= 0 ? -1 : 1 // outer side of approach
    for (let b = 0; b < BRAKING_DISTANCES.length; b++) {
      const dist = BRAKING_DISTANCES[b]
      // Scaled modestly to match circuit length while remaining unmistakable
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
          yaw: Math.atan2(-bp.tx, -bp.tz), // face oncoming driver
        })
      }
    }
  }

  // 9. Marshal posts with small flag accents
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

  // 10. Taller trackside floodlights around the circuit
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
    startGantry,
    bridges,
    tireStacks,
    catchFencePanels,
    sponsorBoards,
    brakingBoards,
    marshalPosts,
    floodlights,
  }
}
