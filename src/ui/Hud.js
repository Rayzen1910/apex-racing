import { formatRaceTime } from './RaceOverlays.js'

export function createHud(root) {
  root.innerHTML = `<div class="hud-touch-wrap">
    <div id="hud-top" aria-label="Race Timing Telemetry">
      <div id="mode-row">
        <span id="mode-label">TIME TRIAL</span>
        <span class="hud-sep">·</span>
        <b id="pos-label">P1/1</b>
        <span id="lapvalid" class="valid">VALID</span>
        <span class="hud-lap-meta">LAP <b id="lap">1</b><span id="lap-total">/3</span> · CP <span id="cp">0/5</span></span>
      </div>
      <div id="time-row">
        <div class="hud-time-cell"><span class="hud-k">CURRENT</span><span id="laptime">0.0s</span></div>
        <div class="hud-time-cell"><span class="hud-k">BEST LAP</span><span id="bestlap">--:--.---</span></div>
        <div class="hud-time-cell"><span class="hud-k">RACE TIME</span><span id="totaltime">0:00.000</span></div>
      </div>
    </div>
    <div id="dash" aria-label="Vehicle Telemetry">
      <div class="dash-top">
        <div class="dash-speed-wrap"><b id="speed">0</b><span class="hud-unit">KM/H</span></div>
        <div class="dash-gear-box"><span class="hud-k">GEAR</span><b id="gear">1</b></div>
      </div>
      <div class="dash-rpm-head"><span class="hud-k">RPM</span><span id="rpm-readout"><span id="rpm">0</span> rpm</span></div>
      <div id="rpm-track" aria-label="Engine RPM"><div id="rpm-fill"></div><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i><i class="rpm-seg"></i></div>
      <div id="ers-row" aria-label="Overtake battery">
        <span id="ers-pill" class="is-idle">ERS</span>
        <div id="ers-track"><div id="ers-fill"></div></div>
        <span id="ers-pct">100%</span>
        <span id="slipstream-pill" hidden>SLIPSTREAM</span>
      </div>
      <div id="tyre-row" aria-label="Tyre compound and wear">
        <span id="tyre-pill" class="is-medium">M</span>
        <div id="tyre-track"><div id="tyre-fill" class="is-medium"></div></div>
        <span id="tyre-pct">100%</span>
        <span id="tyre-note" hidden></span>
      </div>
      <div class="dash-inputs">
        <div class="dash-bar-cell">
          <div class="dash-bar-head"><span class="hud-k">THR</span><span class="hud-pct hud-pct-thr"><span id="thr">0</span>%</span></div>
          <div class="dash-micro"><div id="thr-bar"></div></div>
        </div>
        <div class="dash-bar-cell">
          <div class="dash-bar-head"><span class="hud-k">BRK</span><span class="hud-pct hud-pct-brk"><span id="brk">0</span>%</span></div>
          <div class="dash-micro"><div id="brk-bar"></div></div>
        </div>
        <div class="dash-bar-cell dash-str-cell">
          <div class="dash-bar-head"><span class="hud-k">STR</span></div>
          <input id="str" type="range" min="-1" max="1" step="0.01" disabled>
        </div>
      </div>
      <div id="src"><span class="hud-chip">INPUT <b id="hud-input">KEYBOARD</b></span><span class="hud-chip">TCS <b id="hud-tcs">ON</b></span></div>
    </div>
  </div>
  <div id="damage-pill" hidden role="status" aria-live="polite"></div>
  <pre id="debug"></pre><div id="help">W/↑ throttle, S/↓ brake, A D/← → steer, Shift OV, Space handbrake, R reset, P/Esc pause, H debug</div>`
  const el = {}
  for (const id of [
    'dash', 'mode-label', 'pos-label', 'lapvalid',
    'speed', 'gear', 'rpm', 'rpm-fill', 'ers-pill', 'ers-fill', 'ers-pct', 'slipstream-pill',
    'tyre-pill', 'tyre-fill', 'tyre-pct', 'tyre-note',
    'thr', 'thr-bar', 'brk', 'brk-bar', 'str',
    'lap', 'lap-total', 'cp', 'laptime', 'bestlap', 'totaltime',
    'src', 'hud-input', 'hud-tcs', 'damage-pill', 'debug',
  ]) el[id] = root.querySelector('#' + id)
  const rpmSegs = Array.from(root.querySelectorAll('.rpm-seg'))
  const onKey = (e) => { if (e.code === 'KeyH') el.debug.hidden = !el.debug.hidden }
  addEventListener('keydown', onKey)
  const shown = {}
  const set = (id, v, prop = 'textContent') => { if (shown[id] !== v) el[id][prop] = shown[id] = v }
  return {
    debug: el.debug,
    update(s, source, raceState = null, maxRpm = 12500, damageState = null, ersState = null, aeroState = null, tyreState = null) {
      const isRev = Boolean(s.reversing || s.gear === 0)
      set('speed', Math.round(s.kmh)); set('gear', isRev ? 'R' : s.gear); set('rpm', Math.round(s.rpm / 50) * 50)
      if (shown._rev !== isRev) {
        shown._rev = isRev
        el.gear.classList.toggle('is-reverse', isRev)
      }
      const rpmPct = Math.round(Math.max(0, Math.min(1, s.rpm / (maxRpm || 12500))) * 50) * 2
      if (shown._rpmPct !== rpmPct) {
        shown._rpmPct = rpmPct
        el['rpm-fill'].style.width = rpmPct + '%'
        const lit = Math.ceil((rpmPct / 100) * rpmSegs.length)
        for (let i = 0; i < rpmSegs.length; i++) {
          const on = i < lit
          const cls = on ? (i >= 15 ? 'rpm-seg is-lit is-red' : i >= 10 ? 'rpm-seg is-lit is-top' : i >= 5 ? 'rpm-seg is-lit is-mid' : 'rpm-seg is-lit') : 'rpm-seg'
          if (rpmSegs[i].className !== cls) rpmSegs[i].className = cls
        }
      }
      const isRedline = rpmPct >= 90
      if (shown._redline !== isRedline) {
        shown._redline = isRedline
        el.dash.classList.toggle('is-redline', isRedline)
      }
      const thrPct = Math.round(s.throttle * 100)
      const brkPct = Math.round(s.brake * 100)
      if (shown.thr !== thrPct) {
        el.thr.textContent = shown.thr = thrPct
        el['thr-bar'].style.width = thrPct + '%'
      }
      if (shown.brk !== brkPct) {
        el.brk.textContent = shown.brk = brkPct
        el['brk-bar'].style.width = brkPct + '%'
      }
      set('str', Math.round(s.steer * 50) / 50, 'value')
      const srcLabel = String(source || 'KEYBOARD').toUpperCase().includes('TOUCH') ? 'TOUCH' : String(source || 'KEYBOARD').toUpperCase()
      set('hud-input', srcLabel)
      set('hud-tcs', 'ON')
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
      const dmgStage = damageState?.stage || 'healthy'
      let dmgText = ''
      let dmgCls = ''
      if (dmgStage === 'exploded') {
        dmgText = 'CRASHED - RECOVERING'
        dmgCls = 'is-exploded'
      } else if (dmgStage === 'fire') {
        dmgText = 'CRITICAL DAMAGE · FIRE'
        dmgCls = 'is-fire'
      }
      const dmgHidden = dmgText === ''
      if (shown._dmgHidden !== dmgHidden) {
        shown._dmgHidden = dmgHidden
        el['damage-pill'].hidden = dmgHidden
      }
      if (!dmgHidden) {
        if (shown._dmgText !== dmgText) {
          shown._dmgText = dmgText
          el['damage-pill'].textContent = dmgText
        }
        if (shown._dmgCls !== dmgCls) {
          shown._dmgCls = dmgCls
          el['damage-pill'].className = dmgCls
        }
      }
      if (ersState) {
        const chargePct = Math.round(Math.max(0, Math.min(100, ersState.charge ?? 0)))
        if (shown._ersPct !== chargePct) {
          shown._ersPct = chargePct
          el['ers-fill'].style.width = chargePct + '%'
          el['ers-pct'].textContent = chargePct + '%'
        }
        const ersMode = ersState.mode || 'IDLE'
        const ersLabel = ersMode === 'OV' ? 'OV' : (ersMode === 'RCH' ? 'RCH' : 'ERS')
        const ersCls = ersMode === 'OV'
          ? 'is-ov'
          : (ersMode === 'RCH' ? 'is-rch' : (chargePct < 10 ? 'is-low' : 'is-idle'))
        if (shown._ersLabel !== ersLabel) {
          shown._ersLabel = ersLabel
          el['ers-pill'].textContent = ersLabel
        }
        if (shown._ersCls !== ersCls) {
          shown._ersCls = ersCls
          el['ers-pill'].className = ersCls
          el['ers-fill'].className = ersCls
        }
      }
      const aeroText = aeroState?.active
        ? (aeroState.dirtyAirActive ? 'DIRTY AIR' : 'SLIPSTREAM')
        : ''
      const aeroHidden = aeroText === ''
      if (shown._aeroHidden !== aeroHidden) {
        shown._aeroHidden = aeroHidden
        el['slipstream-pill'].hidden = aeroHidden
      }
      if (!aeroHidden && shown._aeroText !== aeroText) {
        shown._aeroText = aeroText
        el['slipstream-pill'].textContent = aeroText
        el['slipstream-pill'].classList.toggle('is-dirty', aeroText === 'DIRTY AIR')
      }
      if (tyreState) {
        const comp = tyreState.compound || 'medium'
        const compLetter = comp === 'soft' ? 'S' : (comp === 'hard' ? 'H' : 'M')
        if (shown._tyreComp !== comp) {
          shown._tyreComp = comp
          el['tyre-pill'].textContent = compLetter
          el['tyre-pill'].className = `is-${comp}`
        }
        const wearPct = Math.round(Math.max(0, Math.min(100, tyreState.wearPct ?? (tyreState.wear ?? 1) * 100)))
        if (shown._tyrePct !== wearPct) {
          shown._tyrePct = wearPct
          el['tyre-fill'].style.width = wearPct + '%'
          el['tyre-pct'].textContent = wearPct + '%'
        }
        const wearCls = wearPct <= 22 ? 'is-crit' : (wearPct <= 45 ? 'is-warn' : `is-${comp}`)
        if (shown._tyreWearCls !== wearCls) {
          shown._tyreWearCls = wearCls
          el['tyre-fill'].className = wearCls
        }
        const noteText = tyreState.status && tyreState.status !== 'OK' ? tyreState.status : ''
        const noteHidden = noteText === ''
        if (shown._tyreNoteHidden !== noteHidden) {
          shown._tyreNoteHidden = noteHidden
          el['tyre-note'].hidden = noteHidden
        }
        if (!noteHidden && shown._tyreNoteText !== noteText) {
          shown._tyreNoteText = noteText
          el['tyre-note'].textContent = noteText
          el['tyre-note'].classList.toggle('is-marbles', noteText === 'MARBLES')
        }
      }
    },
    destroy() {
      removeEventListener('keydown', onKey)
      root.innerHTML = ''
    },
  }
}
