import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, FIXED_STEP } from '../src/physics/createWorld.js'
import { createFormulaCar } from '../src/vehicles/FormulaCar.js'
import { createPadPhysics } from '../src/tracks/testPad.js'
import { createInput, createKeyboardSource, createTouchSource } from '../src/controls/createInput.js'

function rig() {
  const world = createWorld(); createPadPhysics(world)
  const car = createFormulaCar(world); car.reset(0, -440)
  const win = new EventTarget()
  const key = (type, code) => win.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code }))
  const touch = createTouchSource()
  const input = createInput([createKeyboardSource(win), touch])
  let minUp = 1
  const run = (sec) => {
    for (let i = 0; i < Math.round(sec / FIXED_STEP); i++) {
      const f = input.read()
      if (f.reset) car.reset(0, -440)
      car.update(f, FIXED_STEP); world.step(FIXED_STEP)
      const q = car.body.quaternion
      minUp = Math.min(minUp, 1 - 2 * (q.x ** 2 + q.z ** 2))
    }
  }
  run(1)
  return { car, run, touch, input, down: (c) => key('keydown', c), up: (c) => key('keyup', c), minUp: () => minUp }
}

test('keyboard accelerate and brake', () => {
  const r = rig(); r.down('KeyW'); r.run(4)
  const top = r.car.state.kmh; assert.ok(top > 100)
  r.up('KeyW'); r.down('ArrowDown')
  let stopped = false
  for (let i = 0; i < Math.round(5 / FIXED_STEP); i++) {
    r.run(FIXED_STEP)
    if (r.car.state.kmh < 2) { stopped = true; break }
  }
  assert.ok(stopped, 'brake brings car to standstill')
})
test('keyboard steers both ways and progressively', () => {
  for (const [code, sign] of [['KeyA', 1], ['ArrowRight', -1]]) {
    const r = rig(); r.down('KeyW'); r.run(2.5); r.down(code)
    r.run(FIXED_STEP); assert.ok(Math.abs(r.car.state.steer) < 0.1, 'no instant full lock')
    r.run(1); assert.ok(Math.sign(r.car.body.position.x) === sign && Math.abs(r.car.state.steer) === 1)
    r.up(code); r.run(0.5); assert.equal(r.car.state.steer, 0)
  }
})
test('joystick analog steering and neutral on release', () => {
  const r = rig(); r.down('KeyW'); r.run(2)
  r.touch.setStick(0.5); r.run(1)
  assert.ok(r.car.state.steer > 0.2 && r.car.state.steer < 0.6 && r.car.body.position.x < 0)
  r.touch.setStick(0); r.run(0.5); assert.equal(r.car.state.steer, 0)
  r.touch.setStick(0.05); r.run(0.5); assert.equal(r.car.state.steer, 0, 'deadzone')
})
test('mobile throttle, brake, release', () => {
  const r = rig(); r.touch.press('throttle', 1); r.run(3); assert.ok(r.car.state.kmh > 80)
  r.touch.release('throttle', 1); r.touch.press('brake', 2)
  let stopped = false
  for (let i = 0; i < Math.round(4 / FIXED_STEP); i++) {
    r.run(FIXED_STEP)
    if (r.car.state.kmh < 2) { stopped = true; break }
  }
  assert.ok(stopped, 'mobile brake brings car to standstill')
  r.touch.release('brake', 2); r.run(0.5); assert.equal(r.car.state.brake, 0)
})
test('simultaneous and switching inputs', () => {
  const r = rig(); r.down('KeyW'); r.run(1); assert.equal(r.input.last, 'keyboard')
  r.touch.setStick(1); r.run(0.1); assert.equal(r.input.last, 'mobile')
  // Deterministic arbitration: most recently active source wins steering (no blind summing)
  r.down('KeyA'); r.run(1); assert.equal(r.input.last, 'keyboard')
  assert.equal(r.car.state.steer, -1, 'active keyboard steering wins over opposing touch stick')
  r.up('KeyA'); r.run(1); r.touch.setStick(0); r.touch.press('brake', 1); r.run(0.5)
  assert.equal(r.car.state.brake, 1, 'brake overrides across active inputs')
  r.touch.clear(); r.up('KeyW'); r.run(1); r.touch.press('throttle', 3); r.run(1)
  assert.equal(r.input.last, 'mobile'); r.down('KeyS'); r.run(1); assert.equal(r.input.last, 'keyboard')
})
test('input reset and vehicle reset', () => {
  const r = rig(); r.down('KeyW'); r.touch.setStick(1); r.run(2)
  r.input.clear(); r.down('KeyR'); r.run(1)
  assert.ok(r.car.state.kmh < 1 && r.car.state.throttle === 0 && r.car.state.steer === 0)
  r.up('KeyR'); r.touch.press('throttle', 1); r.run(1); r.touch.release('throttle', 1); r.touch.requestReset(); r.run(1); assert.ok(r.car.state.kmh < 1)
})
test('stable through rapid input changes, including braking while turning', () => {
  const r = rig(); r.down('KeyW'); r.run(6)
  for (let i = 0; i < 12; i++) { r.touch.setStick(i % 2 ? 1 : -1); r.run(0.2) }
  r.up('KeyW'); r.down('KeyS'); r.touch.setStick(0.7); r.run(1.5); r.touch.setStick(0); r.run(3)
  console.log('stability', r.minUp().toFixed(3), r.car.body.angularVelocity.y.toFixed(3), r.car.state.kmh.toFixed(1))
  assert.ok(r.minUp() > 0.95 && Math.abs(r.car.body.angularVelocity.y) < 0.3)
})
test('handbrake holds at low speed and is ignored at high speed', () => {
  const r = rig(); r.down('Space'); r.down('KeyW'); r.run(2); assert.ok(r.car.state.kmh < 2)
  r.up('Space'); r.run(4); const v = r.car.state.kmh
  r.down('Space'); r.run(0.5); assert.ok(r.car.state.kmh > v)
})
