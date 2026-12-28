import {
  GAME_MODES,
  LAP_OPTIONS,
  DEFAULT_MODE_ID,
  DEFAULT_LAP_COUNT,
  getGameMode,
  isModePlayable,
  validateLapCount,
  createEmptyRecords,
} from '../race/gameModes.js'
import { formatRaceTime } from './RaceOverlays.js'

export function createMainMenu(root, {
  initialMode = DEFAULT_MODE_ID,
  initialLaps = DEFAULT_LAP_COUNT,
  initialRecords = createEmptyRecords(),
  onPlay,
  onOpenControls,
} = {}) {
  const modeCardsHtml = GAME_MODES.map((m) => {
    const disabledAttr = m.enabled ? '' : 'disabled aria-disabled="true"'
    const badgeClass = m.enabled ? 'mode-badge' : 'mode-badge roadmap'
    const badgeText = m.enabled ? (m.aiCount > 0 ? `PLAYER + ${m.aiCount} AI` : 'SOLO') : m.status
    return `<button class="mode-card${m.enabled ? '' : ' is-disabled'}" type="button" data-mode="${m.id}" ${disabledAttr} aria-pressed="false">
      <div class="mode-card-top">
        <span class="mode-title">${m.label}</span>
        <span class="${badgeClass}">${badgeText}</span>
      </div>
      <span class="mode-desc">${m.description}</span>
    </button>`
  }).join('')

  const lapButtonsHtml = LAP_OPTIONS.map((laps) => (
    `<button class="lap-pill" type="button" data-laps="${laps}" aria-pressed="false">${laps} ${laps === 1 ? 'LAP' : 'LAPS'}</button>`
  )).join('')

  root.innerHTML = `<div id="main-menu" class="menu-overlay" role="dialog" aria-modal="true" aria-labelledby="menu-title">
    <div class="menu-card">
      <div class="menu-brand">
        <span class="race-kicker">APEX RACING</span>
        <h1 id="menu-title">SELECT MODE</h1>
      </div>
      <div class="mode-grid" role="group" aria-label="Game modes">
        ${modeCardsHtml}
      </div>
      <div class="menu-meta">
        <div class="menu-meta-group">
          <span class="menu-label">DISTANCE</span>
          <div class="lap-pills" role="group" aria-label="Lap count">
            ${lapButtonsHtml}
          </div>
        </div>
        <div class="menu-record">
          <span class="menu-label">BEST LAP</span>
          <b id="menu-best-lap">--:--.---</b>
        </div>
      </div>
      <div class="menu-actions">
        <button id="menu-controls" type="button">CONTROLS</button>
        <button id="menu-play" class="btn-primary" type="button">PLAY</button>
      </div>
    </div>
  </div>`

  const abort = new AbortController()
  const { signal } = abort
  const overlay = root.querySelector('#main-menu')
  const modeBtns = [...root.querySelectorAll('.mode-card')]
  const lapBtns = [...root.querySelectorAll('.lap-pill')]
  const bestLapEl = root.querySelector('#menu-best-lap')
  const playBtn = root.querySelector('#menu-play')
  const controlsBtn = root.querySelector('#menu-controls')

  let selectedMode = getGameMode(initialMode).id
  let selectedLaps = validateLapCount(initialLaps)
  let records = initialRecords || createEmptyRecords()

  function syncUI() {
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
    const modeRec = records[selectedMode]
    bestLapEl.textContent = formatRaceTime(modeRec?.bestLap ?? null)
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

  playBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    onPlay?.(selectedMode, selectedLaps)
  }, { signal })

  controlsBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    onOpenControls?.()
  }, { signal })

  overlay.addEventListener('pointerdown', (e) => e.stopPropagation(), { signal })
  overlay.addEventListener('keydown', (e) => e.stopPropagation(), { signal })
  overlay.addEventListener('touchmove', (e) => e.preventDefault(), { signal, passive: false })

  syncUI()

  return {
    show(nextRecords = null) {
      if (nextRecords) records = nextRecords
      syncUI()
      overlay.hidden = false
    },
    hide() {
      overlay.hidden = true
    },
    isOpen() {
      return !overlay.hidden
    },
    setSelection(modeId, lapCount) {
      selectedMode = getGameMode(modeId).id
      selectedLaps = validateLapCount(lapCount)
      syncUI()
    },
    getSelection() {
      return { modeId: selectedMode, lapCount: selectedLaps }
    },
    updateRecords(nextRecords) {
      records = nextRecords || createEmptyRecords()
      syncUI()
    },
    destroy() {
      abort.abort()
      root.innerHTML = ''
    },
  }
}
