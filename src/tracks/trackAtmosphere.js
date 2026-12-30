// Procedural Grade 1 Formula Grand Prix trackside atmosphere using InstancedMesh and CanvasTexture signage.
// Zero external or copyrighted assets. All props are placed strictly outside collision barriers.
import {
  Group,
  Mesh,
  BoxGeometry,
  CylinderGeometry,
  PlaneGeometry,
  ConeGeometry,
  TorusGeometry,
  IcosahedronGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  MeshLambertMaterial,
  MeshStandardMaterial,
  MeshBasicMaterial,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Points,
  InstancedMesh,
  Object3D,
  Color,
  CanvasTexture,
  SRGBColorSpace,
  DoubleSide,
  AdditiveBlending,
  NormalBlending,
  RepeatWrapping,
  ClampToEdgeWrapping,
  LinearMipmapLinearFilter,
  LinearFilter,
} from 'three'
import {
  FICTIONAL_SPONSORS,
  BRAKING_DISTANCES,
  TEAM_GARAGE_BAYS,
  TEAM_FAN_CLUSTERS,
  SPECTATOR_SKIN_TONES,
  CROWD_STRIP_CONFIG,
  RAILING_BANNERS,
  SEAT_BACK_OFFSET,
  getAtmosphereDensity,
  getCrowdStripConfig,
  getCrowdEffectsConfig,
  computeCrowdRowUvOffset,
  selectFlareSmokeSections,
  computeStartLightsState,
  computeMarshalFlagState,
  formatLedScreenState,
  buildAtmosphereLayout,
} from './trackAtmosphereData.js'

const SPONSOR_PALETTES = Object.freeze({
  APEX: { bg: '#0e1116', fg: '#f8fafc', accent: '#e1062c' },
  VELOX: { bg: '#111827', fg: '#f8fafc', accent: '#16c784' },
  SOLARIS: { bg: '#181d25', fg: '#fef08a', accent: '#f59e0b' },
  VALKYRIE: { bg: '#0f172a', fg: '#e2e8f0', accent: '#38bdf8' },
  VERIDIAN: { bg: '#064e3b', fg: '#ecfdf5', accent: '#16c784' },
  KINETIC: { bg: '#1e1b4b', fg: '#eef2ff', accent: '#f43f5e' },
})

function makeSignTexture(width, height, drawFn) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  drawFn(ctx, width, height)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createSponsorTexture(name) {
  const pal = SPONSOR_PALETTES[name] ?? SPONSOR_PALETTES.APEX
  return makeSignTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = pal.bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = pal.accent
    ctx.fillRect(0, 0, w, 7)
    ctx.fillRect(0, h - 7, w, 7)
    ctx.fillRect(0, 0, 9, h)
    ctx.fillRect(w - 9, 0, 9, h)
    ctx.fillStyle = pal.fg
    ctx.font = 'bold 32px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(name, w * 0.5, h * 0.52)
  })
}

function createBrakingTexture(label) {
  return makeSignTexture(128, 80, (ctx, w, h) => {
    ctx.fillStyle = '#0e1116'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#e1062c'
    ctx.lineWidth = 6
    ctx.strokeRect(3, 3, w - 6, h - 6)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 48px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, w * 0.5, h * 0.53)
  })
}

function createPitSpeedSignTexture(label) {
  return makeSignTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#e1062c'
    ctx.lineWidth = 14
    ctx.beginPath()
    ctx.arc(w * 0.5, h * 0.5, 49, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#0e1116'
    ctx.font = 'bold 52px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, w * 0.5, h * 0.52)
  })
}

function createGarageBayTexture(bayInfo) {
  const label = String(bayInfo.bay).padStart(2, '0')
  return makeSignTexture(128, 96, (ctx, w, h) => {
    ctx.fillStyle = '#181d25'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#0e1116'
    ctx.fillRect(0, 0, w, 24)
    ctx.fillStyle = bayInfo.primary
    ctx.fillRect(0, 22, w, 4)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(`BAY ${label}`, 7, 12)
    ctx.fillStyle = bayInfo.primary
    ctx.textAlign = 'right'
    ctx.fillText(bayInfo.team, w - 7, 12)
    ctx.fillStyle = bayInfo.primary
    ctx.fillRect(5, 29, 4, h - 34)
    ctx.fillRect(w - 9, 29, 4, h - 34)
    ctx.fillStyle = '#252c38'
    ctx.fillRect(10, 31, w - 20, h - 36)
    ctx.strokeStyle = '#334155'
    ctx.lineWidth = 1
    for (let y = 39; y < h - 7; y += 8) {
      ctx.beginPath()
      ctx.moveTo(11, y)
      ctx.lineTo(w - 11, y)
      ctx.stroke()
    }
  })
}

function createTowerTexture() {
  return makeSignTexture(128, 224, (ctx, w, h) => {
    ctx.fillStyle = '#0e1116'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#e1062c'
    ctx.fillRect(0, 0, w, 9)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 21px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('APEX', w * 0.5, 29)
    ctx.fillStyle = '#16c784'
    ctx.font = 'bold 12px system-ui, -apple-system, sans-serif'
    ctx.fillText('RACE CONTROL', w * 0.5, 48)
    const rows = ['P1 APEX', 'P2 VLK', 'P3 SOL', 'P4 VRD']
    const colors = ['#e1062c', '#38bdf8', '#f59e0b', '#16c784']
    for (let row = 0; row < rows.length; row++) {
      const y = 68 + row * 34
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(9, y, w - 18, 24)
      ctx.fillStyle = colors[row]
      ctx.fillRect(9, y, 5, 24)
      ctx.fillStyle = '#f8fafc'
      ctx.font = 'bold 12px ui-monospace, monospace'
      ctx.textAlign = 'left'
      ctx.fillText(rows[row], 19, y + 12)
    }
  })
}

function createGantryBannerTexture() {
  return makeSignTexture(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#0e1116'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#e1062c'
    ctx.fillRect(0, 0, w, 6)
    ctx.fillRect(0, h - 6, w, 6)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 27px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('APEX GRAND PRIX  •  START / FINISH', w * 0.5, h * 0.52)
  })
}

function createTecproBarrierTexture() {
  return makeSignTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0b1118'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#f1f5f9'
    ctx.lineWidth = 5
    ctx.strokeRect(8, 8, w - 16, h - 16)
    ctx.fillStyle = '#e1062c'
    ctx.font = 'bold 52px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('TECPRO', w * 0.5, h * 0.5)
    ctx.fillStyle = '#f1f5f9'
    ctx.font = '11px monospace'
    ctx.fillText('MODULAR BARRIER SYSTEM', w * 0.5, h * 0.72)
  })
}

function createRollingShutterTexture() {
  return makeSignTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#14181e'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#1f2630'
    const slat = 16
    for (let y = 0; y < h; y += slat) ctx.fillRect(0, y, w, slat - 3)
    ctx.strokeStyle = '#0e1117'
    ctx.lineWidth = 2
    ctx.strokeRect(1, 1, w - 2, h - 2)
  })
}

function createRailingBannerTexture(info) {
  return makeSignTexture(256, 48, (ctx, w, h) => {
    ctx.fillStyle = info.bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = info.accent
    ctx.fillRect(0, 0, w, 6)
    ctx.fillRect(0, h - 6, w, 6)
    // Diagonal motorsport stripes on left & right edges
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(30, 0)
    ctx.lineTo(14, h)
    ctx.lineTo(0, h)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(w - 14, 0)
    ctx.lineTo(w, 0)
    ctx.lineTo(w, h)
    ctx.lineTo(w - 30, h)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = info.fg
    ctx.font = 'bold 22px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(`${info.team}  •  ${info.slogan}`, w * 0.5, h * 0.53)
  })
}

function createVipSignTexture(title, subtitle, accent = '#e1062c') {
  return makeSignTexture(256, 48, (ctx, w, h) => {
    ctx.fillStyle = '#0e1116'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = accent
    ctx.fillRect(0, 0, w, 5)
    ctx.fillRect(0, h - 5, w, 5)
    ctx.fillStyle = '#f8fafc'
    ctx.font = subtitle ? 'bold 18px system-ui, -apple-system, sans-serif' : 'bold 22px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(title, w * 0.5, subtitle ? 18 : h * 0.52)
    if (subtitle) {
      ctx.fillStyle = accent
      ctx.font = 'bold 11px system-ui, -apple-system, sans-serif'
      ctx.fillText(subtitle, w * 0.5, 35)
    }
  })
}

function createSkylineFacadeTexture() {
  return makeSignTexture(256, 512, (ctx, w, h) => {
    // Architectural precast concrete & tinted curtain-wall base gradient.
    const baseGrad = ctx.createLinearGradient(0, 0, 0, h)
    baseGrad.addColorStop(0, '#5a6b7d')
    baseGrad.addColorStop(0.5, '#465667')
    baseGrad.addColorStop(1, '#313f4e')
    ctx.fillStyle = baseGrad
    ctx.fillRect(0, 0, w, h)

    // Subtle vertical concrete piers dividing the facade into structural bays.
    ctx.fillStyle = '#67788a'
    for (let x = 0; x < w; x += 64) {
      ctx.fillRect(x, 0, 8, h)
      ctx.fillStyle = '#3b4a59'
      ctx.fillRect(x + 8, 0, 2, h)
      ctx.fillStyle = '#67788a'
    }

    // Rooftop mechanical crown & top parapet band.
    ctx.fillStyle = '#2d3a48'
    ctx.fillRect(0, 0, w, 26)
    ctx.fillStyle = '#738596'
    ctx.fillRect(0, 26, w, 4)

    // Continuous floor spandrel bands + muted reflective glass curtain-wall bays.
    for (let y = 34; y < h - 18; y += 22) {
      // Spandrel slab line
      ctx.fillStyle = '#3a4958'
      ctx.fillRect(0, y + 14, w, 8)
      ctx.fillStyle = '#536475'
      ctx.fillRect(0, y + 14, w, 2)

      // Occasional mechanical louver floor
      const isMech = (y === 166 || y === 342)
      if (isMech) {
        ctx.fillStyle = '#2c3947'
        ctx.fillRect(10, y, w - 18, 14)
        for (let lx = 10; lx < w - 10; lx += 8) {
          ctx.fillStyle = '#3f5062'
          ctx.fillRect(lx, y + 2, 4, 10)
        }
        continue
      }

      // Glazed horizontal ribbon windows with subtle mullions and reflection bands.
      for (let x = 10; x < w - 8; x += 16) {
        const bayHash = deterministicHash(x * 3.7 + y * 9.1)
        const floorHash = deterministicHash(y * 17.3)
        let paneCol = '#6f8ea9'
        if (bayHash > 0.86) paneCol = '#b8cde0'      // sunlit sky reflection
        else if (bayHash > 0.62) paneCol = '#88a4be' // cool daylight glass
        else if (bayHash > 0.34) paneCol = '#5c7891' // muted slate glass
        else if (bayHash < 0.08 && floorHash > 0.5) paneCol = '#d5c7a8' // rare warm office tint
        else paneCol = '#445d75'

        ctx.fillStyle = paneCol
        ctx.fillRect(x, y, 13, 13)
        // Top sky-reflect sheen stripe across upper glass edge
        ctx.fillStyle = 'rgba(218, 232, 245, 0.22)'
        ctx.fillRect(x, y, 13, 3)
        // Subtle vertical aluminum mullion
        ctx.fillStyle = '#2c3946'
        ctx.fillRect(x + 13, y, 3, 13)
      }
    }

    // Ground-floor podium shadow band.
    ctx.fillStyle = '#242f3b'
    ctx.fillRect(0, h - 18, w, 18)
  })
}

function createCatchFenceTexture() {
  return makeSignTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)'
    ctx.lineWidth = 2
    for (let x = 0; x <= w; x += 16) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    for (let y = 0; y <= h; y += 16) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)'
    ctx.fillRect(0, 0, w, 4)
    ctx.fillRect(0, h - 4, w, 4)
  })
}

function createSmokePuffTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62)
  grad.addColorStop(0.0, 'rgba(255,255,255,0.68)')
  grad.addColorStop(0.35, 'rgba(255,255,255,0.34)')
  grad.addColorStop(0.7, 'rgba(255,255,255,0.09)')
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createLedScreenCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 192
  const ctx = canvas.getContext('2d')
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
  return { canvas, ctx, tex }
}

function drawLedScreen(ledCtx, state) {
  const w = 384
  const h = 192
  const flagHex = state.status === 'YELLOW' ? '#facc15' : '#16c784'
  ledCtx.fillStyle = '#0b0f14'
  ledCtx.fillRect(0, 0, w, h)

  ledCtx.strokeStyle = flagHex
  ledCtx.lineWidth = 8
  ledCtx.strokeRect(4, 4, w - 8, h - 8)
  ledCtx.fillStyle = '#e1062c'
  ledCtx.fillRect(8, 8, w - 16, 36)

  ledCtx.fillStyle = '#f8fafc'
  ledCtx.font = 'bold 21px system-ui, -apple-system, sans-serif'
  ledCtx.textAlign = 'center'
  ledCtx.textBaseline = 'middle'
  ledCtx.fillText(state.header, w * 0.5, 26)

  ledCtx.fillStyle = '#f8fafc'
  ledCtx.font = 'bold 34px ui-monospace, monospace'
  ledCtx.fillText(state.line1, w * 0.5, 89)

  ledCtx.fillStyle = flagHex
  ledCtx.font = 'bold 22px ui-monospace, monospace'
  ledCtx.fillText(state.line2, w * 0.5, 138)

  ledCtx.fillStyle = 'rgba(255,255,255,0.06)'
  for (let y = 50; y < h - 10; y += 12) {
    ledCtx.fillRect(10, y, w - 20, 2)
  }
}

function deterministicHash(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

function intToCssHex(hex) {
  return `#${(hex & 0xffffff).toString(16).padStart(6, '0')}`
}

function shiftHexColor(hex, delta) {
  const r = Math.min(255, Math.max(0, ((hex >> 16) & 255) + delta))
  const g = Math.min(255, Math.max(0, ((hex >> 8) & 255) + delta))
  const b = Math.min(255, Math.max(0, (hex & 255) + delta))
  return `rgb(${r},${g},${b})`
}

const CROWD_HAIR_COLORS = ['#1c1917', '#3b281c', '#5c3a21', '#7c3f26', '#b8945f', '#52525b']
const CROWD_NEUTRAL_JACKETS = [0x64748b, 0x475569, 0x94a3b8, 0x334155, 0xcbd5e1, 0x3f4c5c]
const CROWD_DARK_JACKETS = [0x1e293b, 0x2b3441, 0x334155]
const CROWD_LIGHT_JACKETS = [0xe2e8f0, 0xf1f5f9, 0xcbd5e1]

// Procedural alpha-cutout horizontal billboard strip of 14-16 seated spectators
// with rounded heads, distinct hair/caps/hats, varied skin tones, curved shoulders,
// resting arms, occasional raised cheering arms, and waving team flags.
export function createCrowdStripTexture({
  width = 1024,
  height = 128,
  clusterColor = null,
  seed = 1,
  spectatorCount = CROWD_STRIP_CONFIG.spectatorCount,
  extraFlags = true,
} = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, width, height)

  const count = Math.max(14, Math.min(16, spectatorCount))
  const s = width / 1024
  const hScale = height / 128
  const slotW = width / count
  const baseY = height

  for (let i = 0; i < count; i++) {
    const baseSeed = seed * 131 + i * 37.7
    const hJitter = deterministicHash(baseSeed + 1)
    const hHeight = deterministicHash(baseSeed + 2)
    const hSkin = deterministicHash(baseSeed + 3)
    const hHair = deterministicHash(baseSeed + 4)
    const hStyle = deterministicHash(baseSeed + 5)
    const hJacket = deterministicHash(baseSeed + 6)
    const hShade = deterministicHash(baseSeed + 7)
    const hPose = deterministicHash(baseSeed + 8)
    const hFlag = deterministicHash(baseSeed + 9)
    const hSide = deterministicHash(baseSeed + 10) > 0.5 ? 1 : -1

    const cx = (i + 0.5 + (hJitter - 0.5) * 0.24) * slotW
    const pScale = 0.88 + hHeight * 0.2
    const skinHex = SPECTATOR_SKIN_TONES[Math.floor(hSkin * SPECTATOR_SKIN_TONES.length) % SPECTATOR_SKIN_TONES.length]
    const skinCss = intToCssHex(skinHex)
    const skinShade = shiftHexColor(skinHex, -26)
    const hairCss = CROWD_HAIR_COLORS[Math.floor(hHair * CROWD_HAIR_COLORS.length) % CROWD_HAIR_COLORS.length]

    let jacketInt
    if (clusterColor !== null) {
      if (hJacket < 0.76) jacketInt = clusterColor
      else if (hJacket < 0.9) jacketInt = CROWD_DARK_JACKETS[i % CROWD_DARK_JACKETS.length]
      else jacketInt = CROWD_LIGHT_JACKETS[i % CROWD_LIGHT_JACKETS.length]
    } else {
      jacketInt = hJacket > 0.9 ? 0xe1062c : CROWD_NEUTRAL_JACKETS[Math.floor(hJacket * CROWD_NEUTRAL_JACKETS.length) % CROWD_NEUTRAL_JACKETS.length]
    }
    const delta = Math.round((hShade - 0.5) * 28)
    const jacketCss = shiftHexColor(jacketInt, delta)
    const jacketShade = shiftHexColor(jacketInt, delta - 32)
    const jacketHi = shiftHexColor(jacketInt, delta + 24)
    const flagCss = clusterColor !== null ? intToCssHex(clusterColor) : (hJacket > 0.5 ? '#e1062c' : '#f1f5f9')

    const torsoTopY = baseY - (56 + (pScale - 0.88) * 34) * hScale
    const shoulderHalfW = (28 + hJitter * 4) * s * pScale
    const waistHalfW = shoulderHalfW * 0.84
    const headRx = 12.5 * s * (0.94 + hHeight * 0.12)
    const headRy = 14.5 * hScale * (0.94 + hHeight * 0.12)
    const neckH = 9 * hScale
    const headCy = torsoTopY - neckH - headRy * 0.78

    // 1. Occasional raised cheering arm(s) & small waving team flag (drawn behind head/shoulders)
    const isCheering = hPose > (extraFlags ? 0.72 : 0.82)
    const hasFlag = extraFlags && hFlag > 0.83
    if (isCheering || hasFlag) {
      const armSide = hasFlag ? hSide : (hPose > 0.9 ? 0 : hSide)
      const sides = armSide === 0 ? [-1, 1] : [armSide]
      for (let k = 0; k < sides.length; k++) {
        const dir = sides[k]
        const sx = cx + dir * (shoulderHalfW * 0.78)
        const sy = torsoTopY + 8 * hScale
        const ex = sx + dir * 10 * s
        const ey = sy - 20 * hScale
        const hx = ex + dir * 4 * s
        const hy = Math.max(12 * hScale, ey - 18 * hScale)

        ctx.strokeStyle = jacketShade
        ctx.lineWidth = 11 * s
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.beginPath()
        ctx.moveTo(sx, sy)
        ctx.lineTo(ex, ey)
        ctx.lineTo(hx, hy)
        ctx.stroke()

        ctx.strokeStyle = jacketCss
        ctx.lineWidth = 8.5 * s
        ctx.beginPath()
        ctx.moveTo(sx, sy)
        ctx.lineTo(ex, ey)
        ctx.stroke()

        ctx.strokeStyle = skinCss
        ctx.lineWidth = 7 * s
        ctx.beginPath()
        ctx.moveTo(ex, ey)
        ctx.lineTo(hx, hy)
        ctx.stroke()

        ctx.fillStyle = skinCss
        ctx.beginPath()
        ctx.arc(hx, hy, 4.6 * s, 0, Math.PI * 2)
        ctx.fill()

        if (hasFlag && k === 0) {
          const poleTopY = Math.max(3 * hScale, hy - 28 * hScale)
          const poleTopX = hx + dir * 5 * s
          ctx.strokeStyle = '#1e293b'
          ctx.lineWidth = 2.6 * s
          ctx.beginPath()
          ctx.moveTo(hx, hy + 2 * hScale)
          ctx.lineTo(poleTopX, poleTopY)
          ctx.stroke()

          ctx.fillStyle = flagCss
          ctx.beginPath()
          ctx.moveTo(poleTopX, poleTopY)
          ctx.lineTo(poleTopX + dir * 22 * s, poleTopY + 4 * hScale)
          ctx.lineTo(poleTopX + dir * 18 * s, poleTopY + 16 * hScale)
          ctx.lineTo(poleTopX, poleTopY + 14 * hScale)
          ctx.closePath()
          ctx.fill()

          ctx.fillStyle = '#f8fafc'
          ctx.fillRect(poleTopX + (dir > 0 ? 4 * s : -14 * s), poleTopY + 7 * hScale, 10 * s, 2.5 * hScale)
        }
      }
    }

    // 2. Curved shoulders & jacket/jersey torso
    ctx.fillStyle = jacketCss
    ctx.beginPath()
    ctx.moveTo(cx - waistHalfW, baseY)
    ctx.lineTo(cx - shoulderHalfW * 0.96, torsoTopY + 18 * hScale)
    ctx.quadraticCurveTo(cx - shoulderHalfW * 0.9, torsoTopY, cx - shoulderHalfW * 0.32, torsoTopY)
    ctx.lineTo(cx + shoulderHalfW * 0.32, torsoTopY)
    ctx.quadraticCurveTo(cx + shoulderHalfW * 0.9, torsoTopY, cx + shoulderHalfW * 0.96, torsoTopY + 18 * hScale)
    ctx.lineTo(cx + waistHalfW, baseY)
    ctx.closePath()
    ctx.fill()

    // Subtle shoulder highlight & side shade for 3D readability
    ctx.fillStyle = jacketHi
    ctx.beginPath()
    ctx.ellipse(cx, torsoTopY + 5 * hScale, shoulderHalfW * 0.72, 4.5 * hScale, 0, Math.PI, 0)
    ctx.fill()

    ctx.fillStyle = jacketShade
    ctx.fillRect(cx - 2 * s, torsoTopY + 12 * hScale, 4 * s, baseY - (torsoTopY + 12 * hScale))

    // Resting arms contour
    ctx.strokeStyle = jacketShade
    ctx.lineWidth = 3 * s
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx - shoulderHalfW * 0.66, torsoTopY + 16 * hScale)
    ctx.lineTo(cx - waistHalfW * 0.72, baseY - 2 * hScale)
    ctx.moveTo(cx + shoulderHalfW * 0.66, torsoTopY + 16 * hScale)
    ctx.lineTo(cx + waistHalfW * 0.72, baseY - 2 * hScale)
    ctx.stroke()

    // Collar V-neck accent
    ctx.fillStyle = jacketShade
    ctx.beginPath()
    ctx.moveTo(cx - 9 * s, torsoTopY)
    ctx.lineTo(cx, torsoTopY + 12 * hScale)
    ctx.lineTo(cx + 9 * s, torsoTopY)
    ctx.closePath()
    ctx.fill()

    // 3. Neck
    ctx.fillStyle = skinShade
    ctx.fillRect(cx - 5.5 * s, torsoTopY - neckH, 11 * s, neckH + 3 * hScale)

    // 4. Rounded head + subtle ears
    ctx.fillStyle = skinCss
    ctx.beginPath()
    ctx.ellipse(cx - headRx * 0.92, headCy + 1.5 * hScale, 2.8 * s, 4.2 * hScale, 0, 0, Math.PI * 2)
    ctx.ellipse(cx + headRx * 0.92, headCy + 1.5 * hScale, 2.8 * s, 4.2 * hScale, 0, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = skinCss
    ctx.beginPath()
    ctx.ellipse(cx, headCy, headRx, headRy, 0, 0, Math.PI * 2)
    ctx.fill()

    // Subtle chin shadow
    ctx.fillStyle = skinShade
    ctx.beginPath()
    ctx.ellipse(cx, headCy + headRy * 0.56, headRx * 0.65, headRy * 0.32, 0, 0, Math.PI)
    ctx.fill()

    // 5. Distinct hair styles / baseball caps / bucket hats
    if (hStyle < 0.28) {
      // Short cropped hair
      ctx.fillStyle = hairCss
      ctx.beginPath()
      ctx.ellipse(cx, headCy - headRy * 0.28, headRx * 1.04, headRy * 0.78, 0, Math.PI, Math.PI * 2)
      ctx.fill()
      ctx.fillRect(cx - headRx * 1.0, headCy - headRy * 0.34, headRx * 0.22, headRy * 0.44)
      ctx.fillRect(cx + headRx * 0.78, headCy - headRy * 0.34, headRx * 0.22, headRy * 0.44)
    } else if (hStyle < 0.52) {
      // Fuller swept hair
      ctx.fillStyle = hairCss
      ctx.beginPath()
      ctx.ellipse(cx, headCy - headRy * 0.22, headRx * 1.15, headRy * 0.92, 0, Math.PI * 0.92, Math.PI * 2.08)
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(cx - headRx * 0.95, headCy + headRy * 0.1, headRx * 0.28, headRy * 0.65, 0.15, 0, Math.PI * 2)
      ctx.ellipse(cx + headRx * 0.95, headCy + headRy * 0.1, headRx * 0.28, headRy * 0.65, -0.15, 0, Math.PI * 2)
      ctx.fill()
    } else if (hStyle < 0.68) {
      // Hair bun / ponytail silhouette
      ctx.fillStyle = hairCss
      ctx.beginPath()
      ctx.ellipse(cx, headCy - headRy * 0.3, headRx * 1.06, headRy * 0.76, 0, Math.PI, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(cx + hSide * headRx * 0.55, headCy - headRy * 0.95, 5.5 * s, 0, Math.PI * 2)
      ctx.fill()
    } else if (hStyle < 0.9) {
      // Baseball cap (team-colored or charcoal) with brim
      const capCss = clusterColor !== null && hHair > 0.3 ? intToCssHex(clusterColor) : '#1e293b'
      const capShade = clusterColor !== null && hHair > 0.3 ? shiftHexColor(clusterColor, -34) : '#0f172a'
      ctx.fillStyle = capCss
      ctx.beginPath()
      ctx.ellipse(cx, headCy - headRy * 0.26, headRx * 1.08, headRy * 0.8, 0, Math.PI, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = capShade
      ctx.beginPath()
      ctx.ellipse(cx + hSide * 4 * s, headCy - headRy * 0.22, headRx * 1.25, 4.2 * hScale, 0, 0, Math.PI * 2)
      ctx.fill()
    } else {
      // Bucket / sun hat
      const hatCss = clusterColor !== null && hHair > 0.5 ? intToCssHex(clusterColor) : '#e2e8f0'
      const hatShade = shiftHexColor(0x94a3b8, -20)
      ctx.fillStyle = hatCss
      ctx.beginPath()
      ctx.ellipse(cx, headCy - headRy * 0.42, headRx * 0.98, headRy * 0.65, 0, Math.PI, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = hatShade
      ctx.beginPath()
      ctx.ellipse(cx, headCy - headRy * 0.22, headRx * 1.48, 4.0 * hScale, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = RepeatWrapping
  tex.wrapT = ClampToEdgeWrapping
  tex.generateMipmaps = true
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  tex.needsUpdate = true
  return tex
}

function buildMergedStripGeometry(quads) {
  const geo = new BufferGeometry()
  const count = quads.length
  const positions = new Float32Array(count * 12)
  const normals = new Float32Array(count * 12)
  const uvs = new Float32Array(count * 8)
  const indices = new Uint32Array(count * 6)

  for (let i = 0; i < count; i++) {
    const q = quads[i]
    const halfW = q.width * 0.5
    const cosY = Math.cos(q.yaw)
    const sinY = Math.sin(q.yaw)
    const sinT = Math.sin(q.tiltX)
    const cosT = Math.cos(q.tiltX)

    // Bottom-left, bottom-right, top-right, top-left in world space
    const vBase = i * 12
    const topOffY = q.height * cosT
    const topOffZ = q.height * sinT

    const lx0 = -halfW
    const lx1 = halfW

    // BL
    positions[vBase + 0] = q.x + lx0 * cosY
    positions[vBase + 1] = q.y
    positions[vBase + 2] = q.z - lx0 * sinY
    // BR
    positions[vBase + 3] = q.x + lx1 * cosY
    positions[vBase + 4] = q.y
    positions[vBase + 5] = q.z - lx1 * sinY
    // TR
    positions[vBase + 6] = q.x + lx1 * cosY + topOffZ * sinY
    positions[vBase + 7] = q.y + topOffY
    positions[vBase + 8] = q.z - lx1 * sinY + topOffZ * cosY
    // TL
    positions[vBase + 9] = q.x + lx0 * cosY + topOffZ * sinY
    positions[vBase + 10] = q.y + topOffY
    positions[vBase + 11] = q.z - lx0 * sinY + topOffZ * cosY

    const nx = sinY * cosT
    const ny = -sinT
    const nz = cosY * cosT
    for (let v = 0; v < 4; v++) {
      normals[vBase + v * 3 + 0] = nx
      normals[vBase + v * 3 + 1] = ny
      normals[vBase + v * 3 + 2] = nz
    }

    const uvBase = i * 8
    uvs[uvBase + 0] = q.u0
    uvs[uvBase + 1] = 0
    uvs[uvBase + 2] = q.u1
    uvs[uvBase + 3] = 0
    uvs[uvBase + 4] = q.u1
    uvs[uvBase + 5] = 1
    uvs[uvBase + 6] = q.u0
    uvs[uvBase + 7] = 1

    const vertIdx = i * 4
    const iBase = i * 6
    indices[iBase + 0] = vertIdx + 0
    indices[iBase + 1] = vertIdx + 1
    indices[iBase + 2] = vertIdx + 2
    indices[iBase + 3] = vertIdx + 0
    indices[iBase + 4] = vertIdx + 2
    indices[iBase + 5] = vertIdx + 3
  }

  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geo.setIndex(Array.from(indices))
  geo.computeBoundingSphere()
  return geo
}

export function createTrackAtmosphere(circuit, options = {}) {
  const group = new Group()
  group.name = 'trackAtmosphere'

  const geometries = []
  const materials = []
  const textures = []

  const trackGeo = (g) => { geometries.push(g); return g }
  const trackMat = (m) => { materials.push(m); return m }
  const trackTex = (t) => { textures.push(t); return t }

  const layout = buildAtmosphereLayout(circuit, options.gridSlots ?? null)
  const dummy = new Object3D()
  const tmpColor = new Color()

  // Shared materials
  const concreteMat = trackMat(new MeshLambertMaterial({ color: 0x3b424d }))
  const darkSteelMat = trackMat(new MeshLambertMaterial({ color: 0x181d25 }))
  const lightSteelMat = trackMat(new MeshLambertMaterial({ color: 0x64748b }))
  // Dark charcoal corrugated grandstand roofs (golden-hour look).
  const roofMat = trackMat(new MeshLambertMaterial({ color: 0x2a323c }))
  const redAccentMat = trackMat(new MeshLambertMaterial({ color: 0xe1062c }))
  const stairMat = trackMat(new MeshLambertMaterial({ color: 0x94a3b8 }))
  const whiteMat = trackMat(new MeshLambertMaterial({ color: 0xf1f5f9 }))

  // Cached sponsor textures
  const sponsorTextures = new Map()
  for (let i = 0; i < FICTIONAL_SPONSORS.length; i++) {
    const name = FICTIONAL_SPONSORS[i]
    sponsorTextures.set(name, trackTex(createSponsorTexture(name)))
  }

  // ---------------------------------------------------------------------------
  // 1. Two-tier main pit grandstand + curved corner stadiums + alpha-cutout crowd strips
  // ---------------------------------------------------------------------------
  const clusterQuads = Array.from({ length: TEAM_FAN_CLUSTERS.length }, () => [])
  const lowQuads = []
  const extraDepthQuads = Array.from({ length: TEAM_FAN_CLUSTERS.length }, () => [])
  const seatBackTransforms = []
  const trussTransforms = []
  const railingBannerTransforms = []
  const wavingFlagTransforms = []
  const flashPositions = []
  const flashSeeds = []

  // Shared unit BoxGeometry + batched grandstand matrices (consolidates ~300 stand meshes -> ~5 InstancedMeshes)
  const unitBoxGeo = trackGeo(new BoxGeometry(1, 1, 1))
  const standConcreteTransforms = []
  const standDarkTransforms = []
  const standStairTransforms = []
  const standRoofTransforms = []
  const standRailTransforms = []
  const standAccentTransforms = []
  const standFlagTransforms = []
  const tierStepDepth = 1.6
  const tierStepHeight = 0.84
  const baseElevation = 0.8
  const tileWorldWidth = CROWD_STRIP_CONFIG.tileWorldWidth
  const stripHeight = CROWD_STRIP_CONFIG.stripHeight

  for (let gsIdx = 0; gsIdx < layout.grandstands.length; gsIdx++) {
    const gs = layout.grandstands[gsIdx]
    const lowerDepth = gs.tiers * tierStepDepth
    const lowerHeight = baseElevation + gs.tiers * tierStepHeight
    const upperTiers = gs.twoTier ? gs.upperTiers : 0
    const upperHeight = upperTiers * tierStepHeight
    const totalHeight = gs.twoTier ? lowerHeight + 2.4 + upperHeight : lowerHeight

    const cosY = Math.cos(gs.yaw)
    const sinY = Math.sin(gs.yaw)
    const pushStandPart = (list, lx, ly, lz, sx, sy, sz, rx = 0, color = 0xffffff) => {
      list.push({
        x: gs.x + lx * cosY + lz * sinY,
        y: ly,
        z: gs.z - lx * sinY + lz * cosY,
        rx,
        ry: gs.yaw,
        sx,
        sy,
        sz,
        color,
      })
    }
    const aisleOffsets = gs.width > 30 ? [-10, 0, 10] : [-5.5, 5.5]

    // Build horizontal seating bays between stair aisles
    const bays = []
    const halfW = gs.width * 0.5 - 0.5
    const aisleHalfW = 0.72
    let cursorX = -halfW
    for (let a = 0; a < aisleOffsets.length; a++) {
      const aLeft = aisleOffsets[a] - aisleHalfW
      if (aLeft - cursorX > 1.2) {
        bays.push({ x0: cursorX, x1: aLeft, sectionIdx: a })
      }
      cursorX = aisleOffsets[a] + aisleHalfW
    }
    if (halfW - cursorX > 1.2) {
      bays.push({ x0: cursorX, x1: halfW, sectionIdx: aisleOffsets.length })
    }

    // Back wall spanning full height
    pushStandPart(standConcreteTransforms, 0, (totalHeight + 3.2) * 0.5, -lowerDepth * 0.5 - 0.35, gs.width, totalHeight + 3.2, 0.75)

    const addSeatingRows = (tierCount, startElev, zStartOffset, blockIdxBase) => {
      for (let t = 0; t < tierCount; t++) {
        const y = startElev + (t + 1) * tierStepHeight
        const z = zStartOffset - (t + 0.5) * tierStepDepth
        pushStandPart(
          t % 2 === 0 ? standConcreteTransforms : standDarkTransforms,
          0, y - tierStepHeight * 0.5, z,
          gs.width, tierStepHeight, tierStepDepth
        )

        for (let b = 0; b < bays.length; b++) {
          const bay = bays[b]
          const segW = bay.x1 - bay.x0
          const midX = (bay.x0 + bay.x1) * 0.5
          const clusterIdx = ((gs.isMain ? gs.clusterIndex + bay.sectionIdx : gs.clusterIndex) % TEAM_FAN_CLUSTERS.length + TEAM_FAN_CLUSTERS.length) % TEAM_FAN_CLUSTERS.length
          const clusterColor = TEAM_FAN_CLUSTERS[clusterIdx].color

          const rowSeed = gsIdx * 500 + blockIdxBase * 120 + t * 23 + b * 7
          const hOffset = deterministicHash(rowSeed + 11)
          const hStagger = deterministicHash(rowSeed + 29)
          const hTilt = deterministicHash(rowSeed + 43)

          // Colored plastic stadium seat-back row nudged behind/lower than crowd strip planes
          const seatZ = z + SEAT_BACK_OFFSET.zDelta
          seatBackTransforms.push({
            x: gs.x + midX * cosY + seatZ * sinY,
            y: y + SEAT_BACK_OFFSET.yOffset,
            z: gs.z - midX * sinY + seatZ * cosY,
            yaw: gs.yaw,
            width: segW - 0.14,
            color: clusterColor,
          })

          // Primary alpha-cutout crowd billboard strip facing track with decorrelated row UV offset
          const stripZ = z + 0.08 + (hStagger - 0.5) * 0.18
          const wx = gs.x + midX * cosY + stripZ * sinY
          const wz = gs.z - midX * sinY + stripZ * cosY
          const u0 = computeCrowdRowUvOffset(gsIdx, blockIdxBase, t, b, hOffset)
          const u1 = u0 + segW / tileWorldWidth
          const quad = {
            x: wx,
            y: y - 0.04,
            z: wz,
            yaw: gs.yaw,
            tiltX: -0.06 - hTilt * 0.08,
            width: segW,
            height: stripHeight * (0.94 + hTilt * 0.1),
            u0,
            u1,
          }
          clusterQuads[clusterIdx].push(quad)
          lowQuads.push(quad)

          // Seed pooled waving hand flags sticking up above crowd rows
          const flagCountInBay = Math.max(1, Math.floor(segW / 4.2))
          for (let f = 0; f < flagCountInBay; f++) {
            const fSeed = deterministicHash(rowSeed * 3.1 + f * 19.7)
            if (fSeed < 0.42) continue
            const fx = bay.x0 + ((f + 0.25 + fSeed * 0.5) / flagCountInBay) * segW
            const fz = stripZ - 0.06
            wavingFlagTransforms.push({
              x: gs.x + fx * cosY + fz * sinY,
              y: y + stripHeight * 0.92,
              z: gs.z - fx * sinY + fz * cosY,
              yaw: gs.yaw + (fSeed - 0.5) * 0.45,
              scale: 0.78 + fSeed * 0.42,
              color: clusterColor,
            })
          }

          // Seed pooled phone-camera flash sparkles inside the crowd (tiny additive points)
          const flashCountInBay = Math.max(1, Math.floor(segW / 3.8))
          for (let fl = 0; fl < flashCountInBay; fl++) {
            const flSeed = deterministicHash(rowSeed * 5.3 + fl * 41.2)
            const flx = bay.x0 + ((fl + 0.15 + flSeed * 0.7) / flashCountInBay) * segW
            const flz = stripZ + 0.22
            flashPositions.push(
              gs.x + flx * cosY + flz * sinY,
              y + 0.62 + flSeed * 0.62,
              gs.z - flx * sinY + flz * cosY
            )
            flashSeeds.push(flSeed)
          }

          // Extra staggered rear depth/cheering strip on main pit grandstands (high/ultra)
          if (gs.isMain) {
            const depthZ = z - 0.36 + (hTilt - 0.5) * 0.12
            const dQuad = {
              x: gs.x + midX * cosY + depthZ * sinY,
              y: y + 0.16,
              z: gs.z - midX * sinY + depthZ * cosY,
              yaw: gs.yaw,
              tiltX: -0.04 - hStagger * 0.06,
              width: segW,
              height: stripHeight * 0.96,
              u0: u0 + 0.37,
              u1: u0 + 0.37 + segW / tileWorldWidth,
            }
            extraDepthQuads[clusterIdx].push(dQuad)
          }
        }
      }
    }

    // Lower deck solid base block + seating tiers
    pushStandPart(standConcreteTransforms, 0, baseElevation * 0.5, 0, gs.width, baseElevation, lowerDepth)
    addSeatingRows(gs.tiers, baseElevation, lowerDepth * 0.5, 0)

    // Upper concourse balcony & second tier (main pit grandstand)
    if (gs.twoTier && upperTiers > 0) {
      const upperDeckY = lowerHeight + 2.2
      const upperDeckDepth = upperTiers * tierStepDepth + 1.2
      pushStandPart(standDarkTransforms, 0, upperDeckY - 0.28, -lowerDepth * 0.5 + upperDeckDepth * 0.5, gs.width + 0.8, 0.55, upperDeckDepth)
      pushStandPart(standAccentTransforms, 0, upperDeckY - 0.22, -lowerDepth * 0.5 + upperDeckDepth + 0.08, gs.width + 0.9, 0.52, 0.32, 0, gs.accentColor)
      addSeatingRows(upperTiers, upperDeckY, -lowerDepth * 0.5 + upperTiers * tierStepDepth, 1)
    }

    // Stair aisles
    const aisleLen = Math.hypot(lowerDepth, gs.tiers * tierStepHeight)
    const aisleAngle = Math.atan2(gs.tiers * tierStepHeight, lowerDepth)
    for (let a = 0; a < aisleOffsets.length; a++) {
      pushStandPart(standStairTransforms, aisleOffsets[a], baseElevation + gs.tiers * tierStepHeight * 0.5 + 0.12, 0, 1.05, 0.2, aisleLen, aisleAngle)
    }

    // Cantilevered overhanging roof + motorsport accent fascia
    pushStandPart(standRoofTransforms, 0, totalHeight + 3.3, 1.1, gs.width + 1.6, 0.5, lowerDepth + 3.8, 0.08)
    pushStandPart(standAccentTransforms, 0, totalHeight + 2.85, lowerDepth * 0.5 + 2.75, gs.width + 1.7, 0.72, 0.38, 0, gs.accentColor)

    // Roof-edge flags along the front roof edge.
    const flagCount = Math.max(2, Math.floor(gs.width / 14))
    for (let f = 0; f < flagCount; f++) {
      const lx = -gs.width * 0.5 + ((f + 0.5) / flagCount) * gs.width
      standFlagTransforms.push({
        x: gs.x + lx * cosY + (lowerDepth * 0.5 + 2.95) * sinY,
        y: totalHeight + 3.55,
        z: gs.z - lx * sinY + (lowerDepth * 0.5 + 2.95) * cosY,
        yaw: gs.yaw,
        color: gs.accentColor ?? 0xf1f5f9,
      })
    }

    // Front safety railing bar + hanging banner slots along main & corner grandstands
    pushStandPart(standRailTransforms, 0, baseElevation + 0.9, lowerDepth * 0.5, gs.width, 0.2, 0.2)

    const bannerSlots = Math.max(1, Math.floor(gs.width / 10.5))
    const bannerW = Math.min(9.2, (gs.width - 1.2) / bannerSlots - 0.5)
    for (let bi = 0; bi < bannerSlots; bi++) {
      const bx = -gs.width * 0.5 + ((bi + 0.5) / bannerSlots) * gs.width
      const bz = lowerDepth * 0.5 + 0.16
      railingBannerTransforms.push({
        x: gs.x + bx * cosY + bz * sinY,
        y: baseElevation + 0.36,
        z: gs.z - bx * sinY + bz * cosY,
        yaw: gs.yaw,
        width: bannerW,
        height: 0.96,
        bannerIdx: (gsIdx + bi) % RAILING_BANNERS.length,
      })
    }

    // Record steel support trusses for single InstancedMesh
    const pillarCount = Math.max(3, Math.floor(gs.width / 8.5))
    for (let p = 0; p < pillarCount; p++) {
      const lx = -gs.width * 0.46 + (p / (pillarCount - 1)) * (gs.width * 0.92)
      const lz = -lowerDepth * 0.45
      trussTransforms.push({
        x: gs.x + lx * cosY + lz * sinY,
        y: (totalHeight + 3.2) * 0.5,
        z: gs.z - lx * sinY + lz * cosY,
        h: totalHeight + 3.2,
        yaw: gs.yaw,
      })
    }
  }

  const buildStandBatch = (transforms, mat, useColor = false) => {
    if (transforms.length === 0) return
    const im = new InstancedMesh(unitBoxGeo, mat, transforms.length)
    for (let i = 0; i < transforms.length; i++) {
      const tr = transforms[i]
      dummy.position.set(tr.x, tr.y, tr.z)
      dummy.rotation.order = 'YXZ'
      dummy.rotation.set(tr.rx, tr.ry, 0)
      dummy.scale.set(tr.sx, tr.sy, tr.sz)
      dummy.updateMatrix()
      im.setMatrixAt(i, dummy.matrix)
      if (useColor) {
        tmpColor.setHex(tr.color)
        im.setColorAt(i, tmpColor)
      }
    }
    dummy.rotation.order = 'XYZ'
    im.count = transforms.length
    im.instanceMatrix.needsUpdate = true
    if (useColor && im.instanceColor) im.instanceColor.needsUpdate = true
    group.add(im)
  }
  const standAccentMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
  buildStandBatch(standConcreteTransforms, concreteMat)
  buildStandBatch(standDarkTransforms, darkSteelMat)
  buildStandBatch(standStairTransforms, stairMat)
  buildStandBatch(standRoofTransforms, roofMat)
  buildStandBatch(standRailTransforms, lightSteelMat)
  buildStandBatch(standAccentTransforms, standAccentMat, true)

  // Roof-edge flags (one draw call).
  const flagGeo = trackGeo(new PlaneGeometry(0.55, 0.75))
  const flagMat = trackMat(new MeshBasicMaterial({ color: 0xffffff, vertexColors: true }))
  buildStandBatch(standFlagTransforms, flagMat, true)

  // Instanced steel support trusses
  const trussGeo = trackGeo(new BoxGeometry(0.45, 1, 0.55))
  const trusses = new InstancedMesh(trussGeo, lightSteelMat, Math.max(1, trussTransforms.length))
  for (let i = 0; i < trussTransforms.length; i++) {
    const tr = trussTransforms[i]
    dummy.position.set(tr.x, tr.y, tr.z)
    dummy.rotation.set(0, tr.yaw, 0)
    dummy.scale.set(1, tr.h, 1)
    dummy.updateMatrix()
    trusses.setMatrixAt(i, dummy.matrix)
  }
  trusses.count = trussTransforms.length
  trusses.instanceMatrix.needsUpdate = true
  group.add(trusses)

  // Colored plastic stadium seat-back rows (1 InstancedMesh draw call)
  const seatBackGeo = trackGeo(new BoxGeometry(1, SEAT_BACK_OFFSET.height, SEAT_BACK_OFFSET.depth))
  const seatBackMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
  const seatBackMesh = new InstancedMesh(seatBackGeo, seatBackMat, Math.max(1, seatBackTransforms.length))
  for (let i = 0; i < seatBackTransforms.length; i++) {
    const sb = seatBackTransforms[i]
    dummy.position.set(sb.x, sb.y, sb.z)
    dummy.rotation.set(SEAT_BACK_OFFSET.tiltX, sb.yaw, 0)
    dummy.scale.set(sb.width, 1, 1)
    dummy.updateMatrix()
    seatBackMesh.setMatrixAt(i, dummy.matrix)
    tmpColor.setHex(sb.color)
    seatBackMesh.setColorAt(i, tmpColor)
  }
  seatBackMesh.count = seatBackTransforms.length
  seatBackMesh.instanceMatrix.needsUpdate = true
  if (seatBackMesh.instanceColor) seatBackMesh.instanceColor.needsUpdate = true
  group.add(seatBackMesh)

  // Shared GPU crowd animation uniforms (single uTime uniform drives crowd bounce, sway, flags, and flashes)
  const crowdUniforms = {
    uTime: { value: 0 },
    uBounceAmp: { value: 0 },
    uSwayAmp: { value: 0 },
    uWaveFreq: { value: 0.16 },
    uFlashActive: { value: 0 },
  }

  // Procedural alpha-cutout crowd billboard strips:
  // - low tier: 1 draw call (512x128 neutral strip, static)
  // - medium/high/ultra: 5 cluster draw calls (1024x128, GPU bounce/sway) + staggered rear depth layer
  const crowdClusterGroup = new Group()
  const crowdDepthGroup = new Group()
  const crowdLowGroup = new Group()

  const clusterMats = []
  let crowdLowMat = null
  let crowdClusterBuilt = false
  let crowdLowBuilt = false

  const applyCrowdShader = (mat) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = crowdUniforms.uTime
      shader.uniforms.uBounceAmp = crowdUniforms.uBounceAmp
      shader.uniforms.uSwayAmp = crowdUniforms.uSwayAmp
      shader.uniforms.uWaveFreq = crowdUniforms.uWaveFreq
      shader.vertexShader =
        'uniform float uTime;\nuniform float uBounceAmp;\nuniform float uSwayAmp;\nuniform float uWaveFreq;\n' +
        shader.vertexShader
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if (uBounceAmp > 0.0001) {
          float phase = position.x * uWaveFreq + position.z * 0.07 + uv.x * 2.1;
          float wave = sin(uTime * 3.2 + phase);
          float bounce = max(0.0, wave) * uBounceAmp;
          float sway = sin(uTime * 1.9 + phase * 0.7) * uSwayAmp;
          float hWeight = clamp(uv.y, 0.0, 1.0);
          transformed.y += bounce * hWeight;
          transformed.x += sway * hWeight * hWeight;
        }`
      )
    }
    mat.customProgramCacheKey = () => 'apex-crowd-strip-anim-v1'
  }

  const ensureHighCrowdStrips = () => {
    if (crowdClusterBuilt) return
    crowdClusterBuilt = true
    const highCfg = CROWD_STRIP_CONFIG.medium
    for (let c = 0; c < TEAM_FAN_CLUSTERS.length; c++) {
      const tex = trackTex(createCrowdStripTexture({
        width: highCfg.width,
        height: highCfg.height,
        clusterColor: TEAM_FAN_CLUSTERS[c].color,
        seed: 11 + c * 17,
        spectatorCount: CROWD_STRIP_CONFIG.spectatorCount,
        extraFlags: highCfg.extraFlags,
      }))
      const mat = trackMat(new MeshLambertMaterial({
        map: tex,
        alphaTest: CROWD_STRIP_CONFIG.alphaTest,
        side: DoubleSide,
        transparent: false,
      }))
      applyCrowdShader(mat)
      clusterMats.push(mat)

      if (clusterQuads[c].length > 0) {
        const geo = trackGeo(buildMergedStripGeometry(clusterQuads[c]))
        const mesh = new Mesh(geo, mat)
        crowdClusterGroup.add(mesh)
      }
      if (extraDepthQuads[c].length > 0) {
        const dGeo = trackGeo(buildMergedStripGeometry(extraDepthQuads[c]))
        const dMesh = new Mesh(dGeo, mat)
        crowdDepthGroup.add(dMesh)
      }
    }
  }

  const ensureLowCrowdStrip = () => {
    if (crowdLowBuilt) return
    crowdLowBuilt = true
    const lowCfg = CROWD_STRIP_CONFIG.low
    const tex = trackTex(createCrowdStripTexture({
      width: lowCfg.width,
      height: lowCfg.height,
      clusterColor: null,
      seed: 99,
      spectatorCount: CROWD_STRIP_CONFIG.spectatorCount,
      extraFlags: lowCfg.extraFlags,
    }))
    crowdLowMat = trackMat(new MeshLambertMaterial({
      map: tex,
      alphaTest: CROWD_STRIP_CONFIG.alphaTest,
      side: DoubleSide,
      transparent: false,
    }))
    if (lowQuads.length > 0) {
      const geo = trackGeo(buildMergedStripGeometry(lowQuads))
      const mesh = new Mesh(geo, crowdLowMat)
      crowdLowGroup.add(mesh)
    }
  }

  group.add(crowdLowGroup, crowdClusterGroup, crowdDepthGroup)

  // Hanging grandstand railing banners (CanvasTexture, fictional teams, medium+ lazy init)
  const railingBannerGroup = new Group()
  let railingBannersBuilt = false
  const ensureRailingBanners = () => {
    if (railingBannersBuilt) return
    railingBannersBuilt = true
    const railingBannerGeo = trackGeo(new PlaneGeometry(1, 1))
    const railingBannerTexs = RAILING_BANNERS.map((info) => trackTex(createRailingBannerTexture(info)))
    const railingBannerMats = railingBannerTexs.map((tex) =>
      trackMat(new MeshBasicMaterial({ map: tex, side: DoubleSide }))
    )
    const bannersByIdx = Array.from({ length: RAILING_BANNERS.length }, () => [])
    for (let i = 0; i < railingBannerTransforms.length; i++) {
      bannersByIdx[railingBannerTransforms[i].bannerIdx].push(railingBannerTransforms[i])
    }
    for (let bi = 0; bi < bannersByIdx.length; bi++) {
      const list = bannersByIdx[bi]
      if (list.length === 0) continue
      const im = new InstancedMesh(railingBannerGeo, railingBannerMats[bi], list.length)
      for (let i = 0; i < list.length; i++) {
        const b = list[i]
        dummy.position.set(b.x, b.y, b.z)
        dummy.rotation.set(0, b.yaw, 0)
        dummy.scale.set(b.width, b.height, 1)
        dummy.updateMatrix()
        im.setMatrixAt(i, dummy.matrix)
      }
      im.count = list.length
      im.instanceMatrix.needsUpdate = true
      railingBannerGroup.add(im)
    }
  }
  group.add(railingBannerGroup)

  // Instanced waving hand flags with lightweight vertex-shader wind ripple (medium+ lazy init, off on low)
  const wavingFlagGroup = new Group()
  let wavingFlagsBuilt = false
  let handFlagPoles = null
  let handFlagCloths = null
  const ensureWavingFlags = () => {
    if (wavingFlagsBuilt) return
    wavingFlagsBuilt = true
    const handFlagPoleGeo = trackGeo(new CylinderGeometry(0.02, 0.02, 0.85, 4))
    const handFlagClothGeo = trackGeo(new PlaneGeometry(0.68, 0.42, 4, 1))
    handFlagClothGeo.translate(0.34, 0.24, 0)
    const handFlagClothMat = trackMat(new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide }))
    handFlagClothMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = crowdUniforms.uTime
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      float fEdge = clamp(position.x / 0.68, 0.0, 1.0);
      float fPhase = uTime * 5.6;
      #ifdef USE_INSTANCING
        fPhase += instanceMatrix[3].x * 0.23 + instanceMatrix[3].z * 0.19;
      #endif
      transformed.z += sin(fPhase - fEdge * 3.4) * 0.12 * fEdge;
      transformed.y += cos(fPhase * 0.8 - fEdge * 2.1) * 0.045 * fEdge;`
      )
    }
    handFlagClothMat.customProgramCacheKey = () => 'apex-crowd-flag-ripple-v1'
    handFlagPoles = new InstancedMesh(handFlagPoleGeo, darkSteelMat, Math.max(1, wavingFlagTransforms.length))
    handFlagCloths = new InstancedMesh(handFlagClothGeo, handFlagClothMat, Math.max(1, wavingFlagTransforms.length))
    for (let i = 0; i < wavingFlagTransforms.length; i++) {
      const wf = wavingFlagTransforms[i]
      dummy.position.set(wf.x, wf.y, wf.z)
      dummy.rotation.set(0, wf.yaw, -0.08)
      dummy.scale.set(wf.scale, wf.scale, wf.scale)
      dummy.updateMatrix()
      handFlagPoles.setMatrixAt(i, dummy.matrix)
      handFlagCloths.setMatrixAt(i, dummy.matrix)
      tmpColor.setHex(wf.color)
      handFlagCloths.setColorAt(i, tmpColor)
    }
    handFlagPoles.count = wavingFlagTransforms.length
    handFlagCloths.count = wavingFlagTransforms.length
    handFlagPoles.instanceMatrix.needsUpdate = true
    handFlagCloths.instanceMatrix.needsUpdate = true
    if (handFlagCloths.instanceColor) handFlagCloths.instanceColor.needsUpdate = true
    wavingFlagGroup.add(handFlagPoles, handFlagCloths)
  }
  group.add(wavingFlagGroup)

  // Pooled phone-camera flash sparkles inside the crowd (1 Points draw call, zero dynamic lights, medium+ lazy init)
  let flashBuilt = false
  let flashGeo = null
  let flashPoints = null
  const ensureCameraFlashes = () => {
    if (flashBuilt) return
    flashBuilt = true
    flashGeo = trackGeo(new BufferGeometry())
    flashGeo.setAttribute('position', new Float32BufferAttribute(flashPositions, 3))
    flashGeo.setAttribute('aSeed', new Float32BufferAttribute(flashSeeds, 1))
    const flashMat = trackMat(new ShaderMaterial({
      uniforms: {
        uTime: crowdUniforms.uTime,
        uActive: crowdUniforms.uFlashActive,
      },
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        uniform float uActive;
        varying float vAlpha;
        void main() {
          float rate = 0.28 + aSeed * 0.42;
          float cycle = fract(uTime * rate + aSeed * 17.3);
          float pulse = smoothstep(0.0, 0.025, cycle) * (1.0 - smoothstep(0.025, 0.11, cycle));
          vAlpha = pulse * uActive;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float size = (vAlpha > 0.02) ? clamp(360.0 / max(8.0, -mvPosition.z), 3.0, 14.0) : 0.0;
          gl_PointSize = size;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          if (vAlpha < 0.02) discard;
          vec2 c = gl_PointCoord - vec2(0.5);
          float d = length(c);
          if (d > 0.5) discard;
          float core = pow(1.0 - d * 2.0, 2.2);
          gl_FragColor = vec4(1.0, 0.99, 0.94, core * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }))
    flashPoints = new Points(flashGeo, flashMat)
    flashPoints.frustumCulled = false
    group.add(flashPoints)
  }

  // Subtle 2D drifting team-colored flare smoke wisps behind 1-2 outer corner stadium sections (high/ultra lazy init)
  const smokeGroup = new Group()
  const smokePuffs = []
  let smokeBuilt = false
  const ensureFlareSmoke = () => {
    if (smokeBuilt) return
    smokeBuilt = true
    const smokeTex = trackTex(createSmokePuffTexture())
    const smokeSections = selectFlareSmokeSections(layout.grandstands, 2)
    const maxSmokePuffs = 14
    for (let i = 0; i < maxSmokePuffs; i++) {
      const sec = smokeSections[i % Math.max(1, smokeSections.length)]
      if (!sec) break
      const mat = trackMat(new SpriteMaterial({
        map: smokeTex,
        color: sec.accentColor,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: NormalBlending,
      }))
      const sprite = new Sprite(mat)
      const cosS = Math.cos(sec.yaw)
      const sinS = Math.sin(sec.yaw)
      const backDist = sec.depth * 0.5 + 3.2
      const spreadX = (deterministicHash(i * 23.1 + 7) - 0.5) * 8.0
      const baseX = sec.x + spreadX * cosS - backDist * sinS
      const baseZ = sec.z - spreadX * sinS - backDist * cosS
      const baseY = 5.4
      sprite.position.set(baseX, baseY, baseZ)
      sprite.scale.set(5.5, 5.5, 1)
      smokeGroup.add(sprite)
      smokePuffs.push({
        sprite,
        mat,
        baseX,
        baseY,
        baseZ,
        phase: deterministicHash(i * 11.7 + 3),
        speed: 0.14 + deterministicHash(i * 5.9 + 1) * 0.1,
        driftX: (deterministicHash(i * 3.7 + 9) - 0.3) * 4.5,
        driftZ: (deterministicHash(i * 7.3 + 4) - 0.5) * 2.5,
      })
    }
  }
  group.add(smokeGroup)

  let crowdAnimActive = false
  let smokeActiveCount = 0

  const applyCrowdQuality = (tier) => {
    const stripCfg = getCrowdStripConfig(tier)
    const fx = getCrowdEffectsConfig(tier)
    if (stripCfg.clustered) {
      ensureHighCrowdStrips()
      crowdClusterGroup.visible = true
      crowdDepthGroup.visible = stripCfg.extraDepth
      crowdLowGroup.visible = false
    } else {
      ensureLowCrowdStrip()
      crowdLowGroup.visible = true
      crowdClusterGroup.visible = false
      crowdDepthGroup.visible = false
    }

    crowdAnimActive = fx.animateCrowd
    crowdUniforms.uBounceAmp.value = fx.bounceAmp
    crowdUniforms.uSwayAmp.value = fx.swayAmp
    crowdUniforms.uWaveFreq.value = fx.waveFreq
    crowdUniforms.uFlashActive.value = fx.cameraFlashes ? 1.0 : 0.0

    if (fx.railingBanners) ensureRailingBanners()
    railingBannerGroup.visible = fx.railingBanners

    if (fx.wavingFlags) ensureWavingFlags()
    wavingFlagGroup.visible = fx.wavingFlags
    if (handFlagPoles && handFlagCloths) {
      const activeFlags = fx.wavingFlags
        ? Math.max(0, Math.round(wavingFlagTransforms.length * fx.flagScale))
        : 0
      handFlagPoles.count = activeFlags
      handFlagCloths.count = activeFlags
    }

    if (fx.cameraFlashes) ensureCameraFlashes()
    if (flashPoints && flashGeo) {
      flashPoints.visible = fx.cameraFlashes
      const maxFlashes = Math.floor(flashPositions.length / 3)
      flashGeo.setDrawRange(0, fx.cameraFlashes ? Math.round(maxFlashes * fx.flashScale) : 0)
    }

    if (fx.flareSmoke) ensureFlareSmoke()
    smokeGroup.visible = fx.flareSmoke
    smokeActiveCount = fx.flareSmoke ? Math.min(smokePuffs.length, fx.smokeCount) : 0
    for (let i = 0; i < smokePuffs.length; i++) {
      smokePuffs[i].sprite.visible = i < smokeActiveCount
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Grade 1 pit building (10 team bays, glass hospitality, rooftop parapet, timing tower, speed sign)
  // ---------------------------------------------------------------------------
  const { building, pitWall, timingTower, canopyTents, pitExitLine, pitSpeedSign } = layout.pitComplex
  const pitGroup = new Group()
  pitGroup.position.set(building.x, 0, building.z)
  pitGroup.rotation.y = building.yaw

  // Main building body (multi-story Pit Garage + VIP Paddock complex)
  const pitBodyGeo = trackGeo(new BoxGeometry(building.length, building.height, building.depth))
  const pitBody = new Mesh(pitBodyGeo, darkSteelMat)
  pitBody.position.set(0, building.height * 0.5, 0)
  pitGroup.add(pitBody)

  // Open rolling shutters on the pit-garage front face, one per team bay.
  const baySeg = building.length / TEAM_GARAGE_BAYS.length
  const shutterGeo = trackGeo(new BoxGeometry(Math.max(0.4, baySeg - 0.6), building.height * 0.5, 0.05))
  const shutterTex = trackTex(createRollingShutterTexture())
  const shutterMat = trackMat(new MeshBasicMaterial({ map: shutterTex }))
  const shutters = new InstancedMesh(shutterGeo, shutterMat, TEAM_GARAGE_BAYS.length)
  for (let i = 0; i < TEAM_GARAGE_BAYS.length; i++) {
    const lx = -building.length * 0.5 + (i + 0.5) * baySeg
    dummy.position.set(lx, building.height * 0.28, building.depth * 0.5 + 0.06)
    dummy.rotation.set(0, 0, 0)
    dummy.updateMatrix()
    shutters.setMatrixAt(i, dummy.matrix)
  }
  shutters.count = TEAM_GARAGE_BAYS.length
  shutters.instanceMatrix.needsUpdate = true
  pitGroup.add(shutters)

  // Upper hospitality terrace deck & awning overhang
  const pitDeckGeo = trackGeo(new BoxGeometry(building.length + 1.4, 0.42, 3.6))
  const pitDeck = new Mesh(pitDeckGeo, concreteMat)
  pitDeck.position.set(0, 5.2, building.depth * 0.5 + 1.7)
  pitGroup.add(pitDeck)

  const pitAwningGeo = trackGeo(new BoxGeometry(building.length + 1.2, 0.28, 3.8))
  const pitAwning = new Mesh(pitAwningGeo, redAccentMat)
  pitAwning.position.set(0, 4.95, building.depth * 0.5 + 1.8)
  pitAwning.rotation.x = 0.08
  pitGroup.add(pitAwning)

  // Cantilevered upper-deck roof overhang
  const pitRoofGeo = trackGeo(new BoxGeometry(building.length + 2.2, 0.65, building.depth + 3.0))
  const pitRoof = new Mesh(pitRoofGeo, roofMat)
  pitRoof.position.set(0, building.height + 0.32, 0.9)
  pitGroup.add(pitRoof)

  // Rooftop parapet accent trim + antennas
  const parapetGeo = trackGeo(new BoxGeometry(building.length + 2.3, 0.58, 0.35))
  const parapet = new Mesh(parapetGeo, redAccentMat)
  parapet.position.set(0, building.height + 0.85, building.depth * 0.5 + 2.25)
  pitGroup.add(parapet)

  const pitAntennaGeo = trackGeo(new CylinderGeometry(0.05, 0.1, 4.2, 5))
  const pitAntennas = new InstancedMesh(pitAntennaGeo, lightSteelMat, 4)
  for (let i = 0; i < 4; i++) {
    dummy.position.set(-building.length * 0.36 + i * (building.length * 0.24), building.height + 2.75, -building.depth * 0.25)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    pitAntennas.setMatrixAt(i, dummy.matrix)
  }
  pitAntennas.instanceMatrix.needsUpdate = true
  pitGroup.add(pitAntennas)

  // Fictional rooftop/fascia signs: APEX CIRCUIT, PADDOCK CLUB, RACE CONTROL
  const signConfigs = [
    { title: 'APEX CIRCUIT', sub: 'GRADE 1 INTERNATIONAL', accent: '#e1062c', x: -building.length * 0.28, w: 17.5, h: 2.3, y: building.height + 2.1 },
    { title: 'PADDOCK CLUB', sub: 'VIP HOSPITALITY TERRACE', accent: '#f59e0b', x: 0, w: 19.0, h: 2.5, y: building.height + 2.2 },
    { title: 'RACE CONTROL', sub: 'TIMING & TELEMETRY', accent: '#16c784', x: building.length * 0.28, w: 17.5, h: 2.3, y: building.height + 2.1 },
  ]
  const pitSignGeo = trackGeo(new PlaneGeometry(1, 1))
  for (let i = 0; i < signConfigs.length; i++) {
    const sc = signConfigs[i]
    const sTex = trackTex(createVipSignTexture(sc.title, sc.sub, sc.accent))
    const sMat = trackMat(new MeshBasicMaterial({ map: sTex, side: DoubleSide }))
    const sMesh = new Mesh(pitSignGeo, sMat)
    sMesh.scale.set(sc.w, sc.h, 1)
    sMesh.position.set(sc.x, sc.y, building.depth * 0.5 + 2.15)
    pitGroup.add(sMesh)
  }

  // Upper-deck hospitality glass suites (gated on medium+ for mobile perf)
  const glassBandMat = trackMat(new MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x1e3a5f,
    emissiveIntensity: 0.45,
    metalness: 0.72,
    roughness: 0.14,
  }))
  const glassBandGeo = trackGeo(new BoxGeometry(building.length - 1.6, 2.7, 0.24))
  const glassBand = new Mesh(glassBandGeo, glassBandMat)
  glassBand.position.set(0, building.height - 2.0, building.depth * 0.5 + 0.14)
  pitGroup.add(glassBand)

  // 10 fictional team-colored garage bays along front facade (1 draw call via 2x5 texture atlas? keep 10 or batch; wait - check draw calls!)
  const bayCount = Math.min(building.bays, TEAM_GARAGE_BAYS.length)
  const bayWidth = (building.length - 3.6) / bayCount
  const bayGeo = trackGeo(new PlaneGeometry(bayWidth - 0.55, 4.4))
  for (let b = 0; b < bayCount; b++) {
    const tex = trackTex(createGarageBayTexture(TEAM_GARAGE_BAYS[b]))
    const mat = trackMat(new MeshBasicMaterial({ map: tex }))
    const bay = new Mesh(bayGeo, mat)
    const lx = -building.length * 0.5 + 1.8 + bayWidth * (b + 0.5)
    bay.position.set(lx, 2.25, building.depth * 0.5 + 0.16)
    pitGroup.add(bay)
  }
  group.add(pitGroup)

  // Pit wall
  const pitWallGeo = trackGeo(new BoxGeometry(pitWall.thickness, pitWall.height, pitWall.length))
  const pitWallMesh = new Mesh(pitWallGeo, concreteMat)
  pitWallMesh.position.set(pitWall.x, pitWall.height * 0.5, pitWall.z)
  pitWallMesh.rotation.y = pitWall.yaw
  group.add(pitWallMesh)

  // Race-control timing tower with telemetry mast
  const towerGroup = new Group()
  towerGroup.position.set(timingTower.x, 0, timingTower.z)
  towerGroup.rotation.y = timingTower.yaw
  const towerBodyGeo = trackGeo(new BoxGeometry(timingTower.width, timingTower.height, timingTower.depth))
  const towerTex = trackTex(createTowerTexture())
  const towerFrontMat = trackMat(new MeshBasicMaterial({ map: towerTex }))
  const towerMaterials = [darkSteelMat, darkSteelMat, roofMat, darkSteelMat, towerFrontMat, towerFrontMat]
  const towerMesh = new Mesh(towerBodyGeo, towerMaterials)
  towerMesh.position.set(0, timingTower.height * 0.5, 0)
  towerGroup.add(towerMesh)
  const towerCapGeo = trackGeo(new BoxGeometry(timingTower.width + 1.4, 0.75, timingTower.depth + 1.4))
  const towerCap = new Mesh(towerCapGeo, redAccentMat)
  towerCap.position.set(0, timingTower.height + 0.38, 0)
  towerGroup.add(towerCap)
  const mastGeo = trackGeo(new CylinderGeometry(0.08, 0.14, timingTower.mastHeight, 6))
  const mast = new Mesh(mastGeo, lightSteelMat)
  mast.position.set(0, timingTower.height + 0.75 + timingTower.mastHeight * 0.5, 0)
  towerGroup.add(mast)
  group.add(towerGroup)

  // Paddock canopy tents (instanced roofs + legs)
  const canopyGroup = new Group()
  if (canopyTents.length > 0) {
    const tentRoofGeo = trackGeo(new ConeGeometry(4.2, 1.8, 4))
    const tentRoofMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
    const tentRoofs = new InstancedMesh(tentRoofGeo, tentRoofMat, canopyTents.length)
    const tentLegGeo = trackGeo(new CylinderGeometry(0.1, 0.1, 3.0, 5))
    const tentLegs = new InstancedMesh(tentLegGeo, lightSteelMat, canopyTents.length * 4)
    let legIdx = 0
    for (let i = 0; i < canopyTents.length; i++) {
      const ct = canopyTents[i]
      dummy.position.set(ct.x, 3.9, ct.z)
      dummy.rotation.set(0, ct.yaw + Math.PI * 0.25, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      tentRoofs.setMatrixAt(i, dummy.matrix)
      tmpColor.setHex(ct.color)
      tentRoofs.setColorAt(i, tmpColor)

      const cosY = Math.cos(ct.yaw)
      const sinY = Math.sin(ct.yaw)
      for (const sx of [-2.4, 2.4]) {
        for (const sz of [-2.4, 2.4]) {
          dummy.position.set(ct.x + sx * cosY + sz * sinY, 1.5, ct.z - sx * sinY + sz * cosY)
          dummy.rotation.set(0, ct.yaw, 0)
          dummy.updateMatrix()
          tentLegs.setMatrixAt(legIdx++, dummy.matrix)
        }
      }
    }
    tentRoofs.instanceMatrix.needsUpdate = true
    if (tentRoofs.instanceColor) tentRoofs.instanceColor.needsUpdate = true
    tentLegs.instanceMatrix.needsUpdate = true
    canopyGroup.add(tentRoofs, tentLegs)
  }
  group.add(canopyGroup)

  // Crisp red-white pit-lane edge line + pit speed-limit sign (80)
  const exitSegGeo = trackGeo(new BoxGeometry(1.2, 0.08, 1.2))
  const exitSegMat = trackMat(new MeshLambertMaterial({ color: 0xf1f5f9, vertexColors: true }))
  const exitSegments = new InstancedMesh(exitSegGeo, exitSegMat, Math.max(1, Math.ceil(pitExitLine.length / 1.5)))
  const segCount = exitSegments.count
  const segLen = pitExitLine.length / segCount
  const segCos = Math.cos(pitExitLine.yaw)
  const segSin = Math.sin(pitExitLine.yaw)
  for (let i = 0; i < segCount; i++) {
    const lx = (i - segCount * 0.5 + 0.5) * segLen
    const isRed = i % 2 === 0
    dummy.position.set(pitExitLine.x + lx * segCos, 0.04, pitExitLine.z - lx * segSin)
    dummy.rotation.set(0, pitExitLine.yaw, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    exitSegments.setMatrixAt(i, dummy.matrix)
    exitSegments.setColorAt(i, tmpColor.setHex(isRed ? 0xe1062c : 0xf1f5f9))
  }
  exitSegments.count = segCount
  exitSegments.instanceMatrix.needsUpdate = true
  if (exitSegments.instanceColor) exitSegments.instanceColor.needsUpdate = true
  group.add(exitSegments)

  const speedSignGroup = new Group()
  speedSignGroup.position.set(pitSpeedSign.x, 0, pitSpeedSign.z)
  speedSignGroup.rotation.y = pitSpeedSign.yaw
  const signPoleGeo = trackGeo(new CylinderGeometry(0.08, 0.08, 3.0, 6))
  const signPole = new Mesh(signPoleGeo, lightSteelMat)
  signPole.position.set(0, 1.5, 0)
  const signFaceTex = trackTex(createPitSpeedSignTexture(pitSpeedSign.label))
  const signFaceMat = trackMat(new MeshBasicMaterial({ map: signFaceTex }))
  const signFaceGeo = trackGeo(new BoxGeometry(1.3, 1.3, 0.1))
  const signFace = new Mesh(signFaceGeo, [darkSteelMat, darkSteelMat, darkSteelMat, darkSteelMat, signFaceMat, signFaceMat])
  signFace.position.set(0, 3.2, 0)
  speedSignGroup.add(signPole, signFace)
  group.add(speedSignGroup)

  // ---------------------------------------------------------------------------
  // 3. Painted starting grid bracket markings & pole-position marker (batched into 2 InstancedMeshes)
  // ---------------------------------------------------------------------------
  const gridDecalGroup = new Group()
  const bracketMat = trackMat(new MeshBasicMaterial({ color: 0xf8fafc }))
  const poleMat = trackMat(new MeshBasicMaterial({ color: 0xe1062c }))
  const lineH = 0.025
  const yDecal = 0.032
  const whiteBrackets = []
  const redBrackets = []
  for (let i = 0; i < layout.startingGrid.length; i++) {
    const slot = layout.startingGrid[i]
    const halfW = slot.boxWidth * 0.5
    const t = slot.bracketThickness
    const cosY = Math.cos(slot.yaw)
    const sinY = Math.sin(slot.yaw)
    const pushPart = (arr, lx, ly, lz, sx, sy, sz) => {
      arr.push({
        x: slot.x + lx * cosY + lz * sinY,
        y: yDecal + ly,
        z: slot.z - lx * sinY + lz * cosY,
        yaw: slot.yaw,
        sx, sy, sz,
      })
    }
    pushPart(slot.isPole ? redBrackets : whiteBrackets, 0, 0, slot.boxLength * 0.5, slot.boxWidth + t, lineH, t)
    pushPart(whiteBrackets, -halfW, 0, slot.boxLength * 0.22, t, lineH, slot.boxLength * 0.55)
    pushPart(whiteBrackets, halfW, 0, slot.boxLength * 0.22, t, lineH, slot.boxLength * 0.55)
    if (slot.isPole) {
      pushPart(redBrackets, 0, 0.002, slot.boxLength * 0.5 + 0.55, slot.boxWidth * 0.72, lineH, 0.38)
    }
  }
  const buildBracketBatch = (arr, mat) => {
    if (arr.length === 0) return
    const im = new InstancedMesh(unitBoxGeo, mat, arr.length)
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i]
      dummy.position.set(b.x, b.y, b.z)
      dummy.rotation.set(0, b.yaw, 0)
      dummy.scale.set(b.sx, b.sy, b.sz)
      dummy.updateMatrix()
      im.setMatrixAt(i, dummy.matrix)
    }
    im.instanceMatrix.needsUpdate = true
    gridDecalGroup.add(im)
  }
  buildBracketBatch(whiteBrackets, bracketMat)
  buildBracketBatch(redBrackets, poleMat)
  group.add(gridDecalGroup)

  // ---------------------------------------------------------------------------
  // 4. Cantilevered start/finish gantry (5 red lights) + mid-grid repeater bar
  // ---------------------------------------------------------------------------
  const sg = layout.startGantry
  const gantryGroup = new Group()
  gantryGroup.position.set(sg.x, 0, sg.z)
  gantryGroup.rotation.y = sg.yaw

  const gantryPillarGeo = trackGeo(new BoxGeometry(1.1, sg.height, 1.1))
  const leftP = new Mesh(gantryPillarGeo, darkSteelMat)
  leftP.position.set(-sg.pillarOffset, sg.height * 0.5, 0)
  const rightP = new Mesh(gantryPillarGeo, darkSteelMat)
  rightP.position.set(sg.pillarOffset, sg.height * 0.5, 0)
  gantryGroup.add(leftP, rightP)

  const trussBeamGeo = trackGeo(new BoxGeometry(sg.span + 1.2, 1.8, 1.4))
  const trussBeam = new Mesh(trussBeamGeo, darkSteelMat)
  trussBeam.position.set(0, sg.height - 0.5, 0)
  gantryGroup.add(trussBeam)

  const bannerTex = trackTex(createGantryBannerTexture())
  const bannerMat = trackMat(new MeshBasicMaterial({ map: bannerTex }))
  const bannerGeo = trackGeo(new PlaneGeometry(sg.span - 2.0, 1.6))
  const bannerFront = new Mesh(bannerGeo, bannerMat)
  bannerFront.position.set(0, sg.height - 0.5, -0.72)
  bannerFront.rotation.y = Math.PI
  const bannerBack = new Mesh(bannerGeo, bannerMat)
  bannerBack.position.set(0, sg.height - 0.5, 0.72)
  gantryGroup.add(bannerFront, bannerBack)

  const topStripGeo = trackGeo(new BoxGeometry(sg.span + 1.3, 0.35, 1.45))
  const topStrip = new Mesh(topStripGeo, redAccentMat)
  topStrip.position.set(0, sg.height + 0.55, 0)
  gantryGroup.add(topStrip)

  const lightBoxGeo = trackGeo(new BoxGeometry(8.6, 1.7, 0.9))
  const lightBox = new Mesh(lightBoxGeo, darkSteelMat)
  lightBox.position.set(0, sg.height - 2.35, 0)
  gantryGroup.add(lightBox)

  const startLightMaterials = []
  const lensGeo = trackGeo(new CylinderGeometry(0.42, 0.42, 0.14, 16))
  for (let i = 0; i < 5; i++) {
    const lx = -3.0 + i * 1.5
    const mat = trackMat(new MeshStandardMaterial({
      color: 0x2b0a0d,
      emissive: 0xe1062c,
      emissiveIntensity: 0.0,
      roughness: 0.2,
      metalness: 0.1,
    }))
    startLightMaterials.push(mat)

    for (const zSide of [-0.46, 0.46]) {
      const lens = new Mesh(lensGeo, mat)
      lens.rotation.x = Math.PI * 0.5
      lens.position.set(lx, sg.height - 2.35, zSide)
      gantryGroup.add(lens)
    }
  }
  const goBarMat = trackMat(new MeshStandardMaterial({
    color: 0x0b2619,
    emissive: 0x16c784,
    emissiveIntensity: 0.0,
    roughness: 0.25,
  }))
  const goBarGeo = trackGeo(new BoxGeometry(7.6, 0.22, 0.96))
  const goBar = new Mesh(goBarGeo, goBarMat)
  goBar.position.set(0, sg.height - 3.3, 0)
  gantryGroup.add(goBar)
  group.add(gantryGroup)

  // Mid-grid repeater bar sharing the same 5 light materials & GO bar material
  const rb = layout.repeaterBar
  const repeaterGroup = new Group()
  repeaterGroup.position.set(rb.x, 0, rb.z)
  repeaterGroup.rotation.y = rb.yaw
  const repPillarGeo = trackGeo(new BoxGeometry(0.55, rb.height, 0.55))
  const repL = new Mesh(repPillarGeo, darkSteelMat)
  repL.position.set(-rb.pillarOffset, rb.height * 0.5, 0)
  const repR = new Mesh(repPillarGeo, darkSteelMat)
  repR.position.set(rb.pillarOffset, rb.height * 0.5, 0)
  const repBeamGeo = trackGeo(new BoxGeometry(rb.span + 0.6, 0.55, 0.55))
  const repBeam = new Mesh(repBeamGeo, darkSteelMat)
  repBeam.position.set(0, rb.height - 0.3, 0)
  const repBoxGeo = trackGeo(new BoxGeometry(6.6, 1.15, 0.6))
  const repBox = new Mesh(repBoxGeo, darkSteelMat)
  repBox.position.set(0, rb.height - 1.1, 0)
  repeaterGroup.add(repL, repR, repBeam, repBox)
  const repLensGeo = trackGeo(new CylinderGeometry(0.28, 0.28, 0.12, 12))
  for (let i = 0; i < 5; i++) {
    const lx = -2.2 + i * 1.1
    for (const zSide of [-0.32, 0.32]) {
      const rl = new Mesh(repLensGeo, startLightMaterials[i])
      rl.rotation.x = Math.PI * 0.5
      rl.position.set(lx, rb.height - 1.1, zSide)
      repeaterGroup.add(rl)
    }
  }
  const repGoGeo = trackGeo(new BoxGeometry(5.6, 0.16, 0.64))
  const repGo = new Mesh(repGoGeo, goBarMat)
  repGo.position.set(0, rb.height - 1.76, 0)
  repeaterGroup.add(repGo)
  group.add(repeaterGroup)

  // ---------------------------------------------------------------------------
  // 5. Giant trackside LED timing screens (batched posts/housings + crisp CanvasTexture faces)
  // ---------------------------------------------------------------------------
  const ledBundle = createLedScreenCanvas()
  trackTex(ledBundle.tex)
  const ledScreenMat = trackMat(new MeshBasicMaterial({ map: ledBundle.tex }))
  const ledFallbackMat = trackMat(new MeshBasicMaterial({ color: 0x1e293b }))
  const ledFaceMeshes = []
  const ledScreensGroup = new Group()
  if (layout.ledScreens.length > 0) {
    const ledPosts = new InstancedMesh(unitBoxGeo, darkSteelMat, layout.ledScreens.length * 2)
    const ledHousings = new InstancedMesh(unitBoxGeo, darkSteelMat, layout.ledScreens.length)
    const ledFaceGeo = trackGeo(new PlaneGeometry(1, 1))
    let lpIdx = 0
    for (let i = 0; i < layout.ledScreens.length; i++) {
      const sc = layout.ledScreens[i]
      const cosY = Math.cos(sc.yaw)
      const sinY = Math.sin(sc.yaw)
      for (const side of [-1, 1]) {
        const lx = side * sc.width * 0.32
        dummy.position.set(sc.x + lx * cosY, sc.elevation * 0.5, sc.z - lx * sinY)
        dummy.rotation.set(0, sc.yaw, 0)
        dummy.scale.set(0.55, sc.elevation, 0.55)
        dummy.updateMatrix()
        ledPosts.setMatrixAt(lpIdx++, dummy.matrix)
      }
      dummy.position.set(sc.x, sc.elevation + sc.height * 0.5, sc.z)
      dummy.rotation.set(0, sc.yaw, 0)
      dummy.scale.set(sc.width + 0.8, sc.height + 0.8, 0.6)
      dummy.updateMatrix()
      ledHousings.setMatrixAt(i, dummy.matrix)

      const face = new Mesh(ledFaceGeo, ledScreenMat)
      face.position.set(sc.x + 0.32 * sinY, sc.elevation + sc.height * 0.5, sc.z + 0.32 * cosY)
      face.rotation.y = sc.yaw
      face.scale.set(sc.width, sc.height, 1)
      ledFaceMeshes.push(face)
      ledScreensGroup.add(face)
    }
    ledPosts.instanceMatrix.needsUpdate = true
    ledHousings.instanceMatrix.needsUpdate = true
    ledScreensGroup.add(ledPosts, ledHousings)
  }
  group.add(ledScreensGroup)

  // ---------------------------------------------------------------------------
  // 6. Overhead fictional sponsor bridge arches (4 bridges along straights/corners)
  // ---------------------------------------------------------------------------
  const bridgesGroup = new Group()
  const nPoints = circuit.points.length
  const extraBridgeIndices = [Math.floor(nPoints * 0.14), Math.floor(nPoints * 0.50)]
  const allBridges = [...layout.bridges]
  for (let i = 0; i < extraBridgeIndices.length; i++) {
    const bp = circuit.points[extraBridgeIndices[i] % circuit.points.length]
    const pillarOff = layout.barrierOuter + 2.4
    allBridges.push({
      id: `bridge-extra-${i + 1}`,
      x: bp.x,
      z: bp.z,
      yaw: Math.atan2(bp.tx, bp.tz),
      span: pillarOff * 2,
      pillarOffset: pillarOff,
      clearanceY: 9.4,
      sponsor: FICTIONAL_SPONSORS[(i * 2 + 2) % FICTIONAL_SPONSORS.length],
    })
  }
  const bridgePillars = new InstancedMesh(unitBoxGeo, lightSteelMat, allBridges.length * 2)
  const bridgeBeams = new InstancedMesh(unitBoxGeo, darkSteelMat, allBridges.length)
  const bridgeAccentTop = new InstancedMesh(unitBoxGeo, redAccentMat, allBridges.length)
  const bridgeFaceGeo = trackGeo(new PlaneGeometry(1, 1))
  let bpIdx = 0
  for (let i = 0; i < allBridges.length; i++) {
    const br = allBridges[i]
    const cosY = Math.cos(br.yaw)
    const sinY = Math.sin(br.yaw)
    for (const side of [-1, 1]) {
      const lx = side * br.pillarOffset
      dummy.position.set(br.x + lx * cosY, (br.clearanceY + 1.4) * 0.5, br.z - lx * sinY)
      dummy.rotation.set(0, br.yaw, 0)
      dummy.scale.set(1.0, br.clearanceY + 1.4, 1.0)
      dummy.updateMatrix()
      bridgePillars.setMatrixAt(bpIdx++, dummy.matrix)
    }
    dummy.position.set(br.x, br.clearanceY + 1.0, br.z)
    dummy.rotation.set(0, br.yaw, 0)
    dummy.scale.set(br.span + 1.0, 2.2, 1.2)
    dummy.updateMatrix()
    bridgeBeams.setMatrixAt(i, dummy.matrix)

    dummy.position.set(br.x, br.clearanceY + 2.25, br.z)
    dummy.scale.set(br.span + 1.1, 0.3, 1.26)
    dummy.updateMatrix()
    bridgeAccentTop.setMatrixAt(i, dummy.matrix)

    const sTex = sponsorTextures.get(br.sponsor) ?? sponsorTextures.get('APEX')
    const sMat = trackMat(new MeshBasicMaterial({ map: sTex, side: DoubleSide }))
    const fMesh = new Mesh(bridgeFaceGeo, sMat)
    fMesh.position.set(br.x + 0.64 * sinY, br.clearanceY + 1.0, br.z + 0.64 * cosY)
    fMesh.rotation.y = br.yaw
    fMesh.scale.set(br.span - 3.0, 1.85, 1)
    const fBack = new Mesh(bridgeFaceGeo, sMat)
    fBack.position.set(br.x - 0.64 * sinY, br.clearanceY + 1.0, br.z - 0.64 * cosY)
    fBack.rotation.y = br.yaw + Math.PI
    fBack.scale.set(br.span - 3.0, 1.85, 1)
    bridgesGroup.add(fMesh, fBack)
  }
  bridgePillars.instanceMatrix.needsUpdate = true
  bridgeBeams.instanceMatrix.needsUpdate = true
  bridgeAccentTop.instanceMatrix.needsUpdate = true
  bridgesGroup.add(bridgePillars, bridgeBeams, bridgeAccentTop)
  group.add(bridgesGroup)

  // ---------------------------------------------------------------------------
  // 7. Tire barrier stacks + TECPRO-style modular corner barriers (InstancedMesh)
  // ---------------------------------------------------------------------------
  const tireGeo = trackGeo(new CylinderGeometry(0.45, 0.45, 1.35, 8))
  const tireMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
  const tireMesh = new InstancedMesh(tireGeo, tireMat, Math.max(1, layout.tireStacks.length * 2))
  const cRed = new Color(0xe1062c)
  const cWhite = new Color(0xf1f5f9)
  for (let i = 0; i < layout.tireStacks.length; i++) {
    const ts = layout.tireStacks[i]
    const cosY = Math.cos(ts.yaw)
    const sinY = Math.sin(ts.yaw)
    for (let s = 0; s < 2; s++) {
      const idx = i * 2 + s
      const offZ = (s - 0.5) * 0.95
      dummy.position.set(ts.x + offZ * sinY, 0.68, ts.z + offZ * cosY)
      dummy.rotation.set(0, ts.yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      tireMesh.setMatrixAt(idx, dummy.matrix)
      tireMesh.setColorAt(idx, (i + s) % 2 === 0 ? cRed : cWhite)
    }
  }
  tireMesh.count = layout.tireStacks.length * 2
  tireMesh.instanceMatrix.needsUpdate = true
  if (tireMesh.instanceColor) tireMesh.instanceColor.needsUpdate = true
  group.add(tireMesh)

  const tecproGeo = trackGeo(new BoxGeometry(0.9, 1.15, 2.55))
  const tecproMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
  const tecproMesh = new InstancedMesh(tecproGeo, tecproMat, Math.max(1, layout.tecproBarriers.length))
  for (let i = 0; i < layout.tecproBarriers.length; i++) {
    const tb = layout.tecproBarriers[i]
    dummy.position.set(tb.x, tb.height * 0.5, tb.z)
    dummy.rotation.set(0, tb.yaw, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    tecproMesh.setMatrixAt(i, dummy.matrix)
    tmpColor.setHex(tb.color)
    tecproMesh.setColorAt(i, tmpColor)
  }
  tecproMesh.count = layout.tecproBarriers.length
  tecproMesh.instanceMatrix.needsUpdate = true
  if (tecproMesh.instanceColor) tecproMesh.instanceColor.needsUpdate = true
  group.add(tecproMesh)

  // Fictional TECPRO branding printed on top face of each barrier module.
  const tecproBrandTex = trackTex(createTecproBarrierTexture())
  const tecproBrandGeo = trackGeo(new PlaneGeometry(0.72, 2.25))
  const tecproBrandMat = trackMat(new MeshBasicMaterial({ map: tecproBrandTex, transparent: true, alphaTest: 0.05 }))
  const tecproBrand = new InstancedMesh(tecproBrandGeo, tecproBrandMat, Math.max(1, layout.tecproBarriers.length))
  dummy.rotation.order = 'YXZ'
  for (let i = 0; i < layout.tecproBarriers.length; i++) {
    const tb = layout.tecproBarriers[i]
    dummy.position.set(tb.x, tb.height + 0.065, tb.z)
    dummy.rotation.set(-Math.PI / 2, tb.yaw, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    tecproBrand.setMatrixAt(i, dummy.matrix)
  }
  dummy.rotation.order = 'XYZ'
  tecproBrand.count = layout.tecproBarriers.length
  tecproBrand.instanceMatrix.needsUpdate = true
  group.add(tecproBrand)

  // ---------------------------------------------------------------------------
  // 8. Angled-top catch fencing (crisp mesh texture, no opaque black quads) + digital marshal panels
  // ---------------------------------------------------------------------------
  const catchFenceTex = trackTex(createCatchFenceTexture())
  const fenceGeo = trackGeo(new PlaneGeometry(9.2, 3.4))
  const fenceMat = trackMat(new MeshBasicMaterial({
    map: catchFenceTex,
    transparent: true,
    alphaTest: 0.15,
    opacity: 0.72,
    depthWrite: false,
    side: DoubleSide,
  }))
  const fenceMesh = new InstancedMesh(fenceGeo, fenceMat, Math.max(1, layout.catchFencePanels.length))
  const fencePostGeo = trackGeo(new BoxGeometry(0.16, 3.7, 0.16))
  const fencePosts = new InstancedMesh(fencePostGeo, lightSteelMat, Math.max(1, layout.catchFencePanels.length))
  const fenceTopGeo = trackGeo(new PlaneGeometry(9.2, 1.1))
  const fenceTops = new InstancedMesh(fenceTopGeo, fenceMat, Math.max(1, layout.catchFencePanels.length))
  for (let i = 0; i < layout.catchFencePanels.length; i++) {
    const fp = layout.catchFencePanels[i]
    dummy.position.set(fp.x, 1.85, fp.z)
    dummy.rotation.set(0, fp.yaw + Math.PI * 0.5, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    fenceMesh.setMatrixAt(i, dummy.matrix)

    dummy.rotation.set(0, fp.yaw, 0)
    dummy.updateMatrix()
    fencePosts.setMatrixAt(i, dummy.matrix)

    // Angled top return leaning safely outward
    dummy.position.set(fp.x, 3.85, fp.z)
    dummy.rotation.order = 'YXZ'
    dummy.rotation.set(fp.side * 0.55, fp.yaw + Math.PI * 0.5, 0)
    dummy.updateMatrix()
    fenceTops.setMatrixAt(i, dummy.matrix)
  }
  dummy.rotation.order = 'XYZ'
  fenceMesh.count = layout.catchFencePanels.length
  fencePosts.count = layout.catchFencePanels.length
  fenceTops.count = layout.catchFencePanels.length
  fenceMesh.instanceMatrix.needsUpdate = true
  fencePosts.instanceMatrix.needsUpdate = true
  fenceTops.instanceMatrix.needsUpdate = true
  group.add(fenceMesh, fencePosts, fenceTops)

  const marshalPanelMat = trackMat(new MeshBasicMaterial({ color: 0x16c784 }))
  const marshalPanelFrameGeo = trackGeo(new BoxGeometry(1.55, 1.15, 0.18))
  const marshalPanelFaceGeo = trackGeo(new PlaneGeometry(1.32, 0.92))
  const mpFrames = new InstancedMesh(marshalPanelFrameGeo, darkSteelMat, Math.max(1, layout.marshalPanels.length))
  const mpFaces = new InstancedMesh(marshalPanelFaceGeo, marshalPanelMat, Math.max(1, layout.marshalPanels.length))
  for (let i = 0; i < layout.marshalPanels.length; i++) {
    const mp = layout.marshalPanels[i]
    dummy.position.set(mp.x, mp.elevation, mp.z)
    dummy.rotation.set(0, mp.yaw, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    mpFrames.setMatrixAt(i, dummy.matrix)
    const nx = Math.sin(mp.yaw)
    const nz = Math.cos(mp.yaw)
    dummy.position.set(mp.x + nx * 0.11, mp.elevation, mp.z + nz * 0.11)
    dummy.updateMatrix()
    mpFaces.setMatrixAt(i, dummy.matrix)
  }
  mpFrames.count = layout.marshalPanels.length
  mpFaces.count = layout.marshalPanels.length
  mpFrames.instanceMatrix.needsUpdate = true
  mpFaces.instanceMatrix.needsUpdate = true
  group.add(mpFrames, mpFaces)

  // ---------------------------------------------------------------------------
  // 9. Fictional sponsor ad boards (grouped by sponsor texture = 6 draw calls max)
  // ---------------------------------------------------------------------------
  const sponsorGroups = []
  const sponsorBoardGeo = trackGeo(new BoxGeometry(7.5, 1.8, 0.25))
  const bySponsor = new Map()
  for (let i = 0; i < FICTIONAL_SPONSORS.length; i++) bySponsor.set(FICTIONAL_SPONSORS[i], [])
  for (let i = 0; i < layout.sponsorBoards.length; i++) {
    const sb = layout.sponsorBoards[i]
    bySponsor.get(sb.sponsor)?.push(sb)
  }
  for (const [name, list] of bySponsor.entries()) {
    if (list.length === 0) continue
    const tex = sponsorTextures.get(name)
    const frontMat = trackMat(new MeshBasicMaterial({ map: tex }))
    const mats = [darkSteelMat, darkSteelMat, darkSteelMat, darkSteelMat, frontMat, frontMat]
    const mesh = new InstancedMesh(sponsorBoardGeo, mats, list.length)
    for (let i = 0; i < list.length; i++) {
      const sb = list[i]
      dummy.position.set(sb.x, 1.15, sb.z)
      dummy.rotation.set(0, sb.yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.count = list.length
    mesh.instanceMatrix.needsUpdate = true
    group.add(mesh)
    sponsorGroups.push({ mesh, maxCount: list.length })
  }

  // ---------------------------------------------------------------------------
  // 10. Braking distance boards (150, 100, 50)
  // ---------------------------------------------------------------------------
  const brakingGroup = new Group()
  if (layout.brakingBoards.length > 0) {
    const brakeBoardGeo = trackGeo(new BoxGeometry(2.6, 1.6, 0.18))
    const brakePostGeo = trackGeo(new BoxGeometry(0.14, 1.6, 0.14))
    const brakePosts = new InstancedMesh(brakePostGeo, lightSteelMat, layout.brakingBoards.length)
    const byDist = new Map()
    for (let i = 0; i < BRAKING_DISTANCES.length; i++) {
      byDist.set(String(BRAKING_DISTANCES[i]), [])
    }
    for (let i = 0; i < layout.brakingBoards.length; i++) {
      const bb = layout.brakingBoards[i]
      byDist.get(bb.label)?.push(bb)
      dummy.position.set(bb.x, 0.8, bb.z)
      dummy.rotation.set(0, bb.yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      brakePosts.setMatrixAt(i, dummy.matrix)
    }
    brakePosts.instanceMatrix.needsUpdate = true
    brakingGroup.add(brakePosts)

    for (const [label, list] of byDist.entries()) {
      if (list.length === 0) continue
      const tex = trackTex(createBrakingTexture(label))
      const frontMat = trackMat(new MeshBasicMaterial({ map: tex }))
      const mesh = new InstancedMesh(brakeBoardGeo, [darkSteelMat, darkSteelMat, darkSteelMat, darkSteelMat, frontMat, frontMat], list.length)
      for (let i = 0; i < list.length; i++) {
        const bb = list[i]
        dummy.position.set(bb.x, 2.0, bb.z)
        dummy.rotation.set(0, bb.yaw, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
      brakingGroup.add(mesh)
    }
  }
  group.add(brakingGroup)

  // ---------------------------------------------------------------------------
  // 11. Marshal posts with small flag accents (InstancedMesh)
  // ---------------------------------------------------------------------------
  const marshalGroup = new Group()
  if (layout.marshalPosts.length > 0) {
    const boothGeo = trackGeo(new BoxGeometry(2.0, 2.2, 1.8))
    const flagPoleGeo = trackGeo(new CylinderGeometry(0.04, 0.04, 2.0, 5))
    const flagGeo = trackGeo(new PlaneGeometry(0.9, 0.55))
    const flagMat = trackMat(new MeshBasicMaterial({ color: 0xffffff, side: 2 }))
    const booths = new InstancedMesh(boothGeo, whiteMat, layout.marshalPosts.length)
    const fPoles = new InstancedMesh(flagPoleGeo, lightSteelMat, layout.marshalPosts.length)
    const flags = new InstancedMesh(flagGeo, flagMat, layout.marshalPosts.length)

    for (let i = 0; i < layout.marshalPosts.length; i++) {
      const mp = layout.marshalPosts[i]
      const cosY = Math.cos(mp.yaw)
      const sinY = Math.sin(mp.yaw)

      dummy.position.set(mp.x, 1.1, mp.z)
      dummy.rotation.set(0, mp.yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      booths.setMatrixAt(i, dummy.matrix)

      dummy.position.set(mp.x + 1.15 * cosY + 0.6 * sinY, 2.2, mp.z - 1.15 * sinY + 0.6 * cosY)
      dummy.updateMatrix()
      fPoles.setMatrixAt(i, dummy.matrix)

      dummy.position.set(mp.x + 1.6 * cosY + 0.6 * sinY, 2.95, mp.z - 1.6 * sinY + 0.6 * cosY)
      dummy.updateMatrix()
      flags.setMatrixAt(i, dummy.matrix)
      tmpColor.setHex(mp.flagColor)
      flags.setColorAt(i, tmpColor)
    }
    booths.instanceMatrix.needsUpdate = true
    fPoles.instanceMatrix.needsUpdate = true
    flags.instanceMatrix.needsUpdate = true
    if (flags.instanceColor) flags.instanceColor.needsUpdate = true
    marshalGroup.add(booths, fPoles, flags)
  }
  group.add(marshalGroup)

  // ---------------------------------------------------------------------------
  // 12. White tensile Fan Zone canopy roofs (high/ultra)
  // ---------------------------------------------------------------------------
  const fanZoneGroup = new Group()
  if (layout.fanZoneCanopies.length > 0) {
    const fzRoofGeo = trackGeo(new ConeGeometry(6.0, 2.8, 4))
    const fzLegGeo = trackGeo(new CylinderGeometry(0.14, 0.14, 3.6, 5))
    const fzRoofs = new InstancedMesh(fzRoofGeo, whiteMat, layout.fanZoneCanopies.length)
    const fzLegs = new InstancedMesh(fzLegGeo, lightSteelMat, layout.fanZoneCanopies.length)
    for (let i = 0; i < layout.fanZoneCanopies.length; i++) {
      const fz = layout.fanZoneCanopies[i]
      dummy.position.set(fz.x, 4.6, fz.z)
      dummy.rotation.set(0, fz.yaw + Math.PI * 0.25, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      fzRoofs.setMatrixAt(i, dummy.matrix)
      dummy.position.set(fz.x, 1.8, fz.z)
      dummy.rotation.set(0, fz.yaw, 0)
      dummy.updateMatrix()
      fzLegs.setMatrixAt(i, dummy.matrix)
    }
    fzRoofs.instanceMatrix.needsUpdate = true
    fzLegs.instanceMatrix.needsUpdate = true
    fanZoneGroup.add(fzRoofs, fzLegs)
  }
  group.add(fanZoneGroup)

  // ---------------------------------------------------------------------------
  // 13. 360-degree sculpted rolling hills/mountains + modern reflective skyline with antennas
  // ---------------------------------------------------------------------------
  const hillGeo = trackGeo(new PlaneGeometry(2600, 2600, 60, 60))
  hillGeo.rotateX(-Math.PI / 2)
  const hPos = hillGeo.attributes.position
  const hCol = new Float32Array(hPos.count * 3)
  const cx = circuit.bounds.centerX
  const cz = circuit.bounds.centerZ
  const trackSafeR = Math.max(circuit.bounds.halfX, circuit.bounds.halfZ) + 48
  const cGrass = new Color(0x5e6a32)
  const cSlope = new Color(0x6c7440)
  const cLimestone = new Color(0x9a9380)
  const cCrest = new Color(0xc4b796)

  for (let i = 0; i < hPos.count; i++) {
    const lx = hPos.getX(i)
    const lz = hPos.getZ(i)
    const wx = cx + lx
    const wz = cz + lz
    const distFromCenter = Math.hypot(lx, lz)
    let y = -0.18
    if (distFromCenter > trackSafeR) {
      const t = Math.min(1, (distFromCenter - trackSafeR) / 420)
      const angle = Math.atan2(lz, lx)
      const ridgeA = Math.sin(angle * 5.0 + 0.4) * 0.5 + 0.5
      const ridgeB = Math.cos(angle * 9.0 - 1.1) * 0.5 + 0.5
      // Smooth deterministic wave blend — no per-vertex random jitter so ridge normals stay clean.
      const ridgeC = Math.sin(wx * 0.0085 + 0.7) * Math.cos(wz * 0.0075 - 0.3)
      const detail = Math.sin(wx * 0.017 - wz * 0.013) * 0.35
      const noise = (ridgeC + detail) * 0.5 + 0.5
      const peakH = (40 + ridgeA * 52 + ridgeB * 34 + noise * 28) * (t * t * t)
      y = peakH - 0.18
    }
    hPos.setY(i, y)

    if (y < 6) {
      tmpColor.copy(cGrass)
    } else if (y < 36) {
      tmpColor.copy(cGrass).lerp(cSlope, (y - 6) / 30)
    } else if (y < 82) {
      tmpColor.copy(cSlope).lerp(cLimestone, (y - 36) / 46)
    } else {
      tmpColor.copy(cLimestone).lerp(cCrest, Math.min(1, (y - 82) / 46))
    }
    hCol[i * 3 + 0] = tmpColor.r
    hCol[i * 3 + 1] = tmpColor.g
    hCol[i * 3 + 2] = tmpColor.b
  }
  hillGeo.setAttribute('color', new Float32BufferAttribute(hCol, 3))
  hillGeo.computeVertexNormals()
  const hillMat = trackMat(new MeshLambertMaterial({ vertexColors: true }))
  const hillsMesh = new Mesh(hillGeo, hillMat)
  hillsMesh.position.set(cx, 0, cz)
  hillsMesh.receiveShadow = false
  group.add(hillsMesh)

  const skylineGroup = new Group()
  const skylineTex = trackTex(createSkylineFacadeTexture())
  const skylineMat = trackMat(new MeshLambertMaterial({
    color: 0xffffff,
    map: skylineTex,
  }))
  // Expand skyline into clustered coastal city districts + rooftop antennas
  const skylineList = []
  const cityBaseR = Math.max(circuit.bounds.halfX, circuit.bounds.halfZ) + 95
  // Cluster skyline into coastal city districts with open horizon gaps between clusters.
  const districts = [
    { angle: -0.35, spread: 0.72, count: 14, hBoost: 1.25 }, // financial downtown
    { angle: 1.85, spread: 0.65, count: 11, hBoost: 0.92 },  // midtown waterfront
    { angle: 3.95, spread: 0.58, count: 9, hBoost: 0.78 },   // harbour towers
  ]
  let bIdx = 0
  for (const dist of districts) {
    for (let i = 0; i < dist.count; i++) {
      const h0 = deterministicHash(bIdx * 13.7 + 1.1)
      const h1 = deterministicHash(bIdx * 19.3 + 2.7)
      const h2 = deterministicHash(bIdx * 23.7 + 4.3)
      const h3 = deterministicHash(bIdx * 7.1 + 0.5)
      const h4 = deterministicHash(bIdx * 11.9 + 3.1)
      // Gaussian-ish bias toward district core for taller skyline peaks
      const offset = ((h0 + deterministicHash(bIdx * 29.1)) * 0.5 - 0.5) * 2.0
      const angle = dist.angle + offset * dist.spread
      const r = cityBaseR + 110 + h1 * 150 + (1 - Math.abs(offset)) * 30
      const x = cx + Math.cos(angle) * r
      const z = cz + Math.sin(angle) * r
      const coreFactor = Math.max(0.35, 1.0 - Math.abs(offset) * 0.65)
      const width = 18 + h3 * 26
      const depth = 16 + h4 * 22
      // Keep skyline low and hazy on horizon; rolling tree groves carry the outer area.
      const height = (16 + h2 * 52) * dist.hBoost * coreFactor
      skylineList.push({
        x,
        z,
        yaw: -angle + (h0 - 0.5) * 0.35,
        width,
        depth,
        height,
        shade: bIdx % 3 === 0 ? 0xc8daec : (bIdx % 3 === 1 ? 0xaec4db : 0xdfe9f3),
      })
      bIdx++
    }
  }
  const skylineGeo = trackGeo(new BoxGeometry(1, 1, 1))
  const skylineMesh = new InstancedMesh(skylineGeo, skylineMat, skylineList.length)
  const crownGeo = trackGeo(new BoxGeometry(1, 1, 1))
  const skylineCrowns = new InstancedMesh(crownGeo, skylineMat, skylineList.length)
  const antennaGeo = trackGeo(new CylinderGeometry(0.18, 0.35, 1, 5))
  const skylineAntennas = new InstancedMesh(antennaGeo, lightSteelMat, skylineList.length)
  let crownCount = 0
  let antCount = 0
  for (let i = 0; i < skylineList.length; i++) {
    const b = skylineList[i]
    dummy.position.set(b.x, b.height * 0.5, b.z)
    dummy.rotation.set(0, b.yaw, 0)
    dummy.scale.set(b.width, b.height, b.depth)
    dummy.updateMatrix()
    skylineMesh.setMatrixAt(i, dummy.matrix)
    tmpColor.setHex(b.shade)
    skylineMesh.setColorAt(i, tmpColor)

    // Stepped upper tower setback / penthouse crown on taller towers to break up boxy silhouettes
    let topY = b.height
    if (b.height > 44) {
      const crownH = 8 + deterministicHash(i * 31.7) * 18
      const crownW = b.width * (0.54 + deterministicHash(i * 13.1) * 0.22)
      const crownD = b.depth * (0.56 + deterministicHash(i * 17.9) * 0.22)
      const shiftX = (deterministicHash(i * 41.3) - 0.5) * (b.width - crownW) * 0.35
      dummy.position.set(
        b.x + Math.cos(b.yaw) * shiftX,
        b.height + crownH * 0.5,
        b.z - Math.sin(b.yaw) * shiftX
      )
      dummy.rotation.set(0, b.yaw, 0)
      dummy.scale.set(crownW, crownH, crownD)
      dummy.updateMatrix()
      skylineCrowns.setMatrixAt(crownCount, dummy.matrix)
      tmpColor.setHex(b.shade).multiplyScalar(0.92)
      skylineCrowns.setColorAt(crownCount, tmpColor)
      crownCount++
      topY = b.height + crownH
    }

    if (b.height > 62) {
      const antH = 12 + (i % 3) * 6
      dummy.position.set(b.x, topY + antH * 0.5, b.z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(1, antH, 1)
      dummy.updateMatrix()
      skylineAntennas.setMatrixAt(antCount++, dummy.matrix)
    }
  }
  skylineMesh.count = skylineList.length
  skylineMesh.instanceMatrix.needsUpdate = true
  if (skylineMesh.instanceColor) skylineMesh.instanceColor.needsUpdate = true
  skylineCrowns.count = crownCount
  skylineCrowns.instanceMatrix.needsUpdate = true
  if (skylineCrowns.instanceColor) skylineCrowns.instanceColor.needsUpdate = true
  skylineAntennas.count = antCount
  skylineAntennas.instanceMatrix.needsUpdate = true
  skylineGroup.add(skylineMesh, skylineCrowns, skylineAntennas)
  group.add(skylineGroup)

  // ---------------------------------------------------------------------------
  // 13b. Circuit Landmarks: VIP Pavilions, TV Camera Towers, Slowly Rotating Observation Ferris Wheel
  // ---------------------------------------------------------------------------
  const landmarksGroup = new Group()
  // VIP Pavilions behind major corners (batched)
  const pavilionSpots = [0.18, 0.46, 0.78].map((frac, idx) => {
    const p = circuit.points[Math.floor(circuit.points.length * frac) % circuit.points.length]
    const side = idx % 2 === 0 ? 1 : -1
    const off = layout.barrierOuter + 24
    return {
      x: p.x + p.nx * off * side,
      z: p.z + p.nz * off * side,
      yaw: Math.atan2(-p.nx * side, -p.nz * side),
    }
  })
  const pavBodies = new InstancedMesh(unitBoxGeo, whiteMat, pavilionSpots.length)
  const pavRoofs = new InstancedMesh(unitBoxGeo, redAccentMat, pavilionSpots.length)
  const pavGlass = new InstancedMesh(unitBoxGeo, glassBandMat, pavilionSpots.length)
  for (let i = 0; i < pavilionSpots.length; i++) {
    const pv = pavilionSpots[i]
    dummy.position.set(pv.x, 3.1, pv.z)
    dummy.rotation.set(0, pv.yaw, 0)
    dummy.scale.set(14, 6.2, 8.5)
    dummy.updateMatrix()
    pavBodies.setMatrixAt(i, dummy.matrix)

    dummy.position.set(pv.x, 6.5, pv.z)
    dummy.scale.set(15.6, 0.65, 10.2)
    dummy.updateMatrix()
    pavRoofs.setMatrixAt(i, dummy.matrix)

    dummy.position.set(pv.x, 4.4, pv.z)
    dummy.scale.set(14.2, 2.2, 8.7)
    dummy.updateMatrix()
    pavGlass.setMatrixAt(i, dummy.matrix)
  }
  pavBodies.instanceMatrix.needsUpdate = true
  pavRoofs.instanceMatrix.needsUpdate = true
  pavGlass.instanceMatrix.needsUpdate = true
  landmarksGroup.add(pavBodies, pavRoofs, pavGlass)

  // TV Broadcast Camera Towers around key braking zones (batched)
  const camTowerIndices = [0.06, 0.24, 0.42, 0.64, 0.85]
  const camPoles = new InstancedMesh(unitBoxGeo, lightSteelMat, camTowerIndices.length)
  const camPods = new InstancedMesh(unitBoxGeo, darkSteelMat, camTowerIndices.length)
  for (let i = 0; i < camTowerIndices.length; i++) {
    const p = circuit.points[Math.floor(circuit.points.length * camTowerIndices[i]) % circuit.points.length]
    const side = i % 2 === 0 ? -1 : 1
    const off = layout.barrierOuter + 6.5
    const tx = p.x + p.nx * off * side
    const tz = p.z + p.nz * off * side
    const yaw = Math.atan2(-p.nx * side, -p.nz * side)
    dummy.position.set(tx, 6.0, tz)
    dummy.rotation.set(0, yaw, 0)
    dummy.scale.set(0.65, 12.0, 0.65)
    dummy.updateMatrix()
    camPoles.setMatrixAt(i, dummy.matrix)

    dummy.position.set(tx, 12.6, tz)
    dummy.scale.set(2.4, 1.5, 2.0)
    dummy.updateMatrix()
    camPods.setMatrixAt(i, dummy.matrix)
  }
  camPoles.instanceMatrix.needsUpdate = true
  camPods.instanceMatrix.needsUpdate = true
  landmarksGroup.add(camPoles, camPods)

  // 1 Slowly Rotating Grand Prix Observation Ferris Wheel outside Turn 1 / Fan Zone
  const fwPoint = circuit.points[Math.floor(circuit.points.length * 0.12)]
  const fwOff = layout.barrierOuter + 52
  const fwX = fwPoint.x + fwPoint.nx * fwOff
  const fwZ = fwPoint.z + fwPoint.nz * fwOff
  const ferrisGroup = new Group()
  ferrisGroup.position.set(fwX, 0, fwZ)
  ferrisGroup.rotation.y = Math.atan2(-fwPoint.nx, -fwPoint.nz) + Math.PI * 0.5
  const fwHubY = 30
  const fwRadius = 22
  const fwLegGeo = trackGeo(new CylinderGeometry(0.45, 0.75, 32, 6))
  for (const side of [-1, 1]) {
    const legA = new Mesh(fwLegGeo, lightSteelMat)
    legA.position.set(-4.5, fwHubY * 0.5, side * 3.8)
    legA.rotation.z = -0.26
    const legB = new Mesh(fwLegGeo, lightSteelMat)
    legB.position.set(4.5, fwHubY * 0.5, side * 3.8)
    legB.rotation.z = 0.26
    ferrisGroup.add(legA, legB)
  }
  const ferrisWheelSpinner = new Group()
  ferrisWheelSpinner.position.set(0, fwHubY, 0)
  const rimGeo = trackGeo(new TorusGeometry(fwRadius, 0.55, 6, 28))
  const rimA = new Mesh(rimGeo, whiteMat)
  rimA.position.z = -2.2
  const rimB = new Mesh(rimGeo, redAccentMat)
  rimB.position.z = 2.2
  ferrisWheelSpinner.add(rimA, rimB)
  const spokeGeo = trackGeo(new CylinderGeometry(0.14, 0.14, fwRadius * 2, 4))
  const spokeCount = 10
  const spokes = new InstancedMesh(spokeGeo, lightSteelMat, spokeCount)
  const cabinGeo = trackGeo(new BoxGeometry(2.4, 2.2, 3.2))
  const cabins = new InstancedMesh(cabinGeo, whiteMat, spokeCount)
  for (let i = 0; i < spokeCount; i++) {
    const ang = (i / spokeCount) * Math.PI * 2
    dummy.position.set(0, 0, 0)
    dummy.rotation.set(0, 0, ang)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    spokes.setMatrixAt(i, dummy.matrix)

    dummy.position.set(Math.cos(ang) * fwRadius, Math.sin(ang) * fwRadius, 0)
    dummy.rotation.set(0, 0, 0)
    dummy.updateMatrix()
    cabins.setMatrixAt(i, dummy.matrix)
    tmpColor.setHex(TEAM_FAN_CLUSTERS[i % TEAM_FAN_CLUSTERS.length].color)
    cabins.setColorAt(i, tmpColor)
  }
  spokes.instanceMatrix.needsUpdate = true
  cabins.instanceMatrix.needsUpdate = true
  if (cabins.instanceColor) cabins.instanceColor.needsUpdate = true
  ferrisWheelSpinner.add(spokes, cabins)
  ferrisGroup.add(ferrisWheelSpinner)
  landmarksGroup.add(ferrisGroup)
  group.add(landmarksGroup)

  // ---------------------------------------------------------------------------
  // 13c. Speed & Service Props: Service Access Path + Parked TV/Service Vans behind barriers
  // ---------------------------------------------------------------------------
  const serviceGroup = new Group()
  const serviceVans = []
  const serviceRoadPads = []
  for (let i = 2; i < circuit.points.length; i += 28) {
    const p = circuit.points[i]
    const side = (i / 28) % 2 === 0 ? -1 : 1
    const off = layout.barrierOuter + 12.5
    const vx = p.x + p.nx * off * side
    const vz = p.z + p.nz * off * side
    const yaw = Math.atan2(p.tx, p.tz)
    serviceRoadPads.push({ x: vx, z: vz, yaw })
    if (i % 56 === 2) {
      serviceVans.push({
        x: vx,
        z: vz,
        yaw,
        color: serviceVans.length % 2 === 0 ? 0xf1f5f9 : 0x1e293b,
      })
    }
  }
  const padMat = trackMat(new MeshLambertMaterial({ color: 0x333a44 }))
  const padMesh = new InstancedMesh(unitBoxGeo, padMat, Math.max(1, serviceRoadPads.length))
  for (let i = 0; i < serviceRoadPads.length; i++) {
    const sp = serviceRoadPads[i]
    dummy.position.set(sp.x, 0.02, sp.z)
    dummy.rotation.set(0, sp.yaw, 0)
    dummy.scale.set(4.5, 0.04, 24)
    dummy.updateMatrix()
    padMesh.setMatrixAt(i, dummy.matrix)
  }
  padMesh.instanceMatrix.needsUpdate = true
  serviceGroup.add(padMesh)

  if (serviceVans.length > 0) {
    const vanBodyGeo = trackGeo(new BoxGeometry(2.3, 2.2, 5.4))
    const vanBodyMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
    const vanBodies = new InstancedMesh(vanBodyGeo, vanBodyMat, serviceVans.length)
    const vanStripeGeo = trackGeo(new BoxGeometry(2.36, 0.35, 5.45))
    const vanStripes = new InstancedMesh(vanStripeGeo, redAccentMat, serviceVans.length)
    for (let i = 0; i < serviceVans.length; i++) {
      const v = serviceVans[i]
      dummy.position.set(v.x, 1.15, v.z)
      dummy.rotation.set(0, v.yaw, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      vanBodies.setMatrixAt(i, dummy.matrix)
      tmpColor.setHex(v.color)
      vanBodies.setColorAt(i, tmpColor)

      dummy.position.set(v.x, 1.45, v.z)
      dummy.updateMatrix()
      vanStripes.setMatrixAt(i, dummy.matrix)
    }
    vanBodies.instanceMatrix.needsUpdate = true
    if (vanBodies.instanceColor) vanBodies.instanceColor.needsUpdate = true
    vanStripes.instanceMatrix.needsUpdate = true
    serviceGroup.add(vanBodies, vanStripes)
  }
  group.add(serviceGroup)

  // ---------------------------------------------------------------------------
  // 13c. Functional GP Midground (service road, GA viewing berms, broadcast compound, parking)
  // Fills non-grandstand zones with authentic motorsport infrastructure instead of empty grass.
  // ---------------------------------------------------------------------------
  const venueGroup = new Group()
  venueGroup.name = 'gpFunctionalMidground'
  const vPts = circuit.points
  const vLen = vPts.length
  const vBarrier = circuit.barrierOffset ?? (circuit.halfWidth + 5)

  // A. Continuous outer perimeter service road ribbon (1 draw call)
  if (vLen >= 8) {
    const rPos = []
    const rNorm = []
    const rIdx = []
    const rIn = vBarrier + 5.8
    const rOut = vBarrier + 9.2
    for (let i = 0; i <= vLen; i++) {
      const p = vPts[i % vLen]
      rPos.push(
        p.x + p.nx * rIn, 0.008, p.z + p.nz * rIn,
        p.x + p.nx * rOut, 0.008, p.z + p.nz * rOut
      )
      rNorm.push(0, 1, 0, 0, 1, 0)
      if (i < vLen) {
        const b = i * 2
        rIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2)
      }
    }
    const srvGeo = trackGeo(new BufferGeometry())
    srvGeo.setAttribute('position', new Float32BufferAttribute(rPos, 3))
    srvGeo.setAttribute('normal', new Float32BufferAttribute(rNorm, 3))
    srvGeo.setIndex(rIdx)
    const srvMat = trackMat(new MeshLambertMaterial({ color: 0x3f4752 }))
    const srvRoad = new Mesh(srvGeo, srvMat)
    srvRoad.receiveShadow = true
    venueGroup.add(srvRoad)
  }

  // B. General Admission (GA) grass viewing berms + fan canopies along open sections (2 draw calls)
  const bermCount = 14
  const bermGeo = trackGeo(new BoxGeometry(28, 3.6, 11))
  const bermMat = trackMat(new MeshLambertMaterial({ color: 0x456b43 }))
  const bermMesh = new InstancedMesh(bermGeo, bermMat, bermCount)
  const umbGeo = trackGeo(new CylinderGeometry(0.1, 2.2, 1.1, 6))
  const umbMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
  const umbMesh = new InstancedMesh(umbGeo, umbMat, bermCount * 3)
  const umbPalette = [0xe1062c, 0xf8fafc, 0x38bdf8, 0xf59e0b, 0x10b981]
  let umbIdx = 0
  for (let i = 0; i < bermCount; i++) {
    const pIdx = Math.floor(((i + 0.35) / bermCount) * vLen) % vLen
    const p = vPts[pIdx]
    const side = (i % 2 === 0) ? 1 : -1
    const off = vBarrier + 24 + deterministicHash(i * 9.3) * 10
    const bx = p.x + p.nx * off * side
    const bz = p.z + p.nz * off * side
    const yaw = Math.atan2(p.tx, p.tz)
    dummy.position.set(bx, 1.3, bz)
    dummy.rotation.set(0, yaw, 0)
    dummy.scale.set(0.9 + deterministicHash(i * 5.7) * 0.55, 0.7 + deterministicHash(i * 11.1) * 0.45, 1)
    dummy.updateMatrix()
    bermMesh.setMatrixAt(i, dummy.matrix)

    for (let u = -1; u <= 1; u++) {
      const lx = u * 6.5
      const ux = bx + p.tx * lx
      const uz = bz + p.tz * lx
      dummy.position.set(ux, 3.6 + deterministicHash(i * 17.3 + u * 3.1) * 0.5, uz)
      dummy.rotation.set(0, yaw + u * 0.4, 0)
      dummy.scale.setScalar(1.0)
      dummy.updateMatrix()
      umbMesh.setMatrixAt(umbIdx, dummy.matrix)
      tmpColor.setHex(umbPalette[(i + u + 5) % umbPalette.length])
      umbMesh.setColorAt(umbIdx, tmpColor)
      umbIdx++
    }
  }
  bermMesh.instanceMatrix.needsUpdate = true
  umbMesh.instanceMatrix.needsUpdate = true
  if (umbMesh.instanceColor) umbMesh.instanceColor.needsUpdate = true
  venueGroup.add(bermMesh, umbMesh)

  // C. Broadcast / TV compound trucks + support canopies (2 draw calls)
  const truckCount = 10
  const truckGeo = trackGeo(new BoxGeometry(3.1, 3.8, 12.2))
  const truckMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
  const truckMesh = new InstancedMesh(truckGeo, truckMat, truckCount)
  const truckColors = [0xf1f5f9, 0x1e293b, 0xe1062c, 0xf8fafc, 0x0f172a]
  const compBaseIdx = Math.floor(vLen * 0.14) % vLen
  const compPt = vPts[compBaseIdx]
  const compX = compPt.x - compPt.nx * (vBarrier + 36)
  const compZ = compPt.z - compPt.nz * (vBarrier + 36)
  const compYaw = Math.atan2(compPt.tx, compPt.tz)
  for (let i = 0; i < truckCount; i++) {
    const row = Math.floor(i / 5)
    const col = i % 5
    const alongOff = (col - 2) * 5.2
    const crossOff = row * 16.5
    const tx = compX + compPt.tx * alongOff - compPt.nx * crossOff
    const tz = compZ + compPt.tz * alongOff - compPt.nz * crossOff
    dummy.position.set(tx, 1.9, tz)
    dummy.rotation.set(0, compYaw, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    truckMesh.setMatrixAt(i, dummy.matrix)
    tmpColor.setHex(truckColors[i % truckColors.length])
    truckMesh.setColorAt(i, tmpColor)
  }
  truckMesh.instanceMatrix.needsUpdate = true
  if (truckMesh.instanceColor) truckMesh.instanceColor.needsUpdate = true
  venueGroup.add(truckMesh)

  // D. Structured spectator/paddock parking apron + rows of parked cars (2 draw calls)
  const parkIdx = Math.floor(vLen * 0.62) % vLen
  const parkPt = vPts[parkIdx]
  const parkX = parkPt.x + parkPt.nx * (vBarrier + 44)
  const parkZ = parkPt.z + parkPt.nz * (vBarrier + 44)
  const parkYaw = Math.atan2(parkPt.tx, parkPt.tz)
  const apronGeo = trackGeo(new BoxGeometry(48, 0.12, 34))
  const apronMat = trackMat(new MeshLambertMaterial({ color: 0x383f4a }))
  const apronMesh = new Mesh(apronGeo, apronMat)
  apronMesh.position.set(parkX, 0.04, parkZ)
  apronMesh.rotation.y = parkYaw
  venueGroup.add(apronMesh)

  const carCount = 24
  const pCarGeo = trackGeo(new BoxGeometry(2.0, 1.35, 4.4))
  const pCarMat = trackMat(new MeshLambertMaterial({ color: 0xffffff }))
  const pCarMesh = new InstancedMesh(pCarGeo, pCarMat, carCount)
  const pCarColors = [0xdbe4ee, 0x334155, 0x991b1b, 0x1e3a5f, 0x475569, 0x64748b, 0xe5e7eb]
  for (let i = 0; i < carCount; i++) {
    const row = Math.floor(i / 8)
    const col = i % 8
    const lx = (col - 3.5) * 4.4
    const lz = (row - 1) * 9.5
    const wx = parkX + parkPt.tx * lx + parkPt.nx * lz
    const wz = parkZ + parkPt.tz * lx + parkPt.nz * lz
    dummy.position.set(wx, 0.72, wz)
    dummy.rotation.set(0, parkYaw, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    pCarMesh.setMatrixAt(i, dummy.matrix)
    tmpColor.setHex(pCarColors[i % pCarColors.length])
    pCarMesh.setColorAt(i, tmpColor)
  }
  pCarMesh.instanceMatrix.needsUpdate = true
  if (pCarMesh.instanceColor) pCarMesh.instanceColor.needsUpdate = true
  venueGroup.add(pCarMesh)

  group.add(venueGroup)

  // ---------------------------------------------------------------------------
  // 14. Taller trackside floodlights (InstancedMesh poles + heads)
  // ---------------------------------------------------------------------------
  const flPoleGeo = trackGeo(new CylinderGeometry(0.18, 0.28, 12.5, 6))
  const flHeadGeo = trackGeo(new BoxGeometry(1.9, 0.55, 0.9))
  const flHeadMat = trackMat(new MeshBasicMaterial({ color: 0xfef9c3 }))
  const flPoles = new InstancedMesh(flPoleGeo, lightSteelMat, Math.max(1, layout.floodlights.length))
  const flHeads = new InstancedMesh(flHeadGeo, flHeadMat, Math.max(1, layout.floodlights.length))
  for (let i = 0; i < layout.floodlights.length; i++) {
    const fl = layout.floodlights[i]
    dummy.position.set(fl.x, 6.25, fl.z)
    dummy.rotation.set(0, fl.yaw, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    flPoles.setMatrixAt(i, dummy.matrix)

    dummy.position.set(fl.x, 12.6, fl.z)
    dummy.updateMatrix()
    flHeads.setMatrixAt(i, dummy.matrix)
  }
  flPoles.count = layout.floodlights.length
  flHeads.count = layout.floodlights.length
  flPoles.instanceMatrix.needsUpdate = true
  flHeads.instanceMatrix.needsUpdate = true
  group.add(flPoles, flHeads)

  // ---------------------------------------------------------------------------
  // Quality tier scaling (zero allocations, zero geometry rebuilds)
  // ---------------------------------------------------------------------------
  let canvasLedEnabled = true
  const applyQuality = (tier) => {
    const d = getAtmosphereDensity(tier)
    applyCrowdQuality(tier)

    canvasLedEnabled = d.canvasLedScreens
    for (let i = 0; i < ledFaceMeshes.length; i++) {
      ledFaceMeshes[i].material = d.canvasLedScreens ? ledScreenMat : ledFallbackMat
    }

    gridDecalGroup.visible = d.gridDecals
    glassBand.visible = d.glassHospitality
    fenceMesh.visible = d.catchFencing
    fencePosts.visible = d.catchFencing
    fenceTops.visible = d.catchFencing && d.angledCatchTop
    brakingGroup.visible = d.brakingBoards
    marshalGroup.visible = d.marshalPosts && d.marshalFlags
    mpFrames.visible = d.marshalPanels
    mpFaces.visible = d.marshalPanels
    bridgesGroup.visible = d.bridges
    canopyGroup.visible = d.canopyTents
    fanZoneGroup.visible = d.fanZoneCanopies
    hillsMesh.visible = true
    skylineGroup.visible = d.skyline || tier === 'medium'
    landmarksGroup.visible = d.canopyTents
    serviceGroup.visible = d.canopyTents
    venueGroup.visible = d.canopyTents

    tireMesh.count = d.tireStacks
      ? Math.max(0, Math.round(layout.tireStacks.length * d.tireStackScale) * 2)
      : 0
    tecproMesh.count = d.tecproBarriers
      ? Math.max(0, Math.round(layout.tecproBarriers.length * d.tecproScale))
      : 0

    const flCount = d.floodlights
      ? Math.max(0, Math.round(layout.floodlights.length * d.floodlightScale))
      : 0
    flPoles.count = flCount
    flHeads.count = flCount

    for (let i = 0; i < sponsorGroups.length; i++) {
      const sgEntry = sponsorGroups[i]
      sgEntry.mesh.count = d.sponsorBoards
        ? Math.max(0, Math.round(sgEntry.maxCount * d.sponsorScale))
        : 0
    }
  }
  applyQuality(options.qualityTier ?? 'medium')

  // ---------------------------------------------------------------------------
  // Start lights + digital marshal panels + LED timing screen sync (zero per-frame allocs)
  // ---------------------------------------------------------------------------
  let lastLitCount = -1
  let lastGoActive = null
  let lastFlagState = ''
  let lastLedKey = ''
  const lightStateScratch = { litCount: 0, goActive: false, phase: 'idle' }
  const ledStateScratch = { key: '', header: '', line1: '', line2: '', status: 'GREEN' }

  const updateStartLights = (raceState) => {
    const st = computeStartLightsState(raceState, 3, lightStateScratch)
    if (st.litCount !== lastLitCount || st.goActive !== lastGoActive) {
      lastLitCount = st.litCount
      lastGoActive = st.goActive
      for (let i = 0; i < 5; i++) {
        const on = i < st.litCount
        const mat = startLightMaterials[i]
        mat.color.setHex(on ? 0xff1e3c : 0x2b0a0d)
        mat.emissiveIntensity = on ? 2.4 : 0.0
      }
      goBarMat.color.setHex(st.goActive ? 0x16c784 : 0x0b2619)
      goBarMat.emissiveIntensity = st.goActive ? 2.0 : 0.0
    }

    const flagState = computeMarshalFlagState(raceState)
    if (flagState !== lastFlagState) {
      lastFlagState = flagState
      marshalPanelMat.color.setHex(flagState === 'YELLOW' ? 0xfacc15 : 0x16c784)
    }

    if (canvasLedEnabled) {
      const led = formatLedScreenState(raceState, ledStateScratch)
      if (led.key !== lastLedKey) {
        lastLedKey = led.key
        drawLedScreen(ledBundle.ctx, led)
        ledBundle.tex.needsUpdate = true
      }
    }
  }
  updateStartLights(null)

  const updateCrowd = (dt) => {
    const safeDt = Math.min(0.1, Math.max(0, Number(dt) || 0))
    if (landmarksGroup.visible) {
      ferrisWheelSpinner.rotation.z += safeDt * 0.08
    }
    if (!crowdAnimActive) return
    const t = crowdUniforms.uTime.value + safeDt
    crowdUniforms.uTime.value = t

    if (smokeActiveCount > 0) {
      for (let i = 0; i < smokeActiveCount; i++) {
        const p = smokePuffs[i]
        const life = (t * p.speed + p.phase) % 1
        const s = 4.5 + life * 9.5
        p.sprite.position.set(
          p.baseX + p.driftX * life + Math.sin(t * 0.7 + p.phase * 6.28) * 1.1,
          p.baseY + life * 11.5,
          p.baseZ + p.driftZ * life
        )
        p.sprite.scale.set(s, s, 1)
        const fadeIn = life < 0.2 ? life / 0.2 : 1.0
        const fadeOut = life > 0.45 ? 1.0 - (life - 0.45) / 0.55 : 1.0
        p.mat.opacity = 0.26 * fadeIn * fadeOut
      }
    }
  }

  return {
    group,
    layout,
    applyQuality,
    updateCrowd,
    updateStartLights,
    dispose() {
      for (let i = 0; i < geometries.length; i++) geometries[i].dispose()
      for (let i = 0; i < materials.length; i++) materials[i].dispose()
      for (let i = 0; i < textures.length; i++) textures[i].dispose()
      geometries.length = 0
      materials.length = 0
      textures.length = 0
    },
  }
}
