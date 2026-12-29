// Pure-JS tyre compound, warm-up, wear, flat-spot, and off-line marbles model.
// Game-tuning values for 1-5 lap browser races (not real motorsport telemetry).
// Zero Three.js, cannon-es, or DOM imports; zero per-frame allocations in step().

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export const TYRE_IDS = Object.freeze({
  SOFT: 'soft',
  MEDIUM: 'medium',
  HARD: 'hard',
})

export const DEFAULT_TYRE_ID = TYRE_IDS.MEDIUM
export const TYRE_STORAGE_KEY = 'APEX_RACING_TYRE_V1'

export const TYRE_COMPOUNDS = Object.freeze({
  [TYRE_IDS.SOFT]: Object.freeze({
    id: TYRE_IDS.SOFT,
    label: 'SOFT',
    shortLabel: 'S',
    color: '#E1062C',
    sidewallHex: '#e1062c',
    baseGrip: 1.06,         // highest initial/peak grip multiplier
    coldGripPenalty: 0.04,  // starts at 1.02 cold
    warmupRate: 0.16,       // fastest warm-up (~6s optimal)
    wearPerLap: 0.15,       // fastest wear (~16-17%/lap with corner stress)
    gripDropAtZero: 0.22,
    cliffPct: 0.38,
    cliffPenalty: 0.08,
    summary: 'MAX GRIP · FAST WEAR',
  }),
  [TYRE_IDS.MEDIUM]: Object.freeze({
    id: TYRE_IDS.MEDIUM,
    label: 'MEDIUM',
    shortLabel: 'M',
    color: '#FACC15',
    sidewallHex: '#facc15',
    baseGrip: 1.00,         // balanced grip multiplier
    coldGripPenalty: 0.05,  // starts at 0.95 cold
    warmupRate: 0.11,       // medium warm-up (~9s optimal)
    wearPerLap: 0.085,      // medium wear (~9.5%/lap with corner stress)
    gripDropAtZero: 0.19,
    cliffPct: 0.25,
    cliffPenalty: 0.05,
    summary: 'BALANCED GRIP & WEAR',
  }),
  [TYRE_IDS.HARD]: Object.freeze({
    id: TYRE_IDS.HARD,
    label: 'HARD',
    shortLabel: 'H',
    color: '#F1F5F9',
    sidewallHex: '#f1f5f9',
    baseGrip: 0.95,         // lowest initial grip multiplier
    coldGripPenalty: 0.03,  // starts at 0.92 cold
    warmupRate: 0.07,       // slowest warm-up (~14s optimal)
    wearPerLap: 0.045,      // slowest wear (~5%/lap with corner stress)
    gripDropAtZero: 0.10,
    cliffPct: 0.20,
    cliffPenalty: 0.03,
    summary: 'LOW GRIP · ENDURANCE',
  }),
})

export const TYRE_OPTIONS = Object.freeze([
  TYRE_COMPOUNDS[TYRE_IDS.SOFT],
  TYRE_COMPOUNDS[TYRE_IDS.MEDIUM],
  TYRE_COMPOUNDS[TYRE_IDS.HARD],
])

export const TYRE_EFFECT_CONFIG = Object.freeze({
  lockupBrakeMin: 0.82,     // normalized brake threshold for lockup build
  lockupSpeedMinMs: 22.0,   // m/s (~79 km/h) minimum speed to flat-spot
  lockupDelaySec: 0.35,     // s sustained heavy braking before flat-spot starts
  flatSpotRate: 0.14,       // flat-spot severity gain per s during lockup
  flatSpotWearRate: 0.03,   // extra wear per s during lockup
  flatSpotGripPenalty: 0.045,
  flatSpotVibAmp: 0.18,     // max subtle camera vibration intensity [0..1]
  offLineRatio: 0.72,       // fraction of track halfWidth before marbles begin
  marbleGainRate: 0.55,     // marble buildup per s off-line / off-track
  marbleCleanRate: 0.28,    // clean-up rate per s back on racing line
  marbleGripPenalty: 0.085, // max brief grip loss from marbles
  minGripMult: 0.74,        // hard floor so car always stays drivable
  maxGripMult: 1.08,
  defaultCircuitLength: 1600,
})

function getDefaultStorage() {
  return typeof localStorage !== 'undefined' ? localStorage : null
}

export function validateTyreId(compoundId) {
  return typeof compoundId === 'string' && Object.prototype.hasOwnProperty.call(TYRE_COMPOUNDS, compoundId)
    ? compoundId
    : DEFAULT_TYRE_ID
}

export function getTyreSpec(compoundId) {
  return TYRE_COMPOUNDS[validateTyreId(compoundId)]
}

export function loadTyreCompound(storage = getDefaultStorage()) {
  try {
    const raw = storage?.getItem(TYRE_STORAGE_KEY)
    return validateTyreId(raw)
  } catch {
    return DEFAULT_TYRE_ID
  }
}

export function saveTyreCompound(compoundId, storage = getDefaultStorage()) {
  const clean = validateTyreId(compoundId)
  try {
    storage?.setItem(TYRE_STORAGE_KEY, clean)
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  return clean
}

export function computeTyreGripMultiplier(spec, wear, temp, flatSpot = 0, marbles = 0, cfg = TYRE_EFFECT_CONFIG) {
  const w = clamp(Number(wear) || 0, 0, 1)
  const t = clamp(Number(temp) || 0, 0, 1)
  const used = 1 - w
  let grip = spec.baseGrip - (1 - t) * spec.coldGripPenalty - used * spec.gripDropAtZero
  if (w < spec.cliffPct && spec.cliffPct > 0) {
    const cliffFrac = (spec.cliffPct - w) / spec.cliffPct
    grip -= Math.pow(cliffFrac, 1.4) * spec.cliffPenalty
  }
  grip -= clamp(Number(flatSpot) || 0, 0, 1) * cfg.flatSpotGripPenalty
  grip -= clamp(Number(marbles) || 0, 0, 1) * cfg.marbleGripPenalty
  return clamp(grip, cfg.minGripMult, cfg.maxGripMult)
}

export function createTyreState(compoundId = DEFAULT_TYRE_ID) {
  const id = validateTyreId(compoundId)
  const spec = TYRE_COMPOUNDS[id]
  return {
    compound: id,
    wear: 1.0,
    wearPct: 100,
    temp: 0.0,
    flatSpot: 0.0,
    marbles: 0.0,
    lockupTimer: 0.0,
    gripMult: computeTyreGripMultiplier(spec, 1.0, 0.0, 0.0, 0.0),
    vibration: 0.0,
    status: 'OK',
  }
}

export function resetTyreState(state, compoundId = state?.compound ?? DEFAULT_TYRE_ID) {
  const id = validateTyreId(compoundId)
  const spec = TYRE_COMPOUNDS[id]
  state.compound = id
  state.wear = 1.0
  state.wearPct = 100
  state.temp = 0.0
  state.flatSpot = 0.0
  state.marbles = 0.0
  state.lockupTimer = 0.0
  state.gripMult = computeTyreGripMultiplier(spec, 1.0, 0.0, 0.0, 0.0)
  state.vibration = 0.0
  state.status = 'OK'
  return state
}

// Compute nearest centerline offset in meters with zero allocations.
export function computeTrackOffset(circuit, x, z) {
  if (!circuit?.points || circuit.points.length === 0) return 0
  const pts = circuit.points
  const n = pts.length
  let bestSq = Infinity
  for (let i = 0; i < n; i++) {
    const dx = x - pts[i].x
    const dz = z - pts[i].z
    const dSq = dx * dx + dz * dz
    if (dSq < bestSq) bestSq = dSq
  }
  return Math.sqrt(bestSq)
}

/**
 * Step tyre warm-up, wear, brake flat-spot, and off-line marbles in place (zero alloc).
 */
export function stepTyreState(state, input = {}, dt = 0, cfg = TYRE_EFFECT_CONFIG) {
  const spec = getTyreSpec(state.compound)
  const step = Number(dt) > 0 ? Number(dt) : 0
  if (step <= 0 || input.racing === false) {
    state.gripMult = computeTyreGripMultiplier(spec, state.wear, state.temp, state.flatSpot, state.marbles, cfg)
    state.vibration = 0
    return state
  }

  const speed = Math.max(0, Number(input.speed) || 0)
  const brake = clamp(Number(input.brake) || 0, 0, 1)
  const steer = Math.abs(Number(input.steer) || 0)
  const offTrack = Boolean(input.offTrack)
  const offLine = Boolean(input.offLine) || offTrack
  const circuitLen = Math.max(100, Number(input.circuitLength) || cfg.defaultCircuitLength)
  const dist = Number.isFinite(input.distanceDelta) ? Math.max(0, input.distanceDelta) : speed * step

  // Warm-up ramps smoothly while rolling; cools slowly when stationary.
  if (speed > 2) {
    const loadScale = clamp(0.45 + speed / 55 + steer * 0.35 + brake * 0.25, 0.35, 1.65)
    state.temp = clamp(state.temp + spec.warmupRate * loadScale * step, 0, 1)
  } else {
    state.temp = clamp(state.temp - 0.02 * step, 0, 1)
  }

  // Distance-normalized wear so 1 lap roughly matches compound wearPerLap.
  const stress = 1 + Math.min(0.45, steer * 0.35 + brake * 0.25)
  let wearDelta = (dist / circuitLen) * spec.wearPerLap * stress

  // Prolonged heavy brake lockup triggers subtle flat-spot wear & vibration.
  const locking = brake >= cfg.lockupBrakeMin && speed >= cfg.lockupSpeedMinMs && !offTrack
  if (locking) {
    state.lockupTimer += step
    if (state.lockupTimer >= cfg.lockupDelaySec) {
      state.flatSpot = clamp(state.flatSpot + cfg.flatSpotRate * step, 0, 1)
      wearDelta += cfg.flatSpotWearRate * step
    }
  } else {
    state.lockupTimer = Math.max(0, state.lockupTimer - step * 2.5)
  }

  // Off-line rubber marbles pickup & clean-up back on the racing line.
  if (offLine && speed > 5) {
    state.marbles = clamp(state.marbles + cfg.marbleGainRate * step, 0, 1)
  } else if (speed > 10 && state.marbles > 0) {
    state.marbles = clamp(state.marbles - cfg.marbleCleanRate * step, 0, 1)
  }

  state.wear = clamp(state.wear - wearDelta, 0, 1)
  state.wearPct = Math.round(state.wear * 100)
  state.gripMult = computeTyreGripMultiplier(spec, state.wear, state.temp, state.flatSpot, state.marbles, cfg)
  state.vibration = state.flatSpot > 0.02
    ? state.flatSpot * clamp(speed / 55, 0, 1) * cfg.flatSpotVibAmp
    : 0

  if (state.marbles >= 0.28) state.status = 'MARBLES'
  else if (state.flatSpot >= 0.16) state.status = 'FLAT-SPOT'
  else state.status = 'OK'

  return state
}

/**
 * Apply live tyre grip multiplier directly onto cannon-es wheel frictionSlip
 * without altering FormulaCar.js or config.js.
 */
export function applyTyreGrip(vehicle, cfg, tyreState) {
  if (!vehicle?.wheelInfos || !cfg) return 1
  const mult = tyreState ? clamp(tyreState.gripMult, TYRE_EFFECT_CONFIG.minGripMult, TYRE_EFFECT_CONFIG.maxGripMult) : 1
  const frontSlip = cfg.gripFront * mult
  const rearSlip = cfg.gripRear * mult
  const wheels = vehicle.wheelInfos
  for (let i = 0; i < wheels.length; i++) {
    wheels[i].frictionSlip = i < 2 ? frontSlip : rearSlip
  }
  return mult
}
