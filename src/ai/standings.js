// Pure-JS live race standings calculator.
// Zero per-frame allocations inside update().

export function createStandingsTracker(circuit, racers) {
  const pts = circuit.points
  const n = pts.length
  const totalLen = circuit.length
  const count = racers.length

  // Pre-allocated entry pool & sorted array.
  const entries = racers.map((r, i) => ({
    id: r.id,
    name: r.name,
    team: r.team,
    isPlayer: Boolean(r.isPlayer),
    gridIndex: r.gridIndex ?? i,
    lap: 1,
    completedLaps: 0,
    checkpointsPassed: 0,
    progress: 0,
    finished: false,
    finishTime: Infinity,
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
    return pts[best].s
  }

  function compareEntries(a, b) {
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
      e.finished = Boolean(st.finished)
      e.finishTime = e.finished ? (st.finishTime ?? Infinity) : Infinity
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
      e.finishTime = Infinity
      e.position = i + 1
      sorted[i] = e
    }
    playerPosition = 1
    playerPositionLabel = `P1/${count}`
  }

  return {
    entries,
    sorted,
    update,
    reset,
    get playerPosition() { return playerPosition },
    get playerPositionLabel() { return playerPositionLabel },
  }
}
