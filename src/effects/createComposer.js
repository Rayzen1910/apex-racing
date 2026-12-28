import { HalfFloatType } from 'three'
import { EffectComposer, RenderPass, EffectPass, SMAAEffect, VignetteEffect } from 'postprocessing'
export function createComposer(renderer, scene, camera) {
  const composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType })
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(new EffectPass(camera, new SMAAEffect(), new VignetteEffect()))
  return composer
}
