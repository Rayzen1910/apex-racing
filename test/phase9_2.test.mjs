import test from 'node:test'
import assert from 'node:assert/strict'
import { QUALITY_PRESETS } from '../src/effects/qualityTiers.js'
import {
  BASE_FOV,
  MAX_SPEED_FOV,
  MAX_CAMERA_ROLL,
  computeSpeedFov,
  computeCameraRoll,
} from '../src/rendering/ChaseCamera.js'
import { computeBrakeLightState } from '../src/vehicles/FormulaCarView.js'
import { createSkidmarkPool } from '../src/effects/skidmarks.js'

test('phase 9.2 tier feature flags are strictly gated across low, medium, high, and ultra', () => {
  const { low, medium, high, ultra } = QUALITY_PRESETS

  // Low & all tiers: cheap contact shadow + brake light
  for (const preset of [low, medium, high, ultra]) {
    assert.equal(preset.contactShadow, true)
    assert.equal(preset.brakeLight, true)
  }

  // Medium+: track weathering
  assert.equal(low.trackWeathering, false)
  assert.equal(medium.trackWeathering, true)
  assert.equal(high.trackWeathering, true)
  assert.equal(ultra.trackWeathering, true)

  // High+: speed FOV warp, brake glow, skidmarks
  assert.equal(low.speedFovWarp, false)
  assert.equal(medium.speedFovWarp, false)
  assert.equal(high.speedFovWarp, true)
  assert.equal(ultra.speedFovWarp, true)

  assert.equal(low.brakeGlow, false)
  assert.equal(medium.brakeGlow, false)
  assert.equal(high.brakeGlow, true)
  assert.equal(ultra.brakeGlow, true)

  assert.equal(low.skidmarks, false)
  assert.equal(medium.skidmarks, false)
  assert.equal(high.skidmarks, true)
  assert.equal(ultra.skidmarks, true)

  // Ultra only: camera roll, wind sway, sun glare
  for (const preset of [low, medium, high]) {
    assert.equal(preset.cameraRoll, false)
    assert.equal(preset.windSway, false)
    assert.equal(preset.sunGlare, false)
  }
  assert.equal(ultra.cameraRoll, true)
  assert.equal(ultra.windSway, true)
  assert.equal(ultra.sunGlare, true)
})

test('chase camera speed FOV warp and corner roll stay safely clamped', () => {
  assert.equal(computeSpeedFov(280, false), BASE_FOV)
  assert.equal(computeSpeedFov(-20, true), BASE_FOV)
  assert.equal(computeSpeedFov(0, true), BASE_FOV)
  const midFov = computeSpeedFov(150, true)
  assert.ok(midFov > BASE_FOV && midFov < MAX_SPEED_FOV)
  assert.equal(computeSpeedFov(999, true), MAX_SPEED_FOV)

  assert.equal(computeCameraRoll(0.8, 250, false), 0)
  assert.equal(computeCameraRoll(0.0, 250, true), 0)
  assert.equal(computeCameraRoll(0.5, 0, true), 0)
  const rightTurn = computeCameraRoll(0.25, 180, true)
  const leftTurn = computeCameraRoll(-0.25, 180, true)
  assert.ok(rightTurn < 0 && Math.abs(rightTurn) <= MAX_CAMERA_ROLL)
  assert.ok(leftTurn > 0 && Math.abs(leftTurn) <= MAX_CAMERA_ROLL)
  assert.equal(computeCameraRoll(10, 320, true), -MAX_CAMERA_ROLL)
  assert.equal(computeCameraRoll(-10, 320, true), MAX_CAMERA_ROLL)
})

test('brake light and emissive brake glow intensities map monotonically and respect gating', () => {
  const out = { lightIntensity: -1, glowIntensity: -1 }
  computeBrakeLightState(0.05, 40, true, out)
  assert.equal(out.lightIntensity, 0)
  assert.equal(out.glowIntensity, 0)

  computeBrakeLightState(0.25, 40, true, out)
  assert.ok(out.lightIntensity > 0)
  assert.equal(out.glowIntensity, 0)

  computeBrakeLightState(0.9, 50, false, out)
  assert.ok(out.lightIntensity > 2)
  assert.equal(out.glowIntensity, 0)

  computeBrakeLightState(0.9, 5, true, out)
  assert.ok(out.lightIntensity > 2)
  assert.equal(out.glowIntensity, 0)

  computeBrakeLightState(0.9, 50, true, out)
  assert.ok(out.lightIntensity > 2)
  assert.ok(out.glowIntensity > 0 && out.glowIntensity <= 2.4)
})

test('skidmark pool reuses fixed quad slots and clears cleanly', () => {
  const pool = createSkidmarkPool(3)
  assert.equal(pool.capacity, 3)
  assert.equal(pool.activeCount, 0)

  // Tiny or huge jumps are rejected
  assert.equal(pool.pushQuad(0, 0, 0.01, 0), false)
  assert.equal(pool.pushQuad(0, 0, 50, 0), false)
  assert.equal(pool.activeCount, 0)

  // Push 5 quads into capacity-3 ring buffer -> wraps without exceeding capacity
  for (let i = 0; i < 5; i++) {
    assert.equal(pool.pushQuad(i, 0, i + 0.5, 0), true)
  }
  assert.equal(pool.activeCount, 3)
  assert.equal(pool.cursor, 2)
  // Slot 0 was overwritten with x0=3
  assert.equal(pool.positions[0], 3)

  pool.clear()
  assert.equal(pool.activeCount, 0)
  assert.equal(pool.cursor, 0)
  assert.ok(pool.positions[1] < -100)
})
