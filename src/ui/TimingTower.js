// TV-style live Broadcast Timing Tower with GPU-composited rank sliding.
// Zero DOM reordering and zero per-frame allocations inside update().

export const TIMING_ROW_HEIGHT_DESKTOP = 24
export const TIMING_ROW_HEIGHT_COMPACT = 17
export const TIMING_MAX_ROWS = 12
const FLASH_DURATION_MS = 650

function parseRgb(color) {
  if (typeof color === 'number' && Number.isFinite(color)) {
    const v = color & 0xffffff
    return [(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff]
  }
  if (typeof color !== 'string') return [225, 6, 44]
  const hex = color.trim().replace(/^#/, '')
  if (hex.length === 3) {
    return [
      parseInt(hex[0] + hex[0], 16) || 0,
      parseInt(hex[1] + hex[1], 16) || 0,
      parseInt(hex[2] + hex[2], 16) || 0,
    ]
  }
  if (hex.length >= 6) {
    const n = parseInt(hex.slice(0, 6), 16)
    if (Number.isFinite(n)) return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]
  }
  return [225, 6, 44]
}

function linearizeChannel(c) {
  const s = c / 255
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}

/**
 * Pick crisp high-contrast dark or light ink for a driver racing-number pill.
 */
export function getContrastTextColor(color) {
  const [r, g, b] = parseRgb(color)
  const lum = 0.2126 * linearizeChannel(r) + 0.7152 * linearizeChannel(g) + 0.0722 * linearizeChannel(b)
  return lum > 0.24 ? '#0E1116' : '#F3F5F8'
}

/**
 * Classify a driver's position change as 'gain', 'drop', or '' (no flash).
 */
export function computeRankDelta(prevRank, nextRank) {
  if (!Number.isInteger(prevRank) || prevRank < 0 || !Number.isInteger(nextRank) || nextRank < 0) return ''
  if (nextRank < prevRank) return 'gain'
  if (nextRank > prevRank) return 'drop'
  return ''
}

function resolveRowHeight() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return TIMING_ROW_HEIGHT_DESKTOP
  const compact = document.body.classList.contains('touch') || window.innerHeight <= 540 || window.innerWidth <= 720
  return compact ? TIMING_ROW_HEIGHT_COMPACT : TIMING_ROW_HEIGHT_DESKTOP
}

/**
 * Create a pooled left-edge Broadcast Timing Tower bound to #timing-tower-root.
 * Rows slide vertically via transform: translateY(rank * rowHeight) without reordering DOM nodes.
 */
export function createTimingTower(root, { maxRows = TIMING_MAX_ROWS } = {}) {
  if (!root) {
    return {
      resize() {},
      reset() {},
      update() {},
      destroy() {},
    }
  }

  const cap = Math.max(1, maxRows)
  const wrap = document.createElement('aside')
  wrap.id = 'timing-tower'
  wrap.setAttribute('aria-label', 'Live race timing tower')
  wrap.hidden = true
  wrap.innerHTML = `<div class="tt-head"><div class="tt-head-row"><span class="tt-mode">GRAND PRIX</span><span id="tt-flag" class="tt-flag" hidden></span></div><span id="tt-lap" class="tt-lap">LAP 1 / 3</span></div><div class="tt-list"></div>`

  const lapEl = wrap.querySelector('#tt-lap')
  const flagEl = wrap.querySelector('#tt-flag')
  const listEl = wrap.querySelector('.tt-list')

  const pool = []
  for (let i = 0; i < cap; i++) {
    const el = document.createElement('div')
    el.className = 'tt-row'
    el.hidden = true

    const posEl = document.createElement('span')
    posEl.className = 'tt-pos'
    const codeEl = document.createElement('span')
    codeEl.className = 'tt-code'
    const numEl = document.createElement('span')
    numEl.className = 'tt-num'

    el.append(posEl, codeEl, numEl)
    listEl.appendChild(el)
    pool.push({
      el,
      posEl,
      codeEl,
      numEl,
      driverId: '',
      stamp: 0,
      hidden: true,
      rank: -1,
      lastRenderedRank: -1,
      renderedHeight: 0,
      position: -1,
      code: '',
      number: -1,
      color: '',
      isPlayer: false,
      dnf: false,
      flashState: '',
      flashClearAt: 0,
    })
  }
  root.appendChild(wrap)

  const rowById = new Map()
  let visibleState = false
  let lastLap = -1
  let lastTotalLaps = -1
  let lastActiveCount = -1
  let lastFlagKey = ''
  let rowHeight = resolveRowHeight()
  let stamp = 0
  let flashCount = 0

  function syncListHeight(count) {
    if (count === lastActiveCount && listEl.style.height === `${count * rowHeight}px`) return
    lastActiveCount = count
    listEl.style.height = `${count * rowHeight}px`
    wrap.style.setProperty('--tt-row-h', `${rowHeight}px`)
  }

  function applyRowTransform(slot, rank) {
    if (slot.lastRenderedRank === rank && slot.renderedHeight === rowHeight) return
    slot.lastRenderedRank = rank
    slot.renderedHeight = rowHeight
    slot.el.style.transform = `translateY(${rank * rowHeight}px)`
  }

  function setFlash(slot, nextFlash, nowMs) {
    if (nextFlash === '') {
      if (slot.flashState !== '') {
        slot.el.classList.remove('flash-gain', 'flash-drop')
        slot.flashState = ''
        slot.flashClearAt = 0
        if (flashCount > 0) flashCount--
      }
      return
    }
    const prevFlash = slot.flashState
    if (prevFlash === '') flashCount++
    if (prevFlash !== nextFlash) {
      slot.el.classList.remove(prevFlash === 'gain' ? 'flash-gain' : 'flash-drop')
      slot.el.classList.add(nextFlash === 'gain' ? 'flash-gain' : 'flash-drop')
      slot.flashState = nextFlash
    }
    slot.flashClearAt = nowMs + FLASH_DURATION_MS
  }

  function hideSlot(slot) {
    if (!slot.hidden) {
      slot.el.hidden = true
      slot.hidden = true
    }
    if (slot.flashState !== '') setFlash(slot, '', 0)
  }

  function acquireSlot(driverId) {
    let slot = rowById.get(driverId)
    if (slot) return slot
    for (let i = 0; i < pool.length; i++) {
      if (pool[i].driverId === '') {
        slot = pool[i]
        slot.driverId = driverId
        rowById.set(driverId, slot)
        return slot
      }
    }
    for (let i = 0; i < pool.length; i++) {
      if (pool[i].stamp !== stamp) {
        slot = pool[i]
        if (slot.driverId !== '') rowById.delete(slot.driverId)
        slot.driverId = driverId
        slot.rank = -1
        slot.lastRenderedRank = -1
        rowById.set(driverId, slot)
        return slot
      }
    }
    return null
  }

  function setVisible(show) {
    if (visibleState === show) return
    visibleState = show
    wrap.hidden = !show
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('gp-timing-active', show)
    }
    if (!show) {
      for (let i = 0; i < pool.length; i++) {
        if (pool[i].flashState !== '') setFlash(pool[i], '', 0)
      }
    }
  }

  function resize() {
    const nextH = resolveRowHeight()
    if (nextH === rowHeight) return
    rowHeight = nextH
    wrap.style.setProperty('--tt-row-h', `${rowHeight}px`)
    if (lastActiveCount > 0) listEl.style.height = `${lastActiveCount * rowHeight}px`
    for (let i = 0; i < pool.length; i++) {
      const slot = pool[i]
      if (!slot.hidden && slot.rank >= 0) applyRowTransform(slot, slot.rank)
    }
  }

  function reset() {
    rowById.clear()
    lastLap = -1
    lastTotalLaps = -1
    lastActiveCount = -1
    lastFlagKey = ''
    if (flagEl) { flagEl.hidden = true; flagEl.textContent = ''; flagEl.className = 'tt-flag' }
    flashCount = 0
    for (let i = 0; i < pool.length; i++) {
      const slot = pool[i]
      slot.driverId = ''
      slot.stamp = 0
      slot.rank = -1
      slot.lastRenderedRank = -1
      slot.renderedHeight = 0
      slot.position = -1
      slot.code = ''
      slot.number = -1
      slot.color = ''
      slot.isPlayer = false
      slot.dnf = false
      slot.el.classList.remove('is-player', 'is-dnf', 'flash-gain', 'flash-drop')
      slot.flashState = ''
      slot.flashClearAt = 0
      slot.el.hidden = true
      slot.hidden = true
    }
  }

  wrap.style.setProperty('--tt-row-h', `${rowHeight}px`)

  return {
    resize,
    reset,
    update(standings, raceState, visible = false, flagState = null, rcOverlay = null) {
      const shouldShow = Boolean(visible && Array.isArray(standings) && standings.length > 1)
      if (!shouldShow) {
        setVisible(false)
        return
      }
      setVisible(true)

      const hasRcChip = Boolean(rcOverlay && rcOverlay.bannerChip && rcOverlay.bannerTone && rcOverlay.bannerTone !== 'none' && rcOverlay.bannerTone !== 'green')
      const showFlag = hasRcChip || Boolean(flagState && flagState.chip && flagState.flag && flagState.flag !== 'NONE')
      const chipText = hasRcChip ? rcOverlay.bannerChip : (flagState?.chip || '')
      const chipTone = hasRcChip ? rcOverlay.bannerTone : (flagState?.tone || 'none')
      const flagKey = showFlag ? `${chipText}|${chipTone}` : ''
      if (flagEl && flagKey !== lastFlagKey) {
        lastFlagKey = flagKey
        flagEl.hidden = !showFlag
        if (showFlag) {
          flagEl.textContent = chipText
          flagEl.className = `tt-flag flag-${chipTone}`
        }
      }

      const lap = raceState?.currentLap ?? 1
      const totalLaps = raceState?.totalLaps ?? 3
      if (lap !== lastLap || totalLaps !== lastTotalLaps) {
        lastLap = lap
        lastTotalLaps = totalLaps
        lapEl.textContent = `LAP ${lap} / ${totalLaps}`
      }

      const activeCount = Math.min(cap, standings.length)
      syncListHeight(activeCount)

      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
      stamp++

      for (let rank = 0; rank < activeCount; rank++) {
        const entry = standings[rank]
        if (!entry) continue
        const slot = acquireSlot(entry.id)
        if (!slot) continue
        slot.stamp = stamp

        if (slot.hidden) {
          slot.el.hidden = false
          slot.hidden = false
        }

        const prevRank = slot.rank
        if (prevRank !== rank) {
          const delta = computeRankDelta(prevRank, rank)
          slot.rank = rank
          applyRowTransform(slot, rank)
          if (delta !== '') setFlash(slot, delta, nowMs)
        } else if (slot.renderedHeight !== rowHeight) {
          applyRowTransform(slot, rank)
        }

        const pos = entry.position ?? (rank + 1)
        if (slot.position !== pos) {
          slot.position = pos
          slot.posEl.textContent = String(pos)
        }

        const code = entry.code || 'DRV'
        if (slot.code !== code) {
          slot.code = code
          slot.codeEl.textContent = code
        }

        const isDnf = Boolean(entry.dnf)
        if (slot.dnf !== isDnf) {
          slot.dnf = isDnf
          slot.el.classList.toggle('is-dnf', isDnf)
        }

        const number = isDnf ? 'DNF' : (entry.number ?? pos)
        if (slot.number !== number) {
          slot.number = number
          slot.numEl.textContent = String(number)
        }

        const color = isDnf ? '#202733' : (entry.color || '#E1062C')
        if (slot.color !== color) {
          slot.color = color
          slot.numEl.style.backgroundColor = color
          slot.numEl.style.color = isDnf ? '#9AA4B2' : getContrastTextColor(color)
        }

        const isPlayer = Boolean(entry.isPlayer)
        if (slot.isPlayer !== isPlayer) {
          slot.isPlayer = isPlayer
          slot.el.classList.toggle('is-player', isPlayer)
        }
      }

      for (let i = 0; i < pool.length; i++) {
        const slot = pool[i]
        if (slot.stamp !== stamp && !slot.hidden) hideSlot(slot)
      }

      if (flashCount > 0) {
        for (let i = 0; i < pool.length; i++) {
          const slot = pool[i]
          if (slot.flashState !== '' && nowMs >= slot.flashClearAt) {
            setFlash(slot, '', nowMs)
          }
        }
      }
    },
    destroy() {
      setVisible(false)
      reset()
      root.innerHTML = ''
    },
  }
}
