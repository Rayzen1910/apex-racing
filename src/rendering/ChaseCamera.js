import { Vector3 } from 'three'
export function createChaseCamera(camera) {
  const fwd = new Vector3()
  let yaw = null, y = 0
  let shake = 0
  let shakePhase = 0
  const damp = (rate, dt) => 1 - Math.exp(-rate * dt)
  return {
    snap() { yaw = null; shake = 0 },
    addShake(intensity = 0.5) {
      const clamped = Math.max(0, Math.min(1, Number(intensity) || 0))
      if (clamped > shake) shake = clamped
    },
    update(target, kmh, dt) {
      fwd.set(0, 0, 1).applyQuaternion(target.quaternion)
      const want = Math.atan2(fwd.x, fwd.z), p = target.position
      if (yaw === null) { yaw = want; y = p.y }
      // Slightly faster corner follow damping with clamped vertical drift to reduce shake
      yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * damp(6.5, dt)
      y += (Math.min(Math.max(p.y, 0.2), 3.0) - y) * damp(10, dt)
      let sx = 0, sy = 0
      if (shake > 0.005) {
        shakePhase += dt * 52
        const amp = shake * 0.14
        sx = Math.sin(shakePhase * 1.7) * amp
        sy = Math.cos(shakePhase * 2.3) * amp * 0.7
        shake *= Math.exp(-10 * dt)
      } else {
        shake = 0
      }
      const s = Math.min(kmh / 300, 1), dist = (6.5 + s * 1.5) * Math.min(1.6, Math.max(1, 1 / Math.sqrt(camera.aspect))) // pull back in portrait
      camera.position.set(p.x - Math.sin(yaw) * dist + sx, y + 2.35 + sy, p.z - Math.cos(yaw) * dist)
      camera.lookAt(p.x + Math.sin(yaw) * 4, y + 0.65, p.z + Math.cos(yaw) * 4)
      const fov = 60 + s * 12
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * damp(3, dt); camera.updateProjectionMatrix() }
    },
  }
}
