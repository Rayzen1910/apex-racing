// Every source fills the same normalized frame: steer -1..1 (+ = right), throttle/brake 0..1.
export const createFrame = () => ({ throttle: 0, brake: 0, steer: 0, handbrake: false, overtake: false, reset: false, source: '' })
const clamp = (v) => Math.max(-1, Math.min(1, v))
const zero = (f) => { f.throttle = f.brake = f.steer = 0; f.handbrake = f.overtake = f.reset = false; f.source = ''; return f }

export function createKeyboardSource(target = window, { getSettings } = {}) {
  const held = new Set(), out = createFrame()
  out.source = 'keyboard'
  let reset = false
  const abort = new AbortController(), { signal } = abort
  const used = /^(Arrow(Up|Down|Left|Right)|Key[WASDR]|Space|Shift(Left|Right))$/
  target.addEventListener('keydown', (e) => {
    if (!used.test(e.code) || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    held.add(e.code)
    if (e.code === 'KeyR' && !e.repeat) reset = true
  }, { signal })
  target.addEventListener('keyup', (e) => held.delete(e.code), { signal })
  const on = (a, b) => (held.has(a) || held.has(b) ? 1 : 0)
  return {
    name: 'keyboard',
    clear() { held.clear(); reset = false },
    destroy() { abort.abort(); held.clear(); reset = false },
    read() {
      const sens = getSettings ? (getSettings().keyboardSensitivity ?? 1) : 1
      out.throttle = on('KeyW', 'ArrowUp'); out.brake = on('KeyS', 'ArrowDown')
      out.steer = clamp((on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft')) * sens)
      out.handbrake = held.has('Space')
      out.overtake = held.has('ShiftLeft') || held.has('ShiftRight')
      out.reset = reset
      reset = false
      return out
    },
  }
}

const DEADZONE = 0.08
export const shapeStick = (x) => {
  const m = Math.min(1, Math.abs(x))
  return m <= DEADZONE ? 0 : Math.sign(x) * ((m - DEADZONE) / (1 - DEADZONE)) ** 1.4
}

// DOM-free touch state, so it can be tested headless
export function createTouchSource() {
  const out = createFrame(), pointers = { throttle: new Set(), brake: new Set(), overtake: new Set() }
  out.source = 'mobile'
  let stick = 0, reset = false
  return {
    name: 'mobile',
    setStick(x) { stick = shapeStick(x) },
    press(k, id) { pointers[k]?.add(id) },
    release(k, id) { pointers[k]?.delete(id) },
    requestReset() { reset = true },
    clear() { stick = 0; reset = false; pointers.throttle.clear(); pointers.brake.clear(); pointers.overtake.clear() },
    read() {
      out.steer = stick; out.throttle = pointers.throttle.size ? 1 : 0; out.brake = pointers.brake.size ? 1 : 0
      out.overtake = pointers.overtake.size > 0
      out.reset = reset
      reset = false
      return out
    },
  }
}

// Deterministic source arbitration: no blind summing of opposing steering.
// `last` = active source used most recently; falls back to keyboard if preferred device is unavailable.
export function createInput(sources, { getSettings } = {}) {
  const out = createFrame()
  const frames = sources.map(() => null)
  const was = sources.map(() => 0)
  const sigOf = (f) => f.throttle * 1000 + f.brake * 100 + f.steer * 7 + (f.handbrake ? 3 : 0)
  const fallbackName = sources.find((s) => s.name === 'keyboard')?.name || sources[0].name
  const input = {
    last: fallbackName,
    clear() {
      for (let i = 0; i < sources.length; i++) {
        sources[i].clear()
        was[i] = 0
      }
      zero(out)
    },
    read() {
      zero(out)
      const pref = getSettings?.()?.devicePreference || 'auto'
      let chosenIdx = -1
      let chosenIsLast = false
      let anyBrake = 0
      let anyReset = false
      let anyHandbrake = false
      let anyOvertake = false

      for (let i = 0; i < sources.length; i++) {
        const s = sources[i]
        const f = s.read()
        frames[i] = f
        const sig = sigOf(f)
        if ((sig !== was[i] && sig !== 0) || f.reset) {
          if (pref === 'auto' || s.name === pref) input.last = s.name
        }
        was[i] = sig
        if (pref === 'auto' || s.name === pref) {
          anyBrake = Math.max(anyBrake, f.brake)
          anyReset ||= f.reset
          anyHandbrake ||= f.handbrake
          anyOvertake ||= Boolean(f.overtake)
          if (sig !== 0 || f.reset) {
            if (s.name === input.last) {
              chosenIdx = i
              chosenIsLast = true
            } else if (!chosenIsLast && chosenIdx < 0) {
              chosenIdx = i
            }
          }
        }
      }

      if (pref !== 'auto') {
        const prefIdx = sources.findIndex((s) => s.name === pref && s.connected !== false)
        if (prefIdx >= 0) {
          chosenIdx = prefIdx
          input.last = sources[prefIdx].name
        } else {
          // Preferred device disconnected/unavailable -> safe keyboard fallback
          const fbIdx = sources.findIndex((s) => s.name === fallbackName)
          chosenIdx = fbIdx >= 0 ? fbIdx : 0
          input.last = sources[chosenIdx].name
        }
      } else if (chosenIdx < 0) {
        const lastIdx = sources.findIndex((s) => s.name === input.last)
        if (lastIdx >= 0 && sources[lastIdx].connected !== false) {
          chosenIdx = lastIdx
        } else {
          input.last = fallbackName
          chosenIdx = sources.findIndex((s) => s.name === fallbackName)
          if (chosenIdx < 0) chosenIdx = 0
        }
      }

      const winner = frames[chosenIdx]
      out.steer = clamp(winner.steer)
      out.throttle = Math.max(0, Math.min(1, winner.throttle))
      out.brake = Math.max(0, Math.min(1, pref === 'auto' ? Math.max(winner.brake, anyBrake) : winner.brake))
      out.handbrake = Boolean(pref === 'auto' ? (winner.handbrake || anyHandbrake) : winner.handbrake)
      out.overtake = Boolean(pref === 'auto' ? (winner.overtake || anyOvertake) : winner.overtake)
      out.reset = Boolean(pref === 'auto' ? (winner.reset || anyReset) : winner.reset)
      out.source = sources[chosenIdx].name
      return out
    },
  }
  return input
}
