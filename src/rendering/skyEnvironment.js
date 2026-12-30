// Lightweight procedural sky gradient dome + static PMREMGenerator environment map.
// Zero external HDRI downloads and zero per-frame dynamic cubemap cost.
import {
  SphereGeometry,
  ShaderMaterial,
  Mesh,
  BackSide,
  Color,
  Vector3,
  Scene,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  CanvasTexture,
  Sprite,
  SpriteMaterial,
  AdditiveBlending,
} from 'three'

export const SKY_PALETTE = Object.freeze({
  // Golden-hour broadcast sky: muted blue-gray zenith, pale yellow mid,
  // cream-amber horizon. Horizon doubles as fog color.
  zenith: 0x5b6b7a,
  mid: 0xf0e6a6,
  horizon: 0xe9cf9b,
  ground: 0x3b4d3f,
  sun: 0xfff0d8,
})

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uGround;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.03 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 sunD = normalize(uSunDir);
    float h = clamp(dir.y, -1.0, 1.0);
    vec3 col;
    if (h >= 0.0) {
      vec3 lowBlend = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
      col = mix(lowBlend, uZenith, smoothstep(0.24, 0.85, h));
    } else {
      col = mix(uHorizon, uGround, smoothstep(0.0, -0.35, h));
    }

    float sunDot = max(dot(dir, sunD), 0.0);
    col += uSunColor * (pow(sunDot, 220.0) * 0.85 + pow(sunDot, 18.0) * 0.14);

    // Subtle warm horizon scattering band near the waterline / hills.
    float band = exp(-abs(h) * 7.5);
    col = mix(col, mix(uHorizon, uSunColor, 0.22), band * 0.22 * (0.6 + 0.4 * sunDot));

    // Layered procedural 2D fBM clouds with slow wind drift.
    if (h > 0.03) {
      vec2 drift = vec2(uTime * 0.012, uTime * 0.005);
      vec2 cloudUv = dir.xz / (h + 0.16);
      float c1 = fbm(cloudUv * 0.72 + vec2(2.4, -1.7) + drift);
      float c2 = fbm(cloudUv * 1.48 - vec2(4.2, 3.1) - drift * 0.65);
      float density = smoothstep(0.47, 0.78, c1 * 0.74 + c2 * 0.26);
      float horizonFade = smoothstep(0.03, 0.22, h) * smoothstep(0.95, 0.35, h);
      density *= horizonFade * 0.72;
      float silver = pow(sunDot, 6.0) * 0.38;
      vec3 cloudShadow = mix(vec3(0.68, 0.75, 0.84), uHorizon, 0.35);
      vec3 cloudLit = mix(vec3(0.96, 0.96, 0.98), uSunColor, 0.28 + silver);
      float shade = clamp(fbm(cloudUv * 0.72 + sunD.xz * 0.12 + vec2(2.4, -1.7) + drift), 0.0, 1.0);
      vec3 cloudCol = mix(cloudLit, cloudShadow, smoothstep(0.35, 0.75, shade));
      col = mix(col, cloudCol, density);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`

export function createSkyDome({ radius = 820, sunDirection = [28, 24, -32], palette = SKY_PALETTE } = {}) {
  const geometry = new SphereGeometry(radius, 24, 14)
  const sunDir = new Vector3(sunDirection[0], sunDirection[1], sunDirection[2]).normalize()
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new Color(palette.zenith) },
      uMid: { value: new Color(palette.mid) },
      uHorizon: { value: new Color(palette.horizon) },
      uGround: { value: new Color(palette.ground) },
      uSunColor: { value: new Color(palette.sun) },
      uSunDir: { value: sunDir },
      uTime: { value: 0 },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = -10

  return {
    mesh,
    update(timeSec) {
      material.uniforms.uTime.value = timeSec
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

export function createProceduralEnvMap(renderer, { palette = SKY_PALETTE } = {}) {
  const envScene = new Scene()
  const dome = createSkyDome({ radius: 20, palette })
  envScene.add(dome.mesh)

  // Soft overhead sky-card highlights so car clearcoat picks up crisp motorsport reflections
  const panelGeo = new PlaneGeometry(12, 6)
  const sunPanelMat = new MeshBasicMaterial({ color: 0xfff8e7 })
  const sunPanel = new Mesh(panelGeo, sunPanelMat)
  sunPanel.position.set(6, 12, -5)
  sunPanel.lookAt(0, 0, 0)
  envScene.add(sunPanel)

  const fillPanelMat = new MeshBasicMaterial({ color: 0xdbeeff })
  const fillPanel = new Mesh(panelGeo, fillPanelMat)
  fillPanel.position.set(-8, 7, 8)
  fillPanel.lookAt(0, 0, 0)
  envScene.add(fillPanel)

  const pmrem = new PMREMGenerator(renderer)
  const renderTarget = pmrem.fromScene(envScene, 0.035)

  // Immediate cleanup of temporary bake resources
  dome.dispose()
  panelGeo.dispose()
  sunPanelMat.dispose()
  fillPanelMat.dispose()
  pmrem.dispose()

  return {
    texture: renderTarget.texture,
    dispose() {
      renderTarget.dispose()
    },
  }
}

// Lightweight additive sun glare sprite aligned to the directional sun (Ultra tier only).
export function createSunGlareSprite({ sunDirection = [28, 24, -32], distance = 680, scale = 190 } = {}) {
  let texture = null
  if (typeof document !== 'undefined') {
    const size = 128
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const half = size * 0.5
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half)
      grad.addColorStop(0, 'rgba(255,250,224,0.85)')
      grad.addColorStop(0.22, 'rgba(255,235,180,0.38)')
      grad.addColorStop(0.55, 'rgba(255,215,150,0.08)')
      grad.addColorStop(1, 'rgba(255,215,150,0.0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, size, size)
      texture = new CanvasTexture(canvas)
      texture.needsUpdate = true
    }
  }
  const material = new SpriteMaterial({
    map: texture ?? undefined,
    color: 0xfff3cf,
    transparent: true,
    opacity: 0.55,
    blending: AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    fog: false,
  })
  const sprite = new Sprite(material)
  const dir = new Vector3(sunDirection[0], sunDirection[1], sunDirection[2]).normalize()
  sprite.position.copy(dir).multiplyScalar(distance)
  sprite.scale.set(scale, scale, 1)
  sprite.frustumCulled = false
  sprite.visible = false

  return {
    sprite,
    setVisible(visible) {
      sprite.visible = Boolean(visible)
    },
    dispose() {
      sprite.parent?.remove(sprite)
      material.dispose()
      texture?.dispose?.()
    },
  }
}
