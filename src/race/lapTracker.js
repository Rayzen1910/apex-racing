// Ordered checkpoint crossing detection & lap validation.
// Uses 2D segment intersection with forward-direction dot product.
// Zero per-frame allocations inside step().

export function createLapTracker(checkpoints) {
  const count = checkpoints.length
  let prevX = null
  let prevZ = null

  const state = {
    lap: 1,
    currentLapTime: 0,
    lastLapTime: null,
    bestLapTime: null,
    nextCheckpoint: 1 % count,
    checkpointsPassed: 0,
    totalCheckpoints: count,
    wrongWay: false,
    lapJustCompleted: false,
  }

  function crossedGate(ax, az, bx, bz, cp) {
    // Project endpoints onto gate normal (forward) and tangent (lateral)
    const rx = ax - cp.x
    const rz = az - cp.z
    const sx = bx - cp.x
    const sz = bz - cp.z

    const dPrev = rx * cp.tx + rz * cp.tz
    const dCurr = sx * cp.tx + sz * cp.tz

    // Must cross from behind (< 0) to ahead (>= 0)
    if (!(dPrev < 0 && dCurr >= 0)) return false

    const t = dPrev / (dPrev - dCurr)
    const hx = rx + (sx - rx) * t
    const hz = rz + (sz - rz) * t
    const lat = Math.abs(hx * cp.nx + hz * cp.nz)
    return lat <= cp.halfWidth
  }

  return {
    state,
    seed(x, z) {
      prevX = x
      prevZ = z
    },
    reset(full = false) {
      prevX = null
      prevZ = null
      state.currentLapTime = 0
      state.nextCheckpoint = 1 % count
      state.checkpointsPassed = 0
      state.wrongWay = false
      state.lapJustCompleted = false
      if (full) {
        state.lap = 1
        state.lastLapTime = null
        state.bestLapTime = null
      }
    },
    step(x, z, dt) {
      state.lapJustCompleted = false
      state.currentLapTime += dt

      if (prevX === null || prevZ === null) {
        prevX = x
        prevZ = z
        return state
      }

      const dx = x - prevX
      const dz = z - prevZ
      if (dx * dx + dz * dz > 1e-8) {
        const target = checkpoints[state.nextCheckpoint]
        if (crossedGate(prevX, prevZ, x, z, target)) {
          if (target.isStartFinish) {
            if (state.checkpointsPassed >= count - 1) {
              state.lastLapTime = state.currentLapTime
              if (state.bestLapTime === null || state.lastLapTime < state.bestLapTime) {
                state.bestLapTime = state.lastLapTime
              }
              state.lap += 1
              state.currentLapTime = 0
              state.checkpointsPassed = 0
              state.nextCheckpoint = 1 % count
              state.lapJustCompleted = true
            }
          } else {
            state.checkpointsPassed += 1
            state.nextCheckpoint = (state.nextCheckpoint + 1) % count
          }
        }
        state.wrongWay = false
      }

      prevX = x
      prevZ = z
      return state
    },
  }
}
