import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, FIXED_STEP } from '../src/physics/createWorld.js'
import { createStepper } from '../src/physics/createStepper.js'
import { createFormulaCar } from '../src/vehicles/FormulaCar.js'
import { createPadPhysics, PAD } from '../src/tracks/testPad.js'

const idle = { throttle: 0, brake: 0, steer: 0 }
function rig(z = -440) {
  const world = createWorld(); createPadPhysics(world)
  const car = createFormulaCar(world); car.reset(0, z)
  const run = (sec, input = {}, each) => {
    for (let i = 0; i < Math.round(sec / FIXED_STEP); i++) {
      car.update({ ...idle, ...input }, FIXED_STEP); world.step(FIXED_STEP); each?.()
    }
  }
  run(1)
  return { world, car, run }
}
const upY = (b) => 1 - 2 * (b.quaternion.x ** 2 + b.quaternion.z ** 2)
const log = (name, o) => console.log(name, JSON.stringify(o, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v))

test('rests level and still', () => {
  const { car, run } = rig(); run(2)
  log('rest', { y: car.body.position.y, kmh: car.state.kmh, up: upY(car.body) })
  assert.ok(car.state.kmh < 1 && upY(car.body) > 0.999)
})
test('acceleration and weight transfer', () => {
  const { car, run } = rig(); let t = 0, t100, t200, rearShare
  run(9, { throttle: 1 }, () => {
    t += FIXED_STEP
    if (!t100 && car.state.kmh >= 100) t100 = t
    if (!t200 && car.state.kmh >= 200) t200 = t
    if (!rearShare && t > 1) { const l = car.vehicle.wheelInfos.map((w) => w.suspensionForce); rearShare = (l[2] + l[3]) / (l[0] + l[1] + l[2] + l[3]) }
  })
  log('accel', { t100, t200, kmhAt9s: car.state.kmh, gear: car.state.gear, rearShare, x: car.body.position.x })
  assert.ok(t100 > 2 && t100 < 5 && rearShare > 0.52 && Math.abs(car.body.position.x) < 1)
})
test('braking from speed', () => {
  const { car, run } = rig(); run(6, { throttle: 1 })
  const from = car.state.kmh, z = car.body.position.z; let t = 0
  run(8, { brake: 1, allowReverse: false }, () => { if (car.state.kmh > 2) t += FIXED_STEP })
  log('brake', { from, seconds: t, metres: car.body.position.z - z, end: car.state.kmh, x: car.body.position.x })
  assert.ok(car.state.kmh < 2 && t > 1 && t < 6 && Math.abs(car.body.position.x) < 2)
})
test('reverse gear engages at standstill, caps speed, and exits cleanly to gear 1 on throttle', () => {
  const { car, run } = rig()
  run(2.5, { brake: 1, source: 'keyboard' })
  log('reverse', { speed: car.state.speed, kmh: car.state.kmh, gear: car.state.gear, reversing: car.state.reversing })
  assert.equal(car.state.reversing, true)
  assert.equal(car.state.gear, 0)
  assert.ok(car.state.speed < -3 && car.state.speed >= -13.2, `reverse speed out of expected cap: ${car.state.speed}`)

  // Throttle while moving backward brakes to a stop and shifts cleanly back to forward gear 1.
  run(3.0, { throttle: 1, source: 'keyboard' })
  assert.equal(car.state.reversing, false)
  assert.ok(car.state.gear >= 1)
  assert.ok(car.state.speed > 5, `expected forward acceleration after exiting reverse, got ${car.state.speed}`)

  // AI braking at standstill must never accidentally enter reverse gear.
  const aiRig = rig()
  aiRig.run(1.5, { brake: 1, source: 'ai' })
  assert.equal(aiRig.car.state.reversing, false)
  assert.equal(aiRig.car.state.gear, 1)
  assert.ok(Math.abs(aiRig.car.state.speed) < 0.5)
})
test('steers both ways, symmetrically, without rolling over', () => {
  const res = [-1, 1].map((steer) => {
    const { car, run } = rig(0); run(2.5, { throttle: 1 })
    let maxYaw = 0, minUp = 1
    run(1.5, { throttle: 0.3, steer }, () => { maxYaw = Math.max(maxYaw, Math.abs(car.body.angularVelocity.y)); minUp = Math.min(minUp, upY(car.body)) })
    return { x: car.body.position.x, maxYaw, minUp, kmh: car.state.kmh }
  })
  log('steer L,R', res)
  assert.ok(res[0].x > 2 && res[1].x < -2) // left = +X
  assert.ok(res.every((r) => r.minUp > 0.95 && r.maxYaw < 1.8))
})
test('high speed slalom stays stable', () => {
  const { car, run } = rig(); run(8, { throttle: 1 })
  let minUp = 1, maxYaw = 0
  for (const steer of [1, -1, 1, -1, 0, 0]) run(0.5, { throttle: 0.5, steer }, () => { minUp = Math.min(minUp, upY(car.body)); maxYaw = Math.max(maxYaw, Math.abs(car.body.angularVelocity.y)) })
  log('slalom', { minUp, maxYaw, endYaw: car.body.angularVelocity.y, kmh: car.state.kmh })
  assert.ok(minUp > 0.95 && Math.abs(car.body.angularVelocity.y) < 0.3)
})
test('barriers stop the car at top speed and at an angle', () => {
  for (const heading of [0, Math.PI / 2, 0.5]) {
    const { car, run } = rig(); car.reset(0, -440, heading)
    let maxX = 0, maxZ = 0, maxY = 0
    run(20, { throttle: 1 }, () => { const p = car.body.position; maxX = Math.max(maxX, Math.abs(p.x)); maxZ = Math.max(maxZ, Math.abs(p.z)); maxY = Math.max(maxY, p.y) })
    log('barrier', { heading, maxX, maxZ, maxY, up: upY(car.body) })
    assert.ok(maxX < PAD.halfX && maxZ < PAD.halfZ && Number.isFinite(car.body.position.x))
    assert.ok(maxX > 95 || maxZ > 495, 'reached a barrier')
  }
})
test('reset restores state', () => {
  const { car, run } = rig(); run(3, { throttle: 1, steer: 1 }); car.reset(0, -440); run(1)
  assert.ok(car.state.kmh < 1 && car.state.gear === 1 && Math.abs(car.body.position.x) < 0.05 && Math.abs(car.body.position.z + 440) < 0.1)
})
test('same result at 30, 60 and 144 fps', () => {
  const z = [30, 60, 144].map((fps) => {
    const { world, car } = rig()
    let n = 0
    const step = createStepper(FIXED_STEP, (dt) => { if (n++ < 480) { car.update({ ...idle, throttle: 1, steer: 0.2 }, dt); world.step(dt) } })
    for (let i = 0; i < fps * 4 + 2; i++) step(1 / fps)
    return [car.body.position.x, car.body.position.z]
  })
  log('fps', z)
  assert.ok(z.every((p) => Math.hypot(p[0] - z[0][0], p[1] - z[0][1]) < 0.01))
})
