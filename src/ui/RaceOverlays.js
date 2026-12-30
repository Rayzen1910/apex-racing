import { computeStartLightsState } from '../tracks/trackAtmosphereData.js'
import { getContrastTextColor } from './TimingTower.js'

export function formatRaceTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '--:--.---'
  const totalMs = Math.round(seconds * 1000)
  const mins = Math.floor(totalMs / 60000)
  const secs = Math.floor((totalMs % 60000) / 1000)
  const ms = totalMs % 1000
  return `${mins}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`
}

export function createRaceOverlays(root, { onPauseToggle, onResume, onRestart, onOpenControls, onMainMenu, onSkipIntro, onSkipRedFlag }) {
  root.innerHTML = `
    <div id="hit-flash" aria-hidden="true"></div>
    <div id="flag-banner" hidden role="status" aria-live="polite"><span id="flag-chip"></span><span id="flag-text"></span></div>
    <div id="track-limits-toast" hidden role="status" aria-live="polite"></div>
    <div id="impact-toast" hidden role="status" aria-live="polite"></div>
    <div id="stewards-toast" hidden role="status" aria-live="polite"></div>
    <div id="red-flag-overlay" hidden role="alertdialog" aria-modal="true" aria-label="Red Flag session suspended">
      <div class="red-flag-card">
        <span class="red-flag-chip">RED FLAG</span>
        <h2>SESSION SUSPENDED</h2>
        <p>Preparing standing restart on the grid...</p>
        <span class="red-flag-skip">TAP / SPACE / ENTER TO CONTINUE</span>
      </div>
    </div>
    <button id="pause-btn" type="button" aria-label="Pause race">Pause</button>
    <div id="intro-overlay" hidden role="region" aria-label="Pre-race broadcast intro">
      <div class="intro-lower-third">
        <div class="intro-kicker-row">
          <span id="intro-mode" class="race-kicker">GRAND PRIX</span>
          <span class="intro-live-pill">LIVE</span>
        </div>
        <div id="intro-circuit" class="intro-circuit">CIRCUIT 01</div>
        <div id="intro-meta" class="intro-meta">3 LAPS · 3 AI · MEDIUM</div>
        <div id="intro-grid-badge" class="intro-grid-badge">
          <span id="intro-pos">P1</span>
          <span class="intro-sep">·</span>
          <span id="intro-num" class="intro-num-pill">#1</span>
          <span id="intro-code">APX</span>
        </div>
      </div>
      <div class="intro-skip-hint">SKIP · TAP / SPACE / ENTER</div>
    </div>
    <div id="countdown-overlay" hidden aria-live="assertive">
      <div id="countdown-gantry" class="countdown-gantry" aria-hidden="true">
        <div class="gantry-pod"><i class="gantry-lamp"></i><i class="gantry-lamp"></i></div>
        <div class="gantry-pod"><i class="gantry-lamp"></i><i class="gantry-lamp"></i></div>
        <div class="gantry-pod"><i class="gantry-lamp"></i><i class="gantry-lamp"></i></div>
        <div class="gantry-pod"><i class="gantry-lamp"></i><i class="gantry-lamp"></i></div>
        <div class="gantry-pod"><i class="gantry-lamp"></i><i class="gantry-lamp"></i></div>
      </div>
      <div id="countdown-card" class="countdown-card">
        <span id="countdown-kicker" class="countdown-kicker">LIGHTS OUT</span>
        <span id="countdown-text"></span>
      </div>
      <div id="countdown-hold" class="countdown-hold">HOLD STEADY</div>
      <div class="countdown-corner countdown-corner-bl">CIRCUIT 01 // GRID LAUNCH</div>
      <div class="countdown-corner countdown-corner-br" aria-hidden="true"><span>3</span><span>2</span><span>1</span><span>GO!</span></div>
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
            <table class="results-table results-classification">
              <thead><tr><th>Pos</th><th>Driver</th><th class="col-team">Team</th><th>Time</th><th>Pen</th><th>Pts</th></tr></thead>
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
  const flagBannerEl = root.querySelector('#flag-banner')
  const flagChipEl = root.querySelector('#flag-chip')
  const flagTextEl = root.querySelector('#flag-text')
  const trackLimitsToastEl = root.querySelector('#track-limits-toast')
  const impactToastEl = root.querySelector('#impact-toast')
  const stewardsToastEl = root.querySelector('#stewards-toast')
  const redFlagEl = root.querySelector('#red-flag-overlay')
  const pauseBtn = root.querySelector('#pause-btn')
  const pauseKicker = root.querySelector('#pause-kicker')
  const resultsTitle = root.querySelector('#results-title')
  const introEl = root.querySelector('#intro-overlay')
  const introModeEl = root.querySelector('#intro-mode')
  const introCircuitEl = root.querySelector('#intro-circuit')
  const introMetaEl = root.querySelector('#intro-meta')
  const introPosEl = root.querySelector('#intro-pos')
  const introNumEl = root.querySelector('#intro-num')
  const introCodeEl = root.querySelector('#intro-code')
  const countdownEl = root.querySelector('#countdown-overlay')
  const gantryEl = root.querySelector('#countdown-gantry')
  const gantryPods = [...root.querySelectorAll('#countdown-gantry .gantry-pod')]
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

  introEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation()
    onSkipIntro?.()
  }, { signal })

  redFlagEl?.addEventListener('pointerdown', (e) => {
    e.stopPropagation()
    onSkipRedFlag?.()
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
  let lastLitCount = -1
  let lastGoActive = false
  let lastFlagKey = ''
  let lastLimitsKey = ''
  let lastImpactKey = ''
  let lastStewardsKey = ''
  let lastRedFlagVisible = false
  let renderedResultsCount = -1
  let menuOpen = false
  let flashTimer = null
  let introHideTimer = null
  let introRaf = null
  const lightStateScratch = { litCount: 0, goActive: false, phase: 'idle' }

  function clearIntroTimers() {
    if (introHideTimer) { clearTimeout(introHideTimer); introHideTimer = null }
    if (introRaf !== null) { cancelAnimationFrame(introRaf); introRaf = null }
  }

  function showIntro(info = {}) {
    if (menuOpen) return
    clearIntroTimers()
    introModeEl.textContent = info.modeLabel || 'GRAND PRIX'
    introCircuitEl.textContent = info.circuitName || 'CIRCUIT 01'
    introMetaEl.textContent = info.meta || ''
    introPosEl.textContent = info.position || 'P1'
    introNumEl.textContent = `#${info.number ?? 1}`
    const pillColor = info.color || '#E1062C'
    introNumEl.style.backgroundColor = pillColor
    introNumEl.style.color = getContrastTextColor(pillColor)
    introCodeEl.textContent = info.code || 'APX'
    introEl.classList.remove('is-exiting', 'is-visible')
    introEl.hidden = false
    countdownEl.hidden = true
    lastCountdown = ''
    introRaf = requestAnimationFrame(() => {
      introRaf = null
      if (!introEl.hidden) introEl.classList.add('is-visible')
    })
  }

  function hideIntro(immediate = false) {
    clearIntroTimers()
    if (immediate) {
      introEl.classList.remove('is-visible', 'is-exiting')
      introEl.hidden = true
      return
    }
    if (introEl.hidden) return
    introEl.classList.remove('is-visible')
    introEl.classList.add('is-exiting')
    introHideTimer = setTimeout(() => {
      introHideTimer = null
      introEl.classList.remove('is-exiting')
      introEl.hidden = true
    }, 280)
  }

  function syncGantry(raceState) {
    const st = computeStartLightsState(raceState, 3, lightStateScratch)
    if (st.litCount === lastLitCount && st.goActive === lastGoActive) return
    lastLitCount = st.litCount
    lastGoActive = st.goActive
    gantryEl.classList.toggle('is-go', st.goActive)
    for (let i = 0; i < gantryPods.length; i++) {
      gantryPods[i].classList.toggle('is-lit', i < st.litCount)
    }
  }

  return {
    showIntro,
    hideIntro,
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
        hideIntro(true)
        pauseEl.hidden = true
        resultsEl.hidden = true
        pauseBtn.hidden = true
        countdownEl.hidden = true
        if (flagBannerEl) flagBannerEl.hidden = true
        if (trackLimitsToastEl) trackLimitsToastEl.hidden = true
        if (impactToastEl) impactToastEl.hidden = true
        if (stewardsToastEl) stewardsToastEl.hidden = true
        if (redFlagEl) redFlagEl.hidden = true
        if (hitFlashEl) hitFlashEl.style.opacity = '0'
        lastPhase = ''
        lastCountdown = ''
        lastLitCount = -1
        lastGoActive = false
        lastFlagKey = ''
        lastLimitsKey = ''
        lastImpactKey = ''
        lastStewardsKey = ''
        lastRedFlagVisible = false
      }
    },
    update(raceState, introActive = false, flagState = null, rcOverlay = null) {
      if (menuOpen) return
      const phase = raceState.phase
      const cd = introActive ? '' : (raceState.countdownDisplay || '')
      const modeLabel = raceState.modeLabel || 'TIME TRIAL'

      const hasRcBanner = Boolean(rcOverlay && rcOverlay.bannerLabel && rcOverlay.bannerTone && rcOverlay.bannerTone !== 'none' && !introActive && phase !== 'paused')
      const showFlag = hasRcBanner || Boolean(flagState && flagState.flag && flagState.flag !== 'NONE' && !introActive && phase !== 'paused')
      const bannerChip = hasRcBanner ? rcOverlay.bannerChip : (flagState?.chip || '')
      const bannerText = hasRcBanner ? rcOverlay.bannerLabel : (flagState?.label || flagState?.flag || '')
      const bannerTone = hasRcBanner ? rcOverlay.bannerTone : (flagState?.tone || 'none')
      const flagKey = showFlag ? `${bannerChip}|${bannerText}|${bannerTone}` : ''
      if (flagKey !== lastFlagKey) {
        lastFlagKey = flagKey
        if (flagBannerEl) {
          flagBannerEl.hidden = !showFlag
          if (showFlag) {
            flagBannerEl.className = `flag-${bannerTone}`
            flagChipEl.textContent = bannerChip
            flagTextEl.textContent = bannerText
          }
        }
      }

      const showRedFlag = Boolean(rcOverlay?.redFlagActive && !introActive && phase === 'running')
      if (showRedFlag !== lastRedFlagVisible) {
        lastRedFlagVisible = showRedFlag
        if (redFlagEl) redFlagEl.hidden = !showRedFlag
      }

      const impactText = (!introActive && phase === 'running' && rcOverlay?.impactToastText) ? rcOverlay.impactToastText : ''
      const impactKey = impactText ? `${rcOverlay.impactMedicalCheck ? 'med' : 'std'}|${impactText}` : ''
      if (impactKey !== lastImpactKey) {
        lastImpactKey = impactKey
        if (impactToastEl) {
          impactToastEl.hidden = !impactText
          if (impactText) {
            impactToastEl.textContent = impactText
            impactToastEl.className = rcOverlay.impactMedicalCheck ? 'is-medical' : ''
          }
        }
      }

      const stewardsText = (!introActive && phase === 'running' && rcOverlay?.stewardsToastText) ? rcOverlay.stewardsToastText : ''
      const stewardsKey = stewardsText ? `${rcOverlay.stewardsToastTone || 'warning'}|${stewardsText}` : ''
      if (stewardsKey !== lastStewardsKey) {
        lastStewardsKey = stewardsKey
        if (stewardsToastEl) {
          stewardsToastEl.hidden = !stewardsText
          if (stewardsText) {
            stewardsToastEl.textContent = stewardsText
            stewardsToastEl.className = `is-${rcOverlay.stewardsToastTone || 'warning'}`
          }
        }
      }

      const limitsToast = (!introActive && phase === 'running' && raceState.trackLimitsToast) ? raceState.trackLimitsToast : ''
      const limitsTone = limitsToast ? (raceState.trackLimitsTone || 'warning') : ''
      const limitsKey = limitsToast ? `${limitsTone}|${limitsToast}` : ''
      if (limitsKey !== lastLimitsKey) {
        lastLimitsKey = limitsKey
        if (trackLimitsToastEl) {
          trackLimitsToastEl.hidden = !limitsToast
          if (limitsToast) {
            trackLimitsToastEl.textContent = limitsToast
            trackLimitsToastEl.className = `is-${limitsTone}`
          }
        }
      }

      if (lastModeLabel !== modeLabel) {
        lastModeLabel = modeLabel
        pauseKicker.textContent = modeLabel
        resultsTitle.textContent = `${modeLabel} RESULTS`
      }

      syncGantry(introActive ? null : raceState)

      if (lastCountdown !== cd) {
        lastCountdown = cd
        const isGo = cd === 'GO'
        countdownText.textContent = isGo ? 'GO!' : cd
        countdownKicker.textContent = 'LIGHTS OUT'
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
          const penSec = Number(raceState.penaltySeconds) || 0
          resBest.textContent = formatRaceTime(raceState.bestLapTime)
          resTotal.textContent = penSec > 0
            ? `${formatRaceTime(raceState.totalTime + penSec)} (+${penSec}s)`
            : formatRaceTime(raceState.totalTime)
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
              tdTeam.className = 'col-team'
              tdTeam.textContent = row.team
              const tdTime = document.createElement('td')
              if (row.dnf) {
                tdTime.textContent = 'DNF'
                tdTime.className = 'res-dnf'
              } else {
                tdTime.textContent = row.finished && Number.isFinite(row.finishTime)
                  ? formatRaceTime(row.finishTime)
                  : `L${row.lap}`
              }
              const tdPen = document.createElement('td')
              const rowPen = Number(row.penaltySeconds) || 0
              tdPen.textContent = rowPen > 0 ? `+${rowPen}s` : '--'
              if (rowPen > 0) tdPen.className = 'res-pen'
              const tdPts = document.createElement('td')
              const rowPts = Number(row.pointsEarned) || 0
              tdPts.textContent = rowPts > 0 ? `+${rowPts}` : '0'
              tdPts.className = rowPts > 0 ? 'res-pts' : 'res-pts-zero'
              tr.append(tdPos, tdName, tdTeam, tdTime, tdPen, tdPts)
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
      clearIntroTimers()
      abort.abort()
      root.innerHTML = ''
    },
  }
}
