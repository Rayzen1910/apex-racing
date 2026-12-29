// Offscreen-cached 2D canvas minimap for live circuit & car position telemetry.
// Zero per-frame allocations inside update().

/**
 * Compute uniform aspect-preserving world-to-canvas transform for circuit points.
 * Maps +Z upward and +X leftward (matching driver's left/right view at start).
 */
export function computeMinimapTransform(points, width, height, padding = 12) {
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.z < minZ) minZ = p.z
    if (p.z > maxZ) maxZ = p.z
  }
  const spanX = Math.max(1e-3, maxX - minX)
  const spanZ = Math.max(1e-3, maxZ - minZ)
  const pad = Math.max(4, Math.min(padding, Math.min(width, height) * 0.25))
  const usableW = Math.max(1, width - pad * 2)
  const usableH = Math.max(1, height - pad * 2)
  const scale = Math.min(usableW / spanX, usableH / spanZ)
  const drawW = spanX * scale
  const drawH = spanZ * scale
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    scale,
    offsetX: (width - drawW) * 0.5,
    offsetY: (height - drawH) * 0.5,
    width,
    height,
  }
}

/**
 * Map a world XZ coordinate into 2D minimap pixel coordinates (reusing `out`).
 */
export function mapPointToMinimap(x, z, transform, out = null) {
  const target = out ?? { x: 0, y: 0 }
  target.x = transform.offsetX + (transform.maxX - x) * transform.scale
  target.y = transform.offsetY + (transform.maxZ - z) * transform.scale
  return target
}

function toCssColor(color, fallback = '#E1062C') {
  if (typeof color === 'string') return color
  if (typeof color === 'number' && Number.isFinite(color)) {
    return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`
  }
  return fallback
}

/**
 * Create a lightweight 2D canvas minimap with an offscreen cached circuit outline.
 */
export function createMinimap(root, circuit, { desktopSize = 140, mobileSize = 96 } = {}) {
  if (!root || !circuit?.points?.length) {
    return {
      resize() {},
      update() {},
      destroy() {},
    }
  }

  const wrap = document.createElement('div')
  wrap.id = 'minimap'
  wrap.setAttribute('aria-label', 'Circuit minimap')
  wrap.hidden = true

  const canvas = document.createElement('canvas')
  canvas.id = 'minimap-canvas'
  wrap.appendChild(canvas)
  root.appendChild(wrap)

  const ctx = canvas.getContext('2d')
  const cacheCanvas = document.createElement('canvas')
  const cacheCtx = cacheCanvas.getContext('2d')

  const pts = circuit.points
  const ptScratch = { x: 0, y: 0 }
  let transform = null
  let currentSize = 0
  let currentDpr = 0
  let isVisible = false

  function resolveSize() {
    const compact = document.body.classList.contains('touch') || window.innerHeight <= 480
    return compact ? mobileSize : desktopSize
  }

  function rebuildCache(force = false) {
    const size = resolveSize()
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1))
    if (!force && size === currentSize && dpr === currentDpr) return
    currentSize = size
    currentDpr = dpr

    const pxSize = Math.round(size * dpr)
    canvas.width = pxSize
    canvas.height = pxSize
    canvas.style.width = `${size}px`
    canvas.style.height = `${size}px`

    cacheCanvas.width = pxSize
    cacheCanvas.height = pxSize

    const pad = size <= 104 ? 10 : 14
    transform = computeMinimapTransform(pts, size, size, pad)

    if (!cacheCtx) return
    cacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
    cacheCtx.clearRect(0, 0, size, size)

    cacheCtx.lineJoin = 'round'
    cacheCtx.lineCap = 'round'

    // Trace closed circuit path once
    cacheCtx.beginPath()
    for (let i = 0; i < pts.length; i++) {
      mapPointToMinimap(pts[i].x, pts[i].z, transform, ptScratch)
      if (i === 0) cacheCtx.moveTo(ptScratch.x, ptScratch.y)
      else cacheCtx.lineTo(ptScratch.x, ptScratch.y)
    }
    cacheCtx.closePath()

    // Outer hairline border + inner track fill using Pitwall slate/outline palette
    const outerWidth = size <= 104 ? 5.5 : 7.5
    const innerWidth = size <= 104 ? 3.2 : 4.5
    cacheCtx.strokeStyle = '#424750'
    cacheCtx.lineWidth = outerWidth
    cacheCtx.stroke()

    cacheCtx.strokeStyle = '#2A323E'
    cacheCtx.lineWidth = innerWidth
    cacheCtx.stroke()

    // Start/finish tick perpendicular to start tangent
    const p0 = pts[0]
    mapPointToMinimap(p0.x, p0.z, transform, ptScratch)
    const tickHalf = size <= 104 ? 4.5 : 6.0
    // Tangent in minimap space is (-tx, -tz); perpendicular is (tz, -tx)
    const tLen = Math.hypot(p0.tx, p0.tz) || 1
    const perpX = p0.tz / tLen
    const perpY = -p0.tx / tLen
    cacheCtx.beginPath()
    cacheCtx.moveTo(ptScratch.x - perpX * tickHalf, ptScratch.y - perpY * tickHalf)
    cacheCtx.lineTo(ptScratch.x + perpX * tickHalf, ptScratch.y + perpY * tickHalf)
    cacheCtx.strokeStyle = '#F3F5F8'
    cacheCtx.lineWidth = 2
    cacheCtx.stroke()
  }

  rebuildCache(true)

  return {
    resize() {
      rebuildCache(false)
    },
    update(playerPos, rivals = null, visible = true) {
      if (!visible) {
        if (isVisible) {
          wrap.hidden = true
          isVisible = false
        }
        return
      }
      if (!isVisible) {
        wrap.hidden = false
        isVisible = true
      }
      rebuildCache(false)
      if (!ctx || !transform) return

      // Blit pre-rendered track outline in device pixels
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(cacheCanvas, 0, 0)

      // Draw car dots in CSS pixels
      ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0)
      const rivalRadius = currentSize <= 104 ? 2.6 : 3.2
      const playerRadius = currentSize <= 104 ? 3.2 : 4.0

      if (Array.isArray(rivals)) {
        for (let i = 0; i < rivals.length; i++) {
          const r = rivals[i]
          const pos = r.car?.body?.position ?? r.pos
          if (!pos) continue
          mapPointToMinimap(pos.x, pos.z, transform, ptScratch)
          ctx.beginPath()
          ctx.arc(ptScratch.x, ptScratch.y, rivalRadius, 0, Math.PI * 2)
          ctx.fillStyle = toCssColor(r.slot?.livery?.primary, '#E1062C')
          ctx.fill()
          ctx.lineWidth = 1
          ctx.strokeStyle = '#0E1116'
          ctx.stroke()
        }
      }

      if (playerPos) {
        mapPointToMinimap(playerPos.x, playerPos.z, transform, ptScratch)
        ctx.beginPath()
        ctx.arc(ptScratch.x, ptScratch.y, playerRadius, 0, Math.PI * 2)
        ctx.fillStyle = '#16C784'
        ctx.fill()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = '#F3F5F8'
        ctx.stroke()
      }
    },
    destroy() {
      root.innerHTML = ''
    },
  }
}
