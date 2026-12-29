// Pure-JS 2026-style Overtake Battery (ERS: OV / RCH) helper.
// Game-tuning values for boost duels (not real hybrid power-unit telemetry).
// Zero Three.js, cannon-es, or DOM imports; zero per-frame allocations.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export const ERS_MODES = Object.freeze({
  IDLE: 'IDLE',
  OV: 'OV',
  RCH: 'RCH',
})

export const ERS_CONFIG = Object.freeze({
  initialCharge: 100,       // % full at lights out
  minCharge: 0,             // % hard floor
  maxCharge: 100,           // % hard ceiling
  minActivateCharge: 10,    // % minimum charge required to engage OV
  drainRatePerSec: 22,      // %/s continuous OV deployment (~4.5s from full)
  brakeRegenPerSec: 26,     // %/s regen at full brake pressure & speed
  liftRegenPerSec: 12,      // %/s regen while lifting throttle at speed
  minRegenSpeedMs: 12,      // m/s (~43 km/h) min speed for brake harvest
  minLiftSpeedMs: 22,       // m/s (~79 km/h) min speed for lift harvest
  minDeploySpeedMs: 8,      // m/s (~29 km/h) avoid launch wheelspin
  boostForceN: 1800,        // N crisp electric boost impulse along forward axis
  maxBoostSpeedMs: 99,      // m/s (~356 km/h) taper ceiling for stability
})

export function createErsState(cfg = ERS_CONFIG) {
  return {
    charge: cfg.initialCharge,
    mode: ERS_MODES.IDLE,
    active: false,
    harvesting: false,
    boostForce: 0,
  }
}

export function resetErsState(state, cfg = ERS_CONFIG) {
  state.charge = cfg.initialCharge
  state.mode = ERS_MODES.IDLE
  state.active = false
  state.harvesting = false
  state.boostForce = 0
  return state
}

/**
 * Step battery charge, mode, and forward boost force in place (zero allocations).
 */
export function stepErsState(state, input = {}, dt = 0, cfg = ERS_CONFIG) {
  const step = Number(dt) > 0 ? Number(dt) : 0
  const racing = Boolean(input.racing)
  const disabled = Boolean(input.disabled)
  if (!racing || disabled) {
    state.active = false
    state.harvesting = false
    state.mode = ERS_MODES.IDLE
    state.boostForce = 0
    return state
  }

  const wantOvertake = Boolean(input.wantOvertake)
  const throttle = clamp(Number(input.throttle) || 0, 0, 1)
  const brake = clamp(Number(input.brake) || 0, 0, 1)
  const speed = Math.max(0, Number(input.speed) || 0)

  const canContinue = state.active && state.charge > cfg.minCharge
  const canStart = !state.active && state.charge >= cfg.minActivateCharge
  const ovAllowed = wantOvertake && brake <= 0.08 && speed >= cfg.minDeploySpeedMs && (canContinue || canStart)

  if (ovAllowed) {
    state.active = true
    state.harvesting = false
    state.mode = ERS_MODES.OV
    state.charge = clamp(state.charge - cfg.drainRatePerSec * step, cfg.minCharge, cfg.maxCharge)
    if (state.charge <= cfg.minCharge) {
      state.active = false
      state.mode = ERS_MODES.IDLE
      state.boostForce = 0
    } else {
      const topCap = clamp((cfg.maxBoostSpeedMs - speed) / 5.0, 0, 1)
      state.boostForce = cfg.boostForceN * topCap
    }
    return state
  }

  state.active = false
  state.boostForce = 0

  let regenRate = 0
  const regenMult = Number.isFinite(input.regenMult) && input.regenMult > 0 ? clamp(input.regenMult, 0.5, 2.5) : 1
  if (brake > 0.12 && speed >= cfg.minRegenSpeedMs) {
    regenRate = brake * cfg.brakeRegenPerSec * clamp(speed / 45.0, 0.35, 1.0) * regenMult
  } else if (throttle < 0.08 && brake <= 0.12 && speed >= cfg.minLiftSpeedMs) {
    regenRate = cfg.liftRegenPerSec * clamp(speed / 55.0, 0.4, 1.0) * regenMult
  }

  if (regenRate > 0 && state.charge < cfg.maxCharge) {
    state.charge = clamp(state.charge + regenRate * step, cfg.minCharge, cfg.maxCharge)
    const stillCharging = state.charge < cfg.maxCharge
    state.harvesting = stillCharging
    state.mode = stillCharging ? ERS_MODES.RCH : ERS_MODES.IDLE
  } else {
    state.harvesting = false
    state.mode = ERS_MODES.IDLE
  }

  return state
}

/**
 * Apply forward OV electric boost impulse at body center of mass (zero torque).
 */
export function applyErsBoost(body, ersState, fwdScratch, forceScratch) {
  if (!body || !ersState || !ersState.active || ersState.boostForce <= 0) return 0
  fwdScratch.set(0, 0, 1)
  body.quaternion.vmult(fwdScratch, fwdScratch)
  fwdScratch.scale(ersState.boostForce, forceScratch)
  body.applyForce(forceScratch)
  return ersState.boostForce
}
