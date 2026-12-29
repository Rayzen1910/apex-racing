import {
  GAME_MODES,
  MODE_IDS,
  LAP_OPTIONS,
  AI_COUNT_OPTIONS,
  DIFFICULTY_OPTIONS,
  DEFAULT_MODE_ID,
  DEFAULT_LAP_COUNT,
  DEFAULT_AI_COUNT,
  DEFAULT_DIFFICULTY_ID,
  getGameMode,
  isModePlayable,
  getDifficultyDefinition,
  validateLapCount,
  validateAiCount,
  validateDifficultyId,
  createEmptyRecords,
} from '../race/gameModes.js'
import { DEFAULT_GRID_ROSTER } from '../ai/gridConfig.js'
import {
  TYRE_OPTIONS,
  DEFAULT_TYRE_ID,
  getTyreSpec,
  validateTyreId,
} from '../race/tyreModel.js'
import {
  createEmptyChampionship,
  getSortedDriverStandings,
} from '../race/championship.js'
import { formatRaceTime } from './RaceOverlays.js'

function toCssHex(color, fallback = '#E1062C') {
  if (typeof color === 'string') return color
  if (typeof color === 'number' && Number.isFinite(color)) {
    return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`
  }
  return fallback
}

export function createMainMenu(root, {
  initialMode = DEFAULT_MODE_ID,
  initialLaps = DEFAULT_LAP_COUNT,
  initialAiCount = DEFAULT_AI_COUNT,
  initialDifficulty = DEFAULT_DIFFICULTY_ID,
  initialTyre = DEFAULT_TYRE_ID,
  initialRecords = createEmptyRecords(),
  initialChampionship = createEmptyChampionship(),
  onPlay,
  onDifficultyChange,
  onTyreChange,
  onResetChampionship,
  onOpenControls,
} = {}) {
  const playableModes = GAME_MODES.filter((m) => m.enabled)
  const careerMode = GAME_MODES.find((m) => m.id === MODE_IDS.CAREER)

  const modeCardsHtml = playableModes.map((m) => {
    const badgeText = m.aiCount > 0 ? `PLAYER + ${m.aiCount} AI` : 'SOLO'
    return `<button class="mode-card" type="button" data-mode="${m.id}" aria-pressed="false">
      <div class="mode-card-top">
        <span class="mode-title">${m.label}</span>
        <span class="mode-badge">${badgeText}</span>
      </div>
      <span class="mode-desc">${m.description}</span>
    </button>`
  }).join('')

  const lapButtonsHtml = LAP_OPTIONS.map((laps) => (
    `<button class="lap-pill" type="button" data-laps="${laps}" aria-pressed="false">${laps} ${laps === 1 ? 'LAP' : 'LAPS'}</button>`
  )).join('')

  const aiButtonsHtml = AI_COUNT_OPTIONS.map((count) => (
    `<button class="ai-pill" type="button" data-ai-count="${count}" aria-pressed="false">${count} AI</button>`
  )).join('')

  const difficultyButtonsHtml = DIFFICULTY_OPTIONS.map((d) => (
    `<button class="diff-pill" type="button" data-difficulty="${d.id}" aria-pressed="false" aria-label="${d.label}" title="${d.label}">${d.shortLabel}</button>`
  )).join('')

  const tyreButtonsHtml = TYRE_OPTIONS.map((t) => (
    `<button class="tyre-pill is-${t.id}" type="button" data-tyre="${t.id}" aria-pressed="false" aria-label="${t.label} tyre" title="${t.label} — ${t.summary}"><i class="tyre-dot"></i><span>${t.shortLabel}</span> ${t.label.slice(0, 3)}</button>`
  )).join('')

  const gridRowsHtml = DEFAULT_GRID_ROSTER.map((slot, i) => (
    `<div class="lobby-grid-row${slot.isPlayer ? ' is-player' : ''}" title="${slot.name} (${slot.code || ''}) #${slot.number ?? i + 1} — ${slot.team}">
      <span class="lobby-grid-pos">P${i + 1}</span>
      <span class="lobby-grid-dot" style="background:${toCssHex(slot.livery?.primary)}"></span>
      <span class="lobby-grid-name">${slot.name}</span>
      <span class="lobby-grid-num">#${slot.number ?? i + 1}</span>
      <span class="lobby-grid-team">${slot.team}</span>
    </div>`
  )).join('')

  root.innerHTML = `<div id="main-menu" class="menu-overlay" role="dialog" aria-modal="true" aria-labelledby="menu-title">
    <header class="menu-topbar">
      <div class="menu-topbar-brand">
        <svg class="menu-emblem" width="28" height="21" viewBox="0 0 36 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M2 24L14.5 4H21.5L9 24H2Z" fill="#E1062C"/>
          <path d="M13 24L25.5 4H34L21.5 24H13Z" fill="#F3F5F8"/>
        </svg>
        <h1 id="menu-title">APEX RACING</h1>
        <span class="lobby-circuit">Circuit 01</span>
      </div>
      <div class="lobby-topbar-right">
        <div class="lobby-top-chip">
          <span class="menu-label">BEST LAP</span>
          <b id="menu-best-lap">--:--.---</b>
        </div>
        <span id="menu-input-badge" class="lobby-input-badge">KEYBOARD</span>
      </div>
    </header>

    <main class="menu-main">
      <div class="lobby-showcase-tag" aria-hidden="true">
        <span class="race-kicker">CHASSIS // APEX-01</span>
      </div>

      <aside class="lobby-right-panel" aria-label="Session setup and intel">
        <div id="lobby-panel-mode" class="lobby-drawer">
          <div id="menu-preview" class="lobby-preview">
            <div id="preview-tt" class="lobby-preview-block">
              <div class="lobby-panel-head">
                <span class="race-kicker">TIME TRIAL TARGET</span>
                <span class="lobby-status-tag">SOLO</span>
              </div>
              <div class="lobby-tt-stats">
                <div class="lobby-stat-cell">
                  <span class="menu-label">RECORD LAP</span>
                  <b id="preview-tt-best">--:--.---</b>
                </div>
                <div class="lobby-stat-cell">
                  <span class="menu-label" id="preview-tt-total-label">3L TARGET</span>
                  <b id="preview-tt-total">--:--.---</b>
                </div>
              </div>
            </div>
            <div id="preview-gp" class="lobby-preview-block" hidden>
              <div class="lobby-panel-head">
                <span class="race-kicker">AI STARTING GRID</span>
                <span id="preview-gp-tag" class="lobby-status-tag">4 CARS</span>
              </div>
              <div class="lobby-grid-list">
                ${gridRowsHtml}
              </div>
            </div>
          </div>

          <div class="mode-grid" role="group" aria-label="Game modes">
            ${modeCardsHtml}
          </div>

          <div class="lobby-laps-row">
            <span class="menu-label">RACE LAPS</span>
            <div class="lap-pills" role="group" aria-label="Lap count">
              ${lapButtonsHtml}
            </div>
          </div>

          <div id="lobby-tyre-row" class="lobby-laps-row">
            <div class="lobby-diff-head">
              <span class="menu-label">TYRE COMPOUND</span>
              <span id="lobby-tyre-label" class="lobby-diff-name">MEDIUM · BALANCED GRIP &amp; WEAR</span>
            </div>
            <div class="tyre-pills" role="group" aria-label="Tyre compound">
              ${tyreButtonsHtml}
            </div>
          </div>

          <div id="lobby-ai-row" class="lobby-laps-row" hidden>
            <span class="menu-label">AI RIVALS</span>
            <div class="ai-pills" role="group" aria-label="AI opponent count">
              ${aiButtonsHtml}
            </div>
          </div>

          <div id="lobby-difficulty-row" class="lobby-laps-row" hidden>
            <div class="lobby-diff-head">
              <span class="menu-label">DIFFICULTY</span>
              <span id="lobby-difficulty-label" class="lobby-diff-name">MEDIUM</span>
            </div>
            <div class="diff-pills" role="group" aria-label="AI difficulty">
              ${difficultyButtonsHtml}
            </div>
          </div>
        </div>

        <div id="lobby-panel-records" class="lobby-drawer" hidden>
          <div class="lobby-panel-head">
            <span class="race-kicker">SAVED RECORDS</span>
            <button id="menu-records-close" class="lobby-mini-close" type="button" aria-label="Close records">&times;</button>
          </div>
          <div id="lobby-records-body" class="lobby-records-body"></div>
        </div>
      </aside>
    </main>

    <footer class="lobby-bottombar">
      <nav class="lobby-nav" aria-label="Lobby navigation">
        <button id="menu-controls" class="lobby-nav-btn" type="button">
          <span class="lobby-nav-k">SETUP</span>
          <span class="lobby-nav-t">PREPARATION</span>
        </button>
        <button id="menu-nav-records" class="lobby-nav-btn" type="button" aria-pressed="false">
          <span class="lobby-nav-k">TELEMETRY</span>
          <span class="lobby-nav-t">RECORDS</span>
        </button>
        <button class="lobby-nav-btn is-disabled" type="button" data-mode="${MODE_IDS.CAREER}" disabled aria-disabled="true">
          <span class="mode-badge roadmap">${careerMode?.status || 'ROADMAP'}</span>
          <span class="lobby-nav-t">${careerMode?.label || 'CAREER'}</span>
        </button>
        <button id="menu-nav-mode" class="lobby-nav-btn is-active" type="button" aria-expanded="true">
          <span id="menu-nav-mode-code" class="lobby-nav-k">TT · 3L</span>
          <span class="lobby-nav-t">MODE</span>
        </button>
      </nav>

      <div class="lobby-play-wrap">
        <div id="menu-play-meta" class="lobby-play-meta">TIME TRIAL · 3 LAPS</div>
        <button id="menu-play" class="btn-primary" type="button">PLAY RACE</button>
      </div>
    </footer>
  </div>`

  const abort = new AbortController()
  const { signal } = abort
  const overlay = root.querySelector('#main-menu')
  const modeBtns = [...root.querySelectorAll('.mode-card')]
  const lapBtns = [...root.querySelectorAll('.lap-pill')]
  const aiBtns = [...root.querySelectorAll('.ai-pill')]
  const diffBtns = [...root.querySelectorAll('.diff-pill')]
  const tyreBtns = [...root.querySelectorAll('.tyre-pill')]
  const tyreLabelEl = root.querySelector('#lobby-tyre-label')
  const aiRowEl = root.querySelector('#lobby-ai-row')
  const diffRowEl = root.querySelector('#lobby-difficulty-row')
  const diffLabelEl = root.querySelector('#lobby-difficulty-label')
  const gpBadgeEl = root.querySelector('.mode-card[data-mode="grand_prix"] .mode-badge')
  const previewGpTagEl = root.querySelector('#preview-gp-tag')
  const gridRowEls = [...root.querySelectorAll('.lobby-grid-row')]
  const bestLapEl = root.querySelector('#menu-best-lap')
  const inputBadgeEl = root.querySelector('#menu-input-badge')
  const playBtn = root.querySelector('#menu-play')
  const playMetaEl = root.querySelector('#menu-play-meta')
  const controlsBtn = root.querySelector('#menu-controls')
  const recordsBtn = root.querySelector('#menu-nav-records')
  const recordsCloseBtn = root.querySelector('#menu-records-close')
  const modeDrawerBtn = root.querySelector('#menu-nav-mode')
  const modeNavCodeEl = root.querySelector('#menu-nav-mode-code')
  const modePanel = root.querySelector('#lobby-panel-mode')
  const recordsPanel = root.querySelector('#lobby-panel-records')
  const recordsBody = root.querySelector('#lobby-records-body')
  const rightPanel = root.querySelector('.lobby-right-panel')
  const previewTtEl = root.querySelector('#preview-tt')
  const previewGpEl = root.querySelector('#preview-gp')
  const previewTtBestEl = root.querySelector('#preview-tt-best')
  const previewTtTotalEl = root.querySelector('#preview-tt-total')
  const previewTtTotalLabelEl = root.querySelector('#preview-tt-total-label')

  let selectedMode = getGameMode(initialMode).id
  let selectedLaps = validateLapCount(initialLaps)
  let selectedAiCount = validateAiCount(initialAiCount)
  let selectedDifficulty = validateDifficultyId(initialDifficulty)
  let selectedTyre = validateTyreId(initialTyre)
  let records = initialRecords || createEmptyRecords()
  let championship = initialChampionship || createEmptyChampionship()
  let activeDrawer = 'mode' // 'mode' | 'records' | 'none'
  let lastInputLabel = ''

  function renderRecords() {
    const tt = records[MODE_IDS.TIME_TRIAL] || {}
    const gp = records[MODE_IDS.GRAND_PRIX] || {}
    const lapSummary = (entry) => LAP_OPTIONS.map((l) => (
      `<span>${l}L: <b>${formatRaceTime(entry.bestTotalByLaps?.[String(l)] ?? null)}</b></span>`
    )).join('')
    const champRows = getSortedDriverStandings(championship)
    const champHtml = champRows.length > 0
      ? `<div class="lobby-champ-list">${champRows.map((d, idx) => (
        `<div class="lobby-champ-row${d.isPlayer ? ' is-player' : ''}">
          <span class="lobby-champ-pos">P${idx + 1}</span>
          <span class="lobby-champ-code">${d.code}</span>
          <span class="lobby-champ-name">${d.name}</span>
          <b class="lobby-champ-pts">${d.points}</b>
        </div>`
      )).join('')}</div>`
      : `<div class="lobby-champ-empty">Finish a Grand Prix to score championship points.</div>`

    recordsBody.innerHTML = `
      <div class="lobby-rec-card">
        <div class="lobby-rec-head"><span>TIME TRIAL</span><b>${formatRaceTime(tt.bestLap ?? null)}</b></div>
        <div class="lobby-rec-sub">${lapSummary(tt)}</div>
      </div>
      <div class="lobby-rec-card">
        <div class="lobby-rec-head"><span>GRAND PRIX</span><b>${formatRaceTime(gp.bestLap ?? null)}</b></div>
        <div class="lobby-rec-sub">
          <span>BEST POS: <b>${gp.bestPosition ? `P${gp.bestPosition}` : '--'}</b></span>
          ${lapSummary(gp)}
        </div>
      </div>
      <div class="lobby-rec-card">
        <div class="lobby-rec-head">
          <span>DRIVER STANDINGS · R${championship.rounds || 0}</span>
          <button id="menu-champ-reset" class="lobby-champ-reset" type="button">RESET</button>
        </div>
        ${champHtml}
      </div>`
    const resetBtn = recordsBody.querySelector('#menu-champ-reset')
    if (resetBtn) {
      resetBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        championship = onResetChampionship?.() || createEmptyChampionship()
        renderRecords()
      }, { signal })
    }
  }

  function syncUI() {
    const modeDef = getGameMode(selectedMode)
    const lapsText = `${selectedLaps} ${selectedLaps === 1 ? 'LAP' : 'LAPS'}`

    for (const btn of modeBtns) {
      const active = btn.dataset.mode === selectedMode
      btn.classList.toggle('is-selected', active)
      btn.setAttribute('aria-pressed', String(active))
    }
    for (const btn of lapBtns) {
      const active = Number(btn.dataset.laps) === selectedLaps
      btn.classList.toggle('is-selected', active)
      btn.setAttribute('aria-pressed', String(active))
    }
    for (const btn of aiBtns) {
      const active = Number(btn.dataset.aiCount) === selectedAiCount
      btn.classList.toggle('is-selected', active)
      btn.setAttribute('aria-pressed', String(active))
    }
    for (const btn of diffBtns) {
      const active = btn.dataset.difficulty === selectedDifficulty
      btn.classList.toggle('is-selected', active)
      btn.setAttribute('aria-pressed', String(active))
    }
    for (const btn of tyreBtns) {
      const active = btn.dataset.tyre === selectedTyre
      btn.classList.toggle('is-selected', active)
      btn.setAttribute('aria-pressed', String(active))
    }
    const tyreSpec = getTyreSpec(selectedTyre)
    if (tyreLabelEl) tyreLabelEl.textContent = `${tyreSpec.label} · ${tyreSpec.summary}`

    const diffDef = getDifficultyDefinition(selectedDifficulty) || getDifficultyDefinition(DEFAULT_DIFFICULTY_ID)
    const modeRec = records[selectedMode] || {}
    const bestLapText = formatRaceTime(modeRec.bestLap ?? null)
    bestLapEl.textContent = bestLapText
    previewTtBestEl.textContent = bestLapText
    previewTtTotalLabelEl.textContent = `${selectedLaps}L TARGET`
    previewTtTotalEl.textContent = formatRaceTime(modeRec.bestTotalByLaps?.[String(selectedLaps)] ?? null)

    const isGp = selectedMode === MODE_IDS.GRAND_PRIX
    previewTtEl.hidden = isGp
    previewGpEl.hidden = !isGp
    aiRowEl.hidden = !isGp
    diffRowEl.hidden = !isGp
    if (diffLabelEl) diffLabelEl.textContent = diffDef.label
    previewGpTagEl.textContent = `${1 + selectedAiCount} CARS`
    if (gpBadgeEl) gpBadgeEl.textContent = `PLAYER + ${selectedAiCount} AI`
    for (let i = 0; i < gridRowEls.length; i++) {
      const active = i <= selectedAiCount
      gridRowEls[i].hidden = !active
      gridRowEls[i].classList.toggle('is-active', active)
    }

    playMetaEl.textContent = isGp
      ? `${modeDef.label} · ${lapsText} · ${selectedAiCount} AI · ${diffDef.label} · ${tyreSpec.label}`
      : `${modeDef.label} · ${lapsText} · ${tyreSpec.label}`
    modeNavCodeEl.textContent = isGp
      ? `${modeDef.shortLabel} ${selectedLaps}L ${selectedAiCount}AI · ${diffDef.shortLabel}`
      : `${modeDef.shortLabel} · ${selectedLaps}L`

    modePanel.hidden = activeDrawer !== 'mode'
    recordsPanel.hidden = activeDrawer !== 'records'
    rightPanel.hidden = activeDrawer === 'none'

    modeDrawerBtn.classList.toggle('is-active', activeDrawer === 'mode')
    modeDrawerBtn.setAttribute('aria-expanded', String(activeDrawer === 'mode'))
    recordsBtn.classList.toggle('is-active', activeDrawer === 'records')
    recordsBtn.setAttribute('aria-pressed', String(activeDrawer === 'records'))

    if (activeDrawer === 'records') renderRecords()
  }

  for (const btn of modeBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      const id = btn.dataset.mode
      if (!isModePlayable(id)) return
      selectedMode = getGameMode(id).id
      syncUI()
    }, { signal })
  }

  for (const btn of lapBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      selectedLaps = validateLapCount(btn.dataset.laps)
      syncUI()
    }, { signal })
  }

  for (const btn of aiBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      selectedAiCount = validateAiCount(btn.dataset.aiCount)
      syncUI()
    }, { signal })
  }

  for (const btn of diffBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      selectedDifficulty = validateDifficultyId(btn.dataset.difficulty)
      onDifficultyChange?.(selectedDifficulty)
      syncUI()
    }, { signal })
  }

  for (const btn of tyreBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      selectedTyre = validateTyreId(btn.dataset.tyre)
      onTyreChange?.(selectedTyre)
      syncUI()
    }, { signal })
  }

  playBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    onPlay?.(selectedMode, selectedLaps, selectedAiCount, selectedDifficulty, selectedTyre)
  }, { signal })

  controlsBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    onOpenControls?.()
  }, { signal })

  recordsBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    activeDrawer = activeDrawer === 'records' ? 'mode' : 'records'
    syncUI()
  }, { signal })

  recordsCloseBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    activeDrawer = 'mode'
    syncUI()
  }, { signal })

  modeDrawerBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    activeDrawer = activeDrawer === 'mode' ? 'none' : 'mode'
    syncUI()
  }, { signal })

  overlay.addEventListener('pointerdown', (e) => e.stopPropagation(), { signal })
  overlay.addEventListener('keydown', (e) => e.stopPropagation(), { signal })
  overlay.addEventListener('touchmove', (e) => {
    const scrollable = e.target?.closest?.('.lobby-grid-list, .lobby-right-panel')
    if (scrollable && scrollable.scrollHeight > scrollable.clientHeight) return
    e.preventDefault()
  }, { signal, passive: false })

  syncUI()

  return {
    show(nextRecords = null, nextChampionship = null) {
      if (nextRecords) records = nextRecords
      if (nextChampionship) championship = nextChampionship
      activeDrawer = 'mode'
      syncUI()
      overlay.hidden = false
    },
    hide() {
      overlay.hidden = true
    },
    isOpen() {
      return !overlay.hidden
    },
    setSelection(modeId, lapCount, aiCount = selectedAiCount, difficultyId = selectedDifficulty, tyreId = selectedTyre) {
      selectedMode = getGameMode(modeId).id
      selectedLaps = validateLapCount(lapCount)
      selectedAiCount = validateAiCount(aiCount)
      selectedDifficulty = validateDifficultyId(difficultyId)
      selectedTyre = validateTyreId(tyreId)
      syncUI()
    },
    getSelection() {
      return {
        modeId: selectedMode,
        lapCount: selectedLaps,
        aiCount: selectedAiCount,
        difficultyId: selectedDifficulty,
        tyreId: selectedTyre,
      }
    },
    updateRecords(nextRecords) {
      records = nextRecords || createEmptyRecords()
      syncUI()
    },
    updateChampionship(nextChampionship) {
      championship = nextChampionship || createEmptyChampionship()
      if (activeDrawer === 'records') renderRecords()
    },
    updateActiveDevice(source, gamepadConnected = false) {
      let label = String(source || 'keyboard').toUpperCase()
      if (label === 'MOBILE') label = 'TOUCH'
      if (gamepadConnected && source === 'gamepad') label = 'GAMEPAD'
      if (label !== lastInputLabel) {
        lastInputLabel = label
        inputBadgeEl.textContent = label
      }
    },
    destroy() {
      abort.abort()
      root.innerHTML = ''
    },
  }
}
