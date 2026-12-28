import { createJoystick } from '../controls/createJoystick.js'

export function createTouchControls(root, source) {
  root.innerHTML = `<div id="stick"><span>steer</span></div><button id="t-brake">Brake</button><button id="t-throttle">Gas</button><button id="t-reset">Reset</button>`
  const abort = new AbortController(), { signal } = abort
  const zone = root.querySelector('#stick')
  let joystick = createJoystick(zone, source.setStick)
  for (const k of ['throttle', 'brake']) {
    const b = root.querySelector('#t-' + k)
    const up = (e) => { source.release(k, e.pointerId); b.classList.remove('on') }
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); source.press(k, e.pointerId); b.classList.add('on') }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, up, { signal })
  }
  root.querySelector('#t-reset').addEventListener('pointerdown', (e) => { e.preventDefault(); source.requestReset() }, { signal })
  root.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })

  return {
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
