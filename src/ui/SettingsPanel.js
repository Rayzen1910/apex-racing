import { DEFAULT_CONTROL_SETTINGS } from '../controls/settings.js'

export function createSettingsPanel(root, { getSettings, onChange, onReset }) {
  root.innerHTML = `<button id="settings-btn" type="button" aria-expanded="false" aria-controls="settings-panel">Settings</button>
    <div id="settings-panel" hidden role="dialog" aria-labelledby="set-title">
      <div class="set-topbar">
        <div class="set-topbar-left">
          <div class="set-title-wrap">
            <span class="race-kicker">SETTINGS</span>
            <b id="set-title">CONTROLS &amp; GRAPHICS</b>
          </div>
          <span id="set-active-device">keyboard</span>
        </div>
        <button id="set-close" type="button" aria-label="Close settings">&times;</button>
      </div>
      <div class="set-body">
        <div class="set-head"><b>Controls</b><span class="set-sub">INPUT CALIBRATION</span></div>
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
        <div class="set-head"><b>Graphics &amp; Audio</b><span class="set-sub">RENDER &amp; SOUND</span></div>
        <label>Quality
          <select id="set-quality">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="ultra">Ultra</option>
          </select>
        </label>
        <label>Master Vol <span id="val-master-vol"></span>
          <input id="set-master-vol" type="range" min="0" max="1" step="0.05">
        </label>
        <label>Mute Audio
          <input id="set-audio-mute" type="checkbox">
        </label>
      </div>
      <div class="set-footer">
        <button id="set-reset" type="button">Reset Defaults</button>
        <button id="set-done" type="button">Done</button>
      </div>
    </div>`

  const abort = new AbortController()
  const { signal } = abort
  const btn = root.querySelector('#settings-btn')
  const panel = root.querySelector('#settings-panel')
  const closeBtn = root.querySelector('#set-close')
  const doneBtn = root.querySelector('#set-done')
  const deviceEl = root.querySelector('#set-device')
  const kbEl = root.querySelector('#set-kb-sens')
  const steerEl = root.querySelector('#set-steer-sens')
  const dzEl = root.querySelector('#set-gp-deadzone')
  const qualityEl = root.querySelector('#set-quality')
  const volEl = root.querySelector('#set-master-vol')
  const muteEl = root.querySelector('#set-audio-mute')
  const valKb = root.querySelector('#val-kb-sens')
  const valSteer = root.querySelector('#val-steer-sens')
  const valDz = root.querySelector('#val-gp-dz')
  const valVol = root.querySelector('#val-master-vol')
  const activeEl = root.querySelector('#set-active-device')
  const resetBtn = root.querySelector('#set-reset')

  const syncUI = (s = getSettings() || DEFAULT_CONTROL_SETTINGS) => {
    deviceEl.value = s.devicePreference
    kbEl.value = String(s.keyboardSensitivity)
    steerEl.value = String(s.steeringSensitivity)
    dzEl.value = String(s.gamepadDeadzone)
    qualityEl.value = s.qualityTier
    volEl.value = String(s.masterVolume)
    muteEl.checked = Boolean(s.audioMuted)
    valKb.textContent = Number(s.keyboardSensitivity).toFixed(1)
    valSteer.textContent = Number(s.steeringSensitivity).toFixed(1)
    valDz.textContent = Number(s.gamepadDeadzone).toFixed(2)
    valVol.textContent = Math.round(Number(s.masterVolume) * 100) + '%'
  }

  const emitChange = () => {
    const next = {
      ...getSettings(),
      devicePreference: deviceEl.value,
      keyboardSensitivity: Number(kbEl.value),
      steeringSensitivity: Number(steerEl.value),
      gamepadDeadzone: Number(dzEl.value),
      qualityTier: qualityEl.value,
      masterVolume: Number(volEl.value),
      audioMuted: Boolean(muteEl.checked),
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

  const closePanel = (e) => {
    e?.stopPropagation()
    panel.hidden = true
    btn.setAttribute('aria-expanded', 'false')
  }
  closeBtn.addEventListener('click', closePanel, { signal })
  doneBtn.addEventListener('click', closePanel, { signal })

  panel.addEventListener('keydown', (e) => e.stopPropagation(), { signal })
  panel.addEventListener('pointerdown', (e) => e.stopPropagation(), { signal })
  for (const el of [deviceEl, kbEl, steerEl, dzEl, qualityEl, volEl, muteEl]) {
    el.addEventListener('input', emitChange, { signal })
  }
  muteEl.addEventListener('change', emitChange, { signal })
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
