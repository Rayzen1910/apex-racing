import { WebGLRenderer, PCFShadowMap, ACESFilmicToneMapping } from 'three'
import { computeEffectivePixelRatio, getQualityPreset } from '../effects/qualityTiers.js'

export function createRenderer({ qualityTier = 'medium', onContextLost, onContextRestored } = {}) {
  const renderer = new WebGLRenderer({ powerPreference: 'high-performance', antialias: false, stencil: false, depth: false })
  renderer.shadowMap.type = PCFShadowMap
  renderer.toneMapping = ACESFilmicToneMapping
  let activeTier = qualityTier
  const applyQuality = (tier) => {
    activeTier = tier
    const preset = getQualityPreset(tier)
    renderer.setPixelRatio(computeEffectivePixelRatio(devicePixelRatio, preset.id))
    renderer.shadowMap.enabled = preset.shadows
    renderer.toneMappingExposure = preset.toneMappingExposure
  }
  applyQuality(qualityTier)
  renderer.setSize(innerWidth, innerHeight)
  renderer.applyQuality = applyQuality

  const handleContextLost = (event) => {
    event.preventDefault()
    if (typeof onContextLost === 'function') onContextLost(event)
  }
  const handleContextRestored = (event) => {
    applyQuality(activeTier)
    renderer.setSize(innerWidth, innerHeight)
    if (typeof onContextRestored === 'function') onContextRestored(event)
  }
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false)
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false)
  renderer.disposeContextListeners = () => {
    renderer.domElement.removeEventListener('webglcontextlost', handleContextLost, false)
    renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored, false)
  }

  document.body.prepend(renderer.domElement)
  return renderer
}
