import { WebGLRenderer, PCFSoftShadowMap, ACESFilmicToneMapping } from 'three'
import { computeEffectivePixelRatio, getQualityPreset } from '../effects/qualityTiers.js'

export function createRenderer({ qualityTier = 'medium', onContextLost, onContextRestored } = {}) {
  const renderer = new WebGLRenderer({ powerPreference: 'high-performance', antialias: false, stencil: false, depth: true })
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.toneMapping = ACESFilmicToneMapping
  let activeTier = qualityTier
  const applyQuality = (tier) => {
    activeTier = tier
    const preset = getQualityPreset(tier)
    renderer.setPixelRatio(computeEffectivePixelRatio(devicePixelRatio, preset.id))
    const prevShadows = renderer.shadowMap.enabled
    renderer.shadowMap.enabled = preset.shadows
    if (preset.shadows && !prevShadows) renderer.shadowMap.needsUpdate = true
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
