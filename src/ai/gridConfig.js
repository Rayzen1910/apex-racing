// Fictional grid roster and staggered start-slot generator.
// Pure JS (no Three.js, cannon-es, or DOM imports).

export const DEFAULT_GRID_ROSTER = Object.freeze([
  Object.freeze({
    id: 'player',
    name: 'YOU',
    code: 'APX',
    number: 1,
    team: 'Apex Racing',
    isPlayer: true,
    livery: Object.freeze({ primary: 0xd7263d, accent: 0xf2f2f2, helmet: 0xf2f2f2, compound: 'soft' }),
  }),
  Object.freeze({
    id: 'ai-1',
    name: 'K. Voss',
    code: 'VOS',
    number: 7,
    team: 'Valkyrie Motorsport',
    isPlayer: false,
    livery: Object.freeze({ primary: 0x00a8e8, accent: 0x0e1116, helmet: 0xf5b700, compound: 'soft' }),
    aiConfig: Object.freeze({ pace: 0.98, preferredLineOffset: 4.2 }),
  }),
  Object.freeze({
    id: 'ai-2',
    name: 'L. Moretti',
    code: 'MRT',
    number: 14,
    team: 'Solaris GP',
    isPlayer: false,
    livery: Object.freeze({ primary: 0xf59e0b, accent: 0x181d25, helmet: 0xffffff, compound: 'medium' }),
    aiConfig: Object.freeze({ pace: 0.968, preferredLineOffset: -4.2 }),
  }),
  Object.freeze({
    id: 'ai-3',
    name: 'T. Sato',
    code: 'SAT',
    number: 22,
    team: 'Veridian Works',
    isPlayer: false,
    livery: Object.freeze({ primary: 0x10b981, accent: 0x0e1116, helmet: 0xe5e7eb, compound: 'soft' }),
    aiConfig: Object.freeze({ pace: 0.956, preferredLineOffset: 1.8 }),
  }),
  Object.freeze({
    id: 'ai-4',
    name: 'M. Lindqvist',
    code: 'LDQ',
    number: 19,
    team: 'Nordik Aero',
    isPlayer: false,
    livery: Object.freeze({ primary: 0xe2e8f0, accent: 0x2563eb, helmet: 0x38bdf8, compound: 'medium' }),
    aiConfig: Object.freeze({ pace: 0.944, preferredLineOffset: -1.8 }),
  }),
  Object.freeze({
    id: 'ai-5',
    name: 'R. Alvarez',
    code: 'ALV',
    number: 33,
    team: 'Cinder Engineering',
    isPlayer: false,
    livery: Object.freeze({ primary: 0xf97316, accent: 0x111827, helmet: 0xfef08a, compound: 'hard' }),
    aiConfig: Object.freeze({ pace: 0.932, preferredLineOffset: 4.6 }),
  }),
  Object.freeze({
    id: 'ai-6',
    name: 'J. Mensah',
    code: 'MNS',
    number: 44,
    team: 'Obsidian Dynamics',
    isPlayer: false,
    livery: Object.freeze({ primary: 0x8b5cf6, accent: 0xf3f5f8, helmet: 0xc4b5fd, compound: 'medium' }),
    aiConfig: Object.freeze({ pace: 0.92, preferredLineOffset: -4.6 }),
  }),
  Object.freeze({
    id: 'ai-7',
    name: 'D. Kowalski',
    code: 'KWL',
    number: 51,
    team: 'Kinetic Racing',
    isPlayer: false,
    livery: Object.freeze({ primary: 0xf43f5e, accent: 0x181d25, helmet: 0xfce7f3, compound: 'soft' }),
    aiConfig: Object.freeze({ pace: 0.908, preferredLineOffset: 0.0 }),
  }),
  Object.freeze({
    id: 'ai-8',
    name: 'H. Tanaka',
    code: 'TNK',
    number: 63,
    team: 'Azureline GP',
    isPlayer: false,
    livery: Object.freeze({ primary: 0x06b6d4, accent: 0x0f172a, helmet: 0xf8fafc, compound: 'hard' }),
    aiConfig: Object.freeze({ pace: 0.896, preferredLineOffset: 3.2 }),
  }),
  Object.freeze({
    id: 'ai-9',
    name: 'S. Moreau',
    code: 'MRU',
    number: 72,
    team: 'Helios Corse',
    isPlayer: false,
    livery: Object.freeze({ primary: 0xeab308, accent: 0x111827, helmet: 0x1e293b, compound: 'medium' }),
    aiConfig: Object.freeze({ pace: 0.884, preferredLineOffset: -3.2 }),
  }),
  Object.freeze({
    id: 'ai-10',
    name: 'A. Petrov',
    code: 'PTR',
    number: 84,
    team: 'Titan Foundry',
    isPlayer: false,
    livery: Object.freeze({ primary: 0x64748b, accent: 0xe1062c, helmet: 0xe2e8f0, compound: 'hard' }),
    aiConfig: Object.freeze({ pace: 0.872, preferredLineOffset: 3.4 }),
  }),
  Object.freeze({
    id: 'ai-11',
    name: 'C. Bennett',
    code: 'BNT',
    number: 95,
    team: 'Meridian Sport',
    isPlayer: false,
    livery: Object.freeze({ primary: 0x84cc16, accent: 0x0e1116, helmet: 0xf1f5f9, compound: 'medium' }),
    aiConfig: Object.freeze({ pace: 0.86, preferredLineOffset: -3.4 }),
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

// Build staggered 2-by-2 start slots behind the player on the start straight.
// Slot 0 (player) stays at circuit.start (back=0, lateral=0) to preserve baseline.
export function buildGridSlots(circuit, roster = DEFAULT_GRID_ROSTER) {
  const maxLat = Math.max(0, circuit.halfWidth - 3.0)
  const lateralOffset = Math.min(4.2, maxLat)
  const firstRowBack = 9.0
  const halfRowStep = 5.0

  const teamCounts = new Map()

  return roster.map((entry, i) => {
    const teamKey = String(entry.team || '').trim().toLowerCase()
    const teamCarIndex = teamKey ? (teamCounts.get(teamKey) ?? 0) : 0
    if (teamKey) teamCounts.set(teamKey, teamCarIndex + 1)

    if (i === 0) {
      return {
        ...entry,
        gridIndex: 0,
        teamCarIndex,
        x: circuit.start.x,
        z: circuit.start.z,
        yaw: circuit.start.yaw,
        s: 0,
      }
    }
    const back = firstRowBack + (i - 1) * halfRowStep
    const side = (i % 2 === 1 ? 1 : -1) * lateralOffset
    const p = sampleAtArcLength(circuit, -back)
    return {
      ...entry,
      gridIndex: i,
      teamCarIndex,
      x: p.x + p.nx * side,
      z: p.z + p.nz * side,
      yaw: Math.atan2(p.tx, p.tz),
      s: p.s,
    }
  })
}
