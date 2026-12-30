// Pure-JS look-ahead racing line AI driver.
// Zero Three.js, cannon-es, or DOM imports so Node unit tests run directly.
// Emits unified input shape: { steer: -1..1, throttle: 0..1, brake: 0..1, handbrake: false..1, reset, source: 'ai' }.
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
    maxSpeed: 91,
    minCornerSpeed: 20.5,
    maxLatAccel: 29.5,
    maxBrakeDecel: 27.5,
    paceScale: 1.08,
    steerGain: 2.85,
    avoidRange: 25,
    offsetBlendRate: 2.9,
    blockRange: 5.8,
    blockLatThreshold: 2.2,
    blockThrottleCap: 0.82,
    cornerThrottleLift: 0.94,
    maxLookAhead: 39,
    baseLatAccel: 18.0,
    effBrakeDecel: 21.8,
    aeroGripGain: 0.0043,
  }),
  [DIFFICULTY_IDS.WORLD_CHAMPIONSHIP]: Object.freeze({
    maxSpeed: 98,
    minCornerSpeed: 23.5,
    maxLatAccel: 33.5,
    maxBrakeDecel: 32.0,
    paceScale: 1.12,
    steerGain: 3.10,
    avoidRange: 27,
    offsetBlendRate: 3.25,
    blockRange: 5.2,
    blockLatThreshold: 3.0,
    blockThrottleCap: 0.88,
    cornerThrottleLift: 0.985,
    maxLookAhead: 42,
    baseLatAccel: 19.4,
    effBrakeDecel: 24.0,
    aeroGripGain: 0.0046,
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
  steerSmoothRate: 10.0,     // softer steering smoothing in traffic (1/s)
  launchHoldDuration: 6.0,   // s to hold staggered launch lanes through T1 on lap 1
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

// Shuffle competitive per-race AI pace multipliers so different rivals lead each race.
export function shuffleAiPacePool(count, rng = Math.random) {
  const n = Math.max(0, Math.floor(Number(count) || 0))
  const pool = new Array(n)
  const topPace = MAX_GRID_PACE
  const minPace = 0.88
  const step = n > 1 ? (topPace - minPace) / (n - 1) : 0
  for (let i = 0; i < n; i++) {
    pool[i] = topPace - i * step
  }
  for (let i = n - 1; i > 0; i--) {
    const r = Math.min(0.999999, Math.max(0, Number(rng()) || 0))
    const j = Math.floor(r * (i + 1))
    const tmp = pool[i]
    pool[i] = pool[j]
    pool[j] = tmp
  }
  return pool
}

// Pure, dependency-free xorshift32 seeded RNG. Deterministic per seed: the same
// seed always yields the same rival pace order, so AI races are repeatable for
// testing/tuning while still allowing different rivals to lead across races when
// the seed changes. Zero per-call allocation after construction.
export function createSeededRng(seed) {
  let s = seed >>> 0
  if (s === 0) s = 0x9e3779b9
  return () => {
    // xorshift32 (all ops on int32 bit patterns; final >>> 0 => unsigned)
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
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
    handbrake: false,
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
    out.handbrake = false
    out.reset = false
    out.source = 'ai'
  }

  function setDifficulty(difficultyId, paceOverride) {
    if (Number.isFinite(paceOverride)) {
      baseOverrides.pace = paceOverride
    }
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
        out.handbrake = false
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
    const maxAvoid = Math.min(Math.max(cfg.avoidOffset, 3.5), maxSafeOffset)
    const inLaunchHold = raceTime < cfg.launchHoldDuration
    const kNear = curvature[idx]
    const kAhead = curvature[(idx + 2) % n]
    const cornerK = kNear > kAhead ? kNear : kAhead
    let blockLeft = false
    let blockRight = false
    let leadIdx = -1
    // Keep a staggered racing line through corners when traffic is near so the pack
    // does not all converge on the centerline at corner entry (lap-1 Turn 1 pileup).
    const cornerFade = inLaunchHold ? 1 : clamp(1 - (cornerK - 0.008) / 0.012, 0, 1)
    let desiredOffset = cfg.preferredLineOffset * cornerFade
    let blockBrake = 0
    let blockThrottleCap = 1

    if (rivals && rivals.length > 0) {
      const tp0 = pts[idx]
      const aiLatOnTrack = (x - tp0.x) * tp0.nx + (z - tp0.z) * tp0.nz
      const sideAheadMin = -5.5
      const sideAheadMax = 4.5
      const sideLatBuffer = 4.2
      const passClearance = 3.8
      const minPassSpace = 3.4
      const dynBlockRange = Math.max(cfg.blockRange, 8.5 + Math.max(0, speed) * 0.30)
      const dynAvoidRange = Math.max(cfg.avoidRange, dynBlockRange + 4.0)
      const baseBlockSpan = Math.max(0.5, cfg.blockRange - 0.5)
      const dynBlockSpan = Math.max(1.0, dynBlockRange - 0.5)

      let leadAhead = dynAvoidRange
      let leadLat = 0
      let leadInPath = false

      // Pass 1: build side-by-side safety envelope and identify closest car to overtake.
      // Prioritize cars directly in our nose corridor ahead of off-line cars in adjacent lanes.
      for (let i = 0; i < rivals.length; i++) {
        const r = rivals[i]
        const rx = r.x - x
        const rz = r.z - z
        const ahead = rx * fwdX + rz * fwdZ
        const lat = rx * rightX + rz * rightZ
        const absLat = Math.abs(lat)

        if (ahead > sideAheadMin && ahead <= sideAheadMax && absLat < sideLatBuffer) {
          if (ahead <= 1.5 || absLat >= 1.8) {
            if (lat >= 0) blockRight = true
            else blockLeft = true
          }
        }

        if (
          ahead > 1.5 &&
          ahead < dynAvoidRange &&
          absLat < cfg.avoidLatThreshold &&
          (!inLaunchHold || ahead <= dynAvoidRange)
        ) {
          const inPath = absLat < cfg.blockLatThreshold
          const beats = leadIdx < 0
            || (inPath && !leadInPath)
            || (inPath === leadInPath && ahead < leadAhead)
          if (beats) {
            leadAhead = ahead
            leadIdx = i
            leadInPath = inPath
            leadLat = (r.x - tp0.x) * tp0.nx + (r.z - tp0.z) * tp0.nz
          }
        }
      }

      // When traffic is near, hold the staggered racing line through the corner instead
      // of fading to centerline, so the pack does not converge and domino into Turn 1.
      const trafficNear = leadIdx >= 0 || blockLeft || blockRight
      if (trafficNear) {
        desiredOffset = clamp(cfg.preferredLineOffset, -maxSafeOffset, maxSafeOffset)
      }

      // Pass 2: evaluate open passing lanes on left and right sides around the lead car.
      let boxedIn = false
      if (leadIdx >= 0) {
        let rightSpace = maxSafeOffset - leadLat
        let leftSpace = leadLat + maxSafeOffset
        let rightBlocked = blockRight
        let leftBlocked = blockLeft
        const rightTarget = clamp(leadLat + Math.max(passClearance, maxAvoid * 0.9), -maxSafeOffset, maxSafeOffset)
        const leftTarget = clamp(leadLat - Math.max(passClearance, maxAvoid * 0.9), -maxSafeOffset, maxSafeOffset)
        const laneCheckAheadMax = Math.min(dynAvoidRange, leadAhead + 6.0)

        for (let i = 0; i < rivals.length; i++) {
          if (i === leadIdx) continue
          const r = rivals[i]
          const rx = r.x - x
          const rz = r.z - z
          const ahead = rx * fwdX + rz * fwdZ
          if (ahead <= sideAheadMin || ahead >= laneCheckAheadMax) continue
          const rLat = (r.x - tp0.x) * tp0.nx + (r.z - tp0.z) * tp0.nz
          const relLat = rLat - leadLat

          if (relLat > -0.6) {
            const avail = Math.max(0, rLat - leadLat - passClearance * 0.5)
            if (avail < rightSpace) rightSpace = avail
            if (Math.abs(rLat - rightTarget) < 3.0 || (relLat > 0.2 && relLat < 3.4)) rightBlocked = true
          }
          if (relLat < 0.6) {
            const avail = Math.max(0, leadLat - rLat - passClearance * 0.5)
            if (avail < leftSpace) leftSpace = avail
            if (Math.abs(rLat - leftTarget) < 3.0 || (relLat < -0.2 && relLat > -3.4)) leftBlocked = true
          }
        }

        const rightViable = !rightBlocked && rightSpace >= minPassSpace
        const leftViable = !leftBlocked && leftSpace >= minPassSpace

        if (rightViable && leftViable) {
          if (Math.abs(rightSpace - leftSpace) <= 0.4) {
            desiredOffset = Math.abs(rightTarget - currentOffset) <= Math.abs(leftTarget - currentOffset)
              ? rightTarget
              : leftTarget
          } else {
            desiredOffset = rightSpace > leftSpace ? rightTarget : leftTarget
          }
        } else if (rightViable) {
          desiredOffset = rightTarget
        } else if (leftViable) {
          desiredOffset = leftTarget
        } else {
          boxedIn = true
          if (blockRight && !blockLeft) {
            desiredOffset = clamp(Math.min(currentOffset, aiLatOnTrack - 0.5), -maxSafeOffset, maxSafeOffset)
          } else if (blockLeft && !blockRight) {
            desiredOffset = clamp(Math.max(currentOffset, aiLatOnTrack + 0.5), -maxSafeOffset, maxSafeOffset)
          } else {
            // No viable passing lane: hold current track line instead of darting into a car.
            desiredOffset = clamp(aiLatOnTrack, -maxSafeOffset, maxSafeOffset)
          }
        }
      } else if (blockRight && !blockLeft) {
        // Hold clear of right-side rival; never squeeze toward it mid-corner.
        const safeLeft = clamp(Math.min(currentOffset, aiLatOnTrack, -maxAvoid), -maxSafeOffset, maxSafeOffset)
        desiredOffset = inLaunchHold ? Math.min(desiredOffset, currentOffset, aiLatOnTrack) : Math.min(desiredOffset, safeLeft)
      } else if (blockLeft && !blockRight) {
        // Hold clear of left-side rival; never squeeze toward it mid-corner.
        const safeRight = clamp(Math.max(currentOffset, aiLatOnTrack, maxAvoid), -maxSafeOffset, maxSafeOffset)
        desiredOffset = inLaunchHold ? Math.max(desiredOffset, currentOffset, aiLatOnTrack) : Math.max(desiredOffset, safeRight)
      } else if (blockLeft && blockRight) {
        // Sandwiched between cars on both sides: hold current track line steady.
        desiredOffset = clamp(aiLatOnTrack, -maxSafeOffset, maxSafeOffset)
      }

      if (blockRight || blockLeft) {
        // Move clear of side-by-side cars decisively without pinching across their nose.
        desiredOffset = clamp(desiredOffset, -maxSafeOffset, maxSafeOffset)
        const reactBlend = Math.min(1, dt * cfg.offsetBlendRate * 3.0)
        currentOffset += (desiredOffset - currentOffset) * reactBlend
      }

      // Pass 3: speed-proportional closing awareness and progressive lift/braking.
      for (let i = 0; i < rivals.length; i++) {
        const r = rivals[i]
        const rx = r.x - x
        const rz = r.z - z
        const ahead = rx * fwdX + rz * fwdZ
        const lat = rx * rightX + rz * rightZ
        const absLat = Math.abs(lat)
        if (ahead <= 0.5 || absLat >= cfg.blockLatThreshold) continue

        const hasVel = Number.isFinite(r.vx) && Number.isFinite(r.vz)
        const hasSpeed = Number.isFinite(r.speed)
        const rivalFwdSpeed = hasVel ? (r.vx * fwdX + r.vz * fwdZ) : (hasSpeed ? r.speed : NaN)
        const closingKnown = Number.isFinite(rivalFwdSpeed)
        const closingSpeed = closingKnown ? (speed - rivalFwdSpeed) : speed

        // Use full speed-scaled dynamic braking when boxed in, closing fast, at speed,
        // or when slower/unknown-velocity traffic is directly ahead — pack safety requires
        // early progressive braking so the field holds clean staggered lines instead of
        // concertinaing into the car ahead at corner entry.
        const useDynRange = boxedIn
          || ahead < cfg.blockRange
          || (closingKnown && closingSpeed > 1.0)
          || (!closingKnown && speed > 30 && ahead < dynBlockRange)
          || (!closingKnown && speed > 45)
        if (!useDynRange) continue

        const activeRange = dynBlockRange
        if (ahead >= activeRange) continue

        const span = dynBlockSpan
        const t = clamp((activeRange - ahead) / span, 0, 1)
        const closeScale = closingKnown
          ? (ahead <= 6.5 ? clamp(Math.max(0.55, closingSpeed / 20), 0.55, 1.35) : clamp(closingSpeed / 20, 0.25, 1.35))
          : (boxedIn || speed > 30 ? 1.1 : 1.0)

        // Begin braking earlier in the dynamic window (60% instead of 18%) and build
        // force faster so high-speed closes shed speed well before impact.
        const bt = t > 0.30 ? (t - 0.30) / 0.70 : 0
        const b = clamp(bt * bt * 1.25 * closeScale, 0, 1)
        if (b > blockBrake) blockBrake = b

        const capBase = boxedIn ? Math.min(cfg.blockThrottleCap, 0.5) : cfg.blockThrottleCap
        const cap = (t > 0.75 || (boxedIn && t > 0.50) || (closingKnown && closingSpeed > 10 && t > 0.40))
          ? 0
          : clamp(1 - t * (1 - capBase) * Math.min(1.25, closeScale), 0, 1)
        if (cap < blockThrottleCap) blockThrottleCap = cap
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

    out.handbrake = false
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
