import { WebGLRenderer, PCFShadowMap } from 'three'
import { computeEffectivePixelRatio, getQualityPreset } from '../effects/qualityTiers.js'

export function createRenderer({ qualityTier = 'medium' } = {}) {
  const renderer = new WebGLRenderer({ powerPreference: 'high-performance', antialias: false, stencil: false, depth: false })
  renderer.shadowMap.type = PCFShadowMap
  const applyQuality = (tier) => {
    const preset = getQualityPreset(tier)
    renderer.setPixelRatio(computeEffectivePixelRatio(devicePixelRatio, preset.id))
    renderer.shadowMap.enabled = preset.shadows
  }
  applyQuality(qualityTier)
  renderer.setSize(innerWidth, innerHeight)
  renderer.applyQuality = applyQuality
  document.body.prepend(renderer.domElement)
  return renderer
}
