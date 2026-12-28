import { normalizeQualityTier, resolveDefaultQualityTier } from '../effects/qualityTiers.js'

export const STORAGE_KEY = 'APEX_RACING_CONTROL_SETTINGS_V1'

const DEFAULT_QUALITY_TIER = resolveDefaultQualityTier()

export const DEFAULT_CONTROL_SETTINGS = Object.freeze({
  keyboardSensitivity: 1.0,
  steeringSensitivity: 1.0,
  gamepadDeadzone: 0.12,
  devicePreference: 'auto',
  gamepadSteerAxis: 0,
  gamepadThrottleButton: 7,
  gamepadBrakeButton: 6,
  gamepadHandbrakeButton: 4,
  gamepadResetButton: 9,
  qualityTier: DEFAULT_QUALITY_TIER,
  audioMuted: false,
  masterVolume: 0.7,
})

const VALID_DEVICES = new Set(['auto', 'keyboard', 'mobile', 'gamepad'])
const clamp = (v, min, max, fallback) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback
}
const intIdx = (v, fallback) => {
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 && n <= 31 ? n : fallback
}

export function normalizeControlSettings(raw = {}) {
  const d = DEFAULT_CONTROL_SETTINGS
  return {
    keyboardSensitivity: clamp(raw.keyboardSensitivity, 0.3, 2.0, d.keyboardSensitivity),
    steeringSensitivity: clamp(raw.steeringSensitivity, 0.3, 2.0, d.steeringSensitivity),
    gamepadDeadzone: clamp(raw.gamepadDeadzone, 0.0, 0.4, d.gamepadDeadzone),
    devicePreference: VALID_DEVICES.has(raw.devicePreference) ? raw.devicePreference : d.devicePreference,
    gamepadSteerAxis: intIdx(raw.gamepadSteerAxis, d.gamepadSteerAxis),
    gamepadThrottleButton: intIdx(raw.gamepadThrottleButton, d.gamepadThrottleButton),
    gamepadBrakeButton: intIdx(raw.gamepadBrakeButton, d.gamepadBrakeButton),
    gamepadHandbrakeButton: intIdx(raw.gamepadHandbrakeButton, d.gamepadHandbrakeButton),
    gamepadResetButton: intIdx(raw.gamepadResetButton, d.gamepadResetButton),
    qualityTier: normalizeQualityTier(raw.qualityTier, d.qualityTier),
    audioMuted: typeof raw.audioMuted === 'boolean' ? raw.audioMuted : d.audioMuted,
    masterVolume: clamp(raw.masterVolume, 0.0, 1.0, d.masterVolume),
  }
}

export function loadControlSettings(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    return normalizeControlSettings(raw ? JSON.parse(raw) : undefined)
  } catch {
    return { ...DEFAULT_CONTROL_SETTINGS }
  }
}

export function saveControlSettings(settings, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const clean = normalizeControlSettings(settings)
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(clean))
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  return clean
}

export function resetControlSettings(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  return saveControlSettings(DEFAULT_CONTROL_SETTINGS, storage)
}
