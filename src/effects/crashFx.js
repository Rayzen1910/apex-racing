// Pure damage-state helpers + pooled procedural Crash, Fire & Explosion VFX.
// Zero external assets; zero per-frame allocations inside update(dt).
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Euler,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  Points,
  PointsMaterial,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from 'three'
import { normalizeQualityTier } from './qualityTiers.js'

const PARKED_Y = -9999
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export const CRASH_STAGES = Object.freeze({
  HEALTHY: 'healthy',
  SMOKE: 'smoke',
  FIRE: 'fire',
  EXPLODED: 'exploded',
})

// Game-tuning damage and threshold constants (not real crash-test data).
export const DAMAGE_CONFIG = Object.freeze({
  maxHealth: 100,
  smokeThreshold: 65,
  fireThreshold: 35,
  minImpactSpeed: 2.8,      // m/s: ignore tiny bumps, curbs, and spawn settle
  sparkImpactSpeed: 3.2,    // m/s: light/medium sparks + small carbon chips
  heavyImpactSpeed: 11.0,   // m/s: heavy impact burst
  explosionImpactSpeed: 26, // m/s: single extreme impact triggers fireball
  spawnImmunitySec: 1.6,    // s after spawn / reset / recovery
  hitCooldownSec: 0.25,     // s debounce against multi-contact solver ticks
  recoveryDurationSec: 2.1, // s slow-down beat before clean auto-recovery
  engineCutSec: 2.1,
})

// AI-only damage profile: AI survives minor side-shunts and pack rubbing that would
// explode a player car. Only genuine hard impacts (>= 40 m/s) still explode an AI.
// damageScale reduces minor contact damage so the pack stays clean through Turn 1.
export const AI_DAMAGE_CONFIG = Object.freeze({
  ...DAMAGE_CONFIG,
  explosionImpactSpeed: 40,
  minImpactSpeed: 3.6,
  damageScale: 0.5,
})

// Quality-tier VFX particle and mesh caps to protect mobile FPS on low/medium.
export const CRASH_FX_BUDGETS = Object.freeze({
  low: Object.freeze({
    maxSparks: 28,
    maxSmoke: 18,
    maxFlames: 10,
    maxDebris: 8,
    maxShockwaves: 1,
    maxFlashes: 1,
    additiveGlow: false,
  }),
  medium: Object.freeze({
    maxSparks: 56,
    maxSmoke: 36,
    maxFlames: 20,
    maxDebris: 16,
    maxShockwaves: 2,
    maxFlashes: 2,
    additiveGlow: false,
  }),
  high: Object.freeze({
    maxSparks: 120,
    maxSmoke: 72,
    maxFlames: 42,
    maxDebris: 32,
    maxShockwaves: 3,
    maxFlashes: 3,
    additiveGlow: true,
  }),
  ultra: Object.freeze({
    maxSparks: 180,
    maxSmoke: 110,
    maxFlames: 64,
    maxDebris: 48,
    maxShockwaves: 4,
    maxFlashes: 4,
    additiveGlow: true,
  }),
})

export function getCrashFxBudget(tier = 'medium') {
  return CRASH_FX_BUDGETS[normalizeQualityTier(tier)]
}

export function resolveDamageStage(health, cfg = DAMAGE_CONFIG) {
  const h = Number.isFinite(health) ? health : cfg.maxHealth
  if (h <= 0) return CRASH_STAGES.EXPLODED
  if (h < cfg.fireThreshold) return CRASH_STAGES.FIRE
  if (h < cfg.smokeThreshold) return CRASH_STAGES.SMOKE
  return CRASH_STAGES.HEALTHY
}

export function computeImpactDamage(impactSpeed, cfg = DAMAGE_CONFIG) {
  const s = Math.abs(Number(impactSpeed) || 0)
  if (s < cfg.minImpactSpeed) return 0
  if (s >= cfg.explosionImpactSpeed) return cfg.maxHealth
  const excess = s - cfg.minImpactSpeed
  let dmg = clamp(excess * 1.65 + excess * excess * 0.095, 0, cfg.maxHealth)
  const scale = Number.isFinite(cfg.damageScale) ? cfg.damageScale : 1
  return clamp(dmg * scale, 0, cfg.maxHealth)
}

export function createDamageState(cfg = DAMAGE_CONFIG) {
  return {
    health: cfg.maxHealth,
    stage: CRASH_STAGES.HEALTHY,
    spawnImmunity: cfg.spawnImmunitySec,
    cooldown: 0,
    recoverTimer: 0,
    engineCutTimer: 0,
    lastImpactSpeed: 0,
    emitAccSmoke: 0,
    emitAccFlame: 0,
    // Reusable result object (zero per-impact allocations).
    _result: {
      applied: false,
      damage: 0,
      health: cfg.maxHealth,
      stage: CRASH_STAGES.HEALTHY,
      impactKind: 'none',
      exploded: false,
    },
  }
}

export function resetDamageState(state, cfg = DAMAGE_CONFIG, immunitySec = cfg.spawnImmunitySec) {
  state.health = cfg.maxHealth
  state.stage = CRASH_STAGES.HEALTHY
  state.spawnImmunity = Math.max(0, Number(immunitySec) || 0)
  state.cooldown = 0
  state.recoverTimer = 0
  state.engineCutTimer = 0
  state.lastImpactSpeed = 0
  state.emitAccSmoke = 0
  state.emitAccFlame = 0
  return state
}

export function applyCollisionDamage(state, impactSpeed, cfg = DAMAGE_CONFIG) {
  const out = state._result
  const speed = Math.abs(Number(impactSpeed) || 0)
  out.applied = false
  out.damage = 0
  out.health = state.health
  out.stage = state.stage
  out.impactKind = 'none'
  out.exploded = false

  if (speed < cfg.minImpactSpeed) return out
  if (state.spawnImmunity > 0 || state.stage === CRASH_STAGES.EXPLODED || state.cooldown > 0) {
    return out
  }

  const dmg = computeImpactDamage(speed, cfg)
  if (dmg <= 0) return out

  const prevHealth = state.health
  state.health = clamp(prevHealth - dmg, 0, cfg.maxHealth)
  state.cooldown = cfg.hitCooldownSec
  state.lastImpactSpeed = speed
  state.stage = resolveDamageStage(state.health, cfg)

  out.applied = true
  out.damage = prevHealth - state.health
  out.health = state.health
  out.stage = state.stage

  if (state.stage === CRASH_STAGES.EXPLODED) {
    state.recoverTimer = cfg.recoveryDurationSec
    state.engineCutTimer = cfg.engineCutSec
    out.impactKind = 'explosion'
    out.exploded = true
  } else if (speed >= cfg.heavyImpactSpeed) {
    out.impactKind = 'heavy'
  } else if (speed >= cfg.sparkImpactSpeed) {
    out.impactKind = 'medium'
  } else {
    out.impactKind = 'light'
  }
  return out
}

export function stepDamageState(state, dt, cfg = DAMAGE_CONFIG) {
  const step = Number(dt) > 0 ? Number(dt) : 0
  if (state.spawnImmunity > 0) state.spawnImmunity = Math.max(0, state.spawnImmunity - step)
  if (state.cooldown > 0) state.cooldown = Math.max(0, state.cooldown - step)
  if (state.engineCutTimer > 0) state.engineCutTimer = Math.max(0, state.engineCutTimer - step)

  if (state.stage === CRASH_STAGES.EXPLODED) {
    state.recoverTimer = Math.max(0, state.recoverTimer - step)
    if (state.recoverTimer <= 0) {
      resetDamageState(state, cfg, cfg.spawnImmunitySec)
      return true // justRecovered
    }
  }
  return false
}

// Reusable pooled particle buffer for sparks, smoke, and flames.
function createFxPointPool(capacity, { gravity = 0, drag = 1.5, bounceY = -1, bounceRest = 0.4, fadeIn = 0 } = {}) {
  const cap = Math.max(0, Math.floor(capacity))
  const positions = new Float32Array(cap * 3)
  const colors = new Float32Array(cap * 3)
  const vel = new Float32Array(cap * 3)
  const c0 = new Float32Array(cap * 3)
  const c1 = new Float32Array(cap * 3)
  const age = new Float32Array(cap)
  const life = new Float32Array(cap)
  const active = new Uint8Array(cap)

  let activeCap = cap
  let cursor = 0
  let count = 0
  let dirty = false

  for (let i = 0; i < cap; i++) positions[i * 3 + 1] = PARKED_Y

  const clearSlot = (i) => {
    if (active[i]) {
      active[i] = 0
      count--
    }
    const i3 = i * 3
    positions[i3] = 0
    positions[i3 + 1] = PARKED_Y
    positions[i3 + 2] = 0
    colors[i3] = 0
    colors[i3 + 1] = 0
    colors[i3 + 2] = 0
    age[i] = 0
    life[i] = 0
    dirty = true
  }

  return {
    positions,
    colors,
    get activeCap() { return activeCap },
    get activeCount() { return count },
    consumeDirty() {
      const d = dirty
      dirty = false
      return d
    },
    setActiveCap(next) {
      activeCap = Math.max(0, Math.min(cap, Math.floor(next) || 0))
      for (let i = activeCap; i < cap; i++) {
        if (active[i]) clearSlot(i)
      }
      if (cursor >= activeCap) cursor = 0
    },
    spawn(x, y, z, vx, vy, vz, maxLife, r0, g0, b0, r1 = r0, g1 = g0, b1 = b0) {
      if (activeCap <= 0 || maxLife <= 0) return false
      const i = cursor
      cursor = (cursor + 1) % activeCap
      const i3 = i * 3
      if (!active[i]) {
        active[i] = 1
        count++
      }
      positions[i3] = x
      positions[i3 + 1] = y
      positions[i3 + 2] = z
      vel[i3] = vx
      vel[i3 + 1] = vy
      vel[i3 + 2] = vz
      c0[i3] = r0; c0[i3 + 1] = g0; c0[i3 + 2] = b0
      c1[i3] = r1; c1[i3 + 1] = g1; c1[i3 + 2] = b1
      colors[i3] = fadeIn > 0 ? r0 * 0.35 : r0
      colors[i3 + 1] = fadeIn > 0 ? g0 * 0.35 : g0
      colors[i3 + 2] = fadeIn > 0 ? b0 * 0.35 : b0
      age[i] = 0
      life[i] = maxLife
      dirty = true
      return true
    },
    step(dt) {
      if (count <= 0 || dt <= 0) return 0
      const dragFactor = Math.max(0, 1 - dt * drag)
      for (let i = 0; i < activeCap; i++) {
        if (!active[i]) continue
        const nextAge = age[i] + dt
        const maxLife = life[i]
        if (nextAge >= maxLife) {
          clearSlot(i)
          continue
        }
        age[i] = nextAge
        const i3 = i * 3
        let py = positions[i3 + 1] + vel[i3 + 1] * dt
        let vy = vel[i3 + 1] + gravity * dt
        if (bounceY >= 0 && py < bounceY) {
          py = bounceY
          vy = Math.abs(vy) * bounceRest
          vel[i3] *= 0.72
          vel[i3 + 2] *= 0.72
        }
        positions[i3] += vel[i3] * dt
        positions[i3 + 1] = py
        positions[i3 + 2] += vel[i3 + 2] * dt
        vel[i3] *= dragFactor
        vel[i3 + 1] = vy * dragFactor
        vel[i3 + 2] *= dragFactor

        const u = nextAge / maxLife
        const fadeOut = 1 - u
        const fade = fadeIn > 0 && u < fadeIn ? (0.35 + 0.65 * (u / fadeIn)) * fadeOut : fadeOut
        const bri = fade * (fadeIn > 0 ? 1.0 : fadeOut < 0.25 ? fadeOut / 0.25 : 1.0)
        colors[i3] = (c0[i3] + (c1[i3] - c0[i3]) * u) * bri
        colors[i3 + 1] = (c0[i3 + 1] + (c1[i3 + 1] - c0[i3 + 1]) * u) * bri
        colors[i3 + 2] = (c0[i3 + 2] + (c1[i3 + 2] - c0[i3 + 2]) * u) * bri
        dirty = true
      }
      return count
    },
    clear() {
      for (let i = 0; i < cap; i++) clearSlot(i)
      cursor = 0
      count = 0
      dirty = true
    },
  }
}

function makeRadialTexture(size, stops) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const h = size * 0.5
  const grad = ctx.createRadialGradient(h, h, 0, h, h, h)
  for (let i = 0; i < stops.length; i++) {
    grad.addColorStop(stops[i][0], stops[i][1])
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  const tex = new CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

export function createCrashFx(scene, { qualityTier = 'medium' } = {}) {
  const maxB = CRASH_FX_BUDGETS.ultra
  const sparksPool = createFxPointPool(maxB.maxSparks, { gravity: -15, drag: 0.9, bounceY: 0.06, bounceRest: 0.42 })
  const smokePool = createFxPointPool(maxB.maxSmoke, { gravity: 1.5, drag: 1.35, fadeIn: 0.14 })
  const flamePool = createFxPointPool(maxB.maxFlames, { gravity: 3.4, drag: 1.9, fadeIn: 0.08 })

  const sparkTex = makeRadialTexture(32, [
    [0.0, 'rgba(255,255,245,1.0)'],
    [0.35, 'rgba(255,215,120,0.9)'],
    [1.0, 'rgba(255,95,10,0.0)'],
  ])
  // Layered fBM-style volumetric smoke puff with subtle warm sun-lit upper rim tint.
  const smokeTex = (() => {
    if (typeof document === 'undefined') return null
    const size = 96
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const puffs = [
      [48, 48, 34, 0.42, 232, 230, 226],
      [36, 36, 26, 0.34, 255, 248, 234],
      [60, 42, 24, 0.28, 238, 236, 232],
      [44, 62, 25, 0.30, 178, 180, 186],
      [60, 60, 22, 0.22, 162, 166, 174],
    ]
    for (let i = 0; i < puffs.length; i++) {
      const [px, py, rad, alpha, r, g, b] = puffs[i]
      const grad = ctx.createRadialGradient(px, py, 2, px, py, rad)
      grad.addColorStop(0.0, `rgba(${r},${g},${b},${alpha})`)
      grad.addColorStop(0.55, `rgba(${r},${g},${b},${alpha * 0.48})`)
      grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`)
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, size, size)
    }
    const tex = new CanvasTexture(canvas)
    tex.needsUpdate = true
    return tex
  })()
  const flameTex = makeRadialTexture(64, [
    [0.0, 'rgba(255,252,225,1.0)'],
    [0.32, 'rgba(255,180,60,0.9)'],
    [0.7, 'rgba(230,68,16,0.42)'],
    [1.0, 'rgba(120,12,0,0.0)'],
  ])

  const makePoints = (pool, texture, size, opacity) => {
    const geo = new BufferGeometry()
    const posAttr = new BufferAttribute(pool.positions, 3)
    const colAttr = new BufferAttribute(pool.colors, 3)
    geo.setAttribute('position', posAttr)
    geo.setAttribute('color', colAttr)
    const mat = new PointsMaterial({
      size,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: NormalBlending,
      map: texture ?? undefined,
    })
    const pts = new Points(geo, mat)
    pts.frustumCulled = false
    pts.visible = false
    pts.renderOrder = 3
    scene.add(pts)
    return { pts, geo, mat, posAttr, colAttr }
  }

  const sparks = makePoints(sparksPool, sparkTex, 0.40, 0.92)
  const smoke = makePoints(smokePool, smokeTex, 2.05, 0.54)
  const flames = makePoints(flamePool, flameTex, 1.15, 0.68)
  smoke.pts.renderOrder = 2
  flames.pts.renderOrder = 4
  sparks.pts.renderOrder = 5

  // Pooled tumbling carbon-fiber debris chips (single InstancedMesh draw call).
  const debrisCap = maxB.maxDebris
  const debrisGeo = new BoxGeometry(0.24, 0.055, 0.36)
  const debrisMat = new MeshStandardMaterial({ color: 0x20242c, roughness: 0.72, metalness: 0.28 })
  const debrisMesh = new InstancedMesh(debrisGeo, debrisMat, debrisCap)
  debrisMesh.frustumCulled = false
  debrisMesh.visible = false
  debrisMesh.renderOrder = 2
  scene.add(debrisMesh)

  const debrisPos = new Float32Array(debrisCap * 3)
  const debrisVel = new Float32Array(debrisCap * 3)
  const debrisRot = new Float32Array(debrisCap * 3)
  const debrisSpin = new Float32Array(debrisCap * 3)
  const debrisScale = new Float32Array(debrisCap)
  const debrisAge = new Float32Array(debrisCap)
  const debrisLife = new Float32Array(debrisCap)
  const debrisActive = new Uint8Array(debrisCap)
  let debrisActiveCap = debrisCap
  let debrisCursor = 0
  let debrisCount = 0

  const scratchPos = new Vector3()
  const scratchScale = new Vector3()
  const scratchEuler = new Euler()
  const scratchQuat = new Quaternion()
  const scratchMat = new Matrix4()
  const scratchEmitter = new Vector3()
  const scratchCarQ = new Quaternion()

  const parkDebris = (i) => {
    if (debrisActive[i]) {
      debrisActive[i] = 0
      debrisCount--
    }
    debrisAge[i] = 0
    debrisLife[i] = 0
    scratchPos.set(0, PARKED_Y, 0)
    scratchScale.set(0, 0, 0)
    scratchQuat.identity()
    scratchMat.compose(scratchPos, scratchQuat, scratchScale)
    debrisMesh.setMatrixAt(i, scratchMat)
  }
  for (let i = 0; i < debrisCap; i++) parkDebris(i)
  debrisMesh.instanceMatrix.needsUpdate = true

  // Pooled fireball flash cores.
  const flashGeo = new SphereGeometry(1.0, 10, 8)
  const flashes = []
  for (let i = 0; i < maxB.maxFlashes; i++) {
    const mat = new MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
    })
    const mesh = new Mesh(flashGeo, mat)
    mesh.visible = false
    mesh.renderOrder = 6
    scene.add(mesh)
    flashes.push({ mesh, mat, active: false, age: 0, life: 0.45, maxScale: 4.8 })
  }
  let flashCap = maxB.maxFlashes
  let flashCursor = 0

  // Pooled shockwave rings.
  const ringGeo = new RingGeometry(0.68, 1.0, 28)
  ringGeo.rotateX(-Math.PI / 2)
  const rings = []
  for (let i = 0; i < maxB.maxShockwaves; i++) {
    const mat = new MeshBasicMaterial({
      color: 0xff9b3d,
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending,
    })
    const mesh = new Mesh(ringGeo, mat)
    mesh.visible = false
    mesh.renderOrder = 5
    scene.add(mesh)
    rings.push({ mesh, mat, active: false, age: 0, life: 0.56, maxScale: 10.5 })
  }
  let ringCap = maxB.maxShockwaves
  let ringCursor = 0

  // Deterministic LCG PRNG (zero allocations).
  let seed = 918273
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }

  let budget = getCrashFxBudget(qualityTier)
  const applyQuality = (tier) => {
    budget = getCrashFxBudget(tier)
    sparksPool.setActiveCap(budget.maxSparks)
    smokePool.setActiveCap(budget.maxSmoke)
    flamePool.setActiveCap(budget.maxFlames)
    debrisActiveCap = budget.maxDebris
    for (let i = debrisActiveCap; i < debrisCap; i++) {
      if (debrisActive[i]) parkDebris(i)
    }
    if (debrisCursor >= debrisActiveCap) debrisCursor = 0
    debrisMesh.instanceMatrix.needsUpdate = true

    flashCap = budget.maxFlashes
    for (let i = flashCap; i < flashes.length; i++) {
      flashes[i].active = false
      flashes[i].mesh.visible = false
    }
    if (flashCursor >= flashCap) flashCursor = 0

    ringCap = budget.maxShockwaves
    for (let i = ringCap; i < rings.length; i++) {
      rings[i].active = false
      rings[i].mesh.visible = false
    }
    if (ringCursor >= ringCap) ringCursor = 0

    const blend = budget.additiveGlow ? AdditiveBlending : NormalBlending
    sparks.mat.blending = blend
    sparks.mat.size = budget.additiveGlow ? 0.44 : 0.34
    sparks.mat.needsUpdate = true
    // Keep steady fire flames in NormalBlending so they never blow out into a blinding halo over the car.
    flames.mat.blending = NormalBlending
    flames.mat.size = budget.additiveGlow ? 1.18 : 1.02
    flames.mat.opacity = budget.additiveGlow ? 0.68 : 0.58
    flames.mat.needsUpdate = true

    for (let i = 0; i < flashes.length; i++) {
      flashes[i].mat.blending = blend
      flashes[i].mat.needsUpdate = true
    }
    for (let i = 0; i < rings.length; i++) {
      rings[i].mat.blending = blend
      rings[i].mat.needsUpdate = true
    }
  }
  applyQuality(qualityTier)

  const spawnDebrisPiece = (x, y, z, vx, vy, vz, scale, life) => {
    if (debrisActiveCap <= 0) return
    const i = debrisCursor
    debrisCursor = (debrisCursor + 1) % debrisActiveCap
    const i3 = i * 3
    if (!debrisActive[i]) {
      debrisActive[i] = 1
      debrisCount++
    }
    debrisPos[i3] = x; debrisPos[i3 + 1] = y; debrisPos[i3 + 2] = z
    debrisVel[i3] = vx; debrisVel[i3 + 1] = vy; debrisVel[i3 + 2] = vz
    debrisRot[i3] = rand() * 6.28; debrisRot[i3 + 1] = rand() * 6.28; debrisRot[i3 + 2] = rand() * 6.28
    debrisSpin[i3] = (rand() - 0.5) * 14
    debrisSpin[i3 + 1] = (rand() - 0.5) * 14
    debrisSpin[i3 + 2] = (rand() - 0.5) * 14
    debrisScale[i] = scale
    debrisAge[i] = 0
    debrisLife[i] = life
    debrisMesh.visible = true
  }

  const emitImpact = (x, y, z, nx = 0, ny = 1, nz = 0, impactKind = 'medium', intensity = 0.5) => {
    const k = clamp(Number(intensity) || 0.5, 0.2, 1.0)
    const dirX = Number.isFinite(nx) ? nx : 0
    const dirY = Number.isFinite(ny) ? Math.max(0.15, ny) : 0.6
    const dirZ = Number.isFinite(nz) ? nz : 0

    const sparkCount = impactKind === 'explosion'
      ? Math.min(budget.maxSparks, 38)
      : impactKind === 'heavy'
        ? Math.min(budget.maxSparks, 22)
        : Math.min(budget.maxSparks, Math.max(6, Math.round(12 * k)))
    const sparkSpeed = impactKind === 'explosion' ? 18 : 8 + k * 9
    for (let i = 0; i < sparkCount; i++) {
      const spread = 0.75 + rand() * 0.9
      const vx = dirX * sparkSpeed * (0.3 + rand() * 0.7) + (rand() - 0.5) * sparkSpeed * spread
      const vy = 2.0 + rand() * (impactKind === 'explosion' ? 12 : 6.5) * k
      const vz = dirZ * sparkSpeed * (0.3 + rand() * 0.7) + (rand() - 0.5) * sparkSpeed * spread
      sparksPool.spawn(
        x + (rand() - 0.5) * 0.35,
        Math.max(0.25, y + (rand() - 0.5) * 0.25),
        z + (rand() - 0.5) * 0.35,
        vx, vy, vz,
        0.38 + rand() * (impactKind === 'explosion' ? 0.65 : 0.32),
        1.0, 0.96, 0.76,
        1.0, 0.38, 0.06
      )
    }

    const chipCount = impactKind === 'explosion'
      ? Math.min(budget.maxDebris, 16)
      : impactKind === 'heavy'
        ? Math.min(budget.maxDebris, 7)
        : Math.min(budget.maxDebris, 3)
    const chipScaleBase = impactKind === 'explosion' ? 1.15 : 0.65
    const chipSpeed = impactKind === 'explosion' ? 14 : 5.5 + k * 5.5
    for (let i = 0; i < chipCount; i++) {
      spawnDebrisPiece(
        x + (rand() - 0.5) * 0.6,
        Math.max(0.3, y + 0.15),
        z + (rand() - 0.5) * 0.6,
        dirX * 3.5 + (rand() - 0.5) * chipSpeed,
        3.2 + rand() * (impactKind === 'explosion' ? 9.5 : 5.0),
        dirZ * 3.5 + (rand() - 0.5) * chipSpeed,
        chipScaleBase + rand() * (impactKind === 'explosion' ? 0.75 : 0.4),
        0.9 + rand() * (impactKind === 'explosion' ? 1.1 : 0.7)
      )
    }

    if (impactKind === 'heavy' || impactKind === 'explosion') {
      const smokeCount = impactKind === 'explosion'
        ? Math.min(budget.maxSmoke, 20)
        : Math.min(budget.maxSmoke, 8)
      for (let i = 0; i < smokeCount; i++) {
        const dark = impactKind === 'explosion' ? 0.14 + rand() * 0.16 : 0.52 + rand() * 0.16
        smokePool.spawn(
          x + (rand() - 0.5) * 1.1,
          Math.max(0.45, y + rand() * 0.6),
          z + (rand() - 0.5) * 1.1,
          (rand() - 0.5) * (impactKind === 'explosion' ? 8.0 : 3.2),
          1.8 + rand() * (impactKind === 'explosion' ? 5.8 : 2.8),
          (rand() - 0.5) * (impactKind === 'explosion' ? 8.0 : 3.2),
          impactKind === 'explosion' ? 1.3 + rand() * 1.0 : 0.8 + rand() * 0.55,
          dark, dark, dark + 0.02,
          0.12, 0.12, 0.14
        )
      }
    }

    if (impactKind === 'explosion') {
      const flameBurst = Math.min(budget.maxFlames, 24)
      for (let i = 0; i < flameBurst; i++) {
        flamePool.spawn(
          x + (rand() - 0.5) * 1.4,
          Math.max(0.45, y + 0.35 + rand() * 0.5),
          z + (rand() - 0.5) * 1.4,
          (rand() - 0.5) * 9.5,
          2.8 + rand() * 7.5,
          (rand() - 0.5) * 9.5,
          0.42 + rand() * 0.52,
          1.0, 0.94, 0.55,
          0.95, 0.18, 0.02
        )
      }
      if (flashCap > 0) {
        const f = flashes[flashCursor]
        flashCursor = (flashCursor + 1) % flashCap
        f.active = true
        f.age = 0
        f.life = 0.24
        f.maxScale = budget.additiveGlow ? 2.6 : 2.0
        f.mesh.position.set(x, Math.max(0.9, y + 0.5), z)
        f.mesh.scale.setScalar(0.4)
        f.mat.color.setHex(0xffd27a)
        f.mat.opacity = 0.72
        f.mesh.visible = true
      }
      if (ringCap > 0) {
        const r = rings[ringCursor]
        ringCursor = (ringCursor + 1) % ringCap
        r.active = true
        r.age = 0
        r.life = 0.42
        r.maxScale = budget.additiveGlow ? 6.5 : 5.0
        r.mesh.position.set(x, 0.25, z)
        r.mesh.scale.setScalar(0.5)
        r.mat.color.setHex(0xff9b3d)
        r.mat.opacity = 0.65
        r.mesh.visible = true
      }
    }
  }

  // Emit continuous engine smoke / fire plumes from the rear deck of a damaged car.
  const emitCarDamage = (car, damageState, dt) => {
    if (!damageState || dt <= 0) return
    const stage = damageState.stage
    if (stage === CRASH_STAGES.HEALTHY) {
      damageState.emitAccSmoke = 0
      damageState.emitAccFlame = 0
      return
    }

    const body = car.body
    scratchCarQ.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w)
    scratchEmitter.set(0, 0.52, -1.25).applyQuaternion(scratchCarQ)
    const ex = body.position.x + scratchEmitter.x
    const ey = Math.max(0.45, body.position.y + scratchEmitter.y)
    const ez = body.position.z + scratchEmitter.z
    const bvx = body.velocity.x * 0.25
    const bvz = body.velocity.z * 0.25

    const smokeRate = stage === CRASH_STAGES.SMOKE ? 14 : (stage === CRASH_STAGES.FIRE ? 24 : 32)
    damageState.emitAccSmoke += dt * smokeRate
    const smokeCount = Math.min(4, damageState.emitAccSmoke | 0)
    if (smokeCount > 0) {
      damageState.emitAccSmoke -= smokeCount
      for (let i = 0; i < smokeCount; i++) {
        const isLight = stage === CRASH_STAGES.SMOKE
        const base = isLight ? (0.76 + rand() * 0.14) : (0.16 + rand() * 0.14)
        smokePool.spawn(
          ex + (rand() - 0.5) * 0.42,
          ey + rand() * 0.22,
          ez + (rand() - 0.5) * 0.42,
          bvx + (rand() - 0.5) * 1.4,
          1.7 + rand() * (isLight ? 1.5 : 2.9),
          bvz + (rand() - 0.5) * 1.4,
          isLight ? 0.72 + rand() * 0.35 : 0.95 + rand() * 0.55,
          base, base, base + (isLight ? 0.03 : 0.01),
          isLight ? 0.5 : 0.08, isLight ? 0.52 : 0.08, isLight ? 0.56 : 0.09
        )
      }
    }

    if (stage === CRASH_STAGES.FIRE || stage === CRASH_STAGES.EXPLODED) {
      const flameRate = stage === CRASH_STAGES.EXPLODED ? 28 : 18
      damageState.emitAccFlame += dt * flameRate
      const flameCount = Math.min(4, damageState.emitAccFlame | 0)
      if (flameCount > 0) {
        damageState.emitAccFlame -= flameCount
        for (let i = 0; i < flameCount; i++) {
          const hot = rand()
          flamePool.spawn(
            ex + (rand() - 0.5) * 0.46,
            ey + 0.05 + rand() * 0.25,
            ez + (rand() - 0.5) * 0.46,
            bvx + (rand() - 0.5) * 1.8,
            2.1 + rand() * (stage === CRASH_STAGES.EXPLODED ? 3.8 : 2.4),
            bvz + (rand() - 0.5) * 1.8,
            0.22 + rand() * 0.24,
            1.0, hot > 0.45 ? 0.78 : 0.42, hot > 0.7 ? 0.24 : 0.05,
            0.88, 0.12, 0.02
          )
        }
      }
    } else {
      damageState.emitAccFlame = 0
    }
  }

  const update = (dt) => {
    if (dt <= 0) return
    sparksPool.step(dt)
    smokePool.step(dt)
    flamePool.step(dt)

    if (sparksPool.consumeDirty()) {
      sparks.posAttr.needsUpdate = true
      sparks.colAttr.needsUpdate = true
      sparks.pts.visible = sparksPool.activeCount > 0
    }
    if (smokePool.consumeDirty()) {
      smoke.posAttr.needsUpdate = true
      smoke.colAttr.needsUpdate = true
      smoke.pts.visible = smokePool.activeCount > 0
    }
    if (flamePool.consumeDirty()) {
      flames.posAttr.needsUpdate = true
      flames.colAttr.needsUpdate = true
      flames.pts.visible = flamePool.activeCount > 0
    }

    if (debrisCount > 0) {
      for (let i = 0; i < debrisActiveCap; i++) {
        if (!debrisActive[i]) continue
        const nextAge = debrisAge[i] + dt
        const maxLife = debrisLife[i]
        if (nextAge >= maxLife) {
          parkDebris(i)
          continue
        }
        debrisAge[i] = nextAge
        const i3 = i * 3
        let py = debrisPos[i3 + 1] + debrisVel[i3 + 1] * dt
        let vy = debrisVel[i3 + 1] - 15.0 * dt
        if (py < 0.04) {
          py = 0.04
          vy = Math.abs(vy) * 0.36
          debrisVel[i3] *= 0.68
          debrisVel[i3 + 2] *= 0.68
          debrisSpin[i3] *= 0.65
          debrisSpin[i3 + 1] *= 0.65
          debrisSpin[i3 + 2] *= 0.65
        }
        debrisPos[i3] += debrisVel[i3] * dt
        debrisPos[i3 + 1] = py
        debrisPos[i3 + 2] += debrisVel[i3 + 2] * dt
        debrisVel[i3 + 1] = vy
        debrisRot[i3] += debrisSpin[i3] * dt
        debrisRot[i3 + 1] += debrisSpin[i3 + 1] * dt
        debrisRot[i3 + 2] += debrisSpin[i3 + 2] * dt

        const u = nextAge / maxLife
        const s = debrisScale[i] * (u > 0.72 ? (1 - (u - 0.72) / 0.28) : 1.0)
        scratchPos.set(debrisPos[i3], py, debrisPos[i3 + 2])
        scratchEuler.set(debrisRot[i3], debrisRot[i3 + 1], debrisRot[i3 + 2])
        scratchQuat.setFromEuler(scratchEuler)
        scratchScale.set(s, s, s)
        scratchMat.compose(scratchPos, scratchQuat, scratchScale)
        debrisMesh.setMatrixAt(i, scratchMat)
      }
      debrisMesh.instanceMatrix.needsUpdate = true
      debrisMesh.visible = debrisCount > 0
    }

    for (let i = 0; i < flashCap; i++) {
      const f = flashes[i]
      if (!f.active) continue
      f.age += dt
      if (f.age >= f.life) {
        f.active = false
        f.mesh.visible = false
        continue
      }
      const u = f.age / f.life
      f.mesh.scale.setScalar(0.45 + (1 - (1 - u) * (1 - u)) * f.maxScale)
      if (u < 0.25) f.mat.color.setHex(0xfff4b8)
      else if (u < 0.6) f.mat.color.setHex(0xff7a1a)
      else f.mat.color.setHex(0xc92508)
      f.mat.opacity = (1 - u) * (1 - u) * 0.92
    }

    for (let i = 0; i < ringCap; i++) {
      const r = rings[i]
      if (!r.active) continue
      r.age += dt
      if (r.age >= r.life) {
        r.active = false
        r.mesh.visible = false
        continue
      }
      const u = r.age / r.life
      r.mesh.scale.setScalar(0.6 + (1 - (1 - u) * (1 - u)) * r.maxScale)
      r.mat.opacity = (1 - u) * 0.88
    }
  }

  const clear = () => {
    sparksPool.clear()
    smokePool.clear()
    flamePool.clear()
    sparks.posAttr.needsUpdate = true
    sparks.colAttr.needsUpdate = true
    smoke.posAttr.needsUpdate = true
    smoke.colAttr.needsUpdate = true
    flames.posAttr.needsUpdate = true
    flames.colAttr.needsUpdate = true
    sparks.pts.visible = false
    smoke.pts.visible = false
    flames.pts.visible = false
    sparksPool.consumeDirty()
    smokePool.consumeDirty()
    flamePool.consumeDirty()

    for (let i = 0; i < debrisCap; i++) parkDebris(i)
    debrisCursor = 0
    debrisCount = 0
    debrisMesh.instanceMatrix.needsUpdate = true
    debrisMesh.visible = false

    for (let i = 0; i < flashes.length; i++) {
      flashes[i].active = false
      flashes[i].mesh.visible = false
    }
    for (let i = 0; i < rings.length; i++) {
      rings[i].active = false
      rings[i].mesh.visible = false
    }
  }

  const dispose = () => {
    clear()
    for (const layer of [sparks, smoke, flames]) {
      scene.remove(layer.pts)
      layer.geo.dispose()
      layer.mat.dispose()
    }
    sparkTex?.dispose?.()
    smokeTex?.dispose?.()
    flameTex?.dispose?.()

    scene.remove(debrisMesh)
    debrisGeo.dispose()
    debrisMat.dispose()

    for (let i = 0; i < flashes.length; i++) {
      scene.remove(flashes[i].mesh)
      flashes[i].mat.dispose()
    }
    flashGeo.dispose()

    for (let i = 0; i < rings.length; i++) {
      scene.remove(rings[i].mesh)
      rings[i].mat.dispose()
    }
    ringGeo.dispose()
  }

  return {
    applyQuality,
    emitImpact,
    emitCarDamage,
    update,
    clear,
    dispose,
    getBudget: () => budget,
    getStats: () => ({
      sparks: sparksPool.activeCount,
      smoke: smokePool.activeCount,
      flames: flamePool.activeCount,
      debris: debrisCount,
    }),
  }
}
