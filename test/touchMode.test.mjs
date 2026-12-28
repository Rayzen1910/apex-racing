import test from 'node:test'
import assert from 'node:assert/strict'
import { createTouchMode } from '../src/controls/touchMode.js'
import { createKeyboardSource } from '../src/controls/createInput.js'

const emit = (t, type, props) => t.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props))
function rig(coarsePrimary) {
  const target = new EventTarget(), log = []
  const mode = createTouchMode({ target, matches: () => coarsePrimary, onShow: () => log.push('show'), onHide: () => log.push('hide') })
  return { target, log, mode }
}
test('phone: controls at once, a key does not remove them', () => {
  const r = rig(true)
  emit(r.target, 'keydown', { code: 'KeyW' })
  assert.deepEqual(r.log, ['show'])
})
test('touch laptop: keyboard layout until touched, key switches back', () => {
  const r = rig(false)
  emit(r.target, 'pointerdown', { pointerType: 'mouse' })
  assert.deepEqual(r.log, [])
  emit(r.target, 'pointerdown', { pointerType: 'touch' }); emit(r.target, 'pointerdown', { pointerType: 'touch' })
  emit(r.target, 'keydown', { code: 'KeyW' })
  assert.deepEqual(r.log, ['show', 'hide'])
  r.mode.destroy(); emit(r.target, 'pointerdown', { pointerType: 'touch' })
  assert.equal(r.log.length, 2)
})
test('keyboard source stops listening after destroy', () => {
  const target = new EventTarget(), keys = createKeyboardSource(target)
  emit(target, 'keydown', { code: 'KeyW' }); assert.equal(keys.read().throttle, 1)
  keys.destroy(); emit(target, 'keydown', { code: 'KeyW' }); assert.equal(keys.read().throttle, 0)
})
