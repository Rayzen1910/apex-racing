// Pure-JS Race Control State Machine (VSC, Safety Car, Red Flag, G-Force, Stewards).
// Zero Three.js, cannon-es, or DOM imports; zero per-frame allocations inside step().

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export const RC_MODES = Object.freeze({
  CLEAR: 'CLEAR',
  VSC: 'VSC',
  SAFETY_CAR: 'SAFETY_CAR',
  SAFETY_CAR_IN: 'SAFETY_CAR_IN',
  RED_FLAG: 'RED_FLAG',
})

export const RC_CONFIG = Object.freeze({
  armSec: 4.5,                 // s after lights out before VSC/SC/Red Flag can trigger
  cooldownSec: 10.0,           // s after green restart before next neutralization
  vscDurationSec: 8.0,         // s VSC active window (~7-9s)
  vscAiPaceMult: 0.55,         // AI target pace multiplier under VSC
  vscDeltaLimitMs: 38.0,       // m/s (~137 km/h) player delta reference speed
  scDurationSec: 12.0,         // s total Safety Car deployment (~10-14s)
  scInThisLapSec: 3.0,         // final s of SC showing "IN THIS LAP"
  scAiPaceMult: 0.46,          // AI target pace multiplier behind Safety Car
  scSpeedMs: 28.0,             // m/s (~101 km/h) spline speed of lead Safety Car
  redFlagDurationSec: 2.5,     // s suspension overlay before standing restart
  maxRedFlagsPerRace: 1,       // cap at 1 Red Flag per race
  explosionWindowSec: 10.0,    // s window for consecutive explosions -> Red Flag
  greenFlashSec: 2.2,          // s green restart wave banner
  impactToastMinG: 8.0,        // G threshold to display impact toast
  medicalCheckMinG: 20.0,      // G threshold adding MEDICAL CHECK label
  medicalLedMinG: 12.0,        // G threshold flashing roll-hoop LED red
  impactToastSec: 2.6,         // s duration for G-force toast
  stewardsReviewSec: 1.5,      // s delay between INCIDENT NOTED and +5s decision
  stewardsDecisionSec: 2.8,    // s duration for +5s decision toast
  stewardsCooldownSec: 8.0,    // s debounce so one pileup only triggers once
  stewardsPenaltySec: 5,       // s time penalty added to race penalty total
  stewardsMinClosingMs: 6.5,   // m/s closing speed threshold for player fault
})

/**
 * Convert cannon-es contact delta-v (m/s) into an arcade-sim G-force estimate.
 * Uses a ~0.11s crumple-zone impulse window calibrated so 9 m/s ≈ 8G, 22 m/s ≈ 20G.
 */
export function estimateImpactG(impactSpeed) {
  const dv = Math.abs(Number(impactSpeed) || 0)
  if (dv <= 0.1) return 0
  const rawG = dv / (9.81 * 0.11)
  return Math.round(clamp(rawG, 0, 85) * 10) / 10
}

export function createStewardsState() {
  return {
    phase: 'idle', // 'idle' | 'review' | 'penalty'
    timer: 0,
    cooldown: 0,
    pendingPenalty: 0,
    toastText: '',
    toastTone: 'none',
  }
}

export function resetStewardsState(st) {
  if (!st) return st
  st.phase = 'idle'
  st.timer = 0
  st.cooldown = 0
  st.pendingPenalty = 0
  st.toastText = ''
  st.toastTone = 'none'
  return st
}

/**
 * Record a player-vs-AI contact for stewards review when player violently hits rival from behind/side.
 */
export function noteStewardsIncident(st, {
  isGrandPrix = false,
  racing = false,
  closingSpeed = 0,
  playerBehind = false,
  sideSlam = false,
} = {}, cfg = RC_CONFIG) {
  if (!st || !isGrandPrix || !racing) return false
  if (st.cooldown > 0 || st.phase === 'review') return false
  const closing = Math.abs(Number(closingSpeed) || 0)
  if (closing < cfg.stewardsMinClosingMs) return false
  if (!playerBehind && !sideSlam) return false

  st.phase = 'review'
  st.timer = cfg.stewardsReviewSec
  st.cooldown = cfg.stewardsCooldownSec
  st.toastText = 'INCIDENT NOTED · STEWARDS REVIEW'
  st.toastTone = 'warning'
  return true
}

export function stepStewards(st, dt = 0, cfg = RC_CONFIG) {
  if (!st) return 0
  const step = Number(dt) > 0 ? Number(dt) : 0
  st.pendingPenalty = 0
  if (st.cooldown > 0) st.cooldown = Math.max(0, st.cooldown - step)
  if (st.phase === 'idle') return 0

  st.timer = Math.max(0, st.timer - step)
  if (st.timer > 0) return 0

  if (st.phase === 'review') {
    st.phase = 'penalty'
    st.timer = cfg.stewardsDecisionSec
    st.pendingPenalty = cfg.stewardsPenaltySec
    st.toastText = `STEWARDS · +${cfg.stewardsPenaltySec}s PENALTY`
    st.toastTone = 'penalty'
    return st.pendingPenalty
  }

  st.phase = 'idle'
  st.toastText = ''
  st.toastTone = 'none'
  return 0
}

export function createRaceControlState() {
  return {
    mode: RC_MODES.CLEAR,
    timer: 0,
    cooldown: 0,
    greenTimer: 0,
    redFlagCount: 0,
    redFlagRestartPending: false,
    scArcS: 0,
    lastExplosionTime: -999,
    recentExplosions: 0,
    aiPaceMult: 1.0,
    deltaWarning: false,
    bannerChip: '',
    bannerLabel: '',
    bannerTone: 'none',
    impactG: 0,
    impactToastTimer: 0,
    impactToastText: '',
    impactMedicalCheck: false,
    medicalLedAlert: false,
    stewards: createStewardsState(),
  }
}

export function resetRaceControlState(state, { preserveRedFlagCount = false } = {}) {
  if (!state) return state
  state.mode = RC_MODES.CLEAR
  state.timer = 0
  state.cooldown = 0
  state.greenTimer = 0
  if (!preserveRedFlagCount) state.redFlagCount = 0
  state.redFlagRestartPending = false
  state.scArcS = 0
  state.lastExplosionTime = -999
  state.recentExplosions = 0
  state.aiPaceMult = 1.0
  state.deltaWarning = false
  state.bannerChip = ''
  state.bannerLabel = ''
  state.bannerTone = 'none'
  state.impactG = 0
  state.impactToastTimer = 0
  state.impactToastText = ''
  state.impactMedicalCheck = false
  state.medicalLedAlert = false
  resetStewardsState(state.stewards)
  return state
}

export function isSpeedLimited(state) {
  if (!state) return false
  return state.mode === RC_MODES.VSC || state.mode === RC_MODES.SAFETY_CAR || state.mode === RC_MODES.SAFETY_CAR_IN
}

export function skipRedFlag(state) {
  if (!state || state.mode !== RC_MODES.RED_FLAG) return false
  state.timer = 0
  return true
}

export function recordImpactForRaceControl(state, impactSpeed, cfg = RC_CONFIG) {
  const g = estimateImpactG(impactSpeed)
  if (!state || g < cfg.impactToastMinG) return g
  state.impactG = g
  state.impactToastTimer = cfg.impactToastSec
  state.impactMedicalCheck = g >= cfg.medicalCheckMinG
  state.impactToastText = state.impactMedicalCheck
    ? `IMPACT ${g.toFixed(1)}G · MEDICAL CHECK`
    : `IMPACT ${g.toFixed(1)}G`
  if (g >= cfg.medicalLedMinG) state.medicalLedAlert = true
  return g
}

export function recordExplosionEvent(state, totalTime, cfg = RC_CONFIG) {
  if (!state) return
  const t = Number(totalTime) || 0
  if (t - state.lastExplosionTime <= cfg.explosionWindowSec) {
    state.recentExplosions += 1
  } else {
    state.recentExplosions = 1
  }
  state.lastExplosionTime = t
}

function syncBanner(state) {
  if (state.mode === RC_MODES.VSC) {
    state.bannerChip = 'VSC'
    state.bannerLabel = state.deltaWarning ? 'VSC · SLOW DOWN · DELTA' : 'VSC · MAINTAIN DELTA'
    state.bannerTone = 'vsc'
    return
  }
  if (state.mode === RC_MODES.SAFETY_CAR) {
    state.bannerChip = 'SC'
    state.bannerLabel = 'SAFETY CAR DEPLOYED'
    state.bannerTone = 'sc'
    return
  }
  if (state.mode === RC_MODES.SAFETY_CAR_IN) {
    state.bannerChip = 'SC'
    state.bannerLabel = 'SAFETY CAR IN THIS LAP'
    state.bannerTone = 'sc-in'
    return
  }
  if (state.mode === RC_MODES.RED_FLAG) {
    state.bannerChip = 'RED'
    state.bannerLabel = 'RED FLAG · SESSION SUSPENDED'
    state.bannerTone = 'red'
    return
  }
  if (state.greenTimer > 0) {
    state.bannerChip = 'GRN'
    state.bannerLabel = 'GREEN FLAG · TRACK CLEAR'
    state.bannerTone = 'green'
    return
  }
  state.bannerChip = ''
  state.bannerLabel = ''
  state.bannerTone = 'none'
}

export function getOverlayState(state, out = null) {
  const target = out ?? {
    mode: RC_MODES.CLEAR,
    bannerChip: '',
    bannerLabel: '',
    bannerTone: 'none',
    deltaWarning: false,
    redFlagActive: false,
    scVisible: false,
    scInThisLap: false,
    impactToastText: '',
    impactMedicalCheck: false,
    stewardsToastText: '',
    stewardsToastTone: 'none',
  }
  if (!state) return target
  target.mode = state.mode
  target.bannerChip = state.bannerChip
  target.bannerLabel = state.bannerLabel
  target.bannerTone = state.bannerTone
  target.deltaWarning = state.deltaWarning
  target.redFlagActive = state.mode === RC_MODES.RED_FLAG
  target.scVisible = state.mode === RC_MODES.SAFETY_CAR || state.mode === RC_MODES.SAFETY_CAR_IN
  target.scInThisLap = state.mode === RC_MODES.SAFETY_CAR_IN
  target.impactToastText = state.impactToastTimer > 0 ? state.impactToastText : ''
  target.impactMedicalCheck = state.impactToastTimer > 0 && state.impactMedicalCheck
  target.stewardsToastText = state.stewards?.toastText || ''
  target.stewardsToastTone = state.stewards?.toastTone || 'none'
  return target
}

/**
 * Step Grand Prix Race Control state machine in place (zero allocations).
 * Time Trial (`isGrandPrix: false`) never enters VSC, SAFETY_CAR, or RED_FLAG.
 */
export function stepRaceControl(state, ctx = {}, dt = 0, cfg = RC_CONFIG) {
  if (!state) return state
  const step = Number(dt) > 0 ? Number(dt) : 0
  state.redFlagRestartPending = false

  if (state.impactToastTimer > 0) {
    state.impactToastTimer = Math.max(0, state.impactToastTimer - step)
    if (state.impactToastTimer <= 0) {
      state.impactToastText = ''
      state.impactMedicalCheck = false
    }
  }

  stepStewards(state.stewards, step, cfg)

  const phase = ctx.phase || 'countdown'
  const isGrandPrix = Boolean(ctx.isGrandPrix)
  if (!isGrandPrix || phase !== 'running') {
    state.deltaWarning = false
    if (!isGrandPrix && state.mode !== RC_MODES.CLEAR) {
      state.mode = RC_MODES.CLEAR
      state.aiPaceMult = 1.0
      state.timer = 0
    }
    syncBanner(state)
    return state
  }

  if (state.greenTimer > 0) state.greenTimer = Math.max(0, state.greenTimer - step)
  if (state.cooldown > 0) state.cooldown = Math.max(0, state.cooldown - step)

  const totalTime = Number(ctx.totalTime) || 0
  const circuitLen = Math.max(200, Number(ctx.circuitLength) || 1600)
  const playerSpeed = Math.max(0, Number(ctx.playerSpeed) || 0)

  // Count active incident severity from rivals/cars array without allocating.
  const rivals = ctx.rivals
  let fireOrWreckCount = 0
  let explodedCount = 0
  let damagedCount = 0
  let leaderProgress = Number(ctx.leaderProgress) || 0
  if (Array.isArray(rivals)) {
    for (let i = 0; i < rivals.length; i++) {
      const r = rivals[i]
      if (!r || r.finished) continue
      const st = r.damageStage || 'healthy'
      if (st === 'exploded' || r.dnf) {
        explodedCount++
        fireOrWreckCount++
        damagedCount++
      } else if (st === 'fire') {
        fireOrWreckCount++
        damagedCount++
      } else if (st === 'smoke') {
        damagedCount++
      }
      if (!r.dnf && Number.isFinite(r.progress) && r.progress > leaderProgress) {
        leaderProgress = r.progress
      }
    }
  }
  const multiCarIncident = Boolean(ctx.multiCarIncident) || damagedCount >= 2 || explodedCount >= 1
  const extremePileup = Boolean(ctx.extremePileup)
    || damagedCount >= 3
    || state.recentExplosions >= 2
    || explodedCount >= 2

  // Active state countdowns
  if (state.mode === RC_MODES.RED_FLAG) {
    state.aiPaceMult = 0.0
    state.deltaWarning = false
    state.timer = Math.max(0, state.timer - step)
    if (state.timer <= 0) {
      state.mode = RC_MODES.CLEAR
      state.aiPaceMult = 1.0
      state.cooldown = cfg.cooldownSec
      state.recentExplosions = 0
      state.redFlagRestartPending = true
    }
    syncBanner(state)
    return state
  }

  if (state.mode === RC_MODES.VSC) {
    state.aiPaceMult = cfg.vscAiPaceMult
    state.deltaWarning = playerSpeed > cfg.vscDeltaLimitMs + 4.0
    state.timer = Math.max(0, state.timer - step)
    if (state.timer <= 0) {
      state.mode = RC_MODES.CLEAR
      state.aiPaceMult = 1.0
      state.deltaWarning = false
      state.cooldown = cfg.cooldownSec
      state.greenTimer = cfg.greenFlashSec
    }
    syncBanner(state)
    return state
  }

  if (state.mode === RC_MODES.SAFETY_CAR || state.mode === RC_MODES.SAFETY_CAR_IN) {
    state.aiPaceMult = cfg.scAiPaceMult
    state.scArcS = (state.scArcS + cfg.scSpeedMs * step) % circuitLen
    state.deltaWarning = playerSpeed > cfg.scSpeedMs + 10.0
    state.timer = Math.max(0, state.timer - step)
    if (state.timer <= 0) {
      state.mode = RC_MODES.CLEAR
      state.aiPaceMult = 1.0
      state.deltaWarning = false
      state.cooldown = cfg.cooldownSec
      state.greenTimer = cfg.greenFlashSec
    } else if (state.timer <= cfg.scInThisLapSec) {
      state.mode = RC_MODES.SAFETY_CAR_IN
    }
    syncBanner(state)
    return state
  }

  // CLEAR mode — evaluate incident triggers once armed and off cooldown
  state.aiPaceMult = 1.0
  state.deltaWarning = false
  if (totalTime >= cfg.armSec && state.cooldown <= 0) {
    if (extremePileup && state.redFlagCount < cfg.maxRedFlagsPerRace) {
      state.mode = RC_MODES.RED_FLAG
      state.timer = cfg.redFlagDurationSec
      state.redFlagCount += 1
      state.aiPaceMult = 0.0
      state.greenTimer = 0
    } else if (multiCarIncident) {
      state.mode = RC_MODES.SAFETY_CAR
      state.timer = cfg.scDurationSec
      state.scArcS = ((leaderProgress % circuitLen) + circuitLen + 28.0) % circuitLen
      state.aiPaceMult = cfg.scAiPaceMult
      state.greenTimer = 0
    } else if (fireOrWreckCount >= 1) {
      state.mode = RC_MODES.VSC
      state.timer = cfg.vscDurationSec
      state.aiPaceMult = cfg.vscAiPaceMult
      state.greenTimer = 0
    }
  }

  syncBanner(state)
  return state
}
