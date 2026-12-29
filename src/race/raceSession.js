// Pure-JS race session state machine for Time Trial.
// Zero Three.js, cannon-es, or DOM imports so Node unit tests run directly.
import { createLapTracker } from './lapTracker.js'
import { createTrackLimitsState, resetTrackLimitsState, stepTrackLimits } from './trackLimits.js'

export const RACE_PHASES = Object.freeze({
  COUNTDOWN: 'countdown',
  RUNNING: 'running',
  PAUSED: 'paused',
  FINISHED: 'finished',
})

export const DEFAULT_RACE_CONFIG = Object.freeze({
  totalLaps: 3,
  countdownSeconds: 3,
  goFlashSeconds: 0.8,
  modeLabel: 'TIME TRIAL',
  positionLabel: 'P1/1',
})

// Pure-JS distance check against circuit centerline points (no allocations per call).
export function createOffTrackChecker(circuit, margin = 0) {
  const pts = circuit.points
  const n = pts.length
  const limit = circuit.kerbOffset + margin
  const limitSq = limit * limit
  return function isOffTrack(x, z) {
    let bestSq = Infinity
    for (let i = 0; i < n; i++) {
      const dx = x - pts[i].x
      const dz = z - pts[i].z
      const dSq = dx * dx + dz * dz
      if (dSq < bestSq) bestSq = dSq
    }
    return bestSq > limitSq
  }
}

export function createRaceSession(checkpoints, options = {}) {
  const cfg = {
    totalLaps: options.totalLaps ?? DEFAULT_RACE_CONFIG.totalLaps,
    countdownSeconds: options.countdownSeconds ?? DEFAULT_RACE_CONFIG.countdownSeconds,
    goFlashSeconds: options.goFlashSeconds ?? DEFAULT_RACE_CONFIG.goFlashSeconds,
    modeLabel: options.modeLabel ?? DEFAULT_RACE_CONFIG.modeLabel,
    positionLabel: options.positionLabel ?? DEFAULT_RACE_CONFIG.positionLabel,
    trackLimitsEnabled: Boolean(options.trackLimitsEnabled),
  }
  const isOffTrackFn = options.isOffTrack ?? null
  const tracker = createLapTracker(checkpoints)
  const trackLimits = createTrackLimitsState()

  const state = {
    phase: RACE_PHASES.COUNTDOWN,
    resumePhase: RACE_PHASES.COUNTDOWN,
    countdownRemaining: cfg.countdownSeconds,
    countdownDisplay: cfg.countdownSeconds > 0 ? String(Math.ceil(cfg.countdownSeconds)) : 'GO',
    goFlashRemaining: 0,
    totalLaps: cfg.totalLaps,
    currentLap: 1,
    totalTime: 0,
    currentLapTime: 0,
    lastLapTime: null,
    bestLapTime: null,
    validLaps: 0,
    invalidLaps: 0,
    lapValid: true,
    offTrack: false,
    lapJustCompleted: false,
    completedLaps: [],
    checkpointsPassed: 0,
    totalCheckpoints: checkpoints.length,
    nextCheckpoint: tracker.state.nextCheckpoint,
    wrongWay: false,
    modeLabel: cfg.modeLabel,
    positionLabel: cfg.positionLabel,
    standings: null,
    trackLimitsEnabled: cfg.trackLimitsEnabled,
    trackLimitsViolations: 0,
    penaltySeconds: 0,
    trackLimitsToast: '',
    trackLimitsTone: 'none',
    isDrivingAllowed: cfg.countdownSeconds <= 0,
  }

  function syncTrackLimits() {
    state.trackLimitsViolations = trackLimits.violations
    state.penaltySeconds = trackLimits.penaltySeconds + stewardsPenalty
    state.trackLimitsToast = trackLimits.toastText
    state.trackLimitsTone = trackLimits.toastTone
  }
  let stewardsPenalty = 0

  function syncFromTracker() {
    state.currentLapTime = tracker.state.currentLapTime
    state.checkpointsPassed = tracker.state.checkpointsPassed
    state.nextCheckpoint = tracker.state.nextCheckpoint
    state.totalCheckpoints = tracker.state.totalCheckpoints
    state.wrongWay = tracker.state.wrongWay
  }

  function updateCountdownDisplay() {
    if (state.phase === RACE_PHASES.COUNTDOWN) {
      state.countdownDisplay = state.countdownRemaining > 0
        ? String(Math.ceil(state.countdownRemaining))
        : 'GO'
    } else if (state.phase === RACE_PHASES.RUNNING && state.goFlashRemaining > 0) {
      state.countdownDisplay = 'GO'
    } else {
      state.countdownDisplay = ''
    }
  }

  function finishSession() {
    state.phase = RACE_PHASES.FINISHED
    state.resumePhase = RACE_PHASES.FINISHED
    state.isDrivingAllowed = false
    state.goFlashRemaining = 0
    state.countdownDisplay = ''
  }

  if (cfg.countdownSeconds <= 0) {
    state.phase = RACE_PHASES.RUNNING
    state.resumePhase = RACE_PHASES.RUNNING
    state.goFlashRemaining = cfg.goFlashSeconds
    state.isDrivingAllowed = true
    updateCountdownDisplay()
  }

  return {
    state,
    tracker,
    seed(x, z) {
      tracker.seed(x, z)
    },
    markOffTrack() {
      if (state.phase !== RACE_PHASES.RUNNING) return
      state.offTrack = true
      state.lapValid = false
    },
    pause() {
      if (state.phase === RACE_PHASES.PAUSED || state.phase === RACE_PHASES.FINISHED) return false
      state.resumePhase = state.phase
      state.phase = RACE_PHASES.PAUSED
      state.isDrivingAllowed = false
      return true
    },
    resume() {
      if (state.phase !== RACE_PHASES.PAUSED) return false
      state.phase = state.resumePhase
      state.isDrivingAllowed = state.phase === RACE_PHASES.RUNNING
      updateCountdownDisplay()
      return true
    },
    togglePause() {
      if (state.phase === RACE_PHASES.PAUSED) return this.resume()
      return this.pause()
    },
    // Soft reset (e.g. R key): resets current lap timer/checkpoints, keeps completed laps & best.
    resetCurrentLap(x = null, z = null) {
      tracker.reset(false)
      state.lapValid = true
      state.offTrack = false
      state.lapJustCompleted = false
      if (x !== null && z !== null) tracker.seed(x, z)
      syncFromTracker()
    },
    // Update mode/lap configuration before restarting a new session.
    configure(next = {}) {
      if (next.totalLaps != null) {
        cfg.totalLaps = next.totalLaps
        state.totalLaps = cfg.totalLaps
      }
      if (next.modeLabel != null) {
        cfg.modeLabel = next.modeLabel
        state.modeLabel = cfg.modeLabel
      }
      if (next.positionLabel != null) {
        cfg.positionLabel = next.positionLabel
        state.positionLabel = cfg.positionLabel
      }
      if (next.trackLimitsEnabled != null) {
        cfg.trackLimitsEnabled = Boolean(next.trackLimitsEnabled)
        state.trackLimitsEnabled = cfg.trackLimitsEnabled
      }
    },
    // Full restart: returns to countdown with clean timers, checkpoints, and results.
    addPenalty(seconds) {
      const add = Math.max(0, Number(seconds) || 0)
      if (add <= 0) return state.penaltySeconds
      stewardsPenalty += add
      syncTrackLimits()
      return state.penaltySeconds
    },
    triggerStandingRestart() {
      state.countdownRemaining = cfg.countdownSeconds
      if (cfg.countdownSeconds > 0) {
        state.phase = RACE_PHASES.COUNTDOWN
        state.resumePhase = RACE_PHASES.COUNTDOWN
        state.goFlashRemaining = 0
        state.isDrivingAllowed = false
      } else {
        state.phase = RACE_PHASES.RUNNING
        state.resumePhase = RACE_PHASES.RUNNING
        state.goFlashRemaining = cfg.goFlashSeconds
        state.isDrivingAllowed = true
      }
      updateCountdownDisplay()
    },
    restart(x = null, z = null) {
      tracker.reset(true)
      resetTrackLimitsState(trackLimits)
      stewardsPenalty = 0
      syncTrackLimits()
      state.completedLaps.length = 0
      state.totalTime = 0
      state.currentLap = 1
      state.lastLapTime = null
      state.bestLapTime = null
      state.validLaps = 0
      state.invalidLaps = 0
      state.lapValid = true
      state.offTrack = false
      state.lapJustCompleted = false
      state.countdownRemaining = cfg.countdownSeconds
      if (cfg.countdownSeconds > 0) {
        state.phase = RACE_PHASES.COUNTDOWN
        state.resumePhase = RACE_PHASES.COUNTDOWN
        state.goFlashRemaining = 0
        state.isDrivingAllowed = false
      } else {
        state.phase = RACE_PHASES.RUNNING
        state.resumePhase = RACE_PHASES.RUNNING
        state.goFlashRemaining = cfg.goFlashSeconds
        state.isDrivingAllowed = true
      }
      if (x !== null && z !== null) tracker.seed(x, z)
      syncFromTracker()
      updateCountdownDisplay()
    },
    step(x, z, dt) {
      state.lapJustCompleted = false
      if (state.phase === RACE_PHASES.PAUSED || state.phase === RACE_PHASES.FINISHED) {
        return state
      }

      if (state.phase === RACE_PHASES.COUNTDOWN) {
        state.countdownRemaining = Math.max(0, state.countdownRemaining - dt)
        if (state.countdownRemaining <= 0) {
          state.phase = RACE_PHASES.RUNNING
          state.resumePhase = RACE_PHASES.RUNNING
          state.goFlashRemaining = cfg.goFlashSeconds
          state.isDrivingAllowed = true
          if (x !== null && z !== null) tracker.seed(x, z)
        }
        updateCountdownDisplay()
        return state
      }

      // phase === RUNNING
      if (state.goFlashRemaining > 0) {
        state.goFlashRemaining = Math.max(0, state.goFlashRemaining - dt)
      }
      updateCountdownDisplay()

      state.totalTime += dt

      const offNow = isOffTrackFn ? isOffTrackFn(x, z) : false
      state.offTrack = offNow
      if (offNow) state.lapValid = false
      if (cfg.trackLimitsEnabled) {
        stepTrackLimits(trackLimits, offNow, dt, true)
        syncTrackLimits()
      } else if (state.trackLimitsToast) {
        resetTrackLimitsState(trackLimits)
        syncTrackLimits()
      }

      const lapState = tracker.step(x, z, dt)
      if (lapState.lapJustCompleted) {
        const completedLapNum = state.currentLap
        const lapTime = lapState.lastLapTime
        const isValid = state.lapValid

        state.completedLaps.push({
          lap: completedLapNum,
          time: lapTime,
          valid: isValid,
          offTrack: !isValid,
        })
        state.lastLapTime = lapTime
        if (isValid) {
          state.validLaps += 1
          if (state.bestLapTime === null || lapTime < state.bestLapTime) {
            state.bestLapTime = lapTime
          }
        } else {
          state.invalidLaps += 1
        }

        state.lapJustCompleted = true
        state.lapValid = true
        state.offTrack = false

        if (state.completedLaps.length >= cfg.totalLaps) {
          state.currentLap = cfg.totalLaps
          finishSession()
        } else {
          state.currentLap = state.completedLaps.length + 1
        }
      }

      syncFromTracker()
      return state
    },
  }
}
