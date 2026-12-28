import { DEFAULT_CONTROL_SETTINGS } from '../controls/settings.js'

export function createSettingsPanel(root, { getSettings, onChange, onReset }) {
  root.innerHTML = `<button id="settings-btn" type="button" aria-expanded="false" aria-controls="settings-panel">Settings</button>
    <div id="settings-panel" hidden>
      <div class="set-head"><b>Controls</b><span id="set-active-device">keyboard</span></div>
      <label>Device
        <select id="set-device">
          <option value="auto">Auto</option>
          <option value="keyboard">Keyboard</option>
          <option value="mobile">Touch</option>
          <option value="gamepad">Gamepad</option>
        </select>
      </label>
      <label>KB Sens <span id="val-kb-sens"></span>
        <input id="set-kb-sens" type="range" min="0.3" max="2.0" step="0.1">
      </label>
      <label>Steer Sens <span id="val-steer-sens"></span>
        <input id="set-steer-sens" type="range" min="0.3" max="2.0" step="0.1">
      </label>
      <label>GP Deadzone <span id="val-gp-dz"></span>
        <input id="set-gp-deadzone" type="range" min="0" max="0.4" step="0.02">
      </label>
      <button id="set-reset" type="button">Reset Defaults</button>
    </div>`

  const abort = new AbortController()
  const { signal } = abort
  const btn = root.querySelector('#settings-btn')
  const panel = root.querySelector('#settings-panel')
  const deviceEl = root.querySelector('#set-device')
  const kbEl = root.querySelector('#set-kb-sens')
  const steerEl = root.querySelector('#set-steer-sens')
  const dzEl = root.querySelector('#set-gp-deadzone')
  const valKb = root.querySelector('#val-kb-sens')
  const valSteer = root.querySelector('#val-steer-sens')
  const valDz = root.querySelector('#val-gp-dz')
  const activeEl = root.querySelector('#set-active-device')
  const resetBtn = root.querySelector('#set-reset')

  const syncUI = (s = getSettings() || DEFAULT_CONTROL_SETTINGS) => {
    deviceEl.value = s.devicePreference
    kbEl.value = String(s.keyboardSensitivity)
    steerEl.value = String(s.steeringSensitivity)
    dzEl.value = String(s.gamepadDeadzone)
    valKb.textContent = Number(s.keyboardSensitivity).toFixed(1)
    valSteer.textContent = Number(s.steeringSensitivity).toFixed(1)
    valDz.textContent = Number(s.gamepadDeadzone).toFixed(2)
  }

  const emitChange = () => {
    const next = {
      ...getSettings(),
      devicePreference: deviceEl.value,
      keyboardSensitivity: Number(kbEl.value),
      steeringSensitivity: Number(steerEl.value),
      gamepadDeadzone: Number(dzEl.value),
    }
    syncUI(next)
    onChange?.(next)
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation()
    const open = panel.hidden
    panel.hidden = !open
    btn.setAttribute('aria-expanded', String(open))
    if (open) syncUI()
  }, { signal })

  panel.addEventListener('keydown', (e) => e.stopPropagation(), { signal })
  panel.addEventListener('pointerdown', (e) => e.stopPropagation(), { signal })
  for (const el of [deviceEl, kbEl, steerEl, dzEl]) el.addEventListener('input', emitChange, { signal })
  resetBtn.addEventListener('click', () => {
    const next = onReset?.() || DEFAULT_CONTROL_SETTINGS
    syncUI(next)
  }, { signal })

  syncUI()
  let lastSource = ''
  return {
    updateActiveDevice(source, gamepadConnected = false) {
      const label = gamepadConnected && source === 'gamepad' ? 'gamepad (connected)' : source
      if (lastSource !== label) {
        lastSource = label
        activeEl.textContent = label
      }
    },
    open() {
      panel.hidden = false
      btn.setAttribute('aria-expanded', 'true')
      syncUI()
    },
    destroy() {
      abort.abort()
      root.innerHTML = ''
    },
  }
}
