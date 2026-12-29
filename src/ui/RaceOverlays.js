export function formatRaceTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '--:--.---'
  const totalMs = Math.round(seconds * 1000)
  const mins = Math.floor(totalMs / 60000)
  const secs = Math.floor((totalMs % 60000) / 1000)
  const ms = totalMs % 1000
  return `${mins}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`
}

export function createRaceOverlays(root, { onPauseToggle, onResume, onRestart, onOpenControls, onMainMenu }) {
  root.innerHTML = `
    <div id="hit-flash" aria-hidden="true"></div>
    <button id="pause-btn" type="button" aria-label="Pause race">Pause</button>
    <div id="countdown-overlay" hidden aria-live="assertive">
      <div id="countdown-card" class="countdown-card">
        <span id="countdown-kicker" class="countdown-kicker">LIGHTS OUT</span>
        <span id="countdown-text"></span>
      </div>
      <div id="countdown-hold" class="countdown-hold">HOLD STEADY</div>
    </div>
    <div id="pause-overlay" class="race-modal" hidden role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div class="race-card pause-card">
        <div class="pause-head">
          <div id="pause-kicker" class="race-kicker">TIME TRIAL</div>
          <h2 id="pause-title">PAUSED</h2>
        </div>
        <div class="race-actions">
          <button id="pause-resume" class="btn-primary" type="button">Resume</button>
          <button id="pause-restart" type="button">Restart</button>
          <button id="pause-controls" type="button">Controls</button>
          <button id="pause-menu" type="button">Main Menu</button>
        </div>
        <div class="pause-footer">
          <span>ESC / P TO RESUME</span>
          <span class="pause-ready">READY</span>
        </div>
      </div>
    </div>
    <div id="results-overlay" class="race-modal" hidden role="dialog" aria-modal="true" aria-labelledby="results-title">
      <div class="race-card race-card-wide results-card">
        <div class="results-head">
          <div>
            <div class="race-kicker">SESSION COMPLETE</div>
            <h2 id="results-title">TIME TRIAL RESULTS</h2>
          </div>
        </div>
        <div class="results-body">
          <div class="results-summary">
            <div><span>Best Lap</span><b id="res-best">--:--.---</b></div>
            <div><span>Total Time</span><b id="res-total">0:00.000</b></div>
            <div><span>Valid Laps</span><b id="res-valid">0/3</b></div>
          </div>
          <div id="res-standings-wrap" hidden>
            <div class="race-subhead">CLASSIFICATION</div>
            <table class="results-table">
              <thead><tr><th>Pos</th><th>Driver</th><th>Team</th><th>Lap</th></tr></thead>
              <tbody id="res-standings"></tbody>
            </table>
          </div>
          <div class="race-subhead">LAP BREAKDOWN</div>
          <table class="results-table">
            <thead><tr><th>Lap</th><th>Time</th><th>Status</th></tr></thead>
            <tbody id="res-laps"></tbody>
          </table>
        </div>
        <div class="race-actions results-actions">
          <button id="results-menu" type="button">Main Menu</button>
          <button id="results-retry" class="btn-primary" type="button">Retry</button>
        </div>
      </div>
    </div>`

  const abort = new AbortController()
  const { signal } = abort

  const hitFlashEl = root.querySelector('#hit-flash')
  const pauseBtn = root.querySelector('#pause-btn')
  const pauseKicker = root.querySelector('#pause-kicker')
  const resultsTitle = root.querySelector('#results-title')
  const countdownEl = root.querySelector('#countdown-overlay')
  const countdownCard = root.querySelector('#countdown-card')
  const countdownKicker = root.querySelector('#countdown-kicker')
  const countdownHold = root.querySelector('#countdown-hold')
  const countdownText = root.querySelector('#countdown-text')
  const pauseEl = root.querySelector('#pause-overlay')
  const resultsEl = root.querySelector('#results-overlay')
  const resBest = root.querySelector('#res-best')
  const resTotal = root.querySelector('#res-total')
  const resValid = root.querySelector('#res-valid')
  const resLaps = root.querySelector('#res-laps')
  const resStandingsWrap = root.querySelector('#res-standings-wrap')
  const resStandings = root.querySelector('#res-standings')

  pauseBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    onPauseToggle?.()
  }, { signal })

  root.querySelector('#pause-resume').addEventListener('click', (e) => {
    e.stopPropagation()
    onResume?.()
  }, { signal })
  root.querySelector('#pause-restart').addEventListener('click', (e) => {
    e.stopPropagation()
    onRestart?.()
  }, { signal })
  root.querySelector('#pause-controls').addEventListener('click', (e) => {
    e.stopPropagation()
    onOpenControls?.()
  }, { signal })
  root.querySelector('#pause-menu').addEventListener('click', (e) => {
    e.stopPropagation()
    onMainMenu?.()
  }, { signal })
  root.querySelector('#results-retry').addEventListener('click', (e) => {
    e.stopPropagation()
    onRestart?.()
  }, { signal })
  root.querySelector('#results-menu').addEventListener('click', (e) => {
    e.stopPropagation()
    onMainMenu?.()
  }, { signal })

  for (const modal of [pauseEl, resultsEl]) {
    modal.addEventListener('pointerdown', (e) => e.stopPropagation(), { signal })
    modal.addEventListener('touchmove', (e) => e.preventDefault(), { signal, passive: false })
  }

  let lastPhase = ''
  let lastCountdown = ''
  let lastModeLabel = ''
  let renderedResultsCount = -1
  let menuOpen = false
  let flashTimer = null

  return {
    triggerHitFlash(intensity = 0.5) {
      if (!hitFlashEl) return
      const alpha = Math.max(0.08, Math.min(0.32, intensity * 0.32))
      hitFlashEl.style.opacity = alpha.toFixed(2)
      if (flashTimer) clearTimeout(flashTimer)
      flashTimer = setTimeout(() => {
        if (hitFlashEl) hitFlashEl.style.opacity = '0'
        flashTimer = null
      }, 130)
    },
    setMenuOpen(open) {
      menuOpen = Boolean(open)
      if (menuOpen) {
        pauseEl.hidden = true
        resultsEl.hidden = true
        pauseBtn.hidden = true
        countdownEl.hidden = true
        if (hitFlashEl) hitFlashEl.style.opacity = '0'
        lastPhase = ''
        lastCountdown = ''
      }
    },
    update(raceState) {
      if (menuOpen) return
      const phase = raceState.phase
      const cd = raceState.countdownDisplay || ''
      const modeLabel = raceState.modeLabel || 'TIME TRIAL'

      if (lastModeLabel !== modeLabel) {
        lastModeLabel = modeLabel
        pauseKicker.textContent = modeLabel
        resultsTitle.textContent = `${modeLabel} RESULTS`
      }

      if (lastCountdown !== cd) {
        lastCountdown = cd
        const isGo = cd === 'GO'
        countdownText.textContent = cd
        countdownKicker.textContent = isGo ? 'LAUNCH' : 'LIGHTS OUT'
        countdownHold.hidden = isGo || !cd
        countdownCard.classList.toggle('go', isGo)
        countdownText.classList.toggle('go', isGo)
        countdownCard.classList.remove('pop')
        if (cd) {
          void countdownCard.offsetWidth
          countdownCard.classList.add('pop')
        }
        countdownEl.hidden = !cd || phase === 'paused' || phase === 'finished'
      }

      if (lastPhase !== phase) {
        lastPhase = phase
        pauseEl.hidden = phase !== 'paused'
        resultsEl.hidden = phase !== 'finished'
        pauseBtn.hidden = phase === 'finished'
        countdownEl.hidden = !cd || phase === 'paused' || phase === 'finished'

        if (phase === 'finished' && renderedResultsCount !== raceState.completedLaps.length) {
          renderedResultsCount = raceState.completedLaps.length
          resBest.textContent = formatRaceTime(raceState.bestLapTime)
          resTotal.textContent = formatRaceTime(raceState.totalTime)
          resValid.textContent = `${raceState.validLaps}/${raceState.totalLaps}`
          resLaps.innerHTML = ''
          for (const entry of raceState.completedLaps) {
            const tr = document.createElement('tr')
            const tdLap = document.createElement('td')
            tdLap.textContent = String(entry.lap)
            const tdTime = document.createElement('td')
            tdTime.textContent = formatRaceTime(entry.time)
            const tdStatus = document.createElement('td')
            tdStatus.textContent = entry.valid ? 'VALID' : 'INVALID'
            tdStatus.className = entry.valid ? 'valid' : 'invalid'
            tr.append(tdLap, tdTime, tdStatus)
            resLaps.append(tr)
          }
          if (raceState.standings && raceState.standings.length > 1) {
            resStandingsWrap.hidden = false
            resStandings.innerHTML = ''
            for (const row of raceState.standings) {
              const tr = document.createElement('tr')
              if (row.isPlayer) tr.className = 'is-player'
              const tdPos = document.createElement('td')
              tdPos.textContent = `P${row.position}`
              const tdName = document.createElement('td')
              tdName.textContent = row.name
              const tdTeam = document.createElement('td')
              tdTeam.textContent = row.team
              const tdLap = document.createElement('td')
              tdLap.textContent = row.finished ? 'FIN' : `L${row.lap}`
              tr.append(tdPos, tdName, tdTeam, tdLap)
              resStandings.append(tr)
            }
          } else {
            resStandingsWrap.hidden = true
          }
        } else if (phase !== 'finished') {
          renderedResultsCount = -1
        }
      }
    },
    destroy() {
      if (flashTimer) { clearTimeout(flashTimer); flashTimer = null }
      abort.abort()
      root.innerHTML = ''
    },
  }
}
