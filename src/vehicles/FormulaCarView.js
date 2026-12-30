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
  Color,
  Float32BufferAttribute,
  CatmullRomCurve3,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MeshBasicMaterial,
  CanvasTexture,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  NoColorSpace,
  Vector2,
  Vector3,
} from 'three'
import { getQualityPreset } from '../effects/qualityTiers.js'
import { BODY_TYPES, getCarSpec, validateLiveryStyle, validateHexColor, validateRacingNumber } from './carCatalog.js'
import { acquireBodyGeos, releaseBodyGeos, buildNonFormulaBody } from './carBodyBuilders.js'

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
  target.lightIntensity = b > 0.1 ? 1.2 + b * 1.15 : 0.0
  target.glowIntensity = (brakeGlowEnabled && b > 0.35 && s > 10)
    ? Math.min(1, (b - 0.35) / 0.65) * Math.min(1, s / 45) * 1.45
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
    target.intensity = on ? 2.1 : 0.25
    target.critical = true
    target.blinkHz = hz
  } else if (b > 0.1) {
    const hz = 5.0
    const on = ((t * hz) % 1 + 1) % 1 < 0.5
    target.intensity = on ? (1.35 + b * 0.95) : 0.25
    target.critical = false
    target.blinkHz = hz
  } else if (harvesting) {
    const hz = 4.5
    const on = ((t * hz) % 1 + 1) % 1 < 0.5
    target.intensity = on ? 1.65 : 0.20
    target.critical = false
    target.blinkHz = hz
  } else if (isDamaged) {
    target.intensity = 0.55
    target.critical = false
    target.blinkHz = 0
  } else {
    target.intensity = 0.0
    target.critical = false
    target.blinkHz = 0
  }
  return target
}

// Pure visual body-damage animation state machine (zero Three.js deps, zero alloc per step).
export function createBodyDamageRig() {
  return {
    stage: 'healthy',
    recoilPitch: 0,
    recoilRoll: 0,
    recoilVelPitch: 0,
    recoilVelRoll: 0,
    hitSide: 0,
    bentAngle: 0,
    wheelCamber: 0,
    wheelWobble: 0,
    wheelWobblePhase: 0,
    scorchAmount: 0,
    detached: false,
    detachActive: false,
    detachAge: 0,
    detachLife: 2.2,
    detachX: 0,
    detachY: 0,
    detachZ: 0,
    detachVx: 0,
    detachVy: 0,
    detachVz: 0,
    detachRx: 0,
    detachRy: 0,
    detachRz: 0,
    detachSx: 0,
    detachSy: 0,
    detachSz: 0,
    explodeTimer: 0,
    explodeHopY: 0,
    explodeTiltX: 0,
    explodeTiltZ: 0,
    ghostTimer: 0,
    ghostDuration: 1.2,
    ghostOpacity: 1.0,
  }
}

export function triggerBodyImpact(rig, intensity = 0.5, side = 0, dirZ = 1) {
  if (!rig) return rig
  const k = Math.max(0.15, Math.min(1.0, Number(intensity) || 0.5))
  const s = Math.max(-1, Math.min(1, Number(side) || 0))
  const dz = Number(dirZ) >= 0 ? 1 : -1
  rig.recoilVelPitch += dz * k * 3.2
  rig.recoilVelRoll += (s !== 0 ? -Math.sign(s) : (k > 0.6 ? 0.5 : -0.35)) * k * 2.8
  if (Math.abs(s) > 0.2) rig.hitSide = Math.sign(s)
  return rig
}

export function triggerBodyExplode(rig) {
  if (!rig) return rig
  rig.stage = 'exploded'
  rig.explodeTimer = 1.85
  rig.explodeHopY = 0.42
  rig.explodeTiltX = -0.18
  rig.explodeTiltZ = (rig.hitSide !== 0 ? rig.hitSide : 1) * 0.22
  rig.scorchAmount = Math.max(rig.scorchAmount, 0.72)
  rig.recoilVelPitch -= 2.6
  rig.recoilVelRoll += (rig.hitSide !== 0 ? rig.hitSide : 1) * 2.4
  return rig
}

export function triggerGhostRecovery(rig, durationSec = 1.2) {
  if (!rig) return rig
  resetBodyDamageRig(rig)
  const dur = Math.max(0.2, Math.min(3.0, Number(durationSec) || 1.2))
  rig.ghostDuration = dur
  rig.ghostTimer = dur
  rig.ghostOpacity = 0.42
  return rig
}

export function resetBodyDamageRig(rig) {
  if (!rig) return rig
  rig.stage = 'healthy'
  rig.recoilPitch = 0
  rig.recoilRoll = 0
  rig.recoilVelPitch = 0
  rig.recoilVelRoll = 0
  rig.hitSide = 0
  rig.bentAngle = 0
  rig.wheelCamber = 0
  rig.wheelWobble = 0
  rig.wheelWobblePhase = 0
  rig.scorchAmount = 0
  rig.detached = false
  rig.detachActive = false
  rig.detachAge = 0
  rig.detachX = rig.detachY = rig.detachZ = 0
  rig.detachVx = rig.detachVy = rig.detachVz = 0
  rig.detachRx = rig.detachRy = rig.detachRz = 0
  rig.detachSx = rig.detachSy = rig.detachSz = 0
  rig.explodeTimer = 0
  rig.explodeHopY = 0
  rig.explodeTiltX = 0
  rig.explodeTiltZ = 0
  rig.ghostTimer = 0
  rig.ghostOpacity = 1.0
  return rig
}

export function stepBodyDamageRig(rig, damageStage = 'healthy', dt = 0) {
  if (!rig) return false
  const step = Math.max(0, Math.min(0.1, Number(dt) || 0))
  const st = damageStage || 'healthy'
  rig.stage = st

  // Damped spring chassis recoil (settles cleanly within ~0.25s).
  if (step > 0) {
    const k = 260
    const damp = 24
    rig.recoilVelPitch += (-k * rig.recoilPitch - damp * rig.recoilVelPitch) * step
    rig.recoilVelRoll += (-k * rig.recoilRoll - damp * rig.recoilVelRoll) * step
    rig.recoilPitch += rig.recoilVelPitch * step
    rig.recoilRoll += rig.recoilVelRoll * step
    if (Math.abs(rig.recoilPitch) < 0.0004 && Math.abs(rig.recoilVelPitch) < 0.004) {
      rig.recoilPitch = 0; rig.recoilVelPitch = 0
    }
    if (Math.abs(rig.recoilRoll) < 0.0004 && Math.abs(rig.recoilVelRoll) < 0.004) {
      rig.recoilRoll = 0; rig.recoilVelRoll = 0
    }
    rig.recoilPitch = Math.max(-0.26, Math.min(0.26, rig.recoilPitch))
    rig.recoilRoll = Math.max(-0.28, Math.min(0.28, rig.recoilRoll))
  }

  // Heavy damage (smoke+): bent wing/splitter & subtle front wheel wobble/camber.
  const isDamaged = st === 'smoke' || st === 'fire' || st === 'exploded'
  const isCritical = st === 'fire' || st === 'exploded'
  const bendTarget = isCritical ? 0.22 : (isDamaged ? 0.11 : 0.0)
  const camberTarget = isCritical ? 0.14 : (isDamaged ? 0.085 : 0.0)
  const blend = step > 0 ? Math.min(1, step * 8.0) : 0
  rig.bentAngle += (bendTarget - rig.bentAngle) * blend
  rig.wheelCamber += (camberTarget - rig.wheelCamber) * blend
  if (isDamaged) {
    rig.wheelWobblePhase += step * 18.0
    rig.wheelWobble = Math.sin(rig.wheelWobblePhase) * (isCritical ? 0.08 : 0.045)
  } else {
    rig.wheelWobble = 0
  }

  // Critical damage (fire/exploded): progressive scorch darkening tint.
  const scorchTarget = st === 'exploded' ? 0.78 : (st === 'fire' ? 0.56 : 0.0)
  rig.scorchAmount += (scorchTarget - rig.scorchAmount) * (step > 0 ? Math.min(1, step * 3.0) : 0)
  if (Math.abs(rig.scorchAmount) < 0.003 && scorchTarget === 0) rig.scorchAmount = 0

  // Detach trigger (runs once on entering fire/exploded until reset/recovered).
  let justDetached = false
  if (isCritical && !rig.detached) {
    rig.detached = true
    rig.detachActive = true
    rig.detachAge = 0
    justDetached = true
  }

  if (rig.detachActive && step > 0) {
    rig.detachAge += step
    if (rig.detachAge >= rig.detachLife) {
      rig.detachActive = false
    } else {
      rig.detachVy -= 14.5 * step
      rig.detachX += rig.detachVx * step
      rig.detachY += rig.detachVy * step
      rig.detachZ += rig.detachVz * step
      if (rig.detachY < 0.12) {
        rig.detachY = 0.12
        rig.detachVy = Math.abs(rig.detachVy) * 0.36
        rig.detachVx *= 0.66
        rig.detachVz *= 0.66
        rig.detachSx *= 0.68
        rig.detachSy *= 0.68
        rig.detachSz *= 0.68
      }
      rig.detachRx += rig.detachSx * step
      rig.detachRy += rig.detachSy * step
      rig.detachRz += rig.detachSz * step
    }
  }

  // Explosion visual hop / tilt settles into smoking wreck pose.
  if (rig.explodeTimer > 0 && step > 0) {
    rig.explodeTimer = Math.max(0, rig.explodeTimer - step)
    const decay = Math.exp(-5.0 * step)
    rig.explodeHopY *= decay
    if (rig.explodeHopY < 0.004) rig.explodeHopY = 0
  } else if (st !== 'exploded' && step > 0) {
    rig.explodeHopY += (0 - rig.explodeHopY) * Math.min(1, step * 8)
    rig.explodeTiltX += (0 - rig.explodeTiltX) * Math.min(1, step * 8)
    rig.explodeTiltZ += (0 - rig.explodeTiltZ) * Math.min(1, step * 8)
    if (Math.abs(rig.explodeTiltX) < 0.002) rig.explodeTiltX = 0
    if (Math.abs(rig.explodeTiltZ) < 0.002) rig.explodeTiltZ = 0
  }

  // Ghost-blink semi-transparency (~1.2s) after recovery/respawn.
  if (rig.ghostTimer > 0 && step > 0) {
    rig.ghostTimer = Math.max(0, rig.ghostTimer - step)
    if (rig.ghostTimer <= 0) {
      rig.ghostOpacity = 1.0
    } else {
      const blink = Math.sin(rig.ghostTimer * 24.0) * 0.5 + 0.5
      rig.ghostOpacity = 0.38 + blink * 0.44
    }
  } else if (rig.ghostTimer <= 0) {
    rig.ghostOpacity = 1.0
  }

  return justDetached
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
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 3,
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
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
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
    bevelThickness: 0.006,
    bevelSize: 0.008,
    bevelSegments: 2,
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
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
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
  ctx.fillStyle = '#c8d0dc'
  ctx.beginPath()
  ctx.arc(c, c, c, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#8b95a5'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.arc(c, c, c * 0.86, 0, Math.PI * 2)
  ctx.stroke()

  // Aero wheel cover radial vane slots
  for (let i = 0; i < 6; i++) {
    ctx.save()
    ctx.translate(c, c)
    ctx.rotate((i * Math.PI * 2) / 6)
    ctx.fillStyle = '#141820'
    ctx.fillRect(-4, c * 0.32, 8, c * 0.46)
    ctx.fillStyle = '#eef2f7'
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
    flakeNormalTex: tex((() => {
      if (typeof document === 'undefined') return null
      const size = 128
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      const img = ctx.createImageData(size, size)
      const data = img.data
      let seed = 773129
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0
        return seed / 4294967296
      }
      for (let i = 0; i < size * size; i++) {
        const i4 = i * 4
        const sparkle = rand() > 0.72
        const nx = sparkle ? (rand() - 0.5) * 0.42 : (rand() - 0.5) * 0.08
        const ny = sparkle ? (rand() - 0.5) * 0.42 : (rand() - 0.5) * 0.08
        const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny))
        data[i4] = Math.max(0, Math.min(255, ((nx * 0.5 + 0.5) * 255) | 0))
        data[i4 + 1] = Math.max(0, Math.min(255, ((ny * 0.5 + 0.5) * 255) | 0))
        data[i4 + 2] = Math.max(0, Math.min(255, ((nz * 0.5 + 0.5) * 255) | 0))
        data[i4 + 3] = 255
      }
      ctx.putImageData(img, 0, 0)
      const t = new CanvasTexture(canvas)
      t.wrapS = t.wrapT = RepeatWrapping
      t.repeat.set(6, 6)
      t.colorSpace = NoColorSpace
      t.needsUpdate = true
      return t
    })()),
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

  const useFlake = () => Boolean(activePreset.flakeClearcoat && shared.flakeNormalTex)
  // Satin-matte carbon + metallic crimson livery, controlled clearcoat (no toy-gloss).
  const paintMat = (color, metalness = 0.44, roughness = 0.26) => trackMat(new MeshPhysicalMaterial({
    color,
    metalness,
    roughness,
    clearcoat: ccStrength(),
    clearcoatRoughness: ccRough(),
    clearcoatNormalMap: useFlake() ? shared.flakeNormalTex : null,
    clearcoatNormalScale: new Vector2(0.18, 0.18),
    envMapIntensity: envBase() * 1.05,
  }))

  const basePrimaryColor = new Color(livery.primary ?? 0xd7263d)
  const baseAccentColor = new Color(livery.accent ?? 0xf2f2f2)
  const scorchColor = new Color(0x141210)
  const primaryMat = paintMat(basePrimaryColor.getHex(), 0.42, 0.30)
  const accentMat = paintMat(baseAccentColor.getHex(), 0.24, 0.32)
  const helmetMat = paintMat(livery.helmet ?? 0xf2f2f2, 0.18, 0.24)
  const mirrorHousingMat = primaryMat
  const glassMat = trackMat(new MeshPhysicalMaterial({
    color: 0x0b1220,
    metalness: 0.72,
    roughness: 0.10,
    clearcoat: ccStrength(),
    clearcoatRoughness: 0.05,
    envMapIntensity: envBase() * 1.35,
  }))
  const headlightMat = trackMat(new MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe2f2ff,
    emissiveIntensity: 1.05,
    roughness: 0.2,
    metalness: 0.1,
  }))
  const tailLightMat = trackMat(new MeshStandardMaterial({
    color: 0x450a0a,
    emissive: 0xe1062c,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.1,
  }))
  const evGlowMat = trackMat(new MeshStandardMaterial({
    color: 0x0e2a36,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.90,
    roughness: 0.22,
    metalness: 0.4,
  }))

  const carbonMat = trackMat(new MeshStandardMaterial({
    color: shared.carbon ? 0xffffff : 0x181c23,
    map: shared.carbon?.map ?? null,
    bumpMap: shared.carbon?.bumpMap ?? null,
    bumpScale: 0.008,
    metalness: 0.32,
    roughness: 0.48,
    envMapIntensity: envBase() * 0.52,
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
    color: validateHexColor(livery.rim, '#334155'),
    map: shared.rimCoverTex ?? null,
    metalness: 0.62,
    roughness: 0.34,
    envMapIntensity: envBase() * 0.78,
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

  // Crisp red dot-matrix LED rain light (dot grid emissive map; no neon blowout).
  const rainLightTex = (() => {
    if (typeof document === 'undefined') return null
    const c = document.createElement('canvas')
    c.width = 32; c.height = 16
    const ctx = c.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, 32, 16)
    ctx.fillStyle = '#fff'
    for (let y = 1; y < 16; y += 3) {
      for (let x = 1; x < 32; x += 3) ctx.fillRect(x, y, 2, 2)
    }
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    t.needsUpdate = true
    localTextures.push(t)
    return t
  })()
  const brakeLightMat = trackMat(new MeshStandardMaterial({
    color: 0x3b0a0e,
    emissive: 0xff1a2b,
    emissiveIntensity: 0.0,
    emissiveMap: rainLightTex,
    roughness: 0.28,
    metalness: 0.1,
  }))
  const brakeGlowMat = trackMat(new MeshStandardMaterial({
    color: 0x262626,
    emissive: 0xff5a1f,
    emissiveIntensity: 0.0,
    roughness: 0.45,
    metalness: 0.3,
  }))
  // Vertical endplate LED strip texture (no neon blowout; restrained emissive)
  const endplateLedTex = (() => {
    if (typeof document === 'undefined') return null
    const c = document.createElement('canvas')
    c.width = 16; c.height = 128
    const ctx = c.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, 16, 128)
    ctx.fillStyle = '#fff'
    for (let y = 4; y < 124; y += 8) ctx.fillRect(3, y, 10, 4)
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    t.needsUpdate = true
    localTextures.push(t)
    return t
  })()
  const endplateLedMat = trackMat(new MeshStandardMaterial({
    color: 0x2a0a0e,
    emissive: 0xff2a3c,
    emissiveIntensity: 0.85,
    emissiveMap: endplateLedTex,
    roughness: 0.3,
    metalness: 0.1,
  }))
  const endplateLedGeo = new PlaneGeometry(0.05, 0.46)
  const medicalLedMat = trackMat(new MeshStandardMaterial({
    color: 0x0b2e1e,
    emissive: 0x16c784,
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.1,
  }))
  const medicalLedGeo = new SphereGeometry(0.046, 10, 8)
  const medicalLedMesh = new Mesh(medicalLedGeo, medicalLedMat)
  medicalLedMesh.position.set(0, 0.72, -0.18)
  medicalLedMesh.castShadow = false
  medicalLedMesh.receiveShadow = false
  let lastMedDanger = false
  let medBlinkPhase = 0

  const clearcoatMats = [primaryMat, accentMat, helmetMat, visorMat, glassMat]
  const envMats = [
    { mat: primaryMat, scale: 1.15 },
    { mat: accentMat, scale: 1.15 },
    { mat: helmetMat, scale: 1.15 },
    { mat: visorMat, scale: 1.2 },
    { mat: glassMat, scale: 1.35 },
    { mat: carbonMat, scale: 0.48 },
    { mat: tyreMat, scale: 0.16 },
    { mat: sidewallMat, scale: 0.14 },
    { mat: titaniumMat, scale: 1.1 },
    { mat: mirrorGlassMat, scale: 1.4 },
    { mat: rimMat, scale: 0.78 },
  ]
  if (decalMat) envMats.push({ mat: decalMat, scale: 0.55 })

  const ghostMats = [primaryMat, accentMat, helmetMat, visorMat, glassMat, carbonMat, tyreMat, titaniumMat, rimMat, mirrorGlassMat, tCamAccentMat]
  const ghostBaseTransparent = ghostMats.map((m) => Boolean(m.transparent))
  let ghostActive = false
  let lastScorch = -1
  let lastDecalKey = `${livery.number ?? 1}|${livery.code ?? 'APX'}|${toCssHex(livery.primary ?? 0xd7263d)}|${toCssHex(livery.accent ?? 0xf2f2f2)}`
  let currentDecalTex = decalTex

  const chassis = new Group()
  const bodyVisual = new Group()
  chassis.add(bodyVisual)
  const bodyRoot = new Group()
  bodyVisual.add(bodyRoot)
  bodyVisual.add(medicalLedMesh)

  let bodyShadowCasters = []
  let bodyShadowReceivers = []
  const wheelShadowCasters = []
  const wheelShadowReceivers = []
  let isCarVisible = true
  const syncShadowFlags = () => {
    const enabled = isCarVisible && Boolean(activePreset.shadows)
    for (let i = 0; i < bodyShadowCasters.length; i++) bodyShadowCasters[i].castShadow = enabled
    for (let i = 0; i < bodyShadowReceivers.length; i++) bodyShadowReceivers[i].receiveShadow = enabled
    for (let i = 0; i < wheelShadowCasters.length; i++) wheelShadowCasters[i].castShadow = enabled
    for (let i = 0; i < wheelShadowReceivers.length; i++) wheelShadowReceivers[i].receiveShadow = enabled
  }

  const addBody = (geo, m, x, y, z, parent = bodyRoot, { cast = true, receive = true } = {}) => {
    const o = new Mesh(geo, m)
    o.position.set(x, y, z)
    if (cast) bodyShadowCasters.push(o)
    if (receive) bodyShadowReceivers.push(o)
    parent.add(o)
    return o
  }
  const addWheelMesh = (geo, m, x, y, z, parent, { cast = true, receive = true } = {}) => {
    const o = new Mesh(geo, m)
    o.position.set(x, y, z)
    if (cast) wheelShadowCasters.push(o)
    if (receive) wheelShadowReceivers.push(o)
    parent.add(o)
    return o
  }

  let currentBodyType = null
  let acquiredBodyGeoType = null
  let currentLiveryStyle = validateLiveryStyle(livery.livery ?? 'stripes')
  let activeStripes = []
  let activeDualTones = []
  let aeroRearFlap = null
  let aeroFrontFlap1 = null
  let aeroFrontFlap2 = null
  let detachTarget = null
  let frontDamageGroup = null
  let isFormulaArmsVisible = true
  const detachedMesh = new Mesh(g.frontMainplane, carbonMat)
  detachedMesh.visible = false
  scene.add(detachedMesh)

  const applyLiveryStyle = (style) => {
    currentLiveryStyle = validateLiveryStyle(style)
    const showStripes = currentLiveryStyle === 'stripes'
    for (let i = 0; i < activeStripes.length; i++) activeStripes[i].visible = showStripes
    const dualMat = currentLiveryStyle === 'dual_tone'
      ? accentMat
      : (currentLiveryStyle === 'carbon' ? carbonMat : primaryMat)
    for (let i = 0; i < activeDualTones.length; i++) {
      activeDualTones[i].material = dualMat
    }
  }

  const clearBodyRoot = () => {
    if (detachTarget) detachTarget.visible = true
    detachedMesh.visible = false
    while (bodyRoot.children.length > 0) bodyRoot.remove(bodyRoot.children[0])
    if (acquiredBodyGeoType) {
      releaseBodyGeos(acquiredBodyGeoType)
      acquiredBodyGeoType = null
    }
    bodyShadowCasters = []
    bodyShadowReceivers = []
    activeStripes = []
    activeDualTones = []
    aeroRearFlap = null
    aeroFrontFlap1 = null
    aeroFrontFlap2 = null
    detachTarget = null
    frontDamageGroup = null
  }

  const sharedMatsBundle = {
    primaryMat, accentMat, carbonMat, darkIntakeMat, titaniumMat,
    glassMat, headlightMat, tailLightMat, evGlowMat, brakeLightMat, decalMat,
  }

  const buildActiveBody = (bodyTypeRaw) => {
    const nextType = bodyTypeRaw && bodyTypeRaw !== BODY_TYPES.FORMULA ? bodyTypeRaw : BODY_TYPES.FORMULA
    if (currentBodyType === nextType) return
    clearBodyRoot()
    currentBodyType = nextType
    isFormulaArmsVisible = nextType === BODY_TYPES.FORMULA

    if (nextType === BODY_TYPES.FORMULA) {
      medicalLedMesh.position.set(0, 0.72, -0.18)
      const add = addBody
      const stripes = []
      const duals = []
      add(g.floor, carbonMat, 0, -0.145, -0.12)
      for (const s of [-1, 1]) add(g.floorEdgeStrake, carbonMat, s * 0.695, -0.105, -0.22)
      const diffRamp = add(g.diffuserRamp, carbonMat, 0, -0.055, -1.72)
      diffRamp.rotation.x = 0.24
      for (const dx of [-0.42, -0.21, 0, 0.21, 0.42]) add(g.diffuserStrake, carbonMat, dx, -0.02, -1.74)

      add(g.monocoque, primaryMat, 0, 0, 0)
      add(g.nose, primaryMat, 0, 0, 0)
      const noseStripe = add(g.noseStripe, accentMat, 0, 0.184, 1.54, bodyRoot, { cast: false, receive: true })
      noseStripe.rotation.x = 0.128
      stripes.push(noseStripe)
      const engCover = add(g.engineCover, primaryMat, 0, 0, 0)
      duals.push(engCover)
      add(g.sharkFin, accentMat, 0, 0.44, -1.04)
      duals.push(add(g.airbox, primaryMat, 0, 0, 0))
      add(g.airboxHole, darkIntakeMat, 0, 0.60, -0.135, bodyRoot, { cast: false, receive: false })
      add(g.tCamPylon, carbonMat, 0, 0.77, -0.24)
      add(g.tCamPod, tCamAccentMat, 0, 0.84, -0.24)
      for (const s of [-1, 1]) add(g.tCamCap, tCamAccentMat, s * 0.135, 0.84, -0.24)

      duals.push(add(g.sidepodL, primaryMat, 0, 0, 0))
      duals.push(add(g.sidepodR, primaryMat, 0, 0, 0))
      for (const s of [-1, 1]) {
        add(g.intakeHole, darkIntakeMat, s * 0.445, 0.136, 0.548, bodyRoot, { cast: false, receive: false })
        add(g.intakeBrow, accentMat, s * 0.452, 0.236, 0.50)
      }

      if (decalMat) {
        const nDecal = add(g.noseDecal, decalMat, 0, 0.205, 1.42, bodyRoot, { cast: false, receive: true })
        nDecal.rotation.order = 'YXZ'
        nDecal.rotation.x = -Math.PI / 2 + 0.124
        const lDecal = add(g.sideDecal, decalMat, 0.017, 0.46, -1.02, bodyRoot, { cast: false, receive: true })
        lDecal.rotation.y = Math.PI / 2
        const rDecal = add(g.sideDecal, decalMat, -0.017, 0.46, -1.02, bodyRoot, { cast: false, receive: true })
        rDecal.rotation.y = -Math.PI / 2
      }

      add(g.cockpitWell, darkIntakeMat, 0, 0.14, 0.12, bodyRoot, { cast: false, receive: true })
      add(g.headrest, accentMat, 0, 0.28, -0.10)
      add(g.helmet, helmetMat, 0, 0.355, 0.10)
      const visor = add(g.visor, visorMat, 0, 0.365, 0.105, bodyRoot, { cast: false, receive: true })
      visor.rotation.x = 0.08
      add(g.halo, carbonMat, 0, 0, 0)
      add(g.haloPillar, carbonMat, 0, 0, 0)

      for (const s of [-1, 1]) {
        add(g.mirrorBody, mirrorHousingMat, s * 0.52, 0.35, 0.56)
        const glass = add(g.mirrorGlass, mirrorGlassMat, s * 0.52, 0.35, 0.514, bodyRoot, { cast: false, receive: false })
        glass.rotation.y = Math.PI
        const hStalk = add(g.mirrorStalkHoriz, carbonMat, s * 0.36, 0.32, 0.555)
        hStalk.rotation.z = s * 0.18
        add(g.mirrorStalkVert, carbonMat, s * 0.50, 0.28, 0.53)
      }

      // Front wing group bends on smoke damage and detaches cleanly on fire/exploded.
      frontDamageGroup = new Group()
      bodyRoot.add(frontDamageGroup)
      detachTarget = add(g.frontMainplane, carbonMat, 0, -0.10, 2.38, frontDamageGroup)
      aeroFrontFlap1 = add(g.frontFlap1, primaryMat, 0, -0.02, 2.29, frontDamageGroup)
      aeroFrontFlap1.rotation.x = 0.22
      aeroFrontFlap2 = add(g.frontFlap2, accentMat, 0, 0.055, 2.18, frontDamageGroup)
      aeroFrontFlap2.rotation.x = 0.36
      for (const s of [-1, 1]) {
        add(g.frontEndplate, primaryMat, s * 0.96, 0.0, 2.38, frontDamageGroup)
        const dp = add(g.frontDiveplane, accentMat, s * 0.985, 0.02, 2.36, frontDamageGroup)
        dp.rotation.x = 0.15
        add(g.frontPylon, carbonMat, s * 0.085, -0.02, 2.28, frontDamageGroup)
      }

      const beam = add(g.rearBeamWing, carbonMat, 0, 0.24, -2.08)
      beam.rotation.x = 0.16
      const rm = add(g.rearMainplane, carbonMat, 0, 0.55, -2.20)
      rm.rotation.x = 0.18
      aeroRearFlap = add(g.rearDrsFlap, accentMat, 0, 0.71, -2.31)
      aeroRearFlap.rotation.x = 0.44
      add(g.drsPod, accentMat, 0, 0.65, -2.25)
      for (const s of [-1, 1]) {
        add(g.rearEndplate, primaryMat, s * 0.67, 0.48, -2.22)
        add(g.rearPylon, carbonMat, s * 0.145, 0.34, -2.14)
        const strip = add(endplateLedGeo, endplateLedMat, s * 0.705, 0.48, -2.22, bodyRoot, { cast: false, receive: false })
        strip.rotation.y = s * Math.PI * 0.5
      }

      const ex = add(g.exhaustPipe, titaniumMat, 0, 0.155, -1.94)
      ex.rotation.x = 0.06
      const exIn = add(g.exhaustInner, darkIntakeMat, 0, 0.155, -1.95, bodyRoot, { cast: false, receive: false })
      exIn.rotation.x = 0.06
      for (const s of [-1, 1]) {
        add(g.exhaustWaste, titaniumMat, s * 0.095, 0.145, -1.92)
        add(g.brakeDuct, carbonMat, s * 0.56, -0.02, cfg.axleZ)
        add(g.brakeDuct, carbonMat, s * 0.51, -0.02, -cfg.axleZ)
      }
      add(g.crashStructure, carbonMat, 0, 0.07, -2.08)
      add(g.brakeLight, brakeLightMat, 0, 0.07, -2.26, bodyRoot, { cast: false, receive: false })

      activeStripes = stripes
      activeDualTones = duals
    } else {
      medicalLedMesh.position.set(0, nextType === BODY_TYPES.MUSCLE_COUPE ? 0.84 : (nextType === BODY_TYPES.HYPER_EV ? 0.67 : 0.76), -0.34)
      const geoEntry = acquireBodyGeos(nextType, createLoftedGeometry)
      acquiredBodyGeoType = nextType
      const built = buildNonFormulaBody({
        bodyType: nextType,
        bg: geoEntry.geos,
        mats: sharedMatsBundle,
        add: addBody,
        parent: bodyRoot,
        cfg,
      })
      activeStripes = built.stripes
      activeDualTones = built.dualTones
      aeroRearFlap = built.aeroRearFlap
      aeroFrontFlap1 = built.aeroFrontFlap1
      aeroFrontFlap2 = built.aeroFrontFlap2
      detachTarget = built.detachTarget
      frontDamageGroup = built.frontDamageGroup
    }

    applyLiveryStyle(currentLiveryStyle)
    syncShadowFlags()
  }

  buildActiveBody(livery.bodyType ?? (livery.carId ? getCarSpec(livery.carId).bodyType : BODY_TYPES.FORMULA))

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
    const tyreMesh = addWheelMesh(g.tyre, tyreMat, 0, 0, 0, w)
    tyreMesh.scale.x = width

    // Compound sidewall stripe rings on outer & inner faces
    const outerSide = addWheelMesh(g.sidewallRing, sidewallMat, width * 0.5 + 0.002, 0, 0, w, { cast: false, receive: true })
    outerSide.rotation.y = Math.PI / 2
    const innerSide = addWheelMesh(g.sidewallRing, sidewallMat, -(width * 0.5 + 0.002), 0, 0, w, { cast: false, receive: true })
    innerSide.rotation.y = -Math.PI / 2

    // Aero wheel covers + center-lock hub nut (left red / right blue)
    const rimOut = isLeft ? width * 0.46 : -width * 0.46
    addWheelMesh(g.rimCover, rimMat, rimOut, 0, 0, w, { cast: true, receive: true })
    addWheelMesh(g.hubNut, isLeft ? nutLeftMat : nutRightMat, isLeft ? width * 0.50 : -width * 0.50, 0, 0, w, { cast: false, receive: true })

    // Brake disc visible inside rim on heavy braking (High/Ultra glow)
    addWheelMesh(g.brakeDisc, brakeGlowMat, 0, 0, 0, w, { cast: false, receive: false })

    scene.add(w)
    return w
  })

  // Suspension wishbones and pushrods (carbon fiber, dynamically aimed each frame on open-wheel)
  const arms = [0, 1, 2, 3].flatMap((i) => [[0.02, -0.25], [0.02, 0.25], [0.28, 0]].map(([y, dz]) => ({
    i,
    mesh: addWheelMesh(g.armUnit, carbonMat, 0, 0, 0, chassis),
    from: new Vector3((i % 2 ? -1 : 1) * 0.2, y, (i < 2 ? 1 : -1) * cfg.axleZ + dz),
  })))

  syncShadowFlags()

  const damageRig = createBodyDamageRig()
  const up = new Vector3(0, 1, 0), end = new Vector3(), fwd = new Vector3()
  const detachWorldPos = new Vector3(), detachWorldQ = new Quaternion()
  const brakeScratch = { lightIntensity: 0, glowIntensity: 0 }
  const ledInScratch = { brake: 0, harvesting: false, damageStage: 'healthy', phaseSec: 0 }
  const ledOutScratch = { intensity: 0, critical: false, blinkHz: 0 }
  let aeroOpen = 0
  let ledPhase = ((Number(livery.number) || 0) * 0.19) % 1
  let lastLedCritical = false

  const syncScorchTint = () => {
    const s = damageRig.scorchAmount
    if (Math.abs(s - lastScorch) < 0.004) return
    lastScorch = s
    primaryMat.color.copy(basePrimaryColor).lerp(scorchColor, s)
    accentMat.color.copy(baseAccentColor).lerp(scorchColor, s * 0.85)
  }

  const syncGhostOpacity = () => {
    const wantGhost = damageRig.ghostTimer > 0
    if (wantGhost !== ghostActive) {
      ghostActive = wantGhost
      for (let i = 0; i < ghostMats.length; i++) {
        const m = ghostMats[i]
        const nextTrans = wantGhost || ghostBaseTransparent[i]
        const changed = Boolean(m.transparent) !== nextTrans
        m.transparent = nextTrans
        if (!wantGhost) m.opacity = 1.0
        if (changed) m.needsUpdate = true
      }
    }
    if (wantGhost) {
      const op = damageRig.ghostOpacity
      for (let i = 0; i < ghostMats.length; i++) ghostMats[i].opacity = op
    }
  }

  const spawnDetachedPart = () => {
    if (!detachTarget) return
    chassis.updateMatrixWorld(true)
    detachTarget.getWorldPosition(detachWorldPos)
    detachTarget.getWorldQuaternion(detachWorldQ)
    detachTarget.visible = false
    detachedMesh.geometry = detachTarget.geometry
    detachedMesh.material = detachTarget.material
    detachedMesh.position.copy(detachWorldPos)
    detachedMesh.quaternion.copy(detachWorldQ)
    detachedMesh.visible = true
    damageRig.detachX = detachWorldPos.x
    damageRig.detachY = detachWorldPos.y
    damageRig.detachZ = detachWorldPos.z
    damageRig.detachRx = detachedMesh.rotation.x
    damageRig.detachRy = detachedMesh.rotation.y
    damageRig.detachRz = detachedMesh.rotation.z
    const side = damageRig.hitSide !== 0 ? damageRig.hitSide : 1
    damageRig.detachVx = side * 2.8 + (Math.sin(ledPhase * 12) * 1.4)
    damageRig.detachVy = 5.4
    damageRig.detachVz = (currentBodyType === BODY_TYPES.FORMULA ? 2.4 : -2.2)
    damageRig.detachSx = 7.2
    damageRig.detachSy = side * 5.8
    damageRig.detachSz = 6.4
  }

  const resetDamageVisuals = () => {
    resetBodyDamageRig(damageRig)
    bodyVisual.position.set(0, 0, 0)
    bodyVisual.rotation.set(0, 0, 0)
    if (frontDamageGroup) frontDamageGroup.rotation.set(0, 0, 0)
    if (detachTarget) detachTarget.visible = true
    detachedMesh.visible = false
    lastScorch = -1
    syncScorchTint()
    syncGhostOpacity()
  }

  return {
    chassis,
    contactShadow,
    damageRig,
    applyQuality(tier) {
      activePreset = getQualityPreset(tier)
      const cc = ccStrength()
      const ccr = ccRough()
      const env = envBase()
      const wantFlake = useFlake() ? shared.flakeNormalTex : null
      for (let i = 0; i < clearcoatMats.length; i++) {
        const m = clearcoatMats[i]
        const ccChanged = m.clearcoat !== cc || m.clearcoatRoughness !== ccr
        let flakeChanged = false
        if (m === primaryMat || m === accentMat || m === helmetMat) {
          flakeChanged = Boolean(m.clearcoatNormalMap) !== Boolean(wantFlake)
          m.clearcoatNormalMap = wantFlake
        }
        m.clearcoat = cc
        m.clearcoatRoughness = ccr
        if (ccChanged || flakeChanged) m.needsUpdate = true
      }
      for (let i = 0; i < envMats.length; i++) {
        const entry = envMats[i]
        const nextEnv = env * entry.scale
        const changed = entry.mat.envMapIntensity !== nextEnv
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
      for (let i = 0; i < arms.length; i++) arms[i].mesh.visible = isCarVisible && isFormulaArmsVisible
      if (!isCarVisible) detachedMesh.visible = false
      syncShadowFlags()
    },
    setCompound(nextCompound) {
      const key = COMPOUND_HEX[nextCompound] ? nextCompound : 'soft'
      const nextTex = shared.compoundTextures[key] ?? null
      const changed = Boolean(sidewallMat.transparent) !== Boolean(nextTex)
      sidewallMat.map = nextTex
      sidewallMat.color.set(nextTex ? 0xffffff : COMPOUND_HEX[key])
      sidewallMat.transparent = Boolean(nextTex)
      sidewallMat.alphaTest = nextTex ? 0.1 : 0.0
      if (changed || nextTex) sidewallMat.needsUpdate = true
      return key
    },
    setLoadout(loadout = {}) {
      const spec = getCarSpec(loadout.carId)
      const pHex = validateHexColor(loadout.primary, spec.defaults.primary)
      const aHex = validateHexColor(loadout.accent, spec.defaults.accent)
      const rHex = validateHexColor(loadout.rim, spec.defaults.rim)
      const num = validateRacingNumber(loadout.number, spec.defaults.number)
      const code = String(loadout.code ?? 'APX').toUpperCase().slice(0, 3)

      basePrimaryColor.set(pHex)
      baseAccentColor.set(aHex)
      rimMat.color.set(rHex)
      evGlowMat.emissive.set(aHex)
      evGlowMat.color.set(aHex).multiplyScalar(0.28)
      lastScorch = -1
      syncScorchTint()

      if (loadout.tyre) this.setCompound(loadout.tyre)

      const nextDecalKey = `${num}|${code}|${pHex}|${aHex}`
      if (decalMat && nextDecalKey !== lastDecalKey) {
        const nextTex = createNumberDecalTexture(num, code, pHex, aHex)
        if (nextTex) {
          if (currentDecalTex) {
            const idx = localTextures.indexOf(currentDecalTex)
            if (idx >= 0) localTextures.splice(idx, 1)
            currentDecalTex.dispose()
          }
          currentDecalTex = nextTex
          localTextures.push(nextTex)
          decalMat.map = nextTex
          decalMat.needsUpdate = true
          lastDecalKey = nextDecalKey
        }
      }

      const nextBodyType = loadout.bodyType ?? spec.bodyType
      buildActiveBody(nextBodyType)
      applyLiveryStyle(loadout.livery ?? spec.defaults.livery)
      for (let i = 0; i < arms.length; i++) arms[i].mesh.visible = isCarVisible && isFormulaArmsVisible
      return nextBodyType
    },
    triggerImpact(intensity = 0.5, side = 0, dirZ = 1) {
      triggerBodyImpact(damageRig, intensity, side, dirZ)
    },
    triggerExplosion() {
      triggerBodyExplode(damageRig)
      if (!damageRig.detached) {
        damageRig.detached = true
        damageRig.detachActive = true
        damageRig.detachAge = 0
        spawnDetachedPart()
      }
    },
    triggerRecoveryGhost(durationSec = 1.2) {
      if (detachTarget) detachTarget.visible = true
      detachedMesh.visible = false
      triggerGhostRecovery(damageRig, durationSec)
      bodyVisual.position.set(0, 0, 0)
      bodyVisual.rotation.set(0, 0, 0)
      if (frontDamageGroup) frontDamageGroup.rotation.set(0, 0, 0)
      lastScorch = -1
      syncScorchTint()
      syncGhostOpacity()
    },
    resetDamageVisuals,
    sync(position, quaternion, vehicle, carState = null, fxState = null) {
      chassis.position.copy(position)
      chassis.quaternion.copy(quaternion)
      chassis.updateMatrixWorld()
      if (contactShadow.visible) {
        fwd.set(0, 0, 1).applyQuaternion(quaternion)
        contactShadow.position.set(position.x, 0.026, position.z)
        contactShadow.rotation.set(-Math.PI / 2, 0, Math.atan2(fwd.x, fwd.z))
      }
      const dt = fxState ? Math.max(0, Math.min(0.1, Number(fxState.dt) || 0)) : 0
      const damageStage = fxState?.damageStage || 'healthy'
      if (fxState) {
        const justDetached = stepBodyDamageRig(damageRig, damageStage, dt)
        if (justDetached) spawnDetachedPart()
        if (damageRig.detachActive && detachedMesh.visible) {
          detachedMesh.position.set(damageRig.detachX, damageRig.detachY, damageRig.detachZ)
          detachedMesh.rotation.set(damageRig.detachRx, damageRig.detachRy, damageRig.detachRz)
        } else if (!damageRig.detachActive && detachedMesh.visible) {
          detachedMesh.visible = false
        }
        bodyVisual.position.y = damageRig.explodeHopY
        bodyVisual.rotation.x = damageRig.recoilPitch + damageRig.explodeTiltX
        bodyVisual.rotation.z = damageRig.recoilRoll + damageRig.explodeTiltZ
        if (frontDamageGroup) {
          frontDamageGroup.rotation.z = damageRig.bentAngle * (damageRig.hitSide !== 0 ? damageRig.hitSide : 1)
          frontDamageGroup.rotation.x = damageRig.bentAngle * 0.45
        }
        syncScorchTint()
        syncGhostOpacity()
        const medDanger = Boolean(fxState.medicalAlert) || damageStage === 'fire' || damageStage === 'exploded'
        if (medDanger) {
          medBlinkPhase += dt * 7.0
          if (!lastMedDanger) {
            lastMedDanger = true
            medicalLedMat.emissive.setHex(0xe1062c)
            medicalLedMat.color.setHex(0x3a0b12)
          }
          medicalLedMat.emissiveIntensity = (Math.floor(medBlinkPhase) % 2 === 0) ? 2.1 : 0.25
        } else if (lastMedDanger) {
          lastMedDanger = false
          medicalLedMat.emissive.setHex(0x16c784)
          medicalLedMat.color.setHex(0x0b2e1e)
          medicalLedMat.emissiveIntensity = 1.35
        }
      }
      if (carState) {
        computeBrakeLightState(carState.brake, carState.speed, activePreset.brakeGlow, brakeScratch)
        brakeGlowMat.emissiveIntensity = brakeScratch.glowIntensity
        if (fxState) {
          const aeroTarget = computeActiveAeroTarget(carState, fxState)
          aeroOpen = stepActiveAero(aeroOpen, aeroTarget, dt)
          if (aeroRearFlap) {
            aeroRearFlap.rotation.x = ACTIVE_AERO_CONFIG.rearClosedX + (ACTIVE_AERO_CONFIG.rearOpenX - ACTIVE_AERO_CONFIG.rearClosedX) * aeroOpen
          }
          if (aeroFrontFlap1) {
            aeroFrontFlap1.rotation.x = ACTIVE_AERO_CONFIG.front1ClosedX + (ACTIVE_AERO_CONFIG.front1OpenX - ACTIVE_AERO_CONFIG.front1ClosedX) * aeroOpen
          }
          if (aeroFrontFlap2) {
            aeroFrontFlap2.rotation.x = ACTIVE_AERO_CONFIG.front2ClosedX + (ACTIVE_AERO_CONFIG.front2OpenX - ACTIVE_AERO_CONFIG.front2ClosedX) * aeroOpen
          }

          ledPhase += dt
          ledInScratch.brake = carState.brake
          ledInScratch.harvesting = Boolean(fxState.harvesting)
          ledInScratch.damageStage = damageStage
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
        if (i < 2 && (damageRig.wheelCamber > 0.002 || Math.abs(damageRig.wheelWobble) > 0.001)) {
          const sideSign = i === 0 ? 1 : -1
          wheels[i].rotateZ(sideSign * damageRig.wheelCamber)
          wheels[i].rotateY(damageRig.wheelWobble)
        }
      })
      if (isFormulaArmsVisible) {
        for (const a of arms) {
          a.mesh.visible = isCarVisible
          chassis.worldToLocal(end.copy(wheels[a.i].position)).sub(a.from)
          a.mesh.scale.y = end.length()
          a.mesh.position.copy(a.from).addScaledVector(end, 0.5)
          a.mesh.quaternion.setFromUnitVectors(up, end.normalize())
        }
      } else {
        for (let i = 0; i < arms.length; i++) arms[i].mesh.visible = false
      }
    },
    dispose() {
      clearBodyRoot()
      medicalLedGeo.dispose()
      scene.remove(detachedMesh)
      scene.remove(chassis)
      scene.remove(contactShadow)
      for (let i = 0; i < wheels.length; i++) scene.remove(wheels[i])
      for (let i = 0; i < materials.length; i++) materials[i].dispose()
      for (let i = 0; i < localTextures.length; i++) localTextures[i].dispose()
      materials.length = 0
      localTextures.length = 0
      wheelShadowCasters.length = 0
      wheelShadowReceivers.length = 0
      releaseSharedAssets(shared)
    },
  }
}
