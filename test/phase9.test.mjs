import test from 'node:test'
import assert from 'node:assert/strict'
import { SRGBColorSpace, NoColorSpace, RepeatWrapping } from 'three'
import { QUALITY_PRESETS, resolveDefaultQualityTier } from '../src/effects/qualityTiers.js'
import {
  DEFAULT_CONTROL_SETTINGS,
  normalizeControlSettings,
  saveControlSettings,
  loadControlSettings,
  resetControlSettings,
} from '../src/controls/settings.js'
import {
  TEXTURE_PRESETS,
  resolveAnisotropy,
  createProceduralTextureSet,
} from '../src/rendering/proceduralTextures.js'
import { createParticlePool } from '../src/effects/trackParticles.js'
import { SKY_PALETTE } from '../src/rendering/skyEnvironment.js'

function createMockCanvasFactory() {
  let created = 0
  const factory = (w, h) => {
    created++
    const data = new Uint8ClampedArray(w * h * 4)
    return {
      width: w,
      height: h,
      getContext() {
        return {
          createImageData: (iw, ih) => ({ data: new Uint8ClampedArray(iw * ih * 4) }),
          putImageData: (img) => { data.set(img.data) },
        }
      },
      _data: data,
    }
  }
  return { factory, getCreated: () => created }
}

test('phase 9 quality presets gate textures, clearcoat, envMap, particles, exposure, and fog', () => {
  const low = QUALITY_PRESETS.low
  const med = QUALITY_PRESETS.medium
  const high = QUALITY_PRESETS.high

  assert.equal(low.proceduralTextures, false)
  assert.equal(low.clearcoat, false)
  assert.equal(low.envMap, false)
  assert.equal(low.particles, false)
  assert.equal(low.maxParticles, 0)
  assert.equal(low.anisotropy, 1)

  assert.equal(med.proceduralTextures, true)
  assert.equal(med.clearcoat, true)
  assert.equal(med.envMap, true)
  assert.equal(med.particles, true)
  assert.ok(med.maxParticles > 0 && med.maxParticles < high.maxParticles)
  assert.ok(med.anisotropy >= 2 && med.anisotropy <= high.anisotropy)

  assert.equal(high.proceduralTextures, true)
  assert.equal(high.clearcoat, true)
  assert.equal(high.envMap, true)
  assert.equal(high.particles, true)
  assert.ok(high.toneMappingExposure >= med.toneMappingExposure)
  assert.ok(med.toneMappingExposure > low.toneMappingExposure)

  assert.equal(med.fogColor, SKY_PALETTE.horizon)
  assert.equal(high.fogColor, SKY_PALETTE.horizon)
  assert.ok(low.fogNear < low.fogFar)
  assert.ok(med.fogNear < med.fogFar)
  assert.ok(high.fogNear < high.fogFar)
})

test('procedural texture presets and anisotropy resolution stay bounded', () => {
  for (const key of ['asphalt', 'gravel', 'grass', 'kerb']) {
    const cfg = TEXTURE_PRESETS[key]
    assert.ok(cfg, `missing preset ${key}`)
    assert.ok(cfg.size >= 64 && cfg.size <= 512)
    assert.ok(cfg.roughnessMin >= 0 && cfg.roughnessMin < cfg.roughnessMax && cfg.roughnessMax <= 1)
    assert.ok(cfg.bumpScale > 0 && cfg.bumpScale <= 0.1)
  }

  assert.equal(resolveAnisotropy('low', 16), 1)
  assert.equal(resolveAnisotropy('medium', 16), 2)
  assert.equal(resolveAnisotropy('medium', 1), 1)
  assert.equal(resolveAnisotropy('high', 16), 4)
  assert.equal(resolveAnisotropy('high', 2), 2)
  assert.equal(resolveAnisotropy('high', NaN), 1)
})

test('createProceduralTextureSet caches maps, updates anisotropy, gates low tier, and disposes cleanly', () => {
  const mock = createMockCanvasFactory()
  const set = createProceduralTextureSet({
    qualityTier: 'high',
    maxAnisotropy: 8,
    canvasFactory: mock.factory,
  })

  assert.equal(set.active, true)
  assert.equal(set.anisotropy, 4)
  assert.equal(set.cachedCount, 0)

  const asphalt1 = set.get('asphalt')
  const asphalt2 = set.get('asphalt')
  assert.equal(asphalt1, asphalt2)
  assert.equal(set.cachedCount, 1)
  assert.equal(mock.getCreated(), 4)
  assert.equal(asphalt1.map.wrapS, RepeatWrapping)
  assert.equal(asphalt1.map.wrapT, RepeatWrapping)
  assert.equal(asphalt1.map.colorSpace, SRGBColorSpace)
  assert.equal(asphalt1.bumpMap.colorSpace, NoColorSpace)
  assert.equal(asphalt1.roughnessMap.colorSpace, NoColorSpace)
  assert.equal(asphalt1.normalMap.colorSpace, NoColorSpace)
  assert.equal(asphalt1.map.anisotropy, 4)

  // Track dispose calls on cached textures
  let disposedCount = 0
  for (const tex of [asphalt1.map, asphalt1.bumpMap, asphalt1.roughnessMap, asphalt1.normalMap]) {
    const orig = tex.dispose.bind(tex)
    tex.dispose = () => { disposedCount++; orig() }
  }

  // Quality switch updates anisotropy in place without rebuilding canvases
  set.setQuality('medium', 8)
  assert.equal(set.anisotropy, 2)
  assert.equal(asphalt1.map.anisotropy, 2)
  assert.equal(asphalt1.normalMap.anisotropy, 2)
  assert.equal(mock.getCreated(), 4)

  // Low tier disables active maps
  set.setQuality('low', 8)
  assert.equal(set.active, false)
  assert.equal(set.get('asphalt'), null)
  assert.equal(set.get('gravel'), null)

  // Clean dispose clears cache and disposes all maps
  set.dispose()
  assert.equal(disposedCount, 4)
  assert.equal(set.cachedCount, 0)
  assert.equal(set.active, false)
})

test('createParticlePool reuses fixed slots, clamps capacity, fades, and clears', () => {
  const zeroPool = createParticlePool(0)
  assert.equal(zeroPool.spawn(0, 0, 0, 0, 1, 0, 1, 1, 1, 1), false)
  assert.equal(zeroPool.activeCount, 0)

  const pool = createParticlePool(4)
  assert.equal(pool.capacity, 4)
  assert.equal(pool.activeCap, 4)

  // Fill beyond capacity -> ring buffer overwrites oldest slot without growing activeCount
  for (let i = 0; i < 6; i++) {
    assert.equal(pool.spawn(i, 1, 0, 0, 2, 0, 1.0, 0.8, 0.7, 0.6), true)
  }
  assert.equal(pool.activeCount, 4)
  // Slot 0 was overwritten with x = 4, slot 1 with x = 5
  assert.equal(pool.positions[0], 4)
  assert.equal(pool.positions[3], 5)

  // Step fades colors and advances position
  const initialR = pool.colors[0]
  assert.equal(pool.step(0.5), 4)
  assert.ok(pool.positions[1] > 1.0)
  assert.ok(pool.colors[0] < initialR && pool.colors[0] > 0)

  // Reducing activeCap clamps and retires upper slots
  pool.setActiveCap(2)
  assert.equal(pool.activeCap, 2)
  assert.equal(pool.activeCount, 2)

  // Step past lifetime expires remaining particles and parks Y out of view
  assert.equal(pool.step(1.0), 0)
  assert.ok(pool.positions[1] < -100)

  // Clear resets everything cleanly
  pool.spawn(1, 2, 3, 0, 0, 0, 1, 1, 1, 1)
  assert.equal(pool.activeCount, 1)
  pool.clear()
  assert.equal(pool.activeCount, 0)
})

test('phase 9.1 ultra tier preset fields, anisotropy clamping, and settings persistence', () => {
  const high = QUALITY_PRESETS.high
  const ultra = QUALITY_PRESETS.ultra

  assert.equal(ultra.id, 'ultra')
  assert.equal(ultra.label, 'Ultra')
  assert.equal(ultra.pixelRatioCap, 2.0)
  assert.equal(ultra.shadows, true)
  assert.equal(ultra.shadowMapSize, 2048)
  assert.ok(ultra.shadowMapSize > high.shadowMapSize)
  assert.equal(ultra.useComposer, true)
  assert.equal(ultra.smaa, true)
  assert.equal(ultra.vignette, true)
  assert.equal(ultra.bloom, true)
  assert.equal(ultra.colorGrading, true)
  assert.equal(high.bloom, false)
  assert.equal(high.colorGrading, false)
  assert.equal(ultra.clearcoat, true)
  assert.equal(ultra.envMap, true)
  assert.equal(ultra.particles, true)
  assert.ok(ultra.maxParticles > high.maxParticles)
  assert.ok(ultra.toneMappingExposure >= high.toneMappingExposure)
  assert.equal(resolveAnisotropy('ultra', 8), 8)
  assert.equal(resolveAnisotropy('ultra', 16), 16)
  assert.equal(resolveDefaultQualityTier({ isMobile: true, hasTouch: true, maxTouchPoints: 5, userAgent: 'Android' }), 'low')
  assert.equal(resolveDefaultQualityTier({ isMobile: false, hasTouch: false, maxTouchPoints: 0, userAgent: 'Windows' }), 'medium')

  const store = new Map()
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)) },
  }
  assert.equal(normalizeControlSettings({ qualityTier: 'ultra' }).qualityTier, 'ultra')
  assert.equal(normalizeControlSettings({ qualityTier: 'mythic' }).qualityTier, DEFAULT_CONTROL_SETTINGS.qualityTier)
  saveControlSettings({ ...DEFAULT_CONTROL_SETTINGS, qualityTier: 'ultra' }, storage)
  assert.equal(loadControlSettings(storage).qualityTier, 'ultra')
  assert.equal(resetControlSettings(storage).qualityTier, DEFAULT_CONTROL_SETTINGS.qualityTier)
})
