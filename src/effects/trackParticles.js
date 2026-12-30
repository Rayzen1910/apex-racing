// Lightweight fixed-size pooled Points particle system for gravel dust and tire smoke.
// Zero per-frame heap allocations; single draw call when enabled; disabled on low tier.
import {
  BufferGeometry,
  BufferAttribute,
  PointsMaterial,
  Points,
  CanvasTexture,
  NormalBlending,
  Vector3,
} from 'three'

const PARKED_Y = -9999

export function createParticlePool(capacity = 0) {
  const cap = Number.isFinite(capacity) && capacity > 0 ? Math.floor(capacity) : 0
  const positions = new Float32Array(cap * 3)
  const colors = new Float32Array(cap * 3)
  const velocities = new Float32Array(cap * 3)
  const baseColors = new Float32Array(cap * 3)
  const ages = new Float32Array(cap)
  const lifetimes = new Float32Array(cap)
  const active = new Uint8Array(cap)

  let activeCap = cap
  let cursor = 0
  let activeCount = 0

  for (let i = 0; i < cap; i++) positions[i * 3 + 1] = PARKED_Y

  const clearSlot = (i) => {
    if (active[i]) {
      active[i] = 0
      activeCount--
    }
    ages[i] = 0
    lifetimes[i] = 0
    const i3 = i * 3
    positions[i3] = 0
    positions[i3 + 1] = PARKED_Y
    positions[i3 + 2] = 0
    colors[i3] = 0
    colors[i3 + 1] = 0
    colors[i3 + 2] = 0
  }

  return {
    capacity: cap,
    positions,
    colors,
    get activeCap() { return activeCap },
    get activeCount() { return activeCount },
    setActiveCap(nextCap) {
      const clamped = Number.isFinite(nextCap) ? Math.max(0, Math.min(cap, Math.floor(nextCap))) : 0
      activeCap = clamped
      if (activeCap === 0) {
        this.clear()
        return 0
      }
      for (let i = activeCap; i < cap; i++) {
        if (active[i]) clearSlot(i)
      }
      if (cursor >= activeCap) cursor = 0
      return activeCap
    },
    spawn(x, y, z, vx, vy, vz, life, r, g, b) {
      if (activeCap <= 0 || life <= 0) return false
      const i = cursor
      cursor = (cursor + 1) % activeCap
      const i3 = i * 3
      if (!active[i]) {
        active[i] = 1
        activeCount++
      }
      positions[i3] = x
      positions[i3 + 1] = y
      positions[i3 + 2] = z
      velocities[i3] = vx
      velocities[i3 + 1] = vy
      velocities[i3 + 2] = vz
      baseColors[i3] = r
      baseColors[i3 + 1] = g
      baseColors[i3 + 2] = b
      colors[i3] = r
      colors[i3 + 1] = g
      colors[i3 + 2] = b
      ages[i] = 0
      lifetimes[i] = life
      return true
    },
    step(dt) {
      if (activeCap <= 0 || dt <= 0) return activeCount
      const drag = Math.max(0, 1 - dt * 2.2)
      for (let i = 0; i < activeCap; i++) {
        if (!active[i]) continue
        const nextAge = ages[i] + dt
        if (nextAge >= lifetimes[i]) {
          clearSlot(i)
          continue
        }
        ages[i] = nextAge
        const i3 = i * 3
        positions[i3] += velocities[i3] * dt
        positions[i3 + 1] += velocities[i3 + 1] * dt
        positions[i3 + 2] += velocities[i3 + 2] * dt
        velocities[i3] *= drag
        velocities[i3 + 1] = velocities[i3 + 1] * drag + dt * 0.35
        velocities[i3 + 2] *= drag

        const fade = 1 - nextAge / lifetimes[i]
        colors[i3] = baseColors[i3] * fade
        colors[i3 + 1] = baseColors[i3 + 1] * fade
        colors[i3 + 2] = baseColors[i3 + 2] * fade
      }
      return activeCount
    },
    clear() {
      for (let i = 0; i < cap; i++) clearSlot(i)
      cursor = 0
      activeCount = 0
    },
  }
}

function createSoftDotTexture() {
  if (typeof document === 'undefined') return null
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  // Layered billow puff with gentle warm sun-lit upper highlight
  const puffs = [
    [32, 32, 24, 0.50, 242, 242, 240],
    [24, 24, 17, 0.36, 255, 249, 236],
    [41, 29, 16, 0.28, 226, 228, 232],
    [33, 42, 17, 0.26, 185, 188, 194],
  ]
  for (let i = 0; i < puffs.length; i++) {
    const [px, py, rad, alpha, r, g, b] = puffs[i]
    const grad = ctx.createRadialGradient(px, py, 1, px, py, rad)
    grad.addColorStop(0, `rgba(${r},${g},${b},${alpha})`)
    grad.addColorStop(0.55, `rgba(${r},${g},${b},${alpha * 0.45})`)
    grad.addColorStop(1, `rgba(${r},${g},${b},0.0)`)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
  }
  const tex = new CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

export function createTrackParticles(scene, { maxParticles = 160 } = {}) {
  const pool = createParticlePool(maxParticles)
  const geometry = new BufferGeometry()
  const posAttr = new BufferAttribute(pool.positions, 3)
  const colAttr = new BufferAttribute(pool.colors, 3)
  geometry.setAttribute('position', posAttr)
  geometry.setAttribute('color', colAttr)

  const spriteTex = createSoftDotTexture()
  const material = new PointsMaterial({
    size: 1.15,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: NormalBlending,
    map: spriteTex ?? undefined,
  })

  const points = new Points(geometry, material)
  points.frustumCulled = false
  points.visible = false
  scene.add(points)

  let enabled = false
  let emitAcc = 0
  let emitAccDust = 0
  let seed = 1337
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return (seed >>> 0) / 4294967296
  }
  const exhaustScratch = new Vector3()

  return {
    pool,
    points,
    get enabled() { return enabled },
    setEnabled(nextEnabled, maxCap = maxParticles) {
      enabled = Boolean(nextEnabled) && maxCap > 0
      pool.setActiveCap(enabled ? maxCap : 0)
      points.visible = enabled
      if (!enabled) {
        posAttr.needsUpdate = true
        colAttr.needsUpdate = true
      }
    },
    emitCarEffects(car, offTrack, dt) {
      if (!enabled || dt <= 0) return
      const speed = car.state.speed
      const brakeLock = car.state.brake > 0.72 && speed > 16
      const shouldDust = offTrack && speed > 4

      if (brakeLock || shouldDust) {
        emitAcc += dt * (shouldDust ? 36 : 24)
        const count = emitAcc | 0
        if (count > 0) {
          emitAcc -= count
          const wheels = car.vehicle.wheelInfos
          const n = Math.min(count, 4)
          for (let k = 0; k < n; k++) {
            const wi = wheels[shouldDust ? (k % 4) : (2 + (k % 2))]
            const wp = wi.worldTransform.position
            const jx = (rand() - 0.5) * 0.45
            const jz = (rand() - 0.5) * 0.45
            if (shouldDust) {
              pool.spawn(
                wp.x + jx, Math.max(0.15, wp.y - 0.1), wp.z + jz,
                (rand() - 0.5) * 1.4, 0.9 + rand() * 0.9, (rand() - 0.5) * 1.4,
                0.55 + rand() * 0.3,
                0.76, 0.68, 0.54
              )
            } else {
              pool.spawn(
                wp.x + jx, Math.max(0.12, wp.y - 0.12), wp.z + jz,
                (rand() - 0.5) * 0.9, 0.55 + rand() * 0.5, (rand() - 0.5) * 0.9,
                0.42 + rand() * 0.25,
                0.86, 0.88, 0.9
              )
            }
          }
        }
      } else {
        emitAcc = 0
      }

      // Exhaust shimmer: subtle warm particles trailing from the engine, always on when running.
      const exhaustRate = speed > 2 ? 18 : 0
      if (exhaustRate > 0) {
        emitAcc += dt * exhaustRate
        const count = emitAcc | 0
        if (count > 0) {
          emitAcc -= count
          const body = car.vehicle ? car.vehicle.chassisBody : null
          if (body) {
            exhaustScratch.set(0, 0.18, -1.35).applyQuaternion(body.quaternion)
            const ex = body.position.x + exhaustScratch.x
            const ey = Math.max(0.15, body.position.y + exhaustScratch.y)
            const ez = body.position.z + exhaustScratch.z
            const bvx = body.velocity.x * 0.15
            const bvz = body.velocity.z * 0.15
            for (let k = 0; k < Math.min(count, 3); k++) {
              pool.spawn(
                ex + (rand() - 0.5) * 0.25,
                ey + rand() * 0.15,
                ez + (rand() - 0.5) * 0.25,
                bvx + (rand() - 0.5) * 0.6,
                0.25 + rand() * 0.4,
                bvz + (rand() - 0.5) * 0.6,
                0.35 + rand() * 0.25,
                0.95, 0.75, 0.45
              )
            }
          }
        }
      }

      // High-speed rear tire dust/heat haze past 180 km/h (cheap particle wisps; pairs with ultra heat haze).
      const fastDust = speed > 180 / 3.6
      if (fastDust && enabled) {
        emitAccDust += dt * 14
        const dCount = emitAccDust | 0
        if (dCount > 0) {
          emitAccDust -= dCount
          const body = car.vehicle ? car.vehicle.chassisBody : null
          if (body) {
            exhaustScratch.set((rand() - 0.5) * 0.9, 0.05 + rand() * 0.12, -1.9 - rand() * 0.4).applyQuaternion(body.quaternion)
            const dx = body.position.x + exhaustScratch.x
            const dy = Math.max(0.08, body.position.y + exhaustScratch.y)
            const dz = body.position.z + exhaustScratch.z
            for (let k = 0; k < Math.min(dCount, 2); k++) {
              pool.spawn(dx + (rand() - 0.5) * 0.2, dy, dz + (rand() - 0.5) * 0.2,
                -body.velocity.x * 0.06 + (rand() - 0.5) * 0.5, 0.35 + rand() * 0.35, -body.velocity.z * 0.06 + (rand() - 0.5) * 0.5,
                0.28 + rand() * 0.18, 0.86, 0.82, 0.74)
            }
          }
        }
      } else {
        emitAccDust = 0
      }

      pool.step(dt)
      posAttr.needsUpdate = true
      colAttr.needsUpdate = true
    },
    clear() {
      emitAcc = 0
      emitAccDust = 0
      pool.clear()
      posAttr.needsUpdate = true
      colAttr.needsUpdate = true
    },
    dispose() {
      scene.remove(points)
      geometry.dispose()
      material.dispose()
      spriteTex?.dispose?.()
    },
  }
}
