// Fixed-size zero-allocation skidmark quad pool for asphalt tire marks (High+ tier).
// Single draw call using pre-allocated Float32Array buffers; ring-buffer overwrite on wrap.
import {
  BufferGeometry,
  BufferAttribute,
  MeshBasicMaterial,
  Mesh,
  DoubleSide,
} from 'three'

const PARKED_Y = -9999

export function createSkidmarkPool(capacity = 192) {
  const cap = Number.isFinite(capacity) && capacity > 0 ? Math.floor(capacity) : 0
  // 4 vertices per quad, 3 floats per vertex
  const positions = new Float32Array(cap * 4 * 3)
  const alphas = new Float32Array(cap)
  // 6 indices per quad (2 triangles)
  const indices = new Uint32Array(cap * 6)
  for (let i = 0; i < cap; i++) {
    const v = i * 4
    const k = i * 6
    indices[k] = v
    indices[k + 1] = v + 1
    indices[k + 2] = v + 2
    indices[k + 3] = v + 1
    indices[k + 4] = v + 3
    indices[k + 5] = v + 2
    for (let j = 0; j < 4; j++) positions[(v + j) * 3 + 1] = PARKED_Y
  }

  let cursor = 0
  let activeCount = 0

  const parkQuad = (i) => {
    const base = i * 4 * 3
    for (let j = 0; j < 4; j++) {
      positions[base + j * 3] = 0
      positions[base + j * 3 + 1] = PARKED_Y
      positions[base + j * 3 + 2] = 0
    }
    alphas[i] = 0
  }

  return {
    capacity: cap,
    positions,
    indices,
    alphas,
    get cursor() { return cursor },
    get activeCount() { return activeCount },
    pushQuad(x0, z0, x1, z1, width = 0.28, y = 0.022, alpha = 0.45) {
      if (cap <= 0) return false
      const dx = x1 - x0
      const dz = z1 - z0
      const len = Math.hypot(dx, dz)
      if (len < 0.05 || len > 8) return false

      const hw = width * 0.5
      const nx = (-dz / len) * hw
      const nz = (dx / len) * hw
      const i = cursor
      cursor = (cursor + 1) % cap
      if (alphas[i] === 0) activeCount++
      alphas[i] = Math.max(0.05, Math.min(1, alpha))

      const b = i * 12
      positions[b] = x0 - nx; positions[b + 1] = y; positions[b + 2] = z0 - nz
      positions[b + 3] = x0 + nx; positions[b + 4] = y; positions[b + 5] = z0 + nz
      positions[b + 6] = x1 - nx; positions[b + 7] = y; positions[b + 8] = z1 - nz
      positions[b + 9] = x1 + nx; positions[b + 10] = y; positions[b + 11] = z1 + nz
      return true
    },
    clear() {
      for (let i = 0; i < cap; i++) parkQuad(i)
      cursor = 0
      activeCount = 0
    },
  }
}

export function createSkidmarks(scene, { maxQuads = 192 } = {}) {
  const pool = createSkidmarkPool(maxQuads)
  const geometry = new BufferGeometry()
  const posAttr = new BufferAttribute(pool.positions, 3)
  geometry.setAttribute('position', posAttr)
  geometry.setIndex(new BufferAttribute(pool.indices, 1))

  const material = new MeshBasicMaterial({
    color: 0x0b0d10,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })

  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 1
  scene.add(mesh)

  let enabled = false
  const prevValid = new Uint8Array(4)
  const prevX = new Float32Array(4)
  const prevZ = new Float32Array(4)

  const resetHistory = () => {
    for (let i = 0; i < 4; i++) prevValid[i] = 0
  }

  return {
    pool,
    mesh,
    get enabled() { return enabled },
    setEnabled(nextEnabled) {
      enabled = Boolean(nextEnabled)
      mesh.visible = enabled
      if (!enabled) resetHistory()
    },
    emitFromCar(car, offTrack) {
      if (!enabled) return
      const speed = car.state.speed
      const braking = car.state.brake > 0.6 && speed > 10
      const sliding = Math.abs(car.state.steerAngle) > 0.2 && speed > 22
      if (offTrack || (!braking && !sliding)) {
        resetHistory()
        return
      }
      const wheels = car.vehicle.wheelInfos
      let changed = false
      for (let i = 2; i < 4; i++) {
        const wp = wheels[i].worldTransform.position
        if (prevValid[i]) {
          const dist = Math.hypot(wp.x - prevX[i], wp.z - prevZ[i])
          if (dist >= 0.35) {
            if (pool.pushQuad(prevX[i], prevZ[i], wp.x, wp.z, 0.32, 0.024, braking ? 0.5 : 0.32)) {
              changed = true
            }
            prevX[i] = wp.x
            prevZ[i] = wp.z
          }
        } else {
          prevValid[i] = 1
          prevX[i] = wp.x
          prevZ[i] = wp.z
        }
      }
      if (changed) posAttr.needsUpdate = true
    },
    clear() {
      pool.clear()
      resetHistory()
      posAttr.needsUpdate = true
    },
    dispose() {
      scene.remove(mesh)
      geometry.dispose()
      material.dispose()
    },
  }
}
