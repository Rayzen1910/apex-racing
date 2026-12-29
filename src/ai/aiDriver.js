// Pure-JS look-ahead racing line AI driver.
// Zero Three.js, cannon-es, or DOM imports so Node unit tests run directly.
// Emits unified input shape: { steer: -1..1, throttle: 0..1, brake: 0..1, handbrake: 0..1, reset, source: 'ai' }.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export const DEFAULT_AI_CONFIG = Object.freeze({
  pace: 0.85,
  maxSpeed: 62,              // m/s (~223 km/h game-tuning cap before pace scaling)
  minCornerSpeed: 12,        // m/s (~43 km/h)
  maxLatAccel: 14.5,         // m/s^2 game-tuning cornering grip budget
  maxBrakeDecel: 13.0,       // m/s^2 braking deceleration for look-ahead profile
  baseLookAhead: 12,         // m
  lookAheadGain: 0.36,       // s * speed
  minLookAhead: 10,          // m
  maxLookAhead: 30,          // m
  steerGain: 2.35,           // proportional gain from heading error (rad) to [-1, 1]
  speedDeadband: 1.5,        // m/s
  avoidRange: 18,            // m ahead to begin gentle overtaking offset
  avoidLatThreshold: 4.4,    // m lateral proximity to trigger offset / block turn-in
  avoidOffset: 3.0,          // m target lateral shift (clamped inside maxSafeOffset)
  blockRange: 10.5,          // m ahead to begin throttle lift / smooth braking
  blockLatThreshold: 2.8,    // m lateral window for direct forward blocking
  offsetBlendRate: 1.8,      // gentle lateral lane blend rate (1/s)
  steerSmoothRate: 12.0,     // mild steering smoothing rate (1/s)
  launchHoldDuration: 2.5,   // s to hold staggered launch lanes after start/reset
  preferredLineOffset: 0,    // m subtle racing line preference
  stuckSpeedThreshold: 1.2,  // m/s
  stuckTimeout: 2.6,         // s before safe reset pulse
})

export function createAiDriver(circuit, overrides = {}) {
  const cfg = { ...DEFAULT_AI_CONFIG, ...overrides }
  const pts = circuit.points
  const n = pts.length
  const segLen = circuit.length / n
  const maxSafeOffset = Math.max(1.0, circuit.halfWidth - 2.6)

  // Precompute signed curvature and braking-adjusted target speed per spline point.
  const curvature = new Float32Array(n)
  const targetSpeeds = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n]
    const next = pts[(i + 1) % n]
    const dtx = next.tx - prev.tx
    const dtz = next.tz - prev.tz
    const ds = Math.max(1e-3, 2 * segLen)
    const k = Math.hypot(dtx, dtz) / ds
    curvature[i] = k
    const vCurve = Math.sqrt(cfg.maxLatAccel / Math.max(k, 1e-4))
    targetSpeeds[i] = clamp(vCurve, cfg.minCornerSpeed, cfg.maxSpeed)
  }

  // Backward braking pass (2 laps around closed loop) so AI brakes BEFORE corners.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = n - 1; i >= 0; i--) {
      const next = (i + 1) % n
      const vNext = targetSpeeds[next]
      const vAllowed = Math.sqrt(vNext * vNext + 2 * cfg.maxBrakeDecel * segLen)
      if (vAllowed < targetSpeeds[i]) {
        targetSpeeds[i] = vAllowed
      }
    }
  }

  // Reusable output object (zero per-frame allocations).
  const out = {
    steer: 0,
    throttle: 0,
    brake: 0,
    handbrake: 0,
    reset: false,
    source: 'ai',
  }

  let lastIdx = -1
  let currentOffset = clamp(cfg.preferredLineOffset, -maxSafeOffset, maxSafeOffset)
  let smoothSteer = 0
  let raceTime = 0
  let stuckTimer = 0

  function findNearestIndex(x, z) {
    if (lastIdx < 0) {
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
      lastIdx = best
      return best
    }

    let best = lastIdx
    let bestSq = Infinity
    const window = 14
    for (let offset = -window; offset <= window; offset++) {
      const i = (lastIdx + offset + n) % n
      const dx = x - pts[i].x
      const dz = z - pts[i].z
      const dSq = dx * dx + dz * dz
      if (dSq < bestSq) {
        bestSq = dSq
        best = i
      }
    }

    // Fallback full scan if far off cached region (e.g., reset or big jump).
    if (bestSq > 900) {
      for (let i = 0; i < n; i++) {
        const dx = x - pts[i].x
        const dz = z - pts[i].z
        const dSq = dx * dx + dz * dz
        if (dSq < bestSq) {
          bestSq = dSq
          best = i
        }
      }
    }

    lastIdx = best
    return best
  }

  function reset() {
    lastIdx = -1
    currentOffset = clamp(cfg.preferredLineOffset, -maxSafeOffset, maxSafeOffset)
    smoothSteer = 0
    raceTime = 0
    stuckTimer = 0
    out.steer = 0
    out.throttle = 0
    out.brake = 0
    out.handbrake = 0
    out.reset = false
    out.source = 'ai'
  }

  function update(pose, rivals, dt = 1 / 120) {
    const x = pose.x
    const z = pose.z
    const yaw = pose.yaw
    const speed = Number.isFinite(pose.speed) ? pose.speed : 0
    const absSpeed = Math.abs(speed)
    raceTime += dt

    // Safe stuck recovery: emit reset pulse once if stalled past timeout.
    if (absSpeed < cfg.stuckSpeedThreshold) {
      stuckTimer += dt
      if (stuckTimer >= cfg.stuckTimeout) {
        stuckTimer = 0
        out.steer = 0
        out.throttle = 0
        out.brake = 0
        out.handbrake = 0
        out.reset = true
        out.source = 'ai'
        return out
      }
    } else {
      stuckTimer = 0
    }

    const idx = findNearestIndex(x, z)
    const lookAheadDist = clamp(
      cfg.baseLookAhead + Math.max(0, speed) * cfg.lookAheadGain,
      cfg.minLookAhead,
      cfg.maxLookAhead
    )
    const stepsAhead = Math.max(1, Math.round(lookAheadDist / segLen))
    const targetIdx = (idx + stepsAhead) % n
    const tp = pts[targetIdx]

    // Forward & right vectors matching FormulaCar (+Z forward, +X left, right = (-sin? Wait: forward=(sin(yaw),cos(yaw)), right=(-cos(yaw),sin(yaw)))).
    const fwdX = Math.sin(yaw)
    const fwdZ = Math.cos(yaw)
    const rightX = -fwdZ
    const rightZ = fwdX

    // Gentle lateral overtaking/avoidance offset and forward-blocking brake check.
    const maxAvoid = Math.min(cfg.avoidOffset, maxSafeOffset)
    const inLaunchHold = raceTime < cfg.launchHoldDuration
    let desiredOffset = cfg.preferredLineOffset
    let blockBrake = 0
    let blockThrottleCap = 1
    if (rivals && rivals.length > 0) {
      let nearestAhead = cfg.avoidRange
      let avoidDir = 0
      let sideBySideBlock = 0
      for (let i = 0; i < rivals.length; i++) {
        const r = rivals[i]
        const rx = r.x - x
        const rz = r.z - z
        const ahead = rx * fwdX + rz * fwdZ
        const lat = rx * rightX + rz * rightZ
        const absLat = Math.abs(lat)

        if (ahead > -3.5 && ahead < cfg.avoidRange && absLat < cfg.avoidLatThreshold) {
          if (ahead <= 1.5) {
            // Side-by-side rival: record occupied side so AI never steers into it.
            sideBySideBlock = lat >= 0 ? 1 : -1
          } else if (ahead < nearestAhead && (!inLaunchHold || ahead <= 12.0)) {
            nearestAhead = ahead
            avoidDir = lat >= 0 ? -1 : 1
          }
        }

        // Smooth forward-blocking throttle lift / braking when directly ahead.
        if (ahead > 0.5 && ahead < cfg.blockRange && absLat < cfg.blockLatThreshold) {
          const t = clamp((cfg.blockRange - ahead) / (cfg.blockRange - 0.5), 0, 1)
          const b = t * t * 0.85 + t * 0.15
          if (b > blockBrake) blockBrake = b
          const cap = clamp(1 - t * 1.25, 0, 0.8)
          if (cap < blockThrottleCap) blockThrottleCap = cap
        }
      }

      if (avoidDir !== 0 && avoidDir !== sideBySideBlock) {
        desiredOffset = avoidDir * maxAvoid
      } else if (sideBySideBlock !== 0) {
        // Hold clear of alongside rival; never pinch sideways toward it.
        const push = -sideBySideBlock * maxAvoid
        if (sideBySideBlock > 0 && desiredOffset > push) desiredOffset = inLaunchHold ? Math.min(desiredOffset, currentOffset) : push
        else if (sideBySideBlock < 0 && desiredOffset < push) desiredOffset = inLaunchHold ? Math.max(desiredOffset, currentOffset) : push
      }
    }
    desiredOffset = clamp(desiredOffset, -maxSafeOffset, maxSafeOffset)
    const blend = Math.min(1, dt * cfg.offsetBlendRate)
    currentOffset += (desiredOffset - currentOffset) * blend

    // Aim at look-ahead spline point with lateral offset.
    const aimX = tp.x + tp.nx * currentOffset
    const aimZ = tp.z + tp.nz * currentOffset
    const dx = aimX - x
    const dz = aimZ - z
    const fwdDot = dx * fwdX + dz * fwdZ
    const rightDot = dx * rightX + dz * rightZ
    const headingError = Math.atan2(rightDot, fwdDot)
    const rawSteer = clamp(headingError * cfg.steerGain, -1, 1)
    smoothSteer += (rawSteer - smoothSteer) * Math.min(1, dt * cfg.steerSmoothRate)
    out.steer = clamp(smoothSteer, -1, 1)

    // Choose lowest target speed across near-ahead braking window.
    const brakeWindow = Math.max(2, Math.round(clamp(speed * 0.45, 6, 22) / segLen))
    let rawTarget = targetSpeeds[idx]
    for (let k = 1; k <= brakeWindow; k++) {
      const v = targetSpeeds[(idx + k) % n]
      if (v < rawTarget) rawTarget = v
    }
    const targetSpeed = rawTarget * cfg.pace

    const err = targetSpeed - speed
    if (err >= cfg.speedDeadband) {
      out.throttle = clamp(err / 8.0, 0.35, 1)
      out.brake = 0
    } else if (err > -cfg.speedDeadband) {
      out.throttle = clamp(0.25 + err / (cfg.speedDeadband * 2), 0, 0.5)
      out.brake = 0
    } else {
      out.throttle = 0
      out.brake = clamp((-err - cfg.speedDeadband) / 10.0, 0.15, 1)
    }

    // Lift slightly when steering hard at speed to stabilize corner entry.
    if (Math.abs(out.steer) > 0.75 && speed > 18) {
      out.throttle *= 0.65
    }

    // Apply forward-blocking lift / smooth brake when a rival is directly ahead.
    if (blockBrake > 0) {
      out.throttle = Math.min(out.throttle, blockThrottleCap)
      if (speed > 2) {
        out.brake = Math.max(out.brake, blockBrake)
        if (blockBrake > 0.35) out.throttle = 0
      }
    }

    out.handbrake = 0
    out.reset = false
    out.source = 'ai'
    return out
  }

  return {
    cfg,
    curvature,
    targetSpeeds,
    update,
    reset,
    getNearestIndex: () => lastIdx,
    getRecoveryPose(x, z) {
      const i = findNearestIndex(x, z)
      const p = pts[i]
      return { x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz) }
    },
  }
}
