import { HalfFloatType, Uniform, Vector2 } from 'three'
import {
  Effect,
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

// Lightweight Ultra-only screen-space Heat Haze, God Rays, and Speed-driven Edge Motion Blur.
// Zero cost on low/medium/high because this Effect is only instantiated inside ultraPass.
const ULTRA_CINEMATIC_FRAG = /* glsl */ `
uniform float uTime;
uniform float uHazeStrength;
uniform float uGodRayStrength;
uniform vec2 uSunUv;
uniform float uBlurStrength;

void mainUv(inout vec2 uv) {
  if (uHazeStrength > 0.0001) {
    // Keep thermal shimmer ultra-subtle and tightly focused on the distant asphalt horizon only.
    float band = smoothstep(0.40, 0.46, uv.y) * (1.0 - smoothstep(0.48, 0.55, uv.y));
    float centerMask = 1.0 - smoothstep(0.18, 0.42, abs(uv.x - 0.5));
    float waveX = sin(uv.y * 72.0 + uTime * 6.0) * 0.6 + cos(uv.y * 44.0 - uTime * 4.2) * 0.4;
    float waveY = sin(uv.x * 52.0 + uTime * 5.0) * 0.25;
    uv.x += waveX * uHazeStrength * band * centerMask;
    uv.y += waveY * uHazeStrength * band * centerMask * 0.35;
  }
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec4 color = inputColor;

  if (uBlurStrength > 0.0001) {
    // Radial edge motion blur keeping the center of the car razor sharp.
    vec2 center = vec2(0.5, 0.44);
    vec2 delta = uv - center;
    float edge = smoothstep(0.18, 0.72, length(delta));
    float amt = uBlurStrength * edge;
    if (amt > 0.0002) {
      vec3 acc = color.rgb * 0.40;
      acc += texture2D(inputBuffer, clamp(uv - delta * amt * 0.5, 0.0, 1.0)).rgb * 0.24;
      acc += texture2D(inputBuffer, clamp(uv - delta * amt, 0.0, 1.0)).rgb * 0.16;
      acc += texture2D(inputBuffer, clamp(uv + delta * amt * 0.5, 0.0, 1.0)).rgb * 0.12;
      acc += texture2D(inputBuffer, clamp(uv + delta * amt, 0.0, 1.0)).rgb * 0.08;
      color.rgb = acc;
    }
  }

  if (uGodRayStrength > 0.0001) {
    vec2 dir = (uSunUv - uv) * 0.045;
    vec2 sUv = uv;
    float glow = 0.0;
    float weight = 1.0;
    for (int i = 0; i < 6; i++) {
      sUv += dir;
      vec3 sCol = texture2D(inputBuffer, clamp(sUv, 0.0, 1.0)).rgb;
      float lum = dot(sCol, vec3(0.299, 0.587, 0.114));
      glow += smoothstep(0.72, 1.35, lum) * weight;
      weight *= 0.72;
    }
    float distFade = clamp(1.0 - length(uv - uSunUv) * 0.85, 0.0, 1.0);
    color.rgb += vec3(1.0, 0.90, 0.72) * (glow * uGodRayStrength * distFade * 0.06);
  }

  outputColor = color;
}
`

class UltraCinematicEffect extends Effect {
  constructor() {
    super('UltraCinematicEffect', ULTRA_CINEMATIC_FRAG, {
      uniforms: new Map([
        ['uTime', new Uniform(0)],
        ['uHazeStrength', new Uniform(0)],
        ['uGodRayStrength', new Uniform(0)],
        ['uSunUv', new Uniform(new Vector2(0.5, 0.72))],
        ['uBlurStrength', new Uniform(0)],
      ]),
    })
  }
}

export function computeMotionBlurStrength(kmh = 0, enabled = false) {
  if (!enabled) return 0
  const k = Math.max(0, Number(kmh) || 0)
  if (k <= 180) return 0
  // Sharper center / wider edges; stronger falloff past 180 km/h, capped at 0.05.
  return Math.min(1, (k - 180) / 120) * 0.048
}

export function createComposer(renderer, scene, camera, { qualityTier = 'medium' } = {}) {
  let preset = getQualityPreset(qualityTier)
  let composer = null
  let basePass = null
  let ultraPass = null
  let cinematicEffect = null
  let sizeW = innerWidth
  let sizeH = innerHeight

  const ensureUltraPass = () => {
    if (ultraPass || !composer) return ultraPass
    // Lazily allocate bloom, color grading, heat haze, god rays, and speed motion blur only for Ultra.
    cinematicEffect = new UltraCinematicEffect()
    ultraPass = new EffectPass(
      camera,
      cinematicEffect,
      new BloomEffect({ intensity: 0.28, luminanceThreshold: 0.94, luminanceSmoothing: 0.20, mipmapBlur: true }),
      new BrightnessContrastEffect({ brightness: 0.01, contrast: 0.10 }),
      new HueSaturationEffect({ hue: 0, saturation: 0.13 })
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
      new VignetteEffect({ darkness: 0.34, offset: 0.34 })
    )
    composer.addPass(basePass)
    if (preset.bloom || preset.colorGrading || preset.heatHaze || preset.godRays || preset.motionBlur) ensureUltraPass()
    composer.setSize(sizeW, sizeH)
    return composer
  }

  const syncPassFlags = () => {
    if (!composer) return
    if (basePass) basePass.enabled = Boolean(preset.smaa || preset.vignette)
    const needUltra = Boolean(preset.bloom || preset.colorGrading || preset.heatHaze || preset.godRays || preset.motionBlur)
    if (needUltra) {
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
    setFrameParams({ timeSec = 0, kmh = 0, sunAlign = 0, sunUvX = 0.5, sunUvY = 0.72 } = {}) {
      if (!cinematicEffect || !ultraPass?.enabled) return
      const u = cinematicEffect.uniforms
      u.get('uTime').value = Number(timeSec) || 0
      u.get('uHazeStrength').value = preset.heatHaze ? 0.00038 : 0.0
      const align = Math.max(0, Math.min(1, Number(sunAlign) || 0))
      u.get('uGodRayStrength').value = preset.godRays ? align * 0.85 : 0.0
      const sunUv = u.get('uSunUv').value
      sunUv.set(
        Number.isFinite(sunUvX) ? sunUvX : 0.5,
        Number.isFinite(sunUvY) ? sunUvY : 0.72
      )
      u.get('uBlurStrength').value = computeMotionBlurStrength(kmh, preset.motionBlur)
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
      cinematicEffect = null
    },
  }
}
