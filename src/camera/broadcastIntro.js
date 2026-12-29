// Live 3D TV Broadcast Pre-Race Intro Sequence.
// Zero external videos/assets and zero per-frame allocations inside evaluate/step.
import { BASE_FOV } from '../rendering/ChaseCamera.js'

export const INTRO_MODES = Object.freeze({
  FULL: 'full',
  SHORT: 'short',
})

export const INTRO_SHOT1_DURATION = 1.3
export const INTRO_SHOT2_DURATION = 1.3
export const INTRO_BLEND_DURATION = 0.9
export const INTRO_FULL_DURATION = INTRO_SHOT1_DURATION + INTRO_SHOT2_DURATION + INTRO_BLEND_DURATION // 3.5s
export const INTRO_SHORT_HERO_DURATION = 0.7
export const INTRO_SHORT_DURATION = INTRO_SHORT_HERO_DURATION + INTRO_BLEND_DURATION // 1.6s

const lerp = (a, b, t) => a + (b - a) * t
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) * 0.5
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/**
 * Pure camera pose evaluator matching ChaseCamera's idle target exactly at the end of the blend shot.
 * Coordinates use carPose { x, y, z, yaw } where forward = (sin(yaw), 0, cos(yaw))
 * and right = (-cos(yaw), 0, sin(yaw)).
 */
export function evaluateBroadcastIntroPose(elapsed, mode, carPose, aspect = 16 / 9, out = null) {
  const target = out ?? {
    px: 0, py: 0, pz: 0,
    lx: 0, ly: 0, lz: 0,
    fov: BASE_FOV,
    shot: 1,
    done: false,
  }

  const isShort = mode === INTRO_MODES.SHORT
  const totalDuration = isShort ? INTRO_SHORT_DURATION : INTRO_FULL_DURATION
  const t = Math.max(0, Number(elapsed) || 0)
  const done = t >= totalDuration
  const tc = Math.min(t, totalDuration)

  const px = carPose?.x ?? 0
  const py = carPose?.y ?? 0
  const pz = carPose?.z ?? 0
  const yaw = carPose?.yaw ?? 0
  const fwdX = Math.sin(yaw)
  const fwdZ = Math.cos(yaw)
  const rightX = -fwdZ
  const rightZ = fwdX
  const baseY = Math.min(Math.max(py, 0.2), 3.0)

  const safeAspect = Math.max(0.25, Number(aspect) || (16 / 9))
  const portraitScale = Math.min(1.6, Math.max(1, 1 / Math.sqrt(safeAspect)))
  const chaseDist = 6.5 * portraitScale

  // ChaseCamera idle pose at kmh = 0 (exact match prevents handoff jerk).
  const chaseAhead = -chaseDist
  const chaseLat = 0
  const chaseHeight = baseY + 2.35
  const chaseLookAhead = 4.0
  const chaseLookLat = 0
  const chaseLookY = baseY + 0.65

  let ahead = 0
  let lat = 0
  let height = 2.35
  let lookAhead = 0
  let lookLat = 0
  let lookY = 0.85
  let fov = BASE_FOV
  let shot = 1

  // Shot 2 endpoint shared cleanly by FULL and SHORT blend phases.
  const heroEndAhead = 6.4
  const heroEndLat = -2.8
  const heroEndHeight = baseY + 1.30
  const heroEndLookAhead = -18.0
  const heroEndLookLat = 0.0
  const heroEndLookY = baseY + 0.90
  const heroEndFov = 48

  if (!isShort && tc < INTRO_SHOT1_DURATION) {
    // Shot 1: establishing sweeping fly-by above the starting grid and start gantry.
    shot = 1
    const e = easeInOutSine(clamp01(tc / INTRO_SHOT1_DURATION))
    ahead = lerp(-62, -6, e)
    lat = lerp(19.5, 11.5, e)
    height = baseY + lerp(16.5, 11.8, e)
    lookAhead = lerp(-34, -4, e)
    lookLat = lerp(-0.5, 0.0, e)
    lookY = baseY + lerp(1.0, 0.85, e)
    fov = lerp(52, 49, e)
  } else if (
    (!isShort && tc < INTRO_SHOT1_DURATION + INTRO_SHOT2_DURATION) ||
    (isShort && tc < INTRO_SHORT_HERO_DURATION)
  ) {
    // Shot 2: low hero orbit/push-in past the player's car showing the rival pack behind.
    shot = 2
    if (isShort) {
      const e = easeInOutSine(clamp01(tc / INTRO_SHORT_HERO_DURATION))
      ahead = lerp(7.6, heroEndAhead, e)
      lat = lerp(-3.6, heroEndLat, e)
      height = baseY + lerp(1.52, 1.30, e)
      lookAhead = lerp(-6.0, heroEndLookAhead, e)
      lookLat = 0.0
      lookY = baseY + lerp(0.86, 0.90, e)
      fov = lerp(47, heroEndFov, e)
    } else {
      const e = easeInOutSine(clamp01((tc - INTRO_SHOT1_DURATION) / INTRO_SHOT2_DURATION))
      ahead = lerp(9.2, heroEndAhead, e)
      lat = lerp(4.4, heroEndLat, e)
      height = baseY + lerp(1.65, 1.30, e)
      lookAhead = lerp(-2.0, heroEndLookAhead, e)
      lookLat = lerp(0.2, heroEndLookLat, e)
      lookY = baseY + lerp(0.85, 0.90, e)
      fov = lerp(46, heroEndFov, e)
    }
  } else {
    // Shot 3: smooth easing blend orbiting gracefully around the left side into ChaseCamera.
    shot = 3
    const blendStart = isShort ? INTRO_SHORT_HERO_DURATION : INTRO_SHOT1_DURATION + INTRO_SHOT2_DURATION
    const e = easeInOutCubic(clamp01((tc - blendStart) / INTRO_BLEND_DURATION))
    const arc = Math.sin(Math.PI * e)
    ahead = lerp(heroEndAhead, chaseAhead, e)
    lat = lerp(heroEndLat, chaseLat, e) - arc * 5.2
    height = lerp(heroEndHeight, chaseHeight, e) + arc * 1.45
    lookAhead = lerp(heroEndLookAhead, chaseLookAhead, e)
    lookLat = lerp(heroEndLookLat, chaseLookLat, e)
    lookY = lerp(heroEndLookY, chaseLookY, e)
    fov = lerp(heroEndFov, BASE_FOV, e)
  }

  target.px = px + fwdX * ahead + rightX * lat
  target.py = height
  target.pz = pz + fwdZ * ahead + rightZ * lat
  target.lx = px + fwdX * lookAhead + rightX * lookLat
  target.ly = lookY
  target.lz = pz + fwdZ * lookAhead + rightZ * lookLat
  target.fov = fov
  target.shot = shot
  target.done = done
  return target
}

/**
 * Stateful TV broadcast intro controller wrapping the pure pose evaluator.
 */
export function createBroadcastIntro(camera) {
  const poseScratch = {
    px: 0, py: 0, pz: 0,
    lx: 0, ly: 0, lz: 0,
    fov: BASE_FOV,
    shot: 1,
    done: false,
  }
  const carPoseScratch = { x: 0, y: 0, z: 0, yaw: 0 }

  let active = false
  let mode = INTRO_MODES.FULL
  let elapsed = 0
  let onComplete = null

  function finish(fireCallback) {
    if (!active) return false
    active = false
    elapsed = 0
    const cb = onComplete
    onComplete = null
    if (fireCallback && typeof cb === 'function') cb()
    return true
  }

  return {
    get active() { return active },
    get mode() { return mode },
    get elapsed() { return elapsed },
    get duration() { return mode === INTRO_MODES.SHORT ? INTRO_SHORT_DURATION : INTRO_FULL_DURATION },
    start(nextMode = INTRO_MODES.FULL, doneCallback = null) {
      mode = nextMode === INTRO_MODES.SHORT ? INTRO_MODES.SHORT : INTRO_MODES.FULL
      elapsed = 0
      onComplete = doneCallback
      active = true
    },
    skip() {
      return finish(true)
    },
    cancel() {
      return finish(false)
    },
    step(dt, x, y, z, yaw) {
      if (!active) return false
      elapsed += Math.max(0, Number(dt) || 0)
      carPoseScratch.x = x
      carPoseScratch.y = y
      carPoseScratch.z = z
      carPoseScratch.yaw = yaw
      evaluateBroadcastIntroPose(elapsed, mode, carPoseScratch, camera.aspect || (16 / 9), poseScratch)
      camera.position.set(poseScratch.px, poseScratch.py, poseScratch.pz)
      camera.lookAt(poseScratch.lx, poseScratch.ly, poseScratch.lz)
      if (Math.abs(camera.fov - poseScratch.fov) > 0.05) {
        camera.fov = poseScratch.fov
        camera.updateProjectionMatrix()
      }
      if (poseScratch.done) {
        finish(true)
        return false
      }
      return true
    },
  }
}
