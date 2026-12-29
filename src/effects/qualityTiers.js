export const QUALITY_TIERS = Object.freeze(['low', 'medium', 'high', 'ultra'])

const VALID_TIER_SET = new Set(QUALITY_TIERS)

// Game-tuning graphics presets (avoid SSAO/DOF/god rays for mobile frame times).
export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({
    id: 'low',
    label: 'Low',
    pixelRatioCap: 1.0,
    shadows: false,
    shadowMapSize: 0,
    useComposer: false,
    smaa: false,
    vignette: false,
    bloom: false,
    colorGrading: false,
    proceduralTextures: false,
    clearcoat: false,
    envMap: false,
    particles: false,
    maxParticles: 0,
    anisotropy: 1,
    toneMappingExposure: 1.0,
    fogColor: 0x99bddb,
    fogNear: 240,
    fogFar: 1200,
    // Phase 9.2 visual polish flags
    contactShadow: true,
    brakeLight: true,
    trackWeathering: false,
    speedFovWarp: false,
    brakeGlow: false,
    skidmarks: false,
    cameraRoll: false,
    windSway: false,
    sunGlare: false,
  }),
  medium: Object.freeze({
    id: 'medium',
    label: 'Medium',
    pixelRatioCap: 1.5,
    shadows: false,
    shadowMapSize: 0,
    useComposer: true,
    smaa: true,
    vignette: true,
    bloom: false,
    colorGrading: false,
    proceduralTextures: true,
    clearcoat: true,
    envMap: true,
    particles: true,
    maxParticles: 96,
    anisotropy: 2,
    toneMappingExposure: 1.08,
    fogColor: 0xc2d8ea,
    fogNear: 270,
    fogFar: 1380,
    // Phase 9.2 visual polish flags
    contactShadow: true,
    brakeLight: true,
    trackWeathering: true,
    speedFovWarp: false,
    brakeGlow: false,
    skidmarks: false,
    cameraRoll: false,
    windSway: false,
    sunGlare: false,
  }),
  high: Object.freeze({
    id: 'high',
    label: 'High',
    pixelRatioCap: 2.0,
    shadows: true,
    shadowMapSize: 1024,
    useComposer: true,
    smaa: true,
    vignette: true,
    bloom: false,
    colorGrading: false,
    proceduralTextures: true,
    clearcoat: true,
    envMap: true,
    particles: true,
    maxParticles: 160,
    anisotropy: 4,
    toneMappingExposure: 1.12,
    fogColor: 0xc2d8ea,
    fogNear: 300,
    fogFar: 1500,
    // Phase 9.2 visual polish flags
    contactShadow: true,
    brakeLight: true,
    trackWeathering: true,
    speedFovWarp: true,
    brakeGlow: true,
    skidmarks: true,
    cameraRoll: false,
    windSway: false,
    sunGlare: false,
  }),
  ultra: Object.freeze({
    id: 'ultra',
    label: 'Ultra',
    pixelRatioCap: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    useComposer: true,
    smaa: true,
    vignette: true,
    bloom: true,
    colorGrading: true,
    proceduralTextures: true,
    clearcoat: true,
    envMap: true,
    particles: true,
    maxParticles: 240,
    anisotropy: 16,
    toneMappingExposure: 1.15,
    fogColor: 0xc2d8ea,
    fogNear: 320,
    fogFar: 1650,
    // Phase 9.2 visual polish flags
    contactShadow: true,
    brakeLight: true,
    trackWeathering: true,
    speedFovWarp: true,
    brakeGlow: true,
    skidmarks: true,
    cameraRoll: true,
    windSway: true,
    sunGlare: true,
  }),
})

export function isValidQualityTier(tier) {
  return VALID_TIER_SET.has(tier)
}

export function resolveDefaultQualityTier(env = null) {
  const isMobile = env?.isMobile
    ?? (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches)
  const hasTouch = env?.hasTouch
    ?? (typeof matchMedia === 'function' && matchMedia('(any-pointer: coarse)').matches)
  const maxTouchPoints = env?.maxTouchPoints
    ?? (typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0)
  const ua = env?.userAgent
    ?? (typeof navigator !== 'undefined' ? navigator.userAgent || '' : '')
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua)
  if (isMobile || mobileUa || (hasTouch && maxTouchPoints > 0)) return 'low'
  return 'medium'
}

export function normalizeQualityTier(tier, fallback = 'medium') {
  if (isValidQualityTier(tier)) return tier
  return isValidQualityTier(fallback) ? fallback : 'medium'
}

export function getQualityPreset(tier, fallback = 'medium') {
  const key = normalizeQualityTier(tier, fallback)
  return QUALITY_PRESETS[key]
}

export function computeEffectivePixelRatio(rawDpr, tier, fallback = 'medium') {
  const preset = getQualityPreset(tier, fallback)
  const dpr = Number(rawDpr)
  const safeDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1
  return Math.max(0.75, Math.min(safeDpr, preset.pixelRatioCap))
}
