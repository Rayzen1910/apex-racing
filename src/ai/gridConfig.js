// Fictional grid roster and staggered start-slot generator.
// Pure JS (no Three.js, cannon-es, or DOM imports).

export const DEFAULT_GRID_ROSTER = Object.freeze([
  Object.freeze({
    id: 'player',
    name: 'YOU',
    team: 'Apex Racing',
    isPlayer: true,
    livery: Object.freeze({ primary: 0xd7263d, accent: 0xf2f2f2, helmet: 0xf2f2f2 }),
  }),
  Object.freeze({
    id: 'ai-1',
    name: 'K. Voss',
    team: 'Valkyrie Motorsport',
    isPlayer: false,
    livery: Object.freeze({ primary: 0x00a8e8, accent: 0x0e1116, helmet: 0xf5b700 }),
    aiConfig: Object.freeze({ pace: 0.88, preferredLineOffset: 3.6 }),
  }),
  Object.freeze({
    id: 'ai-2',
    name: 'L. Moretti',
    team: 'Solaris GP',
    isPlayer: false,
    livery: Object.freeze({ primary: 0xf59e0b, accent: 0x181d25, helmet: 0xffffff }),
    aiConfig: Object.freeze({ pace: 0.82, preferredLineOffset: -3.6 }),
  }),
  Object.freeze({
    id: 'ai-3',
    name: 'T. Sato',
    team: 'Veridian Works',
    isPlayer: false,
    livery: Object.freeze({ primary: 0x10b981, accent: 0x0e1116, helmet: 0xe5e7eb }),
    aiConfig: Object.freeze({ pace: 0.76, preferredLineOffset: 0.0 }),
  }),
])

// Sample a point at signed arc-length distance along the closed spline.
function sampleAtArcLength(circuit, sRaw) {
  const pts = circuit.points
  const n = pts.length
  const total = circuit.length
  const s = ((sRaw % total) + total) % total
  let idx = 0
  for (let i = 0; i < n; i++) {
    if (pts[i].s <= s) idx = i
    else break
  }
  const a = pts[idx]
  const b = pts[(idx + 1) % n]
  const nextS = idx === n - 1 ? total : b.s
  const segLen = Math.max(1e-6, nextS - a.s)
  const u = (s - a.s) / segLen
  const tx = a.tx + (b.tx - a.tx) * u
  const tz = a.tz + (b.tz - a.tz) * u
  const tLen = Math.hypot(tx, tz) || 1
  const utx = tx / tLen
  const utz = tz / tLen
  return {
    x: a.x + (b.x - a.x) * u,
    z: a.z + (b.z - a.z) * u,
    tx: utx,
    tz: utz,
    nx: -utz,
    nz: utx,
    s,
  }
}

// Build staggered start slots behind/beside the player on the start straight.
// Slot 0 (player) stays at circuit.start (back=0, lateral=0) to preserve Phase 4 baseline.
export function buildGridSlots(circuit, roster = DEFAULT_GRID_ROSTER) {
  const maxLat = Math.max(0, circuit.halfWidth - 3.0)
  const lateralOffset = Math.min(3.8, maxLat)
  const rowSpacing = 9.0

  return roster.map((entry, i) => {
    if (i === 0) {
      return {
        ...entry,
        gridIndex: 0,
        x: circuit.start.x,
        z: circuit.start.z,
        yaw: circuit.start.yaw,
        s: 0,
      }
    }
    const back = i * rowSpacing
    const side = (i % 2 === 1 ? 1 : -1) * lateralOffset
    const p = sampleAtArcLength(circuit, -back)
    return {
      ...entry,
      gridIndex: i,
      x: p.x + p.nx * side,
      z: p.z + p.nz * side,
      yaw: Math.atan2(p.tx, p.tz),
      s: p.s,
    }
  })
}
