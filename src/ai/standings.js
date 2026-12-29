// Pure-JS live race standings calculator.
// Zero per-frame allocations inside update().

function toCssHex(color, fallback = '#E1062C') {
  if (typeof color === 'string' && color.length > 0) return color
  if (typeof color === 'number' && Number.isFinite(color)) {
    return `#${(color & 0xffffff).toString(16).padStart(6, '0').toUpperCase()}`
  }
  return fallback
}

function resolveCode(racer) {
  if (typeof racer.code === 'string' && racer.code.trim().length > 0) {
    return racer.code.trim().toUpperCase().slice(0, 3)
  }
  const cleaned = String(racer.name || 'DRV').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
  return cleaned.slice(0, 3) || 'DRV'
}

export function createStandingsTracker(circuit, racers) {
  const pts = circuit.points
  const n = pts.length
  const totalLen = circuit.length
  const count = racers.length

  // Pre-allocated entry pool & sorted array.
  const entries = racers.map((r, i) => ({
    id: r.id,
    name: r.name,
    code: resolveCode(r),
    number: Number.isFinite(Number(r.number)) ? Number(r.number) : (r.gridIndex ?? i) + 1,
    color: toCssHex(r.color ?? r.livery?.primary),
    team: r.team,
    isPlayer: Boolean(r.isPlayer),
    gridIndex: r.gridIndex ?? i,
    lap: 1,
    completedLaps: 0,
    checkpointsPassed: 0,
    progress: 0,
    finished: false,
    dnf: false,
    finishTime: Infinity,
    rawFinishTime: Infinity,
    penaltySeconds: 0,
    pointsEarned: 0,
    position: i + 1,
  }))
  const sorted = entries.slice()

  let playerPosition = 1
  let playerPositionLabel = `P1/${count}`

  function nearestArcLength(x, z) {
    let best = 0
    let bestSq = Infinity
    for (let i = 0; i < n; i++) {
      const dx = x - pts[i].x
      const dz = z - pts[i].z
      const dSq = dx * dx + dz * dz
      if (dSq < bestSq) {
        bestSq = dSq
        best = i
      }
    }
    if (n < 2) return pts[best]?.s ?? 0

    // Project onto the two adjacent segments around best with zero allocations.
    const a0 = pts[(best - 1 + n) % n]
    const b0 = pts[best]
    const a1 = pts[best]
    const b1 = pts[(best + 1) % n]

    let vx = b0.x - a0.x
    let vz = b0.z - a0.z
    let lenSq = vx * vx + vz * vz
    let t0 = lenSq > 1e-8 ? ((x - a0.x) * vx + (z - a0.z) * vz) / lenSq : 0
    if (t0 < 0) t0 = 0
    else if (t0 > 1) t0 = 1
    let dx = x - (a0.x + vx * t0)
    let dz = z - (a0.z + vz * t0)
    const d0Sq = dx * dx + dz * dz

    vx = b1.x - a1.x
    vz = b1.z - a1.z
    lenSq = vx * vx + vz * vz
    let t1 = lenSq > 1e-8 ? ((x - a1.x) * vx + (z - a1.z) * vz) / lenSq : 0
    if (t1 < 0) t1 = 0
    else if (t1 > 1) t1 = 1
    dx = x - (a1.x + vx * t1)
    dz = z - (a1.z + vz * t1)
    const d1Sq = dx * dx + dz * dz

    const a = d0Sq <= d1Sq ? a0 : a1
    const b = d0Sq <= d1Sq ? b0 : b1
    const t = d0Sq <= d1Sq ? t0 : t1
    let ds = b.s - a.s
    if (ds < 0) ds += totalLen
    let s = a.s + ds * t
    if (s >= totalLen) s -= totalLen
    return s
  }

  function compareEntries(a, b) {
    if (a.dnf !== b.dnf) return a.dnf ? 1 : -1
    if (a.finished && b.finished) return a.finishTime - b.finishTime
    if (a.finished !== b.finished) return a.finished ? -1 : 1
    if (Math.abs(b.progress - a.progress) > 1e-4) return b.progress - a.progress
    return a.gridIndex - b.gridIndex
  }

  function update(states) {
    for (let i = 0; i < count; i++) {
      const st = states[i]
      const e = entries[i]
      const sRaw = nearestArcLength(st.x, st.z)
      // Cars starting slightly behind the start/finish line wrap to s near totalLen.
      // Treat them as negative distance behind the line so P1 stays ahead on grid.
      const s = st.checkpointsPassed === 0 && sRaw > totalLen * 0.7 ? sRaw - totalLen : sRaw
      const completedLaps = st.completedLaps ?? Math.max(0, (st.lap ?? 1) - 1)
      e.lap = st.lap ?? (completedLaps + 1)
      e.completedLaps = completedLaps
      e.checkpointsPassed = st.checkpointsPassed ?? 0
      e.progress = completedLaps * totalLen + s
      e.dnf = Boolean(st.dnf)
      e.finished = !e.dnf && Boolean(st.finished)
      e.penaltySeconds = Number(st.penaltySeconds) || 0
      e.rawFinishTime = e.finished ? (st.rawFinishTime ?? st.finishTime ?? Infinity) : Infinity
      e.finishTime = e.finished ? (st.finishTime ?? (e.rawFinishTime + e.penaltySeconds)) : Infinity
    }

    sorted.sort(compareEntries)
    for (let i = 0; i < count; i++) {
      const e = sorted[i]
      e.position = i + 1
      if (e.isPlayer) {
        playerPosition = e.position
        playerPositionLabel = `P${playerPosition}/${count}`
      }
    }
    return sorted
  }

  function reset() {
    for (let i = 0; i < count; i++) {
      const e = entries[i]
      e.lap = 1
      e.completedLaps = 0
      e.checkpointsPassed = 0
      e.progress = -e.gridIndex
      e.finished = false
      e.dnf = false
      e.finishTime = Infinity
      e.rawFinishTime = Infinity
      e.penaltySeconds = 0
      e.pointsEarned = 0
      e.position = i + 1
      sorted[i] = e
    }
    playerPosition = 1
    playerPositionLabel = `P1/${count}`
  }

  function setEntryMeta(id, patch = {}) {
    for (let i = 0; i < count; i++) {
      const e = entries[i]
      if (e.id !== id) continue
      if (patch.number !== undefined && Number.isFinite(Number(patch.number))) {
        e.number = Math.max(1, Math.min(99, Math.round(Number(patch.number))))
      }
      if (patch.color !== undefined) e.color = toCssHex(patch.color, e.color)
      if (patch.code !== undefined) e.code = resolveCode({ code: patch.code, name: e.name })
      return true
    }
    return false
  }

  return {
    entries,
    sorted,
    update,
    reset,
    setEntryMeta,
    get playerPosition() { return playerPosition },
    get playerPositionLabel() { return playerPositionLabel },
  }
}
