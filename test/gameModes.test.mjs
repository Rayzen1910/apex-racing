import test from 'node:test'
import assert from 'node:assert/strict'
import { createCircuitData } from '../src/tracks/circuitData.js'
import { createRaceSession, RACE_PHASES } from '../src/race/raceSession.js'
import {
  MODE_IDS,
  LAP_OPTIONS,
  AI_COUNT_OPTIONS,
  DEFAULT_MODE_ID,
  DEFAULT_LAP_COUNT,
  DEFAULT_AI_COUNT,
  DIFFICULTY_IDS,
  DIFFICULTY_OPTIONS,
  DEFAULT_DIFFICULTY_ID,
  DIFFICULTY_STORAGE_KEY,
  GAME_MODES,
  RECORDS_STORAGE_KEY,
  getModeDefinition,
  getGameMode,
  isModePlayable,
  getDifficultyDefinition,
  validateLapCount,
  validateAiCount,
  validateDifficultyId,
  loadDifficulty,
  saveDifficulty,
  createEmptyRecords,
  loadRecords,
  saveRecords,
  recordLapTime,
  recordSessionResult,
} from '../src/race/gameModes.js'
import { AI_DIFFICULTY_PRESETS, getAiDifficultyPreset } from '../src/ai/aiDriver.js'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: (k) => { map.delete(k) },
    clear: () => { map.clear() },
  }
}

test('game mode definitions expose time_trial, grand_prix, and disabled career roadmap', () => {
  assert.equal(GAME_MODES.length, 3)
  assert.deepEqual([...LAP_OPTIONS], [1, 3, 5])
  assert.equal(DEFAULT_MODE_ID, MODE_IDS.TIME_TRIAL)
  assert.equal(DEFAULT_LAP_COUNT, 3)

  const tt = getGameMode(MODE_IDS.TIME_TRIAL)
  assert.equal(tt.id, 'time_trial')
  assert.equal(tt.aiCount, 0)
  assert.equal(tt.enabled, true)
  assert.equal(isModePlayable(MODE_IDS.TIME_TRIAL), true)

  const gp = getGameMode(MODE_IDS.GRAND_PRIX)
  assert.equal(gp.id, 'grand_prix')
  assert.equal(gp.aiCount, 3)
  assert.equal(gp.enabled, true)
  assert.equal(isModePlayable(MODE_IDS.GRAND_PRIX), true)

  const career = getModeDefinition(MODE_IDS.CAREER)
  assert.equal(career.enabled, false)
  assert.equal(career.status, 'ROADMAP')
  assert.equal(isModePlayable(MODE_IDS.CAREER), false)
  // Asking for a disabled or unknown mode falls back to default playable mode.
  assert.equal(getGameMode(MODE_IDS.CAREER).id, MODE_IDS.TIME_TRIAL)
  assert.equal(getGameMode('unknown_mode').id, MODE_IDS.TIME_TRIAL)
})

test('validateLapCount accepts 1, 3, 5 and falls back to default 3', () => {
  assert.equal(validateLapCount(1), 1)
  assert.equal(validateLapCount(3), 3)
  assert.equal(validateLapCount(5), 5)
  assert.equal(validateLapCount('5'), 5)
  assert.equal(validateLapCount(2), DEFAULT_LAP_COUNT)
  assert.equal(validateLapCount(0), DEFAULT_LAP_COUNT)
  assert.equal(validateLapCount(-3), DEFAULT_LAP_COUNT)
  assert.equal(validateLapCount(10), DEFAULT_LAP_COUNT)
  assert.equal(validateLapCount(NaN), DEFAULT_LAP_COUNT)
  assert.equal(validateLapCount('abc'), DEFAULT_LAP_COUNT)
})

test('validateAiCount accepts 1, 3, 5, 9, 11 and falls back to default 3', () => {
  assert.deepEqual([...AI_COUNT_OPTIONS], [1, 3, 5, 9, 11])
  assert.equal(DEFAULT_AI_COUNT, 3)
  assert.equal(validateAiCount(1), 1)
  assert.equal(validateAiCount(3), 3)
  assert.equal(validateAiCount(5), 5)
  assert.equal(validateAiCount(9), 9)
  assert.equal(validateAiCount(11), 11)
  assert.equal(validateAiCount('9'), 9)
  assert.equal(validateAiCount(0), DEFAULT_AI_COUNT)
  assert.equal(validateAiCount(-1), DEFAULT_AI_COUNT)
  assert.equal(validateAiCount(2), DEFAULT_AI_COUNT)
  assert.equal(validateAiCount(4), DEFAULT_AI_COUNT)
  assert.equal(validateAiCount(12), DEFAULT_AI_COUNT)
  assert.equal(validateAiCount(2.5), DEFAULT_AI_COUNT)
  assert.equal(validateAiCount(NaN), DEFAULT_AI_COUNT)
  assert.equal(validateAiCount('abc'), DEFAULT_AI_COUNT)
  assert.equal(validateAiCount(null), DEFAULT_AI_COUNT)
  assert.equal(validateAiCount(undefined), DEFAULT_AI_COUNT)
})

test('best-lap persistence stores only valid, finite, strictly faster times', () => {
  const storage = createMemoryStorage()
  assert.deepEqual(loadRecords(storage), createEmptyRecords())

  // Invalid lap must not persist
  const rInvalid = recordLapTime(MODE_IDS.TIME_TRIAL, 25.4, false, storage)
  assert.equal(rInvalid.updated, false)
  assert.equal(loadRecords(storage).time_trial.bestLap, null)

  // Non-positive / NaN lap must not persist
  assert.equal(recordLapTime(MODE_IDS.TIME_TRIAL, 0, true, storage).updated, false)
  assert.equal(recordLapTime(MODE_IDS.TIME_TRIAL, -12, true, storage).updated, false)
  assert.equal(recordLapTime(MODE_IDS.TIME_TRIAL, NaN, true, storage).updated, false)

  // Disabled career mode must not persist
  assert.equal(recordLapTime(MODE_IDS.CAREER, 20.0, true, storage).updated, false)

  // First valid lap persists
  const r1 = recordLapTime(MODE_IDS.TIME_TRIAL, 42.5, true, storage)
  assert.equal(r1.updated, true)
  assert.equal(r1.bestLap, 42.5)

  // Slower valid lap does not overwrite
  const r2 = recordLapTime(MODE_IDS.TIME_TRIAL, 45.0, true, storage)
  assert.equal(r2.updated, false)
  assert.equal(r2.bestLap, 42.5)

  // Faster valid lap overwrites
  const r3 = recordLapTime(MODE_IDS.TIME_TRIAL, 39.123, true, storage)
  assert.equal(r3.updated, true)
  assert.equal(r3.bestLap, 39.123)
  // Independent from Grand Prix
  assert.equal(loadRecords(storage).grand_prix.bestLap, null)

  // Session result persists best total only when all laps are valid
  const sInvalid = recordSessionResult(MODE_IDS.GRAND_PRIX, {
    lapCount: 3,
    totalTime: 120.5,
    bestLapTime: 38.0,
    validLaps: 2,
    position: 2,
  }, storage)
  assert.equal(sInvalid.updated, true)
  assert.equal(sInvalid.records.grand_prix.bestLap, 38.0)
  assert.equal(sInvalid.records.grand_prix.bestPosition, 2)
  assert.equal(sInvalid.records.grand_prix.bestTotalByLaps['3'], undefined)

  const sValid = recordSessionResult(MODE_IDS.GRAND_PRIX, {
    lapCount: 3,
    totalTime: 118.2,
    bestLapTime: 40.0,
    validLaps: 3,
    position: 1,
  }, storage)
  assert.equal(sValid.updated, true)
  assert.equal(sValid.records.grand_prix.bestLap, 38.0)
  assert.equal(sValid.records.grand_prix.bestPosition, 1)
  assert.equal(sValid.records.grand_prix.bestTotalByLaps['3'], 118.2)

  // Corrupted JSON falls back cleanly
  storage.setItem(RECORDS_STORAGE_KEY, '{broken json')
  assert.deepEqual(loadRecords(storage), createEmptyRecords())
  // saveRecords normalizes invalid fields
  const clean = saveRecords({ time_trial: { bestLap: -5, bestTotalByLaps: { '2': 10, '5': 200 } } }, storage)
  assert.equal(clean.time_trial.bestLap, null)
  assert.deepEqual(clean.time_trial.bestTotalByLaps, { '5': 200 })
})

test('mode switching via raceSession.configure and restart resets state cleanly', () => {
  const circuit = createCircuitData()
  const session = createRaceSession(circuit.checkpoints, {
    totalLaps: 3,
    countdownSeconds: 3,
    modeLabel: 'TIME TRIAL',
    positionLabel: 'P1/1',
  })

  // Advance partway into Time Trial
  session.step(circuit.start.x, circuit.start.z, 3.2)
  assert.equal(session.state.phase, RACE_PHASES.RUNNING)
  session.step(circuit.start.x, circuit.start.z, 2.5)
  assert.ok(session.state.totalTime > 2)

  // Switch to Grand Prix with 5 laps
  const gp = getGameMode(MODE_IDS.GRAND_PRIX)
  session.configure({
    totalLaps: validateLapCount(5),
    modeLabel: gp.label,
    positionLabel: `P1/${1 + gp.aiCount}`,
  })
  session.restart(circuit.start.x, circuit.start.z)

  assert.equal(session.state.phase, RACE_PHASES.COUNTDOWN)
  assert.equal(session.state.modeLabel, 'GRAND PRIX')
  assert.equal(session.state.positionLabel, 'P1/4')
  assert.equal(session.state.totalLaps, 5)
  assert.equal(session.state.totalTime, 0)
  assert.equal(session.state.currentLap, 1)
  assert.equal(session.state.bestLapTime, null)
  assert.equal(session.state.completedLaps.length, 0)
  assert.equal(session.state.isDrivingAllowed, false)
})

test('difficulty definitions expose 5 ordered tiers, fallback validation, and isolated persistence', () => {
  const orderedIds = [
    DIFFICULTY_IDS.EASY,
    DIFFICULTY_IDS.MEDIUM,
    DIFFICULTY_IDS.HARD,
    DIFFICULTY_IDS.PROFESSIONAL,
    DIFFICULTY_IDS.WORLD_CHAMPIONSHIP,
  ]
  assert.deepEqual(orderedIds, ['easy', 'medium', 'hard', 'professional', 'world_championship'])
  assert.deepEqual(DIFFICULTY_OPTIONS.map((d) => d.id), orderedIds)
  assert.deepEqual(
    DIFFICULTY_OPTIONS.map((d) => d.label),
    ['EASY', 'MEDIUM', 'HARD', 'PROFESSIONAL', 'WORLD CHAMPIONSHIP']
  )
  assert.equal(DEFAULT_DIFFICULTY_ID, DIFFICULTY_IDS.MEDIUM)

  for (const id of orderedIds) {
    assert.equal(validateDifficultyId(id), id)
    assert.equal(getDifficultyDefinition(id)?.id, id)
    assert.ok(AI_DIFFICULTY_PRESETS[id], `missing AI preset for ${id}`)
  }
  assert.equal(getDifficultyDefinition('invalid'), null)
  assert.equal(validateDifficultyId('invalid'), DEFAULT_DIFFICULTY_ID)
  assert.equal(validateDifficultyId(''), DEFAULT_DIFFICULTY_ID)
  assert.equal(validateDifficultyId(null), DEFAULT_DIFFICULTY_ID)
  assert.equal(validateDifficultyId(undefined), DEFAULT_DIFFICULTY_ID)
  assert.equal(validateDifficultyId(123), DEFAULT_DIFFICULTY_ID)

  // Monotonic scaling across easy < medium < hard < professional < world_championship.
  for (let i = 1; i < orderedIds.length; i++) {
    const prev = getAiDifficultyPreset(orderedIds[i - 1])
    const curr = getAiDifficultyPreset(orderedIds[i])
    assert.ok(curr.maxSpeed > prev.maxSpeed, `${orderedIds[i]} maxSpeed should exceed ${orderedIds[i - 1]}`)
    assert.ok(curr.minCornerSpeed > prev.minCornerSpeed, `${orderedIds[i]} minCornerSpeed should exceed ${orderedIds[i - 1]}`)
    assert.ok(curr.maxLatAccel > prev.maxLatAccel, `${orderedIds[i]} maxLatAccel should exceed ${orderedIds[i - 1]}`)
    assert.ok(curr.maxBrakeDecel > prev.maxBrakeDecel, `${orderedIds[i]} maxBrakeDecel should exceed ${orderedIds[i - 1]}`)
    assert.ok(curr.paceScale > prev.paceScale, `${orderedIds[i]} paceScale should exceed ${orderedIds[i - 1]}`)
    assert.ok(curr.steerGain > prev.steerGain, `${orderedIds[i]} steerGain should exceed ${orderedIds[i - 1]}`)
    assert.ok(curr.blockThrottleCap > prev.blockThrottleCap, `${orderedIds[i]} blockThrottleCap should exceed ${orderedIds[i - 1]}`)
    assert.ok(curr.cornerThrottleLift > prev.cornerThrottleLift, `${orderedIds[i]} cornerThrottleLift should exceed ${orderedIds[i - 1]}`)
    assert.ok(curr.blockRange < prev.blockRange, `${orderedIds[i]} blockRange should tighten vs ${orderedIds[i - 1]}`)
  }

  // Persistence does not touch records storage key.
  const storage = createMemoryStorage()
  recordLapTime(MODE_IDS.TIME_TRIAL, 41.2, true, storage)
  assert.equal(loadDifficulty(storage), DEFAULT_DIFFICULTY_ID)
  assert.equal(saveDifficulty(DIFFICULTY_IDS.HARD, storage), DIFFICULTY_IDS.HARD)
  assert.equal(storage.getItem(DIFFICULTY_STORAGE_KEY), DIFFICULTY_IDS.HARD)
  assert.equal(loadDifficulty(storage), DIFFICULTY_IDS.HARD)
  storage.setItem(DIFFICULTY_STORAGE_KEY, 'corrupt_tier')
  assert.equal(loadDifficulty(storage), DEFAULT_DIFFICULTY_ID)
  assert.equal(loadRecords(storage).time_trial.bestLap, 41.2)
})
