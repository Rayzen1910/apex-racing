import { createJoystick } from '../controls/createJoystick.js'

export function createTouchControls(root, source) {
  root.innerHTML = `<div id="stick"><span>steer</span></div><button id="t-overtake" type="button" aria-label="Overtake boost">OV</button><button id="t-brake">Brake</button><button id="t-throttle">Gas</button><button id="t-reset">Reset</button>`
  const abort = new AbortController(), { signal } = abort
  const zone = root.querySelector('#stick')
  const ovBtn = root.querySelector('#t-overtake')
  let lastOvCls = ''
  let joystick = createJoystick(zone, source.setStick)
  for (const k of ['throttle', 'brake', 'overtake']) {
    const b = root.querySelector('#t-' + k)
    const up = (e) => { source.release(k, e.pointerId); b.classList.remove('on') }
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); source.press(k, e.pointerId); b.classList.add('on') }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, up, { signal })
  }
  root.querySelector('#t-reset').addEventListener('pointerdown', (e) => { e.preventDefault(); source.requestReset() }, { signal })
  root.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })

  return {
    syncOvertake(ersState) {
      if (!ovBtn || !ersState) return
      const nextCls = ersState.active ? 'is-active' : (ersState.charge < 10 ? 'is-low' : 'is-ready')
      if (nextCls === lastOvCls) return
      lastOvCls = nextCls
      ovBtn.classList.toggle('is-active', nextCls === 'is-active')
      ovBtn.classList.toggle('is-low', nextCls === 'is-low')
      ovBtn.classList.toggle('is-ready', nextCls === 'is-ready')
    },
    // Rebuild the joystick: if its touch-end was lost (app switch), it would stay "busy"
    release() {
      joystick.destroy()
      joystick = createJoystick(zone, source.setStick)
      source.clear()
      root.querySelectorAll('.on').forEach((b) => b.classList.remove('on'))
    },
    destroy() {
      abort.abort()
      joystick.destroy()
      source.clear()
      root.innerHTML = ''
    },
  }
}
