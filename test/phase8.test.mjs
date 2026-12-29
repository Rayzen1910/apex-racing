import test from 'node:test'
import assert from 'node:assert/strict'
import {
  RUNTIME_STATES,
  formatFatalError,
  isWebGLError,
  createRuntimeStatus,
} from '../src/core/runtimeStatus.js'

test('formatFatalError extracts and normalizes messages cleanly', () => {
  assert.equal(formatFatalError(new Error('WebGL\n\tcontext   failed')), 'WebGL context failed')
  assert.equal(formatFatalError('  plain failure  '), 'plain failure')
  assert.equal(formatFatalError({ reason: new Error('async boom') }), 'async boom')
  assert.equal(formatFatalError({ reason: 'string reason' }), 'string reason')
  assert.equal(formatFatalError(null, 'fallback msg'), 'fallback msg')
  const longMsg = 'x'.repeat(300)
  const formatted = formatFatalError(longMsg)
  assert.equal(formatted.length, 240)
  assert.ok(formatted.endsWith('…'))
})

test('isWebGLError detects WebGL/GPU/context failures', () => {
  assert.equal(isWebGLError(new Error('Error creating WebGL context.')), true)
  assert.equal(isWebGLError('Shader compilation failed'), true)
  assert.equal(isWebGLError('GPU process crashed'), true)
  assert.equal(isWebGLError(new Error('Cannot read properties of undefined')), false)
})

test('createRuntimeStatus transitions loading -> ready -> context_lost -> ready', () => {
  const seen = []
  const status = createRuntimeStatus({ onChange: (s) => seen.push(s.state) })
  assert.equal(status.getState().state, RUNTIME_STATES.LOADING)

  status.markReady()
  assert.equal(status.getState().state, RUNTIME_STATES.READY)
  // idempotent ready call should not emit duplicate state
  status.markReady()

  status.markContextLost()
  assert.equal(status.getState().state, RUNTIME_STATES.CONTEXT_LOST)
  assert.equal(status.getState().recoverable, true)

  // markReady must not clear an active context loss
  status.markReady()
  assert.equal(status.getState().state, RUNTIME_STATES.CONTEXT_LOST)

  status.markContextRestored()
  assert.equal(status.getState().state, RUNTIME_STATES.READY)
  assert.deepEqual(seen, [
    RUNTIME_STATES.READY,
    RUNTIME_STATES.CONTEXT_LOST,
    RUNTIME_STATES.READY,
  ])
})

test('createRuntimeStatus error state is sticky and classifies WebGL errors', () => {
  const status = createRuntimeStatus()
  status.markError(new Error('Error creating WebGL context.'))
  const s = status.getState()
  assert.equal(s.state, RUNTIME_STATES.ERROR)
  assert.equal(s.isWebGL, true)
  assert.equal(s.title, 'WEBGL UNAVAILABLE')
  assert.equal(s.recoverable, false)

  // Sticky: later ready/context/error transitions do not overwrite fatal error
  status.markReady()
  status.markContextLost()
  status.markContextRestored()
  status.markError('later error')
  assert.equal(status.getState().state, RUNTIME_STATES.ERROR)
  assert.equal(status.getState().message, 'Error creating WebGL context.')
})
