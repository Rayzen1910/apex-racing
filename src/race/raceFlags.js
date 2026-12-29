// Pure-JS Broadcast Race Flags evaluator.
// Priority order (racing): DOUBLE_YELLOW > YELLOW > BLACK_ORANGE > BLUE > GREEN (and CHECKERED on final lap/finish).
// Zero Three.js, cannon-es, or DOM imports; zero per-frame allocations.

export const RACE_FLAGS = Object.freeze({
  NONE: 'NONE',
  GREEN: 'GREEN',
  YELLOW: 'YELLOW',
  DOUBLE_YELLOW: 'DOUBLE_YELLOW',
  BLUE: 'BLUE',
  BLACK_ORANGE: 'BLACK_ORANGE',
  CHECKERED: 'CHECKERED',
})

export const FLAG_PRIORITY = Object.freeze({
  [RACE_FLAGS.NONE]: 0,
  [RACE_FLAGS.GREEN]: 1,
  [RACE_FLAGS.CHECKERED]: 1,
  [RACE_FLAGS.BLUE]: 2,
  [RACE_FLAGS.BLACK_ORANGE]: 3,
  [RACE_FLAGS.YELLOW]: 4,
  [RACE_FLAGS.DOUBLE_YELLOW]: 5,
})

export const FLAG_META = Object.freeze({
  [RACE_FLAGS.NONE]: Object.freeze({ label: '', chip: '', tone: 'none' }),
  [RACE_FLAGS.GREEN]: Object.freeze({ label: 'GREEN FLAG · TRACK CLEAR', chip: 'GRN', tone: 'green' }),
  [RACE_FLAGS.YELLOW]: Object.freeze({ label: 'YELLOW FLAG · SLOW CAR AHEAD', chip: 'YEL', tone: 'yellow' }),
  [RACE_FLAGS.DOUBLE_YELLOW]: Object.freeze({ label: 'DOUBLE YELLOW · INCIDENT ON TRACK', chip: '2×Y', tone: 'double-yellow' }),
  [RACE_FLAGS.BLUE]: Object.freeze({ label: 'BLUE FLAG · FASTER CAR CLOSING', chip: 'BLU', tone: 'blue' }),
  [RACE_FLAGS.BLACK_ORANGE]: Object.freeze({ label: 'BOX WARNING · CRITICAL DAMAGE', chip: 'B/O', tone: 'black-orange' }),
  [RACE_FLAGS.CHECKERED]: Object.freeze({ label: 'FINAL LAP · CHECKERED AHEAD', chip: 'FIN', tone: 'checkered' }),
})

export const FLAG_CONFIG = Object.freeze({
  greenFlashSec: 2.0,           // s brief green flash on start or hazard clear
  incidentArmSec: 4.0,          // s after lights out before slow-speed triggers yellow
  slowSpeedMs: 12.0,            // m/s (~43 km/h) single-car slow warning
  stoppedSpeedMs: 2.5,          // m/s stopped wreck trigger
  yellowAheadDistMax: 160.0,    // m forward lookahead for single-car yellow
  doubleYellowDistMax: 220.0,   // m proximity for fire/explosion/stopped wreck
  blueDistMax: 48.0,            // m behind player for faster lap-ahead rival
  blueLateralMax: 16.0,         // m lateral corridor for blue flag check
  blueMinClosingSpeedMs: 1.0,   // m/s closing speed threshold
})

export function createRaceFlagState() {
  return {
    flag: RACE_FLAGS.NONE,
    label: '',
    chip: '',
    tone: 'none',
    greenTimer: 0,
    hadHazard: false,
    startedGreenShown: false,
  }
}

export function resetRaceFlagState(state) {
  state.flag = RACE_FLAGS.NONE
  state.label = ''
  state.chip = ''
  state.tone = 'none'
  state.greenTimer = 0
  state.hadHazard = false
  state.startedGreenShown = false
  return state
}

function applyFlagMeta(state, flag, isFinished = false) {
  const meta = FLAG_META[flag] || FLAG_META[RACE_FLAGS.NONE]
  state.flag = flag
  state.label = (flag === RACE_FLAGS.CHECKERED && isFinished) ? 'CHECKERED FLAG · FINISH' : meta.label
  state.chip = meta.chip
  state.tone = meta.tone
  return state
}

/**
 * Pure stateless priority resolver for unit testing and state updates.
 * Strict order: DOUBLE_YELLOW > YELLOW > BLACK_ORANGE > BLUE > GREEN (then CHECKERED fallback).
 */
export function resolveFlagPriority({
  doubleYellow = false,
  yellow = false,
  blackOrange = false,
  blue = false,
  green = false,
  checkered = false,
} = {}) {
  if (doubleYellow) return RACE_FLAGS.DOUBLE_YELLOW
  if (yellow) return RACE_FLAGS.YELLOW
  if (blackOrange) return RACE_FLAGS.BLACK_ORANGE
  if (blue) return RACE_FLAGS.BLUE
  if (green) return RACE_FLAGS.GREEN
  if (checkered) return RACE_FLAGS.CHECKERED
  return RACE_FLAGS.NONE
}

/**
 * Evaluate and step broadcast race flags in place (zero allocations).
 */
export function stepRaceFlags(ctx, state, dt = 0, cfg = FLAG_CONFIG) {
  if (!ctx) return state
  const step = Number(dt) > 0 ? Number(dt) : 0
  const phase = ctx.phase || 'countdown'

  if (phase === 'finished') {
    state.greenTimer = 0
    state.hadHazard = false
    return applyFlagMeta(state, RACE_FLAGS.CHECKERED, true)
  }

  if (phase !== 'running') {
    return applyFlagMeta(state, RACE_FLAGS.NONE, false)
  }

  if (!state.startedGreenShown) {
    state.startedGreenShown = true
    state.greenTimer = cfg.greenFlashSec
  }

  const totalTime = Number(ctx.totalTime) || 0
  const Armed = totalTime >= cfg.incidentArmSec
  const playerDamage = ctx.playerDamageStage || 'healthy'
  const blackOrange = Boolean(ctx.blackOrange) || playerDamage === 'fire' || playerDamage === 'exploded'

  let doubleYellow = Boolean(ctx.doubleYellow)
  let yellow = Boolean(ctx.yellow)
  let blue = Boolean(ctx.blue)

  const rivals = ctx.rivals
  if (Array.isArray(rivals) && rivals.length > 0) {
    const px = Number(ctx.playerX) || 0
    const pz = Number(ctx.playerZ) || 0
    const pfx = Number.isFinite(ctx.playerFx) ? ctx.playerFx : 0
    const pfz = Number.isFinite(ctx.playerFz) ? ctx.playerFz : 1
    const prx = -pfz
    const prz = pfx
    const pSpeed = Number(ctx.playerSpeed) || 0
    const pLap = Number(ctx.playerLap) || 1
    const pDone = Number(ctx.playerCompletedLaps) || Math.max(0, pLap - 1)
    const pProgress = Number(ctx.playerProgress) || 0
    const circuitLen = Number(ctx.circuitLength) || 1000

    for (let i = 0; i < rivals.length; i++) {
      const r = rivals[i]
      if (!r || r.isPlayer || r.finished) continue
      const dx = r.x - px
      const dz = r.z - pz
      const distSq = dx * dx + dz * dz
      const along = dx * pfx + dz * pfz
      const lat = Math.abs(dx * prx + dz * prz)
      const rSpeed = Number(r.speed) || 0
      const rStage = r.damageStage || 'healthy'

      if (rStage === 'fire' || rStage === 'exploded' || (Armed && rSpeed <= cfg.stoppedSpeedMs)) {
        if (distSq <= cfg.doubleYellowDistMax * cfg.doubleYellowDistMax) {
          doubleYellow = true
        }
      } else if (
        along >= 2 && along <= cfg.yellowAheadDistMax &&
        (rStage === 'smoke' || Boolean(r.offTrack) || (Armed && rSpeed < cfg.slowSpeedMs))
      ) {
        yellow = true
      }

      if (!blue) {
        const rLap = Number(r.lap) || 1
        const rDone = Number(r.completedLaps) || Math.max(0, rLap - 1)
        const rProgress = Number(r.progress) || 0
        const lapAhead = rDone > pDone || (rProgress - pProgress) > circuitLen * 0.55
        if (
          lapAhead &&
          along < -2 && along >= -cfg.blueDistMax &&
          lat <= cfg.blueLateralMax &&
          rSpeed > pSpeed + cfg.blueMinClosingSpeedMs
        ) {
          blue = true
        }
      }
    }
  }

  const hasHazard = doubleYellow || yellow || blackOrange
  if (hasHazard) {
    state.hadHazard = true
    state.greenTimer = 0
  } else if (state.hadHazard) {
    state.hadHazard = false
    state.greenTimer = cfg.greenFlashSec
  } else if (state.greenTimer > 0) {
    state.greenTimer = Math.max(0, state.greenTimer - step)
  }

  const green = state.greenTimer > 0
  const isFinalLap = Boolean(ctx.isFinalLap) || ((Number(ctx.totalLaps) || 0) >= 1 && (Number(ctx.currentLap) || 0) >= (Number(ctx.totalLaps) || 0))
  const nextFlag = resolveFlagPriority({
    doubleYellow,
    yellow,
    blackOrange,
    blue,
    green,
    checkered: isFinalLap,
  })

  return applyFlagMeta(state, nextFlag, false)
}
