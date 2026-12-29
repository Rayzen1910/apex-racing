// Pure-JS look-ahead racing line AI driver.
// Zero Three.js, cannon-es, or DOM imports so Node unit tests run directly.
// Emits unified input shape: { steer: -1..1, throttle: 0..1, brake: 0..1, handbrake: 0..1, reset, source: 'ai' }.
import { DIFFICULTY_IDS, DEFAULT_DIFFICULTY_ID, validateDifficultyId } from '../race/gameModes.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

const MAX_GRID_PACE = 0.98
const MAX_SAFE_PACE = 1.0

// Game-tuning AI difficulty tiers grounded against the FormulaCar drag/downforce envelope.
export const AI_DIFFICULTY_PRESETS = Object.freeze({
  [DIFFICULTY_IDS.EASY]: Object.freeze({
    maxSpeed: 64,
    minCornerSpeed: 13,
    maxLatAccel: 15.5,
    maxBrakeDecel: 14.0,
    paceScale: 0.90,
    steerGain: 2.20,
    avoidRange: 18,
    offsetBlendRate: 1.9,
    blockRange: 8.5,
    blockLatThreshold: 2.5,
    blockThrottleCap: 0.55,
    cornerThrottleLift: 0.72,
    maxLookAhead: 30,
    baseLatAccel: 15.0,
    effBrakeDecel: 14.0,
    aeroGripGain: 0.0038,
  }),
  [DIFFICULTY_IDS.MEDIUM]: Object.freeze({
    maxSpeed: 74,
    minCornerSpeed: 15,
    maxLatAccel: 19.5,
    maxBrakeDecel: 18.0,
    paceScale: 0.97,
    steerGain: 2.40,
    avoidRange: 20,
    offsetBlendRate: 2.2,
    blockRange: 7.5,
    blockLatThreshold: 2.4,
    blockThrottleCap: 0.65,
    cornerThrottleLift: 0.80,
    maxLookAhead: 34,
    baseLatAccel: 15.8,
    effBrakeDecel: 17.5,
    aeroGripGain: 0.0040,
  }),
  [DIFFICULTY_IDS.HARD]: Object.freeze({
    maxSpeed: 82,
    minCornerSpeed: 17,
    maxLatAccel: 23.5,
    maxBrakeDecel: 22.0,
    paceScale: 1.03,
    steerGain: 2.60,
    avoidRange: 22,
    offsetBlendRate: 2.5,
    blockRange: 6.5,
    blockLatThreshold: 2.3,
    blockThrottleCap: 0.75,
    cornerThrottleLift: 0.86,
    maxLookAhead: 36,
    baseLatAccel: 16.5,
    effBrakeDecel: 19.0,
    aeroGripGain: 0.0040,
  }),
  [DIFFICULTY_IDS.PROFESSIONAL]: Object.freeze({
    maxSpeed: 88,
    minCornerSpeed: 19,
    maxLatAccel: 27.5,
    maxBrakeDecel: 26.0,
    paceScale: 1.08,
    steerGain: 2.75,
    avoidRange: 24,
    offsetBlendRate: 2.8,
    blockRange: 5.8,
    blockLatThreshold: 2.2,
    blockThrottleCap: 0.82,
    cornerThrottleLift: 0.92,
    maxLookAhead: 38,
    baseLatAccel: 17.0,
    effBrakeDecel: 20.5,
    aeroGripGain: 0.0041,
  }),
  [DIFFICULTY_IDS.WORLD_CHAMPIONSHIP]: Object.freeze({
    maxSpeed: 93,
    minCornerSpeed: 21,
    maxLatAccel: 30.5,
    maxBrakeDecel: 29.0,
    paceScale: 1.12,
    steerGain: 2.90,
    avoidRange: 26,
    offsetBlendRate: 3.1,
    blockRange: 5.2,
    blockLatThreshold: 2.1,
    blockThrottleCap: 0.88,
    cornerThrottleLift: 0.96,
    maxLookAhead: 40,
    baseLatAccel: 17.3,
    effBrakeDecel: 21.5,
    aeroGripGain: 0.0042,
  }),
})

export function getAiDifficultyPreset(difficultyId) {
  const id = validateDifficultyId(difficultyId)
  return AI_DIFFICULTY_PRESETS[id]
}

export const DEFAULT_AI_CONFIG = Object.freeze({
  difficulty: DEFAULT_DIFFICULTY_ID,
  pace: 0.92,
  ...AI_DIFFICULTY_PRESETS[DEFAULT_DIFFICULTY_ID],
  baseLookAhead: 12,         // m
  lookAheadGain: 0.36,       // s * speed
  minLookAhead: 10,          // m
  speedDeadband: 1.5,        // m/s
  avoidLatThreshold: 4.4,    // m lateral proximity to trigger offset / block turn-in
  avoidOffset: 3.0,          // m target lateral shift (clamped inside maxSafeOffset)
  steerSmoothRate: 12.0,     // mild steering smoothing rate (1/s)
  launchHoldDuration: 2.5,   // s to hold staggered launch lanes after start/reset
  preferredLineOffset: 0,    // m subtle racing line preference
  stuckSpeedThreshold: 1.2,  // m/s
  stuckTimeout: 2.6,         // s before safe reset pulse
})

export function resolveAiConfig(difficultyId = DEFAULT_DIFFICULTY_ID, overrides = {}) {
  const diffId = validateDifficultyId(difficultyId)
  const preset = AI_DIFFICULTY_PRESETS[diffId]
  const basePace = Number.isFinite(overrides.pace) ? overrides.pace : DEFAULT_AI_CONFIG.pace
  const explicitPaceScale = Number.isFinite(overrides.paceScale) ? overrides.paceScale : preset.paceScale
  const safeScale = Math.min(explicitPaceScale, MAX_SAFE_PACE / MAX_GRID_PACE)
  const effectivePace = clamp(basePace * safeScale, 0.70, MAX_SAFE_PACE)
  return {
    ...DEFAULT_AI_CONFIG,
    ...preset,
    ...overrides,
    difficulty: diffId,
    paceScale: explicitPaceScale,
    pace: effectivePace,
  }
}

export function createAiDriver(circuit, overrides = {}) {
  const baseOverrides = { ...overrides }
  const initialDifficulty = validateDifficultyId(baseOverrides.difficulty)
  delete baseOverrides.difficulty

  const cfg = resolveAiConfig(initialDifficulty, baseOverrides)
  const pts = circuit.points
  const n = pts.length
  const segLen = circuit.length / n
  const maxSafeOffset = Math.max(1.0, circuit.halfWidth - 2.6)

  // Precompute curvature once and reuse speed buffer across difficulty updates.
  const curvature = new Float32Array(n)
  const targetSpeeds = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n]
    const next = pts[(i + 1) % n]
    const dtx = next.tx - prev.tx
    const dtz = next.tz - prev.tz
    const ds = Math.max(1e-3, 2 * segLen)
    curvature[i] = Math.hypot(dtx, dtz) / ds
  }

  function rebuildTargetSpeeds() {
    // Bound low-speed cornering by mechanical grip while scaling fast sweepers with downforce.
    const baseLat = Math.min(cfg.maxLatAccel, cfg.baseLatAccel ?? cfg.maxLatAccel)
    const aeroGain = cfg.aeroGripGain ?? 0
    for (let i = 0; i < n; i++) {
      const k = Math.max(curvature[i], 1e-4)
      const vAero = k > aeroGain ? Math.sqrt(baseLat / (k - aeroGain)) : cfg.maxSpeed
      const vCap = Math.sqrt(cfg.maxLatAccel / k)
      targetSpeeds[i] = clamp(Math.min(vAero, vCap), cfg.minCornerSpeed, cfg.maxSpeed)
    }

    // Backward braking pass (3 laps around closed loop) so AI brakes BEFORE corners.
    const decel = Math.min(cfg.maxBrakeDecel, cfg.effBrakeDecel ?? cfg.maxBrakeDecel)
    for (let pass = 0; pass < 3; pass++) {
      for (let i = n - 1; i >= 0; i--) {
        const next = (i + 1) % n
        const vNext = targetSpeeds[next]
        const vAllowed = Math.sqrt(vNext * vNext + 2 * decel * segLen)
        if (vAllowed < targetSpeeds[i]) {
          targetSpeeds[i] = vAllowed
        }
      }
    }
  }
  rebuildTargetSpeeds()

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

  function setDifficulty(difficultyId) {
    const nextCfg = resolveAiConfig(difficultyId, baseOverrides)
    Object.assign(cfg, nextCfg)
    rebuildTargetSpeeds()
    reset()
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

    // Forward & right vectors matching FormulaCar (+Z forward, +X left, right=(-cos(yaw),sin(yaw))).
    const fwdX = Math.sin(yaw)
    const fwdZ = Math.cos(yaw)
    const rightX = -fwdZ
    const rightZ = fwdX

    // Fade preferred line offset toward centerline on tight corners when clear to prevent wide exits.
    const maxAvoid = Math.min(cfg.avoidOffset, maxSafeOffset)
    const inLaunchHold = raceTime < cfg.launchHoldDuration
    const kNear = curvature[idx]
    const kAhead = curvature[(idx + 2) % n]
    const cornerK = kNear > kAhead ? kNear : kAhead
    const cornerFade = inLaunchHold ? 1 : clamp(1 - (cornerK - 0.008) / 0.012, 0, 1)
    let desiredOffset = cfg.preferredLineOffset * cornerFade
    let blockBrake = 0
    let blockThrottleCap = 1
    if (rivals && rivals.length > 0) {
      let nearestAhead = cfg.avoidRange
      let avoidDir = 0
      let sideBySideBlock = 0
      const blockSpan = Math.max(0.5, cfg.blockRange - 0.5)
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

        // Progressive close-range blocking lift / braking; prefer lane changes farther out.
        if (ahead > 0.5 && ahead < cfg.blockRange && absLat < cfg.blockLatThreshold) {
          const t = clamp((cfg.blockRange - ahead) / blockSpan, 0, 1)
          const bt = t > 0.25 ? (t - 0.25) / 0.75 : 0
          const b = bt * bt * 0.9
          if (b > blockBrake) blockBrake = b
          const cap = t > 0.7 ? 0 : 1 - t * (1 - cfg.blockThrottleCap)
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
      out.throttle *= cfg.cornerThrottleLift
    }

    // Apply close-range blocking lift / braking when a rival is directly ahead.
    if (blockBrake > 0 || blockThrottleCap < 1) {
      out.throttle = Math.min(out.throttle, blockThrottleCap)
      if (speed > 2) {
        if (blockBrake > 0) out.brake = Math.max(out.brake, blockBrake)
        if (blockThrottleCap === 0) out.throttle = 0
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
    setDifficulty,
    getNearestIndex: () => lastIdx,
    getRecoveryPose(x, z) {
      const i = findNearestIndex(x, z)
      const p = pts[i]
      return { x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz) }
    },
  }
}
