import test from 'node:test'
import assert from 'node:assert/strict'
import { createCircuitData } from '../src/tracks/circuitData.js'
import { createRaceSession } from '../src/race/raceSession.js'
import { RECORDS_STORAGE_KEY, MODE_IDS, recordLapTime } from '../src/race/gameModes.js'
import {
  TYRE_IDS,
  TYRE_STORAGE_KEY,
  TYRE_COMPOUNDS,
  DEFAULT_TYRE_ID,
  validateTyreId,
  loadTyreCompound,
  saveTyreCompound,
  createTyreState,
  stepTyreState,
  applyTyreGrip,
  computeTyreGripMultiplier,
} from '../src/race/tyreModel.js'
import {
  TRACK_LIMITS_CONFIG,
  createTrackLimitsState,
  stepTrackLimits,
  computeTrackLimitsPenalty,
} from '../src/race/trackLimits.js'
import {
  CHAMPIONSHIP_STORAGE_KEY,
  POINTS_TABLE,
  getPointsForPosition,
  loadChampionship,
  awardRacePoints,
  getSortedDriverStandings,
  resetChampionship,
} from '../src/race/championship.js'
import { buildGridSlots, DEFAULT_GRID_ROSTER } from '../src/ai/gridConfig.js'
import { TCAM_HEX, resolveTCamColor } from '../src/vehicles/FormulaCarView.js'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: (k) => { map.delete(k) },
    clear: () => { map.clear() },
  }
}

test('tyreModel orders initial grip & wear soft > medium > hard, and hard leads late on 5 laps', () => {
  const softSpec = TYRE_COMPOUNDS[TYRE_IDS.SOFT]
  const medSpec = TYRE_COMPOUNDS[TYRE_IDS.MEDIUM]
  const hardSpec = TYRE_COMPOUNDS[TYRE_IDS.HARD]

  assert.equal(softSpec.baseGrip, 1.06)
  assert.equal(medSpec.baseGrip, 1.00)
  assert.equal(hardSpec.baseGrip, 0.95)
  assert.ok(softSpec.wearPerLap > medSpec.wearPerLap)
  assert.ok(medSpec.wearPerLap > hardSpec.wearPerLap)
  assert.ok(softSpec.warmupRate > medSpec.warmupRate)
  assert.ok(medSpec.warmupRate > hardSpec.warmupRate)

  const soft = createTyreState(TYRE_IDS.SOFT)
  const med = createTyreState(TYRE_IDS.MEDIUM)
  const hard = createTyreState(TYRE_IDS.HARD)

  // Initial (cold) grip ordering: soft > medium > hard.
  assert.ok(soft.gripMult > med.gripMult)
  assert.ok(med.gripMult > hard.gripMult)

  // Simulate 5 clean laps of 1600m each at steady pace.
  const circuitLen = 1600
  const stepsPerLap = 40
  const distPerStep = circuitLen / stepsPerLap
  for (let i = 0; i < 5 * stepsPerLap; i++) {
    const inp = { speed: 55, brake: 0, steer: 0.12, offTrack: false, offLine: false, circuitLength: circuitLen, distanceDelta: distPerStep, racing: true }
    stepTyreState(soft, inp, 0.5)
    stepTyreState(med, inp, 0.5)
    stepTyreState(hard, inp, 0.5)
  }

  // Wear remaining ordering: soft < medium < hard.
  assert.ok(soft.wear < med.wear, `soft wear ${soft.wear} should be lower than medium ${med.wear}`)
  assert.ok(med.wear < hard.wear, `medium wear ${med.wear} should be lower than hard ${hard.wear}`)
  // Late-stint 5-lap grip: hard overtakes both medium and soft.
  assert.ok(hard.gripMult > med.gripMult, `hard late grip ${hard.gripMult} should beat medium ${med.gripMult}`)
  assert.ok(med.gripMult > soft.gripMult, `medium late grip ${med.gripMult} should beat soft ${soft.gripMult}`)

  // Fresh warm peak check via pure multiplier helper.
  assert.equal(computeTyreGripMultiplier(softSpec, 1, 1, 0, 0), 1.06)
  assert.equal(computeTyreGripMultiplier(medSpec, 1, 1, 0, 0), 1.00)
  assert.equal(computeTyreGripMultiplier(hardSpec, 1, 1, 0, 0), 0.95)
})

test('tyreModel handles flat-spots, off-line marbles recovery, applyTyreGrip, and isolated persistence', () => {
  const clean = createTyreState(TYRE_IDS.MEDIUM)
  const locked = createTyreState(TYRE_IDS.MEDIUM)

  // Warm both first.
  for (let i = 0; i < 20; i++) {
    stepTyreState(clean, { speed: 50, brake: 0, steer: 0, racing: true, distanceDelta: 25 }, 0.5)
    stepTyreState(locked, { speed: 50, brake: 0, steer: 0, racing: true, distanceDelta: 25 }, 0.5)
  }

  // Prolonged heavy brake lockup triggers flat-spot wear, vibration, and lower grip.
  for (let i = 0; i < 20; i++) {
    stepTyreState(locked, { speed: 45, brake: 0.95, steer: 0, racing: true, distanceDelta: 4 }, 0.1)
  }
  assert.ok(locked.flatSpot > 0.1, `expected flatSpot > 0.1, got ${locked.flatSpot}`)
  assert.ok(locked.vibration > 0, 'expected positive vibration from flat-spot')
  assert.ok(locked.wear < clean.wear, 'flat-spot should add extra wear')
  assert.ok(locked.gripMult < clean.gripMult, 'flat-spot should reduce grip')

  // Off-line marbles reduce grip briefly, then clean back up on the racing line.
  const marblesCar = createTyreState(TYRE_IDS.MEDIUM)
  stepTyreState(marblesCar, { speed: 50, offLine: true, racing: true, distanceDelta: 50 }, 1.0)
  assert.ok(marblesCar.marbles > 0.4)
  const dirtyGrip = marblesCar.gripMult
  for (let i = 0; i < 10; i++) {
    stepTyreState(marblesCar, { speed: 50, offLine: false, offTrack: false, racing: true, distanceDelta: 20 }, 0.4)
  }
  assert.equal(marblesCar.marbles, 0)
  assert.ok(marblesCar.gripMult > dirtyGrip, 'tyres should recover grip once marbles clean off')

  // applyTyreGrip updates wheelInfos frictionSlip without mutating cfg.
  const cfg = { gripFront: 2.1, gripRear: 2.3 }
  const vehicle = { wheelInfos: [{ frictionSlip: 2.1 }, { frictionSlip: 2.1 }, { frictionSlip: 2.3 }, { frictionSlip: 2.3 }] }
  const softFresh = createTyreState(TYRE_IDS.SOFT)
  softFresh.temp = 1.0
  stepTyreState(softFresh, { racing: false }, 0)
  applyTyreGrip(vehicle, cfg, softFresh)
  assert.equal(cfg.gripFront, 2.1)
  assert.equal(cfg.gripRear, 2.3)
  assert.ok(Math.abs(vehicle.wheelInfos[0].frictionSlip - 2.1 * 1.06) < 1e-6)
  assert.ok(Math.abs(vehicle.wheelInfos[2].frictionSlip - 2.3 * 1.06) < 1e-6)

  // Isolated storage key does not affect records storage.
  const storage = createMemoryStorage()
  recordLapTime(MODE_IDS.TIME_TRIAL, 41.5, true, storage)
  assert.equal(loadTyreCompound(storage), DEFAULT_TYRE_ID)
  assert.equal(validateTyreId('hyper_soft'), DEFAULT_TYRE_ID)
  assert.equal(saveTyreCompound(TYRE_IDS.HARD, storage), TYRE_IDS.HARD)
  assert.equal(storage.getItem(TYRE_STORAGE_KEY), 'hard')
  assert.equal(loadTyreCompound(storage), TYRE_IDS.HARD)
  assert.ok(storage.getItem(RECORDS_STORAGE_KEY)?.includes('41.5'))
  storage.setItem(TYRE_STORAGE_KEY, 'corrupt')
  assert.equal(loadTyreCompound(storage), DEFAULT_TYRE_ID)
})

test('trackLimits debounces corner exits, escalates 1/3 -> 2/3 -> +5s -> +10s total, and preserves Time Trial', () => {
  assert.equal(computeTrackLimitsPenalty(0), 0)
  assert.equal(computeTrackLimitsPenalty(1), 0)
  assert.equal(computeTrackLimitsPenalty(2), 0)
  assert.equal(computeTrackLimitsPenalty(3), 5)
  assert.equal(computeTrackLimitsPenalty(4), 5)
  assert.equal(computeTrackLimitsPenalty(5), 10)
  assert.equal(computeTrackLimitsPenalty(7), 10)

  const tl = createTrackLimitsState()
  const triggerExcursion = () => {
    // Brief kerb bounce below minOffTrackSec must be ignored.
    stepTrackLimits(tl, true, 0.05, true)
    assert.equal(tl.triggered, false)
    // Stay off-track past debounce threshold -> counts once.
    stepTrackLimits(tl, true, TRACK_LIMITS_CONFIG.minOffTrackSec, true)
    assert.equal(tl.triggered, true)
    // Holding off-track continuously during same corner exit must NOT spam.
    for (let i = 0; i < 10; i++) {
      stepTrackLimits(tl, true, 0.5, true)
      assert.equal(tl.triggered, false)
    }
    // Return on track and wait past cooldown.
    stepTrackLimits(tl, false, TRACK_LIMITS_CONFIG.cooldownSec + 0.1, true)
  }

  // Violation 1: warning 1/3
  triggerExcursion()
  assert.equal(tl.violations, 1)
  assert.equal(tl.penaltySeconds, 0)

  // Verify toast string directly on fresh trigger.
  const tlCheck = createTrackLimitsState()
  stepTrackLimits(tlCheck, true, 0.2, true)
  assert.equal(tlCheck.toastText, 'TRACK LIMITS 1/3')
  stepTrackLimits(tlCheck, false, 5.0, true)
  stepTrackLimits(tlCheck, true, 0.2, true)
  assert.equal(tlCheck.toastText, 'TRACK LIMITS 2/3')
  stepTrackLimits(tlCheck, false, 5.0, true)
  stepTrackLimits(tlCheck, true, 0.2, true)
  assert.equal(tlCheck.penaltySeconds, 5)
  assert.equal(tlCheck.addedPenalty, 5)
  assert.match(tlCheck.toastText, /\+5s/)
  stepTrackLimits(tlCheck, false, 5.0, true)
  stepTrackLimits(tlCheck, true, 0.2, true)
  assert.equal(tlCheck.violations, 4)
  assert.equal(tlCheck.penaltySeconds, 5)
  assert.equal(tlCheck.addedPenalty, 0)
  stepTrackLimits(tlCheck, false, 5.0, true)
  stepTrackLimits(tlCheck, true, 0.2, true)
  assert.equal(tlCheck.violations, 5)
  assert.equal(tlCheck.penaltySeconds, 10)
  assert.equal(tlCheck.addedPenalty, 5)
  assert.match(tlCheck.toastText, /\+10s/)
  // 6th violation stays capped at +10s total.
  stepTrackLimits(tlCheck, false, 5.0, true)
  stepTrackLimits(tlCheck, true, 0.2, true)
  assert.equal(tlCheck.violations, 6)
  assert.equal(tlCheck.penaltySeconds, 10)
  assert.equal(tlCheck.addedPenalty, 0)

  // Time Trial raceSession (trackLimitsEnabled: false) never accumulates warnings or penalties.
  const circuit = createCircuitData()
  const cp0 = circuit.checkpoints[0]
  const farX = cp0.x + cp0.nx * (circuit.kerbOffset + 4)
  const farZ = cp0.z + cp0.nz * (circuit.kerbOffset + 4)
  const ttSession = createRaceSession(circuit.checkpoints, {
    countdownSeconds: 0,
    isOffTrack: () => true,
    trackLimitsEnabled: false,
  })
  ttSession.step(farX, farZ, 1.0)
  assert.equal(ttSession.state.lapValid, false)
  assert.equal(ttSession.state.trackLimitsViolations, 0)
  assert.equal(ttSession.state.penaltySeconds, 0)
  assert.equal(ttSession.state.trackLimitsToast, '')

  // Grand Prix raceSession (trackLimitsEnabled: true) counts excursions and escalates penalties.
  let offFlag = true
  const gpSession = createRaceSession(circuit.checkpoints, {
    countdownSeconds: 0,
    isOffTrack: () => offFlag,
    trackLimitsEnabled: true,
  })
  for (let i = 0; i < 3; i++) {
    offFlag = true
    gpSession.step(farX, farZ, 0.2)
    offFlag = false
    gpSession.step(cp0.x, cp0.z, 5.0)
  }
  assert.equal(gpSession.state.trackLimitsViolations, 3)
  assert.equal(gpSession.state.penaltySeconds, 5)
  gpSession.restart(cp0.x, cp0.z)
  assert.equal(gpSession.state.trackLimitsViolations, 0)
  assert.equal(gpSession.state.penaltySeconds, 0)
})

test('championship awards 25-18-15-12-10-8-6-4-2-1-0-0, persists cumulatively, and resets cleanly', () => {
  assert.deepEqual([...POINTS_TABLE], [25, 18, 15, 12, 10, 8, 6, 4, 2, 1])
  const expected = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 0, 0]
  const actual = expected.map((_, i) => getPointsForPosition(i + 1))
  assert.deepEqual(actual, expected)
  assert.equal(getPointsForPosition(0), 0)
  assert.equal(getPointsForPosition(-1), 0)

  const storage = createMemoryStorage()
  const round1 = DEFAULT_GRID_ROSTER.map((r, i) => ({
    position: i + 1,
    id: r.id,
    name: r.name,
    code: r.code,
    team: r.team,
    color: '#E1062C',
    isPlayer: r.isPlayer,
  }))

  const r1 = awardRacePoints(round1, storage)
  assert.equal(r1.awardedById.player, 25)
  assert.equal(r1.awardedById['ai-1'], 18)
  assert.equal(r1.awardedById['ai-9'], 1)
  assert.equal(r1.awardedById['ai-10'], 0)
  assert.equal(r1.awardedById['ai-11'], 0)
  assert.equal(r1.championship.rounds, 1)
  assert.ok(storage.getItem(CHAMPIONSHIP_STORAGE_KEY))

  // Round 2: player finishes P2 (+18 -> 43), ai-1 finishes P1 (+25 -> 43, tiebreak wins equal -> player tiebreak).
  const round2 = round1.slice()
  round2[0] = { ...round1[1], position: 1 }
  round2[1] = { ...round1[0], position: 2 }
  const r2 = awardRacePoints(round2, storage)
  assert.equal(r2.championship.rounds, 2)
  assert.equal(r2.championship.drivers.player.points, 43)
  assert.equal(r2.championship.drivers['ai-1'].points, 43)

  const loaded = loadChampionship(storage)
  const table = getSortedDriverStandings(loaded)
  assert.equal(table.length, 12)
  assert.equal(table[0].points, 43)
  assert.equal(table[0].isPlayer, true)
  assert.equal(table[8].points, 4)
  assert.equal(table[9].points, 2)
  assert.equal(table[10].points, 0)
  assert.equal(table[11].points, 0)

  // Reset clears isolated championship key cleanly.
  const empty = resetChampionship(storage)
  assert.equal(empty.rounds, 0)
  assert.equal(storage.getItem(CHAMPIONSHIP_STORAGE_KEY), null)
  assert.equal(getSortedDriverStandings(loadChampionship(storage)).length, 0)
})

test('T-cam color coding assigns black to lead car per team and yellow #FACC15 to second car', () => {
  const circuit = createCircuitData()
  // Default roster: 12 unique teams -> every car is lead car (teamCarIndex 0, black T-cam).
  const slots = buildGridSlots(circuit, DEFAULT_GRID_ROSTER)
  for (const s of slots) {
    assert.equal(s.teamCarIndex, 0)
    assert.equal(resolveTCamColor(s.livery, { teamCarIndex: s.teamCarIndex }), TCAM_HEX.LEAD)
  }

  // Shared team: lead car gets black, second car gets bright yellow (#FACC15).
  const sharedRoster = [
    DEFAULT_GRID_ROSTER[0],
    { ...DEFAULT_GRID_ROSTER[1], team: DEFAULT_GRID_ROSTER[0].team },
    { ...DEFAULT_GRID_ROSTER[2], team: 'Solaris GP' },
  ]
  const sharedSlots = buildGridSlots(circuit, sharedRoster)
  assert.equal(sharedSlots[0].teamCarIndex, 0)
  assert.equal(sharedSlots[1].teamCarIndex, 1)
  assert.equal(sharedSlots[2].teamCarIndex, 0)
  assert.equal(resolveTCamColor(sharedSlots[0].livery, { teamCarIndex: sharedSlots[0].teamCarIndex }), 0x0f172a)
  assert.equal(resolveTCamColor(sharedSlots[1].livery, { teamCarIndex: sharedSlots[1].teamCarIndex }), 0xfacc15)
  assert.equal(resolveTCamColor(sharedSlots[2].livery, { teamCarIndex: sharedSlots[2].teamCarIndex }), 0x0f172a)
})
