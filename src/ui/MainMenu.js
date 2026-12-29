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
import {
  CAR_CATALOG,
  LIVERY_STYLES,
  PRIMARY_SWATCHES,
  ACCENT_SWATCHES,
  RIM_SWATCHES,
  TUNING_LIMITS,
  createDefaultGarageLoadout,
  validateGarageLoadout,
  getCarSpec,
  computeCarDisplayStats,
} from '../vehicles/carCatalog.js'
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
  initialGarage = createDefaultGarageLoadout(),
  initialRecords = createEmptyRecords(),
  initialChampionship = createEmptyChampionship(),
  onPlay,
  onDifficultyChange,
  onTyreChange,
  onGarageChange,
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

  const renderSwatches = (group, swatches) => swatches.map((s) => (
    `<button class="garage-swatch" type="button" data-swatch-group="${group}" data-color="${s.hex}" title="${s.name}" aria-label="${group} ${s.name}" style="background:${s.hex}"></button>`
  )).join('')

  const carCardsHtml = CAR_CATALOG.map((c) => (
    `<button class="garage-car-card" type="button" data-car-id="${c.id}" aria-pressed="false">
      <div class="garage-car-top">
        <div class="garage-car-id">
          <span class="garage-car-class">${c.classLabel}</span>
          <b class="garage-car-name">${c.name}</b>
        </div>
        <span class="garage-free-badge">FREE</span>
      </div>
      <div class="garage-car-tag">${c.tagline}</div>
      <div class="garage-stat-grid">
        <div class="garage-stat-row"><span>SPEED</span><div class="garage-bar"><i data-stat="${c.id}-speed" style="width:${c.stats.speed}%"></i></div></div>
        <div class="garage-stat-row"><span>GRIP</span><div class="garage-bar"><i data-stat="${c.id}-grip" style="width:${c.stats.grip}%"></i></div></div>
        <div class="garage-stat-row"><span>ACCEL</span><div class="garage-bar"><i data-stat="${c.id}-accel" style="width:${c.stats.accel}%"></i></div></div>
        <div class="garage-stat-row"><span>BRAKE</span><div class="garage-bar"><i data-stat="${c.id}-brake" style="width:${c.stats.brake}%"></i></div></div>
      </div>
    </button>`
  )).join('')

  const liveryButtonsHtml = LIVERY_STYLES.map((l) => (
    `<button class="garage-pill" type="button" data-livery="${l.id}" aria-pressed="false">${l.label}</button>`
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
      <button id="lobby-showcase-btn" class="lobby-showcase-tag" type="button" title="Open Free Garage">
        <span id="lobby-showcase-label" class="race-kicker">CHASSIS // APEX-01</span>
      </button>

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

        <div id="lobby-panel-garage" class="lobby-drawer" hidden>
          <div class="lobby-panel-head">
            <span class="race-kicker">FREE GARAGE · MODIF</span>
            <button id="menu-garage-close" class="lobby-mini-close" type="button" aria-label="Close garage">&times;</button>
          </div>
          <div class="garage-tabs" role="tablist" aria-label="Garage sections">
            <button class="garage-tab is-active" type="button" role="tab" data-garage-tab="garage" aria-selected="true">GARAGE</button>
            <button class="garage-tab" type="button" role="tab" data-garage-tab="style" aria-selected="false">STYLE</button>
            <button class="garage-tab" type="button" role="tab" data-garage-tab="tuning" aria-selected="false">TUNING</button>
          </div>

          <div id="garage-tab-garage" class="garage-tab-body">
            <div class="garage-car-list">${carCardsHtml}</div>
          </div>

          <div id="garage-tab-style" class="garage-tab-body" hidden>
            <div class="garage-group">
              <span class="menu-label">PRIMARY PAINT</span>
              <div class="garage-swatches">${renderSwatches('primary', PRIMARY_SWATCHES)}</div>
            </div>
            <div class="garage-group">
              <span class="menu-label">ACCENT PAINT</span>
              <div class="garage-swatches">${renderSwatches('accent', ACCENT_SWATCHES)}</div>
            </div>
            <div class="garage-group">
              <span class="menu-label">WHEEL RIMS</span>
              <div class="garage-swatches">${renderSwatches('rim', RIM_SWATCHES)}</div>
            </div>
            <div class="garage-group">
              <span class="menu-label">LIVERY STYLE</span>
              <div class="garage-livery-pills">${liveryButtonsHtml}</div>
            </div>
            <div class="garage-group garage-num-row">
              <span class="menu-label">RACE NUMBER</span>
              <div class="garage-num-ctrl">
                <input id="garage-number-input" type="number" min="${TUNING_LIMITS.numberMin}" max="${TUNING_LIMITS.numberMax}" step="1" value="1" aria-label="Racing number">
              </div>
            </div>
            <div class="garage-group">
              <span class="menu-label">TYRE COMPOUND</span>
              <div class="tyre-pills" role="group" aria-label="Garage tyre compound">
                ${tyreButtonsHtml}
              </div>
            </div>
          </div>

          <div id="garage-tab-tuning" class="garage-tab-body" hidden>
            <div class="garage-slider-row">
              <div class="lobby-diff-head">
                <span class="menu-label">DOWNFORCE / TOP SPEED</span>
                <b id="garage-wing-val" class="garage-val">BALANCED</b>
              </div>
              <input id="garage-wing-slider" type="range" min="${TUNING_LIMITS.wingBiasMin}" max="${TUNING_LIMITS.wingBiasMax}" step="0.05" value="0">
              <div class="garage-range-ends"><span>SPEED</span><span>DOWNFORCE</span></div>
            </div>
            <div class="garage-slider-row">
              <div class="lobby-diff-head">
                <span class="menu-label">BRAKE POWER</span>
                <b id="garage-brake-val" class="garage-val">100%</b>
              </div>
              <input id="garage-brake-slider" type="range" min="${TUNING_LIMITS.brakePowerMin}" max="${TUNING_LIMITS.brakePowerMax}" step="0.01" value="1">
            </div>
            <div class="garage-slider-row">
              <div class="lobby-diff-head">
                <span class="menu-label">SUSPENSION</span>
                <b id="garage-susp-val" class="garage-val">100%</b>
              </div>
              <input id="garage-susp-slider" type="range" min="${TUNING_LIMITS.suspensionMin}" max="${TUNING_LIMITS.suspensionMax}" step="0.01" value="1">
            </div>
            <div class="garage-tuning-stats">
              <div class="garage-stat-row"><span>SPEED</span><div class="garage-bar"><i id="tune-stat-speed"></i></div><b id="tune-val-speed">84</b></div>
              <div class="garage-stat-row"><span>GRIP</span><div class="garage-bar"><i id="tune-stat-grip"></i></div><b id="tune-val-grip">86</b></div>
              <div class="garage-stat-row"><span>ACCEL</span><div class="garage-bar"><i id="tune-stat-accel"></i></div><b id="tune-val-accel">86</b></div>
              <div class="garage-stat-row"><span>BRAKE</span><div class="garage-bar"><i id="tune-stat-brake"></i></div><b id="tune-val-brake">88</b></div>
            </div>
            <button id="garage-reset-stock" class="garage-reset-btn" type="button">RESET TO STOCK</button>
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
        <button id="menu-nav-garage" class="lobby-nav-btn" type="button" aria-pressed="false">
          <span class="lobby-nav-k">FREE MOD</span>
          <span class="lobby-nav-t">GARAGE</span>
        </button>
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
  const playerGridDotEl = gridRowEls[0]?.querySelector('.lobby-grid-dot')
  const playerGridNumEl = gridRowEls[0]?.querySelector('.lobby-grid-num')
  const showcaseBtn = root.querySelector('#lobby-showcase-btn')
  const showcaseLabelEl = root.querySelector('#lobby-showcase-label')
  const bestLapEl = root.querySelector('#menu-best-lap')
  const inputBadgeEl = root.querySelector('#menu-input-badge')
  const playBtn = root.querySelector('#menu-play')
  const playMetaEl = root.querySelector('#menu-play-meta')
  const garageNavBtn = root.querySelector('#menu-nav-garage')
  const garageCloseBtn = root.querySelector('#menu-garage-close')
  const controlsBtn = root.querySelector('#menu-controls')
  const recordsBtn = root.querySelector('#menu-nav-records')
  const recordsCloseBtn = root.querySelector('#menu-records-close')
  const modeDrawerBtn = root.querySelector('#menu-nav-mode')
  const modeNavCodeEl = root.querySelector('#menu-nav-mode-code')
  const modePanel = root.querySelector('#lobby-panel-mode')
  const garagePanel = root.querySelector('#lobby-panel-garage')
  const recordsPanel = root.querySelector('#lobby-panel-records')
  const recordsBody = root.querySelector('#lobby-records-body')
  const rightPanel = root.querySelector('.lobby-right-panel')
  const previewTtEl = root.querySelector('#preview-tt')
  const previewGpEl = root.querySelector('#preview-gp')
  const previewTtBestEl = root.querySelector('#preview-tt-best')
  const previewTtTotalEl = root.querySelector('#preview-tt-total')
  const previewTtTotalLabelEl = root.querySelector('#preview-tt-total-label')

  const garageTabs = [...root.querySelectorAll('.garage-tab')]
  const garageTabBodies = {
    garage: root.querySelector('#garage-tab-garage'),
    style: root.querySelector('#garage-tab-style'),
    tuning: root.querySelector('#garage-tab-tuning'),
  }
  const carCardBtns = [...root.querySelectorAll('.garage-car-card')]
  const swatchBtns = [...root.querySelectorAll('.garage-swatch')]
  const liveryBtns = [...root.querySelectorAll('.garage-pill')]
  const numberInputEl = root.querySelector('#garage-number-input')
  const wingSliderEl = root.querySelector('#garage-wing-slider')
  const brakeSliderEl = root.querySelector('#garage-brake-slider')
  const suspSliderEl = root.querySelector('#garage-susp-slider')
  const wingValEl = root.querySelector('#garage-wing-val')
  const brakeValEl = root.querySelector('#garage-brake-val')
  const suspValEl = root.querySelector('#garage-susp-val')
  const resetStockBtn = root.querySelector('#garage-reset-stock')
  const tuneBarEls = {
    speed: root.querySelector('#tune-stat-speed'),
    grip: root.querySelector('#tune-stat-grip'),
    accel: root.querySelector('#tune-stat-accel'),
    brake: root.querySelector('#tune-stat-brake'),
  }
  const tuneValEls = {
    speed: root.querySelector('#tune-val-speed'),
    grip: root.querySelector('#tune-val-grip'),
    accel: root.querySelector('#tune-val-accel'),
    brake: root.querySelector('#tune-val-brake'),
  }

  let selectedMode = getGameMode(initialMode).id
  let selectedLaps = validateLapCount(initialLaps)
  let selectedAiCount = validateAiCount(initialAiCount)
  let selectedDifficulty = validateDifficultyId(initialDifficulty)
  let selectedTyre = validateTyreId(initialTyre)
  let garage = validateGarageLoadout({ ...initialGarage, tyre: selectedTyre })
  let records = initialRecords || createEmptyRecords()
  let championship = initialChampionship || createEmptyChampionship()
  let activeDrawer = 'mode' // 'mode' | 'garage' | 'records' | 'none'
  let activeGarageTab = 'garage' // 'garage' | 'style' | 'tuning'
  let lastInputLabel = ''

  function emitGarage(nextPatch) {
    garage = validateGarageLoadout({ ...garage, ...nextPatch })
    selectedTyre = garage.tyre
    onGarageChange?.(garage)
    syncUI()
  }

  function syncGarageUI() {
    const spec = getCarSpec(garage.carId)
    if (showcaseLabelEl) showcaseLabelEl.textContent = `CHASSIS // ${spec.name} · #${garage.number}`
    if (playerGridDotEl) playerGridDotEl.style.background = garage.primary
    if (playerGridNumEl) playerGridNumEl.textContent = `#${garage.number}`

    for (const tab of garageTabs) {
      const active = tab.dataset.garageTab === activeGarageTab
      tab.classList.toggle('is-active', active)
      tab.setAttribute('aria-selected', String(active))
    }
    for (const [k, el] of Object.entries(garageTabBodies)) {
      if (el) el.hidden = k !== activeGarageTab
    }
    for (const btn of carCardBtns) {
      const active = btn.dataset.carId === garage.carId
      btn.classList.toggle('is-selected', active)
      btn.setAttribute('aria-pressed', String(active))
    }
    for (const btn of swatchBtns) {
      const group = btn.dataset.swatchGroup
      const color = (btn.dataset.color || '').toLowerCase()
      const active = garage[group] === color
      btn.classList.toggle('is-selected', active)
      btn.setAttribute('aria-pressed', String(active))
    }
    for (const btn of liveryBtns) {
      const active = btn.dataset.livery === garage.livery
      btn.classList.toggle('is-selected', active)
      btn.setAttribute('aria-pressed', String(active))
    }
    if (numberInputEl && document.activeElement !== numberInputEl) {
      numberInputEl.value = String(garage.number)
    }
    if (wingSliderEl) wingSliderEl.value = String(garage.wingBias)
    if (brakeSliderEl) brakeSliderEl.value = String(garage.brakePower)
    if (suspSliderEl) suspSliderEl.value = String(garage.suspension)
    if (wingValEl) {
      wingValEl.textContent = garage.wingBias < -0.1
        ? `LOW ${Math.round(garage.wingBias * 100)}%`
        : (garage.wingBias > 0.1 ? `HIGH +${Math.round(garage.wingBias * 100)}%` : 'BALANCED')
    }
    if (brakeValEl) brakeValEl.textContent = `${Math.round(garage.brakePower * 100)}%`
    if (suspValEl) suspValEl.textContent = `${Math.round(garage.suspension * 100)}%`

    const disp = computeCarDisplayStats(garage)
    for (const k of ['speed', 'grip', 'accel', 'brake']) {
      if (tuneBarEls[k]) tuneBarEls[k].style.width = `${disp[k]}%`
      if (tuneValEls[k]) tuneValEls[k].textContent = String(disp[k])
    }
  }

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

    const carSpec = getCarSpec(garage.carId)
    playMetaEl.textContent = isGp
      ? `${carSpec.name} · ${modeDef.label} · ${lapsText} · ${selectedAiCount} AI · ${diffDef.label}`
      : `${carSpec.name} · ${modeDef.label} · ${lapsText} · ${tyreSpec.label}`
    modeNavCodeEl.textContent = isGp
      ? `${modeDef.shortLabel} ${selectedLaps}L ${selectedAiCount}AI · ${diffDef.shortLabel}`
      : `${modeDef.shortLabel} · ${selectedLaps}L`

    modePanel.hidden = activeDrawer !== 'mode'
    garagePanel.hidden = activeDrawer !== 'garage'
    recordsPanel.hidden = activeDrawer !== 'records'
    rightPanel.hidden = activeDrawer === 'none'

    modeDrawerBtn.classList.toggle('is-active', activeDrawer === 'mode')
    modeDrawerBtn.setAttribute('aria-expanded', String(activeDrawer === 'mode'))
    garageNavBtn.classList.toggle('is-active', activeDrawer === 'garage')
    garageNavBtn.setAttribute('aria-pressed', String(activeDrawer === 'garage'))
    recordsBtn.classList.toggle('is-active', activeDrawer === 'records')
    recordsBtn.setAttribute('aria-pressed', String(activeDrawer === 'records'))

    syncGarageUI()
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
      garage = validateGarageLoadout({ ...garage, tyre: selectedTyre })
      onTyreChange?.(selectedTyre)
      onGarageChange?.(garage)
      syncUI()
    }, { signal })
  }

  for (const tab of garageTabs) {
    tab.addEventListener('click', (e) => {
      e.stopPropagation()
      activeGarageTab = tab.dataset.garageTab || 'garage'
      syncGarageUI()
    }, { signal })
  }

  for (const btn of carCardBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      const nextSpec = getCarSpec(btn.dataset.carId)
      emitGarage({
        carId: nextSpec.id,
        primary: nextSpec.defaults.primary,
        accent: nextSpec.defaults.accent,
        rim: nextSpec.defaults.rim,
        livery: nextSpec.defaults.livery,
        number: nextSpec.defaults.number,
      })
    }, { signal })
  }

  for (const btn of swatchBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      const group = btn.dataset.swatchGroup
      const color = btn.dataset.color
      if (group === 'primary' || group === 'accent' || group === 'rim') {
        emitGarage({ [group]: color })
      }
    }, { signal })
  }

  for (const btn of liveryBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      emitGarage({ livery: btn.dataset.livery })
    }, { signal })
  }

  numberInputEl?.addEventListener('input', (e) => {
    e.stopPropagation()
    const v = Number(numberInputEl.value)
    if (Number.isFinite(v)) emitGarage({ number: v })
  }, { signal })
  numberInputEl?.addEventListener('change', (e) => {
    e.stopPropagation()
    emitGarage({ number: numberInputEl.value })
    numberInputEl.value = String(garage.number)
  }, { signal })

  wingSliderEl?.addEventListener('input', (e) => {
    e.stopPropagation()
    emitGarage({ wingBias: Number(wingSliderEl.value) })
  }, { signal })
  brakeSliderEl?.addEventListener('input', (e) => {
    e.stopPropagation()
    emitGarage({ brakePower: Number(brakeSliderEl.value) })
  }, { signal })
  suspSliderEl?.addEventListener('input', (e) => {
    e.stopPropagation()
    emitGarage({ suspension: Number(suspSliderEl.value) })
  }, { signal })

  resetStockBtn?.addEventListener('click', (e) => {
    e.stopPropagation()
    const stock = createDefaultGarageLoadout(garage.carId)
    emitGarage(stock)
  }, { signal })

  playBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    onPlay?.(selectedMode, selectedLaps, selectedAiCount, selectedDifficulty, selectedTyre)
  }, { signal })

  garageNavBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    activeDrawer = activeDrawer === 'garage' ? 'mode' : 'garage'
    syncUI()
  }, { signal })

  showcaseBtn?.addEventListener('click', (e) => {
    e.stopPropagation()
    activeDrawer = 'garage'
    syncUI()
  }, { signal })

  garageCloseBtn?.addEventListener('click', (e) => {
    e.stopPropagation()
    activeDrawer = 'mode'
    syncUI()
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
    const scrollable = e.target?.closest?.('.lobby-grid-list, .lobby-right-panel, .garage-car-list')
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
    setGarage(nextGarage) {
      garage = validateGarageLoadout(nextGarage)
      selectedTyre = garage.tyre
      syncUI()
    },
    getGarage() {
      return { ...garage }
    },
    setSelection(modeId, lapCount, aiCount = selectedAiCount, difficultyId = selectedDifficulty, tyreId = selectedTyre) {
      selectedMode = getGameMode(modeId).id
      selectedLaps = validateLapCount(lapCount)
      selectedAiCount = validateAiCount(aiCount)
      selectedDifficulty = validateDifficultyId(difficultyId)
      selectedTyre = validateTyreId(tyreId)
      garage = validateGarageLoadout({ ...garage, tyre: selectedTyre })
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
