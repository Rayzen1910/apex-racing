import test from 'node:test'
import assert from 'node:assert/strict'
import {
  RC_MODES,
  RC_CONFIG,
  estimateImpactG,
  createRaceControlState,
  resetRaceControlState,
  stepRaceControl,
  skipRedFlag,
  isSpeedLimited,
  recordImpactForRaceControl,
  recordExplosionEvent,
  createStewardsState,
  noteStewardsIncident,
  stepStewards,
  getOverlayState,
} from '../src/race/raceControl.js'
import { createCircuitData } from '../src/tracks/circuitData.js'
import { createStandingsTracker } from '../src/ai/standings.js'
import { DEFAULT_GRID_ROSTER } from '../src/ai/gridConfig.js'
import { awardRacePoints } from '../src/race/championship.js'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: (k) => { map.delete(k) },
  }
}

test('Time Trial never triggers VSC, Safety Car, or Red Flag', () => {
  const rc = createRaceControlState()
  const ctx = {
    isGrandPrix: false,
    phase: 'running',
    totalTime: 30,
    circuitLength: 1600,
    playerSpeed: 60,
    rivals: [
      { damageStage: 'exploded', dnf: true, progress: 100 },
      { damageStage: 'exploded', dnf: true, progress: 90 },
      { damageStage: 'fire', progress: 80 },
    ],
  }
  stepRaceControl(rc, ctx, 0.5)
  assert.equal(rc.mode, RC_MODES.CLEAR)
  assert.equal(isSpeedLimited(rc), false)
  assert.equal(rc.aiPaceMult, 1.0)
})

test('VSC triggers on single-car fire, caps AI pace, warns speeding player, and clears to GREEN', () => {
  const rc = createRaceControlState()
  const fireCtx = {
    isGrandPrix: true,
    phase: 'running',
    totalTime: 10,
    circuitLength: 1600,
    playerSpeed: 55,
    rivals: [{ damageStage: 'fire', progress: 200 }],
  }
  stepRaceControl(rc, fireCtx, 0.1)
  assert.equal(rc.mode, RC_MODES.VSC)
  assert.equal(isSpeedLimited(rc), true)
  assert.equal(rc.aiPaceMult, RC_CONFIG.vscAiPaceMult)
  assert.match(rc.bannerLabel, /VSC/)

  // Speeding player receives delta slow-down prompt.
  stepRaceControl(rc, fireCtx, 0.2)
  assert.equal(rc.deltaWarning, true)
  assert.match(rc.bannerLabel, /SLOW DOWN/)

  // Slow down clears delta warning.
  fireCtx.playerSpeed = 28
  stepRaceControl(rc, fireCtx, 0.2)
  assert.equal(rc.deltaWarning, false)

  // Advance past VSC duration -> clears to CLEAR with green banner flash.
  fireCtx.rivals = []
  stepRaceControl(rc, fireCtx, RC_CONFIG.vscDurationSec + 0.1)
  assert.equal(rc.mode, RC_MODES.CLEAR)
  assert.equal(rc.aiPaceMult, 1.0)
  assert.equal(rc.bannerTone, 'green')
})

test('SAFETY_CAR deploys on multi-car incident, transitions to IN THIS LAP, and restarts green', () => {
  const rc = createRaceControlState()
  const scCtx = {
    isGrandPrix: true,
    phase: 'running',
    totalTime: 15,
    circuitLength: 1600,
    playerSpeed: 22,
    rivals: [
      { damageStage: 'smoke', progress: 300 },
      { damageStage: 'smoke', progress: 290 },
    ],
  }
  stepRaceControl(rc, scCtx, 0.1)
  assert.equal(rc.mode, RC_MODES.SAFETY_CAR)
  assert.equal(rc.aiPaceMult, RC_CONFIG.scAiPaceMult)
  const startS = rc.scArcS
  const ov1 = getOverlayState(rc)
  assert.equal(ov1.scVisible, true)
  assert.equal(ov1.scInThisLap, false)

  // Advance into final window -> SAFETY_CAR_IN ("IN THIS LAP").
  stepRaceControl(rc, scCtx, RC_CONFIG.scDurationSec - RC_CONFIG.scInThisLapSec + 0.2)
  assert.equal(rc.mode, RC_MODES.SAFETY_CAR_IN)
  assert.match(rc.bannerLabel, /IN THIS LAP/)
  assert.notEqual(rc.scArcS, startS, 'safety car advances along spline')

  // Complete SC period -> returns to CLEAR with green wave.
  scCtx.rivals = []
  stepRaceControl(rc, scCtx, RC_CONFIG.scInThisLapSec + 0.2)
  assert.equal(rc.mode, RC_MODES.CLEAR)
  assert.equal(getOverlayState(rc).scVisible, false)
  assert.equal(rc.bannerTone, 'green')
})

test('RED_FLAG triggers at most once per race, supports skip, and signals standing restart', () => {
  const rc = createRaceControlState()
  const pileupCtx = {
    isGrandPrix: true,
    phase: 'running',
    totalTime: 20,
    circuitLength: 1600,
    playerSpeed: 10,
    rivals: [
      { damageStage: 'smoke', progress: 100 },
      { damageStage: 'fire', progress: 98 },
      { damageStage: 'smoke', progress: 95 },
    ],
  }
  stepRaceControl(rc, pileupCtx, 0.1)
  assert.equal(rc.mode, RC_MODES.RED_FLAG)
  assert.equal(rc.redFlagCount, 1)
  assert.equal(getOverlayState(rc).redFlagActive, true)

  // Skip finishes suspension overlay immediately on next step.
  assert.equal(skipRedFlag(rc), true)
  stepRaceControl(rc, pileupCtx, 0.016)
  assert.equal(rc.mode, RC_MODES.CLEAR)
  assert.equal(rc.redFlagRestartPending, true)

  // Even after cooldown + consecutive explosions, Red Flag MUST NOT trigger a second time.
  rc.cooldown = 0
  pileupCtx.totalTime = 50
  recordExplosionEvent(rc, 48)
  recordExplosionEvent(rc, 49)
  stepRaceControl(rc, pileupCtx, 0.1)
  assert.notEqual(rc.mode, RC_MODES.RED_FLAG)
  assert.equal(rc.redFlagCount, 1)
  assert.equal(rc.mode, RC_MODES.SAFETY_CAR)

  resetRaceControlState(rc)
  assert.equal(rc.redFlagCount, 0)
  assert.equal(rc.mode, RC_MODES.CLEAR)
})

test('standings sorts DNF strictly below active and finished runners, awarding 0 championship points', () => {
  const circuit = createCircuitData()
  const racers = DEFAULT_GRID_ROSTER.slice(0, 4)
  const tracker = createStandingsTracker(circuit, racers)
  const states = [
    { x: 0, z: 0, lap: 1, completedLaps: 0, checkpointsPassed: 1, finished: false, dnf: false },
    { x: 0, z: 0, lap: 3, completedLaps: 2, checkpointsPassed: 3, finished: false, dnf: true }, // high progress but DNF
    { x: 0, z: 0, lap: 3, completedLaps: 3, checkpointsPassed: 5, finished: true, finishTime: 90, dnf: false },
    { x: 0, z: 0, lap: 2, completedLaps: 1, checkpointsPassed: 2, finished: false, dnf: false },
  ]
  const sorted = tracker.update(states)
  assert.equal(sorted[0].id, 'ai-2')
  assert.equal(sorted[sorted.length - 1].id, 'ai-1')
  assert.equal(sorted[sorted.length - 1].dnf, true)

  const storage = createMemoryStorage()
  const { awardedById } = awardRacePoints(sorted, storage)
  assert.equal(awardedById['ai-2'], 25)
  assert.equal(awardedById['ai-1'], 0)
})

test('estimateImpactG scales impact severity and Stewards +5s applies once per cooldown', () => {
  assert.equal(estimateImpactG(0), 0)
  const gLow = estimateImpactG(9)
  const gHigh = estimateImpactG(24)
  assert.ok(gLow >= 8 && gLow < 12, `expected ~8.3G, got ${gLow}`)
  assert.ok(gHigh >= 20, `expected >= 20G, got ${gHigh}`)

  const rc = createRaceControlState()
  recordImpactForRaceControl(rc, 9.5)
  assert.match(rc.impactToastText, /IMPACT/)
  assert.equal(rc.impactMedicalCheck, false)
  assert.equal(rc.medicalLedAlert, false)

  recordImpactForRaceControl(rc, 24)
  assert.match(rc.impactToastText, /MEDICAL CHECK/)
  assert.equal(rc.impactMedicalCheck, true)
  assert.equal(rc.medicalLedAlert, true)

  const st = createStewardsState()
  // Soft bump ignored
  assert.equal(noteStewardsIncident(st, { isGrandPrix: true, racing: true, closingSpeed: 2, playerBehind: true }), false)
  // Time Trial ignored
  assert.equal(noteStewardsIncident(st, { isGrandPrix: false, racing: true, closingSpeed: 15, playerBehind: true }), false)
  // Violent rear-end triggers review
  assert.equal(noteStewardsIncident(st, { isGrandPrix: true, racing: true, closingSpeed: 12, playerBehind: true }), true)
  assert.match(st.toastText, /INCIDENT NOTED/)
  // Debounced during cooldown
  assert.equal(noteStewardsIncident(st, { isGrandPrix: true, racing: true, closingSpeed: 18, sideSlam: true }), false)
  // Decision arrives after review delay with +5s penalty once
  assert.equal(stepStewards(st, 0.5), 0)
  assert.equal(stepStewards(st, RC_CONFIG.stewardsReviewSec), RC_CONFIG.stewardsPenaltySec)
  assert.match(st.toastText, /\+5s/)
  assert.equal(stepStewards(st, RC_CONFIG.stewardsDecisionSec + 0.1), 0)
  assert.equal(st.toastText, '')
})
