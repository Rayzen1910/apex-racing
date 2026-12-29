import { HalfFloatType } from 'three'
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  SMAAEffect,
  VignetteEffect,
  BloomEffect,
  BrightnessContrastEffect,
  HueSaturationEffect,
} from 'postprocessing'
import { getQualityPreset } from './qualityTiers.js'

export function createComposer(renderer, scene, camera, { qualityTier = 'medium' } = {}) {
  let preset = getQualityPreset(qualityTier)
  let composer = null
  let basePass = null
  let ultraPass = null
  let sizeW = innerWidth
  let sizeH = innerHeight

  const ensureUltraPass = () => {
    if (ultraPass || !composer) return ultraPass
    // Lazily allocate bloom + color grading targets only when Ultra tier is actually selected.
    ultraPass = new EffectPass(
      camera,
      new BloomEffect({ intensity: 0.28, luminanceThreshold: 0.92, luminanceSmoothing: 0.18, mipmapBlur: true }),
      new BrightnessContrastEffect({ brightness: 0.015, contrast: 0.055 }),
      new HueSaturationEffect({ hue: 0, saturation: 0.07 })
    )
    composer.addPass(ultraPass)
    return ultraPass
  }

  const ensureComposer = () => {
    if (composer) return composer
    composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType })
    composer.addPass(new RenderPass(scene, camera))
    basePass = new EffectPass(
      camera,
      new SMAAEffect(),
      new VignetteEffect({ darkness: 0.36, offset: 0.32 })
    )
    composer.addPass(basePass)
    if (preset.bloom || preset.colorGrading) ensureUltraPass()
    composer.setSize(sizeW, sizeH)
    return composer
  }

  const syncPassFlags = () => {
    if (!composer) return
    if (basePass) basePass.enabled = Boolean(preset.smaa || preset.vignette)
    if (preset.bloom || preset.colorGrading) {
      ensureUltraPass().enabled = true
    } else if (ultraPass) {
      ultraPass.enabled = false
    }
  }

  if (preset.useComposer) ensureComposer()

  return {
    get preset() { return preset },
    setQuality(tier) {
      preset = getQualityPreset(tier)
      if (preset.useComposer) {
        ensureComposer()
        syncPassFlags()
      }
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
      basePass = null
      ultraPass = null
    },
  }
}
