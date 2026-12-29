import test from 'node:test'
import assert from 'node:assert/strict'
import {
  QUALITY_TIERS,
  QUALITY_PRESETS,
  isValidQualityTier,
  resolveDefaultQualityTier,
  normalizeQualityTier,
  getQualityPreset,
  computeEffectivePixelRatio,
} from '../src/effects/qualityTiers.js'
import {
  clamp01,
  computeMasterGain,
  mapEngineAudioParams,
  computeCollisionAudioParams,
  createCollisionDebouncer,
  createEngineAudio,
} from '../src/audio/engineAudio.js'
import {
  DEFAULT_CONTROL_SETTINGS,
  normalizeControlSettings,
  loadControlSettings,
  saveControlSettings,
  resetControlSettings,
} from '../src/controls/settings.js'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: (k) => { map.delete(k) },
    clear: () => { map.clear() },
  }
}

test('quality tier presets enforce low bypass, mobile default, and pixel ratio caps', () => {
  assert.deepEqual([...QUALITY_TIERS], ['low', 'medium', 'high', 'ultra'])
  assert.equal(isValidQualityTier('low'), true)
  assert.equal(isValidQualityTier('ultra'), true)
  assert.equal(isValidQualityTier('extreme'), false)
  assert.equal(normalizeQualityTier('invalid', 'low'), 'low')
  assert.equal(normalizeQualityTier('high', 'low'), 'high')
  assert.equal(normalizeQualityTier('ultra', 'low'), 'ultra')

  assert.equal(QUALITY_PRESETS.low.useComposer, false)
  assert.equal(QUALITY_PRESETS.low.shadows, false)
  assert.equal(QUALITY_PRESETS.medium.useComposer, true)
  assert.equal(QUALITY_PRESETS.medium.shadows, false)
  assert.equal(QUALITY_PRESETS.high.useComposer, true)
  assert.equal(QUALITY_PRESETS.high.shadows, true)
  assert.equal(QUALITY_PRESETS.ultra.useComposer, true)
  assert.equal(QUALITY_PRESETS.ultra.shadows, true)
  assert.equal(getQualityPreset('unknown', 'low').id, 'low')

  assert.equal(computeEffectivePixelRatio(3.0, 'low'), 1.0)
  assert.equal(computeEffectivePixelRatio(3.0, 'medium'), 1.5)
  assert.equal(computeEffectivePixelRatio(3.0, 'high'), 2.0)
  assert.equal(computeEffectivePixelRatio(3.0, 'ultra'), 2.0)
  assert.equal(computeEffectivePixelRatio(0.5, 'low'), 0.75)
  assert.equal(computeEffectivePixelRatio(NaN, 'medium'), 1.0)

  assert.equal(resolveDefaultQualityTier({ isMobile: true, hasTouch: true, maxTouchPoints: 5, userAgent: 'Android' }), 'low')
  assert.equal(resolveDefaultQualityTier({ isMobile: false, hasTouch: true, maxTouchPoints: 5, userAgent: 'Desktop' }), 'low')
  assert.equal(resolveDefaultQualityTier({ isMobile: false, hasTouch: false, maxTouchPoints: 0, userAgent: 'Mozilla/5.0 Windows' }), 'medium')
})

test('audio parameter mapping and clamping stay bounded and monotonic', () => {
  assert.equal(clamp01(-0.5), 0)
  assert.equal(clamp01(1.8), 1)
  assert.equal(clamp01(NaN), 0)

  assert.equal(computeMasterGain(0.8, true), 0)
  assert.equal(computeMasterGain(1.5, false), 1)
  assert.equal(computeMasterGain(-0.2, false), 0)

  const idle = mapEngineAudioParams({ rpm: 1000, throttle: 0, brake: 0, kmh: 0 })
  const mid = mapEngineAudioParams({ rpm: 8250, throttle: 0.6, brake: 0, kmh: 160 })
  const red = mapEngineAudioParams({ rpm: 16000, throttle: 1.5, brake: 1.2, kmh: 280 })

  assert.equal(idle.rpmNorm, 0)
  assert.equal(red.rpmNorm, 1)
  assert.ok(idle.engineFreq < mid.engineFreq && mid.engineFreq < red.engineFreq)
  assert.ok(idle.engineGain < mid.engineGain && mid.engineGain <= red.engineGain)
  assert.ok(idle.scrubGain === 0)
  assert.ok(red.scrubGain > 0 && red.scrubGain <= 0.14)
  assert.equal(idle.redlineRatio, 0)
  assert.equal(red.redlineRatio, 1)
})

test('collision audio params and debouncer suppress low-speed noise and rapid repeats', () => {
  const small = computeCollisionAudioParams(1.2)
  assert.equal(small.shouldPlay, false)
  assert.equal(small.gain, 0)

  const hard = computeCollisionAudioParams(22)
  assert.equal(hard.shouldPlay, true)
  assert.ok(hard.gain >= 0.08 && hard.gain <= 0.42)
  assert.ok(hard.intensity > 0 && hard.intensity <= 1)

  const debouncer = createCollisionDebouncer({ cooldownMs: 180, minSpeed: 2.0 })
  assert.equal(debouncer.shouldTrigger(100, 1.5), false)
  assert.equal(debouncer.shouldTrigger(100, 6.0), true)
  assert.equal(debouncer.shouldTrigger(200, 8.0), false)
  assert.equal(debouncer.shouldTrigger(280, 8.0), true)
  debouncer.reset()
  assert.equal(debouncer.shouldTrigger(290, 8.0), true)
})

test('engineAudio gracefully no-ops when AudioContext is unavailable', () => {
  const audio = createEngineAudio({ AudioContextClass: null, target: null })
  assert.equal(audio.ready, false)
  assert.equal(audio.unlock(), false)
  audio.update({ rpm: 8000, throttle: 1, brake: 0, kmh: 150 })
  audio.playCountdownBeep('3')
  audio.playLapComplete(true)
  audio.playFinishCue()
  assert.equal(audio.playCollision(10, 100) > 0, true)
  assert.equal(audio.playCollision(10, 150), false)
  audio.silence()
  audio.dispose()
})

test('qualityTier, audioMuted, and masterVolume normalize, persist, and reset safely', () => {
  const storage = createMemoryStorage()
  const bad = normalizeControlSettings({ qualityTier: 'extreme', audioMuted: 'yes', masterVolume: 2.5 })
  assert.equal(bad.qualityTier, DEFAULT_CONTROL_SETTINGS.qualityTier)
  assert.equal(bad.audioMuted, false)
  assert.equal(bad.masterVolume, 1.0)

  const saved = saveControlSettings({ ...DEFAULT_CONTROL_SETTINGS, qualityTier: 'high', audioMuted: true, masterVolume: 0.35 }, storage)
  assert.equal(saved.qualityTier, 'high')
  assert.equal(saved.audioMuted, true)
  assert.equal(saved.masterVolume, 0.35)

  const loaded = loadControlSettings(storage)
  assert.equal(loaded.qualityTier, 'high')
  assert.equal(loaded.audioMuted, true)
  assert.equal(loaded.masterVolume, 0.35)

  const reset = resetControlSettings(storage)
  assert.deepEqual(reset, DEFAULT_CONTROL_SETTINGS)
})
