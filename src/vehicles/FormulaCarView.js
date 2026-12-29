// Procedural Formula-style car view with shared geometries, carbon-fiber & livery
// CanvasTextures, tier-gated clearcoat metallic paint, and real-time shadow support.
import {
  Group,
  Mesh,
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  PlaneGeometry,
  RingGeometry,
  Shape,
  SphereGeometry,
  TubeGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  CatmullRomCurve3,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MeshBasicMaterial,
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
  NoColorSpace,
  Vector2,
  Vector3,
} from 'three'
import { getQualityPreset } from '../effects/qualityTiers.js'

export const COMPOUND_HEX = Object.freeze({
  soft: '#e1062c',
  medium: '#facc15',
  hard: '#f1f5f9',
})

// Broadcast T-cam color coding: lead car per team = black, second car = bright yellow.
export const TCAM_HEX = Object.freeze({
  LEAD: 0x0f172a,
  SECOND: 0xfacc15,
})

// Pure helper resolving T-cam color by team car index (0 = lead black, 1+ = second yellow).
export function resolveTCamColor(liveryOrOptions = null, options = null) {
  const teamCarIndex = options?.teamCarIndex ?? liveryOrOptions?.teamCarIndex
  if (teamCarIndex !== undefined && teamCarIndex !== null && Number.isFinite(Number(teamCarIndex))) {
    return Number(teamCarIndex) >= 1 ? TCAM_HEX.SECOND : TCAM_HEX.LEAD
  }
  if (options?.isSecondCar === true || liveryOrOptions?.isSecondCar === true) {
    return TCAM_HEX.SECOND
  }
  return TCAM_HEX.LEAD
}

// Pure helper for reactive brake light & disc glow intensities (unit-testable).
export function computeBrakeLightState(brake = 0, speed = 0, brakeGlowEnabled = false, out = null) {
  const b = Math.max(0, Math.min(1, Number(brake) || 0))
  const s = Math.max(0, Number(speed) || 0)
  const target = out ?? { lightIntensity: 0, glowIntensity: 0 }
  target.lightIntensity = b > 0.1 ? 1.8 + b * 2.2 : 0.0
  target.glowIntensity = (brakeGlowEnabled && b > 0.35 && s > 10)
    ? Math.min(1, (b - 0.35) / 0.65) * Math.min(1, s / 45) * 2.4
    : 0.0
  return target
}

// Game-tuning 2026-style Active Aero flap angles (radians around X) & rates.
export const ACTIVE_AERO_CONFIG = Object.freeze({
  minSpeedMs: 36,           // m/s (~130 km/h) begin flattening on straights
  fullSpeedMs: 68,          // m/s (~245 km/h) fully flat X-mode
  maxSteerCorner: 0.22,     // abs steer above which flaps snap closed
  brakeCloseThreshold: 0.08,
  smoothOpenRate: 6.5,      // 1/s smooth open transition
  snapCloseRate: 18.0,      // 1/s snappy close under braking / high-steer
  rearClosedX: 0.44,
  rearOpenX: 0.04,
  front1ClosedX: 0.22,
  front1OpenX: 0.06,
  front2ClosedX: 0.36,
  front2OpenX: 0.08,
})

// Pure helper returning desired active-aero openness in [0, 1] (0 = closed, 1 = flat).
export function computeActiveAeroTarget(carState = null, fxState = null, cfg = ACTIVE_AERO_CONFIG) {
  if (!carState) return 0
  const speed = Math.max(0, Number(carState.speed) || 0)
  const brake = Math.max(0, Math.min(1, Number(carState.brake) || 0))
  const steer = Math.abs(Number(carState.steer) || 0)
  const damageStage = fxState?.damageStage || 'healthy'
  if (damageStage === 'exploded' || brake > cfg.brakeCloseThreshold || steer > cfg.maxSteerCorner) {
    return 0
  }
  if (fxState?.overtakeActive && speed >= 15) return 1
  if (speed <= cfg.minSpeedMs) return 0
  return Math.min(1, (speed - cfg.minSpeedMs) / Math.max(1e-3, cfg.fullSpeedMs - cfg.minSpeedMs))
}

// Pure helper stepping flap openness smoothly open and snapping closed rapidly.
export function stepActiveAero(currentOpen, targetOpen, dt, cfg = ACTIVE_AERO_CONFIG) {
  const cur = Math.max(0, Math.min(1, Number(currentOpen) || 0))
  const tgt = Math.max(0, Math.min(1, Number(targetOpen) || 0))
  const step = Math.max(0, Number(dt) || 0)
  const rate = tgt < cur ? cfg.snapCloseRate : cfg.smoothOpenRate
  const maxDelta = rate * step
  if (tgt > cur) return Math.min(tgt, cur + maxDelta)
  return Math.max(tgt, cur - maxDelta)
}

// Pure helper for 4-6 Hz rear rain/harvest/hazard LED flash (unit-testable, zero alloc).
export function computeRearLedState({
  brake = 0,
  harvesting = false,
  damageStage = 'healthy',
  phaseSec = 0,
} = {}, out = null) {
  const target = out ?? { intensity: 0, critical: false, blinkHz: 0 }
  const b = Math.max(0, Math.min(1, Number(brake) || 0))
  const isCritical = damageStage === 'fire' || damageStage === 'exploded'
  const isDamaged = damageStage === 'smoke'
  const t = Number(phaseSec) || 0
  if (isCritical) {
    const hz = 6.0
    const on = ((t * hz) % 1 + 1) % 1 < 0.5
    target.intensity = on ? 4.4 : 0.35
    target.critical = true
    target.blinkHz = hz
  } else if (b > 0.1) {
    const hz = 5.0
    const on = ((t * hz) % 1 + 1) % 1 < 0.5
    target.intensity = on ? (2.6 + b * 1.8) : 0.45
    target.critical = false
    target.blinkHz = hz
  } else if (harvesting) {
    const hz = 4.5
    const on = ((t * hz) % 1 + 1) % 1 < 0.5
    target.intensity = on ? 3.6 : 0.25
    target.critical = false
    target.blinkHz = hz
  } else if (isDamaged) {
    target.intensity = 0.85
    target.critical = false
    target.blinkHz = 0
  } else {
    target.intensity = 0.0
    target.critical = false
    target.blinkHz = 0
  }
  return target
}

function toCssHex(color, fallback = '#d7263d') {
  if (typeof color === 'string') return color
  if (typeof color === 'number' && Number.isFinite(color)) {
    return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`
  }
  return fallback
}

function superPow(v, exp) {
  const s = v < 0 ? -1 : 1
  return s * Math.pow(Math.abs(v), exp)
}

// Build a watertight, outward-CCW lofted BufferGeometry along +Z from cross-section stations.
function createLoftedGeometry(stations, segments = 12) {
  const n = stations.length
  const positions = []
  const uvs = []
  const indices = []

  const zMin = stations[0].z
  const zMax = stations[n - 1].z
  const zSpan = Math.max(1e-5, zMax - zMin)

  for (let i = 0; i < n; i++) {
    const st = stations[i]
    const cx = st.cx ?? 0
    const cy = st.cy ?? 0
    const rx = Math.max(0.005, st.rx)
    const ry = Math.max(0.005, st.ry)
    const exp = st.exp ?? 1.0
    const undercut = st.undercut ?? 0
    const undercutSide = st.undercutSide ?? 0 // +1 right-facing outer, -1 left-facing outer
    const v = (st.z - zMin) / zSpan

    for (let k = 0; k <= segments; k++) {
      const u = k / segments
      const theta = u * Math.PI * 2
      const ct = Math.cos(theta)
      const stSin = Math.sin(theta)
      let lx = superPow(ct, exp) * rx
      let ly = superPow(stSin, exp) * ry

      // Sculpted lower outer undercut channel (sidepods).
      if (undercut > 0 && stSin < 0) {
        const lowerAmt = -stSin
        const outerBias = undercutSide !== 0
          ? Math.max(0, ct * undercutSide * 0.75 + 0.35)
          : 1.0
        const pinch = Math.sin(lowerAmt * Math.PI) * outerBias * undercut
        lx -= (undercutSide !== 0 ? undercutSide : (ct >= 0 ? 1 : -1)) * pinch * rx * 0.55
        ly += pinch * ry * 0.16
      }

      positions.push(cx + lx, cy + ly, st.z)
      uvs.push(u, v)
    }
  }

  const stride = segments + 1
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < segments; k++) {
      const a = i * stride + k
      const b = a + 1
      const d = (i + 1) * stride + k
      const c = d + 1
      indices.push(a, b, c, a, c, d)
    }
  }

  // Watertight back cap (i=0, normal -Z) and front cap (i=n-1, normal +Z).
  const backCenter = positions.length / 3
  positions.push(stations[0].cx ?? 0, stations[0].cy ?? 0, stations[0].z)
  uvs.push(0.5, 0)
  for (let k = 0; k < segments; k++) {
    indices.push(backCenter, k + 1, k)
  }

  const lastRow = (n - 1) * stride
  const frontCenter = positions.length / 3
  positions.push(stations[n - 1].cx ?? 0, stations[n - 1].cy ?? 0, stations[n - 1].z)
  uvs.push(0.5, 1)
  for (let k = 0; k < segments; k++) {
    indices.push(frontCenter, lastRow + k, lastRow + k + 1)
  }

  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

function makeSidepodGeo(side) {
  // side = +1 (left, +X) or -1 (right, -X)
  return createLoftedGeometry([
    { z: -1.30, cx: side * 0.24, cy: 0.04, rx: 0.095, ry: 0.095, exp: 0.9, undercut: 0.0 },
    { z: -0.92, cx: side * 0.35, cy: 0.065, rx: 0.165, ry: 0.135, exp: 0.85, undercut: 0.35, undercutSide: side },
    { z: -0.45, cx: side * 0.455, cy: 0.095, rx: 0.215, ry: 0.16, exp: 0.78, undercut: 0.52, undercutSide: side },
    { z: 0.08, cx: side * 0.47, cy: 0.105, rx: 0.225, ry: 0.162, exp: 0.75, undercut: 0.58, undercutSide: side },
    { z: 0.42, cx: side * 0.455, cy: 0.122, rx: 0.215, ry: 0.145, exp: 0.72, undercut: 0.42, undercutSide: side },
    { z: 0.54, cx: side * 0.445, cy: 0.138, rx: 0.195, ry: 0.112, exp: 0.78, undercut: 0.18, undercutSide: side },
  ], 14)
}

function makeWingEndplateGeo(isRear) {
  const shape = new Shape()
  if (isRear) {
    shape.moveTo(-0.24, -0.34)
    shape.lineTo(0.16, -0.34)
    shape.quadraticCurveTo(0.28, -0.22, 0.28, 0.05)
    shape.lineTo(0.24, 0.24)
    shape.quadraticCurveTo(0.12, 0.34, -0.18, 0.34)
    shape.quadraticCurveTo(-0.28, 0.30, -0.30, 0.04)
    shape.quadraticCurveTo(-0.30, -0.22, -0.24, -0.34)
  } else {
    shape.moveTo(-0.26, -0.11)
    shape.lineTo(0.22, -0.11)
    shape.quadraticCurveTo(0.30, -0.09, 0.28, 0.02)
    shape.quadraticCurveTo(0.22, 0.14, 0.05, 0.16)
    shape.quadraticCurveTo(-0.18, 0.18, -0.28, 0.08)
    shape.quadraticCurveTo(-0.30, -0.04, -0.26, -0.11)
  }
  const geo = new ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 10,
  })
  geo.center()
  // Map shape +X -> world +Z (front), shape -X -> world -Z (rear), depth -> world X
  geo.rotateY(-Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

function makeSharkFinGeo() {
  const shape = new Shape()
  shape.moveTo(-0.92, -0.04)
  shape.lineTo(0.62, -0.06)
  shape.lineTo(0.62, 0.25)
  shape.quadraticCurveTo(0.22, 0.24, -0.24, 0.17)
  shape.quadraticCurveTo(-0.68, 0.11, -0.92, 0.06)
  shape.closePath()
  const geo = new ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 8,
  })
  geo.center()
  geo.rotateY(-Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

function makeFloorGeo() {
  // Shape in XY, then rotateX(-PI/2) so shape +Y maps to world -Z (rear), -Y to +Z (front).
  const shape = new Shape()
  shape.moveTo(-0.42, -1.08) // front-right splitter corner (+Z)
  shape.lineTo(0.42, -1.08)  // front-left
  shape.quadraticCurveTo(0.64, -0.82, 0.72, -0.45)
  shape.lineTo(0.72, 0.72)
  shape.quadraticCurveTo(0.70, 1.05, 0.54, 1.24)
  shape.lineTo(0.50, 1.56)   // rear-left ahead of tyre
  shape.lineTo(-0.50, 1.56)
  shape.lineTo(-0.54, 1.24)
  shape.quadraticCurveTo(-0.70, 1.05, -0.72, 0.72)
  shape.lineTo(-0.72, -0.45)
  shape.quadraticCurveTo(-0.64, -0.82, -0.42, -1.08)
  const geo = new ExtrudeGeometry(shape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.01,
    bevelSegments: 1,
    curveSegments: 8,
  })
  geo.rotateX(-Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

function makeFrontMainplaneGeo() {
  // Swept Formula front wing planform.
  const shape = new Shape()
  shape.moveTo(-0.95, 0.16)
  shape.quadraticCurveTo(0, 0.24, 0.95, 0.16)
  shape.lineTo(0.95, -0.10)
  shape.quadraticCurveTo(0, -0.26, -0.95, -0.10)
  shape.closePath()
  const geo = new ExtrudeGeometry(shape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 1,
    curveSegments: 10,
  })
  geo.rotateX(-Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

function makeSlickTyreGeo(radius) {
  // Unit width = 1 along X (scaled by front/rear width per wheel) with rounded slick shoulders.
  const rInner = radius * 0.56
  const rShoulder = radius * 0.945
  const profile = [
    new Vector2(rInner, -0.46),
    new Vector2(radius * 0.76, -0.50),
    new Vector2(rShoulder, -0.475),
    new Vector2(radius, -0.37),
    new Vector2(radius, 0.37),
    new Vector2(rShoulder, 0.475),
    new Vector2(radius * 0.76, 0.50),
    new Vector2(rInner, 0.46),
    new Vector2(rInner, -0.46),
  ]
  const geo = new LatheGeometry(profile, 24)
  geo.rotateZ(Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

function createContactShadowTexture() {
  if (typeof document === 'undefined') return null
  const w = 128
  const h = 256
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  ctx.translate(w * 0.5, h * 0.5)
  ctx.scale(1, h / w)
  const grad = ctx.createRadialGradient(0, 0, w * 0.12, 0, 0, w * 0.5)
  grad.addColorStop(0, 'rgba(0,0,0,0.52)')
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)')
  grad.addColorStop(1, 'rgba(0,0,0,0.0)')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(0, 0, w * 0.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  const tex = new CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

function createCarbonFiberTextures() {
  if (typeof document === 'undefined') return null
  const size = 128
  const colorCanvas = document.createElement('canvas')
  const bumpCanvas = document.createElement('canvas')
  colorCanvas.width = bumpCanvas.width = size
  colorCanvas.height = bumpCanvas.height = size
  const cCtx = colorCanvas.getContext('2d')
  const bCtx = bumpCanvas.getContext('2d')
  if (!cCtx || !bCtx) return null

  cCtx.fillStyle = '#14181f'
  cCtx.fillRect(0, 0, size, size)
  bCtx.fillStyle = '#707070'
  bCtx.fillRect(0, 0, size, size)

  const cell = 8
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const gx = (x / cell) | 0
      const gy = (y / cell) | 0
      const bright = ((gx + gy) % 4) < 2
      cCtx.fillStyle = bright ? '#262d38' : '#151921'
      cCtx.fillRect(x, y, cell - 1, cell - 1)
      cCtx.fillStyle = bright ? '#323b49' : '#0f1319'
      cCtx.fillRect(x + 1, y + 1, cell - 3, 2)

      bCtx.fillStyle = bright ? '#b8b8b8' : '#4a4a4a'
      bCtx.fillRect(x, y, cell - 1, cell - 1)
    }
  }

  const map = new CanvasTexture(colorCanvas)
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(4, 4)
  map.colorSpace = SRGBColorSpace
  map.needsUpdate = true

  const bumpMap = new CanvasTexture(bumpCanvas)
  bumpMap.wrapS = bumpMap.wrapT = RepeatWrapping
  bumpMap.repeat.set(4, 4)
  bumpMap.colorSpace = NoColorSpace
  bumpMap.needsUpdate = true

  return { map, bumpMap }
}

function createTyreSidewallTexture(compoundHex) {
  if (typeof document === 'undefined') return null
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const c = size * 0.5
  ctx.clearRect(0, 0, size, size)
  // Matte dark sidewall backdrop ring
  ctx.beginPath()
  ctx.arc(c, c, size * 0.49, 0, Math.PI * 2)
  ctx.arc(c, c, size * 0.27, 0, Math.PI * 2, true)
  ctx.fillStyle = '#1d2128'
  ctx.fill()

  // Crisp compound stripe ring (soft red / medium yellow / hard white)
  ctx.strokeStyle = compoundHex
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.arc(c, c, size * 0.39, 0, Math.PI * 2)
  ctx.stroke()

  // Subtle broken inner aero sidewall arc segments so rotation pops clearly
  ctx.strokeStyle = 'rgba(243,245,248,0.28)'
  ctx.lineWidth = 3
  for (let i = 0; i < 4; i++) {
    const start = i * (Math.PI * 0.5) + 0.16
    ctx.beginPath()
    ctx.arc(c, c, size * 0.325, start, start + 0.58)
    ctx.stroke()
  }

  // Fictional sidewall branding ticks
  ctx.save()
  ctx.translate(c, c)
  ctx.fillStyle = compoundHex
  ctx.font = 'bold 14px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i < 2; i++) {
    ctx.save()
    ctx.rotate(i * Math.PI)
    ctx.fillText('APEX GRIP', 0, -size * 0.445)
    ctx.restore()
  }
  ctx.restore()

  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createRimCoverTexture() {
  if (typeof document === 'undefined') return null
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const c = size * 0.5
  ctx.fillStyle = '#171b22'
  ctx.beginPath()
  ctx.arc(c, c, c, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#333b48'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.arc(c, c, c * 0.86, 0, Math.PI * 2)
  ctx.stroke()

  // Aero wheel cover radial vane slots
  for (let i = 0; i < 6; i++) {
    ctx.save()
    ctx.translate(c, c)
    ctx.rotate((i * Math.PI * 2) / 6)
    ctx.fillStyle = '#0c0f14'
    ctx.fillRect(-4, c * 0.32, 8, c * 0.46)
    ctx.fillStyle = '#475569'
    ctx.fillRect(5, c * 0.34, 3, c * 0.42)
    ctx.restore()
  }
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createNumberDecalTexture(number, code, primaryColor, accentColor) {
  if (typeof document === 'undefined') return null
  const w = 256
  const h = 128
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.clearRect(0, 0, w, h)
  const pHex = toCssHex(primaryColor, '#d7263d')
  const aHex = toCssHex(accentColor, '#f2f2f2')

  // Slanted livery flash stripe
  ctx.fillStyle = aHex
  ctx.beginPath()
  ctx.moveTo(16, h - 10)
  ctx.lineTo(w - 52, h - 10)
  ctx.lineTo(w - 20, 12)
  ctx.lineTo(48, 12)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = pHex
  ctx.beginPath()
  ctx.moveTo(26, h - 16)
  ctx.lineTo(w - 60, h - 16)
  ctx.lineTo(w - 32, 18)
  ctx.lineTo(54, 18)
  ctx.closePath()
  ctx.fill()

  // Crisp high-contrast racing number
  const numStr = String(number ?? 1)
  ctx.font = '900 76px "Barlow Condensed", "Arial Narrow", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 8
  ctx.strokeStyle = '#0e1116'
  ctx.strokeText(numStr, w * 0.46, h * 0.54)
  ctx.fillStyle = '#f8fafc'
  ctx.fillText(numStr, w * 0.46, h * 0.54)

  if (code) {
    ctx.font = '700 22px ui-monospace, monospace'
    ctx.fillStyle = aHex
    ctx.fillText(String(code).toUpperCase().slice(0, 3), w * 0.78, h * 0.52)
  }

  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

// Module-level shared procedural geometries and base textures (ref-counted across all cars).
let sharedCache = null

function acquireSharedAssets(cfg) {
  const wheelRadius = cfg.wheelRadius
  if (sharedCache && sharedCache.wheelRadius === wheelRadius) {
    sharedCache.refs++
    return sharedCache
  }
  if (sharedCache) {
    // Safety fallback if a test requests a different wheelRadius concurrently.
    const tmp = buildSharedAssets(wheelRadius)
    tmp.unmanaged = true
    return tmp
  }
  sharedCache = buildSharedAssets(wheelRadius)
  sharedCache.refs = 1
  return sharedCache
}

function releaseSharedAssets(assets) {
  if (!assets) return
  if (assets.unmanaged) {
    disposeSharedAssets(assets)
    return
  }
  assets.refs--
  if (assets.refs <= 0) {
    disposeSharedAssets(assets)
    if (sharedCache === assets) sharedCache = null
  }
}

function disposeSharedAssets(assets) {
  for (const g of assets.geometries) g.dispose()
  for (const t of assets.textures) t.dispose()
  assets.geometries.length = 0
  assets.textures.length = 0
}

function buildSharedAssets(wheelRadius) {
  const geometries = []
  const textures = []
  const geo = (g) => { geometries.push(g); return g }
  const tex = (t) => { if (t) textures.push(t); return t }

  const haloCurve = new CatmullRomCurve3([
    new Vector3(-0.265, 0.285, -0.14),
    new Vector3(-0.295, 0.425, 0.14),
    new Vector3(-0.215, 0.462, 0.47),
    new Vector3(0.0, 0.462, 0.66),
    new Vector3(0.215, 0.462, 0.47),
    new Vector3(0.295, 0.425, 0.14),
    new Vector3(0.265, 0.285, -0.14),
  ])
  const haloPillarCurve = new CatmullRomCurve3([
    new Vector3(0.0, 0.462, 0.66),
    new Vector3(0.0, 0.355, 0.725),
    new Vector3(0.0, 0.215, 0.78),
  ])

  const carbon = createCarbonFiberTextures()
  if (carbon) {
    textures.push(carbon.map, carbon.bumpMap)
  }

  const compoundTextures = {
    soft: tex(createTyreSidewallTexture(COMPOUND_HEX.soft)),
    medium: tex(createTyreSidewallTexture(COMPOUND_HEX.medium)),
    hard: tex(createTyreSidewallTexture(COMPOUND_HEX.hard)),
  }

  return {
    wheelRadius,
    refs: 0,
    unmanaged: false,
    geometries,
    textures,
    geos: {
      nose: geo(createLoftedGeometry([
        { z: 0.46, cx: 0, cy: 0.105, rx: 0.255, ry: 0.19, exp: 0.78 },
        { z: 0.96, cx: 0, cy: 0.095, rx: 0.225, ry: 0.155, exp: 0.8 },
        { z: 1.56, cx: 0, cy: 0.058, rx: 0.175, ry: 0.118, exp: 0.82 },
        { z: 2.12, cx: 0, cy: 0.022, rx: 0.132, ry: 0.084, exp: 0.85 },
        { z: 2.48, cx: 0, cy: -0.012, rx: 0.098, ry: 0.058, exp: 0.9 },
        { z: 2.66, cx: 0, cy: -0.032, rx: 0.055, ry: 0.034, exp: 0.95 },
      ], 14)),
      monocoque: geo(createLoftedGeometry([
        { z: -0.34, cx: 0, cy: 0.13, rx: 0.295, ry: 0.24, exp: 0.76 },
        { z: -0.02, cx: 0, cy: 0.095, rx: 0.315, ry: 0.20, exp: 0.74 },
        { z: 0.28, cx: 0, cy: 0.105, rx: 0.295, ry: 0.195, exp: 0.76 },
        { z: 0.56, cx: 0, cy: 0.108, rx: 0.258, ry: 0.192, exp: 0.78 },
      ], 14)),
      sidepodL: geo(makeSidepodGeo(1)),
      sidepodR: geo(makeSidepodGeo(-1)),
      intakeHole: geo(new BoxGeometry(0.32, 0.155, 0.06)),
      intakeBrow: geo(new BoxGeometry(0.39, 0.032, 0.16)),
      engineCover: geo(createLoftedGeometry([
        { z: -1.82, cx: 0, cy: 0.15, rx: 0.095, ry: 0.10, exp: 0.9 },
        { z: -1.36, cx: 0, cy: 0.21, rx: 0.165, ry: 0.175, exp: 0.86 },
        { z: -0.82, cx: 0, cy: 0.28, rx: 0.235, ry: 0.245, exp: 0.82 },
        { z: -0.36, cx: 0, cy: 0.34, rx: 0.248, ry: 0.285, exp: 0.82 },
        { z: -0.20, cx: 0, cy: 0.36, rx: 0.195, ry: 0.265, exp: 0.84 },
      ], 14)),
      airbox: geo(createLoftedGeometry([
        { z: -0.52, cx: 0, cy: 0.58, rx: 0.155, ry: 0.14, exp: 0.9 },
        { z: -0.26, cx: 0, cy: 0.60, rx: 0.135, ry: 0.125, exp: 0.92 },
        { z: -0.14, cx: 0, cy: 0.60, rx: 0.108, ry: 0.10, exp: 0.95 },
      ], 12)),
      airboxHole: geo(new CylinderGeometry(0.072, 0.078, 0.08, 12).rotateX(Math.PI / 2)),
      tCamPylon: geo(new BoxGeometry(0.032, 0.14, 0.07)),
      tCamPod: geo(new BoxGeometry(0.28, 0.032, 0.078)),
      tCamCap: geo(new BoxGeometry(0.036, 0.036, 0.082)),
      sharkFin: geo(makeSharkFinGeo()),
      cockpitWell: geo(new BoxGeometry(0.42, 0.12, 0.62)),
      headrest: geo(new BoxGeometry(0.48, 0.14, 0.20)),
      helmet: geo(new SphereGeometry(0.162, 16, 12)),
      visor: geo(new CylinderGeometry(0.166, 0.166, 0.078, 14, 1, false, -0.88, 1.76)),
      halo: geo(new TubeGeometry(haloCurve, 28, 0.025, 8, false)),
      haloPillar: geo(new TubeGeometry(haloPillarCurve, 8, 0.023, 8, false)),
      mirrorBody: geo(new BoxGeometry(0.16, 0.068, 0.088)),
      mirrorGlass: geo(new PlaneGeometry(0.135, 0.048)),
      mirrorStalkHoriz: geo(new BoxGeometry(0.24, 0.022, 0.042)),
      mirrorStalkVert: geo(new BoxGeometry(0.024, 0.12, 0.04)),
      floor: geo(makeFloorGeo()),
      floorEdgeStrake: geo(new BoxGeometry(0.028, 0.06, 1.62)),
      diffuserRamp: geo(new BoxGeometry(0.96, 0.032, 0.72)),
      diffuserStrake: geo(new BoxGeometry(0.024, 0.18, 0.62)),
      frontMainplane: geo(makeFrontMainplaneGeo()),
      frontFlap1: geo(new BoxGeometry(1.88, 0.026, 0.18)),
      frontFlap2: geo(new BoxGeometry(1.84, 0.024, 0.15)),
      frontEndplate: geo(makeWingEndplateGeo(false)),
      frontDiveplane: geo(new BoxGeometry(0.08, 0.018, 0.28)),
      frontPylon: geo(new BoxGeometry(0.036, 0.16, 0.22)),
      rearBeamWing: geo(new BoxGeometry(0.94, 0.028, 0.24)),
      rearMainplane: geo(new BoxGeometry(1.32, 0.032, 0.28)),
      rearDrsFlap: geo(new BoxGeometry(1.32, 0.026, 0.18)),
      rearEndplate: geo(makeWingEndplateGeo(true)),
      rearPylon: geo(new BoxGeometry(0.034, 0.44, 0.18)),
      drsPod: geo(createLoftedGeometry([
        { z: -0.14, cx: 0, cy: 0, rx: 0.028, ry: 0.034, exp: 1.0 },
        { z: -0.02, cx: 0, cy: 0.01, rx: 0.048, ry: 0.052, exp: 0.95 },
        { z: 0.11, cx: 0, cy: 0.0, rx: 0.024, ry: 0.026, exp: 1.0 },
      ], 10)),
      exhaustPipe: geo(new CylinderGeometry(0.068, 0.072, 0.26, 14).rotateX(Math.PI / 2)),
      exhaustInner: geo(new CylinderGeometry(0.056, 0.056, 0.27, 12).rotateX(Math.PI / 2)),
      exhaustWaste: geo(new CylinderGeometry(0.022, 0.022, 0.20, 8).rotateX(Math.PI / 2)),
      crashStructure: geo(new BoxGeometry(0.18, 0.20, 0.34)),
      brakeLight: geo(new BoxGeometry(0.12, 0.14, 0.04)),
      brakeDuct: geo(new BoxGeometry(0.09, 0.24, 0.28)),
      noseStripe: geo(new BoxGeometry(0.085, 0.014, 1.56)),
      noseDecal: geo(new PlaneGeometry(0.28, 0.14)),
      sideDecal: geo(new PlaneGeometry(0.76, 0.22)),
      contactShadow: geo(new PlaneGeometry(2.75, 5.55)),
      tyre: geo(makeSlickTyreGeo(wheelRadius)),
      sidewallRing: geo(new RingGeometry(wheelRadius * 0.54, wheelRadius * 0.96, 24)),
      rimCover: geo(new CylinderGeometry(wheelRadius * 0.555, wheelRadius * 0.555, 0.04, 20).rotateZ(Math.PI / 2)),
      hubNut: geo(new CylinderGeometry(0.048, 0.056, 0.06, 8).rotateZ(Math.PI / 2)),
      brakeDisc: geo(new CylinderGeometry(wheelRadius * 0.50, wheelRadius * 0.50, 0.07, 14).rotateZ(Math.PI / 2)),
      armUnit: geo(new CylinderGeometry(0.021, 0.021, 1, 6)),
    },
    carbon,
    compoundTextures,
    rimCoverTex: tex(createRimCoverTexture()),
    contactShadowTex: tex(createContactShadowTexture()),
  }
}

export function createCarView(scene, cfg, livery = {}, options = {}) {
  let activePreset = getQualityPreset(options.qualityTier ?? 'medium')
  const shared = acquireSharedAssets(cfg)
  const g = shared.geos

  const materials = []
  const localTextures = []
  const trackMat = (m) => { materials.push(m); return m }

  const ccStrength = () => (activePreset.clearcoat ? (activePreset.clearcoatStrength ?? 1.0) : 0.0)
  const ccRough = () => (activePreset.clearcoatRoughness ?? 0.08)
  const envBase = () => (activePreset.envMap ? (activePreset.envMapIntensity ?? 1.0) : 0.0)

  const paintMat = (color, metalness = 0.44, roughness = 0.26) => trackMat(new MeshPhysicalMaterial({
    color,
    metalness,
    roughness,
    clearcoat: ccStrength(),
    clearcoatRoughness: ccRough(),
    envMapIntensity: envBase() * 1.15,
  }))

  const primaryMat = paintMat(livery.primary ?? 0xd7263d, 0.46, 0.25)
  const accentMat = paintMat(livery.accent ?? 0xf2f2f2, 0.22, 0.28)
  const helmetMat = paintMat(livery.helmet ?? 0xf2f2f2, 0.18, 0.20)
  const mirrorHousingMat = primaryMat

  const carbonMat = trackMat(new MeshStandardMaterial({
    color: shared.carbon ? 0xffffff : 0x181c23,
    map: shared.carbon?.map ?? null,
    bumpMap: shared.carbon?.bumpMap ?? null,
    bumpScale: 0.008,
    metalness: 0.28,
    roughness: 0.42,
    envMapIntensity: envBase() * 0.48,
  }))
  const tyreMat = trackMat(new MeshStandardMaterial({
    color: 0x1d2026,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: envBase() * 0.16,
  }))
  const darkIntakeMat = trackMat(new MeshStandardMaterial({
    color: 0x0a0c10,
    roughness: 0.94,
    metalness: 0.05,
    envMapIntensity: 0.0,
  }))
  const titaniumMat = trackMat(new MeshStandardMaterial({
    color: 0xaab3be,
    metalness: 0.90,
    roughness: 0.25,
    envMapIntensity: envBase() * 1.1,
  }))
  const mirrorGlassMat = trackMat(new MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.96,
    roughness: 0.08,
    envMapIntensity: envBase() * 1.4,
  }))
  const visorMat = trackMat(new MeshPhysicalMaterial({
    color: 0x0d1117,
    metalness: 0.85,
    roughness: 0.12,
    clearcoat: ccStrength(),
    clearcoatRoughness: 0.06,
    envMapIntensity: envBase() * 1.2,
  }))
  const rimMat = trackMat(new MeshStandardMaterial({
    color: shared.rimCoverTex ? 0xffffff : 0x202630,
    map: shared.rimCoverTex ?? null,
    metalness: 0.58,
    roughness: 0.36,
    envMapIntensity: envBase() * 0.72,
  }))
  const nutLeftMat = trackMat(new MeshStandardMaterial({ color: 0xe1062c, metalness: 0.65, roughness: 0.32 }))
  const nutRightMat = trackMat(new MeshStandardMaterial({ color: 0x2563eb, metalness: 0.65, roughness: 0.32 }))
  const tCamAccentMat = trackMat(new MeshStandardMaterial({ color: resolveTCamColor(livery, options), roughness: 0.36, metalness: 0.16 }))

  const compoundKey = COMPOUND_HEX[livery.compound] ? livery.compound : 'soft'
  const sidewallTex = shared.compoundTextures[compoundKey] ?? null
  const sidewallMat = trackMat(new MeshStandardMaterial({
    color: sidewallTex ? 0xffffff : COMPOUND_HEX[compoundKey],
    map: sidewallTex,
    roughness: 0.86,
    metalness: 0.02,
    transparent: Boolean(sidewallTex),
    alphaTest: sidewallTex ? 0.1 : 0.0,
    envMapIntensity: envBase() * 0.14,
  }))

  const decalTex = createNumberDecalTexture(
    livery.number ?? 1,
    livery.code ?? 'APX',
    livery.primary ?? 0xd7263d,
    livery.accent ?? 0xf2f2f2
  )
  if (decalTex) localTextures.push(decalTex)
  const decalMat = decalTex
    ? trackMat(new MeshStandardMaterial({
      map: decalTex,
      transparent: true,
      alphaTest: 0.08,
      roughness: 0.32,
      metalness: 0.15,
      envMapIntensity: envBase() * 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }))
    : null

  const brakeLightMat = trackMat(new MeshStandardMaterial({
    color: 0x3b0a0e,
    emissive: 0xff1a2b,
    emissiveIntensity: 0.0,
    roughness: 0.25,
    metalness: 0.1,
  }))
  const brakeGlowMat = trackMat(new MeshStandardMaterial({
    color: 0x262626,
    emissive: 0xff5a1f,
    emissiveIntensity: 0.0,
    roughness: 0.45,
    metalness: 0.3,
  }))

  const clearcoatMats = [primaryMat, accentMat, helmetMat, visorMat]
  const envMats = [
    { mat: primaryMat, scale: 1.15 },
    { mat: accentMat, scale: 1.15 },
    { mat: helmetMat, scale: 1.15 },
    { mat: visorMat, scale: 1.2 },
    { mat: carbonMat, scale: 0.48 },
    { mat: tyreMat, scale: 0.16 },
    { mat: sidewallMat, scale: 0.14 },
    { mat: titaniumMat, scale: 1.1 },
    { mat: mirrorGlassMat, scale: 1.4 },
    { mat: rimMat, scale: 0.72 },
  ]
  if (decalMat) envMats.push({ mat: decalMat, scale: 0.55 })

  const shadowCasters = []
  const shadowReceivers = []
  let isCarVisible = true
  const syncShadowFlags = () => {
    const enabled = isCarVisible && Boolean(activePreset.shadows)
    for (let i = 0; i < shadowCasters.length; i++) shadowCasters[i].castShadow = enabled
    for (let i = 0; i < shadowReceivers.length; i++) shadowReceivers[i].receiveShadow = enabled
  }

  const chassis = new Group()
  const add = (geo, m, x, y, z, parent = chassis, { cast = true, receive = true } = {}) => {
    const o = new Mesh(geo, m)
    o.position.set(x, y, z)
    if (cast) shadowCasters.push(o)
    if (receive) shadowReceivers.push(o)
    parent.add(o)
    return o
  }

  // Floor & edge strakes + angled rear diffuser with 5 carbon strakes
  add(g.floor, carbonMat, 0, -0.145, -0.12)
  for (const s of [-1, 1]) {
    add(g.floorEdgeStrake, carbonMat, s * 0.695, -0.105, -0.22)
  }
  const diffRamp = add(g.diffuserRamp, carbonMat, 0, -0.055, -1.72)
  diffRamp.rotation.x = 0.24
  for (const dx of [-0.42, -0.21, 0, 0.21, 0.42]) {
    add(g.diffuserStrake, carbonMat, dx, -0.02, -1.74)
  }

  // Sculpted monocoque, tapered nose cone, accent stripe, engine cover, airbox, T-cam, shark fin
  add(g.monocoque, primaryMat, 0, 0, 0)
  add(g.nose, primaryMat, 0, 0, 0)
  const noseStripe = add(g.noseStripe, accentMat, 0, 0.184, 1.54, chassis, { cast: false, receive: true })
  noseStripe.rotation.x = 0.128
  add(g.engineCover, primaryMat, 0, 0, 0)
  add(g.sharkFin, accentMat, 0, 0.44, -1.04)
  add(g.airbox, primaryMat, 0, 0, 0)
  add(g.airboxHole, darkIntakeMat, 0, 0.60, -0.135, chassis, { cast: false, receive: false })
  add(g.tCamPylon, carbonMat, 0, 0.77, -0.24)
  add(g.tCamPod, tCamAccentMat, 0, 0.84, -0.24)
  for (const s of [-1, 1]) {
    add(g.tCamCap, tCamAccentMat, s * 0.135, 0.84, -0.24)
  }

  // Curved undercut sidepods + cooling intake openings + aero brows
  add(g.sidepodL, primaryMat, 0, 0, 0)
  add(g.sidepodR, primaryMat, 0, 0, 0)
  for (const s of [-1, 1]) {
    add(g.intakeHole, darkIntakeMat, s * 0.445, 0.136, 0.548, chassis, { cast: false, receive: false })
    add(g.intakeBrow, accentMat, s * 0.452, 0.236, 0.50)
  }

  // Racing number decals on nose top and left/right shark-fin sides
  if (decalMat) {
    const nDecal = add(g.noseDecal, decalMat, 0, 0.205, 1.42, chassis, { cast: false, receive: true })
    nDecal.rotation.order = 'YXZ'
    nDecal.rotation.x = -Math.PI / 2 + 0.124
    const lDecal = add(g.sideDecal, decalMat, 0.017, 0.46, -1.02, chassis, { cast: false, receive: true })
    lDecal.rotation.y = Math.PI / 2
    const rDecal = add(g.sideDecal, decalMat, -0.017, 0.46, -1.02, chassis, { cast: false, receive: true })
    rDecal.rotation.y = -Math.PI / 2
  }

  // Open cockpit well, padded headrest, driver helmet, visor, seamless Halo
  add(g.cockpitWell, darkIntakeMat, 0, 0.14, 0.12, chassis, { cast: false, receive: true })
  add(g.headrest, accentMat, 0, 0.28, -0.10)
  add(g.helmet, helmetMat, 0, 0.355, 0.10)
  const visor = add(g.visor, visorMat, 0, 0.365, 0.105, chassis, { cast: false, receive: true })
  visor.rotation.x = 0.08
  add(g.halo, carbonMat, 0, 0, 0)
  add(g.haloPillar, carbonMat, 0, 0, 0)

  // Wing mirrors on aero stalks
  for (const s of [-1, 1]) {
    add(g.mirrorBody, mirrorHousingMat, s * 0.52, 0.35, 0.56)
    const glass = add(g.mirrorGlass, mirrorGlassMat, s * 0.52, 0.35, 0.514, chassis, { cast: false, receive: false })
    glass.rotation.y = Math.PI
    const hStalk = add(g.mirrorStalkHoriz, carbonMat, s * 0.36, 0.32, 0.555)
    hStalk.rotation.z = s * 0.18
    add(g.mirrorStalkVert, carbonMat, s * 0.50, 0.28, 0.53)
  }

  // Multi-element front wing + curved endplates + diveplanes + pylons
  add(g.frontMainplane, carbonMat, 0, -0.10, 2.38)
  const ff1 = add(g.frontFlap1, primaryMat, 0, -0.02, 2.29)
  ff1.rotation.x = 0.22
  const ff2 = add(g.frontFlap2, accentMat, 0, 0.055, 2.18)
  ff2.rotation.x = 0.36
  for (const s of [-1, 1]) {
    add(g.frontEndplate, primaryMat, s * 0.96, 0.0, 2.38)
    const dp = add(g.frontDiveplane, accentMat, s * 0.985, 0.02, 2.36)
    dp.rotation.x = 0.15
    add(g.frontPylon, carbonMat, s * 0.085, -0.02, 2.28)
  }

  // Multi-element rear wing + curved endplates + beam wing + DRS actuator pod
  const beam = add(g.rearBeamWing, carbonMat, 0, 0.24, -2.08)
  beam.rotation.x = 0.16
  const rm = add(g.rearMainplane, carbonMat, 0, 0.55, -2.20)
  rm.rotation.x = 0.18
  const drs = add(g.rearDrsFlap, accentMat, 0, 0.71, -2.31)
  drs.rotation.x = 0.44
  add(g.drsPod, accentMat, 0, 0.65, -2.25)
  for (const s of [-1, 1]) {
    add(g.rearEndplate, primaryMat, s * 0.67, 0.48, -2.22)
    add(g.rearPylon, carbonMat, s * 0.145, 0.34, -2.14)
  }

  // Metallic titanium exhaust + wastegate pipes + crash structure + brake light
  const ex = add(g.exhaustPipe, titaniumMat, 0, 0.155, -1.94)
  ex.rotation.x = 0.06
  const exIn = add(g.exhaustInner, darkIntakeMat, 0, 0.155, -1.95, chassis, { cast: false, receive: false })
  exIn.rotation.x = 0.06
  for (const s of [-1, 1]) {
    add(g.exhaustWaste, titaniumMat, s * 0.095, 0.145, -1.92)
    // Non-rotating inboard aero brake ducts
    add(g.brakeDuct, carbonMat, s * 0.56, -0.02, cfg.axleZ)
    add(g.brakeDuct, carbonMat, s * 0.51, -0.02, -cfg.axleZ)
  }
  add(g.crashStructure, carbonMat, 0, 0.07, -2.08)
  add(g.brakeLight, brakeLightMat, 0, 0.07, -2.26, chassis, { cast: false, receive: false })

  scene.add(chassis)

  // Cheap fake contact shadow blob quad beneath car (visible when real shadows are off)
  const contactShadowMat = trackMat(new MeshBasicMaterial({
    map: shared.contactShadowTex ?? undefined,
    color: shared.contactShadowTex ? 0xffffff : 0x000000,
    transparent: true,
    opacity: shared.contactShadowTex ? 0.92 : 0.32,
    depthWrite: false,
  }))
  const contactShadow = new Mesh(g.contactShadow, contactShadowMat)
  contactShadow.rotation.x = -Math.PI / 2
  contactShadow.position.y = 0.026
  contactShadow.castShadow = false
  contactShadow.receiveShadow = false
  contactShadow.visible = Boolean(activePreset.contactShadow && !activePreset.shadows)
  scene.add(contactShadow)

  // Slick tyres, compound sidewall rings, aero wheel covers, hub nuts, and brake discs
  const wheels = [0, 1, 2, 3].map((i) => {
    const w = new Group()
    const width = i < 2 ? 0.32 : 0.42
    const isLeft = i % 2 === 0
    const tyreMesh = add(g.tyre, tyreMat, 0, 0, 0, w)
    tyreMesh.scale.x = width

    // Compound sidewall stripe rings on outer & inner faces
    const outerSide = add(g.sidewallRing, sidewallMat, width * 0.5 + 0.002, 0, 0, w, { cast: false, receive: true })
    outerSide.rotation.y = Math.PI / 2
    const innerSide = add(g.sidewallRing, sidewallMat, -(width * 0.5 + 0.002), 0, 0, w, { cast: false, receive: true })
    innerSide.rotation.y = -Math.PI / 2

    // Aero wheel covers + center-lock hub nut (left red / right blue)
    const rimOut = isLeft ? width * 0.46 : -width * 0.46
    add(g.rimCover, rimMat, rimOut, 0, 0, w, { cast: true, receive: true })
    add(g.hubNut, isLeft ? nutLeftMat : nutRightMat, isLeft ? width * 0.50 : -width * 0.50, 0, 0, w, { cast: false, receive: true })

    // Brake disc visible inside rim on heavy braking (High/Ultra glow)
    add(g.brakeDisc, brakeGlowMat, 0, 0, 0, w, { cast: false, receive: false })

    scene.add(w)
    return w
  })

  // Suspension wishbones and pushrods (carbon fiber, dynamically aimed each frame)
  const arms = [0, 1, 2, 3].flatMap((i) => [[0.02, -0.25], [0.02, 0.25], [0.28, 0]].map(([y, dz]) => ({
    i,
    mesh: add(g.armUnit, carbonMat, 0, 0, 0),
    from: new Vector3((i % 2 ? -1 : 1) * 0.2, y, (i < 2 ? 1 : -1) * cfg.axleZ + dz),
  })))

  syncShadowFlags()

  const up = new Vector3(0, 1, 0), end = new Vector3(), fwd = new Vector3()
  const brakeScratch = { lightIntensity: 0, glowIntensity: 0 }
  const ledInScratch = { brake: 0, harvesting: false, damageStage: 'healthy', phaseSec: 0 }
  const ledOutScratch = { intensity: 0, critical: false, blinkHz: 0 }
  let aeroOpen = 0
  let ledPhase = ((Number(livery.number) || 0) * 0.19) % 1
  let lastLedCritical = false

  return {
    chassis,
    contactShadow,
    applyQuality(tier) {
      activePreset = getQualityPreset(tier)
      const cc = ccStrength()
      const ccr = ccRough()
      const env = envBase()
      for (let i = 0; i < clearcoatMats.length; i++) {
        const m = clearcoatMats[i]
        const changed = (m.clearcoat > 0) !== (cc > 0)
        m.clearcoat = cc
        m.clearcoatRoughness = ccr
        if (changed) m.needsUpdate = true
      }
      for (let i = 0; i < envMats.length; i++) {
        const entry = envMats[i]
        const nextEnv = env * entry.scale
        const changed = (entry.mat.envMapIntensity > 0) !== (nextEnv > 0)
        entry.mat.envMapIntensity = nextEnv
        if (changed) entry.mat.needsUpdate = true
      }
      syncShadowFlags()
      contactShadow.visible = isCarVisible && Boolean(activePreset.contactShadow && !activePreset.shadows)
      if (!activePreset.brakeGlow) brakeGlowMat.emissiveIntensity = 0.0
    },
    setVisible(visible) {
      isCarVisible = Boolean(visible)
      chassis.visible = isCarVisible
      contactShadow.visible = isCarVisible && Boolean(activePreset.contactShadow && !activePreset.shadows)
      for (let i = 0; i < wheels.length; i++) wheels[i].visible = isCarVisible
      syncShadowFlags()
    },
    setCompound(nextCompound) {
      const key = COMPOUND_HEX[nextCompound] ? nextCompound : 'soft'
      const nextTex = shared.compoundTextures[key] ?? null
      sidewallMat.map = nextTex
      sidewallMat.color.set(nextTex ? 0xffffff : COMPOUND_HEX[key])
      sidewallMat.transparent = Boolean(nextTex)
      sidewallMat.alphaTest = nextTex ? 0.1 : 0.0
      sidewallMat.needsUpdate = true
      return key
    },
    sync(position, quaternion, vehicle, carState = null, fxState = null) {
      chassis.position.copy(position)
      chassis.quaternion.copy(quaternion)
      chassis.updateMatrixWorld()
      if (contactShadow.visible) {
        fwd.set(0, 0, 1).applyQuaternion(quaternion)
        contactShadow.position.set(position.x, 0.026, position.z)
        contactShadow.rotation.set(-Math.PI / 2, 0, Math.atan2(fwd.x, fwd.z))
      }
      if (carState) {
        computeBrakeLightState(carState.brake, carState.speed, activePreset.brakeGlow, brakeScratch)
        brakeGlowMat.emissiveIntensity = brakeScratch.glowIntensity
        if (fxState) {
          const dt = Math.max(0, Math.min(0.1, Number(fxState.dt) || 0))
          const aeroTarget = computeActiveAeroTarget(carState, fxState)
          aeroOpen = stepActiveAero(aeroOpen, aeroTarget, dt)
          drs.rotation.x = ACTIVE_AERO_CONFIG.rearClosedX + (ACTIVE_AERO_CONFIG.rearOpenX - ACTIVE_AERO_CONFIG.rearClosedX) * aeroOpen
          ff1.rotation.x = ACTIVE_AERO_CONFIG.front1ClosedX + (ACTIVE_AERO_CONFIG.front1OpenX - ACTIVE_AERO_CONFIG.front1ClosedX) * aeroOpen
          ff2.rotation.x = ACTIVE_AERO_CONFIG.front2ClosedX + (ACTIVE_AERO_CONFIG.front2OpenX - ACTIVE_AERO_CONFIG.front2ClosedX) * aeroOpen

          ledPhase += dt
          ledInScratch.brake = carState.brake
          ledInScratch.harvesting = Boolean(fxState.harvesting)
          ledInScratch.damageStage = fxState.damageStage || 'healthy'
          ledInScratch.phaseSec = ledPhase
          computeRearLedState(ledInScratch, ledOutScratch)
          brakeLightMat.emissiveIntensity = activePreset.brakeLight ? ledOutScratch.intensity : 0.0
          if (ledOutScratch.critical !== lastLedCritical) {
            lastLedCritical = ledOutScratch.critical
            brakeLightMat.emissive.setHex(lastLedCritical ? 0xff4d14 : 0xff1a2b)
          }
        } else {
          brakeLightMat.emissiveIntensity = activePreset.brakeLight ? brakeScratch.lightIntensity : 0.0
          if (lastLedCritical) {
            lastLedCritical = false
            brakeLightMat.emissive.setHex(0xff1a2b)
          }
        }
      }
      vehicle.wheelInfos.forEach((info, i) => {
        vehicle.updateWheelTransform(i)
        const t = info.worldTransform
        wheels[i].position.copy(t.position).sub(vehicle.chassisBody.position).add(position)
        wheels[i].quaternion.copy(t.quaternion)
      })
      for (const a of arms) {
        chassis.worldToLocal(end.copy(wheels[a.i].position)).sub(a.from)
        a.mesh.scale.y = end.length()
        a.mesh.position.copy(a.from).addScaledVector(end, 0.5)
        a.mesh.quaternion.setFromUnitVectors(up, end.normalize())
      }
    },
    dispose() {
      scene.remove(chassis)
      scene.remove(contactShadow)
      for (let i = 0; i < wheels.length; i++) scene.remove(wheels[i])
      for (let i = 0; i < materials.length; i++) materials[i].dispose()
      for (let i = 0; i < localTextures.length; i++) localTextures[i].dispose()
      materials.length = 0
      localTextures.length = 0
      shadowCasters.length = 0
      shadowReceivers.length = 0
      releaseSharedAssets(shared)
    },
  }
}
