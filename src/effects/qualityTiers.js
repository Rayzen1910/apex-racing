export const QUALITY_TIERS = Object.freeze(['low', 'medium', 'high', 'ultra'])

import { SKY_PALETTE } from '../rendering/skyEnvironment.js'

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
    clearcoatStrength: 0.0,
    clearcoatRoughness: 0.14,
    envMap: false,
    envMapIntensity: 0.0,
    sunIntensity: 1.55,
    hemiIntensity: 1.25,
    particles: false,
    maxParticles: 0,
    anisotropy: 1,
    toneMappingExposure: 0.98,
    fogColor: SKY_PALETTE.horizon,
    fogNear: 380,
    fogFar: 1700,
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
    flakeClearcoat: false,
    dynamicReflections: false,
    parallaxMapping: false,
    leafTranslucency: false,
    waterRipples: false,
    heatHaze: false,
    godRays: false,
    motionBlur: false,
    cascadedShadows: false,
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
    clearcoatStrength: 0.72,
    clearcoatRoughness: 0.12,
    envMap: true,
    envMapIntensity: 0.75,
    sunIntensity: 1.75,
    hemiIntensity: 1.15,
    particles: true,
    maxParticles: 96,
    anisotropy: 2,
    toneMappingExposure: 1.06,
    fogColor: SKY_PALETTE.horizon,
    fogNear: 440,
    fogFar: 1950,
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
    flakeClearcoat: false,
    dynamicReflections: false,
    parallaxMapping: false,
    leafTranslucency: false,
    waterRipples: false,
    heatHaze: false,
    godRays: false,
    motionBlur: false,
    cascadedShadows: false,
  }),
  high: Object.freeze({
    id: 'high',
    label: 'High',
    pixelRatioCap: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    useComposer: true,
    smaa: true,
    vignette: true,
    bloom: false,
    colorGrading: false,
    proceduralTextures: true,
    clearcoat: true,
    clearcoatStrength: 1.0,
    clearcoatRoughness: 0.08,
    envMap: true,
    envMapIntensity: 1.15,
    sunIntensity: 2.0,
    hemiIntensity: 1.0,
    particles: true,
    maxParticles: 160,
    anisotropy: 4,
    toneMappingExposure: 1.12,
    fogColor: SKY_PALETTE.horizon,
    fogNear: 520,
    fogFar: 2250,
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
    flakeClearcoat: true,
    dynamicReflections: false,
    parallaxMapping: false,
    leafTranslucency: true,
    waterRipples: false,
    heatHaze: false,
    godRays: false,
    motionBlur: false,
    cascadedShadows: false,
  }),
  ultra: Object.freeze({
    id: 'ultra',
    label: 'Ultra',
    pixelRatioCap: 2.0,
    shadows: true,
    shadowMapSize: 4096,
    useComposer: true,
    smaa: true,
    vignette: true,
    bloom: true,
    colorGrading: true,
    proceduralTextures: true,
    clearcoat: true,
    clearcoatStrength: 1.0,
    clearcoatRoughness: 0.06,
    envMap: true,
    envMapIntensity: 1.50,
    sunIntensity: 2.2,
    hemiIntensity: 0.92,
    particles: true,
    maxParticles: 240,
    anisotropy: 16,
    toneMappingExposure: 1.18,
    fogColor: SKY_PALETTE.horizon,
    fogNear: 600,
    fogFar: 2600,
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
    flakeClearcoat: true,
    dynamicReflections: true,
    parallaxMapping: true,
    leafTranslucency: true,
    waterRipples: true,
    heatHaze: true,
    godRays: true,
    motionBlur: true,
    cascadedShadows: true,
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
