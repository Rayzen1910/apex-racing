export const RUNTIME_STATES = Object.freeze({
  LOADING: 'loading',
  READY: 'ready',
  CONTEXT_LOST: 'context_lost',
  ERROR: 'error',
})

const MAX_MESSAGE_LENGTH = 240
const WEBGL_ERROR_RE = /webgl|context|shader|gpu|renderer|graphics/i

export function formatFatalError(err, fallback = 'An unexpected error occurred while running APEX RACING.') {
  let raw = ''
  if (typeof err === 'string') {
    raw = err
  } else if (err && typeof err === 'object') {
    if (typeof err.message === 'string' && err.message.trim()) {
      raw = err.message
    } else if (typeof err.reason === 'string' && err.reason.trim()) {
      raw = err.reason
    } else if (err.reason && typeof err.reason.message === 'string' && err.reason.message.trim()) {
      raw = err.reason.message
    } else if (typeof err.name === 'string' && err.name.trim()) {
      raw = err.name
    }
  }
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!cleaned) return fallback
  if (cleaned.length <= MAX_MESSAGE_LENGTH) return cleaned
  return `${cleaned.slice(0, MAX_MESSAGE_LENGTH - 1)}…`
}

export function isWebGLError(err) {
  const msg = formatFatalError(err, '')
  return WEBGL_ERROR_RE.test(msg)
}

export function createRuntimeStatus({ onChange } = {}) {
  let snapshot = {
    state: RUNTIME_STATES.LOADING,
    title: 'LOADING',
    message: 'Initializing track and physics...',
    recoverable: false,
    isWebGL: false,
  }

  const emit = (next) => {
    snapshot = next
    if (typeof onChange === 'function') onChange(snapshot)
    return snapshot
  }

  return {
    getState() {
      return snapshot
    },
    markReady() {
      if (snapshot.state === RUNTIME_STATES.ERROR || snapshot.state === RUNTIME_STATES.CONTEXT_LOST) {
        return snapshot
      }
      if (snapshot.state === RUNTIME_STATES.READY) return snapshot
      return emit({
        state: RUNTIME_STATES.READY,
        title: '',
        message: '',
        recoverable: false,
        isWebGL: false,
      })
    },
    markContextLost() {
      if (snapshot.state === RUNTIME_STATES.ERROR) return snapshot
      return emit({
        state: RUNTIME_STATES.CONTEXT_LOST,
        title: 'GRAPHICS CONTEXT LOST',
        message: 'Waiting for the browser to restore WebGL. Input and audio are paused.',
        recoverable: true,
        isWebGL: true,
      })
    },
    markContextRestored() {
      if (snapshot.state !== RUNTIME_STATES.CONTEXT_LOST) return snapshot
      return emit({
        state: RUNTIME_STATES.READY,
        title: '',
        message: '',
        recoverable: false,
        isWebGL: false,
      })
    },
    markError(err, kind = '') {
      if (snapshot.state === RUNTIME_STATES.ERROR) return snapshot
      const webgl = kind === 'webgl' || isWebGLError(err)
      return emit({
        state: RUNTIME_STATES.ERROR,
        title: webgl ? 'WEBGL UNAVAILABLE' : 'RUNTIME ERROR',
        message: formatFatalError(
          err,
          webgl
            ? 'Your browser or device could not initialize WebGL graphics.'
            : 'An unexpected error occurred while running APEX RACING.'
        ),
        recoverable: false,
        isWebGL: webgl,
      })
    },
  }
}
