import { Vector3 } from 'three'
export function createChaseCamera(camera) {
  const fwd = new Vector3()
  let yaw = null, y = 0
  const damp = (rate, dt) => 1 - Math.exp(-rate * dt)
  return {
    snap() { yaw = null },
    update(target, kmh, dt) {
      fwd.set(0, 0, 1).applyQuaternion(target.quaternion)
      const want = Math.atan2(fwd.x, fwd.z), p = target.position
      if (yaw === null) { yaw = want; y = p.y }
      // Slightly faster corner follow damping with clamped vertical drift to reduce shake
      yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * damp(6.5, dt)
      y += (Math.min(Math.max(p.y, 0.2), 3.0) - y) * damp(10, dt)
      const s = Math.min(kmh / 300, 1), dist = (6.5 + s * 1.5) * Math.min(1.6, Math.max(1, 1 / Math.sqrt(camera.aspect))) // pull back in portrait
      camera.position.set(p.x - Math.sin(yaw) * dist, y + 2.35, p.z - Math.cos(yaw) * dist)
      camera.lookAt(p.x + Math.sin(yaw) * 4, y + 0.65, p.z + Math.cos(yaw) * 4)
      const fov = 60 + s * 12
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * damp(3, dt); camera.updateProjectionMatrix() }
    },
  }
}
