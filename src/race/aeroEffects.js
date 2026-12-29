// Pure-JS Slipstream (Drafting) & Light Dirty Air simulation helper.
// Game-tuning values for overtake duels (not real wind-tunnel telemetry).
// Zero Three.js, cannon-es, or DOM imports; zero per-frame allocations.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export const AERO_CONFIG = Object.freeze({
  minDist: 4.0,             // m ahead to begin tow detection
  maxDist: 26.0,            // m ahead cutoff
  maxLateralOffset: 2.4,    // m lateral centerline cutoff
  minHeadingDot: 0.88,      // cos(~28 deg) aligned heading gate
  minSpeedMs: 18.0,         // m/s (~65 km/h) minimum racing speed
  minRivalSpeedMs: 4.0,     // m/s minimum rival speed to produce clean tow
  fullSpeedMs: 46.0,        // m/s (~166 km/h) for full strength ramp
  maxBoostForceN: 1050,     // N forward drag relief (~+15 km/h top-speed gain)
  maxSpeedMs: 99.0,         // m/s (~356 km/h) taper ceiling for stability
  dirtyAirMinSteer: 0.22,   // abs steer ratio initiating corner dirty air
  dirtyAirMinYawRate: 0.18, // rad/s yaw rate initiating corner dirty air
  dirtyAirMaxPenalty: 0.22, // 0..0.22 subtle downforce/grip loss indicator
  dirtyAirSpeedScrubN: 260, // N gentle longitudinal scrub in close cornering wake
})

export function createAeroState() {
  return {
    active: false,
    strength: 0,
    distance: Infinity,
    lateralOffset: Infinity,
    boostForce: 0,
    dirtyAir: 0,
    dirtyAirActive: false,
    rivalIndex: -1,
  }
}

export function resetAeroState(out) {
  out.active = false
  out.strength = 0
  out.distance = Infinity
  out.lateralOffset = Infinity
  out.boostForce = 0
  out.dirtyAir = 0
  out.dirtyAirActive = false
  out.rivalIndex = -1
  return out
}

/**
 * Evaluate slipstream tow & light cornering dirty air for one car against rivals.
 * Zero allocations: writes directly into `out`.
 */
export function evaluateAeroEffects(ego, rivals, out, skipIndex = -1, cfg = AERO_CONFIG) {
  resetAeroState(out)
  if (!ego || !rivals || rivals.length === 0) return out

  const speed = Number(ego.speed) || 0
  if (speed < cfg.minSpeedMs || ego.exploded) return out

  let fx = ego.fx
  let fz = ego.fz
  if (!Number.isFinite(fx) || !Number.isFinite(fz)) {
    const yaw = Number(ego.yaw) || 0
    fx = Math.sin(yaw)
    fz = Math.cos(yaw)
  } else {
    const fLen = Math.hypot(fx, fz)
    if (fLen < 1e-6) return out
    fx /= fLen
    fz /= fLen
  }

  // Right-hand perpendicular in XZ plane (matches car forward +Z, left +X).
  const rx = -fz
  const rz = fx
  const speedFactor = clamp((speed - cfg.minSpeedMs) / Math.max(1e-3, cfg.fullSpeedMs - cfg.minSpeedMs), 0, 1)

  let bestStrength = 0
  let bestDist = Infinity
  let bestLat = Infinity
  let bestIdx = -1

  for (let i = 0; i < rivals.length; i++) {
    if (i === skipIndex) continue
    const r = rivals[i]
    if (!r || r.exploded || r.active === false) continue
    if (r.speed !== undefined && r.speed < cfg.minRivalSpeedMs) continue

    const dx = r.x - ego.x
    const dz = r.z - ego.z
    const along = dx * fx + dz * fz
    if (along < cfg.minDist || along > cfg.maxDist) continue

    const lat = Math.abs(dx * rx + dz * rz)
    if (lat > cfg.maxLateralOffset) continue

    let rfx = r.fx
    let rfz = r.fz
    if (!Number.isFinite(rfx) || !Number.isFinite(rfz)) {
      if (Number.isFinite(r.yaw)) {
        rfx = Math.sin(r.yaw)
        rfz = Math.cos(r.yaw)
      } else if (Number.isFinite(r.vx) && Number.isFinite(r.vz)) {
        const vLen = Math.hypot(r.vx, r.vz)
        if (vLen < 1e-3) continue
        rfx = r.vx / vLen
        rfz = r.vz / vLen
      } else {
        continue
      }
    } else {
      const rfLen = Math.hypot(rfx, rfz)
      if (rfLen < 1e-6) continue
      rfx /= rfLen
      rfz /= rfLen
    }

    const headingDot = fx * rfx + fz * rfz
    if (headingDot < cfg.minHeadingDot) continue

    const prox = clamp(1 - (along - cfg.minDist) / Math.max(1e-3, cfg.maxDist - cfg.minDist), 0, 1)
    const latNorm = lat / cfg.maxLateralOffset
    const latFactor = clamp(1 - latNorm * latNorm, 0, 1)
    const strength = prox * latFactor * speedFactor

    if (strength > bestStrength) {
      bestStrength = strength
      bestDist = along
      bestLat = lat
      bestIdx = i
    }
  }

  if (bestIdx < 0 || bestStrength <= 0.04) return out

  const steerRatio = Math.max(0, (Math.abs(Number(ego.steer) || 0) - cfg.dirtyAirMinSteer) / (0.65 - cfg.dirtyAirMinSteer))
  const yawRatio = Math.max(0, (Math.abs(Number(ego.yawRate) || 0) - cfg.dirtyAirMinYawRate) / (0.55 - cfg.dirtyAirMinYawRate))
  const cornerFactor = clamp(steerRatio > yawRatio ? steerRatio : yawRatio, 0, 1)
  const topCap = clamp((cfg.maxSpeedMs - speed) / 6.0, 0, 1)

  out.active = true
  out.strength = bestStrength
  out.distance = bestDist
  out.lateralOffset = bestLat
  out.rivalIndex = bestIdx
  out.boostForce = clamp(bestStrength * (1 - cornerFactor * 0.65) * cfg.maxBoostForceN * topCap, 0, cfg.maxBoostForceN)
  out.dirtyAir = clamp(bestStrength * cornerFactor * cfg.dirtyAirMaxPenalty, 0, cfg.dirtyAirMaxPenalty)
  out.dirtyAirActive = out.dirtyAir >= 0.03
  return out
}

const FORWARD_LOCAL_X = 0
const FORWARD_LOCAL_Y = 0
const FORWARD_LOCAL_Z = 1

/**
 * Apply longitudinal slipstream push (or gentle cornering dirty-air scrub) at center of mass.
 * Applies zero yaw torque so handling remains predictable and spin-free.
 */
export function applyAeroForce(body, aeroState, fwdScratch, forceScratch, cfg = AERO_CONFIG) {
  if (!body || !aeroState || !aeroState.active) return 0
  const scrub = aeroState.dirtyAirActive && cfg.dirtyAirMaxPenalty > 0
    ? (aeroState.dirtyAir / cfg.dirtyAirMaxPenalty) * cfg.dirtyAirSpeedScrubN
    : 0
  const net = clamp(aeroState.boostForce - scrub, -cfg.dirtyAirSpeedScrubN, cfg.maxBoostForceN)
  if (Math.abs(net) < 1) return 0
  fwdScratch.set(FORWARD_LOCAL_X, FORWARD_LOCAL_Y, FORWARD_LOCAL_Z)
  body.quaternion.vmult(fwdScratch, fwdScratch)
  fwdScratch.scale(net, forceScratch)
  body.applyForce(forceScratch)
  return net
}
