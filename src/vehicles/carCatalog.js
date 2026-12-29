// Pure-JS Free Car Garage & Modification Catalog (100% fictional, all cars unlocked).
// Zero Three.js, cannon-es, or DOM imports so Node unit tests run directly.
import { DEFAULT_TYRE_ID, validateTyreId } from '../race/tyreModel.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export const GARAGE_STORAGE_KEY = 'APEX_RACING_GARAGE_V1'

export const BODY_TYPES = Object.freeze({
  FORMULA: 'formula',
  GT_SPORT: 'gt_sport',
  PROTOTYPE: 'prototype',
  MUSCLE_COUPE: 'muscle_coupe',
  HYPER_EV: 'hyper_ev',
})

export const LIVERY_STYLES = Object.freeze([
  Object.freeze({ id: 'clean', label: 'CLEAN' }),
  Object.freeze({ id: 'stripes', label: 'STRIPES' }),
  Object.freeze({ id: 'dual_tone', label: 'DUAL-TONE' }),
  Object.freeze({ id: 'carbon', label: 'CARBON' }),
])
const LIVERY_IDS = new Set(LIVERY_STYLES.map((l) => l.id))

export const PRIMARY_SWATCHES = Object.freeze([
  Object.freeze({ name: 'Crimson', hex: '#d7263d' }),
  Object.freeze({ name: 'Cobalt', hex: '#0077b6' }),
  Object.freeze({ name: 'Solar', hex: '#f59e0b' }),
  Object.freeze({ name: 'Emerald', hex: '#16a34a' }),
  Object.freeze({ name: 'Arctic', hex: '#f3f5f8' }),
  Object.freeze({ name: 'Obsidian', hex: '#1e2530' }),
  Object.freeze({ name: 'Violet', hex: '#7c3aed' }),
  Object.freeze({ name: 'Cyan', hex: '#06b6d4' }),
])

export const ACCENT_SWATCHES = Object.freeze([
  Object.freeze({ name: 'Ice', hex: '#f2f2f2' }),
  Object.freeze({ name: 'Carbon', hex: '#14181f' }),
  Object.freeze({ name: 'Gold', hex: '#facc15' }),
  Object.freeze({ name: 'Crimson', hex: '#e1062c' }),
  Object.freeze({ name: 'Cyan', hex: '#06b6d4' }),
  Object.freeze({ name: 'Amber', hex: '#fa9129' }),
  Object.freeze({ name: 'Silver', hex: '#cbd5e1' }),
  Object.freeze({ name: 'Mint', hex: '#16c784' }),
])

export const RIM_SWATCHES = Object.freeze([
  Object.freeze({ name: 'Gunmetal', hex: '#334155' }),
  Object.freeze({ name: 'Silver', hex: '#cbd5e1' }),
  Object.freeze({ name: 'Carbon', hex: '#171c24' }),
  Object.freeze({ name: 'Gold', hex: '#d4af37' }),
  Object.freeze({ name: 'Bronze', hex: '#b07d4f' }),
  Object.freeze({ name: 'Crimson', hex: '#e1062c' }),
  Object.freeze({ name: 'Cyan', hex: '#06b6d4' }),
  Object.freeze({ name: 'White', hex: '#f1f5f9' }),
])

export const TUNING_LIMITS = Object.freeze({
  wingBiasMin: -1.0,
  wingBiasMax: 1.0,
  brakePowerMin: 0.85,
  brakePowerMax: 1.15,
  suspensionMin: 0.85,
  suspensionMax: 1.15,
  numberMin: 1,
  numberMax: 99,
})

// All 5 fictional vehicle classes unlocked free from day 1.
// Stat multipliers are game-tuning values chosen to keep cannon-es 120 Hz stable.
export const CAR_CATALOG = Object.freeze([
  Object.freeze({
    id: 'formula',
    name: 'APEX-01',
    classLabel: 'FORMULA',
    bodyType: BODY_TYPES.FORMULA,
    tagline: 'Open-wheel balanced benchmark',
    unlocked: true,
    free: true,
    stats: Object.freeze({ speed: 84, grip: 86, accel: 86, brake: 88 }),
    defaults: Object.freeze({
      primary: '#d7263d',
      accent: '#f2f2f2',
      rim: '#334155',
      livery: 'stripes',
      number: 1,
      tyre: DEFAULT_TYRE_ID,
      wingBias: 0,
      brakePower: 1.0,
      suspension: 1.0,
    }),
    physics: Object.freeze({
      massMult: 1.0,
      powerMult: 1.0,
      maxDriveMult: 1.0,
      downforceMult: 1.0,
      dragMult: 1.0,
      gripFrontMult: 1.0,
      gripRearMult: 1.0,
      brakeMult: 1.0,
      steerLatGMult: 1.0,
      ersRegenMult: 1.0,
    }),
  }),
  Object.freeze({
    id: 'gt_sport',
    name: 'VALKYR GT3',
    classLabel: 'GT SPORT',
    bodyType: BODY_TYPES.GT_SPORT,
    tagline: 'Closed-cabin supercar, strong top speed',
    unlocked: true,
    free: true,
    stats: Object.freeze({ speed: 90, grip: 88, accel: 79, brake: 83 }),
    defaults: Object.freeze({
      primary: '#0077b6',
      accent: '#facc15',
      rim: '#cbd5e1',
      livery: 'dual_tone',
      number: 12,
      tyre: DEFAULT_TYRE_ID,
      wingBias: 0,
      brakePower: 1.0,
      suspension: 1.0,
    }),
    physics: Object.freeze({
      massMult: 1.18,
      powerMult: 1.14,
      maxDriveMult: 1.02,
      downforceMult: 0.96,
      dragMult: 0.92,
      gripFrontMult: 1.05,
      gripRearMult: 1.07,
      brakeMult: 0.98,
      steerLatGMult: 0.98,
      ersRegenMult: 1.0,
    }),
  }),
  Object.freeze({
    id: 'prototype',
    name: 'SOLARIS LMP',
    classLabel: 'PROTOTYPE',
    bodyType: BODY_TYPES.PROTOTYPE,
    tagline: 'Enclosed canopy, razor downforce',
    unlocked: true,
    free: true,
    stats: Object.freeze({ speed: 82, grip: 95, accel: 85, brake: 93 }),
    defaults: Object.freeze({
      primary: '#f59e0b',
      accent: '#14181f',
      rim: '#cbd5e1',
      livery: 'carbon',
      number: 24,
      tyre: DEFAULT_TYRE_ID,
      wingBias: 0,
      brakePower: 1.0,
      suspension: 1.0,
    }),
    physics: Object.freeze({
      massMult: 1.06,
      powerMult: 1.05,
      maxDriveMult: 1.01,
      downforceMult: 1.24,
      dragMult: 1.04,
      gripFrontMult: 1.08,
      gripRearMult: 1.08,
      brakeMult: 1.06,
      steerLatGMult: 1.08,
      ersRegenMult: 1.1,
    }),
  }),
  Object.freeze({
    id: 'muscle_coupe',
    name: 'TITAN V8',
    classLabel: 'MUSCLE',
    bodyType: BODY_TYPES.MUSCLE_COUPE,
    tagline: 'Widebody coupe, punchy drift tail',
    unlocked: true,
    free: true,
    stats: Object.freeze({ speed: 86, grip: 74, accel: 94, brake: 78 }),
    defaults: Object.freeze({
      primary: '#16a34a',
      accent: '#f2f2f2',
      rim: '#d4af37',
      livery: 'stripes',
      number: 88,
      tyre: DEFAULT_TYRE_ID,
      wingBias: 0,
      brakePower: 1.0,
      suspension: 1.0,
    }),
    physics: Object.freeze({
      massMult: 1.22,
      powerMult: 1.16,
      maxDriveMult: 1.26,
      downforceMult: 0.84,
      dragMult: 0.96,
      gripFrontMult: 0.99,
      gripRearMult: 0.91,
      brakeMult: 0.94,
      steerLatGMult: 0.96,
      ersRegenMult: 0.95,
    }),
  }),
  Object.freeze({
    id: 'hyper_ev',
    name: 'APEX X-EV',
    classLabel: 'HYPER EV',
    bodyType: BODY_TYPES.HYPER_EV,
    tagline: 'Wedge EV, rapid OV recharge',
    unlocked: true,
    free: true,
    stats: Object.freeze({ speed: 95, grip: 84, accel: 92, brake: 89 }),
    defaults: Object.freeze({
      primary: '#f3f5f8',
      accent: '#06b6d4',
      rim: '#06b6d4',
      livery: 'clean',
      number: 99,
      tyre: DEFAULT_TYRE_ID,
      wingBias: 0,
      brakePower: 1.0,
      suspension: 1.0,
    }),
    physics: Object.freeze({
      massMult: 1.12,
      powerMult: 1.22,
      maxDriveMult: 1.18,
      downforceMult: 1.08,
      dragMult: 0.85,
      gripFrontMult: 1.02,
      gripRearMult: 1.03,
      brakeMult: 1.04,
      steerLatGMult: 1.02,
      ersRegenMult: 1.55,
    }),
  }),
])

const CAR_MAP = new Map(CAR_CATALOG.map((c) => [c.id, c]))
export const DEFAULT_CAR_ID = CAR_CATALOG[0].id

export function getCarSpec(carId) {
  return CAR_MAP.get(carId) ?? CAR_MAP.get(DEFAULT_CAR_ID)
}

export function validateCarId(carId) {
  return typeof carId === 'string' && CAR_MAP.has(carId) ? carId : DEFAULT_CAR_ID
}

export function validateHexColor(value, fallback = '#d7263d') {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase()
  }
  return fallback
}

export function validateLiveryStyle(style) {
  return typeof style === 'string' && LIVERY_IDS.has(style) ? style : 'stripes'
}

export function validateRacingNumber(num, fallback = 1) {
  const n = Number(num)
  if (!Number.isFinite(n)) return fallback
  return Math.round(clamp(n, TUNING_LIMITS.numberMin, TUNING_LIMITS.numberMax))
}

export function createDefaultGarageLoadout(carId = DEFAULT_CAR_ID) {
  const spec = getCarSpec(carId)
  return {
    carId: spec.id,
    primary: spec.defaults.primary,
    accent: spec.defaults.accent,
    rim: spec.defaults.rim,
    livery: spec.defaults.livery,
    number: spec.defaults.number,
    tyre: spec.defaults.tyre,
    wingBias: spec.defaults.wingBias,
    brakePower: spec.defaults.brakePower,
    suspension: spec.defaults.suspension,
  }
}

export function validateGarageLoadout(raw, fallbackCarId = DEFAULT_CAR_ID) {
  const obj = raw && typeof raw === 'object' ? raw : {}
  const spec = getCarSpec(obj.carId ?? fallbackCarId)
  const d = spec.defaults
  const wingRaw = Number(obj.wingBias)
  const brakeRaw = Number(obj.brakePower)
  const suspRaw = Number(obj.suspension)

  return {
    carId: spec.id,
    primary: validateHexColor(obj.primary, d.primary),
    accent: validateHexColor(obj.accent, d.accent),
    rim: validateHexColor(obj.rim, d.rim),
    livery: validateLiveryStyle(obj.livery ?? d.livery),
    number: validateRacingNumber(obj.number, d.number),
    tyre: validateTyreId(obj.tyre ?? d.tyre),
    wingBias: Number.isFinite(wingRaw) ? Math.round(clamp(wingRaw, TUNING_LIMITS.wingBiasMin, TUNING_LIMITS.wingBiasMax) * 100) / 100 : d.wingBias,
    brakePower: Number.isFinite(brakeRaw) ? Math.round(clamp(brakeRaw, TUNING_LIMITS.brakePowerMin, TUNING_LIMITS.brakePowerMax) * 100) / 100 : d.brakePower,
    suspension: Number.isFinite(suspRaw) ? Math.round(clamp(suspRaw, TUNING_LIMITS.suspensionMin, TUNING_LIMITS.suspensionMax) * 100) / 100 : d.suspension,
  }
}

function getDefaultStorage() {
  return typeof localStorage !== 'undefined' ? localStorage : null
}

export function loadGarageLoadout(storage = getDefaultStorage()) {
  try {
    const raw = storage?.getItem(GARAGE_STORAGE_KEY)
    if (!raw) return createDefaultGarageLoadout()
    return validateGarageLoadout(JSON.parse(raw))
  } catch {
    return createDefaultGarageLoadout()
  }
}

export function saveGarageLoadout(loadout, storage = getDefaultStorage()) {
  const clean = validateGarageLoadout(loadout)
  try {
    storage?.setItem(GARAGE_STORAGE_KEY, JSON.stringify(clean))
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  return clean
}

export function resetGarageLoadout(storage = getDefaultStorage(), carId = DEFAULT_CAR_ID) {
  const clean = createDefaultGarageLoadout(carId)
  return saveGarageLoadout(clean, storage)
}

export function resolveErsRegenMultiplier(loadout) {
  const spec = getCarSpec(loadout?.carId)
  return spec.physics.ersRegenMult
}

// Derive a fresh cannon-es car config without ever mutating src/vehicles/config.js.
export function applyGarageConfig(baseCfg, loadout) {
  const clean = validateGarageLoadout(loadout)
  const p = getCarSpec(clean.carId).physics
  const massMult = p.massMult
  const suspScale = massMult * clean.suspension
  const dampScale = Math.sqrt(suspScale)
  const wingDownforce = 1 + clean.wingBias * 0.18
  const wingDrag = 1 + clean.wingBias * 0.14

  return {
    ...baseCfg,
    mass: baseCfg.mass * massMult,
    stiffness: baseCfg.stiffness * suspScale,
    compression: baseCfg.compression * dampScale,
    relaxation: baseCfg.relaxation * dampScale,
    power: baseCfg.power * p.powerMult,
    maxDrive: baseCfg.maxDrive * p.maxDriveMult,
    maxBrake: baseCfg.maxBrake * p.brakeMult * clean.brakePower,
    brakeMu: baseCfg.brakeMu * clean.brakePower,
    downforce: baseCfg.downforce * p.downforceMult * wingDownforce,
    drag: baseCfg.drag * p.dragMult * wingDrag,
    gripFront: baseCfg.gripFront * p.gripFrontMult,
    gripRear: baseCfg.gripRear * p.gripRearMult,
    steerLatG: baseCfg.steerLatG * p.steerLatGMult,
  }
}

export function computeCarDisplayStats(loadout) {
  const clean = validateGarageLoadout(loadout)
  const base = getCarSpec(clean.carId).stats
  const speed = Math.round(clamp(base.speed - clean.wingBias * 7, 45, 99))
  const grip = Math.round(clamp(base.grip + clean.wingBias * 6 + (clean.suspension - 1) * 18, 45, 99))
  const accel = Math.round(clamp(base.accel - clean.wingBias * 2, 45, 99))
  const brake = Math.round(clamp(base.brake + (clean.brakePower - 1) * 65, 45, 99))
  return { speed, grip, accel, brake }
}
