// Pure-JS game mode definitions and localStorage record persistence.
// Zero Three.js, cannon-es, or DOM imports so Node unit tests run directly.

export const MODE_IDS = Object.freeze({
  TIME_TRIAL: 'time_trial',
  GRAND_PRIX: 'grand_prix',
  CAREER: 'career',
})

export const LAP_OPTIONS = Object.freeze([1, 3, 5])
export const AI_COUNT_OPTIONS = Object.freeze([1, 3, 5, 9, 11])
export const DIFFICULTY_IDS = Object.freeze({
  EASY: 'easy',
  MEDIUM: 'medium',
  HARD: 'hard',
  PROFESSIONAL: 'professional',
  WORLD_CHAMPIONSHIP: 'world_championship',
})
export const DEFAULT_MODE_ID = MODE_IDS.TIME_TRIAL
export const DEFAULT_LAP_COUNT = 3
export const DEFAULT_AI_COUNT = 3
export const DEFAULT_DIFFICULTY_ID = DIFFICULTY_IDS.MEDIUM
export const RECORDS_STORAGE_KEY = 'APEX_RACING_RECORDS_V1'
export const DIFFICULTY_STORAGE_KEY = 'APEX_RACING_DIFFICULTY_V1'

export const DIFFICULTY_OPTIONS = Object.freeze([
  Object.freeze({
    id: DIFFICULTY_IDS.EASY,
    label: 'EASY',
    shortLabel: 'EASY',
  }),
  Object.freeze({
    id: DIFFICULTY_IDS.MEDIUM,
    label: 'MEDIUM',
    shortLabel: 'MED',
  }),
  Object.freeze({
    id: DIFFICULTY_IDS.HARD,
    label: 'HARD',
    shortLabel: 'HARD',
  }),
  Object.freeze({
    id: DIFFICULTY_IDS.PROFESSIONAL,
    label: 'PROFESSIONAL',
    shortLabel: 'PRO',
  }),
  Object.freeze({
    id: DIFFICULTY_IDS.WORLD_CHAMPIONSHIP,
    label: 'WORLD CHAMPIONSHIP',
    shortLabel: 'WC',
  }),
])

const DIFFICULTY_MAP = new Map(DIFFICULTY_OPTIONS.map((d) => [d.id, d]))

export const GAME_MODES = Object.freeze([
  Object.freeze({
    id: MODE_IDS.TIME_TRIAL,
    label: 'TIME TRIAL',
    shortLabel: 'TT',
    description: 'Solo hot-lap run against the clock',
    aiCount: 0,
    enabled: true,
    status: 'AVAILABLE',
    defaultLaps: DEFAULT_LAP_COUNT,
  }),
  Object.freeze({
    id: MODE_IDS.GRAND_PRIX,
    label: 'GRAND PRIX',
    shortLabel: 'GP',
    description: 'Race against 1–11 AI opponents from the grid',
    aiCount: 3,
    enabled: true,
    status: 'AVAILABLE',
    defaultLaps: DEFAULT_LAP_COUNT,
  }),
  Object.freeze({
    id: MODE_IDS.CAREER,
    label: 'CAREER',
    shortLabel: 'CR',
    description: 'Multi-round championship progression',
    aiCount: 0,
    enabled: false,
    status: 'ROADMAP',
    defaultLaps: DEFAULT_LAP_COUNT,
  }),
])

const MODE_MAP = new Map(GAME_MODES.map((m) => [m.id, m]))
const PLAYABLE_IDS = new Set(GAME_MODES.filter((m) => m.enabled).map((m) => m.id))

export function getModeDefinition(modeId) {
  return MODE_MAP.get(modeId) ?? null
}

export function isModePlayable(modeId) {
  return PLAYABLE_IDS.has(modeId)
}

export function getGameMode(modeId) {
  const mode = MODE_MAP.get(modeId)
  if (mode && mode.enabled) return mode
  return MODE_MAP.get(DEFAULT_MODE_ID)
}

export function validateLapCount(laps) {
  const n = Number(laps)
  return Number.isInteger(n) && LAP_OPTIONS.includes(n) ? n : DEFAULT_LAP_COUNT
}

export function validateAiCount(aiCount) {
  const n = Number(aiCount)
  return Number.isInteger(n) && AI_COUNT_OPTIONS.includes(n) ? n : DEFAULT_AI_COUNT
}

export function getDifficultyDefinition(difficultyId) {
  return DIFFICULTY_MAP.get(difficultyId) ?? null
}

export function validateDifficultyId(difficultyId) {
  return typeof difficultyId === 'string' && DIFFICULTY_MAP.has(difficultyId)
    ? difficultyId
    : DEFAULT_DIFFICULTY_ID
}

export function loadDifficulty(storage = getDefaultStorage()) {
  try {
    const raw = storage?.getItem(DIFFICULTY_STORAGE_KEY)
    return validateDifficultyId(raw)
  } catch {
    return DEFAULT_DIFFICULTY_ID
  }
}

export function saveDifficulty(difficultyId, storage = getDefaultStorage()) {
  const clean = validateDifficultyId(difficultyId)
  try {
    storage?.setItem(DIFFICULTY_STORAGE_KEY, clean)
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  return clean
}

export function createEmptyRecords() {
  return {
    [MODE_IDS.TIME_TRIAL]: {
      bestLap: null,
      bestTotalByLaps: {},
    },
    [MODE_IDS.GRAND_PRIX]: {
      bestLap: null,
      bestTotalByLaps: {},
      bestPosition: null,
    },
  }
}

function cleanTime(v) {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

function cleanPosition(v) {
  const n = Number(v)
  return Number.isInteger(n) && n >= 1 && n <= 20 ? n : null
}

function cleanBestTotals(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object') return out
  for (const laps of LAP_OPTIONS) {
    const key = String(laps)
    const t = cleanTime(raw[key])
    if (t !== null) out[key] = t
  }
  return out
}

export function normalizeRecords(raw) {
  const base = createEmptyRecords()
  if (!raw || typeof raw !== 'object') return base

  const tt = raw[MODE_IDS.TIME_TRIAL]
  if (tt && typeof tt === 'object') {
    base[MODE_IDS.TIME_TRIAL].bestLap = cleanTime(tt.bestLap)
    base[MODE_IDS.TIME_TRIAL].bestTotalByLaps = cleanBestTotals(tt.bestTotalByLaps)
  }

  const gp = raw[MODE_IDS.GRAND_PRIX]
  if (gp && typeof gp === 'object') {
    base[MODE_IDS.GRAND_PRIX].bestLap = cleanTime(gp.bestLap)
    base[MODE_IDS.GRAND_PRIX].bestTotalByLaps = cleanBestTotals(gp.bestTotalByLaps)
    base[MODE_IDS.GRAND_PRIX].bestPosition = cleanPosition(gp.bestPosition)
  }

  return base
}

function getDefaultStorage() {
  return typeof localStorage !== 'undefined' ? localStorage : null
}

export function loadRecords(storage = getDefaultStorage()) {
  try {
    const raw = storage?.getItem(RECORDS_STORAGE_KEY)
    return normalizeRecords(raw ? JSON.parse(raw) : null)
  } catch {
    return createEmptyRecords()
  }
}

export function saveRecords(records, storage = getDefaultStorage()) {
  const clean = normalizeRecords(records)
  try {
    storage?.setItem(RECORDS_STORAGE_KEY, JSON.stringify(clean))
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  return clean
}

export function recordLapTime(modeId, lapTime, valid, storage = getDefaultStorage()) {
  const records = loadRecords(storage)
  if (!isModePlayable(modeId) || valid !== true) {
    return { updated: false, bestLap: records[getGameMode(modeId).id].bestLap, records }
  }
  const time = cleanTime(lapTime)
  if (time === null) {
    return { updated: false, bestLap: records[modeId].bestLap, records }
  }
  const entry = records[modeId]
  if (entry.bestLap === null || time < entry.bestLap) {
    entry.bestLap = time
    saveRecords(records, storage)
    return { updated: true, bestLap: entry.bestLap, records }
  }
  return { updated: false, bestLap: entry.bestLap, records }
}

export function recordSessionResult(modeId, result = {}, storage = getDefaultStorage()) {
  const records = loadRecords(storage)
  if (!isModePlayable(modeId)) {
    return { updated: false, records }
  }
  const entry = records[modeId]
  let updated = false

  const bestLap = cleanTime(result.bestLapTime)
  if (bestLap !== null && (entry.bestLap === null || bestLap < entry.bestLap)) {
    entry.bestLap = bestLap
    updated = true
  }

  const lapCount = validateLapCount(result.lapCount)
  const validLaps = Number(result.validLaps)
  const totalTime = cleanTime(result.totalTime)
  if (totalTime !== null && Number.isFinite(validLaps) && validLaps >= lapCount) {
    const key = String(lapCount)
    const prev = entry.bestTotalByLaps[key]
    if (prev == null || totalTime < prev) {
      entry.bestTotalByLaps[key] = totalTime
      updated = true
    }
  }

  if (modeId === MODE_IDS.GRAND_PRIX) {
    const pos = cleanPosition(result.position)
    if (pos !== null && (entry.bestPosition === null || pos < entry.bestPosition)) {
      entry.bestPosition = pos
      updated = true
    }
  }

  if (updated) saveRecords(records, storage)
  return { updated, records }
}
