import { HalfFloatType } from 'three'
import { EffectComposer, RenderPass, EffectPass, SMAAEffect, VignetteEffect } from 'postprocessing'
import { getQualityPreset } from './qualityTiers.js'

export function createComposer(renderer, scene, camera, { qualityTier = 'medium' } = {}) {
  let preset = getQualityPreset(qualityTier)
  let composer = null
  let sizeW = innerWidth
  let sizeH = innerHeight

  const ensureComposer = () => {
    if (composer) return composer
    composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType })
    composer.addPass(new RenderPass(scene, camera))
    composer.addPass(new EffectPass(camera, new SMAAEffect(), new VignetteEffect()))
    composer.setSize(sizeW, sizeH)
    return composer
  }

  if (preset.useComposer) ensureComposer()

  return {
    get preset() { return preset },
    setQuality(tier) {
      preset = getQualityPreset(tier)
      if (preset.useComposer) ensureComposer()
    },
    setSize(w, h) {
      sizeW = w
      sizeH = h
      if (composer) composer.setSize(w, h)
    },
    render(dt) {
      if (preset.useComposer) ensureComposer().render(dt)
      else renderer.render(scene, camera)
    },
    dispose() {
      composer?.dispose?.()
      composer = null
    },
  }
}
