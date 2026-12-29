// Pure-JS Grand Prix track limits counter & time penalty escalation.
// Zero Three.js, cannon-es, or DOM imports; zero per-frame allocations.

export const TRACK_LIMITS_CONFIG = Object.freeze({
  cooldownSec: 4.5,         // s cooldown between counted violations (prevents corner-exit spam)
  minOffTrackSec: 0.12,     // s continuous off-track debounce (ignores kerb bounce jitter)
  warningCount: 3,          // display 1/3, 2/3, 3/3 warning numbering
  firstPenaltyAt: 3,        // 3rd violation adds +5s
  secondPenaltyAt: 5,       // 5th+ adds another +5s (+10s total)
  firstPenaltySec: 5,
  maxPenaltySec: 10,
  toastDurationSec: 3.2,
})

export function createTrackLimitsState() {
  return {
    violations: 0,
    penaltySeconds: 0,
    cooldownRemaining: 0,
    offDuration: 0,
    armed: true,
    toastText: '',
    toastTone: 'none',
    toastTimer: 0,
    triggered: false,
    addedPenalty: 0,
  }
}

export function resetTrackLimitsState(state) {
  state.violations = 0
  state.penaltySeconds = 0
  state.cooldownRemaining = 0
  state.offDuration = 0
  state.armed = true
  state.toastText = ''
  state.toastTone = 'none'
  state.toastTimer = 0
  state.triggered = false
  state.addedPenalty = 0
  return state
}

export function computeTrackLimitsPenalty(violations, cfg = TRACK_LIMITS_CONFIG) {
  const v = Math.max(0, Math.floor(Number(violations) || 0))
  if (v >= cfg.secondPenaltyAt) return cfg.maxPenaltySec
  if (v >= cfg.firstPenaltyAt) return cfg.firstPenaltySec
  return 0
}

/**
 * Step track limits detection & cooldown in place (zero allocations).
 * Only active in Grand Prix (`enabled === true`).
 */
export function stepTrackLimits(state, offTrackNow, dt = 0, enabled = true, cfg = TRACK_LIMITS_CONFIG) {
  state.triggered = false
  state.addedPenalty = 0
  const step = Number(dt) > 0 ? Number(dt) : 0

  if (!enabled) {
    state.toastText = ''
    state.toastTone = 'none'
    state.toastTimer = 0
    return state
  }

  if (state.toastTimer > 0) {
    state.toastTimer = Math.max(0, state.toastTimer - step)
    if (state.toastTimer <= 0) {
      state.toastText = ''
      state.toastTone = 'none'
    }
  }

  if (state.cooldownRemaining > 0) {
    state.cooldownRemaining = Math.max(0, state.cooldownRemaining - step)
  }

  if (offTrackNow) {
    state.offDuration += step
    if (state.armed && state.cooldownRemaining <= 0 && state.offDuration >= cfg.minOffTrackSec) {
      state.armed = false
      state.cooldownRemaining = cfg.cooldownSec
      state.violations += 1

      const prevPenalty = state.penaltySeconds
      const nextPenalty = computeTrackLimitsPenalty(state.violations, cfg)
      state.penaltySeconds = nextPenalty
      state.addedPenalty = nextPenalty - prevPenalty
      state.triggered = true
      state.toastTimer = cfg.toastDurationSec

      if (state.violations < cfg.firstPenaltyAt) {
        state.toastText = `TRACK LIMITS ${state.violations}/${cfg.warningCount}`
        state.toastTone = 'warning'
      } else if (state.addedPenalty > 0 && nextPenalty >= cfg.maxPenaltySec) {
        state.toastText = `TRACK LIMITS ${state.violations} · +${state.addedPenalty}s (+${nextPenalty}s TOTAL)`
        state.toastTone = 'penalty'
      } else if (state.addedPenalty > 0) {
        state.toastText = `TRACK LIMITS ${state.violations}/${cfg.warningCount} · +${state.addedPenalty}s PENALTY`
        state.toastTone = 'penalty'
      } else {
        state.toastText = `TRACK LIMITS ${state.violations} · +${nextPenalty}s PENALTY`
        state.toastTone = 'warning'
      }
    }
  } else {
    state.offDuration = 0
    if (state.cooldownRemaining <= 0) {
      state.armed = true
    }
  }

  return state
}
