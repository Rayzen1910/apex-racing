export function createHud(root) {
  root.innerHTML = `<div id="dash"><div><b id="speed">0</b> km/h</div><div>Gear <b id="gear">1</b></div><div><span id="rpm"></span> rpm</div>
    <div>Throttle <span id="thr"></span>%</div><div>Brake <span id="brk"></span>%</div>
    <div>Steer <input id="str" type="range" min="-1" max="1" step="0.01" disabled></div>
    <div>Lap <b id="lap">1</b> · CP <span id="cp">0/5</span> · <span id="laptime">0.0s</span></div><div id="src"></div></div>
    <pre id="debug"></pre><div id="help">W/↑ throttle, S/↓ brake, A D/← → steer, Space handbrake (low speed), R reset, H debug</div>`
  const el = {}
  for (const id of ['speed', 'gear', 'rpm', 'thr', 'brk', 'str', 'lap', 'cp', 'laptime', 'src', 'debug']) el[id] = root.querySelector('#' + id)
  addEventListener('keydown', (e) => { if (e.code === 'KeyH') el.debug.hidden = !el.debug.hidden })
  const shown = {}
  const set = (id, v, prop = 'textContent') => { if (shown[id] !== v) el[id][prop] = shown[id] = v }
  return {
    debug: el.debug,
    update(s, source, lapState = null) {
      set('speed', Math.round(s.kmh)); set('gear', s.gear); set('rpm', Math.round(s.rpm / 50) * 50)
      set('thr', Math.round(s.throttle * 100)); set('brk', Math.round(s.brake * 100))
      set('str', Math.round(s.steer * 50) / 50, 'value'); set('src', 'Input: ' + source)
      if (lapState) {
        set('lap', lapState.lap)
        set('cp', `${lapState.checkpointsPassed}/${lapState.totalCheckpoints - 1}`)
        set('laptime', lapState.currentLapTime.toFixed(1) + 's')
      }
    },
  }
}
