import { Vector3 } from 'three'
import { getQualityPreset } from '../effects/qualityTiers.js'

export const BASE_FOV = 60
export const MAX_SPEED_FOV = 74
export const MAX_CAMERA_ROLL = 0.055 // ~3.15 deg subtle corner roll (Ultra only)

// Pure helpers for unit-testable FOV warp and dynamic corner roll clamping.
export function computeSpeedFov(kmh = 0, enabled = true) {
  if (!enabled) return BASE_FOV
  const k = Math.max(0, Number(kmh) || 0)
  const s = Math.min(k / 300, 1)
  return Math.max(BASE_FOV, Math.min(MAX_SPEED_FOV, BASE_FOV + s * (MAX_SPEED_FOV - BASE_FOV)))
}

export function computeCameraRoll(yawDelta = 0, kmh = 0, enabled = true) {
  if (!enabled) return 0
  const d = Number(yawDelta) || 0
  const speedScale = Math.max(0, Math.min(1, (Number(kmh) || 0) / 180))
  const raw = -d * 0.14 * speedScale
  return Math.max(-MAX_CAMERA_ROLL, Math.min(MAX_CAMERA_ROLL, raw)) || 0
}

export function createChaseCamera(camera, { qualityTier = 'medium' } = {}) {
  const fwd = new Vector3()
  let preset = getQualityPreset(qualityTier)
  let yaw = null, y = 0
  let roll = 0
  let shake = 0
  let shakePhase = 0
  const damp = (rate, dt) => 1 - Math.exp(-rate * dt)
  return {
    applyQuality(tier) {
      preset = getQualityPreset(tier)
      if (!preset.cameraRoll) roll = 0
    },
    snap() { yaw = null; roll = 0; shake = 0 },
    addShake(intensity = 0.5) {
      const clamped = Math.max(0, Math.min(1, Number(intensity) || 0))
      if (clamped > shake) shake = clamped
    },
    update(target, kmh, dt) {
      fwd.set(0, 0, 1).applyQuaternion(target.quaternion)
      const want = Math.atan2(fwd.x, fwd.z), p = target.position
      if (yaw === null) { yaw = want; y = p.y }
      const yawDelta = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw))
      // Slightly faster corner follow damping with clamped vertical drift to reduce shake
      yaw += yawDelta * damp(6.5, dt)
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
      const s = Math.min(Math.max(0, kmh) / 300, 1)
      const dist = (6.5 + s * 1.5) * Math.min(1.6, Math.max(1, 1 / Math.sqrt(camera.aspect))) // pull back in portrait
      camera.position.set(p.x - Math.sin(yaw) * dist + sx, y + 2.35 + sy, p.z - Math.cos(yaw) * dist)
      camera.lookAt(p.x + Math.sin(yaw) * 4, y + 0.65, p.z + Math.cos(yaw) * 4)
      const targetRoll = computeCameraRoll(yawDelta, kmh, preset.cameraRoll)
      roll += (targetRoll - roll) * damp(7, dt)
      if (Math.abs(roll) > 0.0005) camera.rotateZ(roll)
      const fov = computeSpeedFov(kmh, preset.speedFovWarp)
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov += (fov - camera.fov) * damp(3.5, dt)
        camera.updateProjectionMatrix()
      }
    },
  }
}
