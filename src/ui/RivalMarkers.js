// Pre-allocated DOM pool + scratch-vector 3D projection for same-lap rival distance arrows.
// Zero per-frame allocations inside update().
import { Vector3 } from 'three'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

/**
 * Compute same-lap marker visibility and track-distance label from standings entries.
 * Strictly hides marker whenever rival.lap !== player.lap.
 */
export function computeRivalMarkerData(playerStanding, rivalStanding, out = null) {
  const target = out ?? { visible: false, ahead: true, deltaS: 0, distanceMeters: 0, label: '' }
  if (
    !playerStanding ||
    !rivalStanding ||
    rivalStanding.isPlayer ||
    rivalStanding.lap !== playerStanding.lap ||
    !Number.isFinite(rivalStanding.progress) ||
    !Number.isFinite(playerStanding.progress)
  ) {
    target.visible = false
    target.ahead = true
    target.deltaS = 0
    target.distanceMeters = 0
    target.label = ''
    return target
  }

  const deltaS = rivalStanding.progress - playerStanding.progress
  const ahead = deltaS >= 0
  const distanceMeters = Math.round(Math.abs(deltaS))
  target.visible = true
  target.ahead = ahead
  target.deltaS = deltaS
  target.distanceMeters = distanceMeters
  target.label = `${ahead ? '^' : 'v'} ${distanceMeters}m`
  return target
}

/**
 * Project a rival 3D world position onto screen coordinates using Vector3.project(camera),
 * clamping off-screen or behind-camera rivals cleanly to the screen perimeter.
 */
export function projectRivalMarkerToScreen(
  worldX,
  worldY,
  worldZ,
  camera,
  viewportWidth,
  viewportHeight,
  out = null,
  scratch = null
) {
  const target = out ?? { x: 0, y: 0, onScreen: false, inFront: false }
  const s = scratch ?? {
    proj: new Vector3(),
    rel: new Vector3(),
    fwd: new Vector3(),
    right: new Vector3(),
  }

  const w = Math.max(1, Number(viewportWidth) || 1)
  const h = Math.max(1, Number(viewportHeight) || 1)
  const padX = Math.min(44, w * 0.14)
  const padTop = Math.min(54, h * 0.16)
  const padBottom = Math.min(40, h * 0.14)

  s.rel.set(worldX, worldY, worldZ).sub(camera.position)
  camera.getWorldDirection(s.fwd)
  const fwdDot = s.rel.dot(s.fwd)
  const isInFront = fwdDot > 0.1

  s.proj.set(worldX, worldY, worldZ).project(camera)

  if (isInFront && s.proj.z >= -1 && s.proj.z <= 1) {
    const sx = (s.proj.x * 0.5 + 0.5) * w
    const sy = (-s.proj.y * 0.5 + 0.5) * h
    const onScreen = sx >= padX && sx <= w - padX && sy >= padTop && sy <= h - padBottom
    target.x = onScreen ? sx : clamp(sx, padX, w - padX)
    target.y = onScreen ? sy : clamp(sy, padTop, h - padBottom)
    target.onScreen = onScreen
    target.inFront = true
    return target
  }

  // Behind camera or beyond clip plane: derive lateral ratio along camera right axis
  // so markers clamp smoothly along the bottom/side edge without NDC sign inversion.
  s.right.setFromMatrixColumn(camera.matrixWorld, 0)
  const lat = s.rel.dot(s.right)
  const latRatio = clamp(lat / Math.max(4, -fwdDot + 4), -1, 1)
  target.x = clamp((0.5 + latRatio * 0.5) * w, padX, w - padX)
  target.y = h - padBottom
  target.onScreen = false
  target.inFront = false
  return target
}

/**
 * Select up to maxVisible closest same-lap rival entries by |deltaS| (zero allocations when `out` is reused).
 */
export function selectClosestSameLapRivals(playerStanding, standings, maxVisible = 5, out = null) {
  const result = out ?? []
  result.length = 0
  if (!playerStanding || !Array.isArray(standings) || maxVisible <= 0) return result

  for (let i = 0; i < standings.length; i++) {
    const rival = standings[i]
    if (
      !rival ||
      rival.isPlayer ||
      rival.lap !== playerStanding.lap ||
      !Number.isFinite(rival.progress) ||
      !Number.isFinite(playerStanding.progress)
    ) {
      continue
    }
    const absDelta = Math.abs(rival.progress - playerStanding.progress)
    let insertAt = result.length
    while (insertAt > 0 && absDelta < Math.abs(result[insertAt - 1].progress - playerStanding.progress)) {
      insertAt--
    }
    if (insertAt < maxVisible) {
      result.splice(insertAt, 0, rival)
      if (result.length > maxVisible) result.length = maxVisible
    }
  }
  return result
}

/**
 * Create a pooled rival-distance marker overlay bound to #rival-markers-root.
 * Supports up to maxMarkers AI rivals while prioritizing the closest maxVisible same-lap arrows.
 */
export function createRivalMarkers(root, { maxMarkers = 11, maxVisible = 5, heightOffset = 1.45 } = {}) {
  if (!root) {
    return {
      update() {},
      hideAll() {},
      destroy() {},
    }
  }

  const visibleCap = Math.max(1, Math.min(maxMarkers, maxVisible))
  const container = document.createElement('div')
  container.id = 'rival-markers'
  container.setAttribute('aria-hidden', 'true')
  container.hidden = true

  const pool = []
  for (let i = 0; i < visibleCap; i++) {
    const el = document.createElement('div')
    el.className = 'rival-marker'
    el.hidden = true
    container.appendChild(el)
    pool.push({
      el,
      hidden: true,
      cls: 'rival-marker',
      label: '',
      x: NaN,
      y: NaN,
    })
  }
  root.appendChild(container)

  const scratch = {
    proj: new Vector3(),
    rel: new Vector3(),
    fwd: new Vector3(),
    right: new Vector3(),
  }
  const markerScratch = { visible: false, ahead: true, deltaS: 0, distanceMeters: 0, label: '' }
  const screenScratch = { x: 0, y: 0, onScreen: false, inFront: false }
  const selected = Array.from({ length: visibleCap }, () => ({
    aiIndex: -1,
    absDelta: Infinity,
    ahead: true,
    label: '',
  }))
  let containerHidden = true

  function hideSlot(slot) {
    if (!slot.hidden) {
      slot.el.hidden = true
      slot.hidden = true
    }
  }

  function hideAll() {
    if (!containerHidden) {
      container.hidden = true
      containerHidden = true
    }
    for (let i = 0; i < pool.length; i++) hideSlot(pool[i])
  }

  function findStandingById(standings, id) {
    for (let i = 0; i < standings.length; i++) {
      if (standings[i].id === id) return standings[i]
    }
    return null
  }

  function findPlayerStanding(standings) {
    for (let i = 0; i < standings.length; i++) {
      if (standings[i].isPlayer) return standings[i]
    }
    return null
  }

  return {
    update(aiRacers, standings, camera, viewportWidth, viewportHeight, visible = true) {
      if (!visible || !Array.isArray(standings) || !Array.isArray(aiRacers) || aiRacers.length === 0) {
        hideAll()
        return
      }
      const playerStanding = findPlayerStanding(standings)
      if (!playerStanding) {
        hideAll()
        return
      }

      if (containerHidden) {
        container.hidden = false
        containerHidden = false
      }
      camera.updateMatrixWorld()

      // Insertion-sort up to visibleCap closest same-lap rivals with zero allocations.
      let selectedCount = 0
      const scanLimit = Math.min(maxMarkers, aiRacers.length)
      for (let i = 0; i < scanLimit; i++) {
        const ai = aiRacers[i]
        const rivalStanding = findStandingById(standings, ai.slot.id)
        computeRivalMarkerData(playerStanding, rivalStanding, markerScratch)
        if (!markerScratch.visible) continue

        const absDelta = Math.abs(markerScratch.deltaS)
        if (selectedCount === visibleCap && absDelta >= selected[selectedCount - 1].absDelta) continue

        let insertAt = selectedCount < visibleCap ? selectedCount : visibleCap - 1
        while (insertAt > 0 && absDelta < selected[insertAt - 1].absDelta) {
          insertAt--
        }
        const upper = Math.min(selectedCount, visibleCap - 1)
        for (let k = upper; k > insertAt; k--) {
          const dst = selected[k]
          const src = selected[k - 1]
          dst.aiIndex = src.aiIndex
          dst.absDelta = src.absDelta
          dst.ahead = src.ahead
          dst.label = src.label
        }
        const target = selected[insertAt]
        target.aiIndex = i
        target.absDelta = absDelta
        target.ahead = markerScratch.ahead
        target.label = markerScratch.label
        if (selectedCount < visibleCap) selectedCount++
      }

      for (let i = 0; i < selectedCount; i++) {
        const slot = pool[i]
        const pick = selected[i]
        const p = aiRacers[pick.aiIndex].pos
        projectRivalMarkerToScreen(
          p.x,
          p.y + heightOffset,
          p.z,
          camera,
          viewportWidth,
          viewportHeight,
          screenScratch,
          scratch
        )

        const cls = pick.ahead
          ? (screenScratch.onScreen ? 'rival-marker is-ahead' : 'rival-marker is-ahead is-clamped')
          : (screenScratch.onScreen ? 'rival-marker is-behind' : 'rival-marker is-behind is-clamped')

        if (slot.hidden) {
          slot.el.hidden = false
          slot.hidden = false
        }
        if (slot.cls !== cls) {
          slot.el.className = cls
          slot.cls = cls
        }
        if (slot.label !== pick.label) {
          slot.el.textContent = pick.label
          slot.label = pick.label
        }
        const rx = Math.round(screenScratch.x)
        const ry = Math.round(screenScratch.y)
        if (slot.x !== rx || slot.y !== ry) {
          slot.x = rx
          slot.y = ry
          slot.el.style.transform = screenScratch.onScreen
            ? `translate3d(${rx}px,${ry}px,0) translate(-50%,-100%)`
            : `translate3d(${rx}px,${ry}px,0) translate(-50%,-50%)`
        }
      }

      for (let i = selectedCount; i < pool.length; i++) hideSlot(pool[i])
    },
    hideAll,
    destroy() {
      root.innerHTML = ''
    },
  }
}
