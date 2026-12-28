import { formatRaceTime } from './RaceOverlays.js'

export function createHud(root) {
  root.innerHTML = `<div id="dash">
    <div id="mode-row"><span id="mode-label">TIME TRIAL</span> · <b id="pos-label">P1/1</b> · <span id="lapvalid" class="valid">VALID</span></div>
    <div><b id="speed">0</b> km/h</div><div>Gear <b id="gear">1</b></div><div><span id="rpm"></span> rpm</div>
    <div id="rpm-track"><div id="rpm-fill"></div></div>
    <div>Throttle <span id="thr"></span>%</div><div>Brake <span id="brk"></span>%</div>
    <div>Steer <input id="str" type="range" min="-1" max="1" step="0.01" disabled></div>
    <div>Lap <b id="lap">1</b><span id="lap-total">/3</span> · CP <span id="cp">0/5</span> · <span id="laptime">0.0s</span></div>
    <div id="time-row">Best <span id="bestlap">--:--.---</span> · Total <span id="totaltime">0:00.000</span></div>
    <div id="src"></div></div>
    <pre id="debug"></pre><div id="help">W/↑ throttle, S/↓ brake, A D/← → steer, Space handbrake, R reset, P/Esc pause, H debug</div>`
  const el = {}
  for (const id of [
    'dash', 'mode-label', 'pos-label', 'lapvalid',
    'speed', 'gear', 'rpm', 'rpm-fill', 'thr', 'brk', 'str',
    'lap', 'lap-total', 'cp', 'laptime', 'bestlap', 'totaltime',
    'src', 'debug',
  ]) el[id] = root.querySelector('#' + id)
  const onKey = (e) => { if (e.code === 'KeyH') el.debug.hidden = !el.debug.hidden }
  addEventListener('keydown', onKey)
  const shown = {}
  const set = (id, v, prop = 'textContent') => { if (shown[id] !== v) el[id][prop] = shown[id] = v }
  return {
    debug: el.debug,
    update(s, source, raceState = null, maxRpm = 12500) {
      set('speed', Math.round(s.kmh)); set('gear', s.gear); set('rpm', Math.round(s.rpm / 50) * 50)
      const rpmPct = Math.round(Math.max(0, Math.min(1, s.rpm / (maxRpm || 12500))) * 50) * 2
      if (shown._rpmPct !== rpmPct) {
        shown._rpmPct = rpmPct
        el['rpm-fill'].style.width = rpmPct + '%'
      }
      const isRedline = rpmPct >= 90
      if (shown._redline !== isRedline) {
        shown._redline = isRedline
        el.dash.classList.toggle('is-redline', isRedline)
      }
      set('thr', Math.round(s.throttle * 100)); set('brk', Math.round(s.brake * 100))
      set('str', Math.round(s.steer * 50) / 50, 'value'); set('src', 'Input: ' + source)
      if (raceState) {
        const lap = raceState.currentLap ?? raceState.lap ?? 1
        set('lap', lap)
        if (raceState.totalLaps != null) set('lap-total', '/' + raceState.totalLaps)
        set('cp', `${raceState.checkpointsPassed}/${raceState.totalCheckpoints - 1}`)
        set('laptime', formatRaceTime(raceState.currentLapTime))
        set('bestlap', formatRaceTime(raceState.bestLapTime))
        if (raceState.totalTime != null) set('totaltime', formatRaceTime(raceState.totalTime))
        if (raceState.modeLabel) set('mode-label', raceState.modeLabel)
        if (raceState.positionLabel) set('pos-label', raceState.positionLabel)
        const validLabel = raceState.offTrack ? 'OFF-TRACK' : (raceState.lapValid === false ? 'INVALID' : 'VALID')
        set('lapvalid', validLabel)
        const cls = validLabel === 'VALID' ? 'valid' : 'invalid'
        if (shown._validCls !== cls) {
          el.lapvalid.className = shown._validCls = cls
        }
      }
    },
    destroy() {
      removeEventListener('keydown', onKey)
      root.innerHTML = ''
    },
  }
}
