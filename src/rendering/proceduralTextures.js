// Procedural, tileable offscreen CanvasTexture generator for mobile-safe PBR surfaces.
// Zero external image downloads; cached per texture set with clean dispose() teardown.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, NoColorSpace } from 'three'
import { getQualityPreset } from '../effects/qualityTiers.js'

export const TEXTURE_PRESETS = Object.freeze({
  asphalt: Object.freeze({
    size: 256,
    hdSize: 2048,
    mediumSize: 2048,
    repeatX: 1,
    repeatY: 1,
    baseColor: Object.freeze([44, 49, 58]),
    roughnessMin: 0.68,
    roughnessMax: 0.92,
    bumpScale: 0.035,
  }),
  gravel: Object.freeze({
    size: 256,
    hdSize: 1024,
    mediumSize: 1024,
    repeatX: 2,
    repeatY: 1,
    baseColor: Object.freeze([182, 166, 134]),
    roughnessMin: 0.84,
    roughnessMax: 0.98,
    bumpScale: 0.06,
  }),
  grass: Object.freeze({
    size: 256,
    hdSize: 2048,
    mediumSize: 1024,
    repeatX: 18,
    repeatY: 18,
    baseColor: Object.freeze([94, 104, 50]),
    roughnessMin: 0.82,
    roughnessMax: 0.96,
    bumpScale: 0.04,
  }),
  kerb: Object.freeze({
    size: 128,
    hdSize: 512,
    mediumSize: 512,
    repeatX: 1,
    repeatY: 1,
    baseColor: Object.freeze([242, 244, 247]),
    roughnessMin: 0.56,
    roughnessMax: 0.78,
    bumpScale: 0.025,
  }),
  concrete: Object.freeze({
    size: 256,
    hdSize: 1024,
    mediumSize: 1024,
    repeatX: 2,
    repeatY: 1,
    baseColor: Object.freeze([176, 182, 190]),
    roughnessMin: 0.76,
    roughnessMax: 0.94,
    bumpScale: 0.032,
  }),
})

// Runtime canvas resolution ramps per tier (base `size` stays the small legacy floor).
export function resolveTextureSize(surfaceKey, tier) {
  const cfg = TEXTURE_PRESETS[surfaceKey]
  if (!cfg || !getQualityPreset(tier).proceduralTextures) return 0
  if (tier === 'medium') return cfg.mediumSize ?? cfg.size
  return cfg.hdSize ?? cfg.size
}

export function resolveAnisotropy(tier, maxAnisotropy = 1) {
  const preset = getQualityPreset(tier)
  const cap = Number.isFinite(maxAnisotropy) && maxAnisotropy > 0 ? Math.floor(maxAnisotropy) : 1
  if (!preset.proceduralTextures) return 1
  return Math.max(1, Math.min(preset.anisotropy, cap))
}

function createRng(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0
}

function makeCanvas(size, canvasFactory) {
  if (typeof canvasFactory === 'function') return canvasFactory(size, size)
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  return c
}

function wrapTexture(canvas, { repeatX, repeatY, isColor, anisotropy }) {
  const tex = new CanvasTexture(canvas)
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.colorSpace = isColor ? SRGBColorSpace : NoColorSpace
  tex.anisotropy = anisotropy
  tex.needsUpdate = true
  return tex
}

function buildSurfaceMaps(surfaceKey, anisotropy, canvasFactory, sizeOverride = 0) {
  const cfg = TEXTURE_PRESETS[surfaceKey]
  const size = sizeOverride > 0 ? sizeOverride : cfg.size
  const albedoCanvas = makeCanvas(size, canvasFactory)
  const bumpCanvas = makeCanvas(size, canvasFactory)
  const roughCanvas = makeCanvas(size, canvasFactory)
  const normalCanvas = makeCanvas(size, canvasFactory)
  if (!albedoCanvas || !bumpCanvas || !roughCanvas) return null

  const aCtx = albedoCanvas.getContext('2d')
  const bCtx = bumpCanvas.getContext('2d')
  const rCtx = roughCanvas.getContext('2d')
  const nCtx = normalCanvas ? normalCanvas.getContext('2d') : null
  if (!aCtx || !bCtx || !rCtx) return null

  const aImg = aCtx.createImageData(size, size)
  const bImg = bCtx.createImageData(size, size)
  const rImg = rCtx.createImageData(size, size)
  const nImg = nCtx ? nCtx.createImageData(size, size) : null
  const aData = aImg.data
  const bData = bImg.data
  const rData = rImg.data
  const nData = nImg ? nImg.data : null
  const heightField = nData ? new Float32Array(size * size) : null

  const seed = surfaceKey === 'asphalt' ? 101 : surfaceKey === 'gravel' ? 202 : surfaceKey === 'grass' ? 303 : surfaceKey === 'concrete' ? 505 : 404
  const rng = createRng(seed)
  const [baseR, baseG, baseB] = cfg.baseColor
  const rMin = cfg.roughnessMin
  const rSpan = cfg.roughnessMax - cfg.roughnessMin

  for (let y = 0; y < size; y++) {
    const v = y / size
    const stripeWave = Math.sin(v * Math.PI * 4)
    for (let x = 0; x < size; x++) {
      const u = x / size
      const idx = (y * size + x) * 4
      const n = rng() - 0.5
      let dr = 0
      let dg = 0
      let db = 0
      let height = 0.5 + n * 0.5
      let roughNorm = 0.5 + n * 0.45

      if (surfaceKey === 'asphalt') {
        // High-frequency micro-aggregate + subtle wear/oil streaks + twin tire grooves
        const centerRubber = Math.exp(-Math.pow((u - 0.5) * 4.2, 2))
        const groove = Math.exp(-Math.pow((u - 0.32) * 7.5, 2)) + Math.exp(-Math.pow((u - 0.68) * 7.5, 2))
        const oilStreak = Math.exp(-Math.pow((u - 0.5) * 14.0, 2)) * (0.5 + 0.5 * Math.sin(v * Math.PI * 6.0))
        const fbm = Math.sin(u * Math.PI * 14 + v * Math.PI * 6) * 0.08 + Math.cos(u * Math.PI * 26 - v * Math.PI * 18) * 0.05
        const speckle = rng() > 0.93 ? 16 : rng() < 0.05 ? -13 : 0
        const delta = n * 20 + speckle + fbm * 22 - groove * 12 - centerRubber * 8 - oilStreak * 6
        dr = delta
        dg = delta
        db = delta + 1.5
        height = 0.5 + n * 0.62 + fbm + (speckle > 0 ? 0.14 : speckle < 0 ? -0.1 : 0)
        roughNorm = 0.66 + n * 0.38 - groove * 0.32 - centerRubber * 0.18 - oilStreak * 0.24
      } else if (surfaceKey === 'gravel') {
        // Tileable multi-scale pebble contrast for runoff traps
        const pebble = (Math.sin(u * Math.PI * 16) * Math.cos(v * Math.PI * 16)) * 0.12
        const fine = (Math.sin(u * Math.PI * 36 + 1.1) * Math.sin(v * Math.PI * 36 + 0.7)) * 0.07
        const grit = n * 40 + (rng() > 0.92 ? 20 : rng() < 0.08 ? -18 : 0)
        dr = grit + (pebble + fine) * 24
        dg = grit * 0.95 + (pebble + fine) * 20
        db = grit * 0.8 + (pebble + fine) * 14
        height = 0.5 + n * 0.78 + pebble + fine
        roughNorm = 0.72 + n * 0.34
      } else if (surfaceKey === 'grass') {
        // Subtle motorsport infield mowing bands + organic noise
        const band = stripeWave > 0 ? 7 : -7
        const wave = Math.sin(u * Math.PI * 8 + v * Math.PI * 4) * 4
        dr = band * 0.7 + n * 16 + wave * 0.4
        dg = band + n * 20 + wave * 0.5
        db = band * 0.6 + n * 12
        height = 0.5 + n * 0.55 + wave * 0.02
        roughNorm = 0.72 + n * 0.35
      } else if (surfaceKey === 'concrete') {
        // Weathered barrier concrete with subtle form-tie seams & water streaks
        const seam = Math.abs(((u * 4) % 1) - 0.5) > 0.485 ? -18 : 0
        const streak = Math.sin(u * Math.PI * 12) * 0.5 + 0.5
        const wear = streak * (1 - v) * 14
        const grit = n * 18 + seam - wear
        dr = grit
        dg = grit * 0.99
        db = grit * 0.96
        height = 0.5 + n * 0.48 + (seam < 0 ? -0.18 : 0)
        roughNorm = 0.68 + n * 0.3 + (seam < 0 ? 0.14 : 0)
      } else {
        // Kerb concrete grain + light paint wear/tire scuff weathering (Medium+)
        const edgeWear = Math.exp(-Math.pow(u * 4.5, 2)) + Math.exp(-Math.pow((1 - u) * 5.0, 2))
        const scuff = Math.sin(v * Math.PI * 10 + u * 6.0) > 0.55 ? -18 : 0
        const grit = n * 18 - edgeWear * 22 + scuff * 0.55
        dr = grit
        dg = grit
        db = grit
        height = 0.5 + n * 0.46 - edgeWear * 0.12
        roughNorm = 0.58 + n * 0.35 + edgeWear * 0.2
      }

      aData[idx] = clampByte(baseR + dr)
      aData[idx + 1] = clampByte(baseG + dg)
      aData[idx + 2] = clampByte(baseB + db)
      aData[idx + 3] = 255

      const hClamped = height < 0 ? 0 : height > 1 ? 1 : height
      if (heightField) heightField[y * size + x] = hClamped
      const hByte = clampByte(hClamped * 255)
      bData[idx] = hByte
      bData[idx + 1] = hByte
      bData[idx + 2] = hByte
      bData[idx + 3] = 255

      const clampedR = roughNorm < 0 ? 0 : roughNorm > 1 ? 1 : roughNorm
      const rByte = clampByte((rMin + clampedR * rSpan) * 255)
      rData[idx] = rByte
      rData[idx + 1] = rByte
      rData[idx + 2] = rByte
      rData[idx + 3] = 255
    }
  }

  // Derive tileable tangent-space normal map from heightField using central differences.
  if (nData && heightField) {
    const strength = surfaceKey === 'gravel' ? 2.6 : surfaceKey === 'asphalt' ? 2.0 : 1.7
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size
      const yp = (y + 1) % size
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size
        const xp = (x + 1) % size
        const dx = (heightField[y * size + xp] - heightField[y * size + xm]) * strength
        const dy = (heightField[yp * size + x] - heightField[ym * size + x]) * strength
        const nx = -dx
        const ny = -dy
        const nz = 1.0
        const invLen = 1 / Math.hypot(nx, ny, nz)
        const idx = (y * size + x) * 4
        nData[idx] = clampByte((nx * invLen * 0.5 + 0.5) * 255)
        nData[idx + 1] = clampByte((ny * invLen * 0.5 + 0.5) * 255)
        nData[idx + 2] = clampByte((nz * invLen * 0.5 + 0.5) * 255)
        nData[idx + 3] = 255
      }
    }
    nCtx.putImageData(nImg, 0, 0)
  }

  aCtx.putImageData(aImg, 0, 0)
  bCtx.putImageData(bImg, 0, 0)
  rCtx.putImageData(rImg, 0, 0)

  const common = { repeatX: cfg.repeatX, repeatY: cfg.repeatY, anisotropy }
  return {
    map: wrapTexture(albedoCanvas, { ...common, isColor: true }),
    bumpMap: wrapTexture(bumpCanvas, { ...common, isColor: false }),
    roughnessMap: wrapTexture(roughCanvas, { ...common, isColor: false }),
    normalMap: normalCanvas ? wrapTexture(normalCanvas, { ...common, isColor: false }) : null,
    bumpScale: cfg.bumpScale,
  }
}

export function createProceduralTextureSet({ qualityTier = 'medium', maxAnisotropy = 1, canvasFactory = null } = {}) {
  const cache = new Map()
  const builtSizes = new Map()
  let activeTier = getQualityPreset(qualityTier).id
  let anisotropy = resolveAnisotropy(activeTier, maxAnisotropy)
  let disposed = false

  const disposeEntry = (entry) => {
    if (!entry) return
    for (const tex of [entry.map, entry.bumpMap, entry.roughnessMap, entry.normalMap]) tex?.dispose?.()
  }

  const getMaps = (surfaceKey) => {
    if (disposed || !TEXTURE_PRESETS[surfaceKey]) return null
    if (!getQualityPreset(activeTier).proceduralTextures) return null
    const wantSize = resolveTextureSize(surfaceKey, activeTier)
    if (cache.has(surfaceKey)) {
      if (builtSizes.get(surfaceKey) === wantSize) return cache.get(surfaceKey)
      disposeEntry(cache.get(surfaceKey))
      cache.delete(surfaceKey)
      builtSizes.delete(surfaceKey)
    }
    const built = buildSurfaceMaps(surfaceKey, anisotropy, canvasFactory, wantSize)
    if (built) {
      cache.set(surfaceKey, built)
      builtSizes.set(surfaceKey, wantSize)
    }
    return built
  }

  const updateAnisotropy = () => {
    for (const entry of cache.values()) {
      if (entry.map.anisotropy !== anisotropy) {
        entry.map.anisotropy = anisotropy
        entry.map.needsUpdate = true
      }
      if (entry.bumpMap.anisotropy !== anisotropy) {
        entry.bumpMap.anisotropy = anisotropy
        entry.bumpMap.needsUpdate = true
      }
      if (entry.normalMap && entry.normalMap.anisotropy !== anisotropy) {
        entry.normalMap.anisotropy = anisotropy
        entry.normalMap.needsUpdate = true
      }
      if (entry.roughnessMap.anisotropy !== anisotropy) {
        entry.roughnessMap.anisotropy = anisotropy
        entry.roughnessMap.needsUpdate = true
      }
      if (entry.normalMap && entry.normalMap.anisotropy !== anisotropy) {
        entry.normalMap.anisotropy = anisotropy
        entry.normalMap.needsUpdate = true
      }
    }
  }

  return {
    get active() {
      return !disposed && getQualityPreset(activeTier).proceduralTextures
    },
    get qualityTier() {
      return activeTier
    },
    get anisotropy() {
      return anisotropy
    },
    get cachedCount() {
      return cache.size
    },
    get(surfaceKey) {
      return getMaps(surfaceKey)
    },
    preloadAll() {
      for (const key of Object.keys(TEXTURE_PRESETS)) getMaps(key)
    },
    setQuality(tier, nextMaxAnisotropy = maxAnisotropy) {
      activeTier = getQualityPreset(tier).id
      anisotropy = resolveAnisotropy(activeTier, nextMaxAnisotropy)
      updateAnisotropy()
      return this.active
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const entry of cache.values()) {
        entry.map?.dispose?.()
        entry.bumpMap?.dispose?.()
        entry.roughnessMap?.dispose?.()
        entry.normalMap?.dispose?.()
      }
      cache.clear()
    },
  }
}
