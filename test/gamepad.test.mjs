import test from 'node:test'
import assert from 'node:assert/strict'
import { createGamepadSource, applyDeadzone } from '../src/controls/createGamepad.js'
import { createInput, createKeyboardSource } from '../src/controls/createInput.js'
import {
  DEFAULT_CONTROL_SETTINGS,
  normalizeControlSettings,
  loadControlSettings,
  saveControlSettings,
  resetControlSettings,
} from '../src/controls/settings.js'

const makePad = ({ index = 0, id = 'Mock Pad', axes = [0, 0], buttons = [], connected = true } = {}) => ({
  index,
  id,
  connected,
  axes,
  buttons: Array.from({ length: 12 }, (_, i) => buttons[i] ?? { value: 0, pressed: false }),
})

const emit = (t, type, props) => t.dispatchEvent(Object.assign(new Event(type), props))

test('applyDeadzone zeroes inside deadzone and rescales smoothly', () => {
  assert.equal(applyDeadzone(0.05, 0.12, 1.0), 0)
  assert.equal(applyDeadzone(-0.12, 0.12, 1.0), 0)
  assert.ok(applyDeadzone(0.56, 0.12, 1.0) > 0.45 && applyDeadzone(0.56, 0.12, 1.0) < 0.55)
  assert.equal(applyDeadzone(1.0, 0.12, 1.0), 1)
  assert.equal(applyDeadzone(-1.0, 0.12, 1.0), -1)
  assert.equal(applyDeadzone(0.5, 0.0, 2.0), 1)
})

test('gamepad reads analog steering, RT/LT triggers, handbrake, and edge-triggered reset', () => {
  let pads = [makePad({ axes: [0.5], buttons: { 7: { value: 0.75, pressed: true }, 6: { value: 0.25, pressed: false }, 4: { value: 1, pressed: true }, 9: { value: 1, pressed: true } } })]
  const target = new EventTarget()
  const gp = createGamepadSource({ target, getGamepads: () => pads, getSettings: () => ({ ...DEFAULT_CONTROL_SETTINGS, gamepadDeadzone: 0.1 }) })
  const f1 = gp.read()
  assert.ok(f1.steer > 0.4 && f1.steer < 0.5)
  assert.equal(f1.throttle, 0.75)
  assert.equal(f1.brake, 0.25)
  assert.equal(f1.handbrake, true)
  assert.equal(f1.reset, true)
  // Holding reset does not spam reset on next frame
  const f2 = gp.read()
  assert.equal(f2.reset, false)
  // Releasing and pressing again fires reset once more
  pads = [makePad({ buttons: { 9: { value: 0, pressed: false } } })]
  gp.read()
  pads = [makePad({ buttons: { 9: { value: 1, pressed: true } } })]
  assert.equal(gp.read().reset, true)
  gp.destroy()
})

test('gamepad disconnect clears state and falls back to keyboard in createInput', () => {
  const target = new EventTarget()
  let pads = [makePad({ index: 0, axes: [1], buttons: { 7: { value: 1, pressed: true } } })]
  let disconnected = 0
  const gp = createGamepadSource({
    target,
    getGamepads: () => pads,
    getSettings: () => ({ ...DEFAULT_CONTROL_SETTINGS, devicePreference: 'gamepad' }),
    onDisconnect: () => { disconnected++ },
  })
  const kb = createKeyboardSource(target)
  const input = createInput([kb, gp], { getSettings: () => ({ ...DEFAULT_CONTROL_SETTINGS, devicePreference: 'gamepad' }) })

  assert.equal(input.read().source, 'gamepad')
  assert.equal(gp.connected, true)

  pads = []
  emit(target, 'gamepaddisconnected', { gamepad: { index: 0 } })
  const after = input.read()
  assert.equal(disconnected, 1)
  assert.equal(gp.connected, false)
  assert.equal(after.steer, 0)
  assert.equal(after.throttle, 0)
  assert.equal(after.source, 'keyboard')
  kb.destroy(); gp.destroy()
})

test('gamepad supports custom axis/button mapping and ignores disconnected secondary pads', () => {
  const pads = [
    makePad({ index: 0, connected: false, axes: [1] }),
    makePad({ index: 1, id: 'Secondary Pad', axes: [0, -1], buttons: { 5: { value: 0.9, pressed: true } } }),
  ]
  const gp = createGamepadSource({
    getGamepads: () => pads,
    getSettings: () => ({ ...DEFAULT_CONTROL_SETTINGS, gamepadDeadzone: 0.0, gamepadSteerAxis: 1, gamepadThrottleButton: 5 }),
  })
  const f = gp.read()
  assert.equal(gp.activeIndex, 1)
  assert.equal(f.steer, -1)
  assert.equal(f.throttle, 0.9)
  gp.destroy()
})

test('control settings normalize, persist, and reset safely', () => {
  const mem = new Map()
  const storage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
  }
  const saved = saveControlSettings({ keyboardSensitivity: 99, gamepadDeadzone: -1, devicePreference: 'invalid' }, storage)
  assert.equal(saved.keyboardSensitivity, 2.0)
  assert.equal(saved.gamepadDeadzone, 0.0)
  assert.equal(saved.devicePreference, 'auto')

  const loaded = loadControlSettings(storage)
  assert.deepEqual(loaded, saved)

  const reset = resetControlSettings(storage)
  assert.deepEqual(reset, DEFAULT_CONTROL_SETTINGS)
  assert.equal(normalizeControlSettings({}).gamepadSteerAxis, 0)
})
