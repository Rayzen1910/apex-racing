// Pure-JS closed-loop fictional Formula circuit generator.
// Zero Three.js or cannon-es imports so Node unit tests can run it directly.

export const TRACK_SCALE = 2.0

export const TRACK_CONFIG = {
  samples: 240,
  width: 18,         // drivable asphalt width (m)
  kerbWidth: 1.2,    // kerb strip width per side (m)
  runoffWidth: 5.0,  // gravel runoff width per side (m)
  barrierHeight: 1.6,
  barrierThickness: 1.0,
  checkpointCount: 6, // includes start/finish at index 0
}

// Closed-loop control points (x, z in meters before TRACK_SCALE) forming a fictional GP circuit
// with a long main straight, sweeping S-curves, hairpin, and fast chicane.
const RAW_CONTROL_POINTS = [
  [0, -180],     // start/finish straight
  [0, -80],
  [0, 60],
  [10, 150],     // T1 fast right
  [75, 195],
  [155, 175],    // T2 sweeping right
  [195, 110],
  [170, 35],     // S-curves
  [115, 10],
  [120, -60],    // inner right
  [185, -105],
  [215, -175],   // hairpin
  [165, -235],
  [90, -230],    // back straight
  [30, -225],
]

export const CONTROL_POINTS = RAW_CONTROL_POINTS.map(([x, z]) => [x * TRACK_SCALE, z * TRACK_SCALE])

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t
  const t3 = t2 * t
  return (
    0.5 * (
      (2 * p1) +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    )
  )
}

function sampleClosedSpline(controlPoints, numSamples) {
  const n = controlPoints.length
  const dense = []
  const stepsPerSeg = 20
  for (let i = 0; i < n; i++) {
    const p0 = controlPoints[(i - 1 + n) % n]
    const p1 = controlPoints[i]
    const p2 = controlPoints[(i + 1) % n]
    const p3 = controlPoints[(i + 2) % n]
    for (let j = 0; j < stepsPerSeg; j++) {
      const t = j / stepsPerSeg
      dense.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        z: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
      })
    }
  }

  // Compute cumulative arc length
  const cumLen = [0]
  let total = 0
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1]
    const b = dense[i % dense.length]
    total += Math.hypot(b.x - a.x, b.z - a.z)
    cumLen.push(total)
  }

  // Resample uniformly by arc length
  const points = []
  let idx = 0
  for (let i = 0; i < numSamples; i++) {
    const target = (i / numSamples) * total
    while (idx < dense.length - 1 && cumLen[idx + 1] < target) idx++
    const segStart = cumLen[idx]
    const segLen = Math.max(1e-6, cumLen[idx + 1] - segStart)
    const u = (target - segStart) / segLen
    const a = dense[idx]
    const b = dense[(idx + 1) % dense.length]
    points.push({
      x: a.x + (b.x - a.x) * u,
      z: a.z + (b.z - a.z) * u,
      s: target,
    })
  }
  return { points, length: total }
}

export function createCircuitData(overrides = {}) {
  const cfg = { ...TRACK_CONFIG, ...overrides }
  const scale = Number.isFinite(overrides.scale) && overrides.scale > 0 ? overrides.scale : TRACK_SCALE
  const controlPts = scale === TRACK_SCALE
    ? CONTROL_POINTS
    : RAW_CONTROL_POINTS.map(([x, z]) => [x * scale, z * scale])
  const halfWidth = cfg.width * 0.5
  const kerbOffset = halfWidth + cfg.kerbWidth
  const barrierOffset = kerbOffset + cfg.runoffWidth

  const { points, length } = sampleClosedSpline(controlPts, cfg.samples)
  const n = points.length

  // Compute tangents, right-hand normals, and curvature
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n]
    const curr = points[i]
    const next = points[(i + 1) % n]
    const dx = next.x - prev.x
    const dz = next.z - prev.z
    const len = Math.hypot(dx, dz) || 1
    curr.tx = dx / len
    curr.tz = dz / len
    // Right normal in XZ plane (clockwise from +Z toward -X)
    curr.nx = -curr.tz
    curr.nz = curr.tx
  }

  // Build bounding box
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (let i = 0; i < n; i++) {
    const p = points[i]
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.z < minZ) minZ = p.z
    if (p.z > maxZ) maxZ = p.z
  }
  const margin = barrierOffset + 40
  const bounds = {
    minX: minX - margin,
    maxX: maxX + margin,
    minZ: minZ - margin,
    maxZ: maxZ + margin,
    centerX: (minX + maxX) * 0.5,
    centerZ: (minZ + maxZ) * 0.5,
    halfX: (maxX - minX) * 0.5 + margin,
    halfZ: (maxZ - minZ) * 0.5 + margin,
  }

  // Build left & right primitive Box barrier segments along the loop
  const segments = []
  for (let i = 0; i < n; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    for (const side of [-1, 1]) {
      const ax = a.x + a.nx * barrierOffset * side
      const az = a.z + a.nz * barrierOffset * side
      const bx = b.x + b.nx * barrierOffset * side
      const bz = b.z + b.nz * barrierOffset * side
      const dx = bx - ax
      const dz = bz - az
      const segLen = Math.hypot(dx, dz)
      // Overlap slightly so box corners have zero gaps
      const halfLen = segLen * 0.5 + 0.35
      segments.push({
        side,
        index: i,
        x: (ax + bx) * 0.5,
        y: cfg.barrierHeight * 0.5,
        z: (az + bz) * 0.5,
        yaw: Math.atan2(dx, dz),
        halfX: cfg.barrierThickness * 0.5,
        halfY: cfg.barrierHeight * 0.5,
        halfZ: halfLen,
      })
    }
  }

  // Ordered checkpoints evenly distributed around the loop (index 0 = start/finish)
  const checkpoints = []
  for (let c = 0; c < cfg.checkpointCount; c++) {
    const idx = Math.floor((c / cfg.checkpointCount) * n) % n
    const p = points[idx]
    checkpoints.push({
      index: c,
      isStartFinish: c === 0,
      x: p.x,
      z: p.z,
      tx: p.tx,
      tz: p.tz,
      nx: p.nx,
      nz: p.nz,
      halfWidth: barrierOffset,
      s: p.s,
    })
  }

  const p0 = points[0]
  const start = {
    x: p0.x,
    z: p0.z,
    yaw: Math.atan2(p0.tx, p0.tz),
  }

  return {
    cfg,
    points,
    length,
    width: cfg.width,
    halfWidth,
    kerbOffset,
    barrierOffset,
    bounds,
    segments,
    checkpoints,
    start,
  }
}
