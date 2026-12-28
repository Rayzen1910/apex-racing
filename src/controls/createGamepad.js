import { DEFAULT_CONTROL_SETTINGS } from './settings.js'

const clamp01 = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0)
const clamp11 = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0)

export function applyDeadzone(value, deadzone = DEFAULT_CONTROL_SETTINGS.gamepadDeadzone, sensitivity = 1.0) {
  const v = clamp11(value)
  const dz = Math.max(0, Math.min(0.49, Number.isFinite(deadzone) ? deadzone : 0))
  const mag = Math.abs(v)
  if (mag <= dz) return 0
  const norm = (mag - dz) / (1 - dz)
  const sens = Number.isFinite(sensitivity) ? Math.max(0.1, Math.min(2.5, sensitivity)) : 1.0
  return clamp11(Math.sign(v) * norm * sens)
}

function readButtonAnalog(buttons, index) {
  const b = buttons?.[index]
  if (!b) return 0
  if (typeof b === 'number') return clamp01(b)
  if (typeof b.value === 'number') return clamp01(b.value)
  return b.pressed ? 1 : 0
}

function readButtonPressed(buttons, index) {
  const b = buttons?.[index]
  if (!b) return false
  if (typeof b === 'object') return Boolean(b.pressed || (typeof b.value === 'number' && b.value > 0.5))
  return Boolean(b)
}

export function createGamepadSource({
  target = typeof window !== 'undefined' ? window : null,
  getGamepads = () => (typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []),
  getSettings = () => DEFAULT_CONTROL_SETTINGS,
  onDisconnect = null,
} = {}) {
  const out = { throttle: 0, brake: 0, steer: 0, handbrake: false, reset: false, source: 'gamepad' }
  const abort = new AbortController()
  const { signal } = abort
  let activeIndex = -1
  let deviceName = ''
  let prevResetPressed = false

  const resetOut = () => {
    out.throttle = 0
    out.brake = 0
    out.steer = 0
    out.handbrake = false
    out.reset = false
    return out
  }

  const pickPad = (pads) => {
    if (!pads || !pads.length) return null
    if (activeIndex >= 0) {
      const current = pads[activeIndex]
      if (current && current.connected !== false) return current
    }
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i]
      if (p && p.connected !== false) {
        activeIndex = typeof p.index === 'number' ? p.index : i
        return p
      }
    }
    return null
  }

  if (target?.addEventListener) {
    target.addEventListener('gamepadconnected', (e) => {
      const idx = e?.gamepad?.index
      if (activeIndex < 0 && typeof idx === 'number') {
        activeIndex = idx
        deviceName = e.gamepad.id || ''
      }
    }, { signal })
    target.addEventListener('gamepaddisconnected', (e) => {
      const idx = e?.gamepad?.index
      if (typeof idx !== 'number' || idx === activeIndex) {
        activeIndex = -1
        deviceName = ''
        prevResetPressed = false
        resetOut()
        onDisconnect?.()
      }
    }, { signal })
  }

  return {
    name: 'gamepad',
    get connected() { return activeIndex >= 0 },
    get deviceName() { return deviceName },
    get activeIndex() { return activeIndex },
    clear() {
      prevResetPressed = false
      resetOut()
    },
    destroy() {
      abort.abort()
      activeIndex = -1
      deviceName = ''
      prevResetPressed = false
      resetOut()
    },
    read() {
      let pads = null
      try { pads = getGamepads() } catch { pads = null }
      const pad = pickPad(pads)
      if (!pad) {
        if (activeIndex >= 0) {
          activeIndex = -1
          deviceName = ''
          prevResetPressed = false
          onDisconnect?.()
        }
        return resetOut()
      }
      deviceName = pad.id || 'Gamepad'
      const cfg = getSettings() || DEFAULT_CONTROL_SETTINGS
      const rawSteer = pad.axes?.[cfg.gamepadSteerAxis] ?? 0
      out.steer = applyDeadzone(rawSteer, cfg.gamepadDeadzone, cfg.steeringSensitivity)
      out.throttle = readButtonAnalog(pad.buttons, cfg.gamepadThrottleButton)
      out.brake = readButtonAnalog(pad.buttons, cfg.gamepadBrakeButton)
      out.handbrake = readButtonPressed(pad.buttons, cfg.gamepadHandbrakeButton)
      const resetNow = readButtonPressed(pad.buttons, cfg.gamepadResetButton)
      out.reset = resetNow && !prevResetPressed
      prevResetPressed = resetNow
      return out
    },
  }
}
